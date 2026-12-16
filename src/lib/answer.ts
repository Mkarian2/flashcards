/** Comparison of a typed answer with the expected one. */

/** Case-, accent- and punctuation-insensitive fold of a single character. */
export function foldChar(ch: string): string {
  return ch.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function normalizeAnswer(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[\s\u00a0]+/g, ' ')
    .replace(/^[\s.,;:!?¡¿"'«»()]+|[\s.,;:!?¡¿"'«»()]+$/g, '')
    .trim();
}

export function isCorrect(typed: string, expected: string): boolean {
  const e = normalizeAnswer(expected);
  if (normalizeAnswer(typed) === e) return true;
  // Accept any alternative when the expected answer lists several, separated by " / " or ";".
  const alts = expected.split(/\s+\/\s+|\s*;\s*/).map(normalizeAnswer).filter(Boolean);
  return alts.length > 1 && alts.includes(normalizeAnswer(typed));
}

export type DiffPart = { kind: 'same' | 'missing' | 'extra'; text: string };

/**
 * Character diff (LCS) between typed and expected strings, comparing folded characters
 * but returning the original text. "extra" = typed but not expected, "missing" = expected but not typed.
 */
export function diffAnswer(typed: string, expected: string): DiffPart[] {
  const a = [...typed.trim()];
  const b = [...expected.trim()];
  const fa = a.map(foldChar);
  const fb = b.map(foldChar);
  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = fa[i] === fb[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);

  const parts: DiffPart[] = [];
  const push = (kind: DiffPart['kind'], ch: string) => {
    const last = parts[parts.length - 1];
    if (last && last.kind === kind) last.text += ch;
    else parts.push({ kind, text: ch });
  };
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (fa[i] === fb[j]) {
      push('same', b[j]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) push('extra', a[i++]);
    else push('missing', b[j++]);
  }
  while (i < n) push('extra', a[i++]);
  while (j < m) push('missing', b[j++]);
  return parts;
}
