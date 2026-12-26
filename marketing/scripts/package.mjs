import { readFileSync, rmSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import words from "../design/copy/store.json" with { type: "json" };
const bin = resolve(
  "node_modules/@remotion/compositor-" + process.platform + "-" + process.arch,
);
const files = [];
function video(id, lang, width, height) {
  const path = "video/" + id + "-" + lang + ".mp4";
  execFileSync(
    bin + "/ffmpeg",
    [
      "-v",
      "error",
      "-ss",
      id === "Social" ? "0.9" : "6",
      "-i",
      "output/" + path,
      "-frames:v",
      "1",
      "-y",
      "output/qa/" + id + "-" + lang + "-poster.png",
    ],
    { env: { ...process.env, DYLD_LIBRARY_PATH: bin } },
  );
  const { streams } = JSON.parse(
    execFileSync(
      bin + "/ffprobe",
      ["-v", "error", "-of", "json", "-show_streams", "output/" + path],
      { env: { ...process.env, DYLD_LIBRARY_PATH: bin } },
    ),
  );
  const v = streams.find((s) => s.codec_type === "video");
  const a = streams.find((s) => s.codec_type === "audio");
  assert.deepEqual(
    [
      v.width,
      v.height,
      v.codec_name,
      v.pix_fmt,
      v.r_frame_rate,
      Number(v.duration),
      a.codec_name,
      a.channels,
    ],
    [width, height, "h264", "yuv420p", "30/1", 24, "aac", 2],
  );
  assert(Math.abs(Number(a.duration) - 24) < 0.1);
  if (id !== "Social") {
    assert.equal(v.level, 40);
    assert(+v.bit_rate >= 10000000 && +v.bit_rate <= 12000000);
    assert.equal(+a.sample_rate, 48000);
    assert(+a.bit_rate > 230000 && +a.bit_rate < 270000);
    assert(statSync("output/" + path).size < 500000000);
  }
  console.log(path, v.width, v.height, v.bit_rate, a.bit_rate);
  files.push(path);
}
for (const lang of ["ja", "en"]) {
  for (const [device, w, h] of [
    ["iphone", 1290, 2796],
    ["ipad", 2064, 2752],
  ]) {
    Object.keys(words[lang]).forEach((name, i) => {
      const path =
        "store/" + device + "-" + lang + "/0" + (i + 1) + "-" + name + ".png";
      const data = readFileSync("output/" + path);
      assert.deepEqual(
        [data.readUInt32BE(16), data.readUInt32BE(20), data[24], data[25]],
        [w, h, 8, 2],
        path,
      );
      files.push(path);
    });
  }
  video("Phone", lang, 886, 1920);
  video("Pad", lang, 1200, 1600);
  video("Social", lang, 1080, 1920);
}
assert.equal(files.length, 34);
rmSync("output/Lightlist.zip", { force: true });
execFileSync("zip", ["-q", "-0", "Lightlist.zip", ...files], { cwd: "output" });
execFileSync("unzip", ["-tq", "output/Lightlist.zip"]);
console.log("Lightlist.zip verified");
