import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { structuredData } from './src/data/structured-data.ts';

/** Used by the first text on every page. */
const FONTS = ['inter-latin-wght-normal', 'playfair-display-latin-wght-normal'];

/** Preloads what main.tsx is about to import, so the browser doesn't discover it in steps. */
function preloadApp(backendUrl: string | undefined): Plugin {
  return {
    name: 'preload-app',
    apply: 'build',
    transformIndexHtml(_html, { bundle }) {
      const chunks = Object.values(bundle ?? {}).filter((file) => file.type === 'chunk');
      const root = chunks.find((chunk) => chunk.facadeModuleId?.endsWith('/src/Root.tsx'));
      if (!root) throw new Error('preload-app: Root chunk not found');
      const entry = chunks.find((chunk) => chunk.isEntry);
      const scripts = new Set([root.fileName, ...root.imports]);
      if (backendUrl === undefined) {
        const bundled = chunks.find((c) => c.facadeModuleId?.endsWith('/src/data/catalog.json'));
        if (bundled) scripts.add(bundled.fileName);
      }
      for (const known of [entry?.fileName ?? '', ...(entry?.imports ?? [])]) scripts.delete(known);
      const fonts = Object.keys(bundle ?? {}).filter((file) =>
        FONTS.some((font) => file.includes(font)),
      );
      if (fonts.length !== FONTS.length) throw new Error('preload-app: fonts not found');
      return [
        ...fonts.map((file) => ({
          tag: 'link',
          attrs: {
            rel: 'preload',
            as: 'font',
            type: 'font/woff2',
            crossorigin: true,
            href: `/${file}`,
          },
          injectTo: 'head' as const,
        })),
        ...[...scripts].map((file) => ({
          tag: 'link',
          attrs: { rel: 'modulepreload', crossorigin: true, href: `/${file}` },
          injectTo: 'head' as const,
        })),
        ...(backendUrl === undefined
          ? []
          : [
              {
                tag: 'link',
                attrs: {
                  rel: 'preload',
                  as: 'fetch',
                  crossorigin: true,
                  href: `${backendUrl.replace(/\/$/, '')}/catalog/catalog.json`,
                },
                injectTo: 'head' as const,
              },
            ]),
      ];
    },
  };
}

function businessData(): Plugin {
  return {
    name: 'business-data',
    transformIndexHtml: () => [
      {
        tag: 'script',
        attrs: { type: 'application/ld+json' },
        children: JSON.stringify(structuredData),
        injectTo: 'head',
      },
    ],
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode, isSsrBuild }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [react(), tailwindcss(), businessData(), preloadApp(env.VITE_BACKEND_URL)],
    // src/entry-server.tsx becomes one file that runs anywhere, without the site's photos.
    ssr: { noExternal: true },
    build: { copyPublicDir: !isSsrBuild },
  };
});
