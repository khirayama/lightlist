import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
const dir = resolve(
  "node_modules/@remotion/compositor-" + process.platform + "-" + process.arch,
);
for (const dev of readdirSync("assets/recordings").filter((n) =>
  n.startsWith("ip"),
)) {
  for (const file of readdirSync("assets/recordings/" + dev).filter((n) =>
    n.endsWith(".mov"),
  )) {
    const p = execFileSync(
      dir + "/ffprobe",
      [
        "-v",
        "quiet",
        "-show_entries",
        "packet=pts_time",
        "-of",
        "csv=p=0",
        "assets/recordings/" + dev + "/" + file,
      ],
      { env: { ...process.env, DYLD_LIBRARY_PATH: dir }, encoding: "utf8" },
    )
      .trim()
      .split("\n")
      .map(Number)
      .sort((a, b) => a - b);
    let marks = [];
    for (let i = 1; i < p.length; i++)
      if (p[i] - p[i - 1] > 0.38)
        marks.push([p[i - 1], p[i]].map((t) => t.toFixed(2)).join("-"));
    console.log(dev, file, p.at(-1), marks.join(" "));
  }
}
