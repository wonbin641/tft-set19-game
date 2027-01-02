import type { RuntimeUnit, StatBlock, StatTotals, TimedStat } from "./types";
import { NO_LIMIT } from "./types";

export const AS_MIN = 0.2;
export const AS_MAX = 5.0;

export function emptyTotals(): StatTotals {
  return {
    hp: 0,
    hpPct: 0,
    adPct: 0,
    ap: 0,
    armor: 0,
    mr: 0,
    asPct: 0,
    crit: 0,
    critDmg: 0,
    omnivamp: 0,
    amp: 0,
    manaRegen: 0,
    healPower: 0,
    healTaken: 0,
    range: 0,
    adGain: 0,
    apGain: 0,
    manaGain: 0,
    precision: 0,
    drKeep: 1,
  };
}

function mergeInto(t: StatTotals, s: StatBlock, scale = 1): void {
  for (const k in s) {
    const key = k as keyof StatBlock;
    const v = s[key];
    if (!v) continue;
    if (key === "dr") t.drKeep *= 1 - Math.min(95, v * scale) / 100;
    else t[key] += v * scale;
  }
}

/** 전투가 끝날 때까지 남는 능력치를 더한다 */
export function addStats(u: RuntimeUnit, stats: StatBlock): void {
  mergeInto(u.totals, stats);
  refresh(u);
}

/**
 * 시간이 지나면 사라지는 능력치. 같은 key 로 다시 걸면 이전 효과를 대체한다.
 * attacks 를 주면 기본 공격을 그만큼 한 뒤에도 사라진다.
 */
export function addTimed(
  u: RuntimeUnit,
  key: string,
  stats: StatBlock,
  seconds: number,
  opts: { decay?: boolean; attacks?: number } = {},
): void {
  const entry: TimedStat = {
    key,
    stats,
    remaining: seconds,
    total: Math.max(0.001, seconds),
    decay: Boolean(opts.decay),
    attacksLeft: opts.attacks ?? null,
  };
  const idx = u.timed.findIndex((t) => t.key === key);
  if (idx >= 0) u.timed[idx] = entry;
  else u.timed.push(entry);
  refresh(u);
}

export function removeTimed(u: RuntimeUnit, key: string): void {
  const before = u.timed.length;
  u.timed = u.timed.filter((t) => t.key !== key);
  if (u.timed.length !== before) refresh(u);
}

/** 시간 효과를 dt 만큼 진행 */
export function tickTimed(u: RuntimeUnit, dt: number): void {
  if (u.timed.length === 0) return;
  let dirty = false;
  let expired = false;
  for (const t of u.timed) {
    if (t.remaining !== NO_LIMIT) {
      t.remaining -= dt;
      if (t.remaining <= 1e-9) expired = true;
    }
    if (t.decay) dirty = true;
  }
  if (expired) {
    u.timed = u.timed.filter((t) => t.remaining > 1e-9);
    dirty = true;
  }
  if (dirty) refresh(u);
}

/** 기본 공격 1회를 마쳐 "다음 공격 N회" 효과를 줄인다 */
export function consumeAttackBuffs(u: RuntimeUnit): void {
  let removed = false;
  for (const t of u.timed) {
    if (t.attacksLeft === null) continue;
    t.attacksLeft -= 1;
    if (t.attacksLeft <= 0) removed = true;
  }
  if (removed) {
    u.timed = u.timed.filter((t) => t.attacksLeft === null || t.attacksLeft > 0);
    refresh(u);
  }
}

/** 기본값 + 쌓인 효과로 현재 능력치를 다시 계산한다. 능력치를 직접 곱하거나 덮어쓰지 않는다. */
export function refresh(u: RuntimeUnit): void {
  let t = u.totals;
  if (u.timed.length > 0) {
    t = { ...u.totals };
    for (const b of u.timed) {
      mergeInto(t, b.stats, b.decay ? Math.max(0, b.remaining / b.total) : 1);
    }
  }

  const ownAsPct = t.asPct;
  const asPct = ownAsPct + u.overtimeAsPct;
  let adPct = t.adPct;
  // 진: 추가 공격 속도 1%당 공격력 0.8%. 공격 속도 자체는 고정된다.
  const isJhin = u.defId === "DA_Jhin19";
  if (isJhin) adPct += Math.max(0, asPct) * 0.8;

  u.ad = u.baseAd <= 0 ? 0 : Math.max(1, u.baseAd * (1 + (adPct * (1 + t.adGain / 100)) / 100));
  // 소나(프로듀서): 추가 공격력과 공격 속도 1%를 주문력 1로 바꾼다. 비율은 공개된 값이 없어 1:1로 정했다
  const isSona = u.defId === "DA_Sona19";
  const apBonus = t.ap + (isSona ? Math.max(0, adPct) * (1 + t.adGain / 100) + Math.max(0, asPct) : 0);
  u.ap = Math.max(0, 100 + (apBonus > 0 ? apBonus * (1 + t.apGain / 100) : apBonus));
  u.armor = Math.max(0, u.baseArmor + t.armor);
  u.mr = Math.max(0, u.baseMr + t.mr);

  const slow = u.slowTimer > 0 && !u.immuneDots ? 1 - u.slowPct / 100 : 1;
  const rawAs = isJhin
    ? u.baseAttackSpeed * (u.overtimeAsPct > 0 ? 1.35 : 1)
    : u.baseAttackSpeed * (isSona ? 1 : 1 + asPct / 100);
  u.attackSpeed =
    u.fixedAttackSpeed ?? Math.min(AS_MAX, Math.max(AS_MIN, rawAs * slow));
  u.bonusAsPct = ownAsPct;

  let crit = u.def.critChance + t.crit;
  const precisionExtra = Math.max(0, t.precision - 1) * 10;
  let critDamage = u.def.critDamage + t.critDmg + precisionExtra;
  if (crit > 100) {
    critDamage += (crit - 100) * 0.5;
    crit = 100;
  }
  u.critChance = crit;
  u.critDamage = critDamage;
  u.skillPrecision = t.precision > 0;
  u.omnivamp = t.omnivamp;
  u.damageAmp = t.amp;
  u.damageReduction = Math.round((1 - t.drKeep) * 1000) / 10;
  u.range = Math.max(1, Math.min(14, u.baseRange + t.range));
  u.manaRegen = t.manaRegen;
  u.healPower = t.healPower;
  u.healTaken = t.healTaken;
  u.manaGain = t.manaGain;

  const nextMax = Math.max(1, Math.round((u.baseHp + t.hp * u.hpGainMult) * (1 + t.hpPct / 100)));
  if (nextMax !== u.maxHp) {
    const diff = nextMax - u.maxHp;
    u.maxHp = nextMax;
    if (u.alive) {
      // 최대 체력이 늘면 그만큼 현재 체력도 늘고, 효과가 끝나 줄면 넘치는 만큼만 잘린다
      u.hp = diff > 0 ? u.hp + diff : Math.max(1, Math.min(u.hp, nextMax));
    }
  }
}
