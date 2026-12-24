"use strict";

const CACHE = "calm-labor-site-v2";
const paths = [
  "./", "index.html", "privacy.html", "best-contraction-timer-apps.html",
  "5-1-1-rule.html", "braxton-hicks-vs-labor.html", "hospital-bag-checklist.html",
  "signs-labor-may-be-starting.html", "how-to-time-contractions.html",
  "mucus-plug-and-bloody-show.html",
  "app_icon.png", "assets/site.css", "assets/site.js", "assets/timer.js",
  "assets/checklist.js", "assets/fonts/PlusJakartaSans-Regular.ttf",
  "assets/fonts/PlusJakartaSans-SemiBold.ttf"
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
      !paths.some(path => new URL(path, self.registration.scope).href === request.url)) return;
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
