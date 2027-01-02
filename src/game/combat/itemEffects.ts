import { getChampionDef } from "../champions";
import { getCompletedCraftableItems, getItemDef, getRadiantItems } from "../items";
import type { OwnedUnit } from "../types";
import { hexDistance } from "../hex";
import { recommendedItemsFor } from "../recommend";
import {
  addGrowth,
  addShield,
  burn,
  cleanse,
  dealDamage,
  execute,
  gainMana,
  healUnit,
  makeUntargetable,
  schedule,
  scheduleFor,
  shred,
  stun,
  sunder,
} from "./damage";
import { attach, byStage, itemStatsToBlock } from "./effects";
import { addFloatingText, beam, vfxOn } from "./fx";
import {
  alliesOf,
  alliesWithin,
  foesWithin,
  nearestFoes,
  ownRow,
  shove,
} from "./grid";
import { addStats, addTimed, refresh } from "./stats";
import { summonVoid } from "./summons";
import type { CombatRuntime, EffectHooks, RuntimeUnit } from "./types";
import { NO_LIMIT } from "./types";

type ItemEffect = (rt: CombatRuntime, u: RuntimeUnit) => EffectHooks | void;

const isTankOrFighter = (u: RuntimeUnit) => u.def.role === "tank" || u.def.role === "fighter";

/** 일반/찬란한 아이템이 같은 동작을 수치만 바꿔 쓴다 */
const ITEM_EFFECTS: Record<string, ItemEffect> = {};
function def(id: string, radiantId: string | null, make: (radiant: boolean) => ItemEffect): void {
  ITEM_EFFECTS[id] = make(false);
  if (radiantId) ITEM_EFFECTS[radiantId] = make(true);
}

// ------------------------------------------------------------ 완성 아이템

def("DA_AdaptiveHelm", "DA_AdaptiveHelm_Radiant", (r) => (_rt, u) => {
  addStats(u, { manaGain: r ? 30 : 15 });
  if (isTankOrFighter(u)) addStats(u, r ? { armor: 85, mr: 85 } : { armor: 35, mr: 35 });
  else addStats(u, r ? { adPct: 35, ap: 35 } : { adPct: 10, ap: 10 });
});

def("DA_ArchangelsStaff", "DA_ArchangelsStaffRadiant", (r) => (rt, u) => {
  const t = rt.teams[u.team];
  const seraphim = t.ctx.augments.includes("da_seraphimsstaff");
  return {
    every: {
      sec: 5,
      run: (rt2, x) => {
        addStats(x, { ap: r ? 40 : 20 });
        addFloatingText(rt2, x, `AP+${r ? 40 : 20}`, "#38bdf8");
        // 증강 "고위천사의 지팡이": 주문력 110% 이상이면 마나 재생 +2
        if (seraphim && !x.mem.seraphim && x.ap >= 210) {
          x.mem.seraphim = 1;
          addStats(x, { manaRegen: 2 });
        }
      },
    },
  };
});

def("DA_Bloodthirster", "DA_BloodthirsterRadiant", (r) => () => ({
  below: {
    ratio: 0.5,
    run: (rt, u) => {
      addShield(rt, u, u.maxHp * (r ? 0.5 : 0.25), NO_LIMIT);
      addStats(u, { omnivamp: r ? 30 : 15 });
    },
  },
}));

def("DA_BlueBuff", "DA_BlueBuffRadiant", (r) => () => ({
  start: (rt, u) => gainMana(rt, u, r ? 20 : 10),
}));

def("DA_BrambleVest", "DA_BrambleVestRadiant", (r) => () => ({
  inMult: (_rt, _u, _a, o) => (o.basic ? (r ? 0.9 : 0.95) : 1),
  taken: (rt, u, _a, hit) => {
    if (!hit.basic || rt.elapsed < (u.mem.brambleNext ?? 0)) return;
    u.mem.brambleNext = rt.elapsed + 2;
    for (const e of foesWithin(rt, u, u, 1)) {
      dealDamage(rt, u, e, r ? 200 : 100, "magic", { proc: true });
    }
  },
}));

def("DA_Crownguard", "DA_CrownguardRadiant", (r) => (_rt, u) => {
  addStats(u, { healTaken: r ? 50 : 20 });
  return { start: (rt, x) => addShield(rt, x, x.maxHp * (r ? 0.3 : 0.2), 8) };
});

def("DA_Deathblade", "DA_DeathbladeRadiant", (r) => (rt, u) => {
  addStats(u, { adGain: r ? 30 : 15, adPct: u.growth.deathblade ?? 0 });
  if (rt.teams[u.team].ctx.augments.includes("da_deadlierblades")) {
    return {
      takedown: (rt2, x) => {
        addGrowth(rt2, x, "deathblade", 1);
        addStats(x, { adPct: 1 });
      },
    };
  }
});

def("DA_DragonsClaw", "DA_DragonsClawRadiant", (r) => () => ({
  every: { sec: 2, run: (rt, u) => healUnit(rt, u, u.maxHp * (r ? 0.05 : 0.025)) },
}));

def("DA_EdgeOfNight", "DA_EdgeOfNightRadiant", (r) => () => ({
  below: {
    ratio: 0.4,
    run: (rt, u) => {
      cleanse(u);
      makeUntargetable(rt, u, 1);
      healUnit(rt, u, (u.maxHp - u.hp) * (r ? 1 : 0.15));
    },
  },
}));

def("DA_Evenshroud", "DA_EvenshroudRadiant", (r) => () => ({
  start: (_rt, u) =>
    addTimed(u, "evenshroud", r ? { armor: 50, mr: 50 } : { armor: 15, mr: 15 }, r ? 20 : 15),
  every: {
    sec: 0.5,
    first: 0,
    run: (rt, u) => {
      for (const e of foesWithin(rt, u, u, r ? 3 : 2)) sunder(e, 30, 0.75);
    },
  },
}));

def("DA_GargoyleStoneplate", "DA_GargoyleStoneplate_Radiant", (r) => (rt, u) => {
  // 증강 "고독한 방패": 가로 열에 혼자 시작하면 최대 체력 +17%
  const alone = !rt.internalUnits.some((a) => a !== u && a.team === u.team && a.spawnRow === u.spawnRow);
  if (alone && rt.teams[u.team].ctx.augments.includes("da_soloplate")) addStats(u, { hpPct: 17 });
  return {
    every: {
      sec: 0.25,
      first: 0,
      run: (rt2, x) => {
        let n = 0;
        for (const e of rt2.internalUnits) {
          if (e.alive && e.team !== x.team && e.targetUid === x.uid) n += 1;
        }
        if (n === (x.mem.gargoyle ?? -1)) return;
        x.mem.gargoyle = n;
        addTimed(x, "gargoyle", { armor: n * (r ? 20 : 10), mr: n * (r ? 20 : 10) }, NO_LIMIT);
      },
    },
  };
});

def("DA_GiantSlayer", "DA_GiantSlayer_Radiant", (r) => () => ({
  outAmp: (_rt, _u, t) => (t.def.role === "tank" ? (r ? 30 : 15) : 0),
}));

def("DA_GuinsoosRageblade", "DA_GuinsoosRagebladeRadiant", (r) => () => ({
  every: { sec: 1, run: (_rt, u) => addStats(u, { asPct: r ? 16 : 7 }) },
}));

def("DA_HandOfJustice", "DA_HandOfJusticeRadiant", (r) => () => ({
  every: {
    sec: 0.25,
    first: 0,
    run: (_rt, u) => {
      const high = u.hp / u.maxHp > 0.5 ? 1 : 0;
      if (high === u.mem.hoj) return;
      u.mem.hoj = high;
      const atk = r ? 35 : 18;
      const vamp = r ? 25 : 12;
      addTimed(
        u,
        "hoj",
        high
          ? { adPct: atk * 2, ap: atk * 2, omnivamp: vamp }
          : { adPct: atk, ap: atk, omnivamp: vamp * 2 },
        NO_LIMIT,
      );
    },
  },
}));

def("DA_HextechGunblade", "DA_HextechGunbladeRadiant", (r) => (rt, u) => {
  const armed = rt.teams[u.team].ctx.augments.includes("da_armedandgenerous");
  const pct = r ? 0.4 : 0.2;
  return {
    dealt: (rt2, x, _t, hit) => {
      if (hit.dot) return;
      const wounded = alliesOf(rt2, x.team)
        .filter((a) => a.hp < a.maxHp)
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
      if (wounded[0]) healUnit(rt2, wounded[0], hit.amount * pct, x);
      // 증강 "무장한 관대함": 두 번째 대상도 75% 효율로 회복
      if (armed && wounded[1]) healUnit(rt2, wounded[1], hit.amount * pct * 0.75, x);
    },
  };
});

const precisionItem: ItemEffect = (_rt, u) => {
  addStats(u, { precision: 1 });
};
def("DA_InfinityEdge", "DA_InfinityEdgeRadiant", () => precisionItem);
def("DA_JeweledGauntlet", "DA_JeweledGauntletRadiant", () => precisionItem);

def("DA_IonicSpark", "DA_IonicSparkRadiant", (r) => (rt, u) => {
  const hook = (rt2: CombatRuntime, caster: RuntimeUnit, manaSpent: number) => {
    if (!u.alive || manaSpent <= 0 || hexDistance(u, caster) > 2) return;
    beam(rt2, u, caster, "#e879f9", "lightning");
    dealDamage(rt2, u, caster, manaSpent * (r ? 3 : 1.5), "magic", { proc: true });
  };
  rt.teams[u.team === "ally" ? "enemy" : "ally"].onAllyCast.push(hook);
  return {
    every: {
      sec: 0.5,
      first: 0,
      // 적의 마법 저항력을 깎는다(장착자가 아니라)
      run: (rt2, x) => {
        for (const e of foesWithin(rt2, x, x, 2)) shred(e, 30, 0.75);
      },
    },
  };
});

def("DA_KrakensFury", "DA_KrakensFury_Radiant", (r) => () => ({
  attack: (_rt, u) => {
    const n = u.mem.kraken ?? 0;
    if (n >= 15) return;
    u.mem.kraken = n + 1;
    addStats(u, { adPct: r ? 7 : 3.5 });
    if (n + 1 === 15) addStats(u, { asPct: r ? 30 : 15 });
  },
}));

def("DA_LastWhisper", "DA_LastWhisperRadiant", (r) => () => ({
  dealt: (_rt, _u, t, hit) => {
    if (hit.type === "physical") sunder(t, 30, r ? NO_LIMIT : 3);
  },
}));

def("DA_Morellonomicon", "DA_MorellonomiconRadiant", (r) => () => ({
  dealt: (rt, u, t, hit) => {
    if (!hit.dot) burn(rt, t, 10, u, r ? 2 : 1);
  },
}));

def("DA_RedBuff", "DA_RedBuffRadiant", (r) => () => ({
  dealt: (rt, u, t, hit) => {
    if (!hit.dot) burn(rt, t, 5, u, r ? 2 : 1);
  },
}));

def("DA_NashorsTooth", "DA_NashorsToothRadiant", (r) => () => ({
  dealt: (rt, u, _t, hit) => {
    if (hit.basic) gainMana(rt, u, hit.crit ? (r ? 6 : 4) : r ? 4 : 2);
  },
}));

def("DA_ProtectorsVow", "DA_ProtectorsVowRadiant", (r) => (rt, u) => {
  // 증강 "약속된 보호"
  if (rt.teams[u.team].ctx.augments.includes("da_promisedprotection")) {
    addStats(u, { hp: 175, manaGain: 15 });
  }
  return {
    start: (rt2, x) => gainMana(rt2, x, r ? 40 : 20),
    below: {
      ratio: 0.4,
      run: (rt2, x) => {
        gainMana(rt2, x, r ? 30 : 15);
        addShield(rt2, x, x.maxHp * (r ? 0.5 : 0.2), NO_LIMIT);
      },
    },
  };
});

def("DA_Quicksilver", "DA_QuicksilverRadiant", (r) => () => {
  const dur = r ? 45 : 18;
  return {
    start: (_rt, u) => {
      u.ccImmuneTimer = Math.max(u.ccImmuneTimer, dur);
    },
    every: {
      sec: 1,
      run: (rt, u) => {
        if (rt.elapsed <= dur + 0.01) addStats(u, { asPct: r ? 6 : 3 });
      },
    },
  };
});

def("DA_RabadonsDeathcap", "DA_RabadonsDeathcap_Radiant", (r) => (rt, u) => {
  addStats(u, { apGain: r ? 30 : 15, ap: u.growth.deathcap ?? 0 });
  if (rt.teams[u.team].ctx.augments.includes("da_deadliercaps")) {
    addStats(u, { manaRegen: 1 });
    return {
      takedown: (rt2, x) => {
        addGrowth(rt2, x, "deathcap", 1);
        addStats(x, { ap: 1 });
      },
    };
  }
});

def("DA_SpearOfShojin", "DA_SpearOfShojinRadiant", (r) => () => ({
  attack: (rt, u) => gainMana(rt, u, r ? 10 : 5),
}));

def("DA_SpiritVisage", "DA_SpiritVisage_Radiant", (r) => (rt, u) => {
  const redemption = rt.teams[u.team].ctx.augments.includes("da_spiritofredemption");
  return {
    every: {
      sec: 1,
      run: (rt2, x) => {
        healUnit(rt2, x, (x.maxHp - x.hp) * (r ? 0.04 : 0.02));
        // 증강 "구원의 영혼": 5초마다 1칸 내 아군이 잃은 체력의 8% 회복
        if (!redemption) return;
        x.mem.redemption = (x.mem.redemption ?? 0) + 1;
        if (x.mem.redemption % 5 !== 0) return;
        for (const a of alliesWithin(rt2, x, x, 1)) healUnit(rt2, a, (a.maxHp - a.hp) * 0.08, x);
      },
    },
  };
});

def("DA_SteadfastHeart", "DA_SteadfastHeartRadiant", (r) => (rt, u) => {
  const heart = rt.teams[u.team].ctx.augments.includes("da_heartofsteel");
  if (u.growth.steadfastHp) addStats(u, { hp: u.growth.steadfastHp });
  const hooks: EffectHooks = {
    inMult: (_rt, x) => 1 - (x.hp / x.maxHp > 0.5 ? (r ? 30 : 15) : r ? 10 : 5) / 100,
  };
  // 증강 "강철의 심장": 10초 생존할 때마다 영구히 체력 +18
  if (heart) {
    hooks.every = { sec: 10, run: (rt2, x) => addGrowth(rt2, x, "steadfastHp", 18) };
  }
  return hooks;
});

def("DA_SteraksGage", "DA_SteraksGageRadiant", (r) => () => ({
  below: {
    ratio: 0.6,
    run: (rt, u) => addShield(rt, u, u.maxHp * (r ? 0.8 : 0.4), r ? 6 : 4, u, { fading: true }),
  },
}));

def("DA_StrikersFlail", "DA_StrikersFlailRadiant", (r) => () => ({
  dealt: (_rt, u, _t, hit) => {
    if (!hit.crit) return;
    const slot = (u.mem.flail ?? 0) % 4;
    u.mem.flail = (u.mem.flail ?? 0) + 1;
    addTimed(u, `flail${slot}`, { amp: r ? 10 : 5 }, 5);
  },
}));

def("DA_SunfireCape", "DA_SunfireCape_Radiant", (r) => () => ({
  every: {
    sec: 2,
    run: (rt, u) => {
      const near = foesWithin(rt, u, u, 2);
      const t = near.find((e) => e.burnTimer <= 0) ?? near[0];
      if (t) burn(rt, t, 10, u, r ? 2 : 1);
    },
  },
}));

def("DA_TitansResolve", "DA_TitansResolve_Radiant", (r) => () => {
  const stack = (_rt: CombatRuntime, u: RuntimeUnit) => {
    const n = u.mem.titan ?? 0;
    if (n >= 25) return;
    u.mem.titan = n + 1;
    addStats(u, r ? { adPct: 4, ap: 4 } : { adPct: 2, ap: 2 });
    if (n + 1 === 25) {
      addStats(u, { hpPct: r ? 30 : 15 });
      u.ccImmuneTimer = NO_LIMIT;
    }
  };
  return {
    attack: stack,
    taken: (rt, u, _a, hit) => {
      if (!hit.dot) stack(rt, u);
    },
  };
});

def("DA_VoidStaff", "DA_VoidStaffRadiant", (r) => () => ({
  dealt: (_rt, _u, t, hit) => {
    if (!hit.dot) shred(t, 30, r ? NO_LIMIT : 5);
  },
}));

// 체력·능력치만 주는 완성 아이템(효과 없음): 워모그의 갑옷
// 도적의 장갑은 전투 시작 전에 아이템 2개로 펼친다(expandThiefGloves)

// ------------------------------------------------------------ 상징

const emblem = (id: string, fn: ItemEffect) => {
  ITEM_EFFECTS[id] = fn;
};
emblem("DA_Virtuosos19_Emblem", () => ({
  dealt: (rt, u, t, hit) => {
    if (!hit.skill || hit.proc) return;
    const added = Math.max(0, 3 - t.charmTimer);
    t.charmTimer = Math.max(t.charmTimer, 3);
    const c = rt.teams[u.team].report.counters;
    c.charmSeconds = (c.charmSeconds ?? 0) + added;
  },
}));
emblem("DA_Bodyguard19_Emblem", () => ({
  every: {
    sec: 0.5,
    first: 0,
    run: (_rt, u) =>
      addTimed(u, "bodyguardEmblem", { adPct: u.armor * 0.2, ap: u.mr * 0.2 }, NO_LIMIT),
  },
}));
emblem("DA_Renegade19_Emblem", () => ({
  dealt: (rt, u, t, hit) => {
    if (!hit.crit || hit.proc || !t.alive || rt.rng() >= 0.5) return;
    dealDamage(rt, u, t, hit.amount * 0.4 / (u.critDamage / 100), "true", { proc: true, flat: true });
  },
}));
emblem("DA_Arcanist19_Emblem", () => ({
  takedown: (rt, u, _v, killed) => {
    if (killed) gainMana(rt, u, 10);
  },
}));
emblem("TFT_Emblem_CHANGEME", () => ({
  cast: (_rt, u, _t, spent) => {
    u.mem.prodigyMana = (u.mem.prodigyMana ?? 0) + spent;
    while (u.mem.prodigyMana >= 15) {
      u.mem.prodigyMana -= 15;
      addStats(u, { hpPct: 1 });
    }
  },
}));
emblem("DA_Swiftstriker19_Emblem", () => ({
  attack: (rt, u, t) => {
    dealDamage(rt, u, t, byStage(rt, 12, 50), "true", { proc: true });
  },
}));
emblem("DA_Frontman19_Emblem", () => ({
  every: {
    sec: 5,
    run: (_rt, u) => {
      u.mem.frontmanStrike = 1;
    },
  },
  attack: (rt, u, t) => {
    if (!u.mem.frontmanStrike) return;
    u.mem.frontmanStrike = 0;
    dealDamage(rt, u, t, u.maxHp * 0.12, "magic", { proc: true });
  },
}));
emblem("DA_Mosher19_Emblem", () => ({
  outAmp: (_rt, _u, t) => 40 * (1 - t.hp / t.maxHp),
}));
emblem("DA_Manager19_Emblem", () => ({
  cast: (rt, u, _t, spent) => {
    const star = alliesOf(rt, u.team).find((a) => a !== u && a.onSpotlight);
    if (star) gainMana(rt, star, spent * 0.2);
  },
}));
emblem("DA_Choreographer19_Emblem", (_rt, u) => {
  addStats(u, ownRow(u) <= 1 ? { healPower: 25, healTaken: 25 } : { asPct: 20 });
});
emblem("DA_Juggernaut19_Emblem", () => ({
  start: (_rt, u) => {
    u.ccImmuneTimer = NO_LIMIT;
  },
  outAmp: (_rt, u) => 5 * Math.floor(u.maxHp / 1000),
}));

// ------------------------------------------------------------ 유물

const artifact = (id: string, fn: ItemEffect) => {
  ITEM_EFFECTS[id] = fn;
};

artifact("DA_Artifact_TitanicHydra", () => ({
  attack: (rt, u, t) => {
    const dmg = (e: RuntimeUnit) =>
      dealDamage(rt, u, e, u.maxHp * 0.02 + u.ad * 0.04, "physical", { proc: true });
    const around = foesWithin(rt, u, t, 1);
    dmg(t);
    for (const e of around) if (e !== t) dmg(e);
  },
}));
artifact("DA_Artifact_MogulsMail", (rt, u) => {
  if (rt.teams[u.team].ctx.augments.includes("da_thegoldendragon")) addStats(u, { hp: 600, dr: 15 });
  return {
    taken: (rt2, x, _a, hit) => {
      const n = x.mem.mogul ?? 0;
      if (hit.dot || n >= 35) return;
      x.mem.mogul = n + 1;
      addStats(x, { hp: 3, armor: 1, mr: 1 });
      if (n + 1 === 35) {
        rt2.teams[x.team].report.gold += 1;
        addFloatingText(rt2, x, "+1 골드", "#fde047");
        const drip = (r: CombatRuntime) => {
          r.teams[x.team].report.gold += 1;
          addFloatingText(r, x, "+1 골드", "#fde047");
          scheduleFor(r, x, 11, drip);
        };
        scheduleFor(rt2, x, 11, drip);
      }
    },
  };
});
artifact("DA_Artifact_RapidFireCannon", (_rt, u) => {
  addStats(u, { range: 1 });
  return {
    takedown: (_rt2, x, _v, killed) => {
      if (killed) addStats(x, { range: 1 });
    },
  };
});
artifact("DA_Artifact_VoidGauntlet", () => ({
  death: (rt, u) => {
    const stored = u.maxHp * (0.3 + 0.025 * Math.floor(rt.elapsed));
    const victims = foesWithin(rt, u, u, 4);
    if (victims.length === 0) return;
    vfxOn(rt, "blast", u, 2.4, "#a855f7", 0.6);
    for (const e of victims) dealDamage(rt, u, e, stored / victims.length, "magic", { proc: true });
  },
}));
artifact("DA_Artifact_ForbiddenIdol", () => ({
  shielded: (_rt, u, amount) => addStats(u, { hp: amount * 0.5 }),
}));
artifact("DA_Artifact_GamblersBlade", (rt, u) => {
  addStats(u, { asPct: Math.min(30, Math.max(0, rt.teams[u.team].ctx.gold)) });
  return {
    attack: (rt2, x) => {
      if (rt2.rng() >= 0.06) return;
      rt2.teams[x.team].report.gold += 1;
      addFloatingText(rt2, x, "+1 골드", "#fde047");
    },
  };
});
artifact("DA_Artifact_LightshieldCrest", () => {
  const amount = (u: RuntimeUnit) => (u.armor + u.mr) * 0.7;
  return {
    every: {
      sec: 3,
      run: (rt, u) => {
        const low = alliesOf(rt, u.team).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        if (low) addShield(rt, low, amount(u), 5, u);
      },
    },
    death: (rt, u) => {
      for (const a of alliesOf(rt, u.team)) addShield(rt, a, amount(u), 5, u);
    },
  };
});
artifact("DA_Artifact_LudensTempest", () => ({
  dealt: (rt, u, t, hit) => {
    if (!hit.killed || hit.proc || hit.dot) return;
    const over = hit.overkill;
    for (const e of nearestFoes(rt, u, 2, t, t)) {
      beam(rt, t, e, "#38bdf8", "lightning");
      dealDamage(rt, u, e, over + 130, "magic", { proc: true });
    }
  },
}));
artifact("DA_Artifact_LichBane", () => ({
  cast: (_rt, u) => {
    u.mem.lichBane = 1;
  },
  attack: (rt, u, t) => {
    if (!u.mem.lichBane) return;
    u.mem.lichBane = 0;
    dealDamage(rt, u, t, byStage(rt, 175, 575), "magic", { proc: true });
  },
}));
artifact("DA_Artifact_Manazane", () => ({
  cast: (rt, u) => {
    if (u.mem.manazane) return;
    u.mem.manazane = 1;
    for (let i = 1; i <= 10; i++) scheduleFor(rt, u, i * 0.5, (r) => gainMana(r, u, 11));
  },
}));
artifact("DA_Artifact_WitsEnd", () => ({
  attack: (rt, u, t) => {
    dealDamage(rt, u, t, byStage(rt, 25, 100), "magic", { proc: true });
  },
  dealt: (rt, u, _t, hit) => {
    if (hit.type === "magic" && !hit.dot) healUnit(rt, u, hit.amount * 0.25);
  },
}));
artifact("DA_Artifact_NavoriFlickerblade", () => ({
  attack: (_rt, u) => {
    u.mem.flicker = (u.mem.flicker ?? 0) + 1;
    addStats(u, { asPct: 4 });
    if (u.mem.flicker % 3 === 0) addStats(u, { adPct: 2, ap: 2 });
  },
}));
artifact("DA_Artifact_Mittens", (_rt, u) => {
  u.immuneDots = true;
});
artifact("DA_Artifact_TheIndomitable", () => ({
  start: (rt, u) => {
    u.ccImmuneTimer = NO_LIMIT;
    const t = nearestFoes(rt, u, 1)[0];
    if (t) {
      u.targetUid = t.uid;
      shove(rt, t, u, 2);
    }
  },
}));
artifact("DA_Artifact_Dawncore", (_rt, u) => {
  u.manaCostFlat += 10;
  return {
    cast: (_rt2, x) => {
      x.mem.dawncore = (x.mem.dawncore ?? 0) + 1;
      if (x.baseMaxMana > 0 && !x.isAttackStackMana && !x.isTimerMana) {
        x.manaCostCutPct = Math.min(90, x.manaCostCutPct + 5);
      }
    },
  };
});
const aegis = (kind: "dawn" | "dusk"): ItemEffect => (_rt, u) => {
  const other = kind === "dawn" ? "DA_Artifact_AegisOfDusk" : "DA_Artifact_AegisOfDawn";
  const sec = u.items.includes(other) ? 1.25 : 2.5;
  return {
    every: {
      sec,
      run: (rt, x) => {
        const near = foesWithin(rt, x, x, 1);
        if (near.length === 0) return;
        const key = kind === "dawn" ? "armor" : "mr";
        for (const e of near) addStats(e, { [key]: -3 });
        addStats(x, { [key]: 3 * near.length });
        const stageMult = byStage(rt, 1, 2);
        if (kind === "dawn") healUnit(rt, x, x.armor * 0.2 * stageMult);
        else for (const e of near) dealDamage(rt, x, e, x.mr * 0.18 * stageMult, "magic", { proc: true });
      },
    },
  };
};
artifact("DA_Artifact_AegisOfDawn", aegis("dawn"));
artifact("DA_Artifact_AegisOfDusk", aegis("dusk"));
artifact("DA_Artifact_Fishbones", (_rt, u) => {
  addStats(u, { range: 2 });
  return {
    attack: (rt, x) => {
      const pool = rt.internalUnits.filter(
        (e) => e.alive && e.team !== x.team && e.stealthTimer <= 0 && hexDistance(x, e) <= x.range,
      );
      if (pool.length > 0) x.targetUid = pool[Math.floor(rt.rng() * pool.length)].uid;
    },
  };
});
artifact("DA_Artifact_Hullcrusher", () => ({
  every: {
    sec: 0.5,
    first: 0,
    run: (rt, u) => {
      const alone = alliesWithin(rt, u, u, 1, false).length === 0 ? 1 : 0;
      if (alone === (u.mem.hull ?? 0)) return;
      u.mem.hull = alone;
      addTimed(u, "hull", alone ? { hp: 500, adPct: 15, ap: 15 } : {}, NO_LIMIT);
    },
  },
}));
artifact("DA_Artifact_StatikkShiv", () => ({
  attack: (rt, u, t) => {
    u.mem.statikk = (u.mem.statikk ?? 0) + 1;
    if (u.mem.statikk % 3 !== 0) return;
    let from = t;
    for (const e of nearestFoes(rt, u, 6, t)) {
      beam(rt, from, e, "#a5f3fc", "lightning");
      dealDamage(rt, u, e, 15 + 35 * (u.ap / 100), "magic", { proc: true });
      from = e;
    }
  },
}));
artifact("DA_Item_Artifact_TalismanOfAscension", () => ({
  start: (rt, u) =>
    scheduleFor(rt, u, 22, () => {
      addStats(u, { hpPct: 100, manaRegen: 12, amp: 120 });
      vfxOn(rt, "ring", u, 1.3, "#fde047", 0.7);
      addFloatingText(rt, u, "승천!", "#fde047", true);
    }),
}));
artifact("DA_Artifact_BlightingJewel", () => ({
  dealt: (rt, u, t, hit) => {
    if (hit.type !== "magic") return;
    // 지속 피해는 0.5초마다 한 번만 적용
    if (hit.dot) {
      if (rt.elapsed < (t.mem.blightNext ?? 0)) return;
      t.mem.blightNext = rt.elapsed + 0.5;
    }
    if (t.mr <= 0) gainMana(rt, u, 2);
    else addStats(t, { mr: -2 });
  },
}));
artifact("DA_Artifact_EternalPact", () => ({
  start: (rt, u) => {
    const mate = alliesOf(rt, u.team)
      .filter((a) => a !== u)
      .sort((a, b) => b.maxHp - a.maxHp)[0];
    if (!mate) return;
    attach(mate, {
      death: () => {
        if (u.alive) addStats(u, { manaRegen: 10, ap: 40 });
      },
      cast: (rt2) => gainMana(rt2, u, 10),
    });
    mate.hooks.every.push({
      sec: 6,
      left: 6,
      run: (rt2, m) => {
        if (u.alive) addShield(rt2, m, u.ap * 2, 6, u);
      },
    });
  },
}));
artifact("DA_Artifact_SilvermereDawn", (_rt, u) => {
  u.fixedAttackSpeed = 0.5;
  u.mem.stunImmune = 1;
  return {
    attack: (rt, x, t) => {
      stun(rt, t, 0.8, x);
    },
  };
});
artifact("DA_Artifact_ZhonyasParadox", () => ({
  below: {
    ratio: 0.4,
    run: (rt, u) => {
      cleanse(u);
      u.invulnTimer = Math.max(u.invulnTimer, 3);
      makeUntargetable(rt, u, 3);
      vfxOn(rt, "shield", u, 0.9, "#fde047", 0.8);
    },
  },
}));
artifact("DA_Artifact_DeathsDefiance", () => {
  // 피해의 절반은 바로, 나머지 절반은 4초에 걸쳐 죽지 않는 선에서 받는다
  let pending = 0;
  return {
    inMult: (_rt, _u, _a, o) => {
      if (o.dot) return 1;
      pending = 1;
      return 0.5;
    },
    taken: (rt, u, _a, hit) => {
      if (!pending || hit.dot) return;
      pending = 0;
      for (let i = 1; i <= 8; i++) {
        scheduleFor(rt, u, i * 0.5, () => {
          u.hp = Math.max(1, u.hp - hit.amount / 8);
        });
      }
    },
  };
});
artifact("DA_Artifact_HellfireHatchet", () => ({
  attack: (rt, u, t) => {
    dealDamage(rt, u, t, t.maxHp * 0.03, "physical", { proc: true });
  },
  every: {
    sec: 0.25,
    first: 0,
    run: (_rt, u) => {
      const miss = Math.floor((1 - u.hp / u.maxHp) * 100);
      if (miss === (u.mem.hatchet ?? 0)) return;
      u.mem.hatchet = miss;
      addTimed(u, "hatchet", { asPct: miss * 1.5 }, NO_LIMIT);
    },
  },
}));
artifact("DA_Artifact_HorizonFocus", () => ({
  stunned: (rt, u, t) => {
    beam(rt, u, t, "#93c5fd", "lightning");
    dealDamage(rt, u, t, t.maxHp * 0.3, "magic", { proc: true });
  },
}));
artifact("DA_Artifact_SeekersArmguard", () => ({
  takedown: (_rt, u) => addStats(u, { armor: 20, mr: 20, ap: 20 }),
}));
artifact("DA_Artifact_CappaJuice", (_rt, u) => {
  const hats = u.growth.cappa ?? 0;
  if (hats > 0) addStats(u, { adPct: hats, ap: hats });
  return {
    takedown: (rt, x) => {
      addGrowth(rt, x, "cappa", 1);
      addStats(x, { adPct: 1, ap: 1 });
    },
    death: (rt, x) => addGrowth(rt, x, "cappa", -Math.ceil((x.growth.cappa ?? 0) * 0.2)),
  };
});
artifact("DA_Artifact_GoldCollector", () => ({
  dealt: (rt, u, t) => {
    if (t.alive && !t.isDummy && t.hp / t.maxHp < 0.12) execute(rt, u, t);
  },
  takedown: (rt, u, _v, killed) => {
    if (!killed || rt.rng() >= 0.25) return;
    rt.teams[u.team].report.gold += 1;
    addFloatingText(rt, u, "+1 골드", "#fde047");
  },
}));
artifact("DA_Artifact_InfinityForce", (rt, u) => {
  // 증강 "무한한 보호": 같은 가로 열 아군에게 체력 15% 보호막
  if (!rt.teams[u.team].ctx.augments.includes("da_infinityprotection")) return;
  return {
    start: (rt2, x) => {
      for (const a of alliesOf(rt2, x.team)) {
        if (a.spawnRow === x.spawnRow) addShield(rt2, a, a.maxHp * 0.15, NO_LIMIT, x);
      }
    },
  };
});

// ------------------------------------------------------------ 지원 아이템(증강으로만 얻음)

artifact("DA_Item_RanduinsOmen", () => ({
  start: (rt, u) => {
    for (const a of alliesWithin(rt, u, u, 1)) addStats(a, { armor: 40, mr: 40 });
  },
}));
artifact("DA_Item_ZekesHerald", () => ({
  start: (rt, u) => {
    for (const a of alliesOf(rt, u.team)) {
      if (a.row === u.row && hexDistance(a, u) <= 2) addStats(a, { asPct: 33 });
    }
  },
}));
artifact("DA_Item_ChaliceOfPower", () => ({
  start: (rt, u) => {
    for (const a of alliesOf(rt, u.team)) {
      if (a.row === u.row && hexDistance(a, u) <= 2) addStats(a, { ap: 25, manaRegen: 1 });
    }
  },
}));

artifact("DA_Item_ZzRotPortal", () => ({ start: (rt, u) => summonVoid(rt, u) }));

// ------------------------------------------------------------ 전략가 아이템 (10% 확률로 1골드)

const tacticianGold = (rt: CombatRuntime, u: RuntimeUnit): void => {
  if (rt.rng() >= 0.1) return;
  rt.teams[u.team].report.gold += 1;
  addFloatingText(rt, u, "+1 골드", "#fde047");
};
ITEM_EFFECTS.DA_TacticiansCape = () => ({ every: { sec: NO_LIMIT, first: 10, run: tacticianGold } });
ITEM_EFFECTS.DA_TacticiansShield = () => ({ death: tacticianGold });
ITEM_EFFECTS.DA_TacticiansCrown = () => ({ won: tacticianGold });

// ------------------------------------------------------------ 적용

/** 도적의 장갑: 이번 전투에 쓸 아이템 2개를 뽑는다. 추천 전용 증강·탱커 전용 봇을 반영한다. */
export function rollThiefGloves(
  unit: OwnedUnit,
  radiant: boolean,
  rng: () => number,
  opts: { best?: boolean; tankOnly?: boolean } = {},
): string[] {
  const pool = (radiant ? getRadiantItems() : getCompletedCraftableItems()).filter(
    (i) => !(i.radiantBaseId ?? i.id).includes("ThiefsGloves"),
  );
  const tankIds = new Set([
    "DA_WarmogsArmor", "DA_BrambleVest", "DA_DragonsClaw", "DA_GargoyleStoneplate",
    "DA_Crownguard", "DA_SunfireCape", "DA_SteadfastHeart", "DA_ProtectorsVow",
    "DA_Evenshroud", "DA_IonicSpark", "DA_SpiritVisage",
  ]);
  let list = pool;
  if (opts.tankOnly) list = pool.filter((i) => tankIds.has(i.radiantBaseId ?? i.id));
  else if (opts.best) {
    const d = getChampionDef(unit.defId);
    const rec = d ? recommendedItemsFor(d) : [];
    const best = pool.filter((i) => rec.includes(i.radiantBaseId ?? i.id));
    if (best.length >= 2) list = best;
  }
  const out: string[] = [];
  const left = [...list];
  while (out.length < 2 && left.length > 0) {
    out.push(left.splice(Math.floor(rng() * left.length), 1)[0].id);
  }
  return out;
}

/** 장착 아이템의 능력치와 효과를 모두 적용한다. 같은 아이템을 두 개 들면 두 번 적용된다. */
export function applyItems(rt: CombatRuntime, u: RuntimeUnit): void {
  const augs = rt.teams[u.team].ctx.augments;
  for (const id of u.items) {
    const d = getItemDef(id);
    if (!d) continue;
    addStats(u, itemStatsToBlock(d.stats));
    if (d.stats.startingMana) u.mana = Math.min(u.maxMana, u.mana + d.stats.startingMana);
    const fx = ITEM_EFFECTS[id];
    const hooks = fx?.(rt, u);
    if (hooks) attach(u, hooks);
    // 조합 아이템을 강화하는 증강: 완성 아이템에 들어간 조합 아이템도 센다
    const parts = d.category === "component" ? [id] : (d.components ?? componentsOfRadiant(d.radiantBaseId) ?? []);
    for (const c of parts) {
      if (c === "GiantsBelt" && augs.includes("da_beltoverflow")) addStats(u, { hp: 85 });
      if (c === "BFSword" && augs.includes("da_swordoverflow")) addStats(u, { asPct: 4 });
      if (c === "NeedlesslyLargeRod" && augs.includes("da_wandoverflow")) addStats(u, { asPct: 5 });
      if ((c === "Spatula" || c === "FryingPan") && augs.includes("da_urf")) addStats(u, { asPct: 20, manaRegen: 3 });
    }
  }
  refresh(u);
}

function componentsOfRadiant(baseId?: string): string[] | undefined {
  return baseId ? getItemDef(baseId)?.components : undefined;
}

export function hasItemEffect(id: string): boolean {
  return Boolean(ITEM_EFFECTS[id]);
}

export { schedule };
