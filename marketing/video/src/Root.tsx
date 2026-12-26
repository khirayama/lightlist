import { Film } from "./compositions/Film";
import { Day } from "./compositions/Day";
import day from "../../design/copy/day.json";
import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";
import { Composition } from "remotion";
import { Grocery } from "./compositions/Grocery";
import copy from "../../design/copy/ja.json";
import "../../design/tokens/style.css";
loadFont({
  family: "Display",
  url: staticFile("fonts/display.ttf"),
  weight: "700",
});

export const RemotionRoot = () => (
  <>
    <Composition
      id="Social-ja"
      component={Film}
      width={1080}
      height={1920}
      durationInFrames={720}
      fps={30}
      defaultProps={{
        language: "ja",
        kind: "social",
        music: "audio/Lightlist.wav",
      }}
    />
    <Composition
      id="Social-en"
      component={Film}
      width={1080}
      height={1920}
      durationInFrames={720}
      fps={30}
      defaultProps={{
        language: "en",
        kind: "social",
        music: "audio/Lightlist.wav",
      }}
    />
    <Composition
      id="Phone-ja"
      component={Film}
      width={886}
      height={1920}
      durationInFrames={720}
      fps={30}
      defaultProps={{
        language: "ja",
        kind: "iphone",
        music: "audio/Lightlist.wav",
      }}
    />
    <Composition
      id="Phone-en"
      component={Film}
      width={886}
      height={1920}
      durationInFrames={720}
      fps={30}
      defaultProps={{
        language: "en",
        kind: "iphone",
        music: "audio/Lightlist.wav",
      }}
    />
    <Composition
      id="Pad-ja"
      component={Film}
      width={1200}
      height={1600}
      durationInFrames={720}
      fps={30}
      defaultProps={{
        language: "ja",
        kind: "ipad",
        music: "audio/Lightlist.wav",
      }}
    />
    <Composition
      id="Pad-en"
      component={Film}
      width={1200}
      height={1600}
      durationInFrames={720}
      fps={30}
      defaultProps={{
        language: "en",
        kind: "ipad",
        music: "audio/Lightlist.wav",
      }}
    />

    <Composition
      id="Day"
      component={Day}
      durationInFrames={240}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{
        copy: day,
        clip: "recordings/day.mov",
        still: "screenshots/reminders.png",
        speed: 1.36,
      }}
    />
    <Composition
      id="Grocery"
      component={Grocery}
      durationInFrames={216}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{
        copy,
        clip: "recordings/ja.mov",
        paper: "#f9fafb",
        ink: "#111827",
      }}
    />
  </>
);
