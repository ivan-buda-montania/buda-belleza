/**
 * Makes the light version of each product photo that cards use on phones.
 *
 *   npm run catalog:small      (catalog:images already does it)
 */
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { smallPhoto } from '../../src/lib/photos.ts';

export async function writeSmallPhotos(directory: string) {
  const files = readdirSync(directory);
  const wanted = new Map(
    files.flatMap((file) => {
      const small = smallPhoto(file);
      return small ? [[small, file] as const] : [];
    }),
  );
  for (const file of files) {
    // The photo it came from is gone.
    if (file.includes('-') && file.endsWith('.webp') && !wanted.has(file)) {
      rmSync(join(directory, file));
    }
  }
  const missing = [...wanted].filter(([small]) => !existsSync(join(directory, small)));
  await Promise.all(
    missing.map(([small, file]) =>
      sharp(join(directory, file))
        .resize(480, 480, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 78 })
        .toFile(join(directory, small)),
    ),
  );
  return missing.length;
}

if (import.meta.main) {
  console.log(`${await writeSmallPhotos(resolve('public/products'))} fotos chicas nuevas`);
}
