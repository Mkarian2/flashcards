import { directionsOf } from './srs';
import type { Card, Direction, Review, SrsState } from './types';

export interface StudyItem {
  card: Card;
  dir: Direction;
  srs: SrsState;
}

/** How far ahead (ms) learning cards may be shown when nothing else is left. */
export const LEARN_AHEAD_MS = 20 * 60 * 1000;

export interface QueueCounts {
  due: number; // learning + review items due now / today
  newAvailable: number; // new items shown today, respecting the daily limit
  newTotal: number; // all new items in scope
}

/** Number of new items already introduced today (global, all collections). */
export function newStudiedToday(reviews: Iterable<Review>, today: string): number {
  let n = 0;
  for (const r of reviews) if (r.day === today && r.state === 0) n++;
  return n;
}

function isDue(s: SrsState, now: number, endOfDay: number): boolean {
  if (s.state === 0) return false;
  // Review cards: due any time today. (Re)learning cards: due now (plus learn-ahead).
  return s.state === 2 ? s.due <= endOfDay : s.due <= now + LEARN_AHEAD_MS;
}

/** Splits the items of the given cards into due and new lists. */
export function classify(cards: Iterable<Card>, now: number, endOfDay: number) {
  const due: StudyItem[] = [];
  const fresh: StudyItem[] = [];
  for (const card of cards) {
    if (card.deleted) continue;
    for (const dir of directionsOf(card)) {
      const srs = card.srs[dir];
      if (!srs) continue;
      if (srs.state === 0) fresh.push({ card, dir, srs });
      else if (isDue(srs, now, endOfDay)) due.push({ card, dir, srs });
    }
  }
  due.sort((a, b) => a.srs.due - b.srs.due);
  // New cards in creation order; forward before reverse for the same card.
  fresh.sort((a, b) => a.card.createdAt - b.card.createdAt || (a.dir === 'forward' ? -1 : 1));
  return { due, fresh };
}

export function counts(cards: Iterable<Card>, now: number, endOfDay: number, newLeft: number): QueueCounts {
  const { due, fresh } = classify(cards, now, endOfDay);
  return { due: due.length, newAvailable: Math.min(Math.max(0, newLeft), fresh.length), newTotal: fresh.length };
}

/**
 * Builds a session: due items first (most overdue first), then new items interleaved
 * up to the daily limit. Siblings (both directions of one card) are spread apart.
 */
export function buildQueue(cards: Iterable<Card>, now: number, endOfDay: number, newLeft: number): StudyItem[] {
  const { due, fresh } = classify(cards, now, endOfDay);
  const newItems = fresh.slice(0, Math.max(0, newLeft));
  const out: StudyItem[] = [];
  // Interleave: one new card after every few reviews so sessions don't end with only new cards.
  const ratio = newItems.length ? Math.max(1, Math.floor(due.length / newItems.length)) : 0;
  let di = 0;
  let ni = 0;
  while (di < due.length || ni < newItems.length) {
    for (let k = 0; k < ratio && di < due.length; k++) out.push(due[di++]);
    if (ni < newItems.length) out.push(newItems[ni++]);
    if (!ratio) while (di < due.length) out.push(due[di++]);
  }
  return spreadSiblings(out);
}

/** Avoid showing the two directions of a card back-to-back. */
export function spreadSiblings(items: StudyItem[]): StudyItem[] {
  const out = items.slice();
  for (let i = 1; i < out.length; i++) {
    if (out[i].card.id === out[i - 1].card.id) {
      const j = out.findIndex((it, k) => k > i && it.card.id !== out[i].card.id);
      if (j > 0) [out[i], out[j]] = [out[j], out[i]];
    }
  }
  return out;
}
