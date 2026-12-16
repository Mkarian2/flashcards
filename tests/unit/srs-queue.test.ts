import { describe, expect, it } from 'vitest';
import { cardDue, formatInterval, grade, initialSrs, preview, srsForType } from '../../src/lib/srs';
import { buildQueue, counts, newStudiedToday, spreadSiblings } from '../../src/lib/queue';
import type { Card, Review } from '../../src/lib/types';

const NOW = new Date('2026-03-10T10:00:00').getTime();
const EOD = new Date('2026-03-10T23:59:59.999').getTime();
const DAY = 86_400_000;

function card(id: string, type: Card['type'], createdAt = NOW): Card {
  const srs = initialSrs(type, createdAt);
  return { id, collectionId: 'c', type, front: 'f', back: 'b', srs, due: cardDue(srs), deleted: false, createdAt, updatedAt: 0 };
}

describe('srs', () => {
  it('creates one state per direction', () => {
    expect(Object.keys(initialSrs('basic', NOW))).toEqual(['forward']);
    expect(Object.keys(initialSrs('reversible', NOW))).toEqual(['forward', 'reverse']);
  });

  it('keeps progress when changing type', () => {
    const s = initialSrs('reversible', NOW);
    expect(srsForType('basic', s, NOW)).toEqual({ forward: s.forward });
    expect(srsForType('reversible', { forward: s.forward }, NOW).reverse?.state).toBe(0);
  });

  it('schedules longer intervals for better ratings', () => {
    const s = initialSrs('basic', NOW).forward;
    const p = preview(s, NOW);
    expect(p[1].due).toBeLessThanOrEqual(p[2].due);
    expect(p[2].due).toBeLessThanOrEqual(p[3].due);
    expect(p[3].due).toBeLessThan(p[4].due);
    const easy = grade(s, 4, NOW);
    expect(easy.state).toBe(2);
    expect(easy.reps).toBe(1);
    expect(easy.last_review).toBe(NOW);
  });

  it('formats intervals', () => {
    expect(formatInterval(60_000)).toBe('1 min');
    expect(formatInterval(10 * 60_000)).toBe('10 min');
    expect(formatInterval(3 * 3600_000)).toBe('3 h');
    expect(formatInterval(4 * DAY)).toBe('4 d');
    expect(formatInterval(60 * DAY)).toBe('2 mo');
    expect(formatInterval(400 * DAY)).toBe('1.1 y');
  });
});

describe('queue', () => {
  it('limits new cards and counts due ones', () => {
    const cards = [card('a', 'basic', NOW - 3), card('b', 'basic', NOW - 2), card('c', 'reversible', NOW - 1)];
    const reviewed = { ...cards[0], srs: { forward: { ...cards[0].srs.forward, state: 2, due: NOW - DAY } } };
    const all = [reviewed, cards[1], cards[2]];
    expect(counts(all, NOW, EOD, 2)).toEqual({ due: 1, newAvailable: 2, newTotal: 3 });
    const q = buildQueue(all, NOW, EOD, 2);
    expect(q.length).toBe(3);
    expect(q[0].card.id).toBe('a');
  });

  it('includes review cards due later today but not tomorrow', () => {
    const c = card('a', 'basic');
    const later = { ...c, srs: { forward: { ...c.srs.forward, state: 2, due: NOW + 6 * 3600_000 } } };
    const tomorrow = { ...c, id: 'b', srs: { forward: { ...c.srs.forward, state: 2, due: EOD + 1000 } } };
    expect(counts([later, tomorrow], NOW, EOD, 0).due).toBe(1);
  });

  it('ignores deleted cards', () => {
    const c = { ...card('a', 'basic'), deleted: true };
    expect(counts([c], NOW, EOD, 10).newTotal).toBe(0);
  });

  it('counts new cards studied today', () => {
    const r = (day: string, state: number) => ({ day, state }) as Review;
    expect(newStudiedToday([r('2026-03-10', 0), r('2026-03-10', 2), r('2026-03-09', 0)], '2026-03-10')).toBe(1);
  });

  it('spreads siblings apart', () => {
    const c1 = card('x', 'reversible');
    const c2 = card('y', 'basic');
    const items = [
      { card: c1, dir: 'forward' as const, srs: c1.srs.forward },
      { card: c1, dir: 'reverse' as const, srs: c1.srs.reverse! },
      { card: c2, dir: 'forward' as const, srs: c2.srs.forward },
    ];
    expect(spreadSiblings(items).map((i) => i.card.id)).toEqual(['x', 'y', 'x']);
  });
});
