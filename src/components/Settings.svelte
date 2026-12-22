<script lang="ts">
  import { onMount } from 'svelte';
  import { app } from '../lib/app.svelte';
  import { downloadJson, makeBackup } from '../lib/import/backup';
  import { currentToken, enablePush, pushStatus, type PushStatus } from '../lib/notifications';
  import { href } from '../lib/router';
  import Icon from './Icon.svelte';

  let status = $state<PushStatus | null>(null);
  let busy = $state(false);
  let deviceOptOut = $state(typeof localStorage !== 'undefined' && localStorage.getItem('pushDisabled') === '1');

  onMount(async () => {
    if (!('switch' in HTMLInputElement.prototype)) {
      import('input-switch-polyfill');
    }
    status = await pushStatus();
    // Keep this device's token fresh (tokens can rotate).
    if (status === 'granted' && app.settings.reminderEnabled && !deviceOptOut) {
      currentToken().then((t) => t && app.saveFcmToken(t)).catch(() => {});
    }
  });

  async function toggleReminder(on: boolean, inputEl?: HTMLInputElement) {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    if (!on) {
      app.updateSettings({ reminderEnabled: false });
      return;
    }
    busy = true;
    try {
      const token = await enablePush();
      status = await pushStatus();
      if (token) {
        localStorage.removeItem('pushDisabled');
        deviceOptOut = false;
        app.saveFcmToken(token);
        app.updateSettings({ reminderEnabled: true, timezone });
      } else if (inputEl) {
        inputEl.checked = app.settings.reminderEnabled;
      }
    } catch (e) {
      if (inputEl) inputEl.checked = app.settings.reminderEnabled;
      app.notify(app.t('error', { msg: (e as Error).message }), 'error');
    } finally {
      busy = false;
    }
  }

  async function enableOnThisDevice() {
    busy = true;
    try {
      const token = await enablePush();
      status = await pushStatus();
      if (token) {
        localStorage.removeItem('pushDisabled');
        deviceOptOut = false;
        app.saveFcmToken(token);
      }
    } catch (e) {
      app.notify(app.t('error', { msg: (e as Error).message }), 'error');
    } finally {
      busy = false;
    }
  }

  async function disableOnThisDevice() {
    busy = true;
    try {
      const token = await currentToken();
      if (token) app.deleteFcmToken(token);
      localStorage.setItem('pushDisabled', '1');
      deviceOptOut = true;
    } catch (e) {
      app.notify(app.t('error', { msg: (e as Error).message }), 'error');
    } finally {
      busy = false;
    }
  }

  function exportBackup() {
    downloadJson(`flashcards-${app.today}.json`, makeBackup(app.collections.values(), app.cards.values(), app.reviews.values()));
  }

  const hours = Array.from({ length: 24 }, (_, h) => h);
</script>

<h1>{app.t('settings')}</h1>

<section class="panel stack">
  <label class="field">
    <span>{app.t('language')}</span>
    <select class="input" value={app.lang} onchange={(e) => app.updateSettings({ language: (e.currentTarget as HTMLSelectElement).value as 'fr' | 'en' })}>
      <option value="fr">Français</option>
      <option value="en">English</option>
    </select>
  </label>
  <label class="field">
    <span>{app.t('newCardsPerDay')}</span>
    <input
      class="input"
      type="number"
      min="0"
      max="1000"
      inputmode="numeric"
      value={app.settings.newCardsPerDay}
      onchange={(e) => {
        const v = Math.max(0, Math.min(1000, Math.round(Number((e.currentTarget as HTMLInputElement).value) || 0)));
        app.updateSettings({ newCardsPerDay: v });
      }}
    />
  </label>
</section>

<section class="panel">
  <div class="row rem-head">
    <h2><Icon name="bell" size={18} /> {app.t('reminders')}</h2>
    <span class="spacer"></span>
    {#if status !== 'unconfigured'}
      <label class="switch-label">
        <span>{app.settings.reminderEnabled ? app.t('reminderOn') : app.t('reminderOff')}</span>
        <input
          type="checkbox"
          {...({ switch: '' } as Record<string, unknown>)}
          checked={app.settings.reminderEnabled}
          disabled={busy || (!app.settings.reminderEnabled && (status === null || status === 'unsupported' || status === 'denied'))}
          onchange={(e) => toggleReminder(e.currentTarget.checked, e.currentTarget)}
        />
      </label>
    {/if}
  </div>
  <p class="muted">{app.t('reminderHelp')}</p>
  {#if status === 'unconfigured'}
    <p class="muted">{app.t('notificationsNotConfigured')}</p>
  {:else if app.settings.reminderEnabled}
    <label class="field hour">
      <span>{app.t('reminderHour')}</span>
      <select
        class="input"
        value={app.settings.reminderHour}
        onchange={(e) =>
          app.updateSettings({
            reminderHour: Number((e.currentTarget as HTMLSelectElement).value),
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
          })}
      >
        {#each hours as h}<option value={h}>{String(h).padStart(2, '0')}:00</option>{/each}
      </select>
    </label>
    {#if status === 'granted' && !deviceOptOut}
      <div class="row device-row">
        <span class="muted small">{app.t('notificationsEnabled')}</span>
        <button class="btn small" disabled={busy} onclick={disableOnThisDevice}>{app.t('disableNotifications')}</button>
      </div>
    {:else if status === 'default' || (status === 'granted' && deviceOptOut)}
      <div class="row device-row">
        {#if deviceOptOut}<span class="muted small">{app.t('notificationsDisabledDevice')}</span>{/if}
        <button class="btn small" disabled={busy} onclick={enableOnThisDevice}>{app.t('enableNotifications')}</button>
      </div>
    {:else if status === 'denied'}
      <p class="warn">{app.t('notificationsBlocked')}</p>
    {:else if status === 'unsupported'}
      <p class="muted">{app.t('notificationsUnsupported')}</p>
    {/if}
  {:else if status === 'denied'}
    <p class="warn">{app.t('notificationsBlocked')}</p>
  {:else if status === 'unsupported'}
    <p class="muted">{app.t('notificationsUnsupported')}</p>
  {/if}
</section>

<section class="panel stack">
  <h2>{app.t('dataSection')}</h2>
  <div class="row">
    <button class="btn" onclick={exportBackup}><Icon name="download" size={16} />{app.t('exportBackup')}</button>
    <a class="btn" href={href.import(null)}><Icon name="upload" size={16} />{app.t('import')}</a>
  </div>
</section>

<section class="panel">
  <h2>{app.t('account')}</h2>
  <div class="row">
    {#if app.user?.photoURL}<img class="avatar" src={app.user.photoURL} alt="" referrerpolicy="no-referrer" />{/if}
    <div>
      {#if app.user?.displayName}<div>{app.user.displayName}</div>{/if}
      <div class:muted={!!app.user?.displayName} class:small={!!app.user?.displayName}>{app.user?.email}</div>
    </div>
    <span class="spacer"></span>
    <button class="btn" onclick={() => app.signOut()}>{app.t('signOut')}</button>
  </div>
</section>

<style>
  section {
    margin-bottom: 1rem;
  }
  h2 {
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }
  .field {
    margin-bottom: 0;
  }
  .rem-head h2 {
    margin: 0;
  }
  .switch-label {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 44px;
    cursor: pointer;
    font-weight: 500;
  }
  input[type='checkbox'][switch] {
    accent-color: var(--accent);
    margin: 0;
    cursor: pointer;
  }
  input[type='checkbox'][switch]:focus-visible {
    outline: 3px solid var(--accent);
    outline-offset: 4px;
  }
  .device-row {
    margin-top: 0.75rem;
    justify-content: space-between;
  }
  .hour {
    margin-top: 0.75rem;
    max-width: 220px;
  }
  .warn {
    color: var(--hard);
  }
  .avatar {
    width: 40px;
    height: 40px;
    border-radius: 50%;
  }
  .small {
    font-size: 0.85rem;
  }
</style>
