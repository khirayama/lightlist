import { AbsoluteFill } from "remotion";
import { Shopping } from "../scenes/Shopping";
import type ja from "../../../design/copy/ja.json";
export const Grocery = ({
  copy,
  clip,
  paper,
  ink,
}: {
  copy: typeof ja;
  clip: string;
  paper: string;
  ink: string;
}) => (
  <AbsoluteFill className="art" style={{ backgroundColor: paper, color: ink }}>
    <Shopping words={copy} clip={clip} />
  </AbsoluteFill>
);
