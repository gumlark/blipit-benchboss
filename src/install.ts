import { staging, pageTitle } from "./installIdentity";
const manifest = document.createElement("link");
manifest.rel = "manifest";
// Vercel checks the same-origin sign-in cookie on manifest requests too.
manifest.crossOrigin = "use-credentials";
manifest.href = staging ? "/staging.webmanifest" : "/manifest.webmanifest";
document.head.append(manifest);

if (staging) {
  document.title = pageTitle(document.title);
  const icon = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
  if (icon) icon.href = "/images/staging-180.png";
  const apple = document.createElement("meta");
  apple.name = "apple-mobile-web-app-title";
  apple.content = "Dynasty Staging";
  document.head.append(apple);
  const label = document.createElement("aside");
  label.className = "staging-label";
  label.setAttribute("aria-label", "Environment");
  label.textContent = "Staging · Test saves stay on this site";
  document.body.prepend(label);
}
