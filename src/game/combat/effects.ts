import type { ItemStatsBonus } from "../types";
import type { CombatRuntime, EffectHooks, RuntimeUnit, StatBlock } from "./types";

/** 효과(아이템·특성·증강·스킬 지속 효과)를 기물에 붙인다 */
export function attach(u: RuntimeUnit, e: EffectHooks): void {
  if (e.start) u.hooks.start.push(e.start);
  if (e.every) u.hooks.every.push({ sec: e.every.sec, left: e.every.first ?? e.every.sec, run: e.every.run });
  if (e.attack) u.hooks.attack.push(e.attack);
  if (e.dealt) u.hooks.dealt.push(e.dealt);
  if (e.taken) u.hooks.taken.push(e.taken);
  if (e.outAmp) u.hooks.outAmp.push(e.outAmp);
  if (e.inMult) u.hooks.inMult.push(e.inMult);
  if (e.cast) u.hooks.cast.push(e.cast);
  if (e.takedown) u.hooks.takedown.push(e.takedown);
  if (e.lethal) u.hooks.lethal.push(e.lethal);
  if (e.death) u.hooks.death.push(e.death);
  if (e.shielded) u.hooks.shielded.push(e.shielded);
  if (e.stunned) u.hooks.stunned.push(e.stunned);
  if (e.won) u.hooks.won.push(e.won);
  if (e.below) u.hooks.below.push({ ratio: e.below.ratio, done: false, run: e.below.run });
}

export function emptyHooks(): RuntimeUnit["hooks"] {
  return {
    attack: [],
    dealt: [],
    taken: [],
    outAmp: [],
    inMult: [],
    cast: [],
    takedown: [],
    lethal: [],
    death: [],
    shielded: [],
    stunned: [],
    won: [],
    start: [],
    below: [],
    every: [],
  };
}

/** 아이템 정의의 능력치를 전투용 능력치로 바꾼다 */
export function itemStatsToBlock(s: ItemStatsBonus): StatBlock {
  return {
    hp: s.hp,
    hpPct: s.hpPct,
    adPct: s.adPct,
    ap: s.ap,
    armor: s.armor,
    mr: s.mr,
    asPct: s.attackSpeedPct,
    crit: s.critChance,
    critDmg: s.critDamage,
    omnivamp: s.omnivamp,
    amp: s.damageAmp,
    dr: s.damageReduction,
    range: s.rangeBonus,
    manaRegen: s.manaRegen,
    healPower: s.healShieldPower,
  };
}

/** 스테이지에 따라 커지는 수치: 스테이지 2 이하 = 처음 값, 6 이상 = 마지막 값 */
export function byStage(rt: CombatRuntime, from: number, to: number): number {
  const t = Math.min(1, Math.max(0, (rt.stage - 2) / 4));
  return from + (to - from) * t;
}
