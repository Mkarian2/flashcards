<script lang="ts">
  import { app } from '../lib/app.svelte';
  import { href, go } from '../lib/router';
  import { streak } from '../lib/stats';
  import CollectionList from './CollectionList.svelte';
  import Icon from './Icon.svelte';
  import NameDialog from './NameDialog.svelte';

  let creating = $state(false);
  const roots = $derived(app.tree.childrenOf(null));
  const total = $derived(app.countsFor(null));
  const days = $derived(streak(app.allReviews, app.today));
  const toStudy = $derived(total.due + total.newAvailable);
</script>

<section class="hero panel">
  <div>
    <div class="big">{toStudy}</div>
    <div class="muted">
      {app.t('dueCount', { n: total.due })} · {app.t('newCount', { n: total.newAvailable })}
    </div>
    {#if days > 0}
      <div class="streak"><Icon name="flame" size={16} /> {days} · {app.t('streak')}</div>
    {/if}
  </div>
  <a class="btn primary" class:disabled={!toStudy} href={href.study(null)} aria-disabled={!toStudy}>
    <Icon name="play" size={16} />
    {app.t('studyAll')}
  </a>
</section>

<div class="row head">
  <h1>{app.t('collections')}</h1>
  <span class="spacer"></span>
  <a class="btn small" href={href.import(null)}><Icon name="upload" size={16} />{app.t('import')}</a>
  <button class="btn small primary" onclick={() => (creating = true)}><Icon name="plus" size={16} />{app.t('newCollection')}</button>
</div>

{#if roots.length}
  <CollectionList items={roots} />
{:else}
  <div class="panel empty muted">{app.t('noCollections')}</div>
{/if}

<NameDialog
  bind:open={creating}
  title={app.t('newCollection')}
  onsubmit={(name) => go(href.collection(app.createCollection(name, null)))}
/>

<style>
  .hero {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 1.5rem;
    background: linear-gradient(135deg, var(--accent-soft), var(--surface));
  }
  .big {
    font-size: 2.2rem;
    font-weight: 800;
    color: var(--accent);
    line-height: 1;
  }
  .streak {
    margin-top: 0.4rem;
    color: #e8590c;
    font-weight: 600;
    display: flex;
    align-items: center;
    gap: 0.3rem;
    font-size: 0.9rem;
  }
  .head {
    margin-bottom: 0.75rem;
  }
  .head h1 {
    margin: 0;
  }
  .empty {
    text-align: center;
    padding: 2rem 1rem;
  }
  a.disabled {
    opacity: 0.5;
    pointer-events: none;
  }
</style>
