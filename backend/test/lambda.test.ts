/** Runs the very file that Lambda would, reading the site from an S3 on this computer. */
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyStructuredResultV2,
} from 'aws-lambda';
import { App } from 'aws-cdk-lib';
import { BudaBellezaStack } from '../infra/stack.ts';

const siteDirectory = mkdtempSync(join(tmpdir(), 'site-'));
writeFileSync(join(siteDirectory, 'index.html'), '<!doctype html>');
const app = new App({ outdir: mkdtempSync(join(tmpdir(), 'cdk-')) });
new BudaBellezaStack(app, 'Test', {
  env: { account: '111111111111', region: 'us-east-1' },
  budgetUsd: 20,
  alertEmail: 'alertas@example.com',
  siteDirectory,
});

const root = join(import.meta.dirname, '../..');
const files: Record<string, string | undefined> = {
  '/site/index.html': readFileSync(join(root, 'index.html'), 'utf8'),
  '/site/catalog/catalog.json': readFileSync(join(root, 'src/data/catalog.json'), 'utf8'),
};
const s3 = createServer((request, response) => {
  const body = files[new URL(request.url!, 'http://s3').pathname];
  response.writeHead(body ? 200 : 404).end(body ?? '<Error><Code>NoSuchKey</Code></Error>');
});

let visit: (path: string, query?: string) => Promise<APIGatewayProxyStructuredResultV2>;

before(async () => {
  await new Promise<void>((resolve) => s3.listen(0, '127.0.0.1', resolve));
  Object.assign(process.env, {
    TABLE_NAME: 'table',
    MEDIA_BUCKET: 'site',
    AWS_REGION: 'us-east-1',
    AWS_ACCESS_KEY_ID: 'test',
    AWS_SECRET_ACCESS_KEY: 'test',
    AWS_ENDPOINT_URL_S3: `http://127.0.0.1:${(s3.address() as AddressInfo).port}`,
  });
  const { directory } = app.synth();
  const bundle = readdirSync(directory)
    .map((name) => join(directory, name, 'index.js'))
    .find((file) => {
      try {
        return readFileSync(file, 'utf8').includes('Preguntar por WhatsApp');
      } catch {
        return false;
      }
    });
  assert.ok(bundle, 'the function contains the store');
  const { handler } = createRequire(import.meta.url)(bundle);
  visit = (path, query = '') =>
    handler({
      rawPath: path,
      rawQueryString: query,
      requestContext: { http: { method: 'GET' } },
    } as APIGatewayProxyEventV2WithJWTAuthorizer);
});
after(() => s3.close());

test('Lambda writes the pages with their content', async () => {
  const { statusCode, headers, body } = await visit('/producto/5609/kuul-aceite-de-argan');
  assert.equal(statusCode, 200);
  assert.match(String(headers?.['cache-control']), /s-maxage=300, stale-if-error=86400/);
  assert.match(body!, /<h1[^>]*>Kuul Aceite de argán<\/h1>/);
  assert.match(body!, /id="catalog">\{/);
  // Under 6 MB, Lambda's limit for an answer, with plenty of room.
  assert.ok(body!.length < 500_000);
});

test('Lambda reads the filters in the address, and answers 301 and 404', async () => {
  const { body } = await visit('/categoria/tintes', 'tipo=peroxido&marca=kuul&vol=20');
  assert.match(body!, />2 productos</);
  const moved = await visit('/tonos', 'marca=kuul');
  assert.deepEqual([moved.statusCode, moved.headers?.location], [301, '/tonos/kuul']);
  assert.equal((await visit('/no-existe')).statusCode, 404);
});
