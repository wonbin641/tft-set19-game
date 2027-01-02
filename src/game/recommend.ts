import { META_COMPS } from "./metaComps";
import type { ChampionDef } from "./types";

const BY_ROLE: Record<string, string[]> = {
  tank: ["DA_WarmogsArmor", "DA_GargoyleStoneplate", "DA_DragonsClaw", "DA_BrambleVest", "DA_SpiritVisage", "DA_SteadfastHeart", "DA_ProtectorsVow", "DA_SunfireCape"],
  fighterAd: ["DA_SteraksGage", "DA_TitansResolve", "DA_Bloodthirster", "DA_HandOfJustice", "DA_Quicksilver", "DA_EdgeOfNight"],
  fighterAp: ["DA_HandOfJustice", "DA_TitansResolve", "DA_HextechGunblade", "DA_JeweledGauntlet", "DA_Crownguard", "DA_Quicksilver"],
  marksmanAd: ["DA_GuinsoosRageblade", "DA_GiantSlayer", "DA_InfinityEdge", "DA_LastWhisper", "DA_KrakensFury", "DA_RedBuff"],
  marksmanAp: ["DA_GuinsoosRageblade", "DA_NashorsTooth", "DA_GiantSlayer", "DA_VoidStaff", "DA_JeweledGauntlet"],
  casterAd: ["DA_SpearOfShojin", "DA_BlueBuff", "DA_InfinityEdge", "DA_Deathblade", "DA_LastWhisper", "DA_GiantSlayer"],
  casterAp: ["DA_BlueBuff", "DA_ArchangelsStaff", "DA_JeweledGauntlet", "DA_RabadonsDeathcap", "DA_AdaptiveHelm", "DA_VoidStaff", "DA_Morellonomicon"],
};

/** 챔피언에게 추천하는 완성 아이템(메타 덱 목표 아이템 먼저, 그다음 역할군 기본값) */
export function recommendedItemsFor(def: ChampionDef): string[] {
  const out: string[] = [];
  for (const comp of META_COMPS) {
    const wanted = comp.targetItems
      .filter((t) => t.unit === def.id)
      .sort((a, b) => b.weight - a.weight);
    for (const t of wanted) if (!out.includes(t.item)) out.push(t.item);
  }
  const physical = def.skill.damageType === "physical";
  const key =
    def.role === "tank"
      ? "tank"
      : def.role === "fighter" || def.role === "assassin"
        ? physical
          ? "fighterAd"
          : "fighterAp"
        : def.role === "marksman"
          ? physical
            ? "marksmanAd"
            : "marksmanAp"
          : physical
            ? "casterAd"
            : "casterAp";
  for (const id of BY_ROLE[key]) if (!out.includes(id)) out.push(id);
  return out;
}
