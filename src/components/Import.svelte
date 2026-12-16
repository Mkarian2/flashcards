<script lang="ts">
  import { app } from '../lib/app.svelte';
  import { sanitize, textToHtml } from '../lib/content';
  import { parseCsv } from '../lib/import/csv';
  import { parseBackup } from '../lib/import/backup';
  import { href, go } from '../lib/router';
  import type { CardType } from '../lib/types';
  import type { WriteBatch } from 'firebase/firestore';
  import Icon from './Icon.svelte';

  let { collectionId }: { collectionId: string | null } = $props();

  // svelte-ignore state_referenced_locally
  let target = $state<string>(collectionId ?? '');
  let tab = $state<'csv' | 'anki' | 'json'>('csv');
  let busy = $state(false);

  // CSV
  let text = $state('');
  let header = $state(false);
  let swap = $state(false);
  let csvType = $state<CardType>('basic');
  const pairs = $derived(text.trim() ? parseCsv(text, { header, swap }) : []);

  const options = $derived(app.tree.flatten());
  const targetName = $derived(target ? app.tree.byId.get(target)?.name : null);

  function fail(e: unknown) {
    console.error(e);
    app.notify(app.t('importError', { msg: e instanceof Error ? e.message : String(e) }), 'error');
  }

  async function readFileText(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    if (f) text = await f.text();
  }

  async function importCsv() {
    if (!pairs.length) return;
    busy = true;
    try {
      let colId = target;
      if (!colId) colId = app.createCollection(app.t('import'), null);
      await app.createCards(pairs.map(([f, b]) => ({ collectionId: colId, type: csvType, front: sanitize(textToHtml(f)), back: sanitize(textToHtml(b)) })));
      app.notify(app.t('imported', { n: pairs.length }));
      go(href.collection(colId));
    } catch (e) {
      fail(e);
    } finally {
      busy = false;
    }
  }

  async function importAnki(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    busy = true;
    try {
      // Heavy dependencies are loaded only when needed.
      const [{ parseApkg }, initSqlJs, wasm] = await Promise.all([
        import('../lib/import/anki'),
        import('sql.js').then((m) => m.default),
        import('sql.js/dist/sql-wasm.wasm?url').then((m) => m.default),
      ]);
      const SQL = await initSqlJs({ locateFile: () => wasm });
      const { notes } = await parseApkg(await f.arrayBuffer(), SQL);
      if (!notes.length) throw new Error('0 cards');

      // Create collections for each deck path under the target.
      const ops: ((b: WriteBatch) => void)[] = [];
      const pathIds = new Map<string, string>();
      const base = target || null;
      const ensure = (path: string[]): string | null => {
        let parent = base;
        for (let i = 0; i < path.length; i++) {
          const key = path.slice(0, i + 1).join('\u001f');
          let id = pathIds.get(key);
          if (!id) {
            const existing = app.tree.childrenOf(parent).find((c) => c.name === path[i]);
            if (existing) id = existing.id;
            else {
              const created = app.newCollectionOp(path[i], parent, pathIds.size);
              ops.push(created.op);
              id = created.id;
            }
            pathIds.set(key, id);
          }
          parent = id;
        }
        return parent;
      };
      const inputs = notes.map((n) => {
        // Skip Anki's "Default" top deck when other decks exist.
        const path = n.deckPath.length > 1 && n.deckPath[0] === 'Default' ? n.deckPath.slice(1) : n.deckPath;
        const colId = ensure(path) ?? ensure(['Anki'])!;
        return { collectionId: colId, type: n.type, front: sanitize(n.front), back: sanitize(n.back) };
      });
      await app.flush(ops);
      await app.createCards(inputs);
      app.notify(app.t('importedCollections', { n: inputs.length, c: new Set(inputs.map((i) => i.collectionId)).size }));
      go(base ? href.collection(base) : href.home());
    } catch (err) {
      fail(err);
    } finally {
      busy = false;
      input.value = '';
    }
  }

  async function importJson(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    busy = true;
    try {
      const backup = parseBackup(JSON.parse(await f.text()));
      await app.restore(backup);
      app.notify(app.t('importedCollections', { n: backup.cards.length, c: backup.collections.length }));
      go(href.home());
    } catch (err) {
      fail(err);
    } finally {
      busy = false;
      input.value = '';
    }
  }
</script>

<div class="row top">
  <a class="btn icon ghost" href={collectionId ? href.collection(collectionId) : href.home()} aria-label={app.t('back')}><Icon name="back" /></a>
  <h1>{app.t('importTitle')}</h1>
</div>

<div class="tabs" role="tablist">
  <button role="tab" class:active={tab === 'csv'} onclick={() => (tab = 'csv')}>{app.t('importCsv')}</button>
  <button role="tab" class:active={tab === 'anki'} onclick={() => (tab = 'anki')}>{app.t('importAnki')}</button>
  <button role="tab" class:active={tab === 'json'} onclick={() => (tab = 'json')}>{app.t('importJson')}</button>
</div>

<div class="panel">
  {#if tab !== 'json'}
    <label class="field">
      <span>{app.t('importInto')}</span>
      <select class="input" bind:value={target}>
        <option value="">— {app.t('root')} —</option>
        {#each options as { c, depth } (c.id)}
          <option value={c.id}>{'\u00a0\u00a0'.repeat(depth)}{depth ? '└ ' : ''}{c.name}</option>
        {/each}
      </select>
    </label>
  {/if}

  {#if tab === 'csv'}
    <p class="muted">{app.t('importCsvHelp')}</p>
    <textarea class="input mono" rows="8" bind:value={text} placeholder={'bonjour\thello\nmerci\tthank you'}></textarea>
    <div class="row opts">
      <label class="file btn small"><Icon name="upload" size={16} />{app.t('chooseFile')}<input type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" onchange={readFileText} hidden /></label>
      <label class="chk"><input type="checkbox" bind:checked={header} /> {app.t('firstRowHeader')}</label>
      <label class="chk"><input type="checkbox" bind:checked={swap} /> {app.t('swapColumns')}</label>
    </div>
    <label class="field">
      <span>{app.t('cardType')}</span>
      <select class="input" bind:value={csvType}>
        <option value="basic">{app.t('type_basic')}</option>
        <option value="reversible">{app.t('type_reversible')}</option>
        <option value="typed">{app.t('type_typed')}</option>
      </select>
    </label>
    {#if pairs.length}
      <p class="muted">{app.t('rows', { n: pairs.length })}{targetName ? ` → ${targetName}` : ''}</p>
      <table class="preview">
        <thead><tr><th>{app.t('front')}</th><th>{app.t('back_')}</th></tr></thead>
        <tbody>
          {#each pairs.slice(0, 5) as [f, b]}<tr><td>{f}</td><td>{b}</td></tr>{/each}
        </tbody>
      </table>
    {/if}
    <button class="btn primary block" disabled={!pairs.length || busy} onclick={importCsv}>
      {busy ? app.t('working') : app.t('importN', { n: pairs.length })}
    </button>
  {:else if tab === 'anki'}
    <p class="muted">{app.t('importAnkiHelp')}</p>
    <label class="file btn primary block" class:disabled={busy}>
      <Icon name="upload" size={16} />{busy ? app.t('working') : app.t('chooseFile')}
      <input type="file" accept=".apkg,.colpkg" onchange={importAnki} disabled={busy} hidden />
    </label>
  {:else}
    <p class="muted">{app.t('importJsonHelp')}</p>
    <label class="file btn primary block" class:disabled={busy}>
      <Icon name="upload" size={16} />{busy ? app.t('working') : app.t('chooseFile')}
      <input type="file" accept=".json,application/json" onchange={importJson} disabled={busy} hidden />
    </label>
  {/if}
</div>

<style>
  .top {
    margin-bottom: 0.75rem;
  }
  .top h1 {
    margin: 0;
  }
  .tabs {
    display: flex;
    gap: 0.25rem;
    margin-bottom: 0.75rem;
    overflow-x: auto;
  }
  .tabs button {
    border: none;
    background: transparent;
    padding: 0.55rem 0.9rem;
    border-radius: 999px;
    cursor: pointer;
    color: var(--muted);
    font-weight: 500;
    white-space: nowrap;
  }
  .tabs button.active {
    background: var(--accent-soft);
    color: var(--accent);
  }
  .mono {
    font-family: ui-monospace, Menlo, Consolas, monospace;
    font-size: 0.9rem;
  }
  .opts {
    margin: 0.6rem 0 1rem;
    gap: 0.5rem 1rem;
  }
  .chk {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    cursor: pointer;
  }
  .file {
    cursor: pointer;
  }
  .file.disabled {
    opacity: 0.6;
    pointer-events: none;
  }
  .preview {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 1rem;
    font-size: 0.9rem;
    table-layout: fixed;
  }
  .preview th,
  .preview td {
    border: 1px solid var(--border);
    padding: 0.35rem 0.5rem;
    text-align: left;
    overflow-wrap: anywhere;
    vertical-align: top;
  }
  .preview th {
    background: var(--surface-2);
  }
</style>
