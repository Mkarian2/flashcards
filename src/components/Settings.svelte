<script lang="ts">
  import { onMount } from 'svelte';
  import { app } from '../lib/app.svelte';
  import { downloadJson, makeBackup } from '../lib/import/backup';
  import { currentToken, enablePush, pushStatus, type PushStatus } from '../lib/notifications';
  import { href } from '../lib/router';
  import Icon from './Icon.svelte';

  let status = $state<PushStatus | null>(null);
  let busy = $state(false);

  onMount(async () => {
    status = await pushStatus();
    // Keep this device's token fresh (tokens can rotate).
    if (status === 'granted' && app.settings.reminderEnabled) {
      currentToken().then((t) => t && app.saveFcmToken(t)).catch(() => {});
    }
  });

  async function toggleReminder(on: boolean) {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    if (!on) return app.updateSettings({ reminderEnabled: false });
    busy = true;
    try {
      const token = await enablePush();
      status = await pushStatus();
      if (token) {
        app.saveFcmToken(token);
        app.updateSettings({ reminderEnabled: true, timezone });
      }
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
  <h2><Icon name="bell" size={18} /> {app.t('reminders')}</h2>
  <p class="muted">{app.t('reminderHelp')}</p>
  {#if status === 'unconfigured'}
    <p class="muted">{app.t('notificationsNotConfigured')}</p>
  {:else if status === 'unsupported'}
    <p class="muted">{app.t('notificationsUnsupported')}</p>
  {:else if status === 'denied'}
    <p class="warn">{app.t('notificationsBlocked')}</p>
  {:else if status}
    <label class="toggle">
      <input type="checkbox" checked={app.settings.reminderEnabled && status === 'granted'} disabled={busy} onchange={(e) => toggleReminder((e.currentTarget as HTMLInputElement).checked)} />
      <span>{app.t('enableNotifications')}</span>
    </label>
    {#if app.settings.reminderEnabled}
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
    {/if}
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
      <div>{app.user?.displayName}</div>
      <div class="muted small">{app.user?.email}</div>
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
  .toggle {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-height: 44px;
    cursor: pointer;
  }
  .toggle input {
    width: 22px;
    height: 22px;
    accent-color: var(--accent);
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
