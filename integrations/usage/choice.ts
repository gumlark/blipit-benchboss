import { bindConsent, consentMarkup } from "@gumlark/blipit-components/consent";
import "@gumlark/blipit-components/consent.css";
import type { Reporter } from "@gumlark/blipit-core/visits";
import "./choice.css";

type Choice = Reporter;

export function mountChoice(host: HTMLElement, settings: boolean, choice: Choice) {
  const question = document.createElement("div");
  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.setAttribute("aria-expanded", "false");
  question.innerHTML = consentMarkup({ mode: "recording" });
  const close = question.querySelector<HTMLButtonElement>('button[aria-label="Close"]');
  host.className = settings ? "usage-settings" : "usage-home";
  if (settings) host.append(trigger);
  host.append(question);
  let expanded = false;
  const size = () => {
    if (settings) return;
    const height = question.offsetHeight + "px";
    host.style.height = height;
    document.documentElement.style.setProperty("--usage-height", height);
  };
  const resize = new ResizeObserver(size);
  const update = () => {
    const value = choice.answer;
    trigger.textContent =
      "Recording: " +
      (value === "yes" ? "allowed" : value === "off" ? "all reporting off" : "off") +
      " · Change";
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
    choice.setAnswer(value);
    collapse();
  };
  const unbind = bindConsent(question, answer);
  choice.readAnswer();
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
    if (!settings) document.documentElement.style.removeProperty("--usage-height");
    unsubscribe();
    unbind();
    host.removeEventListener("keydown", escape);
    host.replaceChildren();
  };
}
