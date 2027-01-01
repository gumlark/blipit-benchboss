import { hasUsage, mountChoice } from "./usage";

const home = (node: HTMLDivElement | null) => (node ? mountChoice(node, false) : undefined);
const panel = (node: HTMLDivElement | null) => (node ? mountChoice(node, true) : undefined);

/** A stable ref keeps focus and the expanded notice intact across rerenders. */
export function UsageChoice({ settings = false }: { settings?: boolean }) {
  return hasUsage() ? <div ref={settings ? panel : home} /> : null;
}
