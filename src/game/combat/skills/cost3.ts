import { hexDistance } from "../../hex";
import { addGrowth, addShield, healUnit, scheduleFor, shred, stun, taunt } from "../damage";
import { addFloatingText, beam, vfxOn } from "../fx";
import {
  alliesOf, bestLineTarget, foesInCone, foesInLine, foesWithin, hittableFoes, leapTo, nearestFoes, pushAway, selectTarget,
} from "../grid";
import { addStats, addTimed } from "../stats";
import { NO_LIMIT } from "../types";
import type { CombatRuntime, RuntimeUnit } from "../types";
import {
  aim, after, attackHit, farthestWithin, heal, hit, missile, repeat, ring, shield, skillHit, topDamageFoe, val,
  type SkillKit,
} from "./kit";

/** 티버의 분노: 체력 30% 이하 또는 애니가 쓰러졌을 때 한 번 */
export function enrageTibbers(rt: CombatRuntime, u: RuntimeUnit): void {
  if (!u.alive || u.mem.enraged) return;
  u.mem.enraged = 1;
  addStats(u, { hp: val(u, 1), adPct: 100 });
  addTimed(u, "tibbersRage", { asPct: 200 }, 6, { decay: true });
  vfxOn(rt, "ring", u, 1, "#ef4444", 0.5);
  addFloatingText(rt, u, "티버 분노!", "#ef4444", true);
}

export const COST3: Record<string, SkillKit> = {
  DA_Amumu19: {
    cast: (c) => {
      heal(c, val(c.u, 0));
      for (const e of nearestFoes(c.rt, c.u, 4)) {
        beam(c.rt, c.u, e, c.u.def.skill.color);
        hit(c, e, val(c.u, 1));
        stun(c.rt, e, [1.25, 1.5, 1.75][c.s], c.u);
      }
    },
  },
  DA_Bard19: {
    cast: (c) => {
      const t = bestLineTarget(c.rt, c.u) ?? aim(c);
      if (!t) return;
      beam(c.rt, c.u, t, c.u.def.skill.color);
      foesInLine(c.rt, c.u, t).forEach((e, i) => hit(c, e, val(c.u, 0) * Math.max(0.25, 1 - 0.3 * i)));
    },
  },
  DA_Braum19: {
    cast: (c) => {
      shield(c, val(c.u, 0), 4);
      ring(c, c.u, 1.5);
      for (const e of foesWithin(c.rt, c.u, c.u, 1)) {
        hit(c, e, val(c.u, 1));
        stun(c.rt, e, 1, c.u);
      }
    },
  },
  DA_Briar19: {
    cast: (c) => {
      heal(c, val(c.u, 0));
      const t = farthestWithin(c.rt, c.u, 3) ?? aim(c);
      if (!t) return;
      leapTo(c.rt, c.u, t);
      c.u.targetUid = t.uid;
      ring(c, t, 1.4, "blast");
      for (const e of foesWithin(c.rt, c.u, t, 1)) hit(c, e, val(c.u, 1), "physical");
      addTimed(c.u, "briar", { asPct: 200 }, NO_LIMIT, { attacks: 3 });
      c.u.empowered = {
        left: 3,
        run: (rt, u, target) => attackHit(rt, u, target, val(u, 2), "physical"),
      };
    },
  },
  DA_Draven19: {
    cast: (c) => {
      const t = aim(c);
      if (!t) return;
      missile(c, t, "arrow");
      hit(c, t, val(c.u, 0), "physical");
      const spot = { row: t.row, col: t.col };
      ring(c, t, 1.5);
      repeat(c, 3, 1, () => {
        const inside = foesWithin(c.rt, c.u, spot, 1);
        for (const e of inside) hit(c, e, val(c.u, 1) / inside.length, "physical");
      }, 1);
    },
  },
  // 에코: 받은 피해의 35%를 4초에 걸쳐 되돌리고, 스킬은 그동안 되감은 양만큼 더 회복한다
  DA_Ekko19: {
    setup: () => ({
      taken: (rt, u, _a, h) => {
        const back = h.amount * 0.35;
        for (let i = 1; i <= 8; i++) {
          scheduleFor(rt, u, i * 0.5, (r) => {
            healUnit(r, u, back / 8);
            u.mem.rewound = (u.mem.rewound ?? 0) + back / 8;
          });
        }
      },
    }),
    cast: (c) => {
      heal(c, (c.u.mem.rewound ?? 0) + val(c.u, 0));
      c.u.mem.rewound = 0;
      const t = aim(c);
      if (t) {
        ring(c, t, 0.9, "slash");
        hit(c, t, val(c.u, 1));
      }
    },
  },
  // 이블린: 대상 뒤로 순간이동해 15초 동안 장막에 숨는다
  DA_Evelynn19: {
    setup: () => ({
      start: (rt, u) => {
        const t = selectTarget(rt, u);
        if (t) {
          leapTo(rt, u, t, "behind");
          u.targetUid = t.uid;
        }
        u.untargetByAttackTimer = Math.max(u.untargetByAttackTimer, 15);
        u.mem.veilUntil = 15;
      },
      inMult: (rt, u) => {
        if (rt.elapsed > (u.mem.veilUntil ?? 0)) return 1;
        const others = alliesOf(rt, u.team).filter((a) => a !== u && !a.isDummy).length;
        return others >= 3 ? 0.5 : 1;
      },
    }),
    cast: (c) => {
      const t = aim(c);
      if (!t) return;
      ring(c, t, 1.3, "slash");
      const others = foesInCone(c.rt, c.u, t, 1, 90).filter((e) => e !== t);
      hit(c, t, val(c.u, 0), "magic", { ignoreResistPct: 35 });
      for (const e of others) hit(c, e, val(c.u, 1), "magic", { ignoreResistPct: 35 });
    },
  },
  DA_Galio19: {
    cast: (c) => {
      shield(c, val(c.u, 0), 4);
      const t = topDamageFoe(c.rt, c.u) ?? aim(c);
      if (!t) return;
      beam(c.rt, c.u, t, c.u.def.skill.color, "lightning");
      hit(c, t, val(c.u, 1));
      stun(c.rt, t, 1, c.u);
    },
  },
  DA_KSante19: {
    setup: () => ({
      start: (_rt, u) => {
        if (u.biasUpgraded) addStats(u, { armor: 25, mr: 25 });
      },
      attack: (rt, u, t) => {
        if (u.biasUpgraded) skillHit(rt, u, t, val(u, 2), "physical");
      },
    }),
    cast: (c) => {
      shield(c, val(c.u, 0), 4);
      const t = aim(c);
      if (!t) return;
      leapTo(c.rt, c.u, t);
      pushAway(c.rt, t, c.u, 1);
      // 대상과, 밀려난 대상 뒤에서 부딪힌 적을 기절시킨다
      const bumped = foesWithin(c.rt, c.u, t, 1).filter((e) => e !== t && hexDistance(c.u, e) > hexDistance(c.u, t));
      stun(c.rt, t, 1.25, c.u);
      for (const e of bumped.slice(0, 1)) stun(c.rt, e, 1.25, c.u);
      for (const e of foesWithin(c.rt, c.u, c.u, 2)) taunt(e, c.u, 1.5);
      after(c, 0.3, () => {
        if (t.alive) {
          ring(c, t, 1, "slash");
          hit(c, t, val(c.u, 1), "physical");
        }
      });
    },
  },
  DA_KaiSa19: {
    setup: () => ({
      attack: (rt, u, t) => {
        if (u.attackCount % 3 !== 0) return;
        const list = nearestFoes(rt, u, 3, t);
        for (let i = 0; i < 3 && list.length > 0; i++) {
          skillHit(rt, u, list[i % list.length], val(u, 0), "physical");
        }
      },
    }),
    cast: (c) => {
      addStats(c.u, { asPct: 15 });
      ring(c, c.u, 0.9);
    },
  },
  DA_Malzahar19: {
    cast: (c) => {
      repeat(c, 8, 0.25, (i) => {
        const t = aim(c);
        if (!t) return;
        if (i % 2 === 0) beam(c.rt, c.u, t, c.u.def.skill.color);
        hit(c, t, val(c.u, 0) / 8);
      });
      repeat(c, 4, 0.5, () => {
        const t = aim(c);
        if (!t) return;
        ring(c, t, 1.3, "blast");
        for (const e of foesWithin(c.rt, c.u, t, 1)) {
          shred(e, 30, 4);
          hit(c, e, val(c.u, 1));
        }
      }, 0.5);
    },
  },
  DA_Senna19: {
    setup: () => ({
      takedown: (_rt, u, v, killed) => {
        if (killed && v.mem[`senna_${u.uid}`]) addStats(u, { amp: 8 });
      },
    }),
    cast: (c) => {
      const t = aim(c);
      if (!t) return;
      const key = `senna_${c.u.uid}`;
      missile(c, t, "laser");
      if (t.mem[key]) {
        t.mem[key] = 0;
        ring(c, t, 1, "blast");
        hit(c, t, val(c.u, 1), "physical");
        addStats(c.u, { amp: 8 });
      } else {
        t.mem[key] = 1;
        hit(c, t, val(c.u, 0), "physical");
      }
    },
  },
  // 스웨인: 첫 사용에 악마 형상(체력, 매초 주변 피해), 이후 회복하며 피해가 커진다
  DA_Swain19: {
    setup: () => ({
      every: {
        sec: 1,
        run: (rt, u) => {
          if (!u.mem.demon) return;
          for (const e of foesWithin(rt, u, u, 1)) skillHit(rt, u, e, val(u, 1) + (u.mem.demonBonus ?? 0) * (u.ap / 100));
        },
      },
    }),
    cast: (c) => {
      if (!c.u.mem.demon) {
        c.u.mem.demon = 1;
        addStats(c.u, { hp: val(c.u, 0) });
        ring(c, c.u, 1.3);
        return;
      }
      heal(c, val(c.u, 2));
      c.u.mem.demonBonus = (c.u.mem.demonBonus ?? 0) + [5, 8, 12][c.s];
    },
  },
  DA_Syndra19: {
    cast: (c) => {
      const t = aim(c);
      if (!t) return;
      missile(c, t);
      const behind = hittableFoes(c.rt, c.u)
        .filter((e) => e !== t && hexDistance(c.u, e) >= hexDistance(c.u, t))
        .sort((a, b) => a.items.length - b.items.length || hexDistance(t, a) - hexDistance(t, b))[0];
      hit(c, t, val(c.u, 0));
      if (behind) {
        beam(c.rt, t, behind, c.u.def.skill.color);
        hit(c, behind, val(c.u, 1));
      }
    },
  },
  DA_Tibbers19: {
    setup: (rt, u) => {
      rt.teams[u.team].onAllyDeath.push((r, victim) => {
        if (victim.defId === "DA_Annie19") enrageTibbers(r, u);
      });
      return { below: { ratio: 0.3, run: enrageTibbers } };
    },
    cast: (c) => {
      addShield(c.rt, c.u, val(c.u, 0), 4);
      if (c.u.mem.enraged) addTimed(c.u, "tibbersRage", { asPct: 200 }, 6, { decay: true });
    },
  },
  DA_Viego19: {
    setup: () => ({
      takedown: (rt, u) => {
        addGrowth(rt, u, "viegoTakedowns", 1);
        if (u.growth.viegoTakedowns % 8 === 0) addGrowth(rt, u, "viegoSwords", 1);
      },
    }),
    cast: (c) => {
      const swords = 10 + (c.u.growth.viegoSwords ?? 0);
      repeat(c, swords, 0.06, () => {
        const t = aim(c);
        if (!t) return;
        missile(c, t, "laser");
        hit(c, t, val(c.u, 0), "physical");
      }, 0.3);
    },
  },
};
