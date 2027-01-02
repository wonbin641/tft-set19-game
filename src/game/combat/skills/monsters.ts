import type { ArenaHex } from "../../types";
import { hexDistance } from "../../hex";
import { burn, schedule, stun } from "../damage";
import { beam, vfxOn } from "../fx";
import { foesInLine, foesWithin, hittableFoes, isTargetable, leapTo, nearestFoes, sortByDistance } from "../grid";
import { healUnit } from "../damage";
import { addStats } from "../stats";
import type { CombatRuntime, RuntimeUnit } from "../types";
import { aim, heal, hit, missile, ring, shield, type Cast, type SkillKit } from "./kit";

/** 몬스터 스킬: monsters.ts 에 적힌 유형과 수치로 동작한다 */
function castPattern(c: Cast): void {
  const spec = c.u.def.skill;
  const main = spec.baseValue[c.s] + (spec.adRatio ?? 0) * c.u.ad;
  const second = spec.secondaryValue?.[c.s] ?? 0;
  const radius = spec.radius ?? 1;
  const t = aim(c);
  if (!t || main <= 0) return;
  const strike = (e: RuntimeUnit, pct = 1) => {
    hit(c, e, main * pct, spec.damageType);
    if (spec.ccDuration && e.alive) stun(c.rt, e, spec.ccDuration, c.u);
  };
  switch (spec.pattern) {
    case "shield_slam": {
      shield(c, second, 6);
      ring(c, c.u, radius + 0.6);
      const near = foesWithin(c.rt, c.u, c.u, Math.max(radius, hexDistance(c.u, t)));
      near.slice(0, 5).forEach((e) => strike(e));
      return;
    }
    case "aoe_circle": {
      const center: ArenaHex = hexDistance(c.u, t) <= 1 ? { row: c.u.row, col: c.u.col } : { row: t.row, col: t.col };
      shield(c, second, 6);
      ring(c, t, radius + 0.6, "blast");
      for (const e of foesWithin(c.rt, c.u, center, radius)) strike(e);
      return;
    }
    case "assassin_leap":
    case "execute_reset": {
      const list = hittableFoes(c.rt, c.u);
      const prey = spec.pattern === "execute_reset"
        ? [...list].sort((a, b) => a.hp - b.hp)[0]
        : sortByDistance(c.u.team, c.u, list).pop();
      if (!prey) return;
      leapTo(c.rt, c.u, prey);
      c.u.targetUid = prey.uid;
      vfxOn(c.rt, "slash", prey, 0.9, spec.color, 0.42);
      strike(prey);
      return;
    }
    case "multi_missile":
    case "ricochet_barrage":
    case "chain_lightning":
      nearestFoes(c.rt, c.u, spec.targets ?? 3).forEach((e, i) => {
        missile(c, e);
        strike(e, spec.pattern === "ricochet_barrage" && i > 0 ? 0.72 : 1);
      });
      return;
    case "line_wave":
      beam(c.rt, c.u, t, spec.color);
      for (const e of foesInLine(c.rt, c.u, t)) strike(e);
      return;
    case "heal_nova":
      ring(c, c.u, 2.2);
      heal(c, second);
      for (const e of nearestFoes(c.rt, c.u, 4, t)) strike(e);
      return;
    case "global_requiem":
      shield(c, second, 6);
      for (const e of hittableFoes(c.rt, c.u).sort((a, b) => a.hp - b.hp).slice(0, spec.targets ?? 4)) {
        vfxOn(c.rt, "lightning", e, 0.85, spec.color, 0.55);
        strike(e);
      }
      return;
    case "frenzy_buff":
      addStats(c.u, { asPct: 45, omnivamp: 10 });
      shield(c, second, 6);
      strike(t);
      return;
    default:
      shield(c, second, 6);
      missile(c, t);
      strike(t);
  }
}

/** 몬스터마다의 특징(돌거북 결속, 칼날부리 격분, 늑대 기습, 용의 화염) */
export function monsterKit(u: RuntimeUnit): SkillKit {
  const gimmick = (u.def as { monsterGimmick?: string }).monsterGimmick;
  const mates = (rt: CombatRuntime, x: RuntimeUnit) =>
    rt.internalUnits.filter((o) => o.alive && o !== x && o.team === x.team && o.isMonster);
  return {
    setup: (rt, x) => {
      if (gimmick === "wolf_ambush") {
        schedule(rt, 0.15, (r) => {
          if (!x.alive) return;
          const prey = sortByDistance(x.team, x, hittableFoes(r, x)).pop();
          if (!prey || !isTargetable(prey)) return;
          leapTo(r, x, prey);
          x.targetUid = prey.uid;
        });
      }
      if (gimmick === "krug_brotherhood") {
        return {
          death: (r, v) => {
            for (const o of mates(r, v)) {
              healUnit(r, o, o.maxHp - o.hp);
              vfxOn(r, "heal", o, 0.9, "#4ade80", 0.5);
            }
          },
        };
      }
      if (gimmick === "raptor_enrage") {
        return {
          death: (r, v) => {
            for (const o of mates(r, v)) {
              addStats(o, { asPct: 25, adPct: 20 });
              healUnit(r, o, 220);
              vfxOn(r, "ring", o, 0.9, "#ef4444", 0.5);
            }
          },
        };
      }
      return undefined;
    },
    cast: (c) => {
      castPattern(c);
      if (gimmick === "dragon_breath") {
        for (const e of nearestFoes(c.rt, c.u, 3)) burn(c.rt, e, 8, c.u);
      }
    },
  };
}
