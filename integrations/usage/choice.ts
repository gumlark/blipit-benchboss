import { bindConsent, consentMarkup } from "@gumlark/blipit-components/consent";
import "@gumlark/blipit-components/consent.css";
import type { createConsent } from "@gumlark/blipit-core/consent";
import "./choice.css";

type Choice = ReturnType<typeof createConsent>;

export function mountChoice(host: HTMLElement, settings: boolean, choice: Choice) {
  const question = document.createElement("div");
  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.setAttribute("aria-expanded", "false");
  question.innerHTML = consentMarkup({ mode: "counts" });
  const close = question.querySelector<HTMLButtonElement>('[data-answer="no"]');
  host.className = settings ? "usage-settings" : "usage-home";
  if (settings) host.append(trigger);
  host.append(question);
  let expanded = false;
  const size = () => {
    if (!settings) host.style.height = question.offsetHeight + "px";
  };
  const resize = new ResizeObserver(size);
  const update = () => {
    const value = choice.read();
    trigger.textContent = "Usage counts: " + (value === "yes" ? "on" : "off") + " · Change";
    trigger.setAttribute("aria-expanded", String(expanded));
    question.hidden = settings ? !expanded : value !== undefined;
    size();
  };
  const collapse = () => {
    expanded = false;
    update();
    if (settings) trigger.focus();
    else document.getElementById("ice-main")?.focus({ preventScroll: true });
  };
  const answer = (value: "yes" | "no" | "off") => {
    choice.write(value);
    collapse();
  };
  const unbind = bindConsent(question, answer);
  const unsubscribe = choice.subscribe(update);
  trigger.onclick = () => {
    expanded = !expanded;
    update();
    if (expanded) close?.focus();
  };
  const escape = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || question.hidden) return;
    event.preventDefault();
    event.stopPropagation();
    if (settings) collapse();
    else answer("no");
  };
  host.addEventListener("keydown", escape);
  resize.observe(question);
  update();
  return () => {
    resize.disconnect();
    unsubscribe();
    unbind();
    host.removeEventListener("keydown", escape);
    host.replaceChildren();
  };
}
