<script lang="ts">
  import { app } from '../lib/app.svelte';
  import { href } from '../lib/router';
  import type { Collection } from '../lib/types';
  import Icon from './Icon.svelte';

  let { items }: { items: Collection[] } = $props();
</script>

<ul class="list">
  {#each items as c (c.id)}
    {@const n = app.countsFor(c.id)}
    {@const subs = app.tree.childrenOf(c.id).length}
    <li>
      <a href={href.collection(c.id)} class="item">
        <span class="ico"><Icon name="folder" /></span>
        <span class="name">
          {c.name}
          {#if subs}<small class="muted">· {subs} <Icon name="folder" size={12} /></small>{/if}
        </span>
        {#if n.due}<span class="badge due">{n.due}</span>{/if}
        {#if n.newAvailable}<span class="badge new">{n.newAvailable}</span>{/if}
        <span class="muted"><Icon name="chevron" size={18} /></span>
      </a>
    </li>
  {/each}
</ul>

<style>
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    overflow: hidden;
  }
  li + li {
    border-top: 1px solid var(--border);
  }
  .item {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.85rem 1rem;
    min-height: 56px;
    color: var(--text);
  }
  .item:hover {
    background: var(--surface-2);
  }
  .ico {
    color: var(--accent);
    display: flex;
  }
  .name {
    flex: 1;
    font-weight: 500;
    overflow-wrap: anywhere;
  }
  small {
    font-weight: 400;
    white-space: nowrap;
  }
</style>
