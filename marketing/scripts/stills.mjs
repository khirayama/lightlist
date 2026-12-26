import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import copy from "../design/copy/store.json" with { type: "json" };
const browser = await chromium.launch({ channel: "chromium" });
try {
  for (const key of process.argv.slice(2).length
    ? process.argv.slice(2)
    : ["iphone-ja", "iphone-en", "ipad-ja", "ipad-en"]) {
    const [device, lang] = key.split("-");
    const [width, height] = device === "iphone" ? [1290, 2796] : [2064, 2752];
    const dest = "output/store/" + key;
    mkdirSync(dest, { recursive: true });
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(new URL("../screenshots/index.html", import.meta.url).href);
    let index = 0;
    for (const [name, title] of Object.entries(copy[lang])) {
      await page.evaluate(
        async ({ width, height, lang, device, key, name, title }) => {
          document.documentElement.lang = lang;
          const art = document.querySelector("main");
          art.className = ["art", "day", "store", device, name].join(" ");
          Object.assign(art.style, {
            width: width + "px",
            height: height + "px",
          });
          document.querySelector(".brand span").textContent = "Lightlist";
          document.querySelector(".headline").textContent = title;
          document.querySelector(".caption")?.remove();
          if (name === "work") {
            const note = document.createElement("div");
            note.className = "caption";
            note.textContent = lang === "ja" ? "MCP連携" : "MCP integration";
            art.append(note);
          }
          const img = document.querySelector(".screen img");
          img.src = "../assets/screenshots/" + key + "/" + name + ".png";
          await Promise.all([...document.images].map((el) => el.decode()));
          await document.fonts.load("700 100px Display");
          await document.fonts.ready;
          if (img.naturalWidth !== width || img.naturalHeight !== height)
            throw Error(
              name + " " + img.naturalWidth + "×" + img.naturalHeight,
            );
          const titleRect = art
            .querySelector(".headline")
            .getBoundingClientRect();
          if (
            titleRect.right > width ||
            titleRect.bottom >
              art.querySelector(".phone").getBoundingClientRect().top
          )
            throw Error(name + " overflow");
        },
        { width, height, lang, device, key, name, title },
      );
      await page.screenshot({
        path: dest + "/0" + ++index + "-" + name + ".png",
      });
    }
    await page.close();
  }
} finally {
  await browser.close();
}
