/**
 * Firestore Security Rules tests.
 *
 * Requires the Firestore emulator running on 127.0.0.1:8080, e.g.:
 *   firebase emulators:exec --only firestore --project demo-flashcards "npx vitest run tests/rules"
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';

const PROJECT_ID = 'demo-flashcards';
const ALICE = 'alice';
const BOB = 'bob';

let testEnv: RulesTestEnvironment;

function dbFor(uid: string | null): Firestore {
  const ctx = uid ? testEnv.authenticatedContext(uid) : testEnv.unauthenticatedContext();
  return ctx.firestore() as unknown as Firestore;
}

/** Seed data bypassing rules (simulates admin / previous valid writes). */
async function seed(path: string, data: Record<string, unknown>): Promise<void> {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore() as unknown as Firestore, path), data);
  });
}

// ---------------------------------------------------------------------------
// Valid payload factories
// ---------------------------------------------------------------------------

const settings = (over: Record<string, unknown> = {}) => ({
  language: 'fr',
  newCardsPerDay: 20,
  reminderEnabled: true,
  reminderHour: 9,
  timezone: 'Europe/Paris',
  updatedAt: serverTimestamp(),
  ...over,
});

const coll = (over: Record<string, unknown> = {}) => ({
  name: 'Vocabulaire',
  parentId: null,
  order: 1.5,
  ttsLang: 'fr-FR',
  deleted: false,
  createdAt: 1_700_000_000_000,
  updatedAt: serverTimestamp(),
  ...over,
});

const card = (over: Record<string, unknown> = {}) => ({
  collectionId: 'c1',
  type: 'basic',
  front: '<p>bonjour</p>',
  back: '<p>hello</p>',
  srs: { forward: { stability: 1.2, difficulty: 5, due: 1_700_000_000_000, lastReview: null } },
  due: 1_700_000_000_000,
  deleted: false,
  createdAt: 1_700_000_000_000,
  updatedAt: serverTimestamp(),
  ...over,
});

const review = (over: Record<string, unknown> = {}) => ({
  cardId: 'k1',
  collectionId: 'c1',
  direction: 'forward',
  rating: 3,
  state: 2,
  reviewedAt: 1_700_000_000_000,
  day: '2026-10-27',
  updatedAt: serverTimestamp(),
  ...over,
});

const fcm = (over: Record<string, unknown> = {}) => ({
  token: 'fcm-token-abc',
  userAgent: 'Mozilla/5.0',
  createdAt: serverTimestamp(),
  ...over,
});

/** Variant with updatedAt/createdAt as a concrete (non-server) timestamp, used when seeding. */
const seeded = <T extends Record<string, unknown>>(data: T, field = 'updatedAt') => ({
  ...data,
  [field]: Timestamp.fromMillis(1_700_000_000_000),
});

// ---------------------------------------------------------------------------

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      host: '127.0.0.1',
      port: 8080,
      rules: readFileSync(fileURLToPath(new URL('../../firestore.rules', import.meta.url)), 'utf8'),
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

afterAll(async () => {
  await testEnv?.cleanup();
});

// ===========================================================================
// Global / default deny
// ===========================================================================
describe('default deny', () => {
  it('denies unknown top-level collections even when signed in', async () => {
    const db = dbFor(ALICE);
    await assertFails(setDoc(doc(db, 'public/x'), { a: 1 }));
    await assertFails(getDoc(doc(db, 'public/x')));
  });

  it('denies unknown subcollections under own user', async () => {
    const db = dbFor(ALICE);
    await assertFails(setDoc(doc(db, `users/${ALICE}/secrets/x`), { a: 1 }));
    await assertFails(getDoc(doc(db, `users/${ALICE}/secrets/x`)));
  });

  it('denies listing the users collection', async () => {
    await assertFails(getDocs(collection(dbFor(ALICE), 'users')));
  });

  it('denies unauthenticated access to everything', async () => {
    await seed(`users/${ALICE}`, seeded(settings()));
    const db = dbFor(null);
    await assertFails(getDoc(doc(db, `users/${ALICE}`)));
    await assertFails(setDoc(doc(db, `users/${ALICE}`), settings()));
    await assertFails(getDocs(collection(db, `users/${ALICE}/cards`)));
  });
});

// ===========================================================================
// users/{uid} — settings
// ===========================================================================
describe('users/{uid} settings', () => {
  const path = `users/${ALICE}`;

  it('owner can create valid settings', async () => {
    await assertSucceeds(setDoc(doc(dbFor(ALICE), path), settings()));
  });

  it('owner can read own settings', async () => {
    await seed(path, seeded(settings()));
    await assertSucceeds(getDoc(doc(dbFor(ALICE), path)));
  });

  it('other user cannot read / create / update / delete', async () => {
    const bob = dbFor(BOB);
    await assertFails(setDoc(doc(bob, path), settings()));
    await seed(path, seeded(settings()));
    await assertFails(getDoc(doc(bob, path)));
    await assertFails(updateDoc(doc(bob, path), { language: 'en', updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(doc(bob, path)));
  });

  it('rejects missing required field on create', async () => {
    const { timezone: _omit, ...rest } = settings();
    await assertFails(setDoc(doc(dbFor(ALICE), path), rest));
  });

  it('rejects extra fields', async () => {
    await assertFails(setDoc(doc(dbFor(ALICE), path), settings({ isAdmin: true })));
  });

  it('rejects lastReminderDay on create', async () => {
    await assertFails(setDoc(doc(dbFor(ALICE), path), settings({ lastReminderDay: '2026-10-27' })));
  });

  it('rejects invalid enums / ranges / types', async () => {
    const db = dbFor(ALICE);
    await assertFails(setDoc(doc(db, path), settings({ language: 'de' })));
    await assertFails(setDoc(doc(db, path), settings({ newCardsPerDay: -1 })));
    await assertFails(setDoc(doc(db, path), settings({ newCardsPerDay: 1001 })));
    await assertFails(setDoc(doc(db, path), settings({ newCardsPerDay: 2.5 })));
    await assertFails(setDoc(doc(db, path), settings({ reminderHour: 24 })));
    await assertFails(setDoc(doc(db, path), settings({ reminderEnabled: 'yes' })));
    await assertFails(setDoc(doc(db, path), settings({ timezone: 'x'.repeat(65) })));
    await assertFails(setDoc(doc(db, path), settings({ timezone: 42 })));
  });

  it('rejects updatedAt that is not request.time', async () => {
    await assertFails(
      setDoc(doc(dbFor(ALICE), path), settings({ updatedAt: Timestamp.fromMillis(1_000) })),
    );
  });

  it('owner can partially update with updateDoc', async () => {
    await seed(path, seeded(settings()));
    await assertSucceeds(
      updateDoc(doc(dbFor(ALICE), path), { reminderHour: 20, updatedAt: serverTimestamp() }),
    );
  });

  it('update without fresh updatedAt is denied', async () => {
    await seed(path, seeded(settings()));
    await assertFails(updateDoc(doc(dbFor(ALICE), path), { reminderHour: 20 }));
  });

  it('owner can update while preserving admin-written lastReminderDay', async () => {
    await seed(path, seeded(settings({ lastReminderDay: '2026-10-26' })));
    await assertSucceeds(
      updateDoc(doc(dbFor(ALICE), path), { language: 'en', updatedAt: serverTimestamp() }),
    );
    await assertSucceeds(
      setDoc(doc(dbFor(ALICE), path), settings({ language: 'fr' }), { merge: true }),
    );
  });

  it('client cannot add, change or remove lastReminderDay', async () => {
    const db = dbFor(ALICE);
    await seed(path, seeded(settings()));
    await assertFails(
      updateDoc(doc(db, path), { lastReminderDay: '2026-10-27', updatedAt: serverTimestamp() }),
    );
    await seed(path, seeded(settings({ lastReminderDay: '2026-10-26' })));
    await assertFails(
      updateDoc(doc(db, path), { lastReminderDay: '2026-10-27', updatedAt: serverTimestamp() }),
    );
    await assertFails(
      updateDoc(doc(db, path), { lastReminderDay: deleteField(), updatedAt: serverTimestamp() }),
    );
  });

  it('update cannot break the schema', async () => {
    const db = dbFor(ALICE);
    await seed(path, seeded(settings()));
    await assertFails(updateDoc(doc(db, path), { timezone: deleteField(), updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(db, path), { timezone: 'x'.repeat(10_000), updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(db, path), { role: 'admin', updatedAt: serverTimestamp() }));
  });

  it('owner cannot delete settings', async () => {
    await seed(path, seeded(settings()));
    await assertFails(deleteDoc(doc(dbFor(ALICE), path)));
  });
});

// ===========================================================================
// users/{uid}/collections/{collectionId}
// ===========================================================================
describe('collections', () => {
  const path = `users/${ALICE}/collections/c1`;

  it('owner can create, read, list (sync query), update and hard-delete', async () => {
    const db = dbFor(ALICE);
    await assertSucceeds(setDoc(doc(db, path), coll()));
    await assertSucceeds(getDoc(doc(db, path)));
    await assertSucceeds(
      getDocs(
        query(
          collection(db, `users/${ALICE}/collections`),
          where('updatedAt', '>', Timestamp.fromMillis(0)),
          orderBy('updatedAt'),
        ),
      ),
    );
    await assertSucceeds(updateDoc(doc(db, path), { name: 'Renamed', updatedAt: serverTimestamp() }));
    await assertSucceeds(deleteDoc(doc(db, path)));
  });

  it('accepts nested collections and null ttsLang', async () => {
    await assertSucceeds(
      setDoc(doc(dbFor(ALICE), `users/${ALICE}/collections/c2`), coll({ parentId: 'c1', ttsLang: null })),
    );
  });

  it('tombstone may have an empty name; live collection may not', async () => {
    const db = dbFor(ALICE);
    await assertFails(setDoc(doc(db, path), coll({ name: '' })));
    await assertSucceeds(setDoc(doc(db, path), coll({ name: '', deleted: true })));
  });

  it('owner can tombstone via full setDoc', async () => {
    await seed(path, seeded(coll()));
    await assertSucceeds(setDoc(doc(dbFor(ALICE), path), coll({ name: '', deleted: true })));
  });

  it('other user cannot read / list / write / delete', async () => {
    const bob = dbFor(BOB);
    await assertFails(setDoc(doc(bob, path), coll()));
    await seed(path, seeded(coll()));
    await assertFails(getDoc(doc(bob, path)));
    await assertFails(getDocs(collection(bob, `users/${ALICE}/collections`)));
    await assertFails(updateDoc(doc(bob, path), { name: 'x', updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(doc(bob, path)));
  });

  it('rejects invalid data', async () => {
    const db = dbFor(ALICE);
    await assertFails(setDoc(doc(db, path), coll({ name: 'x'.repeat(201) })));
    await assertFails(setDoc(doc(db, path), coll({ parentId: 123 })));
    await assertFails(setDoc(doc(db, path), coll({ parentId: 'c1' }))); // self-parent
    await assertFails(setDoc(doc(db, path), coll({ order: '1' })));
    await assertFails(setDoc(doc(db, path), coll({ ttsLang: 'x'.repeat(21) })));
    await assertFails(setDoc(doc(db, path), coll({ deleted: 'no' })));
    await assertFails(setDoc(doc(db, path), coll({ createdAt: 'yesterday' })));
    await assertFails(setDoc(doc(db, path), coll({ updatedAt: Timestamp.fromMillis(5) })));
    await assertFails(setDoc(doc(db, path), coll({ extra: true })));
    const { order: _o, ...noOrder } = coll();
    await assertFails(setDoc(doc(db, path), noOrder));
  });

  it('update cannot change createdAt, drop fields, or skip updatedAt', async () => {
    const db = dbFor(ALICE);
    await seed(path, seeded(coll()));
    await assertFails(updateDoc(doc(db, path), { createdAt: 1, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(db, path), { order: deleteField(), updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(db, path), { name: 'no timestamp' }));
    await assertFails(updateDoc(doc(db, path), { name: 'x'.repeat(5000), updatedAt: serverTimestamp() }));
  });
});

// ===========================================================================
// users/{uid}/cards/{cardId}
// ===========================================================================
describe('cards', () => {
  const path = `users/${ALICE}/cards/k1`;

  it('owner can create, read, query, update and hard-delete', async () => {
    const db = dbFor(ALICE);
    await assertSucceeds(setDoc(doc(db, path), card()));
    await assertSucceeds(getDoc(doc(db, path)));
    await assertSucceeds(
      getDocs(query(collection(db, `users/${ALICE}/cards`), where('updatedAt', '>', Timestamp.fromMillis(0)))),
    );
    await assertSucceeds(
      updateDoc(doc(db, path), {
        srs: { forward: { stability: 2 }, reverse: { stability: 1 } },
        due: 1_800_000_000_000,
        updatedAt: serverTimestamp(),
      }),
    );
    await assertSucceeds(deleteDoc(doc(db, path)));
  });

  it('accepts all card types, reverse srs, empty front/back and tombstones', async () => {
    const db = dbFor(ALICE);
    await assertSucceeds(setDoc(doc(db, `users/${ALICE}/cards/a`), card({ type: 'reversible', srs: { forward: {}, reverse: {} } })));
    await assertSucceeds(setDoc(doc(db, `users/${ALICE}/cards/b`), card({ type: 'typed' })));
    await assertSucceeds(setDoc(doc(db, `users/${ALICE}/cards/c`), card({ front: '', back: '', deleted: true, due: 9e15 })));
  });

  it('accepts front/back at the 100 000 char limit', async () => {
    await assertSucceeds(
      setDoc(doc(dbFor(ALICE), path), card({ front: 'a'.repeat(100_000), back: 'b'.repeat(100_000) })),
    );
  });

  it('other user cannot read / list / write / delete', async () => {
    const bob = dbFor(BOB);
    await assertFails(setDoc(doc(bob, path), card()));
    await seed(path, seeded(card()));
    await assertFails(getDoc(doc(bob, path)));
    await assertFails(getDocs(collection(bob, `users/${ALICE}/cards`)));
    await assertFails(updateDoc(doc(bob, path), { front: 'x', updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(doc(bob, path)));
  });

  it('rejects invalid data', async () => {
    const db = dbFor(ALICE);
    await assertFails(setDoc(doc(db, path), card({ type: 'cloze' })));
    await assertFails(setDoc(doc(db, path), card({ front: 'a'.repeat(100_001) })));
    await assertFails(setDoc(doc(db, path), card({ back: 42 })));
    await assertFails(setDoc(doc(db, path), card({ collectionId: '' })));
    await assertFails(setDoc(doc(db, path), card({ collectionId: 'x'.repeat(129) })));
    await assertFails(setDoc(doc(db, path), card({ srs: 'nope' })));
    await assertFails(setDoc(doc(db, path), card({ srs: {} }))); // forward required
    await assertFails(setDoc(doc(db, path), card({ srs: { forward: 1 } })));
    await assertFails(setDoc(doc(db, path), card({ srs: { forward: {}, reverse: 'x' } })));
    await assertFails(setDoc(doc(db, path), card({ srs: { forward: {}, sideways: {} } })));
    await assertFails(setDoc(doc(db, path), card({ due: 'tomorrow' })));
    await assertFails(setDoc(doc(db, path), card({ deleted: 1 })));
    await assertFails(setDoc(doc(db, path), card({ updatedAt: Timestamp.now() })));
    await assertFails(setDoc(doc(db, path), card({ ownerId: BOB })));
  });

  it('rejects oversized FSRS state maps', async () => {
    const big: Record<string, number> = {};
    for (let i = 0; i < 33; i++) big[`k${i}`] = i;
    await assertFails(setDoc(doc(dbFor(ALICE), path), card({ srs: { forward: big } })));
  });

  it('update cannot change createdAt, drop fields, or skip updatedAt', async () => {
    const db = dbFor(ALICE);
    await seed(path, seeded(card()));
    await assertFails(updateDoc(doc(db, path), { createdAt: 0, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(db, path), { srs: deleteField(), updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(db, path), { front: 'no ts' }));
    await assertFails(updateDoc(doc(db, path), { front: 'a'.repeat(100_001), updatedAt: serverTimestamp() }));
  });
});

// ===========================================================================
// users/{uid}/reviews/{reviewId}
// ===========================================================================
describe('reviews', () => {
  const path = `users/${ALICE}/reviews/r1`;

  it('owner can create, read, query and delete', async () => {
    const db = dbFor(ALICE);
    await assertSucceeds(setDoc(doc(db, path), review()));
    await assertSucceeds(getDoc(doc(db, path)));
    await assertSucceeds(
      getDocs(query(collection(db, `users/${ALICE}/reviews`), where('updatedAt', '>', Timestamp.fromMillis(0)))),
    );
    await assertSucceeds(deleteDoc(doc(db, path)));
  });

  it('reviews are immutable (update denied, including full overwrite)', async () => {
    const db = dbFor(ALICE);
    await seed(path, seeded(review()));
    await assertFails(updateDoc(doc(db, path), { rating: 4, updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(db, path), review({ rating: 1 })));
  });

  it('other user cannot read / list / create / delete', async () => {
    const bob = dbFor(BOB);
    await assertFails(setDoc(doc(bob, path), review()));
    await seed(path, seeded(review()));
    await assertFails(getDoc(doc(bob, path)));
    await assertFails(getDocs(collection(bob, `users/${ALICE}/reviews`)));
    await assertFails(deleteDoc(doc(bob, path)));
  });

  it('rejects invalid data', async () => {
    const db = dbFor(ALICE);
    await assertFails(setDoc(doc(db, path), review({ direction: 'up' })));
    await assertFails(setDoc(doc(db, path), review({ rating: 0 })));
    await assertFails(setDoc(doc(db, path), review({ rating: 5 })));
    await assertFails(setDoc(doc(db, path), review({ rating: 2.5 })));
    await assertFails(setDoc(doc(db, path), review({ state: 4 })));
    await assertFails(setDoc(doc(db, path), review({ state: -1 })));
    await assertFails(setDoc(doc(db, path), review({ day: '2026-1-27' })));
    await assertFails(setDoc(doc(db, path), review({ day: '27/10/2026' })));
    await assertFails(setDoc(doc(db, path), review({ day: '2026-10-27T00' })));
    await assertFails(setDoc(doc(db, path), review({ cardId: 'x'.repeat(129) })));
    await assertFails(setDoc(doc(db, path), review({ collectionId: 7 })));
    await assertFails(setDoc(doc(db, path), review({ reviewedAt: 'now' })));
    await assertFails(setDoc(doc(db, path), review({ updatedAt: Timestamp.now() })));
    await assertFails(setDoc(doc(db, path), review({ extra: 'x' })));
    const { day: _d, ...noDay } = review();
    await assertFails(setDoc(doc(db, path), noDay));
  });
});

// ===========================================================================
// users/{uid}/fcmTokens/{tokenId}
// ===========================================================================
describe('fcmTokens', () => {
  const path = `users/${ALICE}/fcmTokens/t1`;

  it('owner can create, read, update and delete', async () => {
    const db = dbFor(ALICE);
    await assertSucceeds(setDoc(doc(db, path), fcm()));
    await assertSucceeds(getDoc(doc(db, path)));
    await assertSucceeds(setDoc(doc(db, path), fcm({ userAgent: 'Chrome' })));
    await assertSucceeds(deleteDoc(doc(db, path)));
  });

  it('other user cannot read / list / write / delete', async () => {
    const bob = dbFor(BOB);
    await assertFails(setDoc(doc(bob, path), fcm()));
    await seed(path, seeded(fcm(), 'createdAt'));
    await assertFails(getDoc(doc(bob, path)));
    await assertFails(getDocs(collection(bob, `users/${ALICE}/fcmTokens`)));
    await assertFails(setDoc(doc(bob, path), fcm()));
    await assertFails(deleteDoc(doc(bob, path)));
  });

  it('rejects invalid data', async () => {
    const db = dbFor(ALICE);
    await assertFails(setDoc(doc(db, path), fcm({ token: '' })));
    await assertFails(setDoc(doc(db, path), fcm({ token: 'x'.repeat(4097) })));
    await assertFails(setDoc(doc(db, path), fcm({ userAgent: 'x'.repeat(513) })));
    await assertFails(setDoc(doc(db, path), fcm({ createdAt: Timestamp.fromMillis(1) })));
    await assertFails(setDoc(doc(db, path), fcm({ extra: 1 })));
    const { userAgent: _u, ...noUa } = fcm();
    await assertFails(setDoc(doc(db, path), noUa));
  });

  it('update must keep the same shape with fresh createdAt', async () => {
    const db = dbFor(ALICE);
    await seed(path, seeded(fcm(), 'createdAt'));
    await assertFails(updateDoc(doc(db, path), { userAgent: 'Firefox' })); // stale createdAt
    await assertSucceeds(updateDoc(doc(db, path), { userAgent: 'Firefox', createdAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(db, path), { token: deleteField(), createdAt: serverTimestamp() }));
  });
});
