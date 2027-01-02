/**
 * The whole backend on this computer, without AWS: API, sign-in, photos and published catalog.
 *   npm run admin            keeps its data in .local/
 *   npm run admin -- --fresh starts from the bundled catalog and saves nothing
 *   npm run admin -- --site  also serves the store as in production, from `npm run build:aws`
 */
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import type { CatalogFile } from '../../src/types/product.ts';
import { handle, STAFF_GROUP, type Files } from './api.ts';
import type { AdminCatalog } from './catalog.ts';
import { createMemoryStore } from './memory.ts';
import { renderPage, renderSitemap, type RenderSite } from './pages.ts';

const PORT = Number(process.env.PORT ?? 5190);
const ORIGIN = `http://localhost:${PORT}`;
const ROOT = join(import.meta.dirname, '../..');
const DATA = join(ROOT, '.local');
const DATABASE = join(DATA, 'catalog-admin.json');
const fresh = process.argv.includes('--fresh');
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
const { store, snapshot } = createMemoryStore(seed, saved);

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
  updateCatalog: async (build) => {
    const catalog = await build();
    if (!catalog) return;
    live = catalog;
    persist(liveFile, JSON.stringify(catalog));
  },
};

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

const server = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk);
  const raw = Buffer.concat(chunks);
  const { pathname: path, search } = new URL(request.url ?? '/', ORIGIN);

  const send = (status: number, body: Buffer | object | string, type = 'application/json') => {
    response.writeHead(status, {
      'content-type': type,
      'cache-control': 'no-store',
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*, authorization',
    });
    response.end(Buffer.isBuffer(body) || typeof body === 'string' ? body : JSON.stringify(body));
  };

  try {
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
    const result = await handle(
      {
        method: request.method ?? 'GET',
        path,
        body: raw.toString(),
        user: account ? { email, groups: account.groups } : null,
      },
      store,
      files,
    );
    persist(DATABASE, JSON.stringify(snapshot()));
    return send(result.status, result.body as object);
  } catch (error) {
    console.error(error);
    return send(500, { error: 'Algo falló. Inténtalo de nuevo.' });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Backend local en ${ORIGIN} · usuario demo@local.test · contraseña demo-local`);
});
