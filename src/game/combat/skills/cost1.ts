import type { ArenaHex } from "../../types";
import { addGrowth, charm, healUnit, loseHp, scheduleFor, slow, stun, weaken } from "../damage";
import { addFloatingText, vfxOn } from "../fx";
import { alliesWithin, farthestFoe, foesInLine, foesWithin, isTargetable, nearestFoes, sortByDistance } from "../grid";
import { addStats } from "../stats";
import type { RuntimeUnit } from "../types";
import {
  aim, after, attackHit, encore, heal, hit, missile, repeat, ring, shield, skillHit, topDamageFoe, val,
  type SkillKit,
} from "./kit";

export const COST1: Record<string, SkillKit> = {
  // 엘리스: 첫 사용에 거미 변신(체력), 이후 회복. 최고 피해 적을 향한 거미줄의 첫 적중 대상 기절
  DA_Elise19: {
    cast: (c) => {
      if (c.n === 1) addStats(c.u, { hp: val(c.u, 0) });
      else heal(c, val(c.u, 2));
      const aimAt = topDamageFoe(c.rt, c.u) ?? aim(c);
      if (!aimAt) return;
      const first = foesInLine(c.rt, c.u, aimAt)[0] ?? aimAt;
      missile(c, first);
      hit(c, first, val(c.u, 1));
      stun(c.rt, first, 1.5, c.u);
    },
  },
  // 나르: 3번째 기본 공격이 바위로 바뀌고 공격 속도가 계속 쌓인다
  DA_Gnar19: {
    cast: (c) => {
      const t = aim(c);
      if (!t) return;
      missile(c, t);
      attackHit(c.rt, c.u, t, val(c.u, 0), "physical");
      addStats(c.u, { asPct: 9 * (c.u.ap / 100) });
    },
  },
  DA_Katarina19: {
    cast: (c) => {
      ring(c, c.u, 1.5);
      for (const e of foesWithin(c.rt, c.u, c.u, 1)) {
        hit(c, e, val(c.u, 0));
        charm(c.rt, e, 8, c.u);
      }
      after(c, 0.2, () => {
        const t = aim(c);
        if (!t) return;
        ring(c, t, 0.9, "slash");
        hit(c, t, val(c.u, 1));
        charm(c.rt, t, 8, c.u);
      });
    },
  },
  DA_Kayn19: {
    setup: () => ({
      // HEARTSTEEL 강화: 체력 70%에서 그림자 암살자로 변신
      below: {
        ratio: 0.7,
        run: (rt, u) => {
          if (!u.biasUpgraded) return;
          u.mem.shadow = 1;
          u.stealthTimer = Math.max(u.stealthTimer, 1);
          addFloatingText(rt, u, "그림자 암살자!", "#f43f5e", true);
        },
      },
      dealt: (rt, u, t, h) => {
        if (!u.mem.shadow || h.proc || h.dot || !t.alive) return;
        skillHit(rt, u, t, h.raw * 0.35, "magic", { proc: true });
      },
    }),
    cast: (c) => {
      const t = aim(c);
      if (!t) return;
      const line = foesInLine(c.rt, c.u, t, 2);
      ring(c, t, 1, "slash");
      for (const e of line.length > 0 ? line : [t]) hit(c, e, val(c.u, 0), "physical");
    },
  },
  // 케넨: 마나가 없고 받는 피해를 고정치로 줄이며 매초 주변을 감전시킨다
  DA_Kennen19: {
    setup: (_rt, u) => {
      u.flatBlock = (x) => val(x, 0);
      return {
        every: {
          sec: 1,
          run: (rt, x) => {
            for (const e of foesWithin(rt, x, x, 1)) skillHit(rt, x, e, val(x, 1));
          },
        },
      };
    },
  },
  DA_Kobuko19: {
    setup: (rt, u) => {
      // 가장 강한 코부코만 하이퍼팝 열광의 75%만큼 체력을 얻는다
      if (rt.teams[u.team].mem.kobukoHyped) return;
      rt.teams[u.team].mem.kobukoHyped = 1;
      addStats(u, { hp: 0.75 * (rt.teams[u.team].ctx.traitState.hype ?? 0) });
    },
    cast: (c) => repeat(c, 8, 1, () => heal(c, val(c.u, 0)), 1),
  },
  DA_Lillia19: {
    cast: (c) => {
      heal(c, val(c.u, 0));
      const t = aim(c);
      if (!t) return;
      ring(c, t, 1.5, "blast");
      for (const e of foesWithin(c.rt, c.u, t, 1)) {
        hit(c, e, val(c.u, 1));
        weaken(e, 10, 5);
      }
    },
  },
  DA_Neeko19: {
    setup: () => ({
      takedown: (rt, u, _v, killed) => {
        if (!killed) return;
        addGrowth(rt, u, "ap", 1);
        addStats(u, { ap: 1 });
      },
    }),
    cast: (c) => {
      const stalk = (power: number) => {
        const t = aim(c);
        if (!t) return;
        missile(c, t);
        hit(c, t, val(c.u, 0) * power);
      };
      repeat(c, 3, 0.2, () => stalk(1));
      encore(c, 0.6, stalk);
    },
  },
  // 올라프: 공격할 때 회복. 쓰러지면 한 번 되살아나 체력을 잃으며 싸운다
  DA_Olaf19: {
    setup: () => ({
      attack: (rt, u) => {
        healUnit(rt, u, val(u, 0));
      },
      lethal: (rt, u) => {
        if (u.mem.ragnarok) return false;
        u.mem.ragnarok = 1;
        u.hp = u.maxHp;
        u.stunTimer = 0;
        addStats(u, { asPct: 100 });
        vfxOn(rt, "ring", u, 1, "#ef4444", 0.55);
        addFloatingText(rt, u, "라그나로크!", "#ef4444", true);
        // 매초 최대 체력의 22%를 0.25초마다 나눠 잃는다
        const drain = (r: typeof rt) => {
          loseHp(r, u, u.maxHp * 0.055);
          scheduleFor(r, u, 0.25, drain);
        };
        scheduleFor(rt, u, 0.25, drain);
        return true;
      },
    }),
  },
  DA_Sett19: {
    setup: () => ({
      every: {
        sec: 4,
        run: (rt, u) => {
          if (!u.biasUpgraded) return;
          healUnit(rt, u, u.maxHp * 0.04 * (2 - u.hp / u.maxHp));
        },
      },
    }),
    cast: (c) => {
      heal(c, val(c.u, 0));
      repeat(c, 2, 0.2, () => {
        const t = aim(c);
        if (t) hit(c, t, val(c.u, 1), "physical");
      });
    },
  },
  DA_Taric19: {
    cast: (c) => {
      ring(c, c.u, 1.6, "shield");
      for (const a of alliesWithin(c.rt, c.u, c.u, 1)) {
        if (a === c.u || a.damageTaken > 0) shield(c, val(c.u, 0), 4, a);
      }
    },
  },
  DA_Varus19: {
    cast: (c) => {
      const volley = (power: number) => {
        const t = aim(c);
        if (!t) return;
        missile(c, t, "arrow");
        for (const e of foesWithin(c.rt, c.u, t, 1)) {
          hit(c, e, val(c.u, e === t ? 0 : 1) * power, "physical");
          slow(e, 20, 4);
        }
      };
      volley(1);
      encore(c, 0.25, volley);
    },
  },
  // 유나라: 쓸 때마다 전투가 끝날 때까지 기본 공격이 쏘는 구체가 하나씩 늘어난다
  DA_Yunara19: {
    setup: () => ({
      attack: (rt, u, t) => {
        const orbs = u.castCount;
        if (orbs <= 0) return;
        const list = nearestFoes(rt, u, orbs, t);
        for (let i = 0; i < orbs && list.length > 0; i++) {
          skillHit(rt, u, list[i % list.length], val(u, 0), "physical", { crit: true });
        }
      },
    }),
    cast: (c) => ring(c, c.u, 0.9),
  },
  DA_Ziggs19: {
    setup: () => ({
      attack: (rt, u, t) => {
        skillHit(rt, u, t, val(u, 0));
      },
    }),
    cast: (c) => {
      const t = aim(c);
      if (!t) return;
      missile(c, t);
      ring(c, t, 1.4, "blast");
      for (const e of foesWithin(c.rt, c.u, t, 1)) hit(c, e, val(c.u, e === t ? 1 : 2));
    },
  },
  // 조이: 가장 먼 적을 향해 날아가 처음 맞은 적에게 피해. 쓰러지면 초과 피해가 다음 적에게 튕긴다
  DA_Zoe19: {
    cast: (c) => {
      const far = farthestFoe(c.rt, c.u);
      if (!far) return;
      const path = foesInLine(c.rt, c.u, far);
      let cur: typeof far | undefined = path[0] ?? far;
      let dmg = val(c.u, 0);
      const seen = new Set<string>();
      while (cur && dmg > 1) {
        seen.add(cur.uid);
        missile(c, cur, "note");
        hit(c, cur, dmg);
        if (cur.alive) return;
        dmg = c.rt.lastOverkill;
        const from: RuntimeUnit | ArenaHex = cur;
        cur = path.find((e) => isTargetable(e) && !seen.has(e.uid))
          ?? sortByDistance(c.u.team, from, nearestFoes(c.rt, c.u, 10, from)).find((e) => !seen.has(e.uid));
      }
    },
  },
};
