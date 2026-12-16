<script lang="ts">
  import { app } from './lib/app.svelte';
  import { href, parse, type Route } from './lib/router';
  import Icon from './components/Icon.svelte';
  import Login from './components/Login.svelte';
  import Home from './components/Home.svelte';
  import CollectionView from './components/CollectionView.svelte';
  import CardEditor from './components/CardEditor.svelte';
  import Study from './components/Study.svelte';
  import Stats from './components/Stats.svelte';
  import Settings from './components/Settings.svelte';
  import Import from './components/Import.svelte';

  let route = $state<Route>(parse(location.hash));

  $effect(() => {
    const onHash = () => {
      route = parse(location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  });

  const nav = [
    { name: 'home', icon: 'home', href: href.home(), label: 'home' },
    { name: 'stats', icon: 'stats', href: href.stats(), label: 'stats' },
    { name: 'settings', icon: 'settings', href: href.settings(), label: 'settings' },
  ] as const;

  const activeTab = $derived(route.name === 'stats' ? 'stats' : route.name === 'settings' ? 'settings' : 'home');
  const hasData = $derived(app.version >= 0 && (app.dataReady || app.tree.byId.size > 0 || app.liveCards.length > 0));
</script>

{#if !app.authReady}
  <div class="center muted">{app.t('loading')}</div>
{:else if !app.user}
  <Login />
{:else}
  <header class="topbar">
    <a class="brand" href={href.home()}>
      <img src="./icons/icon.svg" alt="" width="28" height="28" />
      <span>{app.t('appName')}</span>
    </a>
    <nav class="topnav">
      {#each nav as n}
        <a href={n.href} class:active={activeTab === n.name}><Icon name={n.icon} size={18} />{app.t(n.label)}</a>
      {/each}
    </nav>
  </header>

  {#if !app.online}
    <div class="offline">{app.t('offline')}</div>
  {/if}

  <main class:study={route.name === 'study'}>
    {#if !hasData}
      <div class="center muted">{app.t('loading')}</div>
    {:else if route.name === 'home'}
      <Home />
    {:else if route.name === 'collection'}
      {#key route.id}<CollectionView id={route.id} />{/key}
    {:else if route.name === 'newCard'}
      {#key route.collectionId}<CardEditor collectionId={route.collectionId} />{/key}
    {:else if route.name === 'editCard'}
      {#key route.id}<CardEditor cardId={route.id} />{/key}
    {:else if route.name === 'study'}
      {#key route.collectionId}<Study collectionId={route.collectionId} />{/key}
    {:else if route.name === 'stats'}
      <Stats />
    {:else if route.name === 'settings'}
      <Settings />
    {:else if route.name === 'import'}
      <Import collectionId={route.collectionId} />
    {/if}
  </main>

  {#if route.name !== 'study'}
    <nav class="bottomnav">
      {#each nav as n}
        <a href={n.href} class:active={activeTab === n.name}>
          <Icon name={n.icon} size={22} /><span>{app.t(n.label)}</span>
        </a>
      {/each}
    </nav>
  {/if}
{/if}

{#if app.toast}
  <div class="toast" class:error={app.toast.kind === 'error'} role="status">{app.toast.msg}</div>
{/if}

<style>
  .center {
    display: grid;
    place-items: center;
    min-height: 60dvh;
  }
  .topbar {
    position: sticky;
    top: 0;
    z-index: 10;
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 0.6rem 1rem;
    padding-top: max(0.6rem, env(safe-area-inset-top));
    background: rgba(246, 245, 251, 0.9);
    backdrop-filter: blur(8px);
    border-bottom: 1px solid var(--border);
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-weight: 700;
    font-size: 1.1rem;
    color: var(--text);
  }
  .topnav {
    margin-left: auto;
    display: none;
    gap: 0.25rem;
  }
  .topnav a {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.45rem 0.8rem;
    border-radius: 8px;
    color: var(--muted);
    font-weight: 500;
  }
  .topnav a.active,
  .topnav a:hover {
    background: var(--accent-soft);
    color: var(--accent);
  }
  main {
    max-width: 860px;
    margin: 0 auto;
    padding: 1rem 1rem calc(var(--nav-h) + 1.5rem + env(safe-area-inset-bottom));
  }
  main.study {
    padding-bottom: 1.5rem;
  }
  .offline {
    background: #fff4e6;
    color: #a35a00;
    text-align: center;
    padding: 0.4rem 1rem;
    font-size: 0.9rem;
  }
  .bottomnav {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    z-index: 10;
    display: flex;
    height: calc(var(--nav-h) + env(safe-area-inset-bottom));
    padding-bottom: env(safe-area-inset-bottom);
    background: var(--surface);
    border-top: 1px solid var(--border);
  }
  .bottomnav a {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    color: var(--muted);
    font-size: 0.75rem;
    font-weight: 500;
  }
  .bottomnav a.active {
    color: var(--accent);
  }
  @media (min-width: 720px) {
    .topnav {
      display: flex;
    }
    .bottomnav {
      display: none;
    }
    main {
      padding-bottom: 2rem;
      padding-top: 1.5rem;
    }
  }
  .toast {
    position: fixed;
    left: 50%;
    transform: translateX(-50%);
    bottom: calc(var(--nav-h) + 1rem + env(safe-area-inset-bottom));
    z-index: 100;
    background: #2b2840;
    color: #fff;
    padding: 0.7rem 1.1rem;
    border-radius: 10px;
    box-shadow: var(--shadow);
    max-width: calc(100vw - 2rem);
  }
  .toast.error {
    background: var(--danger);
  }
  @media (min-width: 720px) {
    .toast {
      bottom: 1.5rem;
    }
  }
</style>
