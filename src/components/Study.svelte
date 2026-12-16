<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import type { Grade } from 'ts-fsrs';
  import { app } from '../lib/app.svelte';
  import { diffAnswer, isCorrect, type DiffPart } from '../lib/answer';
  import { plainText } from '../lib/content';
  import { endOfLocalDay } from '../lib/dates';
  import { LEARN_AHEAD_MS, type StudyItem } from '../lib/queue';
  import { href } from '../lib/router';
  import { formatInterval, preview } from '../lib/srs';
  import { speak, stopSpeaking, ttsSupported } from '../lib/tts';
  import CardContent from './CardContent.svelte';
  import Icon from './Icon.svelte';

  let { collectionId }: { collectionId: string | null } = $props();

  // Build the session once at start; it is not affected by later sync updates.
  // svelte-ignore state_referenced_locally
  let queue: StudyItem[] = app.queueFor(collectionId);
  let learning: StudyItem[] = [];
  let current = $state<StudyItem | null>(null);
  let revealed = $state(false);
  let waiting = $state(false);
  let reviewed = $state(0);
  let remaining = $state(0);
  let typed = $state('');
  let checked = $state<{ ok: boolean; diff: DiffPart[] } | null>(null);
  let input: HTMLInputElement | undefined = $state();
  let timer: ReturnType<typeof setInterval> | undefined;

  // svelte-ignore state_referenced_locally
  const exitHref = collectionId ? href.collection(collectionId) : href.home();
  // svelte-ignore state_referenced_locally
  const title = collectionId ? app.tree.byId.get(collectionId)?.name ?? '' : app.t('allCollections');

  const front = $derived(current ? (current.dir === 'forward' ? current.card.front : current.card.back) : '');
  const back = $derived(current ? (current.dir === 'forward' ? current.card.back : current.card.front) : '');
  const isTyped = $derived(current?.card.type === 'typed');
  const lang = $derived(current ? app.tree.ttsLang(current.card.collectionId) : null);

  const intervals = $derived.by(() => {
    if (!current || !revealed) return null;
    const now = Date.now();
    const p = preview(current.srs, now);
    const units = { min: app.t('units_min'), h: app.t('units_h'), d: app.t('units_d'), mo: app.t('units_mo'), y: app.t('units_y') };
    return ([1, 2, 3, 4] as Grade[]).map((g) => formatInterval(p[g].due - now, units));
  });

  function updateRemaining() {
    remaining = queue.length + learning.length + (current ? 1 : 0);
  }

  function next() {
    revealed = false;
    typed = '';
    checked = null;
    stopSpeaking();
    const now = Date.now();
    learning.sort((a, b) => a.srs.due - b.srs.due);
    let item: StudyItem | undefined;
    if (learning.length && learning[0].srs.due <= now) item = learning.shift();
    else if (queue.length) item = queue.shift();
    else if (learning.length && learning[0].srs.due <= now + LEARN_AHEAD_MS) item = learning.shift();

    if (item) {
      // Always use the freshest card data (it may have been edited on another device).
      const fresh = app.cards.get(item.card.id);
      if (fresh && !fresh.deleted && fresh.srs[item.dir]) item = { card: fresh, dir: item.dir, srs: fresh.srs[item.dir]! };
      else if (fresh?.deleted) return next();
    }
    current = item ?? null;
    waiting = !item && learning.length > 0;
    updateRemaining();
    if (isTyped) setTimeout(() => input?.focus(), 30);
  }

  function reveal() {
    if (!current || revealed) return;
    if (isTyped && !checked) {
      const expected = plainText(back);
      checked = { ok: isCorrect(typed, expected), diff: diffAnswer(typed, expected) };
    }
    revealed = true;
  }

  function rate(g: Grade) {
    if (!current || !revealed) return;
    const card = app.review(current, g);
    const s = card.srs[current.dir]!;
    reviewed++;
    if ((s.state === 1 || s.state === 3) && s.due <= endOfLocalDay(Date.now())) {
      learning.push({ card, dir: current.dir, srs: s });
    }
    current = null;
    next();
  }

  function onKey(e: KeyboardEvent) {
    const inField = (e.target as HTMLElement)?.tagName === 'INPUT';
    if (!current) return;
    if (!revealed && (e.key === 'Enter' || (e.key === ' ' && !inField))) {
      e.preventDefault();
      reveal();
    } else if (revealed && !inField && ['1', '2', '3', '4'].includes(e.key)) {
      rate(Number(e.key) as Grade);
    } else if (revealed && e.key === 'Enter') {
      e.preventDefault();
      rate(checked && !checked.ok ? 1 : 3);
    }
  }

  onMount(() => {
    next();
    timer = setInterval(() => {
      if (waiting) next();
    }, 15_000);
  });
  onDestroy(() => {
    clearInterval(timer);
    stopSpeaking();
  });

  const RATINGS: { g: Grade; key: 'again' | 'hard' | 'good' | 'easy'; color: string }[] = [
    { g: 1, key: 'again', color: 'var(--again)' },
    { g: 2, key: 'hard', color: 'var(--hard)' },
    { g: 3, key: 'good', color: 'var(--good)' },
    { g: 4, key: 'easy', color: 'var(--easy)' },
  ];
</script>

<svelte:window onkeydown={onKey} />

<div class="study">
  <div class="row bar">
    <a class="btn icon ghost" href={exitHref} aria-label={app.t('close')}><Icon name="close" /></a>
    <span class="title">{title}</span>
    <span class="spacer"></span>
    {#if current}<span class="badge">{app.t('remaining', { n: remaining })}</span>{/if}
  </div>

  {#if current}
    <div class="panel flash" class:revealed>
      <div class="meta row">
        {#if current.dir === 'reverse'}<span class="badge">⇄ {app.t('reverseHint')}</span>{/if}
        {#if current.srs.state === 0}<span class="badge new">{app.t('stage_new')}</span>{/if}
        <span class="spacer"></span>
        {#if ttsSupported}
          <button class="btn icon ghost small" aria-label={app.t('readAloud')} onclick={() => speak(plainText(front), lang)}><Icon name="speaker" size={18} /></button>
        {/if}
      </div>

      <div class="side front-side"><CardContent html={front} /></div>

      {#if isTyped && !revealed}
        <form class="typed" onsubmit={(e) => (e.preventDefault(), reveal())}>
          <input class="input" bind:this={input} bind:value={typed} placeholder={app.t('typeAnswer')} autocomplete="off" autocapitalize="off" spellcheck="false" />
        </form>
      {/if}

      {#if revealed}
        <hr />
        {#if checked}
          <div class="check" class:ok={checked.ok}>
            {#if checked.ok}
              <strong>✓ {app.t('correct')}</strong>
            {:else}
              <div><strong>✗ {app.t('incorrect')}</strong></div>
              <div class="diff">
                {#each checked.diff as p}<span class={p.kind}>{p.text}</span>{/each}
              </div>
            {/if}
          </div>
        {/if}
        <div class="side back-side">
          <CardContent html={back} />
          {#if ttsSupported}
            <button class="btn icon ghost small speak2" aria-label={app.t('readAloud')} onclick={() => speak(plainText(back), lang)}><Icon name="speaker" size={18} /></button>
          {/if}
        </div>
      {/if}
    </div>

    <div class="controls">
      {#if !revealed}
        <button class="btn primary block big" onclick={reveal}>{isTyped ? app.t('check') : app.t('showAnswer')}</button>
      {:else}
        <div class="ratings">
          {#each RATINGS as r, i}
            <button class="btn rate" style="--c:{r.color}" onclick={() => rate(r.g)}>
              <span class="ival">{intervals?.[i]}</span>
              <span>{app.t(r.key)}</span>
            </button>
          {/each}
        </div>
      {/if}
      <p class="hint muted">{app.t('shortcutsHint')}</p>
    </div>
  {:else}
    <div class="panel done">
      {#if waiting}
        <div class="emoji">⏳</div>
        <p>{app.t('comeBackLater')}</p>
      {:else if reviewed}
        <div class="emoji">🎉</div>
        <h2>{app.t('sessionDone')}</h2>
        <p class="muted">{app.t('sessionDoneDetail', { n: reviewed })}</p>
      {:else}
        <div class="emoji">✨</div>
        <p>{app.t('nothingToStudy')}</p>
      {/if}
      <a class="btn primary" href={exitHref}>{app.t('back')}</a>
    </div>
  {/if}
</div>

<style>
  .study {
    max-width: 680px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    min-height: calc(100dvh - 120px);
  }
  .bar {
    margin-bottom: 0.75rem;
    flex-wrap: nowrap;
  }
  .title {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .flash {
    flex: 1;
    display: flex;
    flex-direction: column;
    padding: 1rem 1.25rem 1.5rem;
    min-height: 260px;
  }
  .meta {
    min-height: 34px;
  }
  .side {
    text-align: center;
    padding: 0.5rem 0;
    position: relative;
  }
  .front-side {
    margin-top: auto;
    margin-bottom: auto;
    font-size: 1.1em;
  }
  .flash.revealed .front-side {
    margin: 0.5rem 0;
  }
  .flash hr {
    border: none;
    border-top: 1px dashed var(--border);
    width: 100%;
    margin: 0.75rem 0;
  }
  .speak2 {
    position: absolute;
    right: -0.5rem;
    top: 0;
  }
  .typed {
    margin-top: 1rem;
  }
  .check {
    background: #fff5f5;
    border-radius: 10px;
    padding: 0.6rem 0.8rem;
    margin-bottom: 0.75rem;
    text-align: center;
    color: var(--again);
  }
  .check.ok {
    background: #ebfbee;
    color: var(--good);
  }
  .diff {
    margin-top: 0.35rem;
    font-family: ui-monospace, Menlo, monospace;
    font-size: 1.05rem;
    color: var(--text);
    overflow-wrap: anywhere;
  }
  .diff .extra {
    background: #ffe3e3;
    text-decoration: line-through;
    color: var(--again);
  }
  .diff .missing {
    background: #d3f9d8;
    color: var(--good);
    font-weight: 700;
  }
  .controls {
    position: sticky;
    bottom: 0;
    padding: 0.75rem 0 calc(0.25rem + env(safe-area-inset-bottom));
    background: linear-gradient(to top, var(--bg) 75%, transparent);
  }
  .big {
    min-height: 54px;
    font-size: 1.05rem;
  }
  .ratings {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 0.4rem;
  }
  .rate {
    flex-direction: column;
    gap: 0;
    min-height: 58px;
    padding: 0.3rem;
    border-color: var(--c);
    color: var(--c);
    font-weight: 600;
    white-space: normal;
  }
  .rate:hover {
    background: var(--c);
    color: #fff;
  }
  .ival {
    font-size: 0.75rem;
    font-weight: 500;
    opacity: 0.85;
  }
  .hint {
    text-align: center;
    font-size: 0.8rem;
    margin: 0.5rem 0 0;
    display: none;
  }
  @media (hover: hover) and (pointer: fine) {
    .hint {
      display: block;
    }
  }
  .done {
    text-align: center;
    padding: 2.5rem 1rem;
  }
  .emoji {
    font-size: 3rem;
  }
</style>
