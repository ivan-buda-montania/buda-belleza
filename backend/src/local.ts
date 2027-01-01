/**
 * The whole backend on this computer, without AWS: API, sign-in, photos and published catalog.
 *   npm run admin            keeps its data in .local/
 *   npm run admin -- --fresh starts from the bundled catalog and saves nothing
 *   npm run admin -- --site  also serves the store as in production, from `npm run build:aws`
 *   npm run admin:codi       real CoDi charges, with the key in .env.local (docs/pagos-codi.md)
 * Every other command charges with a simulator, at /simulador, and never reads .env.local.
 */
import { createServer, type RequestListener } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import type { CatalogFile } from '../../src/types/product.ts';
import { handle, STAFF_GROUP, type ApiRequest, type Files } from './api.ts';
import type { AdminCatalog } from './catalog.ts';
import { createMemoryStore, type SavedPayments } from './memory.ts';
import { renderPage, renderSitemap, type RenderSite } from './pages.ts';
import { createSimulator } from './payment-provider.ts';
import { codiFromEnv, WEBHOOK_ROUTE, type Codi } from './payment-routes.ts';

const PORT = Number(process.env.PORT ?? 5190);
const ORIGIN = `http://localhost:${PORT}`;
const ROOT = join(import.meta.dirname, '../..');
const DATA = join(ROOT, '.local');
const DATABASE = join(DATA, 'catalog-admin.json');
const fresh = process.argv.includes('--fresh');
/** Charges real money. Only `npm run admin:codi` asks for it: tests must never reach pey. */
const REAL = process.argv.includes('--codi');
if (REAL && fresh) throw new Error('--codi no se puede usar con --fresh: se perderían los cobros');
/** Takes the webhook and nothing else, so a tunnel to it does not open the panel. */
const WEBHOOK_PORT = 5191;
const MAX_WEBHOOK_BYTES = 30_000;
/** The built store and, beside it, the code that writes its pages. */
const SITE = process.argv.includes('--site') && resolve(ROOT, process.env.SITE ?? 'dist-aws');
const render: RenderSite = SITE
  ? (await import(join(`${SITE}-server`, 'entry-server.js'))).render
  : () => '';
const TYPES: Record<string, string> = {
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

const seed: CatalogFile = JSON.parse(readFileSync(join(ROOT, 'src/data/catalog.json'), 'utf8'));
const saved: AdminCatalog | undefined =
  !fresh && existsSync(DATABASE) ? JSON.parse(readFileSync(DATABASE, 'utf8')) : undefined;
/** Real charges survive a restart: a payment could arrive at any moment. */
const PAYMENTS = join(DATA, 'codi.json');
const savedPayments: SavedPayments | undefined =
  REAL && existsSync(PAYMENTS) ? JSON.parse(readFileSync(PAYMENTS, 'utf8')) : undefined;
const { store, snapshot, paymentsSnapshot } = createMemoryStore(seed, saved, savedPayments);

const photos = new Map<string, Buffer>();
let live: CatalogFile = seed;
const liveFile = join(DATA, 'published.json');
if (!fresh && existsSync(liveFile)) live = JSON.parse(readFileSync(liveFile, 'utf8'));

function persist(file: string, data: string | Buffer) {
  if (fresh) return;
  mkdirSync(join(DATA, 'products'), { recursive: true });
  writeFileSync(file, data);
}

const files: Files = {
  createUpload: async (path) => ({ url: `${ORIGIN}/upload`, fields: { key: path } }),
  readCatalog: async () => live,
  writeCatalog: async (catalog) => {
    live = catalog;
    persist(liveFile, JSON.stringify(catalog));
  },
};

const simulator = REAL ? undefined : createSimulator();
/** From $0.01 to $9.99, for products without a price. Never saved nor published. */
const madeUp = new Map<string, number>();
function samplePrices() {
  for (const { id, price } of live.products) {
    if (price === undefined && !madeUp.has(id)) {
      madeUp.set(id, 1 + (crypto.getRandomValues(new Uint32Array(1))[0] % 999));
    }
  }
  return Object.fromEntries(madeUp);
}

function setUpCharges(): Codi {
  if (simulator) {
    return {
      provider: simulator.provider,
      // It moves no money, so made-up prices can add up to more than the real limit.
      maxCents: 100_000,
      ipKey: crypto.randomUUID(),
      samplePrices,
    };
  }
  const codi = codiFromEnv(process.env);
  if (!codi) throw new Error('Los cobros están apagados: pon CODI_ENABLED=true en .env.local');
  return { ...codi, samplePrices };
}
const codi = setUpCharges();

async function callApi(request: ApiRequest) {
  const result = await handle(request, store, files, undefined, codi);
  persist(DATABASE, JSON.stringify(snapshot()));
  if (REAL) persist(PAYMENTS, JSON.stringify(paymentsSnapshot()));
  return result;
}

/** Stands in for the bank's app: pays what the simulator has pending. */
function simulatorPage() {
  const rows = simulator!.requests().map(
    ({ id, kind, charge }) => `<li>${charge.folio} · ${kind === 'qr' ? 'QR' : 'Notificación'}
      · $${(charge.cents / 100).toFixed(2)}
      <form method="post"><input type="hidden" name="id" value="${id}">
      <button>Pagar</button> <button name="extra" value="1">Pagar $0.01 de más</button></form></li>`,
  );
  return `<!doctype html><html lang="es"><meta charset="utf-8"><title>Simulador CoDi</title>
    <h1>Simulador CoDi</h1><p>Aquí no se mueve dinero.</p>
    <ul>${rows.join('') || '<li>Todavía no hay cobros.</li>'}</ul></html>`;
}

/** Local accounts. They only exist in this process, which listens on 127.0.0.1. */
const accounts: Record<string, { password: string; groups: string[]; mustChange?: boolean }> = {
  'demo@local.test': { password: 'demo-local', groups: [STAFF_GROUP] },
  'nueva@local.test': { password: 'temporal', groups: [STAFF_GROUP], mustChange: true },
  'cliente@local.test': { password: 'demo-local', groups: [] },
};

/** The subset of Cognito's API that the panel uses. */
function cognito(target: string, input: Record<string, any>): { status: number; body: object } {
  const session = (email: string) => ({
    AuthenticationResult: {
      IdToken: `local:${email}`,
      RefreshToken: `refresh:${email}`,
      ExpiresIn: 3600,
    },
  });
  const denied = { status: 400, body: { __type: 'NotAuthorizedException' } };
  if (target === 'InitiateAuth' && input.AuthFlow === 'REFRESH_TOKEN_AUTH') {
    const email = String(input.AuthParameters.REFRESH_TOKEN).replace('refresh:', '');
    return accounts[email] ? { status: 200, body: session(email) } : denied;
  }
  if (target === 'InitiateAuth') {
    const { USERNAME: email, PASSWORD: password } = input.AuthParameters;
    const account = accounts[email];
    if (!account || account.password !== password) return denied;
    if (!account.mustChange) return { status: 200, body: session(email) };
    return { status: 200, body: { ChallengeName: 'NEW_PASSWORD_REQUIRED', Session: 'local' } };
  }
  if (target === 'RespondToAuthChallenge') {
    const { USERNAME: email, NEW_PASSWORD: password } = input.ChallengeResponses;
    if (password.length < 10) return { status: 400, body: { __type: 'InvalidPasswordException' } };
    accounts[email] = { password, groups: accounts[email]?.groups ?? [] };
    return { status: 200, body: session(email) };
  }
  return { status: 200, body: {} };
}

const onRequest: RequestListener = async (request, response) => {
  const fromTunnel = request.socket.localPort === WEBHOOK_PORT;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (fromTunnel && size > MAX_WEBHOOK_BYTES) return void request.destroy();
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks);
  const { pathname: path, search } = new URL(request.url ?? '/', ORIGIN);

  const send = (status: number, body: Buffer | object | string, type = 'application/json') => {
    response.writeHead(status, {
      'content-type': type,
      'cache-control': 'no-store',
      // With real charges, no other page open in this browser can use the panel's API.
      'access-control-allow-origin': REAL ? 'http://localhost:5173' : '*',
      'access-control-allow-headers': '*, authorization',
    });
    response.end(Buffer.isBuffer(body) || typeof body === 'string' ? body : JSON.stringify(body));
  };

  try {
    if (fromTunnel && `${request.method} ${path}` !== WEBHOOK_ROUTE) return send(404, {});
    if (request.method === 'OPTIONS') return send(204, '');
    if (path === '/catalog/config.json') {
      return send(200, { cognitoUrl: `${ORIGIN}/cognito`, clientId: 'local' });
    }
    if (path === '/catalog/catalog.json') return send(200, live);
    if (path === '/sitemap.xml') return send(200, renderSitemap(live), 'application/xml');
    if (path === '/cognito') {
      const target = String(request.headers['x-amz-target']).split('.')[1];
      const result = cognito(target, JSON.parse(raw.toString()));
      return send(result.status, result.body);
    }
    if (path === '/upload') {
      const form = await new Response(raw, {
        headers: { 'content-type': request.headers['content-type'] ?? '' },
      }).formData();
      const key = String(form.get('key'));
      if (!/^\/products\/[a-z0-9-]+\.jpg$/.test(key)) return send(400, {});
      const photo = Buffer.from(await (form.get('file') as File).arrayBuffer());
      photos.set(key, photo);
      persist(join(DATA, key), photo);
      return send(204, '');
    }
    if (/^\/products\/[A-Za-z0-9-]+\.(webp|jpg)$/.test(path)) {
      const file = [join(DATA, path), join(ROOT, 'public', path)].find((name) => existsSync(name));
      const photo = photos.get(path) ?? (file && readFileSync(file));
      return photo
        ? send(200, photo, path.endsWith('.jpg') ? 'image/jpeg' : 'image/webp')
        : send(404, {});
    }

    if (simulator && path === '/simulador') {
      if (request.method === 'POST') {
        const form = new URLSearchParams(raw.toString());
        const paid = simulator.requests().find(({ id }) => id === form.get('id'));
        if (!paid) return send(404, {});
        const cents = paid.charge.cents + (form.get('extra') ? 1 : 0);
        const [method, webhook] = WEBHOOK_ROUTE.split(' ');
        const event = simulator.pay(paid.id, { cents });
        await callApi({ method, path: webhook, ...event, user: null });
      }
      return send(200, simulatorPage(), 'text/html; charset=utf-8');
    }

    if (!path.startsWith('/api/')) {
      const file = SITE && join(SITE, path);
      if (file && TYPES[extname(path)] && existsSync(file)) {
        return send(200, readFileSync(file), TYPES[extname(path)]);
      }
      // Without --site, only what search engines read in the head; the site has its own port.
      const shell = readFileSync(join(SITE || ROOT, 'index.html'), 'utf8');
      const page = renderPage(shell, live, path + search, render);
      if (page.location) response.setHeader('location', page.location);
      return send(page.status, page.html, 'text/html; charset=utf-8');
    }

    const email = request.headers.authorization?.replace('Bearer local:', '') ?? '';
    const account = accounts[email];
    const result = await callApi({
      method: request.method ?? 'GET',
      path,
      body: raw.toString(),
      headers: request.headers as Record<string, string | undefined>,
      ip: request.socket.remoteAddress,
      user: account ? { email, groups: account.groups } : null,
    });
    return send(result.status, result.body as object);
  } catch (error) {
    console.error(error);
    return send(500, { error: 'Algo falló. Inténtalo de nuevo.' });
  }
};

if (REAL) createServer(onRequest).listen(WEBHOOK_PORT, '127.0.0.1');
createServer(onRequest).listen(PORT, '127.0.0.1', () => {
  console.log(`Backend local en ${ORIGIN} · usuario demo@local.test · contraseña demo-local`);
  console.log(
    REAL
      ? `COBROS REALES con pey, hasta $${(codi.maxCents / 100).toFixed(2)} cada uno`
      : `Cobros simulados: págalos en ${ORIGIN}/simulador`,
  );
});
