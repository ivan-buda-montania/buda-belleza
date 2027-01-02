/**
 * Gives the panel's products the photos in the bundled catalog, after deploying them.
 * Shows what would change; add --apply to save it and update the store.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CatalogFile } from '../../src/types/product.ts';
import { handle, STAFF_GROUP } from '../src/api.ts';
import { createDynamoStore, createS3Files } from '../src/aws.ts';
import { MAX_BATCH, withBundledPhotos } from '../src/catalog.ts';

const ROOT = join(import.meta.dirname, '../..');
const outputs = JSON.parse(
  readFileSync(join(ROOT, 'backend/outputs.json'), 'utf8'),
).BudaBellezaSite;
const catalog: CatalogFile = JSON.parse(readFileSync(join(ROOT, 'src/data/catalog.json'), 'utf8'));
const store = createDynamoStore(outputs.TableName);

const { products } = await store.readCatalog();
const before = new Map(products.map((product) => [product.id, product.image]));
const changed = withBundledPhotos(products, catalog, new Date());
const added = changed.filter(({ id }) => !before.get(id)).length;
console.log(`${added} productos reciben foto, ${changed.length - added} la cambian`);

if (process.argv.includes('--apply')) {
  // A product edited meanwhile makes its batch fail instead of being overwritten; run it again.
  for (let index = 0; index < changed.length; index += MAX_BATCH) {
    await store.writeProducts(changed.slice(index, index + MAX_BATCH));
  }
  const user = { email: 'fotos del sitio', groups: [STAFF_GROUP] };
  const result = await handle(
    { method: 'POST', path: '/api/publish', user },
    store,
    createS3Files(outputs.BucketName),
  );
  if (result.status !== 200) throw new Error(JSON.stringify(result.body));
  console.log('Guardado. La tienda se actualiza en unos 5 minutos.');
}
