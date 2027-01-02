import type { ArenaHex, StarLevel } from "../types";
import { getChampionDef } from "../champions";
import {
  SUMMON_GHOUL, SUMMON_IDOL, SUMMON_MAIDEN, SUMMON_STATUE, SUMMON_VOID,
} from "../summons";
import { GHOUL, INFERNAL_IDOL, IRON_MAIDEN_HP, atBreakpoint } from "../traitData";
import { getItemDef } from "../items";
import { charm, healUnit } from "./damage";
import { attach, byStage } from "./effects";
import { addFloatingText, beam, vfxOn } from "./fx";
import { bestLineTarget, findFreeHex, foesInLine, foesWithin } from "./grid";
import { applyItems } from "./itemEffects";
import { addStats, addTimed } from "./stats";
import type { CombatRuntime, RuntimeUnit, Team } from "./types";
import { addUnitToBattle, makeUnit, type UnitSpec } from "./units";
import { skillHit } from "./skills/kit";

const stageIdx = (rt: CombatRuntime) => Math.min(6, Math.max(0, rt.stage - 1));

/** 소환물을 가까운 빈칸에 놓는다. 자리가 없으면 소환하지 않는다 */
export function summon(
  rt: CombatRuntime,
  team: Team,
  defId: string,
  near: ArenaHex,
  opts: { star?: StarLevel; base?: UnitSpec["base"]; items?: string[]; maxRadius?: number } = {},
): RuntimeUnit | null {
  const def = getChampionDef(defId);
  const hex = findFreeHex(rt, team, near, opts.maxRadius ?? 6);
  if (!def || !hex) return null;
  rt.seq += 1;
  const u = makeUnit({
    uid: `${team}_sm_${rt.seq}`,
    def,
    team,
    star: opts.star ?? 1,
    items: opts.items ?? [],
    hex,
    isSummon: true,
    base: opts.base,
  });
  if (rt.overtime) u.overtimeAsPct = 180;
  addUnitToBattle(rt, u);
  vfxOn(rt, "ring", u, 1, def.accentColor, 0.5);
  return u;
}

/** 전투 시작 전: 전열 가운데 */
const frontCenter = (team: Team): ArenaHex => (team === "ally" ? { row: 4, col: 3 } : { row: 3, col: 3 });

/** 락(3): 지옥의 우상. 락 챔피언의 별 등급 합계만큼 강해진다 */
export function summonIdol(rt: CombatRuntime, team: Team, bp: number, rockStars: number): RuntimeUnit | null {
  const row = atBreakpoint(INFERNAL_IDOL, bp);
  if (!row) return null;
  const idol = summon(rt, team, SUMMON_IDOL, frontCenter(team), {
    base: {
      hp: Math.round(350 * (1 + 0.35 * rockStars)),
      ad: row.ad * (1 + 0.1 * rockStars),
    },
  });
  if (!idol) return null;
  addStats(idol, { ap: 10 * rockStars });
  idol.invulnTimer = 1;
  if (row.blast <= 0) {
    idol.noMana = true;
    idol.maxMana = 0;
  }
  attach(idol, {
    attack: (r, u, t) => {
      if (u.attackCount % 3 !== 0) return;
      beam(r, u, t, "#f97316");
      for (const e of foesInLine(r, u, t, 3)) skillHit(r, u, e, row.slam * (u.ap / 100));
      healUnit(r, u, row.slamHeal * (u.ap / 100));
    },
  });
  return idol;
}

/** 우상의 스킬: 가장 많은 적을 꿰뚫는 폭발. 적 하나마다 피해가 40% 줄어든다 */
export function castIdol(rt: CombatRuntime, u: RuntimeUnit): void {
  const row = atBreakpoint(INFERNAL_IDOL, rt.teams[u.team].bp("Rock"));
  const t = bestLineTarget(rt, u);
  if (!row || !t) return;
  beam(rt, u, t, "#f97316");
  foesInLine(rt, u, t).forEach((e, i) => skillHit(rt, u, e, row.blast * (u.ap / 100) * 0.6 ** i));
  healUnit(rt, u, row.blastHeal * (u.ap / 100));
}

/** 펜타킬: 처형한 적의 자리에서 구울(또는 강철의 여인)이 일어난다 */
export function raiseGhoul(rt: CombatRuntime, team: Team, at: ArenaHex, maiden: boolean): RuntimeUnit | null {
  const i = stageIdx(rt);
  const u = summon(rt, team, maiden ? SUMMON_MAIDEN : SUMMON_GHOUL, at, {
    base: maiden ? { hp: IRON_MAIDEN_HP[i], ad: 140 } : { hp: GHOUL.hp[i], ad: GHOUL.ad[i] },
  });
  if (!u) return null;
  if (maiden) addStats(u, { asPct: 30 });
  else addTimed(u, "ghoulRush", { asPct: 300 }, 4, { decay: true });
  addFloatingText(rt, u, maiden ? "강철의 여인!" : "구울!", "#ef4444", true);
  return u;
}

/** 즈롯 차원문. 생물의 능력치는 공개된 값이 없어 스테이지에 맞춘 추정치다 */
export function summonVoid(rt: CombatRuntime, holder: RuntimeUnit): void {
  const front: ArenaHex = { row: holder.team === "ally" ? 4 : 3, col: holder.col };
  const u = summon(rt, holder.team, SUMMON_VOID, front, {
    base: { hp: Math.round(byStage(rt, 1000, 3200)), ad: Math.round(byStage(rt, 60, 130)) },
  });
  if (u) addFloatingText(rt, u, "공허 생물!", "#a855f7", true);
}

/** 불멸로 남을 무대: 쓰러진 아군이 조각상이 되고, 조각상이 쓰러지면 주변을 매료시킨다 */
export function raiseStatue(rt: CombatRuntime, victim: RuntimeUnit): void {
  const at: ArenaHex = { row: victim.row, col: victim.col };
  const statue = summon(rt, victim.team, SUMMON_STATUE, at, {
    base: { hp: Math.round(victim.maxHp * 0.35) },
    maxRadius: 1,
  });
  if (!statue) return;
  statue.isDummy = true;
  attach(statue, {
    death: (r, v) => {
      for (const e of foesWithin(r, v, v, 1)) charm(r, e, 4, v);
    },
  });
}

/** 보이 밴드: 라칸 분신 2/2/9명. 체력 50%, 피해 30%, 완성·찬란한 아이템과 상징을 복제 */
export function summonRakanClones(rt: CombatRuntime, rakan: RuntimeUnit): void {
  const count = [2, 2, 9][rakan.starIdx];
  const copyable = rakan.items.filter((id) => {
    const cat = getItemDef(id)?.category;
    return cat === "item" || cat === "radiant" || cat === "emblem";
  });
  for (let i = 0; i < count; i++) {
    const clone = summon(rt, rakan.team, rakan.defId, { row: rakan.spawnRow, col: rakan.spawnCol }, {
      star: rakan.star,
      items: copyable,
    });
    if (!clone) return;
    clone.mem.rakanClone = 1;
    clone.damageMult = 0.3;
    for (const t of rakan.traitsEn) clone.traitsEn.add(t);
    applyItems(rt, clone);
    clone.mem.cloneHpPct = 0.5;
  }
}

/** 분신의 최대 체력은 본체의 절반이다(모든 효과를 적용한 뒤에 맞춘다) */
export function settleCloneHp(rt: CombatRuntime, rakan: RuntimeUnit): void {
  for (const c of rt.internalUnits) {
    if (!c.mem.cloneHpPct || c.team !== rakan.team) continue;
    addStats(c, { hp: (rakan.maxHp * 0.5) / (1 + c.totals.hpPct / 100) - c.baseHp - c.totals.hp });
    c.hp = c.maxHp;
  }
}

