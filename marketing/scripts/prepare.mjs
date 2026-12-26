import { copyFileSync, mkdirSync } from "node:fs";
for (const name of ["fonts", "recordings", "screenshots", "audio"])
  mkdirSync("assets/" + name, { recursive: true });
mkdirSync("output", { recursive: true });
copyFileSync("../shared/assets/brand/logo.svg", "assets/logo.svg");
copyFileSync(
  "../shared/assets/fonts/gen-interface-jp/native/GenInterfaceJPDisplay-Bold.ttf",
  "assets/fonts/display.ttf",
);
