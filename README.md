# Flashcards

A personal, cross-device flashcards Progressive Web App (PWA) hosted on **GitHub Pages** and synchronized via **Firebase** (free Spark plan, no billing required). Installable on Android and usable in any desktop browser, with full offline support.

## Features

- **Unlimited nested collections**: organize subjects into folders and sub-collections (e.g. `Biology › Cells › Mitochondria`), rename/move/delete with breadcrumb navigation, and study any collection together with all of its sub-collections.
- **Three card types**:
  - **Basic**: front → back
  - **Reversible**: scheduled independently in both directions
  - **Type the answer**: case-, accent-, and punctuation-insensitive checking with character-level diff highlights
- **Rich card editor**: bold, italic, underline, strikethrough, lists, text colors, highlights, KaTeX LaTeX formulas (inline and block), and syntax-highlighted code blocks (TipTap + DOMPurify sanitization).
- **Spaced repetition**: powered by **FSRS** (`ts-fsrs`) with Again / Hard / Good / Easy ratings, configurable daily new-card limit, and keyboard shortcuts on desktop (`Space` / `Enter` to reveal, `1`–`4` to rate).
- **Read aloud (TTS)**: built-in Web Speech API pronunciation button with a per-collection language setting (inherited by sub-collections).
- **Progress stats**: cards due today, current day streak, 30-day mature retention rate, reviews per day, 7-day forecast, and card stage breakdown.
- **Import & backup**:
  - Paste two columns from a spreadsheet or upload `.csv` / `.tsv`
  - Import Anki `.apkg` decks (sub-decks map to sub-collections; media is omitted and cloze notes convert to basic cards)
  - Full JSON backup export and restore
- **Bilingual UI**: French / English switcher in Settings and on the sign-in screen.
- **Optional daily reminders**: push notifications via Firebase Cloud Messaging when cards are due, triggered by a scheduled GitHub Actions workflow.

## Turning reminders on or off

Reminders can be controlled at two levels:

- **Per user & per device (in the app)**: open **Settings → Daily reminder** and flip the **On / Off** switch. When enabled, pick the local reminder hour and use **Enable notifications on this device** / **Disable on this device** to choose which devices receive push notifications.
- **Repository-wide (GitHub Actions)**: set the GitHub **repository variable** `REMINDERS_ENABLED` to `true` to run the hourly [reminders workflow](.github/workflows/reminders.yml), or `false` to pause it without deleting your Firebase secrets. You can still trigger a one-off run manually from the **Actions** tab.

## Tech stack

- **UI & build**: Vite, Svelte 5, TypeScript, `vite-plugin-pwa` (Workbox service worker)
- **Sync & auth**: Firebase Auth (Google and Email/Password sign-in) and Cloud Firestore with unlimited persistent offline cache and delta sync
- **Scheduling**: `ts-fsrs`
- **Editor & rendering**: TipTap, KaTeX, Lowlight, DOMPurify
- **Import**: PapaParse (CSV), JSZip + `sql.js` + `fzstd` (Anki `.apkg`)

## Documentation

- [SETUP.md](SETUP.md) — step-by-step guide to configure Firebase, deploy security rules, publish on GitHub Pages, and set up daily push reminders.
- [docs/data-model.md](docs/data-model.md) — Firestore document schemas, delta-sync strategy, and tombstone rules.

## Local development

```bash
npm install
cp .env.example .env.local   # fill in your Firebase web config
npm run dev
```

Or run completely offline against the local Firebase Auth + Firestore emulators (requires Java):

```bash
npm run emulators            # terminal 1 (Emulator UI on http://localhost:4000)
npm run dev:emu              # terminal 2
```

## Scripts

```bash
npm run check                # Svelte & TypeScript checks
npm test                     # unit tests (Vitest)
npm run test:rules           # Firestore security rules tests (starts the emulator)
npm run build                # production build + PWA service worker in dist/
```
