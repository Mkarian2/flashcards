import JSZip from 'jszip';
import { decompress } from 'fzstd';
import type { Database, SqlJsStatic } from 'sql.js';
import type { CardType } from '../types';
import { mathify } from '../content';

export interface AnkiNote {
  deckPath: string[];
  type: CardType;
  front: string;
  back: string;
}

export interface AnkiImport {
  notes: AnkiNote[];
  skippedEmpty: number;
}

/** Removes media references (not imported) and converts MathJax delimiters to math nodes. */
export function cleanField(html: string): string {
  return mathify(
    html
      .replace(/\[sound:[^\]]*\]/g, '')
      .replace(/<img\b[^>]*>/gi, '')
      .replace(/<(audio|video)\b[\s\S]*?<\/\1>/gi, '')
      .trim(),
  );
}

const CLOZE_RE = /\{\{c(\d+)::([\s\S]*?)(?:::([\s\S]*?))?\}\}/g;

/** Turns one cloze note into one basic card per cloze number. */
export function clozeToCards(text: string, extra: string): { front: string; back: string }[] {
  const nums = [...new Set([...text.matchAll(CLOZE_RE)].map((m) => Number(m[1])))].sort((a, b) => a - b);
  return nums.map((n) => {
    const front = text.replace(CLOZE_RE, (_, num, answer, hint) =>
      Number(num) === n ? `<b>[${hint ? hint : '…'}]</b>` : answer,
    );
    const back =
      text.replace(CLOZE_RE, (_, num, answer) => (Number(num) === n ? `<b>${answer}</b>` : answer)) +
      (extra.trim() ? `<hr>${extra}` : '');
    return { front, back };
  });
}

function rows(db: Database, sql: string): Record<string, unknown>[] {
  const res = db.exec(sql);
  if (!res.length) return [];
  const { columns, values } = res[0];
  return values.map((v) => Object.fromEntries(columns.map((c, i) => [c, v[i]])));
}

function hasTable(db: Database, name: string): boolean {
  return rows(db, `SELECT name FROM sqlite_master WHERE type='table' AND name='${name}'`).length > 0;
}

interface ModelInfo {
  cloze: boolean;
  typed: boolean;
}

/** Reads notes from an opened Anki collection database (schema 11 or 18). */
export function readCollection(db: Database): AnkiImport {
  const decks = new Map<string, string[]>();
  const models = new Map<string, ModelInfo>();

  if (hasTable(db, 'notetypes') && hasTable(db, 'decks')) {
    // Modern schema (Anki 2.1.28+): names use \x1f as hierarchy separator.
    for (const r of rows(db, 'SELECT id, name FROM decks')) decks.set(String(r.id), String(r.name).split('\x1f'));
    for (const r of rows(db, 'SELECT id, name FROM notetypes')) {
      const name = String(r.name);
      models.set(String(r.id), {
        cloze: /cloze|trous|lücken/i.test(name),
        typed: /type|taper|tippen|escrib/i.test(name),
      });
    }
  } else {
    const col = rows(db, 'SELECT decks, models FROM col')[0];
    const deckJson = JSON.parse(String(col?.decks || '{}')) as Record<string, { name: string }>;
    const modelJson = JSON.parse(String(col?.models || '{}')) as Record<string, { type?: number; tmpls?: { qfmt?: string }[] }>;
    for (const [id, d] of Object.entries(deckJson)) decks.set(id, d.name.split('::'));
    for (const [id, m] of Object.entries(modelJson)) {
      models.set(id, { cloze: m.type === 1, typed: (m.tmpls ?? []).some((t) => (t.qfmt ?? '').includes('{{type:')) });
    }
  }

  // Deck of each note = deck of its first card; reversible if it has more than one card.
  const noteCards = new Map<string, { did: string; ords: Set<number>; minOrd: number }>();
  for (const r of rows(db, 'SELECT nid, did, ord FROM cards ORDER BY nid, ord')) {
    const nid = String(r.nid);
    const ord = Number(r.ord);
    const cur = noteCards.get(nid);
    if (!cur) noteCards.set(nid, { did: String(r.did), ords: new Set([ord]), minOrd: ord });
    else {
      cur.ords.add(ord);
      if (ord < cur.minOrd) {
        cur.minOrd = ord;
        cur.did = String(r.did);
      }
    }
  }

  const notes: AnkiNote[] = [];
  let skippedEmpty = 0;
  for (const r of rows(db, 'SELECT id, mid, flds FROM notes ORDER BY id')) {
    const fields = String(r.flds).split('\x1f').map(cleanField);
    const info = noteCards.get(String(r.id));
    const deckPath = (info && decks.get(info.did)) || ['Anki'];
    const model = models.get(String(r.mid)) ?? { cloze: false, typed: false };
    const first = fields[0] ?? '';

    if (model.cloze || /\{\{c\d+::/.test(first)) {
      const cards = clozeToCards(first, fields[1] ?? '');
      if (!cards.length) skippedEmpty++;
      for (const c of cards) notes.push({ deckPath, type: 'basic', ...c });
      continue;
    }
    const back = fields[1] ?? '';
    if (!first.trim() || !back.trim()) {
      skippedEmpty++;
      continue;
    }
    const type: CardType = model.typed ? 'typed' : info && info.ords.size > 1 ? 'reversible' : 'basic';
    notes.push({ deckPath, type, front: first, back });
  }
  return { notes, skippedEmpty };
}

/** Opens an .apkg file and extracts its notes. */
export async function parseApkg(data: ArrayBuffer | Uint8Array, SQL: SqlJsStatic): Promise<AnkiImport> {
  const zip = await JSZip.loadAsync(data);
  let bytes: Uint8Array | undefined;
  const modern = zip.file('collection.anki21b');
  if (modern) bytes = decompress(await modern.async('uint8array'));
  else {
    const legacy = zip.file('collection.anki21') ?? zip.file('collection.anki2');
    if (legacy) bytes = await legacy.async('uint8array');
  }
  if (!bytes) throw new Error('Not an Anki package (no collection found)');
  const db = new SQL.Database(bytes);
  try {
    return readCollection(db);
  } finally {
    db.close();
  }
}
