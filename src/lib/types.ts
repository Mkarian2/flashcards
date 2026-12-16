/** Shared domain types. Mirrors docs/data-model.md. */

export type CardType = 'basic' | 'reversible' | 'typed';
export type Direction = 'forward' | 'reverse';
export type Lang = 'fr' | 'en';

/** FSRS scheduling state for one direction of a card. Dates are ms epoch. */
export interface SrsState {
  due: number;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number; // 0 New, 1 Learning, 2 Review, 3 Relearning
  last_review: number | null;
}

export interface Collection {
  id: string;
  name: string;
  parentId: string | null;
  order: number;
  ttsLang: string | null;
  deleted: boolean;
  createdAt: number;
  updatedAt: number; // ms, from server timestamp
}

export interface Card {
  id: string;
  collectionId: string;
  type: CardType;
  front: string;
  back: string;
  srs: { forward: SrsState; reverse?: SrsState };
  due: number;
  deleted: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Review {
  id: string;
  cardId: string;
  collectionId: string;
  direction: Direction;
  rating: 1 | 2 | 3 | 4;
  state: number;
  reviewedAt: number;
  day: string;
  updatedAt: number;
}

export interface Settings {
  language: Lang;
  newCardsPerDay: number;
  reminderEnabled: boolean;
  reminderHour: number;
  timezone: string;
}

/** Due timestamp used for tombstones so they never count as due. */
export const TOMBSTONE_DUE = 9e15;
