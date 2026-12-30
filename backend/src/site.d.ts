/**
 * The store's pages, from src/entry-server.tsx. Bundled under this name (see infra/stack.ts): the
 * site is type-checked with its own settings, not with the backend's.
 */
declare module 'site' {
  export const render: import('./pages.ts').RenderSite;
}
