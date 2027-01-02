import { hexDistance } from "../../hex";
import { addGrowth, execute, makeUntargetable, scheduleFor } from "../damage";
import { beam } from "../fx";
import { foesInLine, foesWithin, hittableFoes, isTargetable, leapTo, pushAway, sortByDistance } from "../grid";
import { addStats } from "../stats";
import {
  aim, after, attackHit, byStar, hit, missile, ring, scaled, skillHit,
  type SkillKit,
} from "./kit";

/** 영웅 증강으로 역할이 바뀌는 1단계 챔피언(가장 강한 하나만) */
export const HERO1: Record<string, SkillKit> = {
  DA_Elise19: {
    cast: (c) => {
      const strike = (power: number) => {
        const t = aim(c);
        if (!t) return;
        ring(c, t, 1, "slash");
        const mult = t.def.role === "tank" ? 1.4 : 1;
        hit(c, t, scaled(c.u, 0, byStar(c.u, [250, 375, 600])) * mult * power);
        if (t.alive) return;
        // 처치하면 4칸 내 체력이 가장 낮은 적에게 내려와 70% 위력으로 다시 쓴다
        makeUntargetable(c.rt, c.u, 0.5);
        const next = hittableFoes(c.rt, c.u)
          .filter((e) => hexDistance(c.u, e) <= 4)
          .sort((a, b) => a.hp - b.hp)[0];
        if (!next) return;
        after(c, 0.4, () => {
          if (!isTargetable(next)) return;
          leapTo(c.rt, c.u, next);
          c.t = next;
          c.u.targetUid = next.uid;
          strike(0.7);
        });
      };
      strike(1);
    },
  },
  DA_Kennen19: {
    setup: () => ({
      takedown: (rt, u, _v, killed) => {
        if (killed) addGrowth(rt, u, "kennenKills", 1);
      },
    }),
    cast: (c) => {
      const inRange = sortByDistance(c.u.team, c.u, hittableFoes(c.rt, c.u).filter((e) => hexDistance(c.u, e) <= 3));
      const t = inRange[inRange.length - 1] ?? aim(c);
      if (!t) return;
      const path = foesInLine(c.rt, c.u, t, 3);
      leapTo(c.rt, c.u, t);
      c.u.targetUid = t.uid;
      const around = foesWithin(c.rt, c.u, c.u, 1);
      ring(c, c.u, 1.5);
      for (const e of new Set([...path, ...around])) hit(c, e, scaled(c.u, 0, byStar(c.u, [25, 35, 60])));
      after(c, 0.3, () => {
        if (!isTargetable(t)) return;
        beam(c.rt, c.u, t, c.u.def.skill.color, "lightning");
        hit(c, t, scaled(c.u, 0, byStar(c.u, [90, 135, 215])));
        const bonus = 2 * (c.u.growth.kennenKills ?? 0);
        if (bonus > 0 && t.alive) hit(c, t, bonus, "true");
      });
    },
  },
  // 릴리아: 꿈가루 중첩이 적은 적에게 다가가 중첩마다 16초 지속 피해
  DA_Lillia19: {
    setup: (_rt, u) => {
      addStats(u, { omnivamp: 18 });
    },
    cast: (c) => {
      const key = `dust_${c.u.uid}`;
      const t = sortByDistance(c.u.team, c.u, hittableFoes(c.rt, c.u).filter((e) => hexDistance(c.u, e) <= 4))
        .sort((a, b) => (a.mem[key] ?? 0) - (b.mem[key] ?? 0))[0] ?? aim(c);
      if (!t) return;
      leapTo(c.rt, c.u, t);
      c.u.targetUid = t.uid;
      ring(c, c.u, 1.5);
      for (const e of foesWithin(c.rt, c.u, c.u, 1)) {
        hit(c, e, scaled(c.u, 0, byStar(c.u, [20, 30, 45])));
        e.mem[key] = (e.mem[key] ?? 0) + 1;
        const tick = scaled(c.u, 0, byStar(c.u, [215, 325, 500])) / 16;
        for (let i = 1; i <= 16; i++) {
          scheduleFor(c.rt, c.u, i, (r) => {
            if (e.alive) skillHit(r, c.u, e, tick, "magic", { dot: true });
            if (i === 16) e.mem[key] = Math.max(0, (e.mem[key] ?? 1) - 1);
          });
        }
      }
    },
  },
  // 올라프: 불타는 도끼를 던지는 원거리 딜러
  DA_Olaf19: {
    cast: (c) => {
      c.u.empowered = {
        left: 3 + (c.n - 1),
        run: (rt, u, t) => {
          missile({ ...c, rt, u, t }, t);
          attackHit(rt, u, t, scaled(u, byStar(u, [165, 250, 400]), byStar(u, [15, 20, 30])), "physical");
        },
      };
    },
  },
  // 세트: 체력 14% 아래의 적을 처형하며 뒤로 밀어내 일직선의 적에게 피해(연쇄)
  DA_Sett19: {
    setup: () => ({
      outAmp: (_rt, u, t) => (u.biasUpgraded && t.def.role === "tank" ? 45 : 0),
    }),
    cast: (c) => {
      const knock = (victim: NonNullable<ReturnType<typeof aim>>, depth: number) => {
        if (depth > 8 || victim.isDummy || victim.hp / victim.maxHp >= 0.14) return;
        const pierced = foesInLine(c.rt, c.u, victim).filter((e) => e !== victim);
        execute(c.rt, c.u, victim);
        for (const e of pierced) {
          hit(c, e, scaled(c.u, byStar(c.u, [100, 150, 240])), "physical");
          if (e.alive) knock(e, depth + 1);
        }
      };
      const t = aim(c);
      if (!t) return;
      ring(c, t, 1, "slash");
      hit(c, t, scaled(c.u, byStar(c.u, [305, 460, 735]), byStar(c.u, [50, 75, 115])), "physical");
      if (t.alive) {
        knock(t, 0);
        if (t.alive) pushAway(c.rt, t, c.u, 1);
      }
    },
  },
};
