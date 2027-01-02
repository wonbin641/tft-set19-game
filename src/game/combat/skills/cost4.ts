import type { ArenaHex } from "../../types";
import { getHexNeighbors, hexDistance, hexKey, hexToLogical } from "../../hex";
import { charm, slow, stun, weaken } from "../damage";
import { addFloatingText, beam, vfxOn } from "../fx";
import {
  bestLineTarget, foesInCone, foesInLine, foesWithin, hittableFoes, isTargetable, leapTo, nearestFoes, ownFrameKey,
  relocate, sortByDistance,
} from "../grid";
import { addStats, addTimed } from "../stats";
import { NO_LIMIT } from "../types";
import type { CombatRuntime, RuntimeUnit } from "../types";
import {
  aim, after, attackHit, encore, farthestWithin, heal, hit, missile, repeat, ring, shield, skillHit, spread, val,
  type SkillKit,
} from "./kit";

/** 베인의 구르기: 2초 동안 내구력, 재사용 대기시간 4초 */
function tumble(rt: CombatRuntime, u: RuntimeUnit): void {
  if (rt.elapsed < (u.mem.tumbleNext ?? 0)) return;
  u.mem.tumbleNext = rt.elapsed + 4;
  addTimed(u, "tumble", { dr: Math.min(90, 40 * (u.ap / 100)) }, 2);
  const t = nearestFoes(rt, u, 1)[0];
  if (!t) return;
  const spot = getHexNeighbors(u.row, u.col)
    .filter((h) => !rt.occupied.has(hexKey(h.row, h.col)) && hexDistance(h, t) <= u.range)
    .sort((a, b) => hexDistance(b, t) - hexDistance(a, t) || ownFrameKey(u.team, a) - ownFrameKey(u.team, b))[0];
  if (spot) relocate(rt, u, spot, 0.16);
}

/** 오공의 분신 6명이 나가는 방향(60도 간격)마다 맞는 적 */
function cloneLines(rt: CombatRuntime, u: RuntimeUnit): RuntimeUnit[][] {
  const near = foesWithin(rt, u, u, 2);
  const o = hexToLogical(u.row, u.col);
  const lines: RuntimeUnit[][] = [[], [], [], [], [], []];
  for (const e of near) {
    const p = hexToLogical(e.row, e.col);
    const ang = ((Math.atan2(p.y - o.y, p.x - o.x) * 180) / Math.PI + 360) % 360;
    for (let d = 0; d < 6; d++) {
      const diff = Math.abs(((ang - d * 60 + 540) % 360) - 180);
      if (diff <= 30.5) lines[d].push(e);
    }
  }
  return lines;
}

/** 유미의 디스크를 쌓고, 5개가 되면 무너뜨린다 */
function addDisc(c: { rt: CombatRuntime; u: RuntimeUnit }, e: RuntimeUnit, stored: number, count = 1): void {
  const nKey = `disc_${c.u.uid}`;
  const sKey = `discDmg_${c.u.uid}`;
  e.mem[nKey] = (e.mem[nKey] ?? 0) + count;
  e.mem[sKey] = (e.mem[sKey] ?? 0) + stored;
  if (e.mem[nKey] < 5) return;
  const total = e.mem[sKey] * 0.45;
  e.mem[nKey] = 0;
  e.mem[sKey] = 0;
  vfxOn(c.rt, "blast", e, 1.4, c.u.def.skill.color, 0.5);
  const others = nearestFoes(c.rt, c.u, 4, e, e);
  skillHit(c.rt, c.u, e, total);
  for (const o of others) skillHit(c.rt, c.u, o, total / others.length);
}

export const COST4: Record<string, SkillKit> = {
  // 아리: 여우불을 모아 쏜다. 두 번째 사용부터는 흐름 상태로 하트를 날리고 여우불을 2칸 안에 나눈다
  DA_19_Ahri: {
    cast: (c) => {
      const foxfires = Math.min(14, 6 + (c.n - 1) * [2, 2, 4][c.s]);
      const t = aim(c);
      if (!t) return;
      if (c.n === 1) {
        repeat(c, foxfires, 0.07, () => {
          const e = aim(c);
          if (!e) return;
          missile(c, e);
          hit(c, e, val(c.u, 0));
        });
        return;
      }
      ring(c, t, 1, "blast");
      const center: ArenaHex = { row: t.row, col: t.col };
      hit(c, t, val(c.u, 1));
      spread(c, foxfires, 0.07, () => {
        const near = foesWithin(c.rt, c.u, center, 2);
        return near.length > 0 ? sortByDistance(c.u.team, center, near) : nearestFoes(c.rt, c.u, 1);
      }, (e) => {
        missile(c, e);
        hit(c, e, val(c.u, 0));
      });
    },
  },
  DA_Alistar19: {
    cast: (c) => {
      heal(c, val(c.u, 0) * (2 - c.u.hp / c.u.maxHp));
      ring(c, c.u, 3.2, "blast");
      for (const e of foesWithin(c.rt, c.u, c.u, 3)) {
        stun(c.rt, e, [1.5, 1.75, 8][c.s], c.u, "airborne");
        hit(c, e, val(c.u, 1));
      }
    },
  },
  DA_Alune19: {
    cast: (c) => {
      const t = aim(c);
      if (!t) return;
      beam(c.rt, c.u, t, c.u.def.skill.color);
      ring(c, t, 2.3, "blast");
      const center: ArenaHex = { row: t.row, col: t.col };
      hit(c, t, val(c.u, 0));
      // 대상이 쓰러지면 초과 피해를 가장 가까운 적 2명이 나눠 받는다
      if (!t.alive && c.rt.lastOverkill > 0) {
        const over = c.rt.lastOverkill;
        const two = nearestFoes(c.rt, c.u, 2, center);
        for (const e of two) hit(c, e, over / two.length);
      }
      const area = foesWithin(c.rt, c.u, center, 2);
      const pool = val(c.u, 1);
      for (const e of area) hit(c, e, pool / area.length);
      if (c.u.biasUpgraded) {
        repeat(c, 5, 0.1, () => {
          const e = aim(c);
          if (e) hit(c, e, val(c.u, 2));
        }, 0.1);
      }
    },
  },
  DA_Aurora19: {
    cast: (c) => {
      const t = bestLineTarget(c.rt, c.u) ?? aim(c);
      if (!t) return;
      beam(c.rt, c.u, t, c.u.def.skill.color);
      const line = foesInLine(c.rt, c.u, t).sort((a, b) => b.hp - a.hp);
      line.forEach((e, i) => hit(c, e, val(c.u, i < 2 ? 0 : 1)));
    },
  },
  DA_Garen19: {
    cast: (c) => {
      heal(c, val(c.u, 0));
      const t = aim(c);
      if (!t) return;
      beam(c.rt, c.u, t, c.u.def.skill.color);
      for (const e of foesInLine(c.rt, c.u, t)) {
        hit(c, e, val(c.u, 1), "physical");
        weaken(e, 10, 4);
      }
    },
  },
  // 그레이브즈: 다음 기본 공격 2회가 원뿔 탄환 5개로. 처치하면 1회 더
  DA_Graves19: {
    lock: 0.4,
    setup: () => ({
      takedown: (_rt, u, _v, killed) => {
        if (!killed || !u.empowered || u.empowered.left <= 0) return;
        u.empowered.left += 1;
        const buff = u.timed.find((x) => x.key === "graves");
        if (buff && buff.attacksLeft !== null) buff.attacksLeft += 1;
      },
    }),
    cast: (c) => {
      const t = aim(c);
      if (t && hexDistance(c.u, t) > 1) leapTo(c.rt, c.u, t);
      addTimed(c.u, "graves", { asPct: 125 }, NO_LIMIT, { attacks: 2 });
      c.u.empowered = {
        left: 2,
        run: (rt, u, target) => {
          const cone = sortByDistance(u.team, u, foesInCone(rt, u, target, Math.max(2, u.range), 45));
          const list = cone.length > 0 ? cone : [target];
          for (let i = 0; i < 5; i++) {
            const e = list.filter((x) => x.alive)[i % Math.max(1, list.filter((x) => x.alive).length)];
            if (e) attackHit(rt, u, e, val(u, 0), "physical", i === 0);
          }
        },
      };
    },
  },
  // 진: 공격할 때마다 바이올린이 늘어 함께 공격하고, 4번째 공격이 강해지며 초기화된다
  DA_Jhin19: {
    setup: () => ({
      attack: (rt, u, t) => {
        if (u.mem.jhinFourth) {
          u.mem.jhinFourth = 0;
          if (u.castCount < 4) u.mem.violins = 0;
          return;
        }
        u.mem.violins = Math.min(3, (u.mem.violins ?? 0) + 1);
        for (let i = 0; i < u.mem.violins; i++) {
          if (!t.alive) break;
          skillHit(rt, u, t, val(u, 0), "physical", { crit: true });
          charm(rt, t, 4, u);
        }
        // 4번째 시퀀스부터 기본 공격이 관통한다(적 하나마다 피해 60% 감소)
        if (u.castCount >= 4) {
          foesInLine(rt, u, t).filter((e) => e !== t).forEach((e, i) =>
            skillHit(rt, u, e, u.ad * 0.4 ** (i + 1), "physical", { crit: true }));
        }
      },
    }),
    cast: (c) => {
      c.u.mem.jhinFourth = 1;
      if (c.n === 4) addStats(c.u, { range: 14 });
      const shot = (power: number) => {
        const t = aim(c);
        if (!t) return;
        missile(c, t, "laser");
        if (c.n >= 4) {
          foesInLine(c.rt, c.u, t).forEach((e, i) => attackHit(c.rt, c.u, e, val(c.u, 1) * power * 0.4 ** i, "physical", i === 0));
        } else {
          attackHit(c.rt, c.u, t, val(c.u, 1) * power, "physical");
        }
      };
      shot(1);
      encore(c, 0.15, (p) => {
        const t = aim(c);
        if (t) hit(c, t, val(c.u, 1) * p, "physical", { crit: true });
      });
    },
  },
  DA_Jinx19: {
    cast: (c) => {
      const missiles = 16 + Math.floor(Math.max(0, c.u.bonusAsPct) / 35);
      const center: ArenaHex = aim(c) ?? c.u;
      spread(c, missiles, 0.07, () => {
        const near = sortByDistance(c.u.team, center, foesWithin(c.rt, c.u, center, 2));
        return near.length > 0 ? near : nearestFoes(c.rt, c.u, 3);
      }, (e) => {
        missile(c, e, "arrow");
        hit(c, e, val(c.u, 0), "physical");
      });
    },
  },
  // 케일: 4초 동안 공격 속도와 무제한 사거리를 얻고 공격할 때마다 검을 모은 뒤 쏟아붓는다
  DA_Kayle19: {
    lock: 0.4,
    setup: () => ({
      attack: (rt, u, t) => {
        skillHit(rt, u, t, val(u, 0));
        if (u.mem.ascendedUntil && rt.elapsed <= u.mem.ascendedUntil) u.mem.swords = (u.mem.swords ?? 0) + 1;
      },
    }),
    cast: (c) => {
      c.u.mem.swords = 0;
      c.u.mem.ascendedUntil = c.rt.elapsed + 4;
      c.u.manaLock = Math.max(c.u.manaLock, 4);
      addTimed(c.u, "kayle", { asPct: 80, range: 14 }, 4);
      ring(c, c.u, 1);
      after(c, 4, () => {
        const t = aim(c);
        if (!t) return;
        const swords = c.u.mem.swords ?? 0;
        ring(c, t, 2.3, "blast");
        for (const e of foesWithin(c.rt, c.u, t, 2)) hit(c, e, val(c.u, 1));
        for (let i = 0; i < swords && t.alive; i++) hit(c, t, val(c.u, 2));
      });
    },
  },
  DA_Leona19: {
    cast: (c) => {
      shield(c, val(c.u, 0), 4);
      spread(c, [7, 7, 25][c.s], 0.08, () => {
        const near = sortByDistance(c.u.team, c.u, foesWithin(c.rt, c.u, c.u, 2));
        return near.length > 0 ? near : nearestFoes(c.rt, c.u, 2);
      }, (e) => {
        vfxOn(c.rt, "lightning", e, 0.6, c.u.def.skill.color, 0.3);
        hit(c, e, val(c.u, 1));
        addStats(e, { mr: -4 });
      });
    },
  },
  DA_Locke19: {
    setup: () => ({
      attack: (rt, u, t) => {
        skillHit(rt, u, t, val(u, 0));
      },
      outAmp: (_rt, u, t) => 15 * (t.mem[`locke_${u.uid}`] ?? 0),
    }),
    cast: (c) => {
      const t = farthestWithin(c.rt, c.u, 4) ?? aim(c);
      if (!t) return;
      const key = `locke_${c.u.uid}`;
      const line = foesInLine(c.rt, c.u, t, 4);
      for (let i = 0; i < 3; i++) {
        for (const e of line) {
          if (!e.alive) continue;
          hit(c, e, val(c.u, 1));
          e.mem[key] = (e.mem[key] ?? 0) + 1;
        }
      }
      after(c, 0.25, () => {
        if (!isTargetable(t)) return;
        leapTo(c.rt, c.u, t);
        c.u.targetUid = t.uid;
        ring(c, t, 1, "slash");
        hit(c, t, val(c.u, 2));
      });
    },
  },
  DA_Mel19: {
    cast: (c) => {
      const key = `blues_${c.u.uid}`;
      const count = [30, 30, 60][c.s];
      spread(c, count, 1.6 / count, () => nearestFoes(c.rt, c.u, 3), (e, i) => {
        if (i % 3 === 0) missile(c, e);
        const stacks = e.mem[key] ?? 0;
        hit(c, e, val(c.u, 0) * (1 + 0.05 * Math.floor(stacks / 3)));
        e.mem[key] = stacks + 1;
      });
    },
  },
  // 쉬바나: 체력 70/70/95%에서 용으로 변신
  DA_Shyvana19: {
    setup: (_rt, u) => ({
      below: {
        ratio: [0.7, 0.7, 0.95][u.starIdx],
        run: (rt, x) => {
          x.mem.dragon = 1;
          x.mem.dragonAttacks = 0;
          addStats(x, { hp: val(x, 2), asPct: [150, 150, 250][x.starIdx] });
          x.baseMaxMana = 90;
          x.maxMana = 90;
          x.mana = Math.max(x.mana, 30);
          vfxOn(rt, "ring", x, 1.1, "#f97316", 0.55);
          addFloatingText(rt, x, "용 변신!", "#f97316", true);
        },
      },
      attack: (rt, x, t) => {
        if (!x.mem.dragon) return;
        x.mem.dragonAttacks += 1;
        if (x.mem.dragonAttacks % 3 !== 0) return;
        for (const e of foesWithin(rt, x, t, 1)) skillHit(rt, x, e, val(x, 0));
      },
    }),
    cast: (c) => shield(c, val(c.u, 1), 4),
  },
  DA_Thresh19: {
    setup: () => ({
      every: {
        sec: 6,
        run: (rt, u) => {
          const t = sortByDistance(u.team, u, hittableFoes(rt, u).filter((e) => e.charmTimer <= 0)).pop();
          if (!t) return;
          beam(rt, u, t, "#f9a8d4");
          charm(rt, t, 12, u);
        },
      },
    }),
    cast: (c) => {
      heal(c, val(c.u, 0));
      addTimed(c.u, "thresh", { dr: 15 }, 3);
      const victims = nearestFoes(c.rt, c.u, 3);
      repeat(c, 6, 0.5, () => {
        for (const e of victims) {
          if (!e.alive) continue;
          const amount = Math.min(val(c.u, 1) / 6, e.maxHp - 1);
          if (amount <= 0) continue;
          addStats(e, { hp: -amount / Math.max(0.01, 1 + e.totals.hpPct / 100) });
          e.hp = Math.max(1, e.hp - amount);
          addStats(c.u, { hp: amount / (1 + c.u.totals.hpPct / 100) });
        }
      }, 0.5);
    },
  },
  DA_Vayne19: {
    setup: () => ({
      taken: (rt, u, _a, h) => {
        if (!h.dot) tumble(rt, u);
      },
    }),
    cast: (c) => {
      tumble(c.rt, c.u);
      c.u.empowered = {
        left: 3,
        run: (rt, u, t) => {
          attackHit(rt, u, t, val(u, 0), "physical");
          if (t.alive) skillHit(rt, u, t, val(u, 1, t), "true");
        },
      };
    },
  },
  DA_Wukong19: {
    cast: (c) => {
      heal(c, val(c.u, 0));
      ring(c, c.u, 2.4);
      let stolen = 0;
      // 분신이 나갔다가 돌아오며 길 위의 적을 관통한다
      for (const line of cloneLines(c.rt, c.u)) {
        for (const e of line) {
          hit(c, e, val(c.u, 1), "physical");
          if (e.alive) addStats(e, { armor: -5, mr: -5 });
          stolen += 5;
        }
      }
      if (stolen > 0) after(c, 0.4, () => addStats(c.u, { armor: stolen, mr: stolen }));
    },
  },
  DA_Xayah19: {
    cast: (c) => {
      const count = [30, 30, 60][c.s];
      repeat(c, count, 1.5 / count, (i) => {
        const t = aim(c);
        if (!t) return;
        if (i % 3 === 0) missile(c, t, "feather");
        hit(c, t, val(c.u, 0), "physical");
        if (t.alive) addStats(t, { armor: -1 });
      });
    },
  },
  DA_Yasuo19: {
    cast: (c) => {
      const t = aim(c);
      if (!t) return;
      beam(c.rt, c.u, t, c.u.def.skill.color);
      const line = foesInLine(c.rt, c.u, t, 3);
      for (const e of line.length > 0 ? line : [t]) hit(c, e, val(c.u, 0), "physical");
      if (c.n % 3 !== 0) return;
      after(c, 0.2, () => {
        const e = aim(c);
        if (!e) return;
        leapTo(c.rt, c.u, e);
        stun(c.rt, e, 1, c.u, "airborne");
        const center: ArenaHex = { row: e.row, col: e.col };
        hit(c, e, val(c.u, 1), "physical");
        after(c, 0.35, () => {
          vfxOn(c.rt, "blast", e, [1, 1, 2][c.s] + 0.5, c.u.def.skill.color, 0.45);
          for (const x of foesWithin(c.rt, c.u, center, [1, 1, 2][c.s])) hit(c, x, val(c.u, 2), "physical");
        });
      });
    },
  },
  // 요네: 공격력과 주문력 중 높은 쪽을 따라 물리 또는 마법 피해
  DA_Yone19: {
    setup: (_rt, u) => {
      u.attackOverride = (rt, x, t) => {
        const m = yoneMode(x);
        skillHit(rt, x, t, [58, 87, 130.5][x.starIdx] * m.scale, m.type, { basic: true, skill: false });
      };
    },
    cast: (c) => {
      const pen = c.u.biasUpgraded ? { ignoreResistPct: 30 } : {};
      const strikes = [10, 10, 30][c.s] + (c.u.biasUpgraded ? 2 : 0);
      repeat(c, strikes, 0.6 / strikes, () => {
        const t = aim(c);
        if (!t) return;
        const m = yoneMode(c.u);
        const list = [t, ...foesWithin(c.rt, c.u, c.u, 1).filter((e) => e !== t).slice(0, 2)];
        for (const e of list) hit(c, e, [42, 63, 350][c.s] * m.scale, m.type, pen);
      });
      after(c, 0.65, () => {
        const t = aim(c);
        if (!t) return;
        const m = yoneMode(c.u);
        ring(c, t, 1.2, "slash");
        hit(c, t, [235, 350, 1500][c.s] * m.scale, m.type, pen);
      });
    },
  },
  DA_Yorick19: {
    cast: (c) => {
      heal(c, val(c.u, 0));
      const center: ArenaHex = { row: c.u.row, col: c.u.col };
      ring(c, c.u, 2.4);
      repeat(c, 5, 1, () => {
        for (const e of foesWithin(c.rt, c.u, center, 2)) hit(c, e, val(c.u, 1));
      }, 1);
      after(c, 5, () => {
        for (const e of foesWithin(c.rt, c.u, center, 2)) {
          hit(c, e, val(c.u, 2));
          slow(e, 20, 4);
        }
      });
    },
  },
  DA_Yuumi19: {
    setup: (rt, u) => {
      const nKey = `disc_${u.uid}`;
      // 디스크를 가진 적이 쓰러지면 다른 적에게 옮겨 간다
      rt.teams[u.team].onEnemyDeath.push((r, victim) => {
        const n = victim.mem[nKey] ?? 0;
        if (n <= 0 || !u.alive) return;
        const next = nearestFoes(r, u, 1, victim)[0];
        if (next) addDisc({ rt: r, u }, next, victim.mem[`discDmg_${u.uid}`] ?? 0, n);
        victim.mem[nKey] = 0;
      });
      return {
        every: {
          sec: 1,
          run: (r) => {
            for (const e of r.internalUnits) {
              const n = e.mem[nKey] ?? 0;
              if (e.alive && n > 0) addStats(e, { mr: -n });
            }
          },
        },
      };
    },
    cast: (c) => {
      const disc = (power: number) => {
        const t = aim(c);
        if (!t) return;
        missile(c, t);
        const dmg = val(c.u, 0) * power;
        hit(c, t, dmg);
        if (t.alive) addDisc(c, t, dmg);
      };
      disc(1);
      encore(c, 0.2, disc);
    },
  },
  DA_Zac19: {
    cast: (c) => {
      const sec = [2, 2, 1][c.s];
      addTimed(c.u, "zac", { dr: [15, 15, 50][c.s] }, sec);
      repeat(c, 4, sec / 4, () => heal(c, val(c.u, 0) / 4), sec / 4);
      c.u.castLock = Math.max(c.u.castLock, sec);
      after(c, sec, () => {
        const t = aim(c);
        if (!t) return;
        leapTo(c.rt, c.u, t);
        c.u.targetUid = t.uid;
        ring(c, c.u, 1.6, "blast");
        for (const e of foesWithin(c.rt, c.u, c.u, 1)) {
          hit(c, e, val(c.u, 1));
          stun(c.rt, e, [0.5, 0.5, 4][c.s], c.u, "airborne");
        }
      });
    },
  },
};

function yoneMode(u: RuntimeUnit): { scale: number; type: "physical" | "magic" } {
  const ad = u.ad / Math.max(1, u.baseAd);
  const ap = u.ap / 100;
  return ap > ad ? { scale: ap, type: "magic" } : { scale: ad, type: "physical" };
}
