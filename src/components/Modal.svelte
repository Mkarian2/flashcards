<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    open = $bindable(false),
    title,
    children,
    actions,
    onclose,
  }: { open: boolean; title: string; children: Snippet; actions?: Snippet; onclose?: () => void } = $props();

  let dialog: HTMLDialogElement | undefined = $state();

  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  });
</script>

<dialog
  bind:this={dialog}
  onclose={() => {
    open = false;
    onclose?.();
  }}
  onclick={(e) => {
    if (e.target === dialog) open = false;
  }}
>
  <div class="inner">
    <h2>{title}</h2>
    <div class="body">{@render children()}</div>
    {#if actions}<div class="actions">{@render actions()}</div>{/if}
  </div>
</dialog>

<style>
  dialog {
    border: none;
    border-radius: var(--radius);
    padding: 0;
    width: min(480px, calc(100vw - 2rem));
    max-height: calc(100dvh - 2rem);
    box-shadow: 0 10px 40px rgba(20, 10, 60, 0.25);
    background: var(--surface);
    color: var(--text);
  }
  dialog::backdrop {
    background: rgba(20, 15, 40, 0.45);
  }
  .inner {
    padding: 1.2rem;
  }
  .body {
    max-height: 60dvh;
    overflow-y: auto;
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
    margin-top: 1rem;
    flex-wrap: wrap;
  }
</style>
