import { addDays } from './dates';
import { directionsOf } from './srs';
import type { Card, Review } from './types';

/** Consecutive study days ending today (or yesterday if not studied yet today). */
export function streak(reviews: Iterable<Review>, today: string): number {
  const days = new Set<string>();
  for (const r of reviews) days.add(r.day);
  let cur = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(cur)) {
    n++;
    cur = addDays(cur, -1);
  }
  return n;
}

/** Share of mature reviews (card was in Review state) answered without "Again", in the last `days` days. */
export function retention(reviews: Iterable<Review>, today: string, days = 30): number | null {
  const from = addDays(today, -(days - 1));
  let total = 0;
  let ok = 0;
  for (const r of reviews) {
    if (r.state !== 2 || r.day < from || r.day > today) continue;
    total++;
    if (r.rating > 1) ok++;
  }
  return total ? ok / total : null;
}

/** Reviews per day for the last `days` days, oldest first. */
export function reviewsPerDay(reviews: Iterable<Review>, today: string, days = 30): { day: string; count: number }[] {
  const map = new Map<string, number>();
  for (const r of reviews) map.set(r.day, (map.get(r.day) ?? 0) + 1);
  const out: { day: string; count: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    out.push({ day, count: map.get(day) ?? 0 });
  }
  return out;
}

/** Number of non-new items coming due on each of the next `days` days (index 0 = today, includes overdue). */
export function dueForecast(cards: Iterable<Card>, dayOf: (ms: number) => string, today: string, days = 7): number[] {
  const out = new Array(days).fill(0);
  const index = new Map<string, number>();
  for (let i = 0; i < days; i++) index.set(addDays(today, i), i);
  for (const c of cards) {
    if (c.deleted) continue;
    for (const dir of directionsOf(c)) {
      const s = c.srs[dir];
      if (!s || s.state === 0) continue;
      const d = dayOf(s.due);
      if (d < today) out[0]++;
      else if (index.has(d)) out[index.get(d)!]++;
    }
  }
  return out;
}

/** Counts of items per FSRS state bucket. */
export function stateBreakdown(cards: Iterable<Card>) {
  const res = { new: 0, learning: 0, review: 0, mature: 0 };
  for (const c of cards) {
    if (c.deleted) continue;
    for (const dir of directionsOf(c)) {
      const s = c.srs[dir];
      if (!s) continue;
      if (s.state === 0) res.new++;
      else if (s.state === 2 && s.scheduled_days >= 21) res.mature++;
      else if (s.state === 2) res.review++;
      else res.learning++;
    }
  }
  return res;
}
