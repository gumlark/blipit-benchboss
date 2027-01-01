import { createStagingBanner } from "@gumlark/blipit-components/staging";
import "@gumlark/blipit-components/staging.css";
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
  const { element, setSignIn } = createStagingBanner(document);
  document.body.prepend(element);

  // A worker can still serve this shell offline after Vercel's login expires.
  // A failed worker update alone cannot distinguish that from a lost signal.
  let needsSignIn = false;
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
        if (!needsSignIn) {
          setSignIn("/staging-sign-in.html?at=" + Date.now());
          needsSignIn = true;
        }
      } else if (result.ok && needsSignIn) {
        setSignIn(null);
        needsSignIn = false;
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
