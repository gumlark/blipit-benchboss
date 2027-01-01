import { expect, test } from "@playwright/test";

test(
  "automatic crest, jersey and saved club agree across keyboard changes",
  { tag: "@accessibility" },
  async ({ page }) => {
    // The data-saver path shows the vector sweater, even when WebGL is available.
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "connection", { value: { saveData: true } }),
    );
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/teams/new");
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const team = page.getByLabel("Team name", { exact: true });
    await team.fill("Flying Waffles");
    await page.getByLabel("City (optional)").fill("Fernwood");
    await button("Make the whole team for me").click();
    await button("Next").press("Enter");
    const logo = page.getByRole("tab", { name: "Logo", exact: true });
    await logo.click();
    const choices = page.locator(".crest-picks button");
    await expect(choices).toHaveCount(48);
    await expect(button("Waffle")).toHaveAttribute("aria-pressed", "true");
    const shirt = page.locator(".club-drawing svg");
    const wing = await shirt.locator("path").first().getAttribute("d");
    expect(wing).toBeTruthy();
    await expect(shirt).toHaveAttribute("aria-hidden", "true");
    await button("Road").click();
    await expect(shirt.locator("path").first()).toHaveAttribute("d", wing!);
    const outlines = await choices.evaluateAll((nodes) =>
      nodes.map((node) => {
        const svg = node.querySelector("svg")!;
        const box = svg.getBBox();
        return {
          outline: svg.querySelector("path")?.getAttribute("d"),
          inside: box.x >= 0 && box.y >= 0 && box.x + box.width <= 100 && box.y + box.height <= 100,
          decorative: svg.getAttribute("aria-hidden"),
        };
      }),
    );
    expect(new Set(outlines.map((v) => v.outline)).size).toBe(48);
    expect(outlines.every((v) => v.inside && v.decorative === "true")).toBe(true);
    await button("Slipper").press("Space");
    await expect(button("Slipper")).toBeFocused();
    await expect(button("Slipper")).toHaveAttribute("aria-pressed", "true");
    await expect(shirt.locator("path").first()).toHaveAttribute("d", outlines.at(-1)!.outline!);
    await button("Use the logo from the name").press("Enter");
    await expect(shirt.locator("path").first()).toHaveAttribute("d", wing!);
    await button("Save team").click();
    const open = button("Open Fernwood Flying Waffles");
    await expect(open).toBeVisible();
    await page.reload();
    await expect(open.locator("svg").first().locator("path").first()).toHaveAttribute("d", wing!);
    await open.click();
    await team.fill("Frozen Pretzels");
    await expect(shirt.locator("path").first()).toHaveAttribute("d", wing!);
    await button("Look").click();
    await logo.click();
    await button("Use the logo from the name").click();
    await expect(button("Pretzel")).toHaveAttribute("aria-pressed", "true");
    await expect(shirt.locator("path").first()).not.toHaveAttribute("d", wing!);
  },
);
test("the 3D sweater paints the same paths and colors as the vector uniform", async ({ page }) => {
  // Observe real Canvas2D calls on the front/back sweater texture without replacing the renderer.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "connection", { value: { saveData: true } });
    const paths = new WeakMap<Path2D, string>();
    const painted: string[] = [];
    const centers: number[] = [];
    Object.defineProperty(window, "crestCenters", { value: centers });
    Object.defineProperty(window, "sweaterPaint", { value: painted });
    window.Path2D = new Proxy(window.Path2D, {
      construct(target, args) {
        const path = new target(...args);
        if (typeof args[0] === "string") paths.set(path, args[0]);
        return path;
      },
    });
    for (const method of ["fill", "stroke"] as const) {
      const proto = CanvasRenderingContext2D.prototype;
      const original = proto[method];
      Object.defineProperty(proto, method, {
        value: new Proxy(original, {
          apply(target, ctx: CanvasRenderingContext2D, args) {
            if (ctx.canvas.width === 1024 && ctx.canvas.height === 512 && paths.has(args[0])) {
              centers.push(ctx.getTransform().transformPoint({ x: 50, y: 50 }).y);
              painted.push(
                [
                  method,
                  paths.get(args[0]),
                  method === "fill" ? ctx.fillStyle : ctx.strokeStyle,
                ].join("|"),
              );
            }
            return Reflect.apply(target, ctx, args);
          },
        }),
      });
    }
  });
  await page.goto("/teams/new");
  await page.getByLabel("Team name", { exact: true }).fill("Royal Raccoons");
  const expected = await page.locator(".club-drawing svg path").evaluateAll((paths) =>
    paths.map((p) => {
      const method = p.getAttribute("fill") === "none" ? "stroke" : "fill";
      return [method, p.getAttribute("d"), p.getAttribute(method)?.toLowerCase()].join("|");
    }),
  );
  expect(expected.length).toBeGreaterThan(8);
  await page.getByRole("button", { name: "Load 3D", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => Reflect.get(window, "sweaterPaint") as string[]))
    .toEqual(expect.arrayContaining(expected));
  // The full backing is the first layer. Below the upper third the gloves hide the mascot.
  const center = await page.evaluate(() => (Reflect.get(window, "crestCenters") as number[])[0]);
  expect(center).toBeGreaterThan(100);
  expect(center).toBeLessThan(512 / 3);
});
