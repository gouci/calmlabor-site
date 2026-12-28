"use strict";

// Cache the site only on a secure origin, so the two tools can reopen offline.
if ("serviceWorker" in navigator &&
    (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // The current page and local tools remain usable when offline caching is unavailable.
    });
  });
}
