/** This device has already been shown the studio intro. */
export const STUDIO_INTRO_SEEN_KEY = "blipit-ice:studioIntroSeen";

const STORAGE_CHECK_KEY = `${STUDIO_INTRO_SEEN_KEY}:check`;

export const markIntroSeen = (): boolean => {
  try {
    localStorage.setItem(STUDIO_INTRO_SEEN_KEY, "1");
    return true;
  } catch {
    return false;
  }
};

const homePath = () => {
  const path = window.location.pathname.replace(/\/$/, "") || "/";
  return path === "/" || path === "/blipit-ice";
};

/** Once per device, and only on the home screen. */
export const isIntroDue = (): boolean => {
  if (!homePath()) return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  try {
    if (localStorage.getItem(STUDIO_INTRO_SEEN_KEY) !== null) return false;
    localStorage.setItem(STORAGE_CHECK_KEY, "1");
    localStorage.removeItem(STORAGE_CHECK_KEY);
    return true;
  } catch {
    return false;
  }
};
