#!/usr/bin/env node
/**
 * Sends the daily "cards to study" push notification.
 * Run hourly by .github/workflows/reminders.yml.
 *
 * Env:
 *   FIREBASE_SERVICE_ACCOUNT  JSON key of a Firebase service account (GitHub secret)
 *   APP_URL                   public URL of the app (opened when tapping the notification)
 *   DRY_RUN=1                 log only, don't send or write
 */
import { cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';

const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!raw) {
  console.log('FIREBASE_SERVICE_ACCOUNT is not set: reminders are not configured, nothing to do.');
  process.exit(0);
}
const DRY = process.env.DRY_RUN === '1';
const APP_URL = process.env.APP_URL || '';

initializeApp({ credential: cert(JSON.parse(raw)) });
const db = getFirestore();
const messaging = getMessaging();

const TEXT = {
  fr: { title: 'Flashcards', body: (r, n) => [r && `${r} carte${r > 1 ? 's' : ''} à revoir`, n && `${n} nouvelle${n > 1 ? 's' : ''}`].filter(Boolean).join(' · ') + ' 📚' },
  en: { title: 'Flashcards', body: (r, n) => [r && `${r} card${r > 1 ? 's' : ''} to review`, n && `${n} new`].filter(Boolean).join(' · ') + ' 📚' },
};

function localParts(timeZone, date = new Date()) {
  let tz = timeZone;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
  } catch {
    tz = 'UTC';
  }
  const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hourCycle: 'h23' }).format(date));
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
  return { hour, day };
}

async function countDue(uid, newPerDay) {
  const now = Date.now();
  const horizon = now + 12 * 3600_000; // review cards due later today count too
  const snap = await db.collection(`users/${uid}/cards`).where('due', '<=', horizon).select('srs', 'deleted').limit(3000).get();
  let reviews = 0;
  let fresh = 0;
  for (const d of snap.docs) {
    if (d.get('deleted')) continue;
    const srs = d.get('srs') || {};
    for (const s of [srs.forward, srs.reverse]) {
      if (!s) continue;
      if (s.state === 0) fresh++;
      else if (s.due <= horizon) reviews++;
    }
  }
  return { reviews, fresh: Math.min(fresh, newPerDay ?? 20) };
}

async function main() {
  const users = await db.collection('users').where('reminderEnabled', '==', true).get();
  console.log(`${users.size} user(s) with reminders enabled`);
  for (const u of users.docs) {
    const s = u.data();
    const { hour, day } = localParts(s.timezone || 'UTC');
    if (hour < (s.reminderHour ?? 19) || s.lastReminderDay === day) continue;

    const { reviews, fresh } = await countDue(u.id, s.newCardsPerDay);
    console.log(`user ${u.id.slice(0, 6)}…: ${reviews} due, ${fresh} new`);
    if (reviews + fresh > 0) {
      const tokensSnap = await db.collection(`users/${u.id}/fcmTokens`).get();
      const tokens = tokensSnap.docs.map((d) => d.get('token')).filter(Boolean);
      if (tokens.length && !DRY) {
        const t = TEXT[s.language] || TEXT.en;
        const res = await messaging.sendEachForMulticast({
          tokens,
          data: { title: t.title, body: t.body(reviews, fresh), url: APP_URL },
          webpush: { headers: { Urgency: 'normal', TTL: String(12 * 3600) } },
        });
        // Clean up tokens of uninstalled apps / revoked permissions.
        await Promise.all(
          res.responses.map((r, i) => {
            const code = r.error?.code ?? '';
            if (code.includes('registration-token-not-registered') || code.includes('invalid-registration-token') || code.includes('invalid-argument')) {
              return tokensSnap.docs[i].ref.delete();
            }
            return null;
          }),
        );
        console.log(`  sent: ${res.successCount} ok, ${res.failureCount} failed`);
      }
    }
    if (!DRY) await u.ref.update({ lastReminderDay: day });
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
