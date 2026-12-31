"use strict";

const CACHE = "calm-labor-site-v4";
const paths = [
  "/",
  "/index.html",
  "/fr/",
  "/fr/index.html",
  "/es/",
  "/es/index.html",
  "/de/",
  "/de/index.html",
  "/it/",
  "/it/index.html",
  "/pt-br/",
  "/pt-br/index.html",
  "/privacy.html",
  "/best-contraction-timer-apps.html",
  "/5-1-1-rule.html",
  "/4-1-1-vs-5-1-1-rule.html",
  "/braxton-hicks-vs-labor.html",
  "/hospital-bag-checklist.html",
  "/signs-labor-may-be-starting.html",
  "/how-to-time-contractions.html",
  "/mucus-plug-and-bloody-show.html",
  "/contractions-10-minutes-apart.html",
  "/contractions-5-minutes-apart.html",
  "/prodromal-labor-vs-active-labor.html",
  "/back-labor-contractions.html",
  "/water-broke-no-contractions.html",
  "/early-labor-how-long-does-it-last.html",
  "/what-do-contractions-feel-like.html",
  "/when-to-go-to-hospital-for-labor.html",
  "/free-contraction-timer-no-subscription.html",
  "/contractions-3-minutes-apart.html",
  "/how-long-do-contractions-last.html",
  "/irregular-contractions-early-labor.html",
  "/fr/regle-5-1-1-contractions.html",
  "/es/regla-5-1-1-contracciones.html",
  "/app_icon.png",
  "/assets/site.css",
  "/assets/site.js",
  "/assets/timer.js",
  "/assets/checklist.js",
  "/assets/fonts/PlusJakartaSans-Regular.ttf",
  "/assets/fonts/PlusJakartaSans-SemiBold.ttf"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(paths)));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith("calm-labor-site-") && key !== CACHE)
    .map(key => caches.delete(key)))));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin ||
      !paths.some(path => new URL(path, self.location.origin).href === request.url)) return;
  event.respondWith(
    fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE).then(cache => cache.put(request, copy)));
      }
      return response;
    }).catch(() => caches.match(request).then(response => response || Response.error()))
  );
});
