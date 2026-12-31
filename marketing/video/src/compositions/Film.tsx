import { AbsoluteFill, Sequence } from "remotion";
import {
  Caption,
  PhoneView,
  Scene,
  Score,
  timing,
  type FilmProps,
} from "../scenes/Footage";

export const Film = ({ language, kind, music }: FilmProps) => {
  const key = `${kind === "social" ? "iphone" : kind}-${language}` as const;
  const path = "recordings/" + key + "/";
  const [lists, share, input, calendar] = timing[key];
  const props = { language, kind };
  return (
    <AbsoluteFill
      className={"art " + (kind === "social" ? "day" : "")}
      style={{ backgroundColor: "#f9fafb" }}
    >
      <PhoneView kind={kind}>
        <Sequence name="Swipe • MCP" durationInFrames={288}>
          <Scene source={path + "lists.mov"} rate={lists} />
        </Sequence>
        <Sequence name="Share" from={288} durationInFrames={90}>
          <Scene source={path + "share.mov"} rate={share} start={24} />
        </Sequence>
        <Sequence name="Quick entry" from={378} durationInFrames={144}>
          <Scene source={path + "input.mov"} rate={input} start={39} />
        </Sequence>
        <Sequence name="Calendar & reminders" from={522} durationInFrames={116}>
          <Scene
            source={path + "calendar.mov"}
            rate={kind === "ipad" ? 0.92 : 0.62}
            start={kind === "ipad" ? 61 : 60}
          />
        </Sequence>
        <Sequence name="Reminder list" from={638} durationInFrames={82}>
          <Scene
            source={path + "calendar.mov"}
            rate={1}
            start={Math.round(calendar * 30)}
          />
        </Sequence>
      </PhoneView>
      <Sequence name="Opening" layout="none" durationInFrames={91}>
        <Caption {...props} beat="intro" />
      </Sequence>
      <Sequence name="MCP" layout="none" from={91} durationInFrames={121}>
        <Caption {...props} beat="work" />
      </Sequence>
      <Sequence name="Travel" layout="none" from={212} durationInFrames={76}>
        <Caption {...props} beat="trip" />
      </Sequence>
      <Sequence
        name="Share list"
        layout="none"
        from={288}
        durationInFrames={90}
      >
        <Caption {...props} beat="share" />
      </Sequence>
      <Sequence name="Date" layout="none" from={378} durationInFrames={144}>
        <Caption {...props} beat="input" />
      </Sequence>
      <Sequence name="Calendar" layout="none" from={522} durationInFrames={116}>
        <Caption {...props} beat="calendar" />
      </Sequence>
      <Sequence name="Reminders" layout="none" from={638} durationInFrames={82}>
        <Caption {...props} beat="reminders" />
      </Sequence>
      <Score music={music} />
    </AbsoluteFill>
  );
};
