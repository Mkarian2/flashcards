<script lang="ts">
  let {
    values,
    labels = [],
    color = 'var(--accent)',
    showValues = false,
  }: { values: number[]; labels?: string[]; color?: string; showValues?: boolean } = $props();

  const max = $derived(Math.max(1, ...values));
</script>

<div class="chart" style="--n:{values.length}">
  {#each values as v, i}
    <div class="col" title={String(v)}>
      {#if showValues}<span class="val">{v || ''}</span>{/if}
      <div class="bar" style="height:{(v / max) * 100}%;background:{color}"></div>
      <span class="lbl">{labels[i] ?? ''}</span>
    </div>
  {/each}
</div>

<style>
  .chart {
    display: grid;
    grid-template-columns: repeat(var(--n), 1fr);
    gap: 3px;
    height: 140px;
    align-items: end;
    padding-bottom: 1.2rem;
  }
  .col {
    position: relative;
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: center;
  }
  .bar {
    width: 100%;
    min-height: 2px;
    border-radius: 4px 4px 0 0;
    opacity: 0.9;
  }
  .val {
    font-size: 0.75rem;
    color: var(--muted);
  }
  .lbl {
    position: absolute;
    bottom: -1.2rem;
    font-size: 0.7rem;
    color: var(--muted);
    white-space: nowrap;
  }
</style>
