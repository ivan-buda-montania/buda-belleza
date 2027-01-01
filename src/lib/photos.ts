/** Bundled photos are named by a hash; the ones staff upload exist in one size only. */
const BUNDLED = /^(.*\b[0-9a-f]{12})\.webp$/;

/** Path of the 480 px version of a product photo, made by scripts/catalog/small-photos.ts. */
export function smallPhoto(path: string) {
  const match = BUNDLED.exec(path);
  return match ? `${match[1]}-480.webp` : undefined;
}
