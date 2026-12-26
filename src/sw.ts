/// <reference lib="webworker"/>
import {
  precacheAndRoute,
  createHandlerBoundToURL,
  cleanupOutdatedCaches,
} from "workbox-precaching";
import { registerRoute, NavigationRoute } from "workbox-routing";
import { CacheFirst } from "workbox-strategies";
declare const self: ServiceWorkerGlobalScope;
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
registerRoute(new NavigationRoute(createHandlerBoundToURL("index.html")));
registerRoute(
  ({ url }) =>
    url.origin === self.location.origin &&
    /^\/(people\/|assets\/(three|arena)-)/.test(url.pathname),
  new CacheFirst({ cacheName: "ice-arena-v1" }),
);
self.addEventListener("message", (e) => {
  if (e.data === "activate") void self.skipWaiting();
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((w) => w[0]?.focus()));
});
