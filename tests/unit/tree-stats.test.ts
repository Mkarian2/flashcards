import { describe, expect, it } from 'vitest';
import { CollectionTree } from '../../src/lib/tree';
import { dueForecast, retention, reviewsPerDay, streak } from '../../src/lib/stats';
import { addDays } from '../../src/lib/dates';
import type { Collection, Review } from '../../src/lib/types';

const col = (id: string, parentId: string | null, extra: Partial<Collection> = {}): Collection => ({
  id, name: id, parentId, order: 0, ttsLang: null, deleted: false, createdAt: 0, updatedAt: 0, ...extra,
});

describe('collection tree', () => {
  const tree = new CollectionTree([
    col('bio', null, { ttsLang: 'fr-FR' }),
    col('cells', 'bio'),
    col('mito', 'cells'),
    col('lang', null),
    col('gone', 'bio', { deleted: true }),
    col('orphan', 'missing'),
  ]);

  it('builds children and subtrees', () => {
    expect(tree.childrenOf(null).map((c) => c.id).sort()).toEqual(['bio', 'lang', 'orphan']);
    expect([...tree.subtreeIds('bio')].sort()).toEqual(['bio', 'cells', 'mito']);
  });

  it('computes paths and inherited tts language', () => {
    expect(tree.path('mito').map((c) => c.id)).toEqual(['bio', 'cells', 'mito']);
    expect(tree.ttsLang('mito')).toBe('fr-FR');
    expect(tree.ttsLang('lang')).toBeNull();
  });

  it('prevents moving into own subtree', () => {
    expect(tree.canMove('bio', 'mito')).toBe(false);
    expect(tree.canMove('bio', 'bio')).toBe(false);
    expect(tree.canMove('mito', 'lang')).toBe(true);
    expect(tree.canMove('mito', null)).toBe(true);
  });

  it('flattens depth-first', () => {
    const flat = tree.flatten().map(({ c, depth }) => `${depth}:${c.id}`);
    expect(flat.indexOf('0:bio')).toBeLessThan(flat.indexOf('1:cells'));
    expect(flat.indexOf('1:cells')).toBeLessThan(flat.indexOf('2:mito'));
  });
});

describe('stats', () => {
  const today = '2026-03-10';
  const r = (day: string, rating: number, state = 2) => ({ day, rating, state }) as Review;

  it('computes streaks', () => {
    expect(streak([r(today, 3), r(addDays(today, -1), 3), r(addDays(today, -3), 3)], today)).toBe(2);
    expect(streak([r(addDays(today, -1), 3), r(addDays(today, -2), 3)], today)).toBe(2);
    expect(streak([r(addDays(today, -2), 3)], today)).toBe(0);
  });

  it('computes retention on mature reviews only', () => {
    expect(retention([r(today, 1), r(today, 3), r(today, 4), r(today, 1, 0)], today)).toBeCloseTo(2 / 3);
    expect(retention([], today)).toBeNull();
  });

  it('builds per-day series', () => {
    const s = reviewsPerDay([r(today, 3), r(today, 3), r(addDays(today, -2), 3)], today, 3);
    expect(s).toEqual([
      { day: '2026-03-08', count: 1 },
      { day: '2026-03-09', count: 0 },
      { day: today, count: 2 },
    ]);
  });

  it('forecasts due reviews', () => {
    const mk = (state: number, day: string) => ({
      id: day + state, type: 'basic', deleted: false,
      srs: { forward: { state, due: new Date(day + 'T12:00:00').getTime() } },
    }) as never;
    const f = dueForecast([mk(2, '2026-03-01'), mk(2, today), mk(2, '2026-03-12'), mk(0, today)], (ms) => new Date(ms).toISOString().slice(0, 10), today, 7);
    expect(f).toEqual([2, 0, 1, 0, 0, 0, 0]);
  });
});
