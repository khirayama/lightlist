import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mkdirSync } from "node:fs";
const [key, ...clips] = process.argv.slice(2);
const dir = resolve("node_modules/@remotion/compositor-darwin-arm64");
const browser = await chromium.launch({ channel: "chromium" });
try {
  mkdirSync("output/qa", { recursive: true });
  for (const clip of clips) {
    const final = clip.endsWith(".mp4");
    const path = final ? clip : "/tmp/light-" + key + ".mp4";
    if (!final)
      execFileSync(
        dir + "/ffmpeg",
        [
          "-v",
          "error",
          "-y",
          "-i",
          "assets/recordings/" + key + "/" + clip + ".mov",
          "-c",
          "copy",
          path,
        ],
        { env: { ...process.env, DYLD_LIBRARY_PATH: dir } },
      );
    const page = await browser.newPage({
      viewport: { width: 1600, height: 1100 },
    });
    await page.goto(pathToFileURL(resolve(path)).href, {
      waitUntil: "domcontentloaded",
    });
    const times = await page.evaluate(
      async ({ final, pad }) => {
        const video = document.querySelector("video");
        video.pause();
        if (video.readyState < 1)
          await new Promise((ok) => (video.onloadedmetadata = ok));
        const n = final ? 18 : 10;
        const w = pad ? 220 : 158,
          h = Math.round((w * video.videoHeight) / video.videoWidth);
        const canvas = document.createElement("canvas");
        canvas.width = (final ? 6 : 5) * (w + 2);
        canvas.height = (final ? 3 : 2) * (h + 2);
        const ctx = canvas.getContext("2d");
        const times = [];
        for (let i = 0; i < n; i++) {
          const time = ((i + 0.5) * video.duration) / n;
          times.push(time.toFixed(1));
          await new Promise((ok) => {
            video.onseeked = ok;
            video.currentTime = time;
          });
          ctx.drawImage(
            video,
            (i % (final ? 6 : 5)) * (w + 2),
            Math.floor(i / (final ? 6 : 5)) * (h + 2),
            w,
            h,
          );
        }
        document.body.replaceChildren(canvas);
        return times;
      },
      { final, pad: key.startsWith("ipad") || key.startsWith("Pad") },
    );
    console.log(key, clip, times.join(" "));
    await page
      .locator("canvas")
      .screenshot({
        path: "output/qa/" + key + (final ? "" : "-" + clip) + ".png",
      });
    await page.close();
  }
} finally {
  await browser.close();
}
