import {
  AbsoluteFill,
  CanvasImage,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
  Easing,
} from "remotion";
import { Video } from "@remotion/media";
import { Brand, Headline } from "../components/Artwork";
import type day from "../../../design/copy/day.json";

type Props = { copy: typeof day; clip: string; still: string; speed: number };
const Pages = ({ clip, still, speed }: Omit<Props, "copy">) => {
  const f = useCurrentFrame();
  const lift = interpolate(f, [178, 193], [0, 100], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.6, 0, 0.2, 1),
  });
  return (
    <>
      <div className="phone">
        <div className="screen">
          <Video
            src={staticFile(clip)}
            muted
            playbackRate={speed}
            style={{ width: "100%", height: "100%" }}
          />
          <div className="island" />
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          inset: "54cqw 0 0",
          background: "var(--paper)",
          overflow: "hidden",
          translate: "0 " + (100 - lift) + "%",
        }}
      >
        <CanvasImage
          src={staticFile(still)}
          style={{
            position: "absolute",
            width: "100cqw",
            height: "216.745cqw",
            left: "0",
            top: "-45cqw",
          }}
        />
      </div>
    </>
  );
};
export const Day = ({ copy, clip, still, speed }: Props) => (
  <AbsoluteFill className="art day">
    <Brand name={copy.brand} />
    <Sequence name="Personal" layout="none" durationInFrames={45}>
      <Headline text={copy.title.join("\n")} />
    </Sequence>
    <Sequence name="Work" layout="none" from={45} durationInFrames={88}>
      <Headline text={copy.work} />
      <span
        style={{
          position: "absolute",
          right: "8cqw",
          top: "42cqw",
          fontSize: "4cqw",
        }}
      >
        {copy.integration}
      </span>
    </Sequence>
    <Sequence name="Kyoto" layout="none" from={133} durationInFrames={49}>
      <Headline text={copy.trip} />
    </Sequence>
    <Sequence name="Reminders" layout="none" from={182}>
      <Headline text={copy.reminder} />
    </Sequence>
    <Pages clip={clip} still={still} speed={speed} />
  </AbsoluteFill>
);
