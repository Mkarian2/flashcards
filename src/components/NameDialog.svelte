<script lang="ts">
  import { app } from '../lib/app.svelte';
  import Modal from './Modal.svelte';

  let {
    open = $bindable(false),
    title,
    initial = '',
    onsubmit,
  }: { open: boolean; title: string; initial?: string; onsubmit: (name: string) => void } = $props();

  let value = $state('');
  let input: HTMLInputElement | undefined = $state();

  $effect(() => {
    if (open) {
      value = initial;
      setTimeout(() => input?.focus(), 50);
    }
  });

  function submit(e: Event) {
    e.preventDefault();
    if (!value.trim()) return;
    onsubmit(value.trim());
    open = false;
  }
</script>

<Modal bind:open {title}>
  <form id="name-form" onsubmit={submit}>
    <input class="input" bind:this={input} bind:value maxlength="200" placeholder={app.t('collectionName')} />
  </form>
  {#snippet actions()}
    <button class="btn" type="button" onclick={() => (open = false)}>{app.t('cancel')}</button>
    <button class="btn primary" type="submit" form="name-form" disabled={!value.trim()}>{app.t('save')}</button>
  {/snippet}
</Modal>
