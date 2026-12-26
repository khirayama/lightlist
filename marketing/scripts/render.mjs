import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
const render = (cmd, args) => execFileSync(cmd, args, { stdio: "inherit" });
mkdirSync("output/video", { recursive: true });
const keys = process.argv.slice(2);
for (const id of keys.length
  ? keys
  : ["Social-ja", "Phone-ja", "Pad-ja", "Social-en", "Phone-en", "Pad-en"]) {
  const social = id.startsWith("Social");
  const name = "output/video/" + id + ".mp4";
  const raw = social ? name : "output/" + id + "-raw.mp4";
  render("node_modules/.bin/remotion", [
    "render",
    "video/src/index.ts",
    id,
    raw,
    "--image-format=png",
    "--crf=13",
    "--concurrency=4",
    "--audio-bitrate=256k",
    "--pixel-format=yuv420p",
  ]);
  if (!social) {
    render(process.execPath, ["scripts/encode.mjs", raw, name]);
    rmSync(raw);
  }
  render(process.execPath, ["scripts/frames.mjs", id, name]);
}
