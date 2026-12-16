<script lang="ts">
  import { app } from '../lib/app.svelte';
  import { isEmptyHtml, sanitize } from '../lib/content';
  import { href, go } from '../lib/router';
  import type { CardType } from '../lib/types';
  import Icon from './Icon.svelte';
  import Modal from './Modal.svelte';
  import RichEditor from './RichEditor.svelte';

  let { collectionId = null, cardId }: { collectionId?: string | null; cardId?: string } = $props();

  // Components are keyed by route, so capturing initial props is intended.
  // svelte-ignore state_referenced_locally
  const existing = cardId ? app.cards.get(cardId) : undefined;
  const lastType = (localStorage.getItem('lastCardType') as CardType | null) ?? 'basic';

  // svelte-ignore state_referenced_locally
  let colId = $state(existing?.collectionId ?? collectionId ?? app.tree.flatten()[0]?.c.id ?? '');
  let type = $state<CardType>(existing?.type ?? lastType);
  let front = $state(existing?.front ?? '');
  let back = $state(existing?.back ?? '');
  let error = $state('');
  let confirmDelete = $state(false);
  let editorKey = $state(0);

  const options = $derived(app.tree.flatten());
  const missing = $derived(cardId && (!existing || existing.deleted));

  function save(again: boolean) {
    error = '';
    if (isEmptyHtml(front)) return (error = app.t('frontRequired'));
    if (isEmptyHtml(back)) return (error = app.t('backRequired'));
    if (!colId) {
      // No collection yet: create a default one so the card has a home.
      colId = app.createCollection(app.t('appName'), null);
    }
    const data = { collectionId: colId, type, front: sanitize(front), back: sanitize(back) };
    localStorage.setItem('lastCardType', type);
    if (existing) app.updateCard(existing.id, data);
    else app.createCard(data);
    app.notify(app.t('saved'));
    if (again) {
      front = '';
      back = '';
      editorKey++;
      if (existing) go(href.newCard(colId));
    } else go(href.collection(colId));
  }

  function remove() {
    if (!existing) return;
    app.deleteCard(existing.id);
    app.notify(app.t('deleted'));
    go(href.collection(existing.collectionId), true);
  }
</script>

{#if missing}
  <p class="muted">…</p>
  <a class="btn" href={href.home()}>{app.t('back')}</a>
{:else}
  <div class="row top">
    <a class="btn icon ghost" href={colId ? href.collection(colId) : href.home()} aria-label={app.t('back')}><Icon name="back" /></a>
    <h1>{existing ? app.t('editCard') : app.t('newCard')}</h1>
  </div>

  <div class="panel form">
    <div class="grid2">
      <label class="field">
        <span>{app.t('collection')}</span>
        <select class="input" bind:value={colId}>
          {#each options as { c, depth } (c.id)}
            <option value={c.id}>{'\u00a0\u00a0'.repeat(depth)}{depth ? '└ ' : ''}{c.name}</option>
          {/each}
        </select>
      </label>
      <label class="field">
        <span>{app.t('cardType')}</span>
        <select class="input" bind:value={type}>
          <option value="basic">{app.t('type_basic')}</option>
          <option value="reversible">{app.t('type_reversible')}</option>
          <option value="typed">{app.t('type_typed')}</option>
        </select>
      </label>
    </div>

    {#key editorKey}
      <div class="field">
        <span class="lbl">{app.t('front')}</span>
        <RichEditor bind:value={front} label={app.t('front')} />
      </div>
      <div class="field">
        <span class="lbl">{app.t('back_')}</span>
        <RichEditor bind:value={back} label={app.t('back_')} />
      </div>
    {/key}

    {#if error}<p class="error">{error}</p>{/if}

    <div class="row actions">
      {#if existing}
        <button class="btn danger" onclick={() => (confirmDelete = true)}><Icon name="trash" size={16} />{app.t('delete')}</button>
      {/if}
      <span class="spacer"></span>
      {#if !existing}
        <button class="btn" onclick={() => save(true)}>{app.t('saveAndNew')}</button>
      {/if}
      <button class="btn primary" onclick={() => save(false)}>{app.t('save')}</button>
    </div>
  </div>

  <Modal bind:open={confirmDelete} title={app.t('delete')}>
    <p>{app.t('confirmDeleteCard')}</p>
    {#snippet actions()}
      <button class="btn" onclick={() => (confirmDelete = false)}>{app.t('cancel')}</button>
      <button class="btn primary" style="background: var(--danger); border-color: var(--danger)" onclick={remove}>{app.t('delete')}</button>
    {/snippet}
  </Modal>
{/if}

<style>
  .top {
    margin-bottom: 0.75rem;
  }
  .top h1 {
    margin: 0;
  }
  .grid2 {
    display: grid;
    gap: 0 1rem;
  }
  @media (min-width: 600px) {
    .grid2 {
      grid-template-columns: 1fr 1fr;
    }
  }
  .field {
    display: block;
    margin-bottom: 1rem;
  }
  .lbl {
    display: block;
    font-size: 0.9rem;
    color: var(--muted);
    margin-bottom: 0.3rem;
    font-weight: 500;
  }
  .error {
    color: var(--danger);
    font-weight: 500;
  }
  .actions {
    margin-top: 0.5rem;
  }
</style>
