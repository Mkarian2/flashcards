import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { app as firebaseApp, firebaseConfig, vapidKey } from './firebase';

export type PushStatus = 'unconfigured' | 'unsupported' | 'denied' | 'default' | 'granted';

export async function pushStatus(): Promise<PushStatus> {
  if (!vapidKey || !firebaseConfig.messagingSenderId) return 'unconfigured';
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !(await isSupported())) return 'unsupported';
  return Notification.permission as PushStatus;
}

/** Asks for permission and returns this device's FCM token (or null). */
export async function enablePush(): Promise<string | null> {
  const status = await pushStatus();
  if (status === 'unconfigured' || status === 'unsupported' || status === 'denied') return null;
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return null;
  const registration = await navigator.serviceWorker.ready;
  return getToken(getMessaging(firebaseApp), { vapidKey, serviceWorkerRegistration: registration });
}

/** Refreshes the token silently when permission was already granted. */
export async function currentToken(): Promise<string | null> {
  if ((await pushStatus()) !== 'granted') return null;
  const registration = await navigator.serviceWorker.ready;
  return getToken(getMessaging(firebaseApp), { vapidKey, serviceWorkerRegistration: registration });
}
