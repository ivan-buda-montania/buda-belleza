/**
 * Builds the store that a backend serves: the site in DIR and, in DIR-server, the code that
 * writes its pages. Usage: npm run build:store -- DIR
 */
import { build } from 'vite';

const directory = process.argv[2];
if (!directory) throw new Error('Usage: npm run build:store -- DIR');
process.env.VITE_BACKEND_URL = '/';

const options = { logLevel: 'warn' } as const;
await build({ ...options, build: { outDir: directory, emptyOutDir: true } });
await build({
  ...options,
  build: { outDir: `${directory}-server`, emptyOutDir: true, ssr: 'src/entry-server.tsx' },
});
