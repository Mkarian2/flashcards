<script lang="ts">
  import { renderInto } from '../lib/content';

  let { html, class: cls = '' }: { html: string; class?: string } = $props();
  let el: HTMLDivElement | undefined = $state();

  $effect(() => {
    if (el) renderInto(el, html);
  });
</script>

<div class="card-content {cls}" bind:this={el}></div>
