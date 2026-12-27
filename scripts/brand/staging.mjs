// Derive the tester tile from the same local vector as the production PWA.
// Keep all lettering inside the 80% maskable safe circle.
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const icons = new URL("../../public/images/", import.meta.url);
const artwork = readFileSync(new URL("icon.svg", icons), "utf8");
const decorated = artwork.replace(
  "</svg>",
  '<rect x="0" y="341" width="512" height="72" fill="#ffd587"/><text x="256" y="397" font-size="56" font-weight="900" text-anchor="middle" font-family="Arial,sans-serif" textLength="254" lengthAdjust="spacingAndGlyphs" fill="#102138">STAGING</text></svg>',
);
const browser = await chromium.launch(
  process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {},
);
try {
  for (const size of [180, 192, 512]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent("<style>body{margin:0}svg{display:block;width:100%}</style>" + decorated);
    await page.screenshot({ path: fileURLToPath(new URL("staging-" + size + ".png", icons)) });
    await page.close();
  }
} finally {
  await browser.close();
}
