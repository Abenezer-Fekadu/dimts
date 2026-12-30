import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import preact from "@preact/preset-vite";
import { defineConfig, type Plugin } from "vite";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
const isolated = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" };

/** Gives the service worker the list of files that make up the app, and a version that changes when any of them does. */
function offline(): Plugin {
  let out = "";
  return {
    name: "offline",
    apply: "build",
    configResolved(c) { out = resolve(c.root, c.build.outDir); },
    closeBundle() {
      const files = ["index.html", "manifest.webmanifest", "icon.svg", "icon-192.png", "releases.json", ...readdirSync(join(out, "assets")).map((f) => "assets/" + f)];
      const hash = createHash("sha256");
      const engine = createHash("sha256");
      readdirSync(join(out, "engine")).sort().forEach((f) => engine.update(readFileSync(join(out, "engine", f))));
      files.forEach((f) => hash.update(readFileSync(join(out, f))));
      const sw = join(out, "sw.js"), text = readFileSync(sw, "utf8");
      writeFileSync(sw, text.replace("self.FILES", JSON.stringify(files)).replace("self.VERSION", JSON.stringify(hash.digest("hex").slice(0, 12))).replace("self.ENGINE", JSON.stringify(engine.digest("hex").slice(0, 8))));
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [preact(), offline()],
  define: { __VERSION__: JSON.stringify(version) },
  build: { target: ["chrome91", "safari16.4", "firefox100"], modulePreload: false },
  worker: { format: "es" },
  server: { headers: isolated },
  preview: { headers: isolated },
});
