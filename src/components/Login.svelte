<script lang="ts">
  import { app } from '../lib/app.svelte';

  type Mode = 'signin' | 'signup' | 'reset';

  let mode = $state<Mode>('signin');
  let email = $state('');
  let password = $state('');
  let showPassword = $state(false);
  let busy = $state(false);
  let error = $state('');
  let info = $state('');
  let emailInput: HTMLInputElement | undefined = $state();

  function setMode(m: Mode) {
    mode = m;
    error = '';
    info = '';
    showPassword = false;
  }

  async function signInGoogle() {
    error = '';
    info = '';
    busy = true;
    try {
      await app.signIn();
    } finally {
      busy = false;
    }
  }

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    error = '';
    info = '';
    busy = true;
    try {
      let err: string | null;
      if (mode === 'signin') err = await app.signInWithEmail(email, password);
      else if (mode === 'signup') err = await app.signUpWithEmail(email, password);
      else {
        err = await app.resetPassword(email);
        if (!err) info = app.t('resetLinkSent');
      }
      if (err) error = err;
    } finally {
      busy = false;
    }
  }
</script>

<div class="login">
  <div class="panel box">
    <img src="./icons/icon.svg" alt="" width="88" height="88" />
    <h1>{app.t('appName')}</h1>
    <p class="muted">{app.t('signInTagline')}</p>

    <button type="button" class="btn block" onclick={signInGoogle} disabled={busy}>
      <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
        <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
        <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
        <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
      </svg>
      {app.t('signIn')}
    </button>

    <div class="divider muted" aria-hidden="true"><span>{app.t('or')}</span></div>

    <form method="post" onsubmit={submit} class="form">
      <div class="field-group">
        <label for="login-email">{app.t('email')}</label>
        <input
          bind:this={emailInput}
          id="login-email"
          name="email"
          type="email"
          class="input"
          autocomplete="username"
          autocorrect="off"
          autocapitalize="none"
          spellcheck="false"
          enterkeyhint={mode === 'reset' ? 'done' : 'next'}
          required
          bind:value={email}
          oninput={() => (error = '')}
        />
      </div>

      {#if mode !== 'reset'}
        <div class="field-group">
          <label for="login-password">{app.t('password')}</label>
          <div class="pw-wrap">
            <input
              id="login-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              class="input pw-input"
              autocomplete={mode === 'signup' ? 'new-password' : 'current-password'}
              minlength={mode === 'signup' ? 6 : undefined}
              enterkeyhint="done"
              required
              aria-describedby={mode === 'signup' ? 'pw-hint' : undefined}
              bind:value={password}
              oninput={() => (error = '')}
            />
            <button
              type="button"
              class="pw-toggle"
              aria-pressed={showPassword}
              aria-label={app.t(showPassword ? 'hidePassword' : 'showPassword')}
              onclick={() => (showPassword = !showPassword)}
            >
              {#if showPassword}
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                  <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                  <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                  <line x1="1" y1="1" x2="23" y2="23" />
                </svg>
              {:else}
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              {/if}
            </button>
          </div>
          {#if mode === 'signup'}
            <span id="pw-hint" class="hint muted">{app.t('passwordHint')}</span>
          {/if}
        </div>
      {/if}

      {#if error}<p class="err" role="alert">{error}</p>{/if}
      {#if info}<p class="info" role="status">{info}</p>{/if}

      <button type="submit" class="btn primary block" disabled={busy}>
        {app.t(mode === 'signin' ? 'signInEmail' : mode === 'signup' ? 'createAccount' : 'sendResetLink')}
      </button>

      <div class="links">
        {#if mode === 'signin'}
          <button type="button" class="link-btn" onclick={() => setMode('reset')}>{app.t('forgotPassword')}</button>
          <button type="button" class="link-btn" onclick={() => setMode('signup')}>{app.t('noAccountYet')}</button>
        {:else if mode === 'signup'}
          <button type="button" class="link-btn" onclick={() => setMode('signin')}>{app.t('haveAccount')}</button>
        {:else}
          <button type="button" class="link-btn" onclick={() => setMode('signin')}>{app.t('backToSignIn')}</button>
        {/if}
      </div>
    </form>

    <div class="lang row">
      <button type="button" class="btn ghost small" class:active={app.lang === 'fr'} onclick={() => app.setLanguage('fr')}>Français</button>
      <button type="button" class="btn ghost small" class:active={app.lang === 'en'} onclick={() => app.setLanguage('en')}>English</button>
    </div>
  </div>
</div>

<style>
  .login {
    min-height: 100dvh;
    display: grid;
    place-items: center;
    padding: 1rem;
  }
  .box {
    width: min(400px, 100%);
    text-align: center;
    padding: 2rem 1.5rem;
  }
  h1 {
    margin-top: 0.5rem;
  }
  .divider {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin: 1.1rem 0;
    font-size: 0.875rem;
  }
  .divider::before,
  .divider::after {
    content: '';
    flex: 1;
    height: 1px;
    background: var(--border);
  }
  .form {
    text-align: left;
  }
  .field-group {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    margin-block-end: 1rem;
  }
  .field-group label {
    font-size: 0.9rem;
    font-weight: 500;
    color: var(--muted);
  }
  .form :global(.input) {
    min-height: 48px;
    font-size: max(1rem, 1em);
  }
  .form :global(.input:user-invalid) {
    border-color: var(--danger);
  }
  .form :global(.input:focus-visible) {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
  .pw-wrap {
    position: relative;
    display: flex;
    align-items: center;
  }
  .pw-input {
    padding-inline-end: 3rem;
  }
  .pw-toggle {
    position: absolute;
    inset-inline-end: 2px;
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
    border: none;
    background: transparent;
    color: var(--muted);
    border-radius: 8px;
    cursor: pointer;
  }
  .pw-toggle:hover {
    background: var(--surface-2);
    color: var(--text);
  }
  .pw-toggle:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
  .hint {
    font-size: 0.82rem;
  }
  .err {
    margin: 0 0 0.75rem;
    padding: 0.6rem 0.75rem;
    border-radius: 8px;
    background: #fff5f5;
    color: var(--danger);
    font-size: 0.9rem;
  }
  .info {
    margin: 0 0 0.75rem;
    padding: 0.6rem 0.75rem;
    border-radius: 8px;
    background: #ebfbee;
    color: var(--good);
    font-size: 0.9rem;
  }
  .links {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.15rem;
    margin-top: 0.75rem;
  }
  .link-btn {
    border: none;
    background: transparent;
    color: var(--accent);
    font-size: 0.9rem;
    font-weight: 500;
    padding: 0.45rem 0.6rem;
    min-height: 40px;
    border-radius: 8px;
    cursor: pointer;
  }
  .link-btn:hover {
    background: var(--accent-soft);
  }
  .link-btn:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
  .lang {
    justify-content: center;
    margin-top: 0.75rem;
  }
  .lang .active {
    color: var(--accent);
    font-weight: 700;
  }
</style>
