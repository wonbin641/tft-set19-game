import type { ArenaHex, DamageType } from "../../types";
import { hexDistance } from "../../hex";
import { evalEntry192b, getUnit192bRecord } from "../../skills192b";
import {
  addShield,
  dealDamage,
  healUnit,
  scheduleFor,
} from "../damage";
import { shootProjectile, vfxOn } from "../fx";
import { alliesOf, hittableFoes, isTargetable, nearestFoes, sortByDistance } from "../grid";
import type { CombatRuntime, EffectHooks, HitOptions, RuntimeUnit } from "../types";

/** 스킬을 쓰는 순간의 정보 */
export interface Cast {
  rt: CombatRuntime;
  u: RuntimeUnit;
  /** 현재 대상. 쓰러지면 aim() 이 가장 가까운 적으로 바꾼다 */
  t: RuntimeUnit;
  /** 별 등급 - 1 */
  s: 0 | 1 | 2;
  /** 이번 전투에서 몇 번째 사용인지(1부터) */
  n: number;
}

export interface SkillKit {
  /** 지속 효과. 아이템·특성을 모두 적용한 뒤, 전투 시작 전에 한 번 부른다 */
  setup?: (rt: CombatRuntime, u: RuntimeUnit) => EffectHooks | EffectHooks[] | void;
  cast?: (c: Cast) => void;
  /** 시전 동작 시간(초). 데이터의 시간이 버프 지속 시간을 포함하는 챔피언만 적는다 */
  lock?: number;
}

/** 4성(K/DA 승천)의 스킬 수치 배율. 공개된 4성 수치가 대체로 3성의 1.7배다 */
const ASCENDED_SKILL_MULT = 1.7;

/** units-192b.json 의 i 번째 수치를 현재 능력치로 계산한다 */
export function val(u: RuntimeUnit, i: number, target?: RuntimeUnit): number {
  const rec = getUnit192bRecord(u.defId);
  const entry = rec?.skill[i];
  if (!entry) return 0;
  return (
    evalEntry192b(
      entry,
      {
        star: u.star,
        ad: u.ad,
        ap: u.ap,
        maxHp: u.maxHp,
        hp: u.hp,
        armor: u.armor,
        mr: u.mr,
        baseAd: Math.max(1, u.baseAd),
      },
      target?.maxHp,
    ) * (u.ascended ? ASCENDED_SKILL_MULT : 1)
  );
}

/** 공격력·주문력 계수가 붙는 임의 수치(영웅 증강 등 데이터 파일에 없는 것) */
export function scaled(u: RuntimeUnit, ad: number, ap = 0): number {
  return ad * (u.ad / Math.max(1, u.baseAd)) + ap * (u.ap / 100);
}

/** 데이터 파일에 없는 별 등급별 수치 */
export function byStar(u: RuntimeUnit, values: readonly [number, number, number]): number {
  return values[u.starIdx] * (u.ascended ? ASCENDED_SKILL_MULT : 1);
}

export function skillHit(
  rt: CombatRuntime,
  u: RuntimeUnit,
  target: RuntimeUnit,
  amount: number,
  type: DamageType = "magic",
  opts: HitOptions = {},
): number {
  return dealDamage(rt, u, target, amount, type, { skill: true, ...opts });
}

export function hit(
  c: Cast,
  target: RuntimeUnit,
  amount: number,
  type: DamageType = "magic",
  opts: HitOptions = {},
): number {
  return skillHit(c.rt, c.u, target, amount, type, opts);
}

/** 강화 기본 공격의 피해. 첫 발만 기본 공격으로 세어 공격 시 효과가 한 번만 걸린다 */
export function attackHit(
  rt: CombatRuntime,
  u: RuntimeUnit,
  target: RuntimeUnit,
  amount: number,
  type: DamageType,
  first = true,
): number {
  return dealDamage(rt, u, target, amount, type, { basic: first, skill: true, crit: true });
}

/** 지금 맞힐 대상. 기존 대상이 없어졌으면 가장 가까운 적 */
export function aim(c: Cast): RuntimeUnit | null {
  if (isTargetable(c.t)) return c.t;
  const next = nearestFoes(c.rt, c.u, 1)[0];
  if (!next) return null;
  c.t = next;
  return next;
}

/** delay 초 뒤 실행(시전자가 살아 있을 때만) */
export function after(c: Cast, delay: number, run: () => void): void {
  if (delay <= 0) run();
  else scheduleFor(c.rt, c.u, delay, run);
}

/** gap 초 간격으로 count 번 실행 */
export function repeat(c: Cast, count: number, gap: number, run: (i: number) => void, first = 0): void {
  for (let i = 0; i < count; i++) after(c, first + i * gap, () => run(i));
}

/** 앙코르: 감소된 위력으로 투사체 하나를 더 */
export function encore(c: Cast, delay: number, run: (power: number) => void): void {
  const power = c.u.encorePower;
  if (power <= 0) return;
  after(c, delay, () => run(power));
}

export function missile(c: Cast, to: RuntimeUnit, style: "orb" | "arrow" | "note" | "laser" | "feather" = "orb"): void {
  shootProjectile(c.rt, c.u, to, c.u.def.skill.color, style);
}

export function ring(c: Cast, on: RuntimeUnit, radius: number, kind: "ring" | "blast" | "slash" | "shield" | "heal" = "ring"): void {
  vfxOn(c.rt, kind, on, radius, c.u.def.skill.color, 0.45);
}

export function heal(c: Cast, amount: number, target: RuntimeUnit = c.u): void {
  healUnit(c.rt, target, amount, c.u);
}

export function shield(c: Cast, amount: number, seconds: number, target: RuntimeUnit = c.u): void {
  addShield(c.rt, target, amount, seconds, c.u);
}

/** 이번 전투에서 가장 큰 피해를 입힌 적 */
export function topDamageFoe(rt: CombatRuntime, u: RuntimeUnit): RuntimeUnit | null {
  let best: RuntimeUnit | null = null;
  let bestDmg = -1;
  for (const e of sortByDistance(u.team, u, hittableFoes(rt, u))) {
    const d = e.damageDealtPhysical + e.damageDealtMagic + e.damageDealtTrue;
    if (d > bestDmg) {
      bestDmg = d;
      best = e;
    }
  }
  return best;
}

/** 반경 안에서 가장 먼 적 */
export function farthestWithin(rt: CombatRuntime, u: RuntimeUnit, radius: number): RuntimeUnit | null {
  const list = sortByDistance(u.team, u, hittableFoes(rt, u).filter((e) => hexDistance(u, e) <= radius));
  return list[list.length - 1] ?? null;
}

export function lowestHpAlly(rt: CombatRuntime, u: RuntimeUnit, exceptSelf = false): RuntimeUnit | null {
  return (
    alliesOf(rt, u.team)
      .filter((a) => !a.isDummy && (!exceptSelf || a !== u))
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0] ?? null
  );
}

/** 공격·스킬로 피해를 가장 잘 낼 아군(아이템 수 → 별 → 비용) */
export function bestDamageAlly(rt: CombatRuntime, u: RuntimeUnit): RuntimeUnit {
  const list = alliesOf(rt, u.team).filter((a) => !a.isDummy && !a.isSummon && a !== u);
  const score = (a: RuntimeUnit) =>
    (a.def.role === "tank" ? 0 : 1000) + a.items.length * 100 + a.star * 20 + a.def.cost * 3 + a.attackSpeed;
  return list.sort((a, b) => score(b) - score(a))[0] ?? u;
}

/** 여러 발을 목록에 차례로 나눠 쏜다. 쓰러진 적은 건너뛴다 */
export function spread(
  c: Cast,
  count: number,
  gap: number,
  targets: () => RuntimeUnit[],
  run: (e: RuntimeUnit, i: number) => void,
): void {
  repeat(c, count, gap, (i) => {
    const live = targets().filter(isTargetable);
    if (live.length === 0) return;
    run(live[i % live.length], i);
  });
}

export function within(a: ArenaHex, b: ArenaHex, r: number): boolean {
  return hexDistance(a, b) <= r;
}
