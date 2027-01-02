import { getAllChampions } from "../champions";
import { hexDistance } from "../hex";
import { getItemDef } from "../items";
import { recommendedItemsFor } from "../recommend";
import { DUMMY_ARMOR, DUMMY_DUMMIFY, DUMMY_OMELAS, DUMMY_PINATA, DUMMY_TOWER } from "../summons";
import { PRODUCER_BANDS } from "../traitData";
import { getAllTraitNamesEn } from "../traits";
import {
  addGrowth, addShield, dealDamage, execute, healUnit, stun,
} from "./damage";
import { attach, byStage } from "./effects";
import { addFloatingText, beam, vfxOn } from "./fx";
import { alliesOf, hittableFoes, nearestFoes, ownRow, sortByDistance, startedFront } from "./grid";
import { rollThiefGloves } from "./itemEffects";
import { skillHit } from "./skills/kit";
import { addStats } from "./stats";
import { raiseStatue } from "./summons";
import { addRedirect, byStrength } from "./traitEffects";
import type { CombatRuntime, RuntimeUnit, TeamState } from "./types";
import { NO_LIMIT } from "./types";

interface AugCtx {
  rt: CombatRuntime;
  team: TeamState;
  /** 팀의 모든 챔피언(훈련 봇·소환물 제외) */
  allies: RuntimeUnit[];
  /** 이 증강이 경기 동안 쌓아 온 값 */
  state: Record<string, number>;
  id: string;
}

type AugEffect = (c: AugCtx) => void;

/** 해금 조건이 있는 챔피언(희귀 컬렉션, 높은 곳을 향해). 출처: seemeta.com 세트 19 해금표 */
export const UNLOCKABLE_CHAMPIONS = new Set([
  "DA_Kobuko19", "DA_Ashe19", "DA_Lulu19", "DA_Samira19", "DA_Seraphine19_Indie", "DA_Tristana19",
  "DA_Evelynn19", "DA_Tibbers19", "DA_Alistar19", "DA_Alune19", "DA_Jinx19", "DA_Kayle19", "DA_Thresh19",
  "DA_Vayne19", "DA_Wukong19", "DA_Yasuo19", "DA_Zac19", "DA_Akali_TrueDamage19", "DA_AkaliKDA19",
  "DA_Aphelios19", "DA_Gwen19", "DA_Janna19", "DA_LeeSin19", "DA_Mordekaiser19", "DA_Pyke19", "DA_Taliyah19",
  "DA_Teemo19", "DA_Vladimir19", "DA_BaronNashor19", "DA_Rakan19", "DA_Smeech19", "DA_Sona19",
]);

/** 경기 내내 쌓이는 값은 전투 결과의 counters 에 "aug:증강:이름" 으로 남긴다 */
function track(team: TeamState, id: string, key: string, amount: number): void {
  const c = team.report.counters;
  const k = `aug:${id}:${key}`;
  c[k] = (c[k] ?? 0) + amount;
}

const at = (team: TeamState, sec: number, run: (rt: CombatRuntime) => void): void => {
  team.every.push({ sec: NO_LIMIT, left: sec, run });
};
const every = (team: TeamState, sec: number, run: (rt: CombatRuntime) => void, first = sec): void => {
  team.every.push({ sec, left: first, run });
};
const live = (list: RuntimeUnit[]) => list.filter((u) => u.alive);
const leadOf = (list: RuntimeUnit[]): RuntimeUnit | undefined => list.find((u) => u.alive);
const isItemless = (u: RuntimeUnit) => u.items.length === 0;
const hasEmblem = (u: RuntimeUnit) => u.items.some((i) => getItemDef(i)?.category === "emblem");
const isFighterOrAssassin = (u: RuntimeUnit) => u.def.role === "fighter" || u.def.role === "assassin";

/** 여러 단계가 있는 증강의 공통 동작 */
const ampAfter = (sec: number, amp: number): AugEffect => ({ team, allies }) =>
  at(team, sec, (r) => {
    for (const u of live(allies)) {
      addStats(u, { amp });
      vfxOn(r, "ring", u, 0.9, "#fde047", 0.5);
    }
  });

const celestial = (vamp: number, cap: number): AugEffect => ({ allies }) => {
  for (const u of allies) {
    addStats(u, { omnivamp: vamp });
    u.mem.overhealCap = cap;
  }
};

const fighterFlight = (pct: number): AugEffect => ({ allies }) => {
  for (const u of allies.filter(isFighterOrAssassin)) {
    addStats(u, { asPct: pct });
    u.mem.swift = 1;
    attach(u, { below: { ratio: 0.5, run: (_r, x) => addStats(x, { asPct: pct }) } });
  }
};

const glassCannon = (amp: number): AugEffect => ({ allies }) => {
  for (const u of allies) {
    if (ownRow(u) !== 3) continue;
    addStats(u, { amp });
    u.mem.startHpPct = 0.8;
  }
};

const groupHug = (v: number): AugEffect => ({ allies }) => {
  for (const u of allies) {
    const near = allies.filter((a) => a !== u && hexDistance(a, u) <= 1).length;
    addStats(u, { armor: v * near, mr: v * near });
  }
};

const healingOrbs = (heal: number): AugEffect => ({ team }) => {
  team.onEnemyDeath.push((r, victim) => {
    const near = sortByDistance(team.team, victim, alliesOf(r, team.team).filter((u) => !u.isDummy && u.hp < u.maxHp))[0]
      ?? sortByDistance(team.team, victim, alliesOf(r, team.team).filter((u) => !u.isDummy))[0];
    if (!near) return;
    healUnit(r, near, heal);
    vfxOn(r, "heal", near, 0.9, "#4ade80", 0.5);
  });
};

const makeshift = (v: number): AugEffect => ({ allies }) => {
  for (const u of allies.filter(isItemless)) addStats(u, { armor: v, mr: v });
};

const electro = (from: number, to: number): AugEffect => ({ rt, allies }) => {
  for (const u of allies) {
    attach(u, {
      taken: (r, x, _a, h) => {
        if (!h.basic) return;
        x.mem.electroHits = (x.mem.electroHits ?? 0) + 1;
        if (x.mem.electroHits % 4 !== 0 || r.elapsed < (x.mem.electroNext ?? 0)) return;
        x.mem.electroNext = r.elapsed + 1;
        const dmg = byStage(rt, from, to);
        vfxOn(r, "lightning", x, 1.3, "#38bdf8", 0.4);
        for (const e of hittableFoes(r, x)) {
          if (hexDistance(e, x) <= 1) skillHit(r, x, e, dmg, "magic", { proc: true });
        }
      },
    });
  }
};

const tonsOfStats = (k: number): AugEffect => ({ allies }) => {
  for (const u of allies) {
    addStats(u, { hp: 44 * k, adPct: 4 * k, ap: 4 * k, armor: 4 * k, mr: 4 * k, asPct: 4 * k });
    if (!u.isAttackStackMana && !u.isTimerMana) u.mana = Math.min(u.maxMana, u.mana + 4 * k);
  }
};

const duet = (dr: number, amp: number): AugEffect => ({ allies }) => {
  const near = (u: RuntimeUnit) => allies.filter((a) => a !== u && hexDistance(a, u) <= 1);
  for (const u of allies) {
    const mine = near(u);
    if (mine.length === 1 && near(mine[0]).length === 1) addStats(u, { dr, amp });
  }
};

const theDrop = (heal: number, dmg: number): AugEffect => ({ team, allies }) =>
  at(team, 12, (r) => {
    for (const u of live(allies)) healUnit(r, u, (u.maxHp * heal) / 100);
    const src = leadOf(allies);
    if (!src) return;
    for (const e of hittableFoes(r, src)) dealDamage(r, src, e, (e.maxHp * dmg) / 100, "true", { proc: true });
  });

const verticality = (pct: number, res: number): AugEffect => ({ allies }) => {
  for (const u of allies) {
    const n = allies.filter((a) => a !== u && [...a.traitsEn].some((t) => u.traitsEn.has(t))).length;
    addStats(u, { adPct: pct * n, ap: pct * n, armor: res * n, mr: res * n });
  }
};

/** 누적 횟수만 세어 대전 규칙 쪽에서 보상을 주는 증강 */
const counterOnly: AugEffect = () => undefined;

export const AUGMENT_COMBAT: Record<string, AugEffect> = {
  da_bodyguardtraining: ({ team, allies }) => {
    const v = 15 + 2 * team.ctx.level;
    for (const u of allies) addStats(u, { armor: v, mr: v });
  },
  da_classical19_combataugment: ({ team, allies }) => {
    let left = 3;
    team.onAllyDeath.push((r, victim) => {
      if (left <= 0 || !allies.includes(victim)) return;
      left -= 1;
      raiseStatue(r, victim);
    });
  },
  da_comebackstory: ({ team, allies }) => {
    const lost = Math.max(0, 100 - team.ctx.playerHp);
    for (const u of allies) addStats(u, { hp: 4 * lost, asPct: 0.4 * lost });
  },
  da_cookingpot: ({ rt, team, allies }) => {
    for (const u of allies) {
      const pans = u.items.some((i) => {
        const d = getItemDef(i);
        return i === "Spatula" || i === "FryingPan" || Boolean(d?.components?.some((c) => c === "Spatula" || c === "FryingPan"));
      });
      if (!pans) continue;
      const t = sortByDistance(team.team, u, allies.filter((a) => a !== u))[0];
      if (!t) continue;
      addGrowth(rt, t, "hp", 70);
      addStats(t, { hp: 70 });
    }
  },
  da_critquintessence: ({ allies }) => allies.forEach((u) => addStats(u, { crit: 1 })),
  da_critquintessenceplus: ({ allies }) => allies.forEach((u) => addStats(u, { crit: 1 })),
  da_crymeariver: ({ team, allies }) => {
    for (const u of allies) addStats(u, { manaRegen: 1 });
    at(team, 12, () => live(allies).forEach((u) => addStats(u, { manaRegen: 2 })));
  },
  da_demonvision19_deathbringer: ({ rt, team, allies, state, id }) => {
    const rockers = allies.filter((u) => u.traitsEn.has("Rock"));
    const give = (u: RuntimeUnit, n: number) => addStats(u, { hp: 15 * n, adPct: 2 * n, ap: 2 * n });
    const base = state.takedowns ?? 0;
    for (const u of rockers) give(u, Math.floor(base / 2));
    let now = base;
    const note = () => {
      now += 1;
      track(team, id, "takedowns", 1);
      if (now % 2 === 0) live(rockers).forEach((u) => give(u, 1));
    };
    for (const u of [...rockers, ...rt.internalUnits.filter((x) => x.team === team.team && x.isSummon)]) {
      attach(u, { takedown: note });
    }
  },
  da_demonvision19_rockallnite: ({ rt, team, allies }) => {
    const rockers = allies.filter((u) => u.traitsEn.has("Rock"));
    for (const u of rockers) addStats(u, { adPct: 10, ap: 10 });
    const idol = rt.internalUnits.find((u) => u.team === team.team && u.defId === "SUMMON_InfernalIdol");
    if (!idol) return;
    every(team, 2, () => {
      if (idol.alive) live(rockers).forEach((u) => addStats(u, { adPct: 1, ap: 1 }));
    });
  },
  da_doubletrouble: ({ allies }) => {
    const n = new Map<string, number>();
    for (const u of allies) n.set(u.defId, (n.get(u.defId) ?? 0) + 1);
    for (const u of allies) if (n.get(u.defId) === 2) addStats(u, { adPct: 30, ap: 30, armor: 30, mr: 30 });
  },
  da_earlylearnings: ({ allies, state }) => {
    const pct = 3 + (state.pvp ?? 0);
    for (const u of allies) {
      const k = u.def.cost === 1 ? 2 : 1;
      addStats(u, { adPct: pct * k, ap: pct * k });
    }
  },
  da_electrochargei: electro(25, 80),
  da_electrochargeii: electro(55, 110),
  da_flexible: ({ allies }) => {
    const n = allies.reduce((sum, u) => sum + u.items.filter((i) => getItemDef(i)?.category === "emblem").length, 0);
    for (const u of allies) addStats(u, { hp: 18 * n });
  },
  da_goodforsomethingi: ({ team, allies }) => {
    for (const u of allies.filter(isItemless)) {
      attach(u, {
        death: (r, x) => {
          if (r.rng() >= 0.45) return;
          team.report.gold += 1;
          addFloatingText(r, x, "+1골드", "#fde047");
        },
      });
    }
  },
  da_investmentstrategyi: ({ allies, state }) => allies.forEach((u) => addStats(u, { hp: 8 * (state.interest ?? 0) })),
  da_investmentstrategy: ({ allies, state }) => allies.forEach((u) => addStats(u, { hp: 10 * (state.interest ?? 0) })),
  da_ionicspark19_foreverburningbrighter: ({ allies, state }) => {
    const pct = 5 + Math.floor((state.gifts ?? 0) / 50);
    for (const u of allies.filter((a) => a.traitsEn.has("Ionic Spark"))) addStats(u, { adPct: pct, ap: pct });
  },
  da_ionicspark19_lightupthesky: ({ team, allies }) => {
    const n = new Set(allies.filter((a) => a.traitsEn.has("Ionic Spark")).map((a) => a.defId)).size;
    every(team, 3, (r) => {
      const src = leadOf(allies);
      if (!src) return;
      for (const e of hittableFoes(r, src).sort((a, b) => b.hp - a.hp).slice(0, 3)) {
        vfxOn(r, "lightning", e, 1, "#e879f9", 0.5);
        skillHit(r, src, e, (e.maxHp * (5 + n)) / 100, "magic", { proc: true });
      }
    });
  },
  da_lategamescaling: ({ allies }) => {
    for (const u of allies) if (u.def.cost === 5) addStats(u, { hpPct: 12, asPct: 12 });
  },
  da_legionofthrees: ({ allies }) => {
    for (const u of allies) if (u.def.cost === 3 || hasEmblem(u)) addStats(u, { hp: 150, asPct: 12 });
  },
  da_pentakill19_gatheringstorm: ({ allies, team, state, id }) => {
    const band = allies.filter((u) => u.traitsEn.has("Pentakill"));
    for (const u of band) addStats(u, { hp: 6 * (state.executes ?? 0) });
    team.onEnemyDeath.push(() => {
      const now = team.report.counters.pentakillExecutes ?? 0;
      if (now <= (team.mem.stormSeen ?? 0)) return;
      track(team, id, "executes", now - (team.mem.stormSeen ?? 0));
      team.mem.stormSeen = now;
      live(band).forEach((u) => addStats(u, { hp: 6 }));
    });
  },
  da_renegade19_highrolling: ({ team, allies }) => {
    for (const u of allies.filter((a) => a.traitsEn.has("Renegade"))) {
      attach(u, {
        takedown: (r, x, _v, killed) => {
          if (!killed || r.rng() * 100 >= x.critChance) return;
          const gold = r.rng() * 100 < x.critChance ? 2 : 1;
          team.report.gold += gold;
          addFloatingText(r, x, `+${gold}골드`, "#fde047", gold > 1);
        },
      });
    }
  },
  da_sololeveling: ({ allies, team, state, id }) => {
    if ((state.fights ?? 0) >= 5) return;
    for (const u of allies) {
      addStats(u, { asPct: 50, adPct: 50, ap: 50, amp: 30, dr: 20, omnivamp: 20, hp: 525, crit: 10 });
      attach(u, {
        takedown: (_r, _x, _v, killed) => {
          if (!killed) return;
          team.report.xp += 1;
          track(team, id, "kills", 1);
        },
      });
    }
  },
  da_thatsthatespresso: ({ team, allies }) => {
    for (const u of allies) addStats(u, { asPct: 10 });
    at(team, 12, () => live(allies).forEach((u) => addStats(u, { asPct: 20 })));
  },
  da_truedamage19_painintopassion: ({ team, allies }) => {
    if (team.ctx.traitState.tdSideB) return;
    const n = Math.floor((team.ctx.traitState.blingTotal ?? 0) / 30);
    for (const u of allies.filter((a) => a.traitsEn.has("True Damage"))) addStats(u, { asPct: n, hp: 10 * n });
  },
  da_westicktogether: ({ allies, state }) => {
    const trait = getAllTraitNamesEn()[(state.trait ?? 0) - 1];
    if (!trait) return;
    for (const u of allies) if (u.traitsEn.has(trait)) addStats(u, { asPct: 25 });
  },
  da_18_fourcing: ({ allies, state }) => {
    const def = getAllChampions()[(state.champion ?? 0) - 1];
    if (!def) return;
    const n = allies.filter((u) => u.defId === def.id).reduce((sum, u) => sum + u.items.length, 0);
    for (const u of allies) addStats(u, { hp: 120 * n });
  },
  da_19_hundredpercentchanceofslay: ({ allies }) => {
    const kaisa = byStrength(allies.filter((u) => u.defId === "DA_KaiSa19"))[0];
    const eve = byStrength(allies.filter((u) => u.defId === "DA_Evelynn19"))[0];
    if (!kaisa) return;
    attach(kaisa, {
      attack: (_r, u) => {
        addStats(u, { crit: 3 });
        if (eve?.alive) addStats(eve, { crit: 3 });
      },
    });
    if (!eve) return;
    attach(eve, {
      dealt: (r, u, t) => {
        if (u.critChance >= 100 && t.alive && !t.isDummy && t.hp / t.maxHp < 0.12) execute(r, u, t);
      },
    });
  },
  da_19_rarecollection: ({ allies }) => {
    const n = new Set(allies.filter((u) => UNLOCKABLE_CHAMPIONS.has(u.defId)).map((u) => u.defId)).size;
    for (const u of allies) addStats(u, { hp: 40 * n, asPct: 3 * n });
  },
  da_arcaneviktory: ({ team, allies }) => {
    const freeze = (r: CombatRuntime) => {
      const src = leadOf(allies);
      if (!src) return;
      for (const e of hittableFoes(r, src)) stun(r, e, 1.5, src);
      addFloatingText(r, src, "아케인 빅토르!", "#38bdf8", true);
    };
    at(team, 8, freeze);
    at(team, 18, freeze);
  },
  da_ascension: ampAfter(12, 35),
  da_partialascension: ampAfter(12, 20),
  da_baronslair: ({ team, allies }) =>
    every(team, 1, () => live(allies).forEach((u) => addStats(u, { adPct: 4, ap: 4 })), 8),
  da_battleofthebands: ({ team, allies }) => {
    if (PRODUCER_BANDS.filter((b) => team.bp(b) > 0).length < 2) return;
    for (const u of allies) addStats(u, { adPct: 18, ap: 18 });
  },
  da_boxinglessons: ({ allies }) => {
    const n = allies.filter(startedFront).length;
    for (const u of allies) addStats(u, { hp: 30 * n });
  },
  da_celestialblessingi: celestial(12, 200),
  da_celestialblessingii: celestial(18, 400),
  da_celestialblessingiii: celestial(25, 1000),
  da_corrosion: ({ team, allies }) =>
    every(team, 2, (r) => {
      const src = leadOf(allies);
      if (!src) return;
      for (const e of r.internalUnits) {
        if (!e.alive || e.team === team.team) continue;
        const row = e.team === "ally" ? e.row - 4 : 3 - e.row;
        if (row >= 0 && row <= 1) addStats(e, { armor: -3, mr: -3 });
      }
    }),
  da_cyberneticimplants_gold: ({ allies }) => {
    for (const u of allies) if (!isItemless(u)) addStats(u, { hp: 100, adPct: 15 });
  },
  da_cyberneticuplink_gold: ({ allies }) => {
    for (const u of allies) if (!isItemless(u)) addStats(u, { hp: 100, manaRegen: 2 });
  },
  da_fighterflight: fighterFlight(10),
  da_fighterflightii: fighterFlight(18),
  da_findyourcenter: ({ allies }) => {
    for (const u of allies) if (ownRow(u) === 0 && u.spawnCol === 3) addStats(u, { amp: 15, hpPct: 25 });
  },
  da_focusedfire: ({ team, allies }) => {
    for (const u of allies) addStats(u, { adPct: 10 });
    every(team, 5, () => live(allies).forEach((u) => addStats(u, { adPct: 4 })));
  },
  da_giantandmighty: ({ allies }) => allies.forEach((u) => addStats(u, { hp: 225, hpPct: 10 })),
  da_glasscannon_silver: glassCannon(16),
  da_glasscannon_gold: glassCannon(25),
  da_grouphugi: groupHug(7),
  da_grouphugii: groupHug(10),
  da_healingorbsi: healingOrbs(250),
  da_healingorbsii: healingOrbs(575),
  da_holdtheline: ({ allies }) => {
    const n = allies.filter(startedFront).length;
    for (const u of allies) if (!startedFront(u)) addStats(u, { ap: 11 * n, adPct: 11 * n });
  },
  da_ionicspark19_ourheartsaligned: ({ team, allies }) => {
    let spent = 0;
    const sparks = allies.filter((u) => u.traitsEn.has("Ionic Spark"));
    team.onAllyCast.push((r, u, mana) => {
      if (!u.traitsEn.has("Ionic Spark")) return;
      spent += mana;
      while (spent >= 650) {
        spent -= 650;
        for (const x of live(sparks)) addShield(r, x, x.maxHp * 0.1, 6);
      }
    });
  },
  da_itsmebaby: ({ team, allies }) => {
    for (const u of allies) {
      const col = team.team === "ally" ? u.spawnCol : 6 - u.spawnCol;
      if (ownRow(u) !== 3 || col !== 6) continue;
      u.onSpotlight = true;
      addStats(u, { amp: 15, asPct: 15 });
      attach(u, {
        takedown: (r, x) => {
          x.mem.crowned = (x.mem.crowned ?? 0) + 1;
          if (x.mem.crowned % 5 !== 0) return;
          team.report.gold += 1;
          addFloatingText(r, x, "+1골드", "#fde047");
        },
      });
    }
  },
  da_jeweledlotus_i: ({ allies }) => allies.forEach((u) => addStats(u, { crit: 15, precision: 1 })),
  da_jeweledlotus_ii: ({ allies }) => allies.forEach((u) => addStats(u, { crit: 25, critDmg: 10, precision: 1 })),
  da_madscience: ({ rt, allies }) => {
    for (const u of allies) {
      if (rt.rng() < 0.5) addStats(u, { hpPct: 12, adPct: 16, ap: 16 });
      else addStats(u, { dr: 11, asPct: 16 });
    }
  },
  da_makeshiftarmori: makeshift(30),
  da_makeshiftarmorii: makeshift(55),
  da_plotarmor: ({ allies }) => {
    for (const u of allies) {
      addStats(u, { armor: 10, mr: 10 });
      attach(u, { below: { ratio: 0.5, run: (_r, x) => addStats(x, { armor: 30, mr: 30 }) } });
    }
  },
  da_soulawakening: ({ team, allies }) => {
    let n = 0;
    every(team, 1, () => {
      if (n >= 10) return;
      n += 1;
      for (const u of live(allies)) addStats(u, { adPct: 1.5, ap: 1.5 });
      if (n !== 10) return;
      for (const u of live(allies)) {
        attach(u, {
          dealt: (r, x, t, h) => {
            if (!h.proc && h.type !== "true" && t.alive) dealDamage(r, x, t, h.amount * 0.1, "true", { proc: true });
          },
        });
      }
    });
  },
  da_strangeduet: duet(3, 5),
  da_strangeduetii: duet(5, 8),
  da_strangeduetiii: duet(8, 14),
  da_submittothepit: ({ team, allies }) =>
    every(team, 1, () => {
      for (const u of live(allies)) if (u.row >= 2 && u.row <= 5) addStats(u, { adPct: 2.5, ap: 2.5 });
    }),
  da_sweettreats: ({ allies }) => {
    const n = allies.reduce((sum, u) => sum + u.items.length, 0);
    for (const u of allies) addStats(u, { hp: 16 * n });
  },
  da_thedrop: theDrop(12, 8),
  da_thedropgold: theDrop(16, 12),
  da_tonsofstatsi: tonsOfStats(1),
  da_tonsofstatsii: tonsOfStats(2),
  da_twinguardians: ({ allies }) => {
    const front = allies.filter(startedFront);
    if (front.length === 2) for (const u of front) addStats(u, { hp: 100, armor: 35, mr: 35 });
  },
  da_verticalityi: verticality(1, 1.5),
  da_verticalityii: verticality(2, 2),
  da_verticalityiii: verticality(3.5, 3),
  da_gildedsteel: ({ allies }) => {
    if (!allies.some((u) => u.def.cost === 5)) return;
    for (const u of allies) if (u.def.cost <= 4) addStats(u, { dr: 8 });
  },
  // 아이템·특성 쪽에서 이 증강을 확인해 처리하는 것들
  da_seraphimsstaff: counterOnly,
  da_deadlierblades: counterOnly,
  da_deadliercaps: counterOnly,
  da_soloplate: counterOnly,
  da_armedandgenerous: counterOnly,
  da_promisedprotection: counterOnly,
  da_spiritofredemption: counterOnly,
  da_heartofsteel: counterOnly,
  da_thegoldendragon: counterOnly,
  da_infinityprotection: counterOnly,
  da_beltoverflow: counterOnly,
  da_swordoverflow: counterOnly,
  da_wandoverflow: counterOnly,
  da_urf: counterOnly,
  da_luckygloves: counterOnly,
  da_luckyglovesplus: counterOnly,
  da_jazz19_digonthis: counterOnly,
  da_augment19_heartsteel_bigsolo: counterOnly,
  da_augment19_heartsteel_smallsquad: counterOnly,
  da_augment19_manager_managementtrack: counterOnly,
  da_augment19_manager_managementtrackplus: counterOnly,
  da_augment19_manager_stakeholdermeeting: counterOnly,
  da_augment19_manager_stakeholdermeetinglate: counterOnly,
  da_kda19_runningwild: counterOnly,
};

/** 아이템을 적용하기 전에 임시 아이템을 쥐여 주는 증강 */
export function augmentTempItems(rt: CombatRuntime, team: TeamState, allies: RuntimeUnit[]): void {
  if (!team.ctx.augments.includes("da_kda19_runningwild")) return;
  const picks = byStrength(allies.filter((u) => u.traitsEn.has("K/DA") && u.items.length < 3)).slice(0, 2);
  for (const u of picks) {
    const pool = recommendedItemsFor(u.def).filter((id) => getItemDef(id) && !u.items.includes(id));
    if (pool.length > 0) u.items.push(pool[Math.floor(rt.rng() * pool.length)]);
    addStats(u, { hp: 30 });
  }
}

export function applyAugments(rt: CombatRuntime, team: TeamState, allies: RuntimeUnit[]): void {
  for (const id of team.ctx.augments) {
    AUGMENT_COMBAT[id]?.({ rt, team, allies, id, state: team.ctx.augState[id] ?? {} });
  }
}

// ------------------------------------------------------------ 훈련 봇

const TOWER_HP = [450, 450, 700, 1250, 1600, 1600, 1600];
const PINATA_EXTRA_HP = [0, 0, 100, 100, 200, 200, 300];

/** 피냐타: 받은 피해 700마다 1골드. 쓰러뜨린 마지막 피해까지 센다 */
function dropPinataGold(rt: CombatRuntime, u: RuntimeUnit): void {
  const drops = Math.floor(u.damageTaken / 700);
  const more = drops - (u.mem.pinata ?? 0);
  if (more <= 0) return;
  u.mem.pinata = drops;
  rt.teams[u.team].report.gold += more;
  addFloatingText(rt, u, `+${more}골드`, "#fde047");
}

/** 증강으로 얻는 훈련 봇의 능력 */
export function setupDummy(rt: CombatRuntime, team: TeamState, u: RuntimeUnit): void {
  const i = Math.min(6, Math.max(0, rt.stage - 1));
  u.ccImmuneTimer = NO_LIMIT;
  switch (u.defId) {
    case DUMMY_TOWER:
      addStats(u, { hp: TOWER_HP[i] - u.baseHp });
      attach(u, {
        every: {
          sec: 4,
          run: (r, x) => {
            for (const e of nearestFoes(r, x, 3)) {
              beam(r, x, e, "#38bdf8", "lightning");
              dealDamage(r, x, e, e.maxHp * 0.05, "true", { proc: true });
            }
          },
        },
      });
      break;
    case DUMMY_PINATA:
      addStats(u, { hp: PINATA_EXTRA_HP[i] });
      attach(u, { taken: dropPinataGold, death: dropPinataGold });
      break;
    case DUMMY_OMELAS:
      addStats(u, { dr: 60 });
      addRedirect(team, (r, victim, amount, attacker) => {
        if (!u.alive || victim === u || victim.isDummy) return amount;
        dealDamage(r, attacker, u, amount * (1 - u.damageReduction / 100), "true", { flat: true, proc: true });
        return 0;
      });
      break;
    case DUMMY_DUMMIFY:
      addStats(u, { hp: (u.growth.dummyHp ?? 0) + 1150 * Math.max(0, rt.stage - (u.growth.dummyStage ?? rt.stage)) - u.baseHp });
      break;
    default:
  }
}

/** 전투마다 도적의 장갑이 쥐여 주는 아이템을 정한다 */
export function resolveThiefGloves(team: TeamState, u: RuntimeUnit, rng: () => number): void {
  const idx = u.items.findIndex((i) => i.includes("ThiefsGloves"));
  if (idx < 0) return;
  const radiant = (getItemDef(u.items[idx])?.category ?? "") === "radiant";
  const best = team.ctx.augments.some((a) => a.startsWith("da_luckygloves"));
  u.items.push(...rollThiefGloves(
    { uid: u.ownedUid, defId: u.defId, star: u.star, items: u.items, boardPos: null, benchSlot: null },
    radiant,
    rng,
    { best, tankOnly: u.defId === DUMMY_ARMOR },
  ));
}

export const isAugmentCombatImplemented = (id: string): boolean => Boolean(AUGMENT_COMBAT[id]);
