import { existsSync, statSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import catalog from '../src/data/catalog.json' with { type: 'json' };
import { smallPhoto } from '../src/lib/photos';

test('every photo in the catalog has its light version', () => {
  const photos = new Set(catalog.products.flatMap(({ image }) => (image ? [image] : [])));
  expect(photos.size).toBeGreaterThan(400);
  for (const photo of photos) {
    const small = smallPhoto(photo);
    expect(small, photo).toBeDefined();
    expect(existsSync(`public${small}`), `public${small}: run npm run catalog:small`).toBe(true);
    expect(statSync(`public${small}`).size).toBeLessThan(60_000);
  }
});

test('photos uploaded by staff keep their only size', () => {
  expect(smallPhoto('/products/3f2c8f0e-1111-4222-8333-444455556666.jpg')).toBeUndefined();
});
