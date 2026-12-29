/**
 * Loads the bundled catalog into AWS once (the site brings the photos), then publishes it.
 * Safe to run again: products and brands that already exist are left alone.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CatalogFile } from '../../src/types/product.ts';
import { ConflictError, handle, STAFF_GROUP } from '../src/api.ts';
import { createDynamoStore, createS3Files } from '../src/aws.ts';
import { fromPublishedCatalog, MAX_BATCH } from '../src/catalog.ts';

const ROOT = join(import.meta.dirname, '../..');
const outputs = JSON.parse(
  readFileSync(join(ROOT, 'backend/outputs.json'), 'utf8'),
).BudaBellezaSite;
const catalog: CatalogFile = JSON.parse(readFileSync(join(ROOT, 'src/data/catalog.json'), 'utf8'));
const store = createDynamoStore(outputs.TableName);

for (const brand of catalog.brands) {
  await store.addBrand(brand).catch((error: unknown) => {
    if (!(error instanceof ConflictError)) throw error;
  });
}

const existing = new Set((await store.readCatalog()).products.map((product) => product.id));
const missing = fromPublishedCatalog(catalog, new Date()).filter(({ id }) => !existing.has(id));
for (let index = 0; index < missing.length; index += MAX_BATCH) {
  await store.writeProducts(missing.slice(index, index + MAX_BATCH));
}
console.log(`${missing.length} productos nuevos, ${existing.size} ya existían`);

// Never publishes staff's pending edits: only the very first load goes live by itself.
if (existing.size === 0) {
  const user = { email: 'carga inicial', groups: [STAFF_GROUP] };
  const result = await handle(
    { method: 'POST', path: '/api/publish', user },
    store,
    createS3Files(outputs.BucketName),
  );
  if (result.status !== 200) throw new Error(JSON.stringify(result.body));
  console.log('Catálogo publicado');
}
