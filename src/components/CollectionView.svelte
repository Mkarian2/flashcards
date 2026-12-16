<script lang="ts">
  import { app } from '../lib/app.svelte';
  import { plainText } from '../lib/content';
  import { href, go } from '../lib/router';
  import { TTS_LANGS, ttsSupported } from '../lib/tts';
  import CollectionList from './CollectionList.svelte';
  import Icon from './Icon.svelte';
  import Modal from './Modal.svelte';
  import MoveDialog from './MoveDialog.svelte';
  import NameDialog from './NameDialog.svelte';

  let { id }: { id: string } = $props();

  const col = $derived(app.tree.byId.get(id));
  const path = $derived(app.tree.path(id));
  const subs = $derived(app.tree.childrenOf(id));
  const n = $derived(app.countsFor(id));
  const cards = $derived(
    app.liveCards.filter((c) => c.collectionId === id).sort((a, b) => a.createdAt - b.createdAt),
  );
  const previews = $derived(cards.map((c) => ({ c, front: plainText(c.front), back: plainText(c.back) })));

  let filter = $state('');
  const shown = $derived.by(() => {
    const f = filter.trim().toLowerCase();
    return f ? previews.filter((p) => (p.front + ' ' + p.back).toLowerCase().includes(f)) : previews;
  });

  let creatingSub = $state(false);
  let renaming = $state(false);
  let moving = $state(false);
  let confirmDelete = $state(false);
  let menu = $state(false);

  const inheritedTts = $derived(col?.parentId ? app.tree.ttsLang(col.parentId) : null);
  const langLabel = (code: string | null) => TTS_LANGS.find((l) => l.code === code)?.label ?? code ?? '';
  const delStats = $derived(confirmDelete ? app.subtreeStats(id) : { sub: 0, cards: 0 });

  function remove() {
    const parent = col?.parentId ?? null;
    app.deleteCollection(id);
    app.notify(app.t('deleted'));
    go(parent ? href.collection(parent) : href.home(), true);
  }
</script>

{#if !col}
  <p class="muted">…</p>
  <a class="btn" href={href.home()}>{app.t('back')}</a>
{:else}
  <nav class="crumbs">
    <a href={href.home()}><Icon name="home" size={16} /></a>
    {#each path.slice(0, -1) as p (p.id)}
      <span class="muted">›</span><a href={href.collection(p.id)}>{p.name}</a>
    {/each}
  </nav>

  <div class="row title">
    <h1>{col.name}</h1>
    <span class="spacer"></span>
    <button class="btn icon ghost" aria-label="Menu" onclick={() => (menu = true)}><Icon name="more" /></button>
  </div>

  <section class="panel studybar">
    <div>
      <span class="badge due">{app.t('dueCount', { n: n.due })}</span>
      <span class="badge new">{app.t('newCount', { n: n.newAvailable })}</span>
    </div>
    <a class="btn primary" class:disabled={!(n.due + n.newAvailable)} href={href.study(id)}>
      <Icon name="play" size={16} />{app.t('study')}
    </a>
  </section>

  <div class="row head">
    <h2>{app.t('collections')}</h2>
    <span class="spacer"></span>
    <button class="btn small" onclick={() => (creatingSub = true)}><Icon name="folderPlus" size={16} />{app.t('newSubcollection')}</button>
  </div>
  {#if subs.length}<CollectionList items={subs} />{/if}

  <div class="row head">
    <h2>{app.t('cards')} <span class="muted">({cards.length})</span></h2>
    <span class="spacer"></span>
    <a class="btn small" href={href.import(id)}><Icon name="upload" size={16} />{app.t('import')}</a>
    <a class="btn small primary" href={href.newCard(id)}><Icon name="plus" size={16} />{app.t('newCard')}</a>
  </div>

  {#if cards.length > 8}
    <input class="input filter" type="search" placeholder="🔍" bind:value={filter} />
  {/if}

  {#if cards.length}
    <ul class="cards">
      {#each shown as p (p.c.id)}
        <li>
          <a href={href.editCard(p.c.id)}>
            <span class="front">{p.front || '…'}</span>
            <span class="back muted">{p.back}</span>
            {#if p.c.type !== 'basic'}
              <span class="badge">{p.c.type === 'reversible' ? '⇄' : '⌨'}</span>
            {/if}
          </a>
        </li>
      {/each}
    </ul>
  {:else}
    <div class="panel muted empty">{app.t('noCards')}</div>
  {/if}

  <Modal bind:open={menu} title={col.name}>
    <div class="menu">
      <button class="btn block" onclick={() => ((menu = false), (renaming = true))}><Icon name="edit" size={16} />{app.t('rename')}</button>
      <button class="btn block" onclick={() => ((menu = false), (moving = true))}><Icon name="move" size={16} />{app.t('move')}</button>
      {#if ttsSupported}
        <label class="field">
          <span><Icon name="speaker" size={14} /> {app.t('readAloudLang')}</span>
          <select
            class="input"
            value={col.ttsLang ?? ''}
            onchange={(e) => app.updateCollection(id, { ttsLang: (e.currentTarget as HTMLSelectElement).value || null })}
          >
            <option value="">{inheritedTts ? app.t('inherited', { lang: langLabel(inheritedTts) }) : app.t('none')}</option>
            {#each TTS_LANGS as l}<option value={l.code}>{l.label}</option>{/each}
          </select>
        </label>
      {/if}
      <button class="btn block danger" onclick={() => ((menu = false), (confirmDelete = true))}><Icon name="trash" size={16} />{app.t('delete')}</button>
    </div>
    {#snippet actions()}
      <button class="btn" onclick={() => (menu = false)}>{app.t('close')}</button>
    {/snippet}
  </Modal>

  <NameDialog
    bind:open={creatingSub}
    title={app.t('newSubcollection')}
    onsubmit={(name) => go(href.collection(app.createCollection(name, id)))}
  />
  <NameDialog bind:open={renaming} title={app.t('rename')} initial={col.name} onsubmit={(name) => app.updateCollection(id, { name })} />
  <MoveDialog
    bind:open={moving}
    movingId={id}
    current={col.parentId}
    onsubmit={(parentId) => app.updateCollection(id, { parentId, order: app.tree.nextOrder(parentId) })}
  />
  <Modal bind:open={confirmDelete} title={app.t('delete')}>
    <p>{app.t('confirmDeleteCollection', { name: col.name, sub: delStats.sub, cards: delStats.cards })}</p>
    {#snippet actions()}
      <button class="btn" onclick={() => (confirmDelete = false)}>{app.t('cancel')}</button>
      <button class="btn primary" style="background: var(--danger); border-color: var(--danger)" onclick={remove}>{app.t('delete')}</button>
    {/snippet}
  </Modal>
{/if}

<style>
  .crumbs {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.9rem;
    margin-bottom: 0.4rem;
  }
  .crumbs a {
    display: flex;
    align-items: center;
  }
  .title h1 {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .studybar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin: 0.75rem 0 1.25rem;
    flex-wrap: wrap;
  }
  .head {
    margin: 1.25rem 0 0.6rem;
  }
  .head h2 {
    margin: 0;
  }
  .filter {
    margin-bottom: 0.6rem;
  }
  .cards {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.5rem;
  }
  .cards a {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 0.75rem 1rem;
    color: var(--text);
  }
  .cards a:hover {
    border-color: var(--accent-2);
  }
  .front {
    flex: 1 1 50%;
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
  }
  .back {
    flex: 1 1 50%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.9rem;
  }
  .empty {
    text-align: center;
    padding: 1.5rem;
  }
  .menu {
    display: grid;
    gap: 0.6rem;
  }
  .menu .btn {
    justify-content: flex-start;
  }
  .menu .field {
    margin: 0.2rem 0;
  }
  a.disabled {
    opacity: 0.5;
    pointer-events: none;
  }
</style>
