<script lang="ts">
  import { app } from '../lib/app.svelte';
  import { addDays, localDay } from '../lib/dates';
  import { dueForecast, retention, reviewsPerDay, stateBreakdown, streak } from '../lib/stats';
  import BarChart from './BarChart.svelte';

  let scope = $state<string>('');

  const scopeIds = $derived(scope ? app.tree.subtreeIds(scope) : null);
  const cards = $derived(app.cardsIn(scope || null));
  const reviews = $derived(scopeIds ? app.allReviews.filter((r) => scopeIds.has(r.collectionId)) : app.allReviews);

  const c = $derived(app.countsFor(scope || null));
  const todayCount = $derived(reviews.filter((r) => r.day === app.today).length);
  const days = $derived(streak(app.allReviews, app.today));
  const ret = $derived(retention(reviews, app.today));
  const perDay = $derived(reviewsPerDay(reviews, app.today, 30));
  const forecast = $derived(dueForecast(cards, (ms) => localDay(ms), app.today, 7));
  const stages = $derived(stateBreakdown(cards));

  const dayLabel = (d: string) => {
    const [y, m, dd] = d.split('-').map(Number);
    return new Date(y, m - 1, dd).toLocaleDateString(app.lang, { weekday: 'short' });
  };
</script>

<div class="row head">
  <h1>{app.t('stats')}</h1>
  <span class="spacer"></span>
  <select class="input scope" bind:value={scope}>
    <option value="">{app.t('allCollections')}</option>
    {#each app.tree.flatten() as { c: col, depth } (col.id)}
      <option value={col.id}>{'\u00a0\u00a0'.repeat(depth)}{depth ? '└ ' : ''}{col.name}</option>
    {/each}
  </select>
</div>

<div class="tiles">
  <div class="panel tile"><div class="v">{c.due}</div><div class="muted">{app.t('dueToday')}</div></div>
  <div class="panel tile"><div class="v">{todayCount}</div><div class="muted">{app.t('reviewsToday')}</div></div>
  <div class="panel tile"><div class="v">🔥 {days}</div><div class="muted">{app.t('streak')}</div></div>
  <div class="panel tile"><div class="v">{ret === null ? '–' : Math.round(ret * 100) + ' %'}</div><div class="muted">{app.t('retention')}</div></div>
</div>

<section class="panel">
  <h2>{app.t('reviewsPerDay')}</h2>
  <BarChart values={perDay.map((d) => d.count)} labels={perDay.map((d, i) => (i % 5 === 4 ? d.day.slice(8) : ''))} />
</section>

<section class="panel">
  <h2>{app.t('forecast')}</h2>
  <BarChart values={forecast} labels={forecast.map((_, i) => dayLabel(addDays(app.today, i)))} color="var(--easy)" showValues />
</section>

<section class="panel">
  <h2>{app.t('breakdown')}</h2>
  <div class="stagebar">
    <span style="flex:{stages.new};background:var(--good)"></span>
    <span style="flex:{stages.learning};background:var(--hard)"></span>
    <span style="flex:{stages.review};background:var(--easy)"></span>
    <span style="flex:{stages.mature};background:var(--accent)"></span>
  </div>
  <ul class="legend">
    <li><i style="background:var(--good)"></i>{app.t('stage_new')} <b>{stages.new}</b></li>
    <li><i style="background:var(--hard)"></i>{app.t('stage_learning')} <b>{stages.learning}</b></li>
    <li><i style="background:var(--easy)"></i>{app.t('stage_review')} <b>{stages.review}</b></li>
    <li><i style="background:var(--accent)"></i>{app.t('stage_mature')} <b>{stages.mature}</b></li>
  </ul>
</section>

<style>
  .head {
    margin-bottom: 1rem;
  }
  .head h1 {
    margin: 0;
  }
  .scope {
    width: auto;
    max-width: 60%;
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 0.75rem;
    margin-bottom: 1rem;
  }
  @media (min-width: 640px) {
    .tiles {
      grid-template-columns: repeat(4, 1fr);
    }
  }
  .tile {
    text-align: center;
  }
  .v {
    font-size: 1.6rem;
    font-weight: 800;
    color: var(--accent);
  }
  section {
    margin-bottom: 1rem;
  }
  .stagebar {
    display: flex;
    height: 14px;
    border-radius: 7px;
    overflow: hidden;
    background: var(--surface-2);
  }
  .legend {
    list-style: none;
    padding: 0;
    margin: 0.75rem 0 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1.25rem;
  }
  .legend i {
    display: inline-block;
    width: 10px;
    height: 10px;
    border-radius: 3px;
    margin-right: 0.35rem;
  }
</style>
