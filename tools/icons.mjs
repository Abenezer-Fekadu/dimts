// Draws the PNG icons from app/public/icon.svg (needs Playwright).
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const dir = new URL("../app/public/", import.meta.url).pathname, svg = readFileSync(dir + "icon.svg", "utf8");
const b = await chromium.launch(), p = await b.newPage();
for (const [name, size, art] of [["icon-192", 192, svg], ["icon-512", 512, svg], ["icon-maskable", 512, svg.replace('rx="112"', "")]]) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<style>*{margin:0}svg{display:block;width:100vw;height:100vh}</style>${art}`);
  await p.screenshot({ path: `${dir}${name}.png`, omitBackground: true });
}
await b.close();
