import type { ArenaHex } from "../../types";
import { getHexNeighbors, hexDistance, hexKey } from "../../hex";
import { addGrowth, addShield, burn, charm, gainMana, healUnit, scheduleFor } from "../damage";
import { addFloatingText, beam } from "../fx";
import {
  alliesOf, foesInCone, foesInLine, foesWithin, hittableFoes, leapTo, nearestFoes, ownFrameKey, relocate,
} from "../grid";
import { addStats, addTimed } from "../stats";
import { NO_LIMIT } from "../types";
import type { CombatRuntime, RuntimeUnit } from "../types";
import {
  aim, after, attackHit, bestDamageAlly, byStar, encore, heal, hit, lowestHpAlly, missile, repeat, ring, scaled, shield, skillHit,
  spread, val,
  type SkillKit,
} from "./kit";

/** 대상을 사거리 안에 둔 채 더 안전한(적에게서 먼) 이웃 칸으로 */
function sidestep(rt: CombatRuntime, u: RuntimeUnit, t: RuntimeUnit): void {
  const safety = (h: ArenaHex) => {
    let d = 99;
    for (const e of hittableFoes(rt, u)) d = Math.min(d, hexDistance(h, e));
    return d;
  };
  const here = safety(u);
  const best = getHexNeighbors(u.row, u.col)
    .filter((h) => !rt.occupied.has(hexKey(h.row, h.col)) && hexDistance(h, t) <= u.range && safety(h) >= here)
    .sort((a, b) => safety(b) - safety(a) || ownFrameKey(u.team, a) - ownFrameKey(u.team, b))[0];
  if (best) relocate(rt, u, best, 0.14);
}

/** 레나타의 독소: 15초에 걸쳐 총 피해를 나눠 입힌다 */
function applyToxin(rt: CombatRuntime, u: RuntimeUnit, e: RuntimeUnit, stacks: number): void {
  e.mem.toxin = (e.mem.toxin ?? 0) + stacks;
  charm(rt, e, e.star < u.star ? 6 : 3, u);
  const perTick = (val(u, 0) * stacks) / 15;
  for (let i = 1; i <= 15; i++) {
    scheduleFor(rt, u, i, (r) => {
      if (e.alive) skillHit(r, u, e, perTick, "magic", { dot: true });
    });
  }
}

const QIYANA_COLORS = ["red", "green", "blue"] as const;

export const COST2: Record<string, SkillKit> = {
  DA_Annie19: {
    cast: (c) => {
      shield(c, val(c.u, 0), 4);
      const t = aim(c);
      if (!t) return;
      ring(c, t, 1.5, "blast");
      for (const e of foesInCone(c.rt, c.u, t, 2)) {
        hit(c, e, val(c.u, 1));
        burn(c.rt, e, 4, c.u);
      }
    },
  },
  // 애쉬: 다음 기본 공격 6회가 화살 3개씩으로 바뀐다
  DA_Ashe19: {
    cast: (c) => {
      addTimed(c.u, "ashe", { asPct: 30 + 20 * (c.u.ap / 100) }, NO_LIMIT, { attacks: 6 });
      c.u.empowered = {
        left: 6,
        run: (rt, u, t) => {
          const list = [t, ...nearestFoes(rt, u, 2, t, t)];
          for (let i = 0; i < 3; i++) attackHit(rt, u, list[i % list.length], val(u, 0), "physical", i === 0);
        },
      };
    },
  },
  DA_Camille19: {
    setup: () => ({
      takedown: (rt, u, victim) => {
        if (u.targetUid !== victim.uid) return;
        const next = nearestFoes(rt, u, 1)[0];
        if (!next) return;
        beam(rt, u, next, "#94a3b8");
        leapTo(rt, u, next);
        u.targetUid = next.uid;
        skillHit(rt, u, next, val(u, 0), "physical");
      },
    }),
    cast: (c) => {
      const t = aim(c);
      if (!t) return;
      ring(c, t, 1.4, "slash");
      for (const e of foesInCone(c.rt, c.u, t, 2)) hit(c, e, val(c.u, 1), "physical");
    },
  },
  DA_Ezreal19: {
    cast: (c) => {
      const bias = c.u.biasUpgraded ? 1.25 : 1;
      const radius = c.u.biasUpgraded && c.n % 3 === 0 ? 2 : 1;
      const burst = (power: number) => {
        const t = aim(c);
        if (!t) return;
        missile(c, t, "laser");
        ring(c, t, radius + 0.5, "blast");
        for (const e of foesWithin(c.rt, c.u, t, radius)) {
          hit(c, e, val(c.u, e === t ? 0 : 1) * bias * power, "physical");
        }
      };
      after(c, 0.3, () => burst(1));
      encore(c, 0.55, burst);
    },
  },
  DA_Gragas19: {
    setup: () => ({
      attack: (rt, u, t) => {
        if (rt.elapsed > (u.mem.rowdyUntil ?? -1)) return;
        skillHit(rt, u, t, val(u, 1) * (u.mem.rowdyMult ?? 1));
      },
    }),
    cast: (c) => {
      const fans = alliesOf(c.rt, c.u.team).filter((a) => a.star === 3 && a.traitsEn.has("K/DA")).length;
      const mult = 1 + 0.12 * fans;
      c.u.mem.rowdyMult = mult;
      c.u.mem.rowdyUntil = c.rt.elapsed + 5;
      repeat(c, 5, 1, () => heal(c, val(c.u, 0) * mult), 1);
    },
  },
  // 일라오이: 플레이어 대전에서 스킬을 쓸 때마다 명성을 쌓고, 175가 되면 내구력과 골드를 얻는다
  DA_Illaoi19: {
    cast: (c) => {
      heal(c, val(c.u, 0));
      const t = aim(c);
      if (t) {
        const line = foesInLine(c.rt, c.u, t, 2);
        for (const e of line.length > 0 ? line : [t]) hit(c, e, val(c.u, 1));
      }
      if (c.rt.isPve) return;
      const team = c.rt.teams[c.u.team];
      if ((c.u.growth.fame ?? 0) >= 175) {
        addTimed(c.u, "platinum", { dr: 15 }, NO_LIMIT);
        team.report.gold += 1;
        addFloatingText(c.rt, c.u, "+1 골드", "#fde047");
      } else {
        addGrowth(c.rt, c.u, "fame", 3 + Math.min(7, Math.floor(team.ctx.gold / 10)));
      }
    },
  },
  DA_Jax19: {
    cast: (c) => {
      const t = aim(c);
      if (t) {
        ring(c, t, 0.9, "slash");
        const dealt = hit(c, t, val(c.u, 0));
        heal(c, dealt * 0.2);
      }
      addStats(c.u, { asPct: 15 });
      if (c.rt.teams[c.u.team].bp("EDM") < 2) return;
      for (const aimAt of nearestFoes(c.rt, c.u, 2)) {
        beam(c.rt, c.u, aimAt, "#22d3ee");
        foesInLine(c.rt, c.u, aimAt).forEach((e, i) => hit(c, e, val(c.u, 1) * 0.6 ** i));
      }
    },
  },
  // 카서스: 대상이 쓰러지면 70% 위력으로 계속 다시 쓴다
  DA_Karthus19: {
    cast: (c) => {
      const requiem = (power: number) => {
        const t = aim(c);
        if (!t) return;
        ring(c, t, 0.9, "blast");
        hit(c, t, val(c.u, 0) * power);
        if (!t.alive && power > 0.05) after(c, 0.25, () => requiem(power * 0.7));
      };
      after(c, 0.5, () => requiem(1));
    },
  },
  DA_Lucian19: {
    cast: (c) => {
      const first = aim(c);
      if (first) sidestep(c.rt, c.u, first);
      const shot = (power: number) => {
        const t = aim(c);
        if (!t) return;
        missile(c, t, "arrow");
        hit(c, t, val(c.u, 0) * power, "physical");
      };
      repeat(c, 2, 0.15, () => shot(1));
      encore(c, 0.3, shot);
    },
  },
  // 룰루: 변덕쟁이!(공격 속도와 적중 시 피해)와 급성장(체력과 주변 피해)을 번갈아
  DA_Lulu19: {
    cast: (c) => {
      if (c.n % 2 === 1) {
        const ally = bestDamageAlly(c.rt, c.u);
        const as = [45, 55, 65][c.s] * (c.u.ap / 100) + 35;
        addTimed(ally, `whimsy_${c.u.uid}`, { asPct: as }, 5, { decay: true });
        const until = c.rt.elapsed + 5;
        const dmg = val(c.u, 0);
        ally.hooks.attack.push((rt, a, t) => {
          if (rt.elapsed <= until) skillHit(rt, a, t, dmg, "magic", { proc: true });
        });
        ring(c, ally, 0.9);
        return;
      }
      const ally = lowestHpAlly(c.rt, c.u) ?? c.u;
      addTimed(ally, `growth_${c.u.uid}`, { hp: val(c.u, 1) }, 5);
      ring(c, ally, 1.3, "heal");
      repeat(c, 5, 1, () => {
        if (!ally.alive) return;
        for (const e of foesWithin(c.rt, c.u, ally, 1)) hit(c, e, val(c.u, 2));
      }, 1);
    },
  },
  DA_Lux19: {
    setup: (rt, u) => {
      rt.teams[u.team].onEnemyDeath.push((r) => gainMana(r, u, 8));
    },
    cast: (c) => {
      const t = aim(c);
      if (!t) return;
      beam(c.rt, c.u, t, c.u.def.skill.color);
      const others = foesWithin(c.rt, c.u, t, 2).filter((e) => e !== t);
      hit(c, t, val(c.u, 0));
      for (const e of others) hit(c, e, val(c.u, 1));
    },
  },
  DA_Nasus19: {
    cast: (c) => {
      const center = { row: c.u.row, col: c.u.col };
      ring(c, c.u, 2.4);
      repeat(c, 5, 1, () => {
        heal(c, val(c.u, 0));
        for (const a of alliesOf(c.rt, c.u.team)) {
          if (a !== c.u && hexDistance(center, a) <= 2) healUnit(c.rt, a, val(c.u, 1), c.u);
        }
        for (const e of foesWithin(c.rt, c.u, center, 2)) {
          hit(c, e, val(c.u, 2));
          if (e.maxHp < c.u.maxHp) charm(c.rt, e, 1.25, c.u);
        }
      }, 1);
    },
  },
  // 키아나: 무기 색(빨강·초록·파랑·황금)에 따라 추가 효과
  DA_Qiyana19: {
    cast: (c) => {
      const t = aim(c);
      if (!t) return;
      let color: string = QIYANA_COLORS[Math.floor(c.rt.elapsed / 4) % 3];
      if (c.rt.rng() < [0.1, 0.1, 0.2][c.s]) {
        c.rt.teams[c.u.team].report.gold += 1;
        addFloatingText(c.rt, c.u, "+1 골드", "#fde047");
        color = QIYANA_COLORS[Math.floor(c.rt.rng() * 3)];
      }
      leapTo(c.rt, c.u, t);
      const mult = color === "red" ? 1.2 : 1;
      let dealt = 0;
      const others = foesInLine(c.rt, c.u, t).filter((e) => e !== t);
      ring(c, t, 1, "slash");
      dealt += hit(c, t, val(c.u, 0) * mult, "physical");
      for (const e of others) dealt += hit(c, e, val(c.u, 1) * mult, "physical");
      if (color === "green") heal(c, dealt * 0.2);
      if (color === "blue") gainMana(c.rt, c.u, 10);
    },
  },
  DA_RenataGlasc19: {
    cast: (c) => {
      const t = aim(c);
      if (!t) return;
      missile(c, t, "note");
      // 중독되지 않은 적 먼저
      const others = nearestFoes(c.rt, c.u, 30, t, t).sort((a, b) => Number(Boolean(a.mem.toxin)) - Number(Boolean(b.mem.toxin)));
      applyToxin(c.rt, c.u, t, 2);
      for (const e of others.slice(0, 2)) applyToxin(c.rt, c.u, e, 1);
    },
  },
  DA_Renekton19: {
    cast: (c) => {
      addStats(c.u, { hp: val(c.u, 0) });
      ring(c, c.u, 1.5, "slash");
      for (const e of foesWithin(c.rt, c.u, c.u, 1)) hit(c, e, val(c.u, 1), "physical");
    },
  },
  DA_Samira19: {
    setup: () => ({
      dealt: (rt, u, t, h) => {
        if (h.crit) charm(rt, t, 7, u);
      },
    }),
    cast: (c) =>
      repeat(c, 10, 0.12, () => {
        const t = aim(c);
        if (!t) return;
        missile(c, t, "arrow");
        hit(c, t, val(c.u, 0), "physical");
      }),
  },
  // 세라핀: 3성 챔피언 1명이면 떠오르는 별, 4명이면 슈퍼스타로 스킬이 강해진다
  DA_Seraphine19_Indie: {
    cast: (c) => {
      const rising = c.u.traitsEn.has("Rising Star") || c.u.traitsEn.has("Superstar");
      repeat(c, 10, 0.25, () => {
        const t = aim(c);
        if (t) hit(c, t, val(c.u, 0) / 10);
      });
      if (rising) {
        spread(c, 6, 0.4, () => nearestFoes(c.rt, c.u, 6, c.t, c.t), (e) => hit(c, e, val(c.u, 1)));
      }
      if (c.u.traitsEn.has("Superstar")) {
        for (const e of hittableFoes(c.rt, c.u)) hit(c, e, val(c.u, 2));
      }
    },
  },
  DA_Tristana19: {
    cast: (c) => {
      spread(c, 3, 0.25, () => nearestFoes(c.rt, c.u, 3, c.t), (e, i) => {
        ring(c, e, 0.8, "blast");
        hit(c, e, val(c.u, i === 2 ? 1 : 0), "physical");
      });
    },
  },
};

// ------------------------------------------------------------ 영웅 증강

/** 영웅 증강으로 바뀌는 2단계 챔피언 */
export const HERO2: Record<string, SkillKit> = {
  // 애니: 가장 강한 티버 위에 올라타 피해를 받지 않고 주문력을 쌓는다
  DA_Annie19: {
    setup: (rt, u) => {
      const bear = alliesOf(rt, u.team)
        .filter((a) => a.defId === "DA_Tibbers19")
        .sort((a, b) => b.star - a.star || b.items.length - a.items.length)[0];
      if (!bear) return;
      u.invulnTimer = NO_LIMIT;
      u.stealthTimer = NO_LIMIT;
      u.mem.riding = 1;
      bear.hooks.death.push((r) => {
        if (!u.alive) return;
        u.mem.riding = 0;
        u.invulnTimer = 0;
        u.stealthTimer = 0.5;
        r.orderDirty = true;
      });
      return {
        every: {
          sec: 1,
          run: (_r, x) => {
            if (x.mem.riding) addStats(x, { ap: 4 });
          },
        },
      };
    },
    cast: (c) => {
      const t = aim(c);
      if (!t) return;
      missile(c, t);
      hit(c, t, scaled(c.u, 0, byStar(c.u, [190, 285, 475])));
      for (const e of nearestFoes(c.rt, c.u, 2, t, t)) hit(c, e, scaled(c.u, 0, byStar(c.u, [60, 90, 145])));
    },
  },
  // 레넥톤: 일광욕으로 공격력을 쌓다가 위험한 아군에게 보호막을 주며 뛰어든다
  DA_Renekton19: {
    setup: (rt, u) => {
      u.mem.sunbathing = 1;
      u.mem.idle = 1;
      u.stealthTimer = NO_LIMIT;
      const dive = (r: CombatRuntime, ally: RuntimeUnit | null) => {
        if (!u.alive || !u.mem.sunbathing) return;
        u.mem.sunbathing = 0;
        u.mem.idle = 0;
        u.stealthTimer = 0;
        if (ally) addShield(r, ally, scaled(u, 0, byStar(u, [200, 300, 600])), 6, u);
        const spot = ally ?? nearestFoes(r, u, 1)[0];
        if (spot) leapTo(r, u, spot);
        for (const e of foesWithin(r, u, u, 3)) {
          skillHit(r, u, e, scaled(u, byStar(u, [120, 180, 270])), "physical");
        }
      };
      return {
        every: {
          sec: 0.25,
          run: (r, x) => {
            if (!x.mem.sunbathing) return;
            x.mem.sunTicks = (x.mem.sunTicks ?? 0) + 1;
            if (x.mem.sunTicks % 4 === 0) addStats(x, { adPct: 9 });
            const others = alliesOf(r, x.team).filter((a) => a !== x && !a.isDummy);
            const hurt = others.find((a) => a.hp / a.maxHp < 0.6);
            if (hurt) dive(r, hurt);
            else if (others.length === 0) dive(r, null);
          },
        },
      };
    },
    cast: (c) =>
      repeat(c, 6, 0.1, () => {
        const t = aim(c);
        if (t) hit(c, t, scaled(c.u, byStar(c.u, [50, 75, 130])), "physical");
      }),
  },
};
