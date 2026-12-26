import { chromium } from "playwright";
import { readdirSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const browser = await chromium.launch({ channel: "chromium" });
try {
  mkdirSync("output/qa", { recursive: true });
  for (const group of process.argv.slice(2).length
    ? process.argv.slice(2)
    : readdirSync("output/store")) {
    const path = "output/store/" + group;
    const files = readdirSync(path)
      .filter((f) => f.endsWith(".png"))
      .sort();
    const width = group.includes("ipad") ? 216 : 171;
    const page = await browser.newPage({
      viewport: { width: (width + 6) * files.length, height: 400 },
    });
    await page.goto(pathToFileURL(resolve(path + "/")).href);
    await page.setContent(
      "<style>body{margin:0;display:flex;background:#aaa;gap:6px}img{width:" +
        width +
        "px;display:block;height:auto}main{display:flex;gap:6px;align-items:start}</style><main>" +
        files.map((url) => '<img src="' + url + '">').join("") +
        "</main>",
    );
    await page.evaluate(() =>
      Promise.all([...document.images].map((i) => i.decode())),
    );
    await page
      .locator("main")
      .screenshot({ path: "output/qa/" + group + ".png" });
    await page.close();
  }
} finally {
  await browser.close();
}
