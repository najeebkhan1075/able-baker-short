import React from "react";
import { Composition } from "remotion";
import { AbleBakerShort, ABLE_BAKER_FRAMES } from "./videos/ablebaker/Bridge";

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="AbleBakerShort" component={AbleBakerShort} durationInFrames={ABLE_BAKER_FRAMES} fps={30} width={1080} height={1920} />
  </>
);
