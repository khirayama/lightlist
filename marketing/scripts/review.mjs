import { chromium } from "playwright";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const browser = await chromium.launch({ channel: "chromium" });
try {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(resolve("output/Lightlist-ja.mp4")).href, {
    waitUntil: "domcontentloaded",
  });
  const result = await page.evaluate(async () => {
    const video = document.querySelector("video");
    video.pause();
    if (video.readyState < 1)
      await new Promise((ok) => (video.onloadedmetadata = ok));
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 960;
    const ctx = canvas.getContext("2d");
    for (const [index, time] of [
      0.6, 1.33, 2.4, 3.7, 4.73, 5.5, 6.7, 7.9,
    ].entries()) {
      await new Promise((ok) => {
        video.onseeked = ok;
        video.currentTime = time;
      });
      ctx.drawImage(
        video,
        (index % 4) * 270,
        Math.floor(index / 4) * 480,
        270,
        480,
      );
    }
    document.body.replaceChildren(canvas);
    return {
      width: video.videoWidth,
      height: video.videoHeight,
      seconds: video.duration,
    };
  });
  console.log(result);
  await page.locator("canvas").screenshot({ path: "output/review.png" });
} finally {
  await browser.close();
}
