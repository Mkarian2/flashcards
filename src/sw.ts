/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare const self: ServiceWorkerGlobalScope;

self.skipWaiting();
clientsClaim();

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

/**
 * Push messages sent by scripts/send-reminders.mjs through Firebase Cloud Messaging.
 * We only use data payloads and display the notification ourselves.
 */
self.addEventListener('push', (event) => {
  let payload: { data?: Record<string, string>; notification?: { title?: string; body?: string } } = {};
  try {
    payload = event.data?.json() ?? {};
  } catch {
    /* ignore */
  }
  const title = payload.data?.title ?? payload.notification?.title ?? 'Flashcards';
  const body = payload.data?.body ?? payload.notification?.body ?? '';
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: 'icons/icon-192.png',
      badge: 'icons/badge-96.png',
      tag: 'daily-reminder',
      data: { url: payload.data?.url ?? self.registration.scope },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url: string = event.notification.data?.url ?? self.registration.scope;
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const existing = all.find((c) => c.url.startsWith(self.registration.scope));
      if (existing) return existing.focus();
      return self.clients.openWindow(url);
    })(),
  );
});
