import { Sequence } from "remotion";
import { Brand, Headline, Phone } from "../components/Artwork";
import type copy from "../../../design/copy/ja.json";

export const Shopping = ({
  words,
  clip,
}: {
  words: typeof copy;
  clip: string;
}) => (
  <>
    <Phone clip={clip} />
    <div
      style={{
        position: "absolute",
        inset: "0 0 auto",
        height: "38cqw",
        background: "inherit",
      }}
    >
      <Brand name={words.brand} />
    </div>
    <Sequence name="Question" durationInFrames={67} layout="none">
      <Headline text={words.question} />
    </Sequence>
    <Sequence name="Answer" from={67} durationInFrames={94} layout="none">
      <Headline text={words.answer} />
    </Sequence>
    <Sequence name="Close" from={161} layout="none">
      <Headline text={words.title.join("\n")} />
    </Sequence>
  </>
);
