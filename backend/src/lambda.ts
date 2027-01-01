import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyStructuredResultV2,
} from 'aws-lambda';
import { handle } from './api.ts';
import { codiFromEnv } from './payment-routes.ts';
import type { CatalogFile } from '../../src/types/product.ts';
import { createDynamoStore, createFileReader, createS3Files } from './aws.ts';
import { parseGroups } from './groups.ts';
import { render } from 'site';
import { renderPage } from './pages.ts';

function env(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}

const store = createDynamoStore(env('TABLE_NAME'));
const files = createS3Files(env('MEDIA_BUCKET'));
const readFile = createFileReader(env('MEDIA_BUCKET'));
/** Off: the stack sets none of its variables (docs/pagos-codi.md). */
const codi = codiFromEnv(process.env);

/**
 * CloudFront keeps a page five minutes and, if this function fails, serves its last copy for up to
 * a day. Browsers always ask again.
 */
const CACHED = 'public, max-age=0, s-maxage=300, stale-if-error=86400';

let last: { text: string; catalog: CatalogFile } | undefined;

/** The same object while nothing new is published, so the site computes its lists only once. */
function parseCatalog(text: string) {
  if (last?.text !== text) last = { text, catalog: JSON.parse(text) };
  return last.catalog;
}

/** Public: every page of the store. It reads nothing but published files. */
async function storePage(url: string): Promise<APIGatewayProxyStructuredResultV2> {
  const [shell, catalog] = await Promise.all([
    readFile('index.html'),
    readFile('catalog/catalog.json')
      .then(parseCatalog)
      .catch((error: unknown) => {
        console.error(error);
        return null;
      }),
  ]);
  const { status, html, location } = renderPage(shell, catalog, url, render);
  return {
    statusCode: status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': catalog && status !== 404 ? CACHED : 'no-cache',
      ...(location && { location }),
    },
    body: html,
  };
}

export async function handler(
  event: APIGatewayProxyEventV2WithJWTAuthorizer,
): Promise<APIGatewayProxyStructuredResultV2> {
  if (!event.rawPath.startsWith('/api/')) {
    return storePage(event.rawPath + (event.rawQueryString && `?${event.rawQueryString}`));
  }

  // API Gateway has already verified the token's signature, issuer, audience and expiry.
  const claims = event.requestContext.authorizer?.jwt?.claims;
  const body =
    event.body && event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : event.body;

  let response;
  try {
    response = await handle(
      {
        method: event.requestContext.http.method,
        path: event.rawPath,
        body,
        headers: event.headers,
        // "192.0.2.1:46532". Without it, the address is CloudFront's.
        ip:
          event.headers?.['cloudfront-viewer-address']?.replace(/:\d+$/, '') ??
          event.requestContext.http.sourceIp,
        user:
          claims?.token_use === 'id'
            ? { email: String(claims.email ?? ''), groups: parseGroups(claims['cognito:groups']) }
            : null,
      },
      store,
      files,
      undefined,
      codi,
    );
  } catch (error) {
    console.error(error);
    response = { status: 500, body: { error: 'Algo falló. Inténtalo de nuevo.' } };
  }
  return {
    statusCode: response.status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    body: JSON.stringify(response.body),
  };
}
