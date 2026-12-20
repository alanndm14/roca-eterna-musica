/* global firebase */
import { cacheNames, clientsClaim, setCacheNameDetails } from "workbox-core";
import { ExpirationPlugin } from "workbox-expiration";
import { cleanupOutdatedCaches, precacheAndRoute } from "workbox-precaching";
import { registerRoute } from "workbox-routing";
import { CacheFirst } from "workbox-strategies";

importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js");

self.skipWaiting();
clientsClaim();
setCacheNameDetails({
  prefix: "roca-eterna-musica",
  suffix: "v1.3-build-24",
  precache: "precache",
  runtime: "runtime"
});
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

const COVER_CACHE_NAME = "roca-eterna-musica-song-covers-v1.3";

registerRoute(
  ({ request, url }) => request.destination === "image" && /\/covers\/[^/]+\.webp$/i.test(url.pathname),
  new CacheFirst({
    cacheName: COVER_CACHE_NAME,
    plugins: [
      new ExpirationPlugin({
        maxEntries: 220,
        maxAgeSeconds: 30 * 24 * 60 * 60,
        purgeOnQuotaError: true
      })
    ]
  })
);

const CACHE_NAME = "roca-eterna-musica-v1.0.24-notification-icon";
const OLD_ICON_PATTERNS = [
  "icon-192",
  "icon-512",
  "logo%20modo%20claro",
  "logo%20modo%20oscuro",
  "cropped-LOGO-IBRE-5-1"
];

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || ""
};

const baseUrl = new URL(self.registration.scope).pathname || "/";
const iconPath = `${baseUrl.replace(/\/$/, "")}/icons/notification-icon.png`;
const hasConfig = Object.values(firebaseConfig).every(Boolean);
const shownTags = new Set();
let activeProfileEmail = "";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll([
      `${baseUrl}manifest.webmanifest`,
      `${baseUrl}favicon.png`,
      `${baseUrl}icons/roca-eterna-logo-light.png`,
      `${baseUrl}icons/roca-eterna-logo-dark.png`,
      `${baseUrl}icons/notification-icon.png`,
      `${baseUrl}icons/pwa-192.png`,
      `${baseUrl}icons/pwa-512.png`,
      `${baseUrl}icons/pwa-maskable-192.png`,
      `${baseUrl}icons/pwa-maskable-512.png`,
      `${baseUrl}icons/apple-touch-icon.png`
    ]).catch(() => undefined))
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const activeCaches = new Set(["roca-eterna-musica-scores-v1", CACHE_NAME, COVER_CACHE_NAME, cacheNames.precache, cacheNames.runtime]);
    await Promise.all(keys.map(async (key) => {
      const belongsToApp = key.startsWith("roca-eterna-musica") || key.startsWith("workbox-precache");
      if (belongsToApp && !activeCaches.has(key)) {
        await caches.delete(key);
      }
    }));
    const cache = await caches.open(CACHE_NAME);
    const requests = await cache.keys();
    await Promise.all(requests.map((request) => {
      const href = request.url || "";
      return OLD_ICON_PATTERNS.some((pattern) => href.includes(pattern)) ? cache.delete(request) : Promise.resolve(false);
    }));
    await self.clients.claim();
  })());
});

function resolveUrl(url = "") {
  if (/^https?:\/\//i.test(url)) return url;
  const base = self.registration.scope || "/";
  if (!url) return base;
  if (url.startsWith("/#/")) return `${base.replace(/\/$/, "")}${url}`;
  if (url.startsWith("#/")) return `${base}${url}`;
  if (url.startsWith("/")) return new URL(url, self.location.origin).href;
  return new URL(url, base).href;
}

function normalizeMessage(payload = {}) {
  const data = payload.data || {};
  const notification = payload.notification || {};
  const fcmOptions = payload.fcmOptions || {};
  const notificationId = data.notificationId || data.scheduleId || data.songId || payload.messageId || `${Date.now()}`;
  const url = resolveUrl(data.url || fcmOptions.link || self.registration.scope || "/");
  return {
    title: notification.title || data.title || "Roca Eterna Música",
    body: notification.body || data.body || data.message || "",
    icon: notification.icon || data.icon || iconPath,
    badge: data.badge || iconPath,
    url,
    tag: data.tag || notificationId,
    data: { ...data, url, notificationId }
  };
}

function shouldShowMessage(message = {}) {
  const data = message.data || {};
  const recipientEmail = String(data.recipientEmail || "").toLowerCase();
  if (data.type === "user_online") {
    return recipientEmail === "liquea45@gmail.com" && activeProfileEmail === recipientEmail;
  }
  if (recipientEmail && activeProfileEmail && recipientEmail !== activeProfileEmail) return false;
  return true;
}

function notifyClients(message) {
  if (!shouldShowMessage(message)) return;
  const payload = {
    type: "roca-eterna-background-push",
    payload: {
      title: message.title,
      body: message.body,
      url: message.url,
      tag: message.tag,
      type: message.data?.type || "",
      recipientEmail: message.data?.recipientEmail || "",
      notificationId: message.data?.notificationId || "",
      scheduleId: message.data?.scheduleId || "",
      songId: message.data?.songId || "",
      data: message.data || {},
      receivedAt: new Date().toISOString()
    }
  };

  try {
    const channel = new BroadcastChannel("roca-eterna-push");
    channel.postMessage(payload);
    channel.close();
  } catch {
    // BroadcastChannel no esta disponible en todos los navegadores.
  }

  self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
    clientList.forEach((client) => client.postMessage(payload));
  });
}

function showNotificationOnce(payload) {
  const message = normalizeMessage(payload);
  if (!shouldShowMessage(message)) return Promise.resolve();
  notifyClients(message);
  if (shownTags.has(message.tag)) return Promise.resolve();
  shownTags.add(message.tag);
  setTimeout(() => shownTags.delete(message.tag), 60000);
  return self.registration.getNotifications?.({ tag: message.tag }).then((existing = []) => {
    if (existing.length) return undefined;
    return self.registration.showNotification(message.title, {
      body: message.body,
      icon: message.icon,
      badge: message.badge,
      tag: message.tag,
      renotify: false,
      data: message.data
    });
  }) || self.registration.showNotification(message.title, {
    body: message.body,
    icon: message.icon,
    badge: message.badge,
    tag: message.tag,
    renotify: false,
    data: message.data
  });
}

if (hasConfig) {
  firebase.initializeApp(firebaseConfig);
  const messaging = firebase.messaging();
  messaging.onBackgroundMessage((payload) => showNotificationOnce(payload));
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Roca Eterna Música", body: event.data?.text?.() || "Nueva notificación" };
  }

  event.waitUntil(showNotificationOnce(data.data ? { data: data.data, notification: data.notification } : data));
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") {
    self.skipWaiting();
    return;
  }
  if (event.data?.type === "roca-eterna-active-profile") {
    activeProfileEmail = String(event.data.email || "").toLowerCase();
    return;
  }
  if (event.data?.type === "roca-eterna-fcm-ping") {
    event.ports?.[0]?.postMessage({
      type: "roca-eterna-fcm-pong",
      hasConfig,
      scriptURL: self.location.href,
      scope: self.registration.scope
    });
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const fallbackUrl = self.registration.scope || "/";
  const url = event.notification?.data?.url || fallbackUrl;
  event.waitUntil((async () => {
    const windows = await clients.matchAll({ type: "window", includeUncontrolled: true });
    const existing = windows.find((client) => client.url.startsWith(self.registration.scope));
    if (existing) {
      await existing.focus();
      return existing.navigate(url);
    }
    return clients.openWindow(url);
  })());
});
