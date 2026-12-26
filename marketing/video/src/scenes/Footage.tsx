import { Audio, Video } from "@remotion/media";
import {
  AbsoluteFill,
  Sequence,
  staticFile,
  interpolate,
  useCurrentFrame,
  Easing,
} from "remotion";
import { Brand, Reveal } from "../components/Artwork";
import copy from "../../../design/copy/film.json";

export type FilmProps = {
  language: "ja" | "en";
  kind: "social" | "iphone" | "ipad";
  music: string;
};
export const timing = {
  "iphone-ja": [1.09, 1, 1.28, 8.29],
  "iphone-en": [1.15, 1, 1.33, 7.66],
  "ipad-ja": [1.47, 1.05, 2.1, 6.36],
  "ipad-en": [1.57, 1.05, 1.65, 6.8],
};
type Beat =
  | "intro"
  | "work"
  | "trip"
  | "share"
  | "input"
  | "calendar"
  | "reminders";
export const Caption = ({
  language,
  kind,
  beat,
}: {
  language: FilmProps["language"];
  kind: FilmProps["kind"];
  beat: Beat;
}) => {
  const words = copy[language];
  const f = useCurrentFrame();
  if (kind === "social") {
    const headline = words[beat];
    const longest = Math.max(
      ...headline.split("\n").map((line) => line.length),
    );
    const size =
      language === "ja"
        ? Math.min(11.8, 86 / longest)
        : Math.min(11.5, 153 / longest);
    return (
      <div
        className="headline"
        style={{ fontSize: size + "cqw", lineHeight: 1.08, top: "21cqw" }}
      >
        <Reveal>{headline}</Reveal>
        {beat === "work" && (
          <div
            style={{
              marginTop: "1cqw",
              fontSize: "4.25cqw",
              letterSpacing: "-.03em",
            }}
          >
            {words.workNote}
          </div>
        )}
      </div>
    );
  }
  const pad = kind === "ipad";
  const extra =
    beat === "intro" || beat === "reminders"
      ? words.info
      : beat === "work"
        ? words.setup
        : "";
  return (
    <div
      style={{
        position: "absolute",
        left: pad ? "2%" : "4%",
        right: pad ? "67%" : "4%",
        bottom: pad
          ? "31%"
          : beat === "share"
            ? "29%"
            : beat === "input"
              ? "82%"
              : "5%",
        display: "flex",
        justifyContent: "center",
        opacity: interpolate(f, [0, 6], [0, 1], { extrapolateRight: "clamp" }),
      }}
    >
      <div
        style={{
          textAlign: "center",
          color: "#fff",
          fontSize: pad ? "2.6cqw" : "5.5cqw",
          letterSpacing: "-.018em",
          lineHeight: 1.35,
          textWrap: "balance",
          borderRadius: "1.8cqw",
          backgroundColor: "#111827f5",
          padding: pad ? "1.1cqw 2cqw" : "2cqw 3cqw",
        }}
      >
        {words[`${beat}Label`]}
        {extra && (
          <div
            style={{
              fontSize: pad ? "1.85cqw" : "3.8cqw",
              marginTop: "0.7cqw",
              color: "#eef2f7",
            }}
          >
            {extra}
          </div>
        )}
      </div>
    </div>
  );
};
export const Scene = ({
  source,
  rate,
  start = 0,
}: {
  source: string;
  rate: number;
  start?: number;
}) => (
  <Video
    src={staticFile(source)}
    style={{ display: "block", width: "100%", height: "100%" }}
    muted
    playbackRate={rate}
    trimBefore={start}
  />
);
export const PhoneView = ({
  kind,
  children,
}: {
  kind: FilmProps["kind"];
  children: React.ReactNode;
}) => {
  const f = useCurrentFrame();
  if (kind !== "social") return <AbsoluteFill>{children}</AbsoluteFill>;
  const drift = interpolate(
    f,
    [0, 34, 307, 329, 377, 378, 493, 519, 635, 638],
    [4, 0, 0, -65, -65, 0, 0, -18, -18, -49],
    { easing: Easing.bezier(0.5, 0, 0.2, 1), extrapolateRight: "clamp" },
  );
  const zoom = interpolate(
    f,
    [0, 104, 123, 184, 204, 387, 410, 479, 514],
    [1, 1, 1.55, 1.55, 1, 1, 1.45, 1.45, 1],
    { easing: Easing.bezier(0.4, 0, 0.2, 1), extrapolateRight: "clamp" },
  );
  return (
    <>
      <Brand name="Lightlist" />
      <div
        style={{ position: "absolute", inset: "54cqw 0 0", overflow: "hidden" }}
      >
        <div
          className="phone"
          style={{
            top: 3 + drift + "cqw",
            scale: zoom,
            transformOrigin: "23% 42%",
          }}
        >
          <div className="screen">
            {children}
            <div className="island" />
          </div>
        </div>
      </div>
    </>
  );
};
export const Score = ({ music }: { music: string }) => (
  <>
    <Sequence name="Theme" durationInFrames={288}>
      <Audio
        src={staticFile(music)}
        volume={(f) =>
          interpolate(f, [282, 288], [0.84, 0], { extrapolateLeft: "clamp" })
        }
      />
    </Sequence>
    <Sequence name="Reprise" from={288} durationInFrames={432}>
      <Audio src={staticFile(music)} volume={0.86} />
    </Sequence>
  </>
);
