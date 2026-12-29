// Solo la compilación para GitHub Pages sustituye las lecturas de Nest por JSON.
declare const STATIC_PAGES: boolean;
export const staticPages = typeof STATIC_PAGES !== 'undefined' && STATIC_PAGES;
const base = new URL(document.baseURI).pathname.replace(/\/$/, '');

export function asset(path: string) {
  return base + path;
}

export function perfumeUrl(id?: string) {
  const suffix = id === undefined ? '' : '/' + encodeURIComponent(id);
  return asset('/api/perfumes' + suffix + (staticPages ? '.json' : ''));
}
