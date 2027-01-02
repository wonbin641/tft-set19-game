import { useMemo } from "react";
import { getChampionDef, getStarScaledHpAd, threeStarBonusHp } from "@/game/champions";
import { getItemDef } from "@/game/items";
import { isLockedToBoard } from "@/game/match/augmentRules";
import { sellValue } from "@/game/match/roster";
import type { ChampionDef, CombatUnitSnapshot, OwnedUnit, PlayerState } from "@/game/types";
import { useGameStore } from "@/store/gameStore";

/** 정보 창에 보여 줄 기물 */
export interface InspectedUnit {
  uid: string;
  def: ChampionDef;
  star: number;
  items: string[];
  hp: string;
  mana: string;
  ad: number;
  ap: number;
  armor: number;
  mr: number;
  as: number;
  critChance: number;
  critDamage: number;
  roleKo: string;
  canSell: boolean;
  sellGold: number;
}

const roleOf = (def: ChampionDef): string => def.officialRoleKo ?? def.role;

function fromCombat(u: CombatUnitSnapshot, def: ChampionDef): InspectedUnit {
  return {
    uid: u.uid, def, star: u.star, items: u.items,
    hp: `${Math.max(0, Math.round(u.hp))} / ${Math.round(u.maxHp)}${u.shield >= 1 ? ` (+${Math.round(u.shield)})` : ""}`,
    mana: u.maxMana > 0 ? `${Math.round(u.mana)} / ${Math.round(u.maxMana)}` : "없음",
    ad: Math.round(u.ad), ap: Math.round(u.ap), armor: Math.round(u.armor), mr: Math.round(u.mr),
    as: Number(u.attackSpeed.toFixed(2)), critChance: Math.round(u.critChance), critDamage: Math.round(u.critDamage),
    roleKo: roleOf(def), canSell: false, sellGold: 0,
  };
}

/** 전투 밖의 기물: 아이템과 영구 성장치까지 더한 능력치 */
function fromBoard(u: OwnedUnit, def: ChampionDef, owner: PlayerState | null, canSell: boolean): InspectedUnit {
  const base = getStarScaledHpAd(def, u.star);
  const sum = { hp: threeStarBonusHp(def, u.star), hpPct: 0, adPct: 0, ap: 0, armor: 0, mr: 0, asPct: 0, crit: 0, critDmg: 0 };
  for (const id of u.items) {
    const s = getItemDef(id)?.stats;
    if (!s) continue;
    sum.hp += s.hp ?? 0;
    sum.hpPct += s.hpPct ?? 0;
    sum.adPct += s.adPct ?? 0;
    sum.ap += s.ap ?? 0;
    sum.armor += s.armor ?? 0;
    sum.mr += s.mr ?? 0;
    sum.asPct += s.attackSpeedPct ?? 0;
    sum.crit += s.critChance ?? 0;
    sum.critDmg += s.critDamage ?? 0;
  }
  for (const key of Object.keys(sum) as (keyof typeof sum)[]) sum[key] += u.growth?.[key] ?? 0;
  const crit = (def.critChance ?? 25) + sum.crit;
  return {
    uid: u.uid, def, star: u.star, items: u.items,
    hp: `${Math.round((base.hp + sum.hp) * (1 + sum.hpPct / 100))}`,
    mana: def.maxMana > 0 ? `${def.startMana} / ${def.maxMana}` : "없음",
    ad: Math.round(base.ad * (1 + sum.adPct / 100)),
    ap: 100 + sum.ap,
    armor: def.armor + sum.armor,
    mr: def.mr + sum.mr,
    as: Number((def.attackSpeed * (1 + sum.asPct / 100)).toFixed(2)),
    critChance: Math.min(100, crit),
    critDamage: (def.critDamage ?? 140) + sum.critDmg + Math.round(Math.max(0, crit - 100) * 0.5),
    roleKo: roleOf(def),
    canSell: canSell && !(owner && isLockedToBoard(owner, u)),
    sellGold: sellValue(u),
  };
}

/**
 * 선택한 기물의 지금 능력치.
 * 전투는 같은 객체를 안에서 고치므로, 전투 중에는 1초에 여섯 번쯤 다시 읽는다.
 */
export function useInspectedUnit(owner: PlayerState | null): InspectedUnit | null {
  const uid = useGameStore((s) => s.selectedUnitUid);
  const combat = useGameStore((s) => s.combat);
  const beat = useGameStore((s) => (s.combat ? Math.floor(s.combatTickVersion / 10) : 0));
  const mode = useGameStore((s) => s.mode);
  const phase = useGameStore((s) => s.phase);
  const allies = useGameStore((s) => s.sandboxAllyUnits);
  const enemies = useGameStore((s) => s.sandboxEnemyUnits);

  return useMemo(() => {
    void beat;
    if (!uid) return null;
    const fighter = combat?.units.find((u) => u.uid === uid);
    if (fighter) {
      const def = getChampionDef(fighter.defId);
      return def ? fromCombat(fighter, def) : null;
    }
    const list =
      mode === "sandbox" ? [...allies, ...enemies]
      : owner?.units.length ? owner.units
      : owner?.finalUnitsSnapshot ?? [];
    const unit = list.find((u) => u.uid === uid);
    const def = unit && getChampionDef(unit.defId);
    if (!unit || !def) return null;
    const canSell = mode === "tournament" && Boolean(owner?.isHuman) && (phase === "planning" || unit.benchSlot !== null);
    return fromBoard(unit, def, owner, canSell);
  }, [uid, combat, beat, mode, phase, allies, enemies, owner]);
}
