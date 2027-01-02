import type { ArenaHex } from "../../types";
import { hexDistance, hexKey, hexToLogical } from "../../hex";
import { addShield, charm, execute, healUnit, makeUntargetable, makeVulnerable, scheduleFor, stun } from "../damage";
import { addFloatingText, addVfx, beam, vfxOn } from "../fx";
import {
  alliesOf, bestLineTarget, densestFoe, findFreeHex, foesInCone, foesInLine, foesWithin, hittableFoes,
  leapTo, nearestFoes, relocate, shove, sortByDistance,
} from "../grid";
import { addStats, addTimed } from "../stats";
import type { CombatRuntime, RuntimeUnit } from "../types";
import {
  aim, after, attackHit, encore, heal, hit, missile, repeat, ring, shield, skillHit, spread, val,
  type Cast, type SkillKit,
} from "./kit";

/** 아칼리(K/DA)의 페인트가 칠해진 칸(팀별) */
const paintKey = (h: ArenaHex) => `paint_${h.row}_${h.col}`;

function isPainted(u: RuntimeUnit, rt: CombatRuntime, e: RuntimeUnit): boolean {
  return Boolean(e.mem[`painted_${u.team}`]) || Boolean(rt.teams[u.team].mem[paintKey(e)]);
}

/** 티모의 입소문: 15초에 걸쳐 피해. 걸린 적이 쓰러지면 걸리지 않은 적에게 가서 폭발한다 */
function applyRumor(rt: CombatRuntime, u: RuntimeUnit, e: RuntimeUnit): void {
  const key = `rumor_${u.uid}`;
  const fresh = (e.mem[key] ?? 0) <= rt.elapsed;
  e.mem[key] = rt.elapsed + 15;
  if (!fresh) return;
  const tick = (r: CombatRuntime) => {
    if (!e.alive || (e.mem[key] ?? 0) < r.elapsed) return;
    skillHit(r, u, e, val(u, 0) / 15, "magic", { dot: true });
    scheduleFor(r, u, 1, tick);
  };
  scheduleFor(rt, u, 1, tick);
}

/** 누누의 디스코 볼: 대상 쪽으로 천천히 굴러가며 지나간 적을 친다 */
function rollDiscoBall(rt: CombatRuntime, u: RuntimeUnit, dt: number): void {
  const target = nearestFoes(rt, u, 1)[0];
  if (!target) return;
  const to = hexToLogical(target.row, target.col);
  const from = hexToLogical(u.row, u.col);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.max(0.01, Math.hypot(dx, dy));
  // 공이 누누 앞 한 칸에서 대상 쪽으로 굴러간다. 대상을 지나면 다시 누누 앞에서 시작한다
  u.mem.ballDist = (u.mem.ballDist ?? 1) + dt * (0.9 + 0.15 * u.castCount);
  if (u.mem.ballDist > len + 1.5) u.mem.ballDist = 1;
  const bx = from.x + (dx / len) * u.mem.ballDist;
  const by = from.y + (dy / len) * u.mem.ballDist;
  const size = 0.75 * (1 + [0.3, 0.3, 2][u.starIdx] * u.castCount * 0.5);
  const dmg = val(u, 0) * (1 + [0.3, 0.3, 2][u.starIdx] * u.castCount);
  addVfx(rt, "ring", bx, by, Math.min(3, size), u.def.skill.color, 0.3);
  for (const e of hittableFoes(rt, u)) {
    const p = hexToLogical(e.row, e.col);
    if (Math.hypot(p.x - bx, p.y - by) > Math.min(3, size)) continue;
    const key = `ball_${u.uid}`;
    if (rt.elapsed < (e.mem[key] ?? 0)) continue;
    e.mem[key] = rt.elapsed + 1;
    skillHit(rt, u, e, dmg);
  }
}

/** 리 신의 연계 동작: 0=용의 강타, 1=폭풍 회전, 2=천상의 주먹 */
function leeStep(c: Cast, step: number): void {
  const t = aim(c);
  if (!t) return;
  if (hexDistance(c.u, t) > 1) leapTo(c.rt, c.u, t);
  const center: ArenaHex = { row: t.row, col: t.col };
  const splash = (radius: number, pct: number, amount: number) => {
    for (const e of foesWithin(c.rt, c.u, center, radius)) {
      if (e !== t) hit(c, e, amount * pct, "physical");
    }
  };
  if (step === 0) {
    ring(c, t, 2.2, "slash");
    const dmg = val(c.u, 0);
    hit(c, t, dmg, "physical");
    splash(2, 0.4, dmg);
  } else if (step === 1) {
    ring(c, t, 1.4, "blast");
    const dmg = val(c.u, 1);
    stun(c.rt, t, [1, 1, 10][c.s], c.u, "airborne");
    hit(c, t, dmg, "physical");
    splash(1, 0.5, dmg);
  } else {
    ring(c, t, 1, "slash");
    const dmg = val(c.u, 2);
    const key = `lee_${c.u.uid}`;
    const marked = Boolean(t.mem[key]);
    hit(c, t, dmg, "physical");
    if (marked && t.alive) hit(c, t, dmg * 4, "true");
    t.mem[key] = 1;
  }
}

function pykeThreshold(u: RuntimeUnit): number {
  return Math.min(0.98, (8 + [2, 2, 85][u.starIdx] * (u.ap / 100)) / 100);
}

/** 파이크: 기준 아래의 적을 처형하고, 아니면 대상과 X자 범위를 벤다 */
function pykeStrike(rt: CombatRuntime, u: RuntimeUnit, t: RuntimeUnit): void {
  const back: ArenaHex = { row: u.row, col: u.col };
  if (hexDistance(u, t) > 1) leapTo(rt, u, t);
  vfxOn(rt, "slash", t, 1.3, u.def.skill.color, 0.4);
  const others = foesWithin(rt, u, t, 2).filter((e) => e !== t);
  skillHit(rt, u, t, val(u, 0), "physical");
  for (const e of others) skillHit(rt, u, e, val(u, 1), "physical");
  for (const e of [t, ...others]) {
    if (e.alive && !e.isDummy && e.hp / e.maxHp < pykeThreshold(u)) execute(rt, u, e);
  }
  if (!rt.occupied.has(hexKey(back.row, back.col))) relocate(rt, u, back, 0.2);
}

/** 문도: 최대 체력이 3000 이상이면 넘치는 기운(최대 체력 증가와 기본 공격 추가 피해) */
function mundoOverflow(u: RuntimeUnit): void {
  if (u.mem.mundoHp || u.maxHp < 3000) return;
  u.mem.mundoHp = 1;
  addStats(u, { hpPct: [25, 25, 300][u.starIdx] });
}

export const COST5: Record<string, SkillKit> = {
  // 아칼리(K/DA): 적과 지나간 칸에 페인트를 칠하고, 3번째마다 불을 붙인다
  DA_AkaliKDA19: {
    setup: () => ({
      every: {
        sec: 0.5,
        run: (rt, u) => {
          for (const e of hittableFoes(rt, u)) if (isPainted(u, rt, e)) makeVulnerable(e, 8, 0.75);
        },
      },
    }),
    cast: (c) => {
      const fresh = hittableFoes(c.rt, c.u).filter((e) => !isPainted(c.u, c.rt, e));
      let t = aim(c);
      let best = -1;
      for (const e of sortByDistance(c.u.team, c.u, hittableFoes(c.rt, c.u))) {
        const n = foesInLine(c.rt, c.u, e).filter((x) => fresh.includes(x)).length;
        if (n > best) {
          best = n;
          t = e;
        }
      }
      if (!t) return;
      const team = c.rt.teams[c.u.team].mem;
      const path = foesInLine(c.rt, c.u, t);
      const steps = hexDistance(c.u, t);
      const a = hexToLogical(c.u.row, c.u.col);
      const b = hexToLogical(t.row, t.col);
      for (let i = 0; i <= steps; i++) {
        const x = a.x + ((b.x - a.x) * i) / Math.max(1, steps);
        const y = a.y + ((b.y - a.y) * i) / Math.max(1, steps);
        const row = Math.round(y / 0.8660254);
        const col = Math.round(x - ((row & 1) === 1 ? 0.5 : 0));
        team[paintKey({ row, col })] = 1;
      }
      beam(c.rt, c.u, t, c.u.def.skill.color);
      for (const e of path) {
        hit(c, e, val(c.u, 0), "physical");
        e.mem[`painted_${c.u.team}`] = 1;
        makeVulnerable(e, 8, 60);
      }
      leapTo(c.rt, c.u, t, "behind");
      if (c.n % 3 !== 0) return;
      after(c, 0.25, () => {
        for (const e of hittableFoes(c.rt, c.u)) {
          if (!isPainted(c.u, c.rt, e)) continue;
          vfxOn(c.rt, "blast", e, 1, "#f472b6", 0.45);
          hit(c, e, val(c.u, 1), "physical");
        }
      });
    },
  },
  DA_Akali_TrueDamage19: {
    cast: (c) => {
      const t = aim(c);
      if (!t) return;
      addTimed(c.u, "akaliTd", { dr: 30 }, 1);
      c.u.untargetByAttackTimer = Math.max(c.u.untargetByAttackTimer, 1);
      const slash = val(c.u, 0) * (t.def.role === "tank" ? 1.5 : 1);
      repeat(c, 5, 0.1, () => {
        const e = aim(c);
        if (e) hit(c, e, slash / 5);
      });
      after(c, 0.6, () => {
        const e = aim(c);
        if (!e) return;
        leapTo(c.rt, c.u, e, "behind");
        const r = [2, 2, 8][c.s];
        const area = foesWithin(c.rt, c.u, e, r);
        vfxOn(c.rt, "blast", e, Math.min(4, r + 0.4), c.u.def.skill.color, 0.5);
        for (const x of area) hit(c, x, val(c.u, 1) / area.length);
      });
    },
  },
  // 아펠리오스: 공격 4회마다 투척 무기를 얻고 공격마다 그만큼 추가 피해
  DA_Aphelios19: {
    setup: () => ({
      start: (_rt, u) => {
        if (u.biasUpgraded) u.mem.chakrams = 5;
      },
      attack: (rt, u, t) => {
        const have = u.mem.chakrams ?? 0;
        if (u.attackCount % 4 === 0 && have < 15) {
          u.mem.chakrams = have + 1;
          if (have + 1 === 15) {
            addStats(u, { adPct: [30, 30, 500][u.starIdx], range: 14 });
            addFloatingText(rt, u, "투척 무기 15개!", "#fde047", true);
          }
        }
        const n = u.mem.chakrams ?? 0;
        if (n > 0 && t.alive) skillHit(rt, u, t, val(u, 0) * n, "physical", { crit: true });
      },
    }),
    cast: (c) => {
      addTimed(c.u, "aphelios", { asPct: 75 }, 4);
      const first = nearestFoes(c.rt, c.u, 3);
      for (const e of first) {
        missile(c, e, "laser");
        hit(c, e, val(c.u, 1), "physical");
      }
      // 탄환이 16개로 갈라져 그 뒤의 적을 관통한다
      spread(c, 16, 0.05, () => {
        const far = sortByDistance(c.u.team, c.u, hittableFoes(c.rt, c.u));
        return far.length > 3 ? far.slice(3).concat(far.slice(0, 3)) : far;
      }, (e) => hit(c, e, val(c.u, 2), "physical"));
    },
  },
  DA_DrMundo19: {
    setup: () => ({
      start: (_rt, u) => mundoOverflow(u),
      every: { sec: 0.5, run: (_rt, u) => mundoOverflow(u) },
      attack: (rt, u, t) => {
        if (u.mem.mundoHp) skillHit(rt, u, t, val(u, 0));
      },
    }),
    cast: (c) => {
      const sec = [5, 5, 3.5][c.s];
      const ticks = Math.round(sec);
      const r = [2, 2, 5][c.s];
      repeat(c, ticks, sec / ticks, () => {
        heal(c, val(c.u, 1) / ticks);
        for (const e of foesWithin(c.rt, c.u, c.u, r)) hit(c, e, val(c.u, 2));
      }, sec / ticks);
      if (c.s === 2) for (const e of foesWithin(c.rt, c.u, c.u, r)) stun(c.rt, e, 60, c.u);
    },
  },
  DA_Gwen19: {
    setup: () => ({
      attack: (rt, u, t) => {
        const cone = foesInCone(rt, u, t, Math.max(2, u.range), 45).filter((e) => e !== t);
        skillHit(rt, u, t, val(u, 0));
        for (const e of cone) skillHit(rt, u, e, val(u, 1));
      },
    }),
    cast: (c) => {
      const t = aim(c);
      if (!t) return;
      ring(c, t, 1.6);
      after(c, 0.8, () => {
        const e = aim(c);
        if (!e) return;
        // 대상이 있는 가로줄 전체를 가위질한다
        const row = hittableFoes(c.rt, c.u).filter((x) => x.row === e.row);
        addVfx(c.rt, "beam", -0.3, e.renderY, 0.9, c.u.def.skill.color, 0.45, 6.8, e.renderY);
        const pool = val(c.u, 3);
        for (const x of row) hit(c, x, val(c.u, 2) + pool / row.length);
        if (row.length <= 1) c.u.mana = Math.min(c.u.maxMana, c.u.mana + [50, 50, 200][c.s]);
      });
    },
  },
  // 잔나: 용을 쏘고 4/4/1번째 사용에 45초 동안 이어지는 돌풍을 일으킨다
  DA_Janna19: {
    cast: (c) => {
      for (const e of nearestFoes(c.rt, c.u, 3)) {
        missile(c, e);
        hit(c, e, val(c.u, 0));
      }
      const need = [4, 4, 1][c.s];
      if (c.n !== need) return;
      addFloatingText(c.rt, c.u, "천상의 돌풍!", "#a5f3fc", true);
      repeat(c, 90, 0.5, () => {
        for (const e of hittableFoes(c.rt, c.u)) hit(c, e, val(c.u, 1) / 90, "magic", { dot: true });
      }, 0.5);
    },
  },
  DA_LeeSin19: {
    cast: (c) => {
      // 2/2/99단계부터 시작하고 쓸 때마다 한 단계씩 길어진다
      const steps = c.s === 2 ? 99 : 1 + c.n;
      const gap = c.s === 2 ? 0.15 : 0.3;
      c.u.castLock = Math.max(c.u.castLock, Math.min(steps, 12) * gap);
      repeat(c, Math.min(steps, 30), gap, (i) => leeStep(c, i % 3));
    },
  },
  DA_MissFortune19: {
    cast: (c) => {
      let from: RuntimeUnit | null = null;
      repeat(c, 12, 0.09, (i) => {
        const pool: RuntimeUnit[] = from
          ? nearestFoes(c.rt, c.u, 3, from, hittableFoes(c.rt, c.u).length > 1 ? from : undefined)
          : [];
        const e: RuntimeUnit | null = from ? (pool[Math.floor(c.rt.rng() * pool.length)] ?? null) : aim(c);
        if (!e) return;
        beam(c.rt, from ?? c.u, e, c.u.def.skill.color);
        hit(c, e, val(c.u, 0) * Math.max(0.2, 0.7 ** i), "physical");
        from = e;
      });
    },
  },
  DA_Mordekaiser19: {
    cast: (c) => {
      addTimed(c.u, "morde", { dr: 40 }, 1.5);
      if (!c.u.attackOverride) {
        addStats(c.u, { omnivamp: 20, range: 1 });
        c.u.attackOverride = (rt, u, t) => {
          vfxOn(rt, "blast", t, 1.2, u.def.skill.color, 0.35);
          const others = foesWithin(rt, u, t, 2).filter((e) => e !== t);
          attackHit(rt, u, t, val(u, 1), "magic");
          for (const e of others) skillHit(rt, u, e, val(u, 2));
        };
      }
      const t = bestLineTarget(c.rt, c.u, 99, 1.1) ?? aim(c);
      if (!t) return;
      beam(c.rt, c.u, t, c.u.def.skill.color);
      const near = new Set(nearestFoes(c.rt, c.u, 4));
      for (const e of foesInLine(c.rt, c.u, t, 99, 1.1)) {
        hit(c, e, val(c.u, 0) * (near.has(e) ? 1.25 : 1));
        if (near.has(e) && e.alive) shove(c.rt, e, c.u, 2);
      }
    },
  },
  // 니달리(마리아치): 체력 75% 이상에서 쓰면 쿠거의 급습, 아니면 인간의 생명의 춤
  DA_Nidalee19: {
    setup: () => ({
      every: {
        sec: 0.25,
        run: (rt, u) => {
          if (!u.mem.cougar || u.hp / u.maxHp >= 0.5) return;
          u.mem.cougar = 0;
          addStats(u, { range: u.mem.cougarRange });
          const safe = findFreeHex(rt, u.team, { row: u.team === "ally" ? 7 : 0, col: u.col }, 3);
          if (safe) relocate(rt, u, safe, 0.25);
          addFloatingText(rt, u, "인간 형태", "#fca5a5");
        },
      },
    }),
    cast: (c) => {
      if (c.u.hp / c.u.maxHp >= 0.75 && !c.u.mem.cougar) {
        c.u.mem.cougar = 1;
        c.u.mem.cougarRange = Math.max(0, c.u.range - 1);
        addStats(c.u, { range: -c.u.mem.cougarRange });
        addFloatingText(c.rt, c.u, "쿠거 형태!", "#fb923c", true);
      }
      if (c.u.mem.cougar) {
        const pounces = [4, 4, 99][c.s];
        const gap = c.s === 2 ? 0.05 : 0.2;
        c.u.castLock = Math.max(c.u.castLock, Math.min(3, pounces * gap));
        repeat(c, pounces, gap, (i) => {
          const list = sortByDistance(c.u.team, c.u, hittableFoes(c.rt, c.u));
          const e = list[i % Math.max(1, Math.min(4, list.length))];
          if (!e) return;
          leapTo(c.rt, c.u, e);
          vfxOn(c.rt, "slash", e, 0.9, c.u.def.skill.color, 0.3);
          hit(c, e, val(c.u, 3) * (1 + [0.4, 0.4, 0.75][c.s] * i));
        });
        return;
      }
      heal(c, val(c.u, 0));
      const t = aim(c);
      if (!t) return;
      missile(c, t, "arrow");
      const center: ArenaHex = { row: t.row, col: t.col };
      hit(c, t, val(c.u, 1));
      repeat(c, 3, 0.25, () => {
        for (const e of foesWithin(c.rt, c.u, center, 1)) hit(c, e, val(c.u, 2));
      }, 0.6);
    },
  },
  DA_Nunu19: {
    setup: (_rt, u) => {
      addStats(u, { manaRegen: [0, 0, 30][u.starIdx] });
      return { every: { sec: 0.25, run: (rt, x) => rollDiscoBall(rt, x, 0.25) } };
    },
    cast: (c) => {
      ring(c, c.u, 1.4);
      if (c.s === 2) for (const e of foesWithin(c.rt, c.u, c.u, 2)) stun(c.rt, e, 8, c.u);
    },
  },
  DA_Pyke19: {
    setup: () => ({
      every: {
        sec: 0.25,
        run: (rt, u) => {
          if (u.stunTimer > 0) return;
          const prey = hittableFoes(rt, u).find((e) => !e.isDummy && e.hp / e.maxHp < pykeThreshold(u));
          if (prey) pykeStrike(rt, u, prey);
        },
      },
    }),
    cast: (c) => {
      const t = aim(c);
      if (t) pykeStrike(c.rt, c.u, t);
    },
  },
  // 렐(비트의 대가): 체력 50%에서 말에 올라타 체력을 모두 회복하고 스킬이 바뀐다
  DA_Rell19: {
    setup: () => ({
      below: {
        ratio: 0.5,
        run: (rt, u) => {
          u.mem.mounted = 1;
          u.mem.mountAttacks = 0;
          u.baseMaxMana = Math.max(10, u.baseMaxMana - 45);
          u.maxMana = Math.max(10, u.maxMana - 45);
          const missing = u.maxHp - u.hp;
          for (let i = 1; i <= 6; i++) scheduleFor(rt, u, i * 0.25, (r) => healUnit(r, u, missing / 6));
          addFloatingText(rt, u, "말에 올라탐!", "#fde047", true);
        },
      },
      attack: (rt, u, t) => {
        if (!u.mem.mounted) return;
        u.mem.mountAttacks += 1;
        if (u.mem.mountAttacks % 3 !== 0) return;
        const dmg = (u.armor + u.mr) * ([70, 105, 500][u.starIdx] / 100);
        for (const e of foesInLine(rt, u, t)) skillHit(rt, u, e, dmg);
      },
    }),
    cast: (c) => {
      if (!c.u.mem.mounted) {
        shield(c, val(c.u, 0), 4);
        // 스피커 3개가 4초 동안 매초 음파를 쏜다
        repeat(c, 4, 1, () => {
          spread(c, 3, 0, () => nearestFoes(c.rt, c.u, 3), (e) => {
            vfxOn(c.rt, "ring", e, 0.8, c.u.def.skill.color, 0.3);
            hit(c, e, val(c.u, 1));
          });
        }, 0.5);
        return;
      }
      const t = densestFoe(c.rt, c.u, 2) ?? aim(c);
      if (!t) return;
      leapTo(c.rt, c.u, t);
      const center: ArenaHex = { row: t.row, col: t.col };
      ring(c, t, 2.3, "blast");
      hit(c, t, val(c.u, 2));
      const area = foesWithin(c.rt, c.u, center, 2);
      for (const e of area) hit(c, e, val(c.u, 3) / area.length);
    },
  },
  DA_Taliyah19: {
    cast: (c) => {
      const every = [3, 3, 1][c.s];
      if (c.n % every === 0) {
        const t = bestLineTarget(c.rt, c.u) ?? aim(c);
        if (!t) return;
        makeUntargetable(c.rt, c.u, 1.5);
        beam(c.rt, c.u, t, c.u.def.skill.color);
        for (const e of foesInLine(c.rt, c.u, t)) {
          hit(c, e, val(c.u, 1, e));
          stun(c.rt, e, [0.5, 0.5, 10][c.s], c.u, "airborne");
        }
        return;
      }
      const rock = (power: number) => {
        const t = aim(c);
        if (!t) return;
        missile(c, t);
        hit(c, t, val(c.u, 0) * power);
      };
      repeat(c, 3, 0.25, () => rock(1));
      encore(c, 0.75, rock);
    },
  },
  DA_Teemo19: {
    setup: (rt, u) => {
      const key = `rumor_${u.uid}`;
      rt.teams[u.team].onEnemyDeath.push((r, victim) => {
        if (!u.alive || (victim.mem[key] ?? 0) < r.elapsed) return;
        // 좀비가 되어 아직 걸리지 않은 적에게 가서 폭발한다
        const prey = nearestFoes(r, u, 30, victim).find((e) => (e.mem[key] ?? 0) <= r.elapsed);
        if (!prey) return;
        scheduleFor(r, u, 0.8, (r2) => {
          if (!prey.alive) return;
          vfxOn(r2, "blast", prey, 1.3, "#a3e635", 0.45);
          for (const e of foesWithin(r2, u, prey, 1)) {
            skillHit(r2, u, e, val(u, 1));
            applyRumor(r2, u, e);
          }
        });
      });
      return { attack: (r, x, t) => applyRumor(r, x, t) };
    },
    cast: (c) => {
      const t = densestFoe(c.rt, c.u, 3) ?? aim(c);
      if (!t) return;
      missile(c, t);
      const center: ArenaHex = { row: t.row, col: t.col };
      after(c, 0.4, () => {
        addVfx(c.rt, "blast", hexToLogical(center.row, center.col).x, hexToLogical(center.row, center.col).y, 3.2, "#a3e635", 0.5);
        for (const e of foesWithin(c.rt, c.u, center, 3)) {
          applyRumor(c.rt, c.u, e);
          hit(c, e, val(c.u, 2) * (1 - 0.2 * hexDistance(center, e)));
        }
      });
    },
  },
  DA_TwistedFate19: {
    lock: 0.4,
    cast: (c) => {
      addTimed(c.u, "tf", { asPct: 100 }, Number.POSITIVE_INFINITY, { attacks: 5 });
      c.u.empowered = {
        left: 5,
        run: (rt, u, t) => {
          const others = nearestFoes(rt, u, 2, t, t);
          attackHit(rt, u, t, val(u, 0), "magic");
          for (const e of others) skillHit(rt, u, e, val(u, 1), "magic", { crit: true });
        },
      };
    },
  },
  DA_Vi19: {
    cast: (c) => {
      const edm = c.rt.teams[c.u.team].bp("EDM") >= 2;
      shield(c, val(c.u, 0), 2);
      const allies = sortByDistance(c.u.team, c.u, alliesOf(c.rt, c.u.team).filter((a) => a !== c.u && !a.isDummy));
      for (const a of allies.slice(0, [2, 2, 10][c.s])) addShield(c.rt, a, val(c.u, 1), 2, c.u);
      const punches = [5, 5, 40][c.s] + (edm ? 1 : 0);
      repeat(c, punches, c.s === 2 ? 0.04 : 0.15, () => {
        const t = aim(c);
        if (!t) return;
        const near = foesWithin(c.rt, c.u, c.u, 2).filter((e) => e !== t);
        let dealt = hit(c, t, val(c.u, 2), "physical");
        for (const e of near) dealt += hit(c, e, val(c.u, 3), "physical");
        if (edm) heal(c, dealt * 0.15);
      });
    },
  },
  // 블라디미르: 해로운 효과가 걸린 적은 매료되고, 5/5/1번째마다 샹들리에
  DA_Vladimir19: {
    setup: (_rt, u) => {
      addStats(u, { omnivamp: [30, 30, 100][u.starIdx] });
      return {
        every: {
          sec: 0.5,
          first: 0,
          run: (rt, x) => {
            for (const e of hittableFoes(rt, x)) {
              const debuffed =
                e.burnTimer > 0 || e.woundTimer > 0 || e.shredTimer > 0 || e.sunderTimer > 0 || e.weakenTimer > 0 ||
                e.slowTimer > 0 || e.vulnTimer > 0;
              if (debuffed) charm(rt, e, 0.75, x);
            }
          },
        },
      };
    },
    cast: (c) => {
      for (const e of nearestFoes(c.rt, c.u, 3)) {
        beam(c.rt, c.u, e, c.u.def.skill.color);
        hit(c, e, val(c.u, 0));
        charm(c.rt, e, 3, c.u);
      }
      if (c.n % [5, 5, 1][c.s] !== 0) return;
      const center: ArenaHex = densestFoe(c.rt, c.u, 2) ?? { row: 3, col: 3 };
      after(c, 0.4, () => {
        for (const e of hittableFoes(c.rt, c.u)) {
          hit(c, e, val(c.u, 1) * Math.max(0.1, 1 - 0.1 * hexDistance(center, e)));
        }
      });
    },
  },
  DA_Zeri19: {
    cast: (c) => {
      makeUntargetable(c.rt, c.u, c.s === 2 ? 60 : 0.6);
      repeat(c, 6, 0.1, () => {
        const t = aim(c);
        if (!t) return;
        missile(c, t, "laser");
        hit(c, t, val(c.u, 0), "physical", { ignoreResistPct: 35 });
      });
    },
  },
};

// ------------------------------------------------------------ 7단계

/** 스미치의 비트 누적이 이 수를 넘을 때마다 상징 하나 */
export const SMEECH_BEAT_GOALS = [15, 105, 210, 345, 585, 825, 1035, 1260, 1485, 1735, 1985, 2485, 4985];

export const COST7: Record<string, SkillKit> = {
  // 내셔 남작: 모두 띄우고 피해를 나눠 입힌 뒤, 하수인 8명이 4번씩 공격한다
  DA_BaronNashor19: {
    setup: () => ({
      start: (_rt, u) => {
        u.ccImmuneTimer = Number.POSITIVE_INFINITY;
      },
    }),
    cast: (c) => {
      const all = hittableFoes(c.rt, c.u);
      if (all.length === 0) return;
      vfxOn(c.rt, "blast", c.u, 3.5, c.u.def.skill.color, 0.7);
      const phys = val(c.u, 0);
      const magic = val(c.u, 1);
      for (const e of all) {
        stun(c.rt, e, 1, c.u, "airborne");
        hit(c, e, phys / all.length, "physical");
        hit(c, e, magic / all.length);
      }
      if (!c.u.mem.stole) {
        // 원 몬스터 밴드: 첫 사용 뒤 모든 적의 공격력·주문력·공격 속도·치명타 확률을 훔친다
        c.u.mem.stole = 1;
        const pct = [5, 5, 30][c.s];
        let ad = 0;
        let ap = 0;
        let as = 0;
        let crit = 0;
        for (const e of hittableFoes(c.rt, c.u)) {
          ad += (e.ad * pct) / 100;
          ap += (e.ap * pct) / 100;
          as += (e.attackSpeed * pct) / 100;
          crit += (e.critChance * pct) / 100;
          addStats(e, { adPct: -pct, ap: (-e.ap * pct) / 100, asPct: -pct, crit: (-e.critChance * pct) / 100 });
        }
        addStats(c.u, {
          adPct: (ad / Math.max(1, c.u.baseAd)) * 100,
          ap,
          asPct: (as / c.u.baseAttackSpeed) * 100,
          crit,
        });
      }
      repeat(c, 4, 0.5, () => {
        for (let m = 0; m < 8; m++) {
          const pool = hittableFoes(c.rt, c.u);
          if (pool.length === 0) return;
          hit(c, pool[m % pool.length], val(c.u, 2), "physical");
        }
      }, 1);
    },
  },
  DA_Rakan19: {
    cast: (c) => {
      const t = densestFoe(c.rt, c.u, 1) ?? aim(c);
      if (!t) return;
      leapTo(c.rt, c.u, t);
      c.u.targetUid = t.uid;
      const center: ArenaHex = { row: t.row, col: t.col };
      spread(c, [8, 8, 32][c.s], 0.05, () => {
        const near = foesWithin(c.rt, c.u, center, 1);
        return near.length > 0 ? sortByDistance(c.u.team, center, near) : nearestFoes(c.rt, c.u, 1);
      }, (e) => {
        missile(c, e, "feather");
        hit(c, e, val(c.u, 0));
      });
      if (c.u.mem.rakanClone) return;
      for (const e of foesWithin(c.rt, c.u, c.u, 2)) stun(c.rt, e, 0.75, c.u, "airborne");
    },
  },
  // 스미치: 공격으로 비트를 모으고 4초마다 스킬을 쓴다
  DA_Smeech19: {
    setup: () => ({
      attack: (_rt, u) => {
        const gain = Math.min([4, 4, 10][u.starIdx], [1, 1, 4][u.starIdx] + Math.floor(u.attackCount / 8));
        u.mem.beats = (u.mem.beats ?? 0) + gain;
      },
    }),
    cast: (c) => {
      shield(c, val(c.u, 0), [3, 3, 10][c.s]);
      ring(c, c.u, 2.3, "blast");
      for (const e of foesWithin(c.rt, c.u, c.u, 2)) {
        hit(c, e, val(c.u, 1), "physical");
        if (c.s === 2) stun(c.rt, e, 60, c.u);
      }
      const beats = c.u.mem.beats ?? 0;
      c.u.mem.beats = 0;
      c.rt.teams[c.u.team].report.counters.smeechBeats =
        (c.rt.teams[c.u.team].report.counters.smeechBeats ?? 0) + beats;
      repeat(c, 4, 0.15, () => {
        const t = aim(c);
        if (t) hit(c, t, val(c.u, 2) + val(c.u, 3) * beats, "physical");
      }, 0.15);
    },
  },
  // 소나: 기본 공격 대신 3초마다 화음. 마나가 차면 전장을 가르는 음파
  DA_Sona19: {
    setup: (_rt, u) => {
      u.ccImmuneTimer = Number.POSITIVE_INFINITY;
      return {
        start: (_r, x) => {
          if (x.biasUpgraded) addStats(x, { manaRegen: [2, 2, 30][x.starIdx] });
        },
        every: {
          sec: 3,
          run: (rt, x) => {
            const s = x.starIdx;
            x.castAnimProgress = Math.max(x.castAnimProgress, 0.8);
            vfxOn(rt, "ring", x, 1.35, x.def.skill.color, 0.45);
            x.mana = Math.min(x.maxMana, x.mana + [30, 30, 100][s] * (1 + x.manaGain / 100));
            for (const e of nearestFoes(rt, x, [3, 3, 10][s])) skillHit(rt, x, e, val(x, 1));
            const allies = alliesOf(rt, x.team)
              .filter((a) => !a.isDummy)
              .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)
              .slice(0, [2, 2, 5][s]);
            for (const a of allies) addShield(rt, a, val(x, 0), [3, 3, 10][s], x);
          },
        },
      };
    },
    cast: (c) => {
      const foes = hittableFoes(c.rt, c.u);
      const allies = alliesOf(c.rt, c.u.team).filter((a) => !a.isDummy);
      vfxOn(c.rt, "blast", c.u, 4, c.u.def.skill.color, 0.7);
      for (const a of allies) addShield(c.rt, a, val(c.u, 2) / allies.length, [5, 5, 10][c.s], c.u);
      for (const e of foes) {
        stun(c.rt, e, [2, 2, 30][c.s], c.u);
        hit(c, e, val(c.u, 3) / foes.length);
      }
    },
  },
};
