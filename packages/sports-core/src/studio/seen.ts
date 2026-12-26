/** Remembers that the intro was shown. False if that can't be stored. */
export const markIntroSeen = (key: string): boolean => {
  try {
    localStorage.setItem(key, "1");
    return true;
  } catch {
    return false;
  }
};

/**
 * The intro plays once on a device, and only when the app is opened on its home screen: a link to
 * a page or a reloaded game goes straight there. Where nothing can be stored it would come back
 * every time, so it never plays there.
 */
export const isIntroDue = (key: string, home: string): boolean => {
  const checkKey = key + ":check";
  if (window.location.pathname !== home) return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  try {
    if (localStorage.getItem(key) !== null) return false;
    // Reading can work where writing doesn't, for example when the storage is full.
    localStorage.setItem(checkKey, "1");
    localStorage.removeItem(checkKey);
    return true;
  } catch {
    return false;
  }
};
