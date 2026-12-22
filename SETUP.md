# Setup guide

About 20 minutes, one time. Everything is free: Firebase stays on the **Spark** plan (no credit card,
so it can never bill you) and the site is hosted on **GitHub Pages**.

The app will live at `https://<your-github-username>.github.io/<repo-name>/`.

---

## 1. Create the Firebase project

1. Go to <https://console.firebase.google.com> → **Create a project** (any name, e.g. `flashcards-athenais`).
   Google Analytics is not needed.
2. **Authentication** → *Get started* → *Sign-in method* → enable **Google** and **Email/Password** → Save.
3. **Authentication** → *Settings* → *Authorized domains* → **Add domain** → `<your-github-username>.github.io`.
4. **Firestore Database** → *Create database* → choose a location close to you (e.g. `eur3` / `europe-west`)
   → start in **production mode**.
5. **Project settings** (⚙️) → *General* → *Your apps* → click the **Web** icon `</>` → register an app
   (no Firebase Hosting). Keep the `firebaseConfig` values shown; you need them in step 3.

## 2. Deploy the security rules

The rules (`firestore.rules`) make sure each person can only read and write their own cards.

```bash
npm install
npx firebase login
npx firebase deploy --only firestore:rules --project <your-firebase-project-id>
```

Re-run the last command whenever `firestore.rules` changes.

## 3. Put the code on GitHub

1. Create a new **public** repository on GitHub (GitHub Pages is free for public repos; the
   *code* is public, the *cards* are not, they live in Firebase behind the rules).
2. Push this folder:
   ```bash
   git add -A && git commit -m "Flashcards app"
   git branch -M main
   git remote add origin https://github.com/<you>/<repo>.git
   git push -u origin main
   ```
3. Repo → **Settings → Pages** → *Source*: **GitHub Actions**.
4. Repo → **Settings → Secrets and variables → Actions → Variables** tab → add these **variables**
   (values from the `firebaseConfig` of step 1.5):

   | Variable | From `firebaseConfig` |
   |---|---|
   | `VITE_FIREBASE_API_KEY` | `apiKey` |
   | `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` |
   | `VITE_FIREBASE_PROJECT_ID` | `projectId` |
   | `VITE_FIREBASE_MESSAGING_SENDER_ID` | `messagingSenderId` |
   | `VITE_FIREBASE_APP_ID` | `appId` |

5. Repo → **Actions** → *Deploy to GitHub Pages* → **Run workflow** (it also runs on every push to `main`).

Open `https://<you>.github.io/<repo>/` and sign in. 🎉

### On her Android phone
Open the URL in **Chrome** → menu ⋮ → **Add to Home screen** / **Install app**.
It then opens full-screen like a normal app and works offline.

### On her laptop
Open the URL in Chrome/Edge; an *Install* icon appears in the address bar (optional).

---

## 4. (Optional) Daily reminder notifications

1. Firebase console → **Project settings → Cloud Messaging** → *Web Push certificates* →
   **Generate key pair**. Copy the key into a new GitHub **variable** `VITE_FIREBASE_VAPID_KEY`.
2. Firebase console → **Project settings → Service accounts** → **Generate new private key**.
   A JSON file downloads. Open it, copy **the whole content**, and save it as a GitHub **secret**
   (Secrets tab, not Variables) named `FIREBASE_SERVICE_ACCOUNT`. Then delete the file from your computer.
3. Re-run the *Deploy to GitHub Pages* workflow (so the app picks up the VAPID key).
4. In GitHub **Settings → Secrets and variables → Actions → Variables**, create `REMINDERS_ENABLED` and set it to `true` (you can set it to `false` anytime to pause the hourly GitHub Actions job without removing your secrets).
5. In the app on her phone: **Settings → Daily reminder** → flip the switch **On**, allow notifications, and pick a time. Each user can toggle reminders **On** or **Off** in Settings, and enable or pause notifications per device.

The *Daily reminders* workflow runs every hour; each user gets at most one notification per day,
at (or shortly after) their chosen time, and only if cards are waiting. GitHub may delay scheduled
runs by a few minutes at busy times.

> GitHub pauses scheduled workflows in repos without activity for 60 days. The workflow re-enables
> itself daily to prevent that; if reminders ever stop anyway, go to **Actions → Daily reminders →
> Enable workflow**.

---

## Local development

```bash
cp .env.example .env.local      # fill in, or skip and use the emulators below
npm run dev                     # http://localhost:5173 (add "localhost" to Firebase authorized domains — it is there by default)
```

Without any Firebase project, using the local emulators (needs Java):

```bash
npm run emulators               # terminal 1 — Auth + Firestore emulators, UI on http://localhost:4000
npm run dev:emu                 # terminal 2
```

Tests:

```bash
npm test                        # unit tests
npm run test:rules              # security-rules tests (starts the Firestore emulator)
npm run check                   # type checking
```

## Free-tier limits (for reference)
Firestore Spark: 50 000 reads, 20 000 writes, 1 GiB stored per day/project. The app only downloads
documents that changed since the last sync, so normal daily use is a few hundred reads.
