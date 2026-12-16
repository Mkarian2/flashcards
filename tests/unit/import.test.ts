import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import initSqlJs from 'sql.js';
import { createRequire } from 'node:module';
import { parseCsv } from '../../src/lib/import/csv';
import { clozeToCards, cleanField, parseApkg } from '../../src/lib/import/anki';
import { parseBackup } from '../../src/lib/import/backup';
import { mathify } from '../../src/lib/content';

const require = createRequire(import.meta.url);

describe('csv import', () => {
  it('parses tab-separated spreadsheet paste', () => {
    expect(parseCsv('bonjour\thello\nmerci\tthank you\n')).toEqual([
      ['bonjour', 'hello'],
      ['merci', 'thank you'],
    ]);
  });

  it('parses quoted CSV with header, swap and extra columns', () => {
    const csv = 'Front,Back,Note\n"a, b","x ""y""",extra\nempty,\n';
    expect(parseCsv(csv, { header: true })).toEqual([['a, b', 'x "y"\nextra']]);
    expect(parseCsv('q;r\n', { swap: true })).toEqual([['r', 'q']]);
  });
});

describe('math conversion', () => {
  it('turns LaTeX delimiters into math nodes', () => {
    expect(mathify('x \\(a^2\\) y')).toBe('x <span data-type="inline-math" data-latex="a^2"></span> y');
    expect(mathify('\\[b\\]')).toContain('data-latex="\\displaystyle b"');
  });
});

describe('anki import', () => {
  it('cleans media from fields', () => {
    expect(cleanField('hi <img src="a.png"> [sound:x.mp3]')).toBe('hi');
  });

  it('converts cloze notes to one card per cloze', () => {
    const cards = clozeToCards('{{c1::Paris}} is in {{c2::France::country}}', 'extra');
    expect(cards).toHaveLength(2);
    expect(cards[0].front).toBe('<b>[…]</b> is in France');
    expect(cards[0].back).toBe('<b>Paris</b> is in France<hr>extra');
    expect(cards[1].front).toBe('Paris is in <b>[country]</b>');
  });

  it('reads a legacy .apkg with decks, reversed and cloze notes', async () => {
    const SQL = await initSqlJs({ locateFile: () => require.resolve('sql.js/dist/sql-wasm.wasm') });
    const db = new SQL.Database();
    db.run(`CREATE TABLE col (id integer, decks text, models text);
            CREATE TABLE notes (id integer, mid integer, flds text);
            CREATE TABLE cards (id integer, nid integer, did integer, ord integer);`);
    const decks = { '1': { name: 'Default' }, '10': { name: 'Langues::Espagnol' } };
    const models = {
      '100': { type: 0, tmpls: [{ qfmt: '{{Front}}' }, { qfmt: '{{Back}}' }] },
      '200': { type: 1, tmpls: [{ qfmt: '{{cloze:Text}}' }] },
      '300': { type: 0, tmpls: [{ qfmt: '{{Front}} {{type:Back}}' }] },
    };
    db.run('INSERT INTO col VALUES (1, ?, ?)', [JSON.stringify(decks), JSON.stringify(models)]);
    db.run('INSERT INTO notes VALUES (1, 100, ?)', ['hola\x1fbonjour']);
    db.run('INSERT INTO notes VALUES (2, 100, ?)', ['perro <img src="p.jpg">\x1fchien']);
    db.run('INSERT INTO notes VALUES (3, 200, ?)', ['{{c1::Madrid}} capitale\x1f']);
    db.run('INSERT INTO notes VALUES (4, 300, ?)', ['gato\x1fchat']);
    db.run('INSERT INTO cards VALUES (1, 1, 10, 0), (2, 1, 10, 1), (3, 2, 10, 0), (4, 3, 1, 0), (5, 4, 10, 0)');
    const zip = new JSZip();
    zip.file('collection.anki2', db.export());
    const data = await zip.generateAsync({ type: 'uint8array' });

    const { notes } = await parseApkg(data, SQL);
    expect(notes).toHaveLength(4);
    expect(notes[0]).toEqual({ deckPath: ['Langues', 'Espagnol'], type: 'reversible', front: 'hola', back: 'bonjour' });
    expect(notes[1]).toMatchObject({ type: 'basic', front: 'perro' });
    expect(notes[2]).toMatchObject({ deckPath: ['Default'], type: 'basic', front: '<b>[…]</b> capitale' });
    expect(notes[3]).toMatchObject({ type: 'typed', front: 'gato', back: 'chat' });
  });
});

describe('backup', () => {
  it('rejects foreign files and filters invalid items', () => {
    expect(() => parseBackup({ foo: 1 })).toThrow();
    const b = parseBackup({
      app: 'flashcards',
      version: 1,
      collections: [{ id: 'a', name: 'A', parentId: null, order: 1 }, { id: 'b', name: '', parentId: null }],
      cards: [
        { id: 'c', collectionId: 'a', type: 'basic', front: 'f', back: 'b', srs: { forward: { state: 0 }, reverse: { state: 0 } }, due: 1 },
        { id: 'd', collectionId: 'a', type: 'weird', front: 'f', back: 'b', srs: { forward: {} }, due: 1 },
      ],
      reviews: [{ id: 'r', cardId: 'c', collectionId: 'a', direction: 'forward', rating: 3, state: 0, reviewedAt: 1, day: '2026-01-01' }],
    });
    expect(b.collections.map((c) => c.id)).toEqual(['a']);
    expect(b.cards.map((c) => c.id)).toEqual(['c']);
    expect(b.cards[0].srs).toEqual({ forward: { state: 0 } });
    expect(b.reviews).toHaveLength(1);
  });
});
