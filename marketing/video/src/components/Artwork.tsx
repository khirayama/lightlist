import {
  CanvasImage,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
  spring,
  Easing,
} from "remotion";
import { Video } from "@remotion/media";
import type { ReactNode } from "react";

export const Brand = ({ name }: { name: string }) => (
  <div className="brand">
    <CanvasImage
      style={{ width: "6.5cqw", height: "6.5cqw" }}
      src={staticFile("logo.svg")}
    />
    {name}
  </div>
);

export const Reveal = ({ children }: { children: ReactNode }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({
    frame: frame + 2,
    fps,
    config: { damping: 25, stiffness: 220 },
  });
  return (
    <div
      style={{
        overflow: "hidden",
        paddingBottom: 10,
        marginLeft: "-.55em",
        paddingLeft: ".55em",
      }}
    >
      <div style={{ translate: "0 " + (1 - enter) * 115 + "%" }}>
        {children}
      </div>
    </div>
  );
};
export const Headline = ({ text }: { text: string }) => (
  <div
    className="headline"
    style={{ fontSize: text.includes("\n") ? "10.35cqw" : "9.2cqw" }}
  >
    <Reveal>
      {text.split("\n").map((line) => (
        <div key={line} className={line.startsWith("「") ? "quote" : ""}>
          {line}
        </div>
      ))}
    </Reveal>
  </div>
);

export const Phone = ({ clip }: { clip: string }) => {
  const f = useCurrentFrame();
  const zoom = interpolate(f, [0, 27, 50, 137, 159], [1, 1, 1.68, 1.68, 1], {
    easing: Easing.bezier(0.65, 0, 0.25, 1),
    extrapolateRight: "clamp",
  });
  return (
    <div
      className="phone"
      style={{
        top:
          interpolate(f, [137, 161], [43, 60], {
            easing: Easing.bezier(0.3, 0, 0.2, 1),
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }) + "cqw",
        scale: zoom,
        transformOrigin: "22% 88%",
      }}
    >
      <div className="screen">
        <Video
          style={{ width: "100%", height: "100%" }}
          src={staticFile(clip)}
          muted
        />
        <div className="island" />
      </div>
    </div>
  );
};
