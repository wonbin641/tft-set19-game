import type { ArenaHex } from "../types";
import { recommendedItemsFor } from "../recommend";
import { hexDistance, hexToLogical, playerBoardToAllyArena, playerBoardToEnemyArena } from "../hex";
import { getItemDef } from "../items";
import {
  ARCANIST, BEACH_POP, BODYGUARD, BODYGUARD_TEAM, CHOREOGRAPHER, CLASSICAL, COLLAB, ENCORE, FRONTMAN,
  HEARTSTEEL_BONUS, HEARTSTEEL_EMBLEM_DR, HITMAKER, HYPERPOP, ILLBEATS_DB, ILLBEATS_GOLD, IONIC_HP, JAZZ,
  JUGGERNAUT, PENTAKILL, PRODIGY, RENEGADE, SLAYER, SWIFTSTRIKER, TRICKSHOT, TRUE_DAMAGE,
  atBreakpoint, illbeatsSum, type IllbeatsKind,
} from "../traitData";
import { instrumentHexes, managerHexes } from "../traits";
import {
  addGrowth, addShield, bumpCounter, burn, dealDamage, execute, gainMana, healUnit, stun,
} from "./damage";
import { attach } from "./effects";
import { addFloatingText, addVfx, beam, vfxOn } from "./fx";
import {
  alliesOf, hittableFoes, nearestFoes, sortByDistance, startedFront,
} from "./grid";
import { skillHit } from "./skills/kit";
import { addStats, addTimed, removeTimed } from "./stats";
import { raiseGhoul, summonIdol, summonRakanClones } from "./summons";
import type { CombatRuntime, RuntimeUnit, StatBlock, Team, TeamState } from "./types";
import { NO_LIMIT } from "./types";

interface TraitCtx {
  rt: CombatRuntime;
  team: TeamState;
  bp: number;
  /** 이 특성을 가진 기물 */
  members: RuntimeUnit[];
  /** 팀의 모든 챔피언(훈련 봇·소환물 제외) */
  allies: RuntimeUnit[];
}

/** 아이템 → 별 → 비용 순으로 강한 기물부터 */
export function byStrength(list: RuntimeUnit[]): RuntimeUnit[] {
  return [...list].sort(
    (a, b) =>
      b.items.length - a.items.length ||
      b.star - a.star ||
      b.def.cost - a.def.cost ||
      b.maxHp - a.maxHp ||
      a.spawnRow * 10 + a.spawnCol - (b.spawnRow * 10 + b.spawnCol),
  );
}

const strongest = (list: RuntimeUnit[], defId: string): RuntimeUnit | undefined =>
  byStrength(list.filter((u) => u.defId === defId))[0];

function teamEvery(team: TeamState, sec: number, run: (rt: CombatRuntime) => void, first = sec): void {
  team.every.push({ sec, left: first, run });
}

function scaleBlock(b: StatBlock, k: number): StatBlock {
  const out: StatBlock = {};
  for (const key in b) out[key as keyof StatBlock] = (b[key as keyof StatBlock] ?? 0) * k;
  return out;
}

/** 일류 비트 믹스: 직접 정하지 않았으면 주력 딜러에 맞춰 나눈다 */
export function illbeatsMix(
  db: number,
  state: Record<string, number>,
  carryIsPhysical: boolean,
): Record<IllbeatsKind, number> {
  const mix = { ad: state.mixAd ?? 0, ap: state.mixAp ?? 0, hp: state.mixHp ?? 0, gold: state.mixGold ?? 0 };
  const used = mix.ad + mix.ap + mix.hp + mix.gold;
  if (used > 0 && used <= db) return mix;
  const main = Math.min(10, db);
  return carryIsPhysical
    ? { ad: main, ap: 0, hp: db - main, gold: 0 }
    : { ad: 0, ap: main, hp: db - main, gold: 0 };
}

const TRAIT_EFFECTS: Record<string, (c: TraitCtx) => void> = {
  // ---------------------------------------------------------------- 계열
  "Gu Feng": ({ rt, team, bp, members }) => {
    const lv = team.ctx.level;
    for (const u of members) {
      addStats(u, {
        adPct: 2 * lv, ap: 2 * lv, armor: 2 * lv, mr: 2 * lv,
        hpPct: bp >= 3 ? 2 * lv : 0,
      });
    }
    if (bp < 4) return;
    const scroll = team.ctx.traitState.gufengScroll ?? 0;
    const holder = byStrength(members)[0];
    if (!holder || scroll === 0) return;
    if (scroll === 1) {
      addStats(holder, { adPct: 20, ap: 20, omnivamp: 15, manaRegen: 3 });
      addFloatingText(rt, holder, "야수의 두루마리", "#2dd4bf");
    } else if (holder.items.length < 3) {
      // 천상의 기도: 라운드마다 추천 아이템 1개. 어떤 아이템인지는 build.ts 가 미리 넣는다
      addFloatingText(rt, holder, "천상의 기도", "#2dd4bf");
    }
  },

  Rock: ({ rt, team, bp, members }) => {
    const stars = members.reduce((n, u) => n + u.star, 0);
    const idol = summonIdol(rt, team.team, bp, stars);
    if (bp >= 4) {
      for (const u of members) {
        attach(u, { dealt: (r, x, _t, h) => void healUnit(r, x, h.amount * 0.1) });
      }
    }
    if (bp >= 7 && idol) {
      // 우상이 살아 있는 동안 3초마다 그사이 락 챔피언이 입힌 피해의 18%를 탄환 2개로
      team.mem.rockDealt = 0;
      team.onAllyDealt.push((_r, a, _t, h) => {
        if (a.traitsEn.has("Rock") && !h.proc) team.mem.rockDealt += h.amount;
      });
      attach(idol, {
        every: {
          sec: 3,
          run: (r, u) => {
            const dmg = team.mem.rockDealt * 0.18;
            team.mem.rockDealt = 0;
            if (dmg <= 1) return;
            for (const e of nearestFoes(r, u, 2)) {
              beam(r, u, e, "#f97316");
              skillHit(r, u, e, dmg, "magic", { proc: true });
            }
          },
        },
      });
    }
  },

  "Beach Pop": ({ rt, team, bp, members, allies }) => {
    const row = atBreakpoint(BEACH_POP, bp)!;
    const toArena = team.team === "ally" ? playerBoardToAllyArena : playerBoardToEnemyArena;
    const units = allies.map((u) => ({
      pos: toBoard(team.team, u),
      beach: u.traitsEn.has("Beach Pop"),
    }));
    const hexes = instrumentHexes(units, team.traits).map(toArena);
    rt.spotlightHexes.push(...hexes);
    const empowered = allies.filter((u) => hexes.some((h) => hexDistance(h, { row: u.spawnRow, col: u.spawnCol }) <= 1));
    for (const u of empowered) {
      u.onSpotlight = true;
      const beach = u.traitsEn.has("Beach Pop");
      if (beach) {
        addStats(u, { asPct: row.asPct });
        bumpCounter(rt, u, "beachEmpowered", 1);
      }
      attach(u, {
        every: {
          sec: 3,
          run: (r, x) => {
            healUnit(r, x, x.maxHp * 0.02);
            if (beach) gainMana(r, x, row.mana);
          },
        },
      });
    }
    if (bp >= 7) {
      teamEvery(team, 10, (r) => {
        for (const u of members) {
          if (!u.alive) continue;
          healUnit(r, u, u.maxHp * 0.2);
          gainMana(r, u, 30);
          vfxOn(r, "heal", u, 1, "#38bdf8", 0.5);
        }
      });
    }
  },

  Illbeats: ({ rt, team, bp, allies }) => {
    const db = atBreakpoint(ILLBEATS_DB, bp)!;
    const carry = byStrength(allies.filter((u) => u.def.role !== "tank"))[0];
    const mix = illbeatsMix(db, team.ctx.traitState, (carry?.def.skill.damageType ?? "physical") === "physical");
    const power = bp >= 4 ? 1.5 : 1;
    const block: StatBlock = {
      adPct: illbeatsSum("ad", mix.ad) * power,
      ap: illbeatsSum("ap", mix.ap) * power,
      hpPct: illbeatsSum("hp", mix.hp) * power,
    };
    const goldChance = illbeatsSum("gold", mix.gold) * power;
    for (const u of allies) {
      const share = u.traitsEn.has("Illbeats") ? 1 : 0.5;
      addStats(u, scaleBlock(block, share));
      if (goldChance > 0) {
        attach(u, {
          takedown: (r, x, _v, killed) => {
            if (!killed || r.rng() * 100 >= goldChance * share) return;
            const gold = ILLBEATS_GOLD[Math.min(ILLBEATS_GOLD.length - 1, Math.max(0, rt.stage - 1))];
            team.report.gold += gold;
            addFloatingText(r, x, `+${gold}골드`, "#fde047");
          },
        });
      }
    }
  },

  Jazz: ({ team, bp, allies }) => {
    const per = atBreakpoint(JAZZ, bp)!;
    const dig = team.ctx.augments.includes("da_jazz19_digonthis");
    for (const u of allies) {
      const jazz = u.traitsEn.has("Jazz");
      const k = (jazz && bp >= 4 ? 1.5 : 1) + (jazz && dig ? 2.2 : 0);
      addStats(u, { hpPct: per * team.activeTraitCount * k, amp: per * team.activeTraitCount * k });
    }
  },

  Classical: ({ team, bp, members }) => {
    const base = atBreakpoint(CLASSICAL, bp)!;
    for (const u of members) {
      attach(u, {
        outAmp: () => base + Math.floor((team.report.counters.charmSeconds ?? 0) / 6),
      });
    }
    if (bp >= 4) {
      team.onEnemyDeath.push((r, victim) => {
        if (victim.charmTimer <= 0) return;
        for (const u of members) healUnit(r, u, u.maxHp * 0.08);
        if (bp >= 6 && !r.isPve && !victim.isSummon && !victim.isDummy && r.rng() < 0.15) {
          team.report.units.push({ defId: victim.defId, star: 1 });
        }
      });
    }
  },

  Pentakill: ({ team, bp, members, allies }) => {
    const row = atBreakpoint(PENTAKILL, bp)!;
    for (const u of members) addStats(u, { adPct: row.power, ap: row.power });
    team.mem.pentakillLeft = row.executes;
    teamEvery(team, 0.1, (r) => {
      for (const e of r.internalUnits) {
        if (team.mem.pentakillLeft <= 0) return;
        if (!e.alive || e.team === team.team || e.isSummon || e.isDummy || e.invulnTimer > 0) continue;
        if (e.hp / e.maxHp >= 0.1) continue;
        const reaper = sortByDistance(team.team, e, members.filter((u) => u.alive))[0] ??
          allies.find((u) => u.alive);
        if (!reaper) return;
        const at: ArenaHex = { row: e.row, col: e.col };
        if (!execute(r, reaper, e)) continue;
        bumpCounter(r, reaper, "pentakillExecutes", 1);
        const first = team.mem.pentakillLeft === row.executes;
        team.mem.pentakillLeft -= 1;
        raiseGhoul(r, team.team, at, bp >= 7 && first);
      }
    }, 0.1);
    // 프리즘 퀘스트를 마치면 구울의 포효: 매초 모든 적에게 체력 비례 피해, 밴드 회복
    if (bp >= 7 && team.ctx.traitState.questPentakillDone) {
      teamEvery(team, 1, (r) => {
        const src = members.find((u) => u.alive);
        if (!src) return;
        for (const e of hittableFoes(r, src)) skillHit(r, src, e, e.maxHp * 0.11, "physical", { proc: true });
        for (const u of members) healUnit(r, u, u.maxHp * 0.1);
      });
    }
  },

  Hyperpop: ({ bp, members }) => {
    const row = atBreakpoint(HYPERPOP, bp)!;
    for (const u of members) {
      addStats(u, { hp: row.hp, asPct: row.asPct });
      attach(u, { takedown: (r, x) => bumpCounter(r, x, "hyperpopTakedowns", 1) });
    }
  },

  // EDM 의 광선과 추가 타격은 잭스·바이의 스킬(cost2.ts, cost5.ts)이 이 단계를 확인해 쓴다
  EDM: () => undefined,

  Heartsteel: ({ rt, team, bp, members, allies }) => {
    const augs = team.ctx.augments;
    const uniq = new Map<string, StatBlock>();
    let emblems = 0;
    for (const u of members) {
      const b = HEARTSTEEL_BONUS[u.defId];
      if (b) uniq.set(u.defId, b.stats);
      if (!u.traitsOwn.has("Heartsteel") && u.defId !== "DA_Sona19") emblems += 1;
    }
    const sum: StatBlock = {};
    for (const b of uniq.values()) {
      for (const k in b) sum[k as keyof StatBlock] = (sum[k as keyof StatBlock] ?? 0) + (b[k as keyof StatBlock] ?? 0);
    }
    if (emblems > 0) sum.dr = HEARTSTEEL_EMBLEM_DR * emblems;
    const quest = Boolean(team.ctx.traitState.questHeartsteelDone) && bp >= 7;
    const small = augs.includes("da_augment19_heartsteel_smallsquad") && new Set(members.map((u) => u.defId)).size <= 3;
    for (const u of allies) {
      const hs = u.traitsEn.has("Heartsteel");
      let k = 1;
      if (hs && bp >= 7) k += 1.2;
      if (hs && u.biasUpgraded && u.items.includes("DA_Heartsteel19_Emblem")) k += 1.25;
      if (hs && small) k += 1.4;
      if (u.biasUpgraded && augs.includes("da_augment19_heartsteel_bigsolo")) k += 1.5;
      addStats(u, scaleBlock(sum, k));
      if (hs && quest) addStats(u, { adPct: 75, ap: 75, armor: 75, mr: 75, asPct: 50 });
    }
    if (quest) {
      // 심쿵 주의: 밴드 차량이 모든 적을 기절시키고 최대 체력의 40% 피해
      teamEvery(team, NO_LIMIT, (r) => {
        const src = members.find((u) => u.alive);
        if (!src) return;
        addFloatingText(r, src, "HEARTSTEEL 컴백!", "#f43f5e", true);
        for (const e of hittableFoes(r, src)) {
          stun(r, e, 1.5, src);
          skillHit(r, src, e, e.maxHp * 0.4, "physical", { proc: true });
        }
      }, 3);
    }
  },

  "Ionic Spark": ({ team, bp, members }) => {
    const hp = atBreakpoint(IONIC_HP, bp)!;
    for (const u of members) addStats(u, { hp });
    team.mem.ionicTurn = 0;
    teamEvery(team, 4, (r) => {
      const live = members.filter((u) => u.alive);
      if (live.length === 0) return;
      for (const u of live) {
        healUnit(r, u, u.maxHp * 0.02);
        addStats(u, { asPct: 7 });
        vfxOn(r, "heal", u, 0.7, "#e879f9", 0.4);
        bumpCounter(r, u, "ionicGifts", 1);
      }
      if (bp >= 5) {
        // 맞춤형 선물은 한 번에 한 명씩 차례로 받는다
        const u = live[team.mem.ionicTurn % live.length];
        team.mem.ionicTurn += 1;
        addStats(u, u.def.skill.damageType === "physical" ? { adPct: 25 } : { ap: 25 });
        addFloatingText(r, u, "맞춤 선물!", "#e879f9");
        bumpCounter(r, u, "ionicGifts", 1);
      }
    });
    if (bp >= 10) {
      // 팬들의 무대 난입: 1.5초마다 세 번
      for (let i = 0; i < 3; i++) {
        teamEvery(team, NO_LIMIT, (r) => {
          const src = members.find((u) => u.alive);
          if (!src) return;
          for (const e of hittableFoes(r, src)) skillHit(r, src, e, 575, "magic", { proc: true });
        }, 2 + 1.5 * i);
      }
    }
  },

  "K/DA": ({ team, bp, members }) => {
    const k = bp >= 10 ? 1.25 : 1;
    for (const u of members) u.manaCostCutPct += 8 * k;
    const perform = (r: CombatRuntime) => {
      const live = members.filter((u) => u.alive);
      const lead = live[0];
      if (!lead) return;
      for (const u of live) {
        vfxOn(r, "ring", u, 1.1, "#c084fc", 0.5);
        if (bp >= 5) addShield(r, u, u.maxHp * 0.12 * k, 8);
        if (bp >= 7) addTimed(u, "kdaVillain", { asPct: 45 * k }, 8, { decay: true });
      }
      const foes = hittableFoes(r, lead);
      if (bp >= 13) for (const e of foes) stun(r, e, 0.8, lead);
      if (bp >= 15) {
        for (let i = 1; i <= 8; i++) {
          r.tasks.push({
            at: r.elapsed + i,
            run: (r2) => {
              const src = members.find((u) => u.alive);
              if (!src) return;
              for (const e of foes) {
                if (e.alive) dealDamage(r2, src, e, e.maxHp * 0.01, "magic", { dot: true, proc: true });
              }
            },
          });
        }
      }
    };
    teamEvery(team, NO_LIMIT, perform, 0);
    teamEvery(team, NO_LIMIT, perform, 8);
    if (bp >= 21) {
      // GIRLS: 2.5초마다 비용이 낮은 멤버부터 4성으로
      const queue = [...members].sort((a, b) => a.def.cost - b.def.cost || a.spawnRow * 10 + a.spawnCol - (b.spawnRow * 10 + b.spawnCol));
      teamEvery(team, 2.5, (r) => {
        const u = queue.find((x) => x.alive && !x.ascended);
        if (!u) return;
        u.ascended = true;
        u.baseHp = Math.round(u.baseHp * 1.8);
        u.baseAd = Math.round(u.baseAd * 1.5);
        addStats(u, {});
        addFloatingText(r, u, "4성 승천!", "#fde047", true);
        vfxOn(r, "star_up", u, 1.2, "#fde047", 0.8);
      });
    }
  },

  "R&B": ({ team, bp, allies }) => {
    for (const u of allies) attach(u, { inMult: (_r, _u, _a, o) => (o.skill ? 0.94 : 1) });
    if (bp < 2) return;
    const mel = strongest(allies, "DA_Mel19");
    const rell = strongest(allies, "DA_Rell19");
    if (!mel || !rell) return;
    addRedirect(team, (r, victim, amount, attacker) => {
      if (victim !== mel || !rell.alive) return amount;
      dealDamage(r, attacker, rell, amount * 0.7, "true", { flat: true, proc: true });
      return Math.round(amount * 0.3);
    });
    attach(mel, { dealt: (r, _u, _t, h) => void (rell.alive && healUnit(r, rell, h.amount * 0.25)) });
  },

  "True Damage": ({ rt, team, bp, members }) => {
    const row = atBreakpoint(TRUE_DAMAGE, bp)!;
    const sideB = Boolean(team.ctx.traitState.tdSideB);
    const quest = bp >= 5 && Boolean(team.ctx.traitState.questTrueDamageDone);
    const pct = quest ? 99 : sideB ? 0 : row.pct;
    for (const u of members) {
      attach(u, {
        dealt: (r, x, t, h) => {
          if (pct <= 0 || h.proc || h.type === "true" || !t.alive) return;
          dealDamage(r, x, t, (h.amount * pct) / 100, "true", { proc: true });
        },
        takedown: (r, x, _v, killed) => {
          if (!killed) return;
          bumpCounter(r, x, "trueDamageKills", 1);
          if (quest && sideB) team.report.gold += 3;
        },
      });
    }
    if (!quest) return;
    if (sideB) {
      for (const u of members) addStats(u, { hp: 2000 });
      teamEvery(team, 1.935, (r) => {
        for (const u of members) healUnit(r, u, u.maxHp * 0.1);
      });
    } else {
      teamEvery(team, 1.935, (r) => {
        const src = members.find((u) => u.alive);
        if (!src) return;
        for (const e of hittableFoes(r, src)) dealDamage(r, src, e, 400, "true", { proc: true });
      });
    }
    addVfx(rt, "ring", 3, 3, 3, "#22d3ee", 0.6);
  },

  // ---------------------------------------------------------------- 직업
  Bodyguard: ({ team, bp, members, allies }) => {
    const own = atBreakpoint(BODYGUARD, bp)!;
    for (const u of members) addStats(u, { armor: own, mr: own });
    for (const u of allies) addTimed(u, "bodyguard", { armor: BODYGUARD_TEAM, mr: BODYGUARD_TEAM }, NO_LIMIT);
    team.onAllyDeath.push((_r, victim) => {
      if (!victim.traitsEn.has("Bodyguard") || members.some((u) => u.alive)) return;
      for (const u of allies) removeTimed(u, "bodyguard");
    });
  },

  Manager: ({ rt, team, bp, allies }) => {
    const toArena = team.team === "ally" ? playerBoardToAllyArena : playerBoardToEnemyArena;
    const augs = team.ctx.augments;
    const stakeholder = augs.some((a) => a.startsWith("da_augment19_manager_stakeholdermeeting"));
    const track = augs.some((a) => a.startsWith("da_augment19_manager_managementtrack"));
    const hexes = managerHexes(team.traits, augs).map(toArena);
    rt.spotlightHexes.push(...hexes);
    for (const u of allies) {
      if (!hexes.some((h) => h.row === u.spawnRow && h.col === u.spawnCol)) continue;
      u.onSpotlight = true;
      const isManager = u.traitsEn.has("Manager");
      const k = stakeholder && isManager ? 1.5 : 1;
      if (stakeholder && isManager) addStats(u, { hpPct: 10 });
      const shine = (r: CombatRuntime, x: RuntimeUnit) => {
        addStats(x, { adPct: 6 * k, ap: 6 * k });
        vfxOn(r, "ring", x, 0.9, "#fde047", 0.4);
        if (bp >= 3) gainMana(r, x, 8 * k);
        let gold = bp >= 4 ? 1 : 0;
        if (track && r.rng() < 0.5) {
          gold += 1;
          bumpCounter(r, x, "managerGold", 1);
        }
        if (gold > 0) {
          team.report.gold += gold;
          addFloatingText(r, x, `+${gold}골드`, "#fde047");
        }
      };
      attach(u, { every: { sec: 5, first: 0, run: shine } });
    }
  },

  Renegade: ({ bp, members }) => {
    const row = atBreakpoint(RENEGADE, bp)!;
    for (const u of members) {
      addStats(u, { precision: 1, crit: row.crit, critDmg: row.critDmg, dr: bp >= 5 ? 10 : 0 });
    }
  },

  Arcanist: ({ bp, allies }) => {
    const row = atBreakpoint(ARCANIST, bp)!;
    for (const u of allies) addStats(u, { ap: u.traitsEn.has("Arcanist") ? row.own : row.team });
  },

  Hitmaker: ({ rt, team, bp, members }) => {
    const row = atBreakpoint(HITMAKER, bp)!;
    for (const u of members) addStats(u, { adPct: 12 });
    const extra = members.filter((u) => u.items.includes("DA_Hitmaker19_Emblem")).length;
    for (const u of byStrength(members).slice(0, row.tycoons + extra)) {
      addStats(u, { adPct: row.adPct });
      u.mem.tycoon = 1;
      bumpCounter(rt, u, "tycoons", 1);
    }
    team.mem.tycoons = row.tycoons + extra;
  },

  Prodigy: ({ team, bp, allies }) => {
    const own = atBreakpoint(PRODIGY, bp)!;
    for (const u of allies) addStats(u, { manaRegen: 1 + (u.traitsEn.has("Prodigy") ? own : 0) });
    if (bp < 5) return;
    team.onAllyDealt.push((r, a, _t, h) => {
      if (!a.traitsEn.has("Prodigy") || !h.skill || h.basic) return;
      const low = alliesOf(r, team.team).filter((u) => !u.isDummy).sort((x, y) => x.hp / x.maxHp - y.hp / y.maxHp)[0];
      if (low) healUnit(r, low, h.amount * 0.1, a);
    });
  },

  Swiftstriker: ({ bp, members, allies }) => {
    const per = atBreakpoint(SWIFTSTRIKER, bp)!;
    for (const u of allies) addStats(u, { asPct: 10 });
    for (const u of members) {
      attach(u, {
        every: {
          sec: 2,
          run: (_r, x) => {
            if ((x.mem.swiftStacks ?? 0) >= 5) return;
            x.mem.swiftStacks = (x.mem.swiftStacks ?? 0) + 1;
            addStats(x, { asPct: per });
          },
        },
      });
    }
  },

  Choreographer: ({ bp, allies }) => {
    const row = atBreakpoint(CHOREOGRAPHER, bp)!;
    for (const u of allies) {
      const k = u.traitsEn.has("Choreographer") ? 2 : 1;
      if (startedFront(u)) attach(u, { start: (r, x) => addShield(r, x, row.shield * k, NO_LIMIT) });
      else addStats(u, { amp: row.amp * k });
    }
  },

  Encore: ({ bp, members }) => {
    for (const u of members) u.encorePower = atBreakpoint(ENCORE, bp)! / 100;
  },

  Trickshot: ({ bp, members }) => {
    const row = atBreakpoint(TRICKSHOT, bp)!;
    for (const u of members) {
      attach(u, {
        dealt: (r, x, t, h) => {
          if (h.proc || h.dot || (!h.basic && !h.skill)) return;
          let from: RuntimeUnit = t;
          const seen = new Set<RuntimeUnit>([t]);
          let dmg = h.raw * (h.crit ? x.critDamage / 100 : 1);
          for (let i = 0; i < row.bounces; i++) {
            const next = nearestFoes(r, x, 8, from, from).find((e) => !seen.has(e));
            if (!next) return;
            dmg *= row.pct / 100;
            beam(r, from, next, x.def.accentColor);
            dealDamage(r, x, next, dmg, h.type, { proc: true, crit: false, skill: h.skill });
            seen.add(next);
            from = next;
          }
        },
      });
    }
  },

  Juggernaut: ({ bp, members }) => {
    const [lo, hi] = atBreakpoint(JUGGERNAUT, bp)!;
    for (const u of members) {
      attach(u, {
        inMult: (_r, x, _a, _o, type) =>
          type === "true" ? 1 : 1 - (lo + (hi - lo) * (1 - Math.max(0, x.hp) / x.maxHp)) / 100,
      });
    }
  },

  Collab: ({ bp, members }) => {
    const pct = atBreakpoint(COLLAB, bp)!;
    const note = (r: CombatRuntime, x: RuntimeUnit) => {
      if (x.mem.inspired) return;
      x.mem.collabHits = (x.mem.collabHits ?? 0) + 1;
      if (x.mem.collabHits < 8) return;
      x.mem.inspired = 1;
      addStats(x, { adPct: pct, ap: pct });
      addFloatingText(r, x, "영감!", "#fde047");
      bumpCounter(r, x, "collabInspired", 1);
    };
    for (const u of members) {
      attach(u, { dealt: (r, x) => note(r, x), taken: (r, x) => note(r, x) });
    }
  },

  Frontman: ({ bp, members, allies }) => {
    const row = atBreakpoint(FRONTMAN, bp)!;
    for (const u of allies) addStats(u, { hp: 100 });
    for (const u of members) {
      addStats(u, { hpPct: row.base });
      attach(u, {
        cast: (_r, x) => {
          if (x.castCount === 1) addStats(x, { hpPct: row.afterCast - row.base });
        },
      });
    }
  },

  Slayer: ({ bp, members }) => {
    const row = atBreakpoint(SLAYER, bp)!;
    for (const u of members) {
      const sync = (_r: CombatRuntime, x: RuntimeUnit) => {
        const k = 1 + (1 - Math.max(0, x.hp) / x.maxHp);
        addTimed(x, "slayer", { asPct: row.asPct * k, omnivamp: row.vamp * k }, NO_LIMIT);
      };
      attach(u, { every: { sec: 0.2, first: 0, run: sync } });
    }
  },

  // ---------------------------------------------------------------- 고유
  "8-Bit": ({ team }) => {
    team.onAllyDealt.push((r, a, _t, h) => {
      bumpCounter(r, a, "bit8Score", h.amount * (a.defId === "DA_MissFortune19" ? 3 : 1));
    });
  },
  Goth: ({ allies }) => {
    const zeri = strongest(allies, "DA_Zeri19");
    if (!zeri) return;
    attach(zeri, {
      dealt: (r, u, t) => {
        if (t.mem.bitten || !t.alive || t.ad <= 0) return;
        t.mem.bitten = 1;
        const stolen = t.ad * 0.08;
        addStats(t, { adPct: -(stolen / Math.max(1, t.baseAd)) * 100 });
        addStats(u, { adPct: (stolen / Math.max(1, u.baseAd)) * 100 });
        beam(r, t, u, "#a855f7");
      },
    });
  },
  Disco: ({ team, allies, members }) => {
    teamEvery(team, 1, (r) => {
      for (const u of allies) healUnit(r, u, u.maxHp * 0.008);
    });
    for (const nunu of members) {
      attach(nunu, {
        cast: (r, x) => {
          if (x.castCount !== 5 || team.mem.discoFever) return;
          team.mem.discoFever = 1;
          addFloatingText(r, x, "디스코 열풍!", "#ec4899", true);
          for (const u of alliesOf(r, team.team)) addStats(u, { asPct: 125 });
        },
      });
    }
  },
  Windblessed: ({ allies }) => {
    const janna = strongest(allies, "DA_Janna19");
    if (!janna) return;
    attach(janna, {
      start: (r, u) => {
        const x0 = hexToLogical(u.row, u.col).x;
        const sec = [1.25, 1.75, 99][u.starIdx];
        for (const e of hittableFoes(r, u)) {
          if (Math.abs(hexToLogical(e.row, e.col).x - x0) <= 0.9) stun(r, e, sec, u, "airborne");
        }
        addVfx(r, "beam", u.renderX, u.renderY, 0.9, "#a5f3fc", 0.6, x0, u.team === "ally" ? 0 : 6.06);
      },
    });
  },
  "Boy Band": ({ rt, allies }) => {
    const rakan = strongest(allies, "DA_Rakan19");
    if (rakan) summonRakanClones(rt, rakan);
  },
  "Melodic Heart": ({ allies }) => {
    const gwen = strongest(allies, "DA_Gwen19");
    if (!gwen) return;
    gwen.untargetByAttackTimer = 12;
    attach(gwen, {
      every: {
        sec: 0.5,
        first: 0,
        run: (r, u) => {
          if (r.elapsed >= 12) return;
          for (const a of alliesOf(r, u.team)) {
            if (hexDistance(a, u) <= 1) addTimed(a, "gwenMist", { dr: 10 }, 0.75);
          }
        },
      },
    });
  },
  Synthwave: ({ members }) => {
    for (const garen of members) {
      attach(garen, {
        below: {
          ratio: 0.35,
          run: (r, u) => addShield(r, u, (u.healReceived + u.shieldAbsorbed) * 0.4, 4),
        },
      });
    }
  },
  "Record Mogul": ({ team, allies }) => {
    const mundo = strongest(allies, "DA_DrMundo19");
    const contracts = Math.max(1, team.ctx.traitState.mogulContracts ?? 1);
    const signed = byStrength(allies.filter((u) => u.defId !== "DA_DrMundo19")).slice(0, contracts);
    for (const u of signed) {
      addStats(u, { amp: 5 });
      attach(u, {
        takedown: (r, x, _v, killed) => {
          if (!killed || !mundo) return;
          addGrowth(r, mundo, "hp", 25);
          if (mundo.alive) addStats(mundo, { hp: 25 });
          addFloatingText(r, x, "음반 계약!", "#fbbf24");
        },
      });
    }
  },
  Emo: ({ allies, members }) => {
    for (const amumu of members) {
      const alone = !allies.some((a) => a !== amumu && hexDistance(a, amumu) <= 1);
      const v = [25, 40, 55][amumu.starIdx];
      if (alone) addStats(amumu, { armor: v, mr: v });
    }
  },
  Country: ({ allies }) => {
    const ali = strongest(allies, "DA_Alistar19");
    if (!ali) return;
    attach(ali, {
      start: (r, u) => {
        if (u.maxHp - u.baseHp < 450) return;
        addStats(u, { dr: 15 });
        addFloatingText(r, u, "내구력 +15%", "#d97706");
      },
    });
  },
  Tango: ({ team, allies }) => {
    const tf = strongest(allies, "DA_TwistedFate19");
    if (!tf) return;
    const partner = sortByDistance(team.team, tf, allies.filter((a) => a !== tf))[0];
    for (const u of partner ? [tf, partner] : [tf]) {
      addStats(u, { asPct: 15 });
      attach(u, {
        dealt: (r, x, t, h) => {
          if (!h.dot && t.alive) burn(r, t, 3, x);
        },
      });
    }
  },
  Composer: ({ team, allies }) => {
    const n = Math.min(5, team.ctx.traitState.instruments ?? 0);
    for (const u of allies) addStats(u, { ap: 3 * n * (u.defId === "DA_Malzahar19" ? 2 : 1) });
    team.onAllyDealt.push((r, a, _t, h) => {
      if (a.defId === "DA_Malzahar19") bumpCounter(r, a, "malzaharDamage", h.amount);
    });
  },
  Freestyle: ({ team, allies }) => {
    const akali = strongest(allies, "DA_Akali_TrueDamage19");
    if (!akali) return;
    const sideB = Boolean(team.ctx.traitState.tdSideB);
    attach(akali, {
      takedown: (r, u) => {
        addGrowth(r, u, "akaliTakedowns", 1);
        if (u.growth.akaliTakedowns % 4 !== 0) return;
        const gain = [1, 1, 10][u.starIdx];
        if (sideB) bumpCounter(r, u, "playerHeal", gain);
        else team.report.gold += gain;
        addFloatingText(r, u, sideB ? `플레이어 체력 +${gain}` : `+${gain}골드`, "#22d3ee");
      },
    });
  },

  "Hype Man": ({ team, allies }) => {
    const hyper = (u: RuntimeUnit) => u.traitsEn.has("Hyperpop");
    team.onAllyDealt.push((r, a, _t, h) => {
      if (hyper(a)) bumpCounter(r, a, "hyperpopDealt", h.amount);
    });
    // 쓰러뜨린 마지막 피해까지 세도록, 쓰러질 때 받은 피해 전체로 맞춘다
    const note = (r: CombatRuntime, x: RuntimeUnit) => {
      bumpCounter(r, x, "hyperpopTaken", x.damageTaken - (x.mem.hypeTaken ?? 0));
      x.mem.hypeTaken = x.damageTaken;
    };
    for (const u of allies.filter(hyper)) attach(u, { taken: note, death: note });
  },

  // 아래 특성의 효과는 각 챔피언의 스킬 파일이나 대전 규칙(match/)에 있다
  "Beat Master": () => undefined,
  Mariachi: () => undefined,
  "One Monster Band": () => undefined,
  Producer: () => undefined,
  Indie: () => undefined,
  "Rising Star": () => undefined,
  Superstar: () => undefined,
};

/** 효과가 있는 특성 이름(점검용) */
export const IMPLEMENTED_TRAITS: readonly string[] = Object.keys(TRAIT_EFFECTS);

function toBoard(team: Team, u: RuntimeUnit): { row: number; col: number } {
  return team === "ally"
    ? { row: u.spawnRow - 4, col: u.spawnCol }
    : { row: 3 - u.spawnRow, col: 6 - u.spawnCol };
}

/** 피해 전가 효과를 이어 붙인다 */
export function addRedirect(team: TeamState, fn: NonNullable<TeamState["redirect"]>): void {
  const prev = team.redirect;
  team.redirect = prev
    ? (rt, victim, amount, attacker) => {
        const left = prev(rt, victim, amount, attacker);
        return left > 0 ? fn(rt, victim, left, attacker) : left;
      }
    : fn;
}

/** HEARTSTEEL (3)/(5): 아이템이 가장 많은 멤버가 최애가 되어 스킬이 강해진다 */
export function pickBiases(team: TeamState, allies: RuntimeUnit[]): void {
  const bp = team.bp("Heartsteel");
  const count = bp >= 5 ? 2 : bp >= 3 ? 1 : 0;
  const seen = new Set<string>();
  for (const u of byStrength(allies.filter((x) =>
    x.traitsEn.has("Heartsteel") && (HEARTSTEEL_BONUS[x.defId] || x.items.includes("DA_Heartsteel19_Emblem"))))) {
    if (seen.size >= count) return;
    if (seen.has(u.defId)) continue;
    seen.add(u.defId);
    u.biasUpgraded = true;
  }
}

/** 고풍(4) 천상의 기도: 라운드마다 추천 아이템 1개를 임시로 얻는다 */
export function prayerItem(team: TeamState, allies: RuntimeUnit[], rng: () => number): void {
  if (team.bp("Gu Feng") < 4 || team.ctx.traitState.gufengScroll !== 2) return;
  const holder = byStrength(allies.filter((u) => u.traitsEn.has("Gu Feng")))[0];
  if (!holder || holder.items.length >= 3) return;
  const pool = recommendedItemsFor(holder.def).filter((id) => getItemDef(id) && !holder.items.includes(id));
  if (pool.length > 0) holder.items.push(pool[Math.floor(rng() * pool.length)]);
}

/** 활성화된 모든 특성의 효과를 건다 */
export function applyTraits(rt: CombatRuntime, team: TeamState, allies: RuntimeUnit[]): void {
  for (const t of team.traits) {
    if (t.activeBreakpoint <= 0) continue;
    const members = allies.filter((u) =>
      t.nameEn === "Collab" ? Boolean(u.mem.collabMember) : u.traitsEn.has(t.nameEn));
    TRAIT_EFFECTS[t.nameEn]?.({ rt, team, bp: t.activeBreakpoint, members, allies });
  }
}
