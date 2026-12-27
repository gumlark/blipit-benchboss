import { StudioIntro as SharedIntro, createIntroSound } from "@gumlark/blipit-components/game";
import { isIntroDue, markIntroSeen } from "./seen";
export { afterStudioIntro, setIntroPlaying } from "@gumlark/blipit-components/game";
export type IntroProps = {
  storageKey: string;
  soundUrl: string;
  volume: number;
  home?: string;
  reduced?: boolean;
};
const StudioIntro = ({ storageKey, soundUrl, volume, home = "/", reduced = false }: IntroProps) => (
  <SharedIntro
    variant="hockey"
    due={() => !reduced && isIntroDue(storageKey, home)}
    remember={() => markIntroSeen(storageKey)}
    audio={() => createIntroSound(soundUrl, volume)}
  />
);
export default StudioIntro;
