import { hexDistance } from "../hex";
import { sfx } from "../sound";
import {
  bumpCounter, dealDamage, gainMana, tickShields,
} from "./damage";
import { shootProjectile, vfxOn } from "./fx";
import {
  foesOf, nearestFoes, nextStep, ownFrameKey, relocate, selectTarget,
} from "./grid";
import { SUMMON_IDOL } from "../summons";
import { castIdol } from "./summons";
import { getSkillKit, type SkillKit } from "./skills";
import { monsterKit } from "./skills/monsters";
import { consumeAttackBuffs, refresh, tickTimed } from "./stats";
import {
  COMBAT_LIMIT, COMBAT_STEP, NO_LIMIT, OVERTIME_AT,
  type CombatRuntime, type RuntimeUnit, type Team, type TeamState,
} from "./types";

const EPS = 1e-6;
const MOVE_SECONDS = 0.28;
const MOVE_SECONDS_OVERTIME = 0.17;

const idolKit: SkillKit = { cast: (c) => castIdol(c.rt, c.u) };

/** 기물의 스킬. 몬스터와 소환물도 같은 길을 쓴다 */
export function kitOf(u: RuntimeUnit): SkillKit | undefined {
  if (u.isMonster) return monsterKit(u);
  if (u.defId === SUMMON_IDOL) return idolKit;
  return getSkillKit(u.defId, u.heroKit);
}

/** 상태 이상과 지속 효과의 남은 시간 */
function tickStatus(rt: CombatRuntime, u: RuntimeUnit, dt: number): void {
  const down = (v: number) => (v > EPS ? Math.max(0, v - dt) : 0);

  // 화상: 1초마다 한 번. 화면 주사율과 상관없이 초당 횟수가 같다
  if (u.burnTimer > 0) {
    u.burnTick -= dt;
    if (u.burnTick <= EPS) {
      u.burnTick += 1;
      dealDamage(rt, u.burnSource, u, (u.maxHp * u.burnPct) / 100, "true", { dot: true, flat: true, proc: true });
      if (!u.alive) return;
    }
    u.burnTimer = down(u.burnTimer);
  }
  u.woundTimer = down(u.woundTimer);
  u.sunderTimer = down(u.sunderTimer);
  u.shredTimer = down(u.shredTimer);
  u.charmTimer = down(u.charmTimer);
  u.weakenTimer = down(u.weakenTimer);
  u.vulnTimer = down(u.vulnTimer);
  u.stunTimer = down(u.stunTimer);
  u.stealthTimer = down(u.stealthTimer);
  u.ccImmuneTimer = down(u.ccImmuneTimer);
  u.invulnTimer = down(u.invulnTimer);
  u.untargetByAttackTimer = down(u.untargetByAttackTimer);
  u.manaLock = down(u.manaLock);
  if (u.slowTimer > 0) {
    u.slowTimer = down(u.slowTimer);
    if (u.slowTimer === 0) refresh(u);
  }
  if (u.tauntTimer > 0) {
    u.tauntTimer = down(u.tauntTimer);
    if (u.tauntTimer === 0) u.tauntBy = null;
  }
  tickTimed(u, dt);
  tickShields(u, dt);
}

function tickPeriodic(rt: CombatRuntime, u: RuntimeUnit, dt: number): void {
  for (const t of u.hooks.every) {
    t.left -= dt;
    if (t.left > EPS) continue;
    t.left += t.sec;
    t.run(rt, u);
    if (!u.alive) return;
  }
}

function tickTeam(rt: CombatRuntime, team: TeamState, dt: number): void {
  for (const t of team.every) {
    if (t.left === NO_LIMIT) continue;
    t.left -= dt;
    if (t.left > EPS) continue;
    t.left = t.sec === NO_LIMIT ? NO_LIMIT : t.left + t.sec;
    t.run(rt, team);
  }
}

function runTasks(rt: CombatRuntime): void {
  if (rt.tasks.length === 0) return;
  const now = rt.elapsed + EPS;
  const due = rt.tasks.filter((t) => t.at <= now);
  if (due.length === 0) return;
  rt.tasks = rt.tasks.filter((t) => t.at > now);
  due.sort((a, b) => a.at - b.at);
  for (const t of due) t.run(rt);
}

/** 이동 중인 기물의 화면 위치와 공격·시전 모션 */
function tickMotion(u: RuntimeUnit, dt: number): void {
  if (u.moveTimer > 0) {
    u.moveTimer = Math.max(0, u.moveTimer - dt);
    const k = 1 - u.moveTimer / u.moveDuration;
    u.renderX = u.moveFromX + (u.moveToX - u.moveFromX) * k;
    u.renderY = u.moveFromY + (u.moveToY - u.moveFromY) * k;
  }
  if (u.attackAnimProgress > 0) u.attackAnimProgress = Math.max(0, u.attackAnimProgress - dt * 4.2);
  if (u.castAnimProgress > 0) u.castAnimProgress = Math.max(0, u.castAnimProgress - dt * 2.5);
}

/** 스킬 사용 */
export function castSkill(rt: CombatRuntime, u: RuntimeUnit, t: RuntimeUnit): void {
  const kit = kitOf(u);
  const spent = u.isAttackStackMana || u.isTimerMana ? 0 : u.maxMana;
  u.castCount += 1;
  u.mana = 0;
  u.castAnimProgress = 1;
  if (!u.isAttackStackMana) {
    // 시전 동작 동안은 공격·이동을 멈추고 마나를 얻지 않는다
    const lock = Math.max(0.1, kit?.lock ?? u.def.castSeconds ?? 0.45);
    u.castLock = lock;
    u.manaLock = lock;
  }
  if (spent > 0) bumpCounter(rt, u, "manaSpent", spent);
  bumpCounter(rt, u, "casts", 1);
  if (u.traitsEn.has("Hyperpop")) bumpCounter(rt, u, "hyperpopCasts", 1);
  if (!rt.silent && !rt.muteAudio && Math.random() < 0.35) sfx.skillCast();
  vfxOn(rt, "ring", u, 0.95, u.def.skill.color, 0.4);
  kit?.cast?.({ rt, u, t, s: u.starIdx, n: u.castCount });
  for (const fn of u.hooks.cast) fn(rt, u, t.alive ? t : null, spent);
  for (const fn of rt.teams[u.team].onAllyCast) fn(rt, u, spent);
}

/** 기본 공격 1회 */
function attackOnce(rt: CombatRuntime, u: RuntimeUnit, t: RuntimeUnit): void {
  u.attackCount += 1;
  u.attackAnimProgress = 1;
  bumpCounter(rt, u, "attacks", 1);
  if (u.traitsEn.has("Swiftstriker")) bumpCounter(rt, u, "swiftAttacks", 1);
  if (u.range > 1) shootProjectile(rt, u, t, u.def.accentColor, u.def.skill.damageType === "physical" ? "arrow" : "note");

  if (u.isAttackStackMana) u.mana = Math.min(u.maxMana, u.mana + 1);
  else if (!u.noMana) gainMana(rt, u, u.manaPerAttack);

  if (u.isAttackStackMana && u.mana >= u.maxMana) {
    // 나르·진: 정해진 횟수째 기본 공격이 스킬로 바뀐다
    castSkill(rt, u, t);
  } else if (u.empowered && u.empowered.left > 0) {
    const e = u.empowered;
    e.left -= 1;
    e.run(rt, u, t);
    if (e.left <= 0 && u.empowered === e) u.empowered = null;
  } else if (u.attackOverride) {
    u.attackOverride(rt, u, t);
  } else {
    dealDamage(rt, u, t, u.ad, "physical", { basic: true });
  }
  u.empoweredAttacks = u.empowered?.left ?? 0;
  if (!u.alive) return;
  for (const fn of u.hooks.attack) fn(rt, u, t);
  for (const fn of rt.teams[u.team].onAllyAttack) fn(rt, u, t);
  consumeAttackBuffs(u);
}

function moveToward(rt: CombatRuntime, u: RuntimeUnit, t: RuntimeUnit): void {
  if (rt.elapsed < (u.mem.pathRetryAt ?? 0)) return;
  const next = nextStep(rt, u, t, u.range);
  if (!next) {
    // 길이 막혔으면 잠깐 뒤에 다시 찾는다
    u.mem.pathRetryAt = rt.elapsed + 0.1;
    u.targetUid = null;
    return;
  }
  const sec = (rt.overtime ? MOVE_SECONDS_OVERTIME : MOVE_SECONDS) * (u.mem.swift ? 0.7 : 1);
  relocate(rt, u, next, sec);
}

function act(rt: CombatRuntime, u: RuntimeUnit, dt: number): void {
  if (!u.alive || u.isDummy || u.mem.idle) return;
  if (u.castLock > 0) {
    u.castLock = Math.max(0, u.castLock - dt);
    return;
  }
  if (u.stunTimer > 0) return;
  if (u.manaRegen > 0) gainMana(rt, u, u.manaRegen * dt);
  if (u.isTimerMana) u.mana = Math.min(u.maxMana, u.mana + dt);
  if (u.moveTimer > 0) return;

  let t = selectTarget(rt, u);
  if (!t) return;
  const canCast = !u.noMana && !u.isAttackStackMana && u.maxMana > 0 && u.mana >= u.maxMana - EPS;

  // 제자리에서 스킬만 쓰는 기물(소나)
  if (u.noBasicAttack) {
    u.targetUid = t.uid;
    if (canCast) castSkill(rt, u, t);
    return;
  }

  if (hexDistance(u, t) > u.range && u.tauntTimer <= 0) {
    // 대상이 사거리 밖으로 나갔으면 사거리 안의 다른 적을 먼저 친다
    const near = nearestFoes(rt, u, 6).find((e) => e.untargetByAttackTimer <= 0 && hexDistance(u, e) <= u.range);
    if (near) t = near;
  }
  u.targetUid = t.uid;
  u.facingLeft = t.renderX < u.renderX - 0.01 ? true : t.renderX > u.renderX + 0.01 ? false : u.facingLeft;

  if (hexDistance(u, t) > u.range) {
    u.attackProgress = Math.min(1, u.attackProgress + dt * u.attackSpeed);
    moveToward(rt, u, t);
    return;
  }

  if (canCast) {
    castSkill(rt, u, t);
    return;
  }

  // 공격 준비도는 남는 만큼 다음 공격으로 넘긴다. 프레임 간격 때문에 공격을 잃지 않는다
  u.attackProgress += dt * u.attackSpeed;
  if (u.attackProgress < 1 - EPS) return;
  u.attackProgress -= 1;
  attackOnce(rt, u, t);
}

/** 두 팀이 번갈아 행동하도록 섞은 순서. 누가 먼저인지는 간격마다 동전으로 정한다 */
function buildOrder(rt: CombatRuntime): void {
  if (!rt.orderDirty) return;
  rt.orderDirty = false;
  const side = (team: Team) =>
    rt.internalUnits
      .filter((u) => u.team === team)
      .sort((a, b) =>
        ownFrameKey(team, { row: a.spawnRow, col: a.spawnCol }) - ownFrameKey(team, { row: b.spawnRow, col: b.spawnCol }));
  const a = side("ally");
  const b = side("enemy");
  const out: RuntimeUnit[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i]) out.push(a[i]);
    if (b[i]) out.push(b[i]);
  }
  rt.order = out;
}

function startOvertime(rt: CombatRuntime): void {
  rt.overtime = true;
  for (const u of rt.internalUnits) {
    u.overtimeAsPct = 180;
    refresh(u);
  }
}

function checkFinish(rt: CombatRuntime): void {
  const ally = foesOf(rt, "enemy").length;
  const enemy = foesOf(rt, "ally").length;
  if (ally > 0 && enemy > 0 && rt.elapsed < COMBAT_LIMIT - EPS) return;
  rt.finished = true;
  rt.winner = ally > 0 && enemy === 0 ? "ally" : enemy > 0 && ally === 0 ? "enemy" : "draw";
  for (const u of rt.internalUnits) {
    if (u.team === rt.winner && !u.isSummon) for (const fn of u.hooks.won) fn(rt, u);
  }
}

/** 전투를 정확히 한 간격(1/60초) 진행한다 */
export function fixedStep(rt: CombatRuntime): void {
  if (rt.finished) return;
  const dt = COMBAT_STEP;
  buildOrder(rt);
  // 같은 순간에 일어나는 일의 순서가 한쪽 팀에 유리하지 않게 한다
  const flip = rt.rng() < 0.5;
  const teams: TeamState[] = flip ? [rt.teams.enemy, rt.teams.ally] : [rt.teams.ally, rt.teams.enemy];
  const order = flip ? pairSwapped(rt.order) : rt.order;

  if (!rt.startedHooks) {
    rt.startedHooks = true;
    for (const u of order) for (const fn of u.hooks.start) fn(rt, u);
  }

  rt.elapsed += dt;
  if (!rt.overtime && rt.elapsed >= OVERTIME_AT - EPS) startOvertime(rt);

  runTasks(rt);
  for (const t of teams) tickTeam(rt, t, dt);
  for (const u of order) {
    if (!u.alive) continue;
    tickStatus(rt, u, dt);
    if (!u.alive) continue;
    tickMotion(u, dt);
    tickPeriodic(rt, u, dt);
  }
  for (const u of order) act(rt, u, dt);
  checkFinish(rt);
}

/** [아군1, 적1, 아군2, 적2, …] 를 [적1, 아군1, 적2, 아군2, …] 로 */
function pairSwapped(order: RuntimeUnit[]): RuntimeUnit[] {
  const out: RuntimeUnit[] = [];
  for (let i = 0; i < order.length; ) {
    const a = order[i];
    const b = order[i + 1];
    if (b && a.team !== b.team) {
      out.push(b, a);
      i += 2;
    } else {
      out.push(a);
      i += 1;
    }
  }
  return out;
}
