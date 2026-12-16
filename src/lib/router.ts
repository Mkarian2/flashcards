/** Minimal hash router (works on GitHub Pages without server config). */

export type Route =
  | { name: 'home' }
  | { name: 'collection'; id: string }
  | { name: 'newCard'; collectionId: string | null }
  | { name: 'editCard'; id: string }
  | { name: 'study'; collectionId: string | null }
  | { name: 'stats' }
  | { name: 'settings' }
  | { name: 'import'; collectionId: string | null };

export function parse(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const [a, b, c] = parts;
  if (a === 'c' && b && c === 'new') return { name: 'newCard', collectionId: b };
  if (a === 'c' && b) return { name: 'collection', id: b };
  if (a === 'new') return { name: 'newCard', collectionId: null };
  if (a === 'card' && b) return { name: 'editCard', id: b };
  if (a === 'study') return { name: 'study', collectionId: b ?? null };
  if (a === 'stats') return { name: 'stats' };
  if (a === 'settings') return { name: 'settings' };
  if (a === 'import') return { name: 'import', collectionId: b ?? null };
  return { name: 'home' };
}

export const href = {
  home: () => '#/',
  collection: (id: string) => `#/c/${encodeURIComponent(id)}`,
  newCard: (collectionId: string | null) => (collectionId ? `#/c/${encodeURIComponent(collectionId)}/new` : '#/new'),
  editCard: (id: string) => `#/card/${encodeURIComponent(id)}`,
  study: (collectionId: string | null) => (collectionId ? `#/study/${encodeURIComponent(collectionId)}` : '#/study'),
  stats: () => '#/stats',
  settings: () => '#/settings',
  import: (collectionId: string | null) => (collectionId ? `#/import/${encodeURIComponent(collectionId)}` : '#/import'),
};

export function go(h: string, replace = false) {
  if (replace) history.replaceState(null, '', h);
  else location.hash = h;
  if (replace) window.dispatchEvent(new HashChangeEvent('hashchange'));
}
