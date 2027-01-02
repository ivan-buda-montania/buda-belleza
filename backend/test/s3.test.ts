import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PutObjectCommand, S3Client, S3ServiceException } from '@aws-sdk/client-s3';
import type { CatalogFile } from '../../src/types/product.ts';
import { createS3Files } from '../src/aws.ts';

const fail = (name: string, httpStatusCode: number) =>
  new S3ServiceException({ name, $fault: 'client', $metadata: { httpStatusCode } });

const catalog = (name: string): CatalogFile => ({
  brands: [],
  products: [{ id: 'P-1', name, categorySlug: 'otros' }],
});

test('two people saving at once: the store ends up with both changes', async (t) => {
  /** A bucket with one file that matters, and the same conditions as S3. */
  let stored: { etag: string; body: string } | undefined;
  let writes = 0;
  t.mock.method(S3Client.prototype, 'send', async (command: { input: Record<string, string> }) => {
    const { Key, Body, IfMatch, IfNoneMatch } = command.input;
    if (!(command instanceof PutObjectCommand)) {
      if (!stored) throw fail('NotFound', 404);
      return { ETag: stored.etag };
    }
    if (Key !== 'catalog/catalog.json') return {};
    if (IfNoneMatch ? stored : IfMatch !== stored?.etag) throw fail('PreconditionFailed', 412);
    stored = { etag: `"${(writes += 1)}"`, body: Body };
    return {};
  });

  const files = createS3Files('bucket');
  await files.updateCatalog(async () => catalog('primero'));
  assert.match(stored!.body, /primero/);

  let builds = 0;
  await files.updateCatalog(async () => {
    builds += 1;
    // Someone else publishes after this one read the products.
    if (builds === 1) await files.updateCatalog(async () => catalog('otra persona'));
    return catalog(builds === 1 ? 'viejo' : 'ambos');
  });
  assert.equal(builds, 2);
  assert.match(stored!.body, /ambos/);

  await files.updateCatalog(async () => null);
  assert.equal(writes, 3);
});
