/// <reference lib="webworker"/>
import {
  precacheAndRoute,
  createHandlerBoundToURL,
  cleanupOutdatedCaches,
} from "workbox-precaching";
import { registerRoute, NavigationRoute } from "workbox-routing";
import { CacheFirst } from "workbox-strategies";
import { handleDecisionOwner, handleNotificationClick } from "./decisionAlerts";
declare const self: ServiceWorkerGlobalScope;
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
registerRoute(new NavigationRoute(createHandlerBoundToURL("index.html")));
registerRoute(
  ({ url }) =>
    url.origin === self.location.origin &&
    /^\/(people\/|assets\/(three|arena)-)/.test(url.pathname),
  // The same-origin static module files are identical for the installer and
  // import(). Only the module loader sends Origin. Vary: Origin must not
  // hide an installed chunk during an offline import.
  new CacheFirst({ cacheName: "ice-arena-v1", matchOptions: { ignoreVary: true } }),
);
// An interrupted voice download must never hold up installation of the game.
// Only an explicit pack operation writes here, so removal survives online play.
registerRoute(
  ({ url }) =>
    url.origin === self.location.origin && url.pathname.startsWith("/voices/") && !url.search,
  async ({ request }) => {
    try {
      const hit = await caches.match(request, { cacheName: "ice-broadcast-v1" });
      if (hit) return hit;
    } catch {
      /* Storage may be unavailable in private browsing. */
    }
    return fetch(request);
  },
);
self.addEventListener("message", (e) => {
  if (e.data === "activate") void self.skipWaiting();
});
self.addEventListener("message", handleDecisionOwner);
self.addEventListener("notificationclick", handleNotificationClick);
