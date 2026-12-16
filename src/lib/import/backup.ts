import type { Card, Collection, Review } from '../types';

export interface Backup {
  app: 'flashcards';
  version: 1;
  exportedAt: string;
  collections: Collection[];
  cards: Card[];
  reviews: Review[];
}

export function makeBackup(collections: Iterable<Collection>, cards: Iterable<Card>, reviews: Iterable<Review>): Backup {
  return {
    app: 'flashcards',
    version: 1,
    exportedAt: new Date().toISOString(),
    collections: [...collections].filter((c) => !c.deleted),
    cards: [...cards].filter((c) => !c.deleted),
    reviews: [...reviews],
  };
}

const str = (v: unknown, max: number) => typeof v === 'string' && v.length <= max;
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);

/** Validates and normalizes a parsed backup file. Throws on invalid content. */
export function parseBackup(raw: unknown): Backup {
  const b = raw as Partial<Backup>;
  if (!b || b.app !== 'flashcards' || b.version !== 1) throw new Error('Not a Flashcards backup file');
  const collections = (b.collections ?? []).filter(
    (c) => str(c.id, 128) && str(c.name, 200) && c.name.length > 0 && (c.parentId === null || str(c.parentId, 128)),
  ).map((c) => ({
    id: c.id,
    name: c.name,
    parentId: c.parentId,
    order: num(c.order) ? c.order : 0,
    ttsLang: str(c.ttsLang, 20) ? c.ttsLang : null,
    deleted: false,
    createdAt: num(c.createdAt) ? c.createdAt : Date.now(),
    updatedAt: 0,
  }));
  const cards = (b.cards ?? []).filter(
    (c) =>
      str(c.id, 128) &&
      str(c.collectionId, 128) &&
      ['basic', 'reversible', 'typed'].includes(c.type) &&
      str(c.front, 100000) &&
      str(c.back, 100000) &&
      c.srs && typeof c.srs.forward === 'object' && num(c.due),
  ).map((c) => ({
    id: c.id,
    collectionId: c.collectionId,
    type: c.type,
    front: c.front,
    back: c.back,
    srs: c.type === 'reversible' && c.srs.reverse ? { forward: c.srs.forward, reverse: c.srs.reverse } : { forward: c.srs.forward },
    due: c.due,
    deleted: false,
    createdAt: num(c.createdAt) ? c.createdAt : Date.now(),
    updatedAt: 0,
  }));
  const reviews = (b.reviews ?? []).filter(
    (r) =>
      str(r.id, 128) && str(r.cardId, 128) && str(r.collectionId, 128) &&
      (r.direction === 'forward' || r.direction === 'reverse') &&
      [1, 2, 3, 4].includes(r.rating) && [0, 1, 2, 3].includes(r.state) &&
      num(r.reviewedAt) && /^\d{4}-\d{2}-\d{2}$/.test(r.day),
  ).map((r) => ({
    id: r.id, cardId: r.cardId, collectionId: r.collectionId, direction: r.direction, rating: r.rating,
    state: r.state, reviewedAt: r.reviewedAt, day: r.day, updatedAt: 0,
  }));
  return { app: 'flashcards', version: 1, exportedAt: b.exportedAt ?? '', collections, cards, reviews };
}

export function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
