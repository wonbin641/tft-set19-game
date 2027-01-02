import type { DamageType } from "../types";
import { hexKey } from "../hex";
import { sfx } from "../sound";
import { addFloatingText, vfxOn } from "./fx";
import { refresh } from "./stats";
import type { CombatRuntime, Hit, HitOptions, RuntimeUnit } from "./types";
import { NO_LIMIT, TAKEDOWN_WINDOW } from "./types";

const TYPE_COLOR: Record<DamageType, string> = {
  physical: "#fb923c",
  magic: "#38bdf8",
  true: "#f8fafc",
};

export function bumpCounter(rt: CombatRuntime, u: RuntimeUnit, key: string, amount: number): void {
  const c = rt.teams[u.team].report.counters;
  c[key] = (c[key] ?? 0) + amount;
}

/** 전투가 끝나도 남는 성장치를 기물에 더한다 */
export function addGrowth(rt: CombatRuntime, u: RuntimeUnit, key: string, amount: number): void {
  if (!u.ownedUid) return;
  const g = (rt.teams[u.team].report.growth[u.ownedUid] ??= {});
  g[key] = (g[key] ?? 0) + amount;
  u.growth[key] = (u.growth[key] ?? 0) + amount;
}

export function schedule(
  rt: CombatRuntime,
  delay: number,
  run: (rt: CombatRuntime) => void,
): void {
  rt.tasks.push({ at: rt.elapsed + Math.max(0, delay), run });
}

/** 시전자가 살아 있는 동안만 이어지는 예약 동작 */
export function scheduleFor(
  rt: CombatRuntime,
  u: RuntimeUnit,
  delay: number,
  run: (rt: CombatRuntime) => void,
): void {
  schedule(rt, delay, (r) => {
    if (u.alive) run(r);
  });
}

// ---------------------------------------------------------------- 보호막·회복

export function syncShield(u: RuntimeUnit): void {
  let sum = 0;
  for (const s of u.shields) sum += s.amount;
  u.shield = Math.round(sum);
}

export function addShield(
  rt: CombatRuntime,
  target: RuntimeUnit,
  rawAmount: number,
  seconds: number,
  source: RuntimeUnit = target,
  opts: { fading?: boolean } = {},
): void {
  if (!target.alive || rawAmount <= 0) return;
  const amount =
    rawAmount * (1 + source.healPower / 100) * (1 + target.healTaken / 100);
  target.shields.push({
    amount,
    remaining: seconds,
    decayPerSec: opts.fading && seconds !== NO_LIMIT ? amount / Math.max(0.1, seconds) : 0,
  });
  syncShield(target);
  for (const fn of target.hooks.shielded) fn(rt, target, amount);
  vfxOn(rt, "shield", target, 0.8, "#93c5fd", 0.4);
}

export function tickShields(u: RuntimeUnit, dt: number): void {
  if (u.shields.length === 0) return;
  let changed = false;
  for (const s of u.shields) {
    if (s.remaining !== NO_LIMIT) {
      s.remaining -= dt;
      if (s.decayPerSec > 0) s.amount = Math.max(0, s.amount - s.decayPerSec * dt);
      changed = true;
    }
  }
  if (!changed) return;
  if (u.shields.some((s) => s.remaining <= 1e-9 || s.amount <= 0)) {
    u.shields = u.shields.filter((s) => s.remaining > 1e-9 && s.amount > 0);
  }
  syncShield(u);
}

export function healUnit(
  rt: CombatRuntime,
  unit: RuntimeUnit,
  rawAmount: number,
  source: RuntimeUnit = unit,
): number {
  if (!unit.alive || rawAmount <= 0) return 0;
  let mult = (1 + source.healPower / 100) * (1 + unit.healTaken / 100);
  if (unit.woundTimer > 0) mult *= 0.67;
  if (rt.overtime) mult *= 0.35;
  const amount = rawAmount * mult;
  const gained = Math.min(unit.maxHp - unit.hp, amount);
  const over = amount - Math.max(0, gained);
  if (gained > 0) {
    unit.hp += gained;
    unit.healReceived += gained;
    source.healingDone += gained;
    bumpCounter(rt, source, "healed", gained);
    if (source.traitsEn.has("Heartsteel")) bumpCounter(rt, source, "heartsteelHealed", gained);
    if (gained >= 80) addFloatingText(rt, unit, `+${Math.round(gained)}`, "#4ade80");
  }
  // 초과 회복을 보호막으로 바꾸는 효과(천상의 축복)
  if (over > 1 && unit.mem.overhealCap) {
    const used = unit.mem.overhealUsed ?? 0;
    const part = Math.min(over, unit.mem.overhealCap - unit.shield, unit.mem.overhealCap);
    if (part > 0) {
      unit.mem.overhealUsed = used + part;
      unit.shields.push({ amount: part, remaining: NO_LIMIT, decayPerSec: 0 });
      syncShield(unit);
    }
  }
  return Math.max(0, gained);
}

export function gainMana(rt: CombatRuntime, u: RuntimeUnit, amount: number): void {
  if (!u.alive || amount <= 0 || u.maxMana <= 0 || u.isAttackStackMana || u.isTimerMana) return;
  if (u.manaLock > 0) return;
  u.mana = Math.min(u.maxMana, u.mana + amount * (1 + u.manaGain / 100));
}

// ---------------------------------------------------------------- 상태 이상

export function isCcImmune(u: RuntimeUnit): boolean {
  return u.ccImmuneTimer > 0 || u.invulnTimer > 0;
}

/** 기절(공중에 띄움 포함) */
export function stun(
  rt: CombatRuntime,
  target: RuntimeUnit,
  seconds: number,
  source: RuntimeUnit | null = null,
  kind: "stun" | "airborne" = "stun",
): boolean {
  if (!target.alive || seconds <= 0 || isCcImmune(target)) return false;
  if (kind === "stun" && target.mem.stunImmune) return false;
  // 연장전에는 군중 제어 시간이 줄어든다
  const dur = rt.overtime ? seconds * 0.34 : seconds;
  target.stunTimer = Math.max(target.stunTimer, dur);
  if (source) for (const fn of source.hooks.stunned) fn(rt, source, target);
  return true;
}

/** 매료. 매료 시간은 클래식 특성의 피해 증폭으로 이어진다 */
export function charm(
  rt: CombatRuntime,
  target: RuntimeUnit,
  seconds: number,
  source: RuntimeUnit,
): void {
  if (!target.alive || seconds <= 0) return;
  const added = Math.max(0, seconds - target.charmTimer);
  target.charmTimer = Math.max(target.charmTimer, seconds);
  bumpCounter(rt, source, "charmSeconds", added);
}

export function burn(
  rt: CombatRuntime,
  target: RuntimeUnit,
  seconds: number,
  source: RuntimeUnit | null,
  pct = 1,
  wound = true,
): void {
  if (!target.alive || target.immuneDots) return;
  if (target.burnTimer <= 0) target.burnTick = 1;
  if (pct >= target.burnPct || target.burnTimer <= 0) {
    target.burnPct = pct;
    target.burnSource = source;
  }
  target.burnTimer = Math.max(target.burnTimer, seconds);
  if (wound) target.woundTimer = Math.max(target.woundTimer, seconds);
}

export function sunder(target: RuntimeUnit, pct: number, seconds: number): void {
  if (target.sunderTimer <= 0 || pct >= target.sunderPct) target.sunderPct = pct;
  target.sunderTimer = Math.max(target.sunderTimer, seconds);
}

export function shred(target: RuntimeUnit, pct: number, seconds: number): void {
  if (target.shredTimer <= 0 || pct >= target.shredPct) target.shredPct = pct;
  target.shredTimer = Math.max(target.shredTimer, seconds);
}

export function slow(target: RuntimeUnit, pct: number, seconds: number): void {
  if (!target.alive || target.immuneDots || isCcImmune(target)) return;
  if (target.slowTimer <= 0 || pct >= target.slowPct) target.slowPct = pct;
  target.slowTimer = Math.max(target.slowTimer, seconds);
  refresh(target);
}

export function weaken(target: RuntimeUnit, pct: number, seconds: number): void {
  if (target.weakenTimer <= 0 || pct >= target.weakenPct) target.weakenPct = pct;
  target.weakenTimer = Math.max(target.weakenTimer, seconds);
}

export function makeVulnerable(target: RuntimeUnit, pct: number, seconds: number): void {
  if (target.vulnTimer <= 0 || pct >= target.vulnPct) target.vulnPct = pct;
  target.vulnTimer = Math.max(target.vulnTimer, seconds);
}

export function taunt(target: RuntimeUnit, by: RuntimeUnit, seconds: number): void {
  if (!target.alive || isCcImmune(target)) return;
  target.tauntBy = by.uid;
  target.tauntTimer = Math.max(target.tauntTimer, seconds);
  target.targetUid = by.uid;
}

/** 대상 지정 불가 */
export function makeUntargetable(rt: CombatRuntime, u: RuntimeUnit, seconds: number): void {
  u.stealthTimer = Math.max(u.stealthTimer, seconds);
  for (const e of rt.internalUnits) {
    if (e.targetUid === u.uid) e.targetUid = null;
  }
}

export function cleanse(u: RuntimeUnit): void {
  u.stunTimer = 0;
  u.burnTimer = 0;
  u.woundTimer = 0;
  u.sunderTimer = 0;
  u.shredTimer = 0;
  u.charmTimer = 0;
  u.slowTimer = 0;
  u.weakenTimer = 0;
  u.vulnTimer = 0;
  u.tauntTimer = 0;
  refresh(u);
}

// ---------------------------------------------------------------- 피해

/**
 * 모든 피해는 이 함수를 지난다(기본 공격, 스킬, 화상, 체력 소모까지).
 * 실제로 줄어든 체력과 보호막의 합을 돌려준다.
 */
export function dealDamage(
  rt: CombatRuntime,
  attacker: RuntimeUnit | null,
  defender: RuntimeUnit,
  raw: number,
  type: DamageType,
  opts: HitOptions = {},
): number {
  if (!defender.alive || raw <= 0 || defender.invulnTimer > 0) return 0;

  let dmg = raw;
  let isCrit = false;

  if (!opts.flat) {
    if (attacker) {
      let amp = attacker.damageAmp + (opts.bonusAmp ?? 0);
      for (const fn of attacker.hooks.outAmp) amp += fn(rt, attacker, defender, opts, type);
      dmg *= Math.max(0, 1 + amp / 100) * attacker.damageMult;
      // 매료된 적의 피해 감소는 클래식(2)의 효과다
      if (attacker.charmTimer > 0 && rt.teams[defender.team].bp("Classical") >= 2) dmg *= 0.9;
      if (attacker.weakenTimer > 0) dmg *= 1 - attacker.weakenPct / 100;

      const canCrit = opts.crit ?? (opts.basic ? true : opts.skill ? attacker.skillPrecision : false);
      if (canCrit && rt.rng() * 100 < attacker.critChance) {
        isCrit = true;
        dmg *= attacker.critDamage / 100;
        if (!rt.silent && !rt.muteAudio && Math.random() < 0.45) sfx.hit(true);
      }
    }
    if (rt.overtime) dmg *= 1.65;
    if (defender.vulnTimer > 0) dmg *= 1 + defender.vulnPct / 100;
    // 암살자: 지금 공격하는 대상이 아닌 적에게서 받는 피해 15% 감소
    if (
      defender.def.isAssassinOffTargetDr &&
      attacker &&
      defender.targetUid &&
      defender.targetUid !== attacker.uid
    ) {
      dmg *= 0.85;
    }
    for (const fn of defender.hooks.inMult) dmg *= fn(rt, defender, attacker, opts, type);

    const pen = 1 - (opts.ignoreResistPct ?? 0) / 100;
    if (type === "physical") {
      const cut = defender.sunderTimer > 0 ? 1 - defender.sunderPct / 100 : 1;
      dmg *= 100 / (100 + Math.max(0, defender.armor * cut * pen));
    } else if (type === "magic") {
      const cut = defender.shredTimer > 0 ? 1 - defender.shredPct / 100 : 1;
      dmg *= 100 / (100 + Math.max(0, defender.mr * cut * pen));
    }
    if (type !== "true") dmg *= 1 - defender.damageReduction / 100;
    if (defender.flatBlock) dmg = Math.max(1, dmg - defender.flatBlock(defender));
  }

  let finalDmg = Math.max(1, Math.round(dmg));
  const mitigated = Math.max(0, raw - finalDmg);
  if (mitigated > 0) {
    bumpCounter(rt, defender, "mitigated", mitigated);
    if (defender.traitsEn.has("Heartsteel")) bumpCounter(rt, defender, "heartsteelMitigated", mitigated);
  }

  // 아군 대신 받는 효과(제물 봇, 듀엣)
  const redirect = rt.teams[defender.team].redirect;
  if (redirect && !opts.flat) {
    finalDmg = redirect(rt, defender, finalDmg, attacker);
    if (finalDmg <= 0) return 0;
  }

  if (attacker) {
    if (type === "physical") attacker.damageDealtPhysical += finalDmg;
    else if (type === "magic") attacker.damageDealtMagic += finalDmg;
    else attacker.damageDealtTrue += finalDmg;
    defender.damagers.set(attacker, rt.elapsed);
    bumpCounter(rt, attacker, type, finalDmg);
    bumpCounter(rt, attacker, "damage", finalDmg);
    if (attacker.traitsEn.has("Heartsteel")) bumpCounter(rt, attacker, `heartsteel_${type}`, finalDmg);
  }
  defender.damageTaken += finalDmg;
  bumpCounter(rt, defender, "damageTaken", finalDmg);

  // 탱커 역할군: 피해를 입으면 마나 회복
  if (defender.maxMana > 0 && defender.def.isTankManaOnHit && !opts.dot) {
    gainMana(rt, defender, Math.min(28, Math.max(3, finalDmg * 0.06)));
  }

  let remaining = finalDmg;
  if (defender.shields.length > 0) {
    // 먼저 끝나는 보호막부터 깎는다
    defender.shields.sort((a, b) => a.remaining - b.remaining);
    for (const s of defender.shields) {
      if (remaining <= 0) break;
      const used = Math.min(s.amount, remaining);
      s.amount -= used;
      remaining -= used;
      defender.shieldAbsorbed += used;
    }
    defender.shields = defender.shields.filter((s) => s.amount > 0.01);
    syncShield(defender);
  }

  let hpLoss = 0;
  let overkill = 0;
  if (remaining > 0) {
    hpLoss = Math.min(defender.hp, remaining);
    overkill = remaining - hpLoss;
    defender.hp -= remaining;
  }

  if (finalDmg >= 45 || isCrit) {
    addFloatingText(
      rt,
      defender,
      `${finalDmg}${isCrit ? "!" : ""}`,
      isCrit ? "#fde047" : TYPE_COLOR[type],
      isCrit,
    );
  }

  const hit: Hit = {
    type,
    amount: finalDmg,
    raw,
    crit: isCrit,
    basic: Boolean(opts.basic),
    skill: Boolean(opts.skill),
    dot: Boolean(opts.dot),
    proc: Boolean(opts.proc),
    killed: false,
    overkill: 0,
  };

  if (defender.hp > 0) checkThresholds(rt, defender);
  if (defender.hp <= 0) tryKill(rt, defender, attacker);
  hit.killed = !defender.alive;
  hit.overkill = hit.killed ? overkill : 0;
  rt.lastOverkill = hit.overkill;

  if (attacker && attacker.omnivamp > 0 && !opts.dot) {
    healUnit(rt, attacker, (finalDmg * attacker.omnivamp) / 100, attacker);
  }
  if (attacker) {
    for (const fn of attacker.hooks.dealt) fn(rt, attacker, defender, hit);
    for (const fn of rt.teams[attacker.team].onAllyDealt) fn(rt, attacker, defender, hit);
  }
  if (defender.alive) {
    for (const fn of defender.hooks.taken) fn(rt, defender, attacker, hit);
  }
  return finalDmg - remaining + hpLoss;
}

/** 피해가 아닌 체력 감소(올라프의 라그나로크). 보호막과 내구력을 무시한다. */
export function loseHp(rt: CombatRuntime, u: RuntimeUnit, amount: number): void {
  if (!u.alive || amount <= 0) return;
  u.hp -= amount;
  if (u.hp > 0) checkThresholds(rt, u);
  if (u.hp <= 0) tryKill(rt, u, null);
}

function checkThresholds(rt: CombatRuntime, u: RuntimeUnit): void {
  const list = u.hooks.below;
  if (list.length === 0) return;
  const ratio = u.hp / u.maxHp;
  for (const b of list) {
    if (b.done || ratio > b.ratio) continue;
    b.done = true;
    b.run(rt, u);
  }
}

/** 체력 기준 처형. 전투 기록에는 실제로 깎은 체력만 남긴다. */
export function execute(rt: CombatRuntime, by: RuntimeUnit, victim: RuntimeUnit): boolean {
  if (!victim.alive || victim.invulnTimer > 0) return false;
  const left = Math.max(1, Math.round(victim.hp));
  by.damageDealtTrue += left;
  bumpCounter(rt, by, "true", left);
  victim.damagers.set(by, rt.elapsed);
  victim.shields = [];
  syncShield(victim);
  victim.hp = 0;
  addFloatingText(rt, victim, "처형!", "#fde047", true);
  tryKill(rt, victim, by);
  return !victim.alive;
}

function tryKill(rt: CombatRuntime, victim: RuntimeUnit, killer: RuntimeUnit | null): void {
  for (const fn of victim.hooks.lethal) {
    if (fn(rt, victim, killer)) {
      if (victim.hp <= 0) victim.hp = 1;
      return;
    }
  }
  killUnit(rt, victim, killer);
}

/** 모든 사망은 이 함수를 지난다 */
export function killUnit(rt: CombatRuntime, victim: RuntimeUnit, killer: RuntimeUnit | null): void {
  if (!victim.alive) return;
  victim.hp = 0;
  victim.alive = false;
  victim.shield = 0;
  victim.shields = [];
  const key = hexKey(victim.row, victim.col);
  if (rt.occupied.get(key) === victim) rt.occupied.delete(key);

  // 마지막 피해를 준 적이 없으면(소모·화상) 최근에 피해를 준 적에게 처치를 준다
  let credit = killer;
  if (!credit) {
    let latest = -1;
    for (const [u, at] of victim.damagers) {
      if (rt.elapsed - at <= TAKEDOWN_WINDOW && at > latest) {
        latest = at;
        credit = u;
      }
    }
  }
  vfxOn(rt, "blast", victim, 0.75, "#f43f5e", 0.38);

  if (credit && credit.team !== victim.team) {
    credit.kills += 1;
    bumpCounter(rt, credit, "kills", 1);
    const rep = rt.teams[credit.team].report;
    if (!rep.firstKillDefId && !victim.isSummon && !victim.isMonster) rep.firstKillDefId = victim.defId;
  }

  for (const fn of victim.hooks.death) fn(rt, victim, credit);

  const helpers = new Set<RuntimeUnit>();
  for (const [u, at] of victim.damagers) {
    if (u.alive && u.team !== victim.team && rt.elapsed - at <= TAKEDOWN_WINDOW) helpers.add(u);
  }
  if (credit && credit.alive && credit.team !== victim.team) helpers.add(credit);
  for (const u of helpers) {
    for (const fn of u.hooks.takedown) fn(rt, u, victim, u === credit);
  }

  const enemyTeam = rt.teams[victim.team === "ally" ? "enemy" : "ally"];
  for (const fn of enemyTeam.onEnemyDeath) fn(rt, victim, credit);
  for (const fn of rt.teams[victim.team].onAllyDeath) fn(rt, victim, credit);
}
