/**
 * Loads the bundled catalog and photos into AWS once, then publishes it.
 * Safe to run again: products and brands that already exist are left alone.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { CatalogFile } from '../../src/types/product.ts';
import { ConflictError, handle, STAFF_GROUP } from '../src/api.ts';
import { createDynamoStore, createS3Files } from '../src/aws.ts';
import { fromPublishedCatalog, MAX_BATCH } from '../src/catalog.ts';

const ROOT = join(import.meta.dirname, '../..');
const outputs = JSON.parse(readFileSync(join(ROOT, 'backend/outputs.json'), 'utf8')).BudaBelleza;
const catalog: CatalogFile = JSON.parse(readFileSync(join(ROOT, 'src/data/catalog.json'), 'utf8'));
const store = createDynamoStore(outputs.TableName);

const photos = readdirSync(join(ROOT, 'public/products')).filter((name) => name.endsWith('.webp'));
const s3 = new S3Client({});
for (let index = 0; index < photos.length; index += 20) {
  await Promise.all(
    photos.slice(index, index + 20).map((name) =>
      s3.send(
        new PutObjectCommand({
          Bucket: outputs.MediaBucket,
          Key: `products/${name}`,
          Body: readFileSync(join(ROOT, 'public/products', name)),
          ContentType: 'image/webp',
          CacheControl: 'public, max-age=31536000, immutable',
        }),
      ),
    ),
  );
}
console.log(`${photos.length} fotos subidas`);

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
    createS3Files(outputs.MediaBucket),
  );
  if (result.status !== 200) throw new Error(JSON.stringify(result.body));
  console.log('Catálogo publicado');
}
