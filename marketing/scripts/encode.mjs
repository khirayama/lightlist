import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
const bin = resolve(
  "node_modules/@remotion/compositor-" + process.platform + "-" + process.arch,
);
const run = (exe, args) =>
  execFileSync(bin + "/" + exe, args, {
    encoding: "utf8",
    env: { ...process.env, DYLD_LIBRARY_PATH: bin },
  });
const [src, dest] = process.argv.slice(2);
run("ffmpeg", [
  "-v",
  "error",
  "-y",
  "-i",
  src,
  "-c:v",
  "libx264",
  "-preset",
  "fast",
  "-pix_fmt",
  "yuv420p",
  "-profile:v",
  "high",
  "-level:v",
  "4.0",
  "-b:v",
  "11M",
  "-minrate",
  "11M",
  "-maxrate",
  "11M",
  "-bufsize",
  "11M",
  "-x264-params",
  "nal-hrd=cbr:force-cfr=1",
  "-c:a",
  "aac",
  "-b:a",
  "256k",
  "-ar",
  "48000",
  "-ac",
  "2",
  "-movflags",
  "+faststart",
  dest,
]);
console.log(
  run("ffprobe", [
    "-v",
    "quiet",
    "-show_entries",
    "stream=width,height,bit_rate,codec_name,level,profile,channels,sample_rate,duration,r_frame_rate",
    dest,
  ]),
);
