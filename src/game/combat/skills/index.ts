import { COST1 } from "./cost1";
import { COST2, HERO2 } from "./cost2";
import { COST3 } from "./cost3";
import { COST4 } from "./cost4";
import { COST5, COST7 } from "./cost5";
import { HERO1 } from "./hero1";
import type { SkillKit } from "./kit";

export type { Cast, SkillKit } from "./kit";
export { SMEECH_BEAT_GOALS } from "./cost5";

const KITS: Record<string, SkillKit> = { ...COST1, ...COST2, ...COST3, ...COST4, ...COST5, ...COST7 };
const HERO_KITS: Record<string, SkillKit> = { ...HERO1, ...HERO2 };

/** 챔피언의 스킬. 영웅 증강을 적용한 기물이면 바뀐 스킬을 준다 */
export function getSkillKit(defId: string, hero: boolean): SkillKit | undefined {
  return (hero ? HERO_KITS[defId] : undefined) ?? KITS[defId];
}
