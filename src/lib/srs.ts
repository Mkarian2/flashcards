import { createEmptyCard, fsrs, generatorParameters, type Card as FsrsCard, type Grade } from 'ts-fsrs';
import type { Card, CardType, Direction, SrsState } from './types';

const scheduler = fsrs(generatorParameters({ enable_fuzz: true, enable_short_term: true }));

export function toFsrs(s: SrsState): FsrsCard {
  return {
    due: new Date(s.due),
    stability: s.stability,
    difficulty: s.difficulty,
    elapsed_days: s.elapsed_days,
    scheduled_days: s.scheduled_days,
    learning_steps: s.learning_steps,
    reps: s.reps,
    lapses: s.lapses,
    state: s.state,
    last_review: s.last_review == null ? undefined : new Date(s.last_review),
  };
}

export function fromFsrs(c: FsrsCard): SrsState {
  return {
    due: c.due.getTime(),
    stability: c.stability,
    difficulty: c.difficulty,
    elapsed_days: c.elapsed_days,
    scheduled_days: c.scheduled_days,
    learning_steps: c.learning_steps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state,
    last_review: c.last_review ? c.last_review.getTime() : null,
  };
}

export function newSrsState(now: number): SrsState {
  return fromFsrs(createEmptyCard(new Date(now)));
}

/** Initial srs map for a card of the given type. */
export function initialSrs(type: CardType, now: number): Card['srs'] {
  return type === 'reversible'
    ? { forward: newSrsState(now), reverse: newSrsState(now) }
    : { forward: newSrsState(now) };
}

/** Adjust an existing srs map when a card's type changes (keeps progress where possible). */
export function srsForType(type: CardType, srs: Card['srs'], now: number): Card['srs'] {
  if (type === 'reversible') return { forward: srs.forward, reverse: srs.reverse ?? newSrsState(now) };
  return { forward: srs.forward };
}

export function directionsOf(card: Pick<Card, 'type'>): Direction[] {
  return card.type === 'reversible' ? ['forward', 'reverse'] : ['forward'];
}

/** Earliest due over all directions. */
export function cardDue(srs: Card['srs']): number {
  return Math.min(srs.forward.due, srs.reverse?.due ?? Infinity);
}

/** Preview the next state for each rating. */
export function preview(s: SrsState, now: number): Record<Grade, SrsState> {
  const rec = scheduler.repeat(toFsrs(s), new Date(now));
  return {
    1: fromFsrs(rec[1].card),
    2: fromFsrs(rec[2].card),
    3: fromFsrs(rec[3].card),
    4: fromFsrs(rec[4].card),
  } as Record<Grade, SrsState>;
}

export function grade(s: SrsState, rating: Grade, now: number): SrsState {
  return fromFsrs(scheduler.next(toFsrs(s), new Date(now), rating).card);
}

/** Human-friendly interval, e.g. "10 min", "3 h", "4 d", "2 mo", "1.5 y". */
export function formatInterval(ms: number, units = { min: 'min', h: 'h', d: 'd', mo: 'mo', y: 'y' }): string {
  const min = Math.max(1, Math.round(ms / 60000));
  if (min < 60) return `${min} ${units.min}`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} ${units.h}`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d} ${units.d}`;
  const mo = Math.round(d / 30);
  if (d < 365) return `${mo} ${units.mo}`;
  const y = Math.round((d / 365) * 10) / 10;
  return `${y} ${units.y}`;
}
