import { expect, test, type Locator } from "@playwright/test";

// Compare the same cheek at the same angle. The camera can widen on a
// narrow stage, so the sample scales with its framing, clear of the neck,
// backdrop and controls. No reference image or particular RGB is required.
async function cheekLight(portrait: Locator) {
  const png = await portrait.screenshot({ scale: "css" });
  return portrait.page().evaluate(async (encoded) => {
    const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const h = Math.min(image.height, image.width / 0.69);
    const sample = document.createElement("canvas");
    sample.width = sample.height = 24;
    const ctx = sample.getContext("2d")!;
    ctx.drawImage(
      image,
      image.width / 2 + h * 0.04,
      image.height / 2 + h * 0.09,
      h * 0.15,
      h * 0.15,
      0,
      0,
      24,
      24,
    );
    image.close();
    const { data } = ctx.getImageData(0, 0, 24, 24);
    const linear = (v: number) => (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4);
    let sum = 0;
    for (let i = 0; i < data.length; i += 4)
      sum += 0.2126 * linear(data[i]) + 0.7152 * linear(data[i + 1]) + 0.0722 * linear(data[i + 2]);
    return sum / (24 * 24);
  }, png.toString("base64"));
}

test(
  "Face 6 keeps its complexion in both rotated editor previews and after saving",
  { tag: "@accessibility" },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const open = button("Open Stonehaven Summit");
    const preview = page.getByRole("img", { name: "Uniform preview", exact: true });
    const faceTab = page.getByRole("tab", { name: "Face", exact: true });
    const six = page.getByRole("button", { name: /^Face 6\./ });
    const amber = page.getByRole("radio", { name: /^Skin tone Amber / });
    const ivory = page.getByRole("radio", { name: /^Skin tone Light ivory / });
    const firstSkater = page.locator("button[data-person]").first();
    const editFace = async () => {
      await button("Players").click();
      await firstSkater.click();
      await faceTab.press("Enter");
      await expect(faceTab).toHaveAttribute("aria-selected", "true");
    };
    const compare = async (inPlayer: boolean) => {
      await expect(preview).toHaveAttribute("data-focus", "head");
      await expect(preview).toHaveAccessibleDescription(/left and right to turn/);
      await preview.press("ArrowRight");
      await expect(preview).toBeFocused();
      const angle = await preview.getAttribute("data-turn");
      expect(Number(angle)).toBeGreaterThan(0);
      await expect(button("Undo")).toHaveAccessibleDescription(/’s face$/);
      await button("Undo").press("Enter");
      if (inPlayer) await expect(amber).toBeChecked();
      await expect(preview).toHaveAttribute("data-turn", angle!);
      const darker = await cheekLight(preview);
      await button("Redo").press("Enter");
      await expect(preview).toHaveAttribute("data-turn", angle!);
      await expect(preview).toHaveAttribute("data-focus", "head");
      await expect.poll(() => cheekLight(preview)).toBeGreaterThan(darker * 1.1);
    };

    await page.goto("/teams");
    await open.click();
    await editFace();
    await page.getByRole("button", { name: /^Face 3\./ }).click();
    await expect(six).toHaveAttribute("aria-pressed", "false");
    await six.click();
    await expect(six).toHaveAttribute("aria-pressed", "true");
    await amber.check();
    await ivory.check();
    await compare(true);
    await expect(six).toHaveAttribute("aria-pressed", "true");
    await expect(ivory).toBeChecked();
    await button("Done").click();
    await button("Name").click();
    await button("Zoom in on face").click();
    await compare(false);
    await button("Save team").click();
    await expect(open).toBeVisible();
    await page.reload();
    await open.click();
    await editFace();
    await expect(six).toHaveAttribute("aria-pressed", "true");
    await expect(ivory).toBeChecked();
  },
);
