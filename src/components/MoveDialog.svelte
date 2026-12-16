<script lang="ts">
  import { app } from '../lib/app.svelte';
  import Modal from './Modal.svelte';

  let {
    open = $bindable(false),
    movingId,
    current,
    onsubmit,
  }: { open: boolean; movingId: string; current: string | null; onsubmit: (parentId: string | null) => void } = $props();

  let target = $state<string>('');

  $effect(() => {
    if (open) target = current ?? '';
  });

  const options = $derived(app.tree.flatten().filter(({ c }) => app.tree.canMove(movingId, c.id)));
</script>

<Modal bind:open title={app.t('moveTo')}>
  <select class="input" bind:value={target}>
    <option value="">— {app.t('root')} —</option>
    {#each options as { c, depth } (c.id)}
      <option value={c.id}>{'\u00a0\u00a0'.repeat(depth)}{depth ? '└ ' : ''}{c.name}</option>
    {/each}
  </select>
  {#snippet actions()}
    <button class="btn" onclick={() => (open = false)}>{app.t('cancel')}</button>
    <button
      class="btn primary"
      onclick={() => {
        onsubmit(target || null);
        open = false;
      }}>{app.t('move')}</button
    >
  {/snippet}
</Modal>
