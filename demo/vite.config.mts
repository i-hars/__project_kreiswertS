// Build of the static demo: vinext (the Next.js API on Vite) builds the unchanged app; only the database client, the
// photo re-encoding (native sharp → the browser's canvas) and the mail sender (none) are swapped.
import path from "node:path";
import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import vinext from "vinext";

const realClient = path.resolve("src/server/db/client.ts");
const demoClient = path.resolve("demo/db-client.browser.ts");
const realImages = path.resolve("src/server/images.ts");
const demoImages = path.resolve("demo/images.browser.ts");
const realMail = path.resolve("src/server/mail.ts");
const demoMail = path.resolve("demo/mail.browser.ts");

const demoSwaps = (): Plugin => ({
  name: "kreiswerts-demo-swaps",
  enforce: "pre",
  load(id) {
    const file = id.split("?")[0];
    if (file === realClient) return readFileSync(demoClient, "utf8");
    if (file === realImages) return readFileSync(demoImages, "utf8");
    if (file === realMail) return readFileSync(demoMail, "utf8");
  },
});

// envDir false: no .env file is read – the worker's environment is public (demo/sw/globals.js).
export default defineConfig({ envDir: false, plugins: [demoSwaps(), vinext()] });
