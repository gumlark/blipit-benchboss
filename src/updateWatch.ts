const hour = 60 * 60 * 1000;

/** Watch the registration for all replacements, including one that was
 * already installing when the app opened. A first install has no active
 * worker to replace. Installed apps can stay open across several releases. */
export function observeUpdates(
  registration: ServiceWorkerRegistration,
  ready: (worker: ServiceWorker) => void,
): () => void {
  let last: ServiceWorker | null = null;
  let following: ServiceWorker | null = null;
  const check = () => {
    const { active, waiting } = registration;
    if (!active || !waiting || active === waiting || waiting === last) return;
    last = waiting;
    ready(waiting);
  };
  const follow = () => {
    following?.removeEventListener("statechange", check);
    following = registration.installing;
    following?.addEventListener("statechange", check);
    check();
  };
  const refresh = () => {
    // Losing the network must never interrupt a game or an offline launch.
    void registration.update().catch(() => {});
  };
  const visible = () => {
    if (document.visibilityState === "visible") refresh();
  };
  registration.addEventListener("updatefound", follow);
  follow();
  document.addEventListener("visibilitychange", visible);
  const timer = setInterval(refresh, hour);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", visible);
    registration.removeEventListener("updatefound", follow);
    following?.removeEventListener("statechange", check);
  };
}
