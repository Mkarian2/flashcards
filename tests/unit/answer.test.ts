import { describe, expect, it } from 'vitest';
import { diffAnswer, isCorrect, normalizeAnswer } from '../../src/lib/answer';

describe('typed answers', () => {
  it('ignores case, accents, extra spaces and trailing punctuation', () => {
    expect(normalizeAnswer('  Élève   Studieux. ')).toBe('eleve studieux');
    expect(isCorrect('eleve', 'Élève')).toBe(true);
    expect(isCorrect('la maison!', 'La  Maison')).toBe(true);
  });

  it('rejects wrong answers', () => {
    expect(isCorrect('chat', 'chien')).toBe(false);
  });

  it('accepts alternatives separated by " / " or ";"', () => {
    expect(isCorrect('color', 'colour / color')).toBe(true);
    expect(isCorrect('car', 'automobile; car')).toBe(true);
    expect(isCorrect('bike', 'colour / color')).toBe(false);
  });

  it('produces a character diff keeping original characters', () => {
    const d = diffAnswer('helo', 'Héllo');
    expect(d.map((p) => p.text).join('')).toBe('Héllo');
    expect(d.some((p) => p.kind === 'missing' && p.text === 'l')).toBe(true);
    const d2 = diffAnswer('cat', 'car');
    expect(d2).toEqual([
      { kind: 'same', text: 'ca' },
      { kind: 'extra', text: 't' },
      { kind: 'missing', text: 'r' },
    ]);
  });
});
