import { chromium } from "playwright";
import copy from "../design/copy/day.json" with { type: "json" };
const browser = await chromium.launch({ channel: "chromium" });
try {
  const page = await browser.newPage({
    viewport: { width: 1290, height: 2796 },
  });
  await page.goto(new URL("../screenshots/index.html", import.meta.url).href);
  await page.evaluate(async ({ brand, title }) => {
    document.querySelector(".brand span").textContent = brand;
    document.querySelector(".headline").textContent = title.join("\n");
    await Promise.all([...document.images].map((img) => img.decode()));
    await document.fonts.load("700 100px Display");
    await document.fonts.ready;
  }, copy);
  await page.screenshot({ path: "output/Lightlist-ja.png" });
} finally {
  await browser.close();
}
