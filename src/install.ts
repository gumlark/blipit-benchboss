import { staging, pageTitle, installLabel } from "./installIdentity";
const manifest = document.createElement("link");
manifest.rel = "manifest";
// Vercel checks the same-origin sign-in cookie on manifest requests too.
manifest.crossOrigin = "use-credentials";
manifest.href = staging ? "/staging.webmanifest" : "/manifest.webmanifest";
document.head.append(manifest);

document.title = pageTitle(document.title);
const apple = document.createElement("meta");
apple.name = "apple-mobile-web-app-title";
apple.content = installLabel;
document.head.append(apple);

if (staging) {
  const icon = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
  if (icon) icon.href = "/images/staging-180.png";
  const label = document.createElement("aside");
  label.className = "staging-label";
  label.setAttribute("aria-label", "Environment");
  label.setAttribute("aria-live", "polite");
  label.tabIndex = -1;
  label.textContent = "Staging · Test saves stay on this site";
  document.body.prepend(label);

  // A worker can still serve this shell offline after Vercel's login expires.
  // A failed worker update alone cannot distinguish that from a lost signal.
  const login = document.createElement("a");
  login.target = "_blank";
  login.rel = "noopener noreferrer";
  login.textContent = "Sign in for updates (new tab)";
  let pending = false;
  const checkLogin = async () => {
    if (pending || document.hidden || !navigator.onLine) return;
    pending = true;
    try {
      // This fixed, origin-local file never redirects in the game and is not
      // precached. Don't follow a login redirect or try to read its contents.
      const result = await fetch("/version.json", {
        cache: "no-store",
        redirect: "manual",
        credentials: "same-origin",
        signal: AbortSignal.timeout(10000),
      });
      if (result.type === "opaqueredirect" || result.status === 401 || result.status === 403) {
        if (!login.isConnected) {
          login.href = "/staging-sign-in.html?at=" + Date.now();
          label.append(login);
        }
      } else if (result.ok && login.isConnected) {
        if (document.activeElement === login) label.focus({ preventScroll: true });
        login.remove();
        // A new tab handles sign-in without reopening the match. Once this
        // tab resumes, use the ordinary update and checkpoint process.
        const registration = await navigator.serviceWorker?.getRegistration();
        await registration?.update();
      }
    } catch {
      // Network outages, unavailable workers and timeouts are not login prompts.
    } finally {
      pending = false;
    }
  };
  void checkLogin();
  window.addEventListener("focus", checkLogin);
  window.addEventListener("online", checkLogin);
  document.addEventListener("visibilitychange", checkLogin);
  window.setInterval(checkLogin, 60 * 60 * 1000);
}
