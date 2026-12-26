import { mkdirSync } from "node:fs";
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { once } from "node:events";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
const [, , cwd, id] = process.argv;
const folder = resolve(import.meta.dirname, "../assets");
import { seed, add, close } from "./demo.mjs";
const key = process.env.DEMO_DEVICE + "-" + process.env.DEMO_LANG;
const stills = folder + "/screenshots/" + key;
const videos = folder + "/recordings/" + key;
for (const dir of [stills, videos]) mkdirSync(dir, { recursive: true });
let video;
async function stop() {
  if (video?.exitCode === null) {
    const done = once(video, "exit");
    video.kill("SIGINT");
    await done;
    video = undefined;
  }
}
const server = createServer(async (req, res) => {
  try {
    if (req.method !== "POST" || req.headers.origin) throw Error("Invalid cue");
    const action = req.url.slice(1);
    if (action === "seed") await seed();
    else if (action === "add") await add();
    else if (action === "stop") await stop();
    else if (/^shot-[a-z]+$/.test(action)) {
      execFileSync("xcrun", [
        "simctl",
        "io",
        id,
        "screenshot",
        stills + "/" + action.slice(5) + ".png",
      ]);
    } else if (/^start-[a-z]+$/.test(action)) {
      if (!video || video.exitCode !== null || video.signalCode) {
        video = spawn(
          "xcrun",
          [
            "simctl",
            "io",
            id,
            "recordVideo",
            "--codec=h264",
            "--force",
            videos + "/" + action.slice(6) + ".mov",
          ],
          { stdio: "inherit" },
        );
        await delay(550);
      }
    } else throw Error("Invalid cue");
    res.end("{}");
  } catch (e) {
    console.error(e);
    res.writeHead(500).end("{}");
  }
});
server.listen(18746, "127.0.0.1");
await once(server, "listening");
const test = spawn("just", ["_test-simulator", id], {
  cwd,
  stdio: "inherit",
  env: { ...process.env, TEST_RUNNER_DEMO_LANG: process.env.DEMO_LANG },
});
const [code] = await once(test, "exit");
await stop();
server.close();
await close();
process.exitCode = code ?? 1;
