import Papa from 'papaparse';

/** Parses pasted spreadsheet cells or CSV text into [front, back] pairs. */
export function parseCsv(text: string, opts: { header?: boolean; swap?: boolean } = {}): [string, string][] {
  const trimmed = text.replace(/^\uFEFF/, '');
  // Spreadsheet copy/paste uses tabs; let Papa guess otherwise (comma / semicolon).
  const delimiter = trimmed.includes('\t') ? '\t' : '';
  const res = Papa.parse<string[]>(trimmed, { delimiter, skipEmptyLines: 'greedy' });
  let rows = res.data.filter((r) => Array.isArray(r) && r.some((c) => c.trim() !== ''));
  if (opts.header) rows = rows.slice(1);
  return rows
    .map((r) => {
      const front = (r[0] ?? '').trim();
      const back = r.slice(1).map((c) => c.trim()).filter(Boolean).join('\n');
      return (opts.swap ? [back, front] : [front, back]) as [string, string];
    })
    .filter(([f, b]) => f !== '' && b !== '');
}
