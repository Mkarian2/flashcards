import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocsFromCache,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type DocumentReference,
  type QueryDocumentSnapshot,
  type WriteBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider } from './firebase';
import { detectLang, setLang, translate, type Key } from './i18n';
import { endOfLocalDay, localDay } from './dates';
import { buildQueue, counts, newStudiedToday, type StudyItem } from './queue';
import { cardDue, grade, initialSrs, srsForType } from './srs';
import { CollectionTree } from './tree';
import { TOMBSTONE_DUE, type Card, type CardType, type Collection, type Lang, type Review, type Settings } from './types';
import type { Grade } from 'ts-fsrs';

type Synced = 'collections' | 'cards' | 'reviews';

/** Re-fetch margin to tolerate server-timestamp ordering races between devices. */
const SYNC_MARGIN_MS = 5 * 60 * 1000;

function defaultSettings(lang: Lang): Settings {
  return {
    language: lang,
    newCardsPerDay: 20,
    reminderEnabled: false,
    reminderHour: 19,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  };
}

function millis(v: unknown): number {
  return v instanceof Timestamp ? v.toMillis() : typeof v === 'number' ? v : Date.now();
}

function fromDoc<T>(snap: QueryDocumentSnapshot<DocumentData>): T {
  const data = snap.data({ serverTimestamps: 'estimate' });
  return { ...data, id: snap.id, updatedAt: millis(data.updatedAt) } as T;
}

/** Splits many write operations into batches of at most 450 and commits them. */
function commitInBatches(ops: ((b: WriteBatch) => void)[]): Promise<void> {
  const commits: Promise<void>[] = [];
  for (let i = 0; i < ops.length; i += 450) {
    const b = writeBatch(db);
    ops.slice(i, i + 450).forEach((op) => op(b));
    commits.push(b.commit());
  }
  return Promise.all(commits).then(() => undefined);
}

class AppState {
  user = $state<User | null>(null);
  authReady = $state(false);
  dataReady = $state(false);
  online = $state(typeof navigator === 'undefined' ? true : navigator.onLine);
  lang = $state<Lang>(detectLang());
  settings = $state<Settings>(defaultSettings('fr'));
  toast = $state<{ msg: string; kind: 'info' | 'error' } | null>(null);
  /** Bumped whenever collections / cards / reviews change. */
  version = $state(0);
  now = $state(Date.now());

  readonly collections = new Map<string, Collection>();
  readonly cards = new Map<string, Card>();
  readonly reviews = new Map<string, Review>();

  private unsubs: (() => void)[] = [];
  private bumpScheduled = false;
  private toastTimer: ReturnType<typeof setTimeout> | undefined;

  tree = $derived.by(() => {
    void this.version;
    return new CollectionTree(this.collections.values());
  });

  liveCards = $derived.by(() => {
    void this.version;
    return [...this.cards.values()].filter((c) => !c.deleted);
  });

  allReviews = $derived.by(() => {
    void this.version;
    return [...this.reviews.values()];
  });

  today = $derived(localDay(this.now));
  endOfDay = $derived(endOfLocalDay(this.now));
  newLeft = $derived(Math.max(0, this.settings.newCardsPerDay - newStudiedToday(this.allReviews, this.today)));

  constructor() {
    setLang(this.lang);
    if (typeof window === 'undefined') return;
    window.addEventListener('online', () => (this.online = true));
    window.addEventListener('offline', () => (this.online = false));
    setInterval(() => (this.now = Date.now()), 30_000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.now = Date.now();
    });
    onAuthStateChanged(auth, (u) => {
      this.user = u;
      this.authReady = true;
      this.stopSync();
      if (u) this.startSync(u.uid);
    });
  }

  t = (key: Key, params?: Record<string, string | number>) => translate(this.lang, key, params);

  notify(msg: string, kind: 'info' | 'error' = 'info') {
    this.toast = { msg, kind };
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => (this.toast = null), kind === 'error' ? 6000 : 2500);
  }

  private fail = (e: unknown) => {
    console.error(e);
    this.notify(this.t('error', { msg: e instanceof Error ? e.message : String(e) }), 'error');
  };

  private bump() {
    if (this.bumpScheduled) return;
    this.bumpScheduled = true;
    queueMicrotask(() => {
      this.bumpScheduled = false;
      this.version++;
    });
  }

  // ---------- auth ----------

  async signIn() {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (e: unknown) {
      const code = (e as { code?: string }).code;
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        await signInWithRedirect(auth, googleProvider);
      } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        this.fail(e);
      }
    }
  }

  private authError(e: unknown): string {
    const code = (e as { code?: string }).code;
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return this.t('errInvalidCredential');
    }
    if (code === 'auth/email-already-in-use') return this.t('errEmailInUse');
    if (code === 'auth/weak-password') return this.t('errWeakPassword');
    if (code === 'auth/invalid-email') return this.t('errInvalidEmail');
    if (code === 'auth/too-many-requests') return this.t('errTooManyRequests');
    if (code === 'auth/operation-not-allowed') return this.t('errEmailAuthDisabled');
    return this.t('error', { msg: e instanceof Error ? e.message : String(e) });
  }

  async signInWithEmail(email: string, password: string): Promise<string | null> {
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      return null;
    } catch (e) {
      return this.authError(e);
    }
  }

  async signUpWithEmail(email: string, password: string): Promise<string | null> {
    try {
      await createUserWithEmailAndPassword(auth, email.trim(), password);
      return null;
    } catch (e) {
      return this.authError(e);
    }
  }

  async resetPassword(email: string): Promise<string | null> {
    try {
      auth.languageCode = this.lang;
      await sendPasswordResetEmail(auth, email.trim());
      return null;
    } catch (e) {
      return this.authError(e);
    }
  }

  async signOut() {
    await signOut(auth);
  }

  setLanguage(l: Lang) {
    this.lang = l;
    setLang(l);
    localStorage.setItem('lang', l);
  }

  // ---------- sync ----------

  private col(name: Synced | 'fcmTokens') {
    return collection(db, 'users', this.user!.uid, name);
  }

  private settingsRef() {
    return doc(db, 'users', this.user!.uid);
  }

  private stopSync() {
    this.unsubs.forEach((u) => u());
    this.unsubs = [];
    this.collections.clear();
    this.cards.clear();
    this.reviews.clear();
    this.dataReady = false;
    this.bump();
  }

  private async startSync(uid: string) {
    const settingsUnsub = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          this.settings = { ...defaultSettings(this.lang), ...(d as Partial<Settings>) };
          if (d.language && d.language !== this.lang) this.setLanguage(d.language);
        } else if (!snap.metadata.fromCache) {
          const s = defaultSettings(this.lang);
          this.settings = s;
          setDoc(doc(db, 'users', uid), { ...s, updatedAt: serverTimestamp() }, { merge: true }).catch(this.fail);
        }
      },
      this.fail,
    );
    this.unsubs.push(settingsUnsub);

    const targets: [Synced, Map<string, unknown>][] = [
      ['collections', this.collections],
      ['cards', this.cards],
      ['reviews', this.reviews],
    ];
    await Promise.all(targets.map(([name, map]) => this.syncCollection(uid, name, map)));
    if (this.user?.uid === uid) this.dataReady = true;
  }

  /**
   * Loads all cached docs, then listens only to docs changed since the newest cached one.
   * Resolves once the first snapshot (cache or server) has been applied.
   */
  private async syncCollection(uid: string, name: Synced, map: Map<string, unknown>) {
    const ref = collection(db, 'users', uid, name);
    let max = 0;
    try {
      const cached = await getDocsFromCache(ref);
      for (const d of cached.docs) {
        const item = fromDoc<{ id: string; updatedAt: number }>(d);
        map.set(item.id, item);
        if (!d.metadata.hasPendingWrites) max = Math.max(max, item.updatedAt);
      }
      this.bump();
    } catch {
      /* no cache available: full fetch below */
    }
    if (this.user?.uid !== uid) return;
    const since = Timestamp.fromMillis(Math.max(0, max - SYNC_MARGIN_MS));
    await new Promise<void>((resolve) => {
      let first = true;
      const unsub = onSnapshot(
        query(ref, where('updatedAt', '>', since)),
        (snap) => {
          for (const ch of snap.docChanges()) {
            if (ch.type === 'removed') map.delete(ch.doc.id);
            else map.set(ch.doc.id, fromDoc(ch.doc));
          }
          this.bump();
          if (first) {
            first = false;
            resolve();
          }
        },
        (e) => {
          this.fail(e);
          resolve();
        },
      );
      this.unsubs.push(unsub);
    });
  }

  /** Applies a change locally right away (Firestore will confirm via the listener). */
  private local<T extends { id: string }>(map: Map<string, T>, id: string, patch: object) {
    const prev = map.get(id);
    map.set(id, { ...(prev as T), ...patch, id, updatedAt: Date.now() });
    this.bump();
  }

  private write(ref: DocumentReference, data: DocumentData, merge = false) {
    const payload = { ...data, updatedAt: serverTimestamp() };
    (merge ? updateDoc(ref, payload) : setDoc(ref, payload)).catch(this.fail);
  }

  // ---------- settings ----------

  updateSettings(patch: Partial<Settings>) {
    this.settings = { ...this.settings, ...patch };
    if (patch.language) this.setLanguage(patch.language);
    setDoc(this.settingsRef(), { ...patch, updatedAt: serverTimestamp() }, { merge: true }).catch(this.fail);
  }

  // ---------- collections ----------

  createCollection(name: string, parentId: string | null): string {
    const ref = doc(this.col('collections'));
    const data = {
      name: name.trim().slice(0, 200),
      parentId,
      order: this.tree.nextOrder(parentId),
      ttsLang: null,
      deleted: false,
      createdAt: Date.now(),
    };
    this.local(this.collections, ref.id, data);
    this.write(ref, data);
    return ref.id;
  }

  updateCollection(id: string, patch: Partial<Pick<Collection, 'name' | 'parentId' | 'order' | 'ttsLang'>>) {
    if (patch.name !== undefined) patch.name = patch.name.trim().slice(0, 200);
    this.local(this.collections, id, patch);
    this.write(doc(this.col('collections'), id), patch, true);
  }

  /** Cards and sub-collection counts for a delete confirmation. */
  subtreeStats(id: string) {
    const ids = this.tree.subtreeIds(id);
    const cards = this.liveCards.filter((c) => ids.has(c.collectionId)).length;
    return { sub: ids.size - 1, cards };
  }

  deleteCollection(id: string) {
    const ids = this.tree.subtreeIds(id);
    const cards = this.liveCards.filter((c) => ids.has(c.collectionId));
    const ops: ((b: WriteBatch) => void)[] = [];
    const colTomb = { deleted: true, name: '', updatedAt: serverTimestamp() };
    const cardTomb = { deleted: true, front: '', back: '', due: TOMBSTONE_DUE, updatedAt: serverTimestamp() };
    for (const cid of ids) {
      this.local(this.collections, cid, { deleted: true, name: '' });
      ops.push((b) => b.update(doc(this.col('collections'), cid), colTomb));
    }
    for (const c of cards) {
      this.local(this.cards, c.id, { deleted: true, front: '', back: '', due: TOMBSTONE_DUE });
      ops.push((b) => b.update(doc(this.col('cards'), c.id), cardTomb));
    }
    commitInBatches(ops).catch(this.fail);
  }

  // ---------- cards ----------

  createCard(input: { collectionId: string; type: CardType; front: string; back: string }): string {
    const ref = doc(this.col('cards'));
    const now = Date.now();
    const srs = initialSrs(input.type, now);
    const data = { ...input, srs, due: cardDue(srs), deleted: false, createdAt: now };
    this.local(this.cards, ref.id, data);
    this.write(ref, data);
    return ref.id;
  }

  updateCard(id: string, patch: { collectionId?: string; type?: CardType; front?: string; back?: string }) {
    const prev = this.cards.get(id);
    if (!prev) return;
    const full: Partial<Card> = { ...patch };
    if (patch.type && patch.type !== prev.type) {
      full.srs = srsForType(patch.type, prev.srs, Date.now());
      full.due = cardDue(full.srs);
    }
    this.local(this.cards, id, full);
    this.write(doc(this.col('cards'), id), full, true);
  }

  deleteCard(id: string) {
    const tomb = { deleted: true, front: '', back: '', due: TOMBSTONE_DUE };
    this.local(this.cards, id, tomb);
    this.write(doc(this.col('cards'), id), tomb, true);
  }

  /** Bulk-creates cards (imports). Returns a promise resolving when written (or queued offline). */
  createCards(inputs: { collectionId: string; type: CardType; front: string; back: string }[]): Promise<void> {
    const now = Date.now();
    const ops = inputs.map((input, i) => {
      const ref = doc(this.col('cards'));
      const srs = initialSrs(input.type, now);
      // Spread createdAt so new cards are studied in import order.
      const data = { ...input, srs, due: cardDue(srs), deleted: false, createdAt: now + i };
      this.local(this.cards, ref.id, data);
      return (b: WriteBatch) => b.set(ref, { ...data, updatedAt: serverTimestamp() });
    });
    return this.flush(ops);
  }

  /** Creates a collection inside a batch-friendly op list (imports). */
  newCollectionOp(name: string, parentId: string | null, order: number) {
    const ref = doc(this.col('collections'));
    const data = { name: name.trim().slice(0, 200) || '?', parentId, order, ttsLang: null, deleted: false, createdAt: Date.now() };
    this.local(this.collections, ref.id, data);
    return { id: ref.id, op: (b: WriteBatch) => b.set(ref, { ...data, updatedAt: serverTimestamp() }) };
  }

  /** Commits ops; when offline, resolves immediately (writes are queued by Firestore). */
  flush(ops: ((b: WriteBatch) => void)[]): Promise<void> {
    const p = commitInBatches(ops);
    p.catch(this.fail);
    return this.online ? p.catch(() => undefined) : Promise.resolve();
  }

  /** Restores raw docs from a backup (keeps ids). */
  restore(data: { collections: Collection[]; cards: Card[]; reviews: Review[] }): Promise<void> {
    const ops: ((b: WriteBatch) => void)[] = [];
    const add = <T extends { id: string; updatedAt?: number }>(name: Synced, map: Map<string, T>, items: T[]) => {
      for (const it of items) {
        const { id, updatedAt: _u, ...rest } = it;
        void _u;
        this.local(map, id, rest);
        ops.push((b) => b.set(doc(this.col(name), id), { ...rest, updatedAt: serverTimestamp() }));
      }
    };
    add('collections', this.collections, data.collections);
    add('cards', this.cards, data.cards);
    // Reviews are immutable: only add the ones this account doesn't have yet.
    add('reviews', this.reviews, data.reviews.filter((r) => !this.reviews.has(r.id)));
    return this.flush(ops);
  }

  // ---------- study ----------

  cardsIn(collectionId: string | null): Card[] {
    if (!collectionId) return this.liveCards;
    const ids = this.tree.subtreeIds(collectionId);
    return this.liveCards.filter((c) => ids.has(c.collectionId));
  }

  countsFor(collectionId: string | null) {
    return counts(this.cardsIn(collectionId), this.now, this.endOfDay, this.newLeft);
  }

  queueFor(collectionId: string | null): StudyItem[] {
    const now = Date.now();
    return buildQueue(this.cardsIn(collectionId), now, endOfLocalDay(now), this.newLeft);
  }

  review(item: StudyItem, rating: Grade): Card {
    const now = Date.now();
    const card = this.cards.get(item.card.id) ?? item.card;
    const before = card.srs[item.dir] ?? item.srs;
    const next = grade(before, rating, now);
    const srs = { ...card.srs, [item.dir]: next };
    const due = cardDue(srs);
    this.local(this.cards, card.id, { srs, due });

    const reviewRef = doc(this.col('reviews'));
    const review = {
      cardId: card.id,
      collectionId: card.collectionId,
      direction: item.dir,
      rating,
      state: before.state,
      reviewedAt: now,
      day: localDay(now),
    };
    this.local(this.reviews, reviewRef.id, review);

    const b = writeBatch(db);
    b.update(doc(this.col('cards'), card.id), { [`srs.${item.dir}`]: next, due, updatedAt: serverTimestamp() });
    b.set(reviewRef, { ...review, updatedAt: serverTimestamp() });
    b.commit().catch(this.fail);
    return this.cards.get(card.id)!;
  }

  // ---------- push tokens ----------

  private fcmTokenId(token: string) {
    return token.replace(/[^A-Za-z0-9_-]/g, '').slice(-200) || 'token';
  }

  saveFcmToken(token: string) {
    setDoc(doc(this.col('fcmTokens'), this.fcmTokenId(token)), {
      token,
      userAgent: navigator.userAgent.slice(0, 512),
      createdAt: serverTimestamp(),
    }).catch(this.fail);
  }

  deleteFcmToken(token: string) {
    deleteDoc(doc(this.col('fcmTokens'), this.fcmTokenId(token))).catch(this.fail);
  }
}

export const app = new AppState();
