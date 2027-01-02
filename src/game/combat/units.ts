import type { ArenaHex, ChampionDef, StarLevel } from "../types";
import { getStarScaledHpAd, threeStarBonusHp } from "../champions";
import { hexKey, hexToLogical } from "../hex";
import { emptyHooks } from "./effects";
import { emptyTotals, refresh } from "./stats";
import type { CombatRuntime, RuntimeUnit, Team } from "./types";

export interface UnitSpec {
  uid: string;
  def: ChampionDef;
  team: Team;
  star: StarLevel;
  items: string[];
  hex: ArenaHex;
  /** 경기 중 보유한 기물의 uid. 소환물은 빈 문자열 */
  ownedUid?: string;
  growth?: Record<string, number>;
  isMonster?: boolean;
  isDummy?: boolean;
  isSummon?: boolean;
  heroKit?: boolean;
  /** 기본 능력치를 직접 정하는 소환물용 */
  base?: { hp?: number; ad?: number; attackSpeed?: number; armor?: number };
}

/** 전투용 기물을 만든다. 모든 전투 능력치는 기본값에서 시작하고 효과는 stats.ts 로만 더한다 */
export function makeUnit(spec: UnitSpec): RuntimeUnit {
  const { def } = spec;
  const scaled = getStarScaledHpAd(def, spec.star);
  const hp = spec.base?.hp ?? scaled.hp + threeStarBonusHp(def, spec.star);
  const ad = spec.base?.ad ?? scaled.ad;
  const pos = hexToLogical(spec.hex.row, spec.hex.col);
  const maxMana = def.noMana ? 0 : def.maxMana;
  const u: RuntimeUnit = {
    uid: spec.uid,
    defId: def.id,
    team: spec.team,
    star: spec.star,
    items: [...spec.items],
    row: spec.hex.row,
    col: spec.hex.col,
    renderX: pos.x,
    renderY: pos.y,
    hp,
    maxHp: hp,
    shield: 0,
    mana: def.noMana ? 0 : Math.min(maxMana, def.startMana),
    maxMana,
    ad,
    ap: 100,
    armor: def.armor,
    mr: def.mr,
    attackSpeed: def.attackSpeed,
    critChance: def.critChance,
    critDamage: def.critDamage,
    range: def.range,
    omnivamp: 0,
    damageAmp: 0,
    damageReduction: 0,
    alive: true,
    stunTimer: 0,
    burnTimer: 0,
    woundTimer: 0,
    sunderTimer: 0,
    shredTimer: 0,
    stealthTimer: 0,
    attackAnimProgress: 0,
    castAnimProgress: 0,
    facingLeft: spec.team === "enemy",
    targetUid: null,
    damageDealtPhysical: 0,
    damageDealtMagic: 0,
    damageDealtTrue: 0,
    damageTaken: 0,
    healingDone: 0,
    kills: 0,
    onSpotlight: false,

    def,
    isMonster: Boolean(spec.isMonster),
    isDummy: Boolean(spec.isDummy),
    isSummon: Boolean(spec.isSummon),
    baseHp: hp,
    baseAd: ad,
    baseAttackSpeed: spec.base?.attackSpeed ?? def.attackSpeed,
    baseArmor: spec.base?.armor ?? def.armor,
    baseMr: spec.base?.armor ?? def.mr,
    baseRange: def.range,
    fixedAttackSpeed: null,
    bonusAsPct: 0,
    overtimeAsPct: 0,
    manaRegen: 0,
    healPower: 0,
    healTaken: 0,
    manaGain: 0,
    hpGainMult: 1,
    totals: emptyTotals(),
    timed: [],
    shields: [],
    attackProgress: 0,
    attackCount: 0,
    castCount: 0,
    castLock: 0,
    manaLock: 0,
    isAttackStackMana: Boolean(def.isAttackStackMana),
    isTimerMana: Boolean(def.isTimerMana),
    noMana: Boolean(def.noMana) || maxMana <= 0,
    noBasicAttack: Boolean(def.noBasicAttack) || ad <= 0,
    traitsEn: new Set(),
    traitsOwn: new Set(def.traitsEn),
    starIdx: Math.min(2, Math.max(0, spec.star - 1)) as 0 | 1 | 2,
    spawnRow: spec.hex.row,
    spawnCol: spec.hex.col,
    moveFromX: pos.x,
    moveFromY: pos.y,
    moveToX: pos.x,
    moveToY: pos.y,
    moveTimer: 0,
    moveDuration: 0,
    manaPerAttack: def.manaPerAttack ?? 10,
    manaCostCutPct: 0,
    manaCostFlat: 0,
    baseMaxMana: maxMana,
    burnPct: 0,
    burnTick: 0,
    burnSource: null,
    sunderPct: 0,
    shredPct: 0,
    charmTimer: 0,
    slowTimer: 0,
    slowPct: 0,
    weakenTimer: 0,
    weakenPct: 0,
    vulnTimer: 0,
    vulnPct: 0,
    tauntTimer: 0,
    tauntBy: null,
    ccImmuneTimer: 0,
    invulnTimer: 0,
    untargetByAttackTimer: 0,
    immuneDots: false,
    skillPrecision: false,
    empowered: null,
    empoweredAttacks: 0,
    mem: {},
    growth: { ...(spec.growth ?? {}) },
    damagers: new Map(),
    hooks: emptyHooks(),
    attackOverride: null,
    flatBlock: null,
    heroKit: Boolean(spec.heroKit),
    biasUpgraded: false,
    ascended: false,
    encorePower: 0,
    damageMult: 1,
    healReceived: 0,
    shieldAbsorbed: 0,
    ownedUid: spec.ownedUid ?? "",
  };
  if (def.passiveManaRegen) u.totals.manaRegen += def.passiveManaRegen;
  refresh(u);
  return u;
}

/** 전장에 기물을 추가한다(전투 시작 전과 도중 모두) */
export function addUnitToBattle(rt: CombatRuntime, u: RuntimeUnit): void {
  // rt.units(화면용)와 rt.internalUnits 는 같은 배열이다
  rt.internalUnits.push(u);
  rt.occupied.set(hexKey(u.row, u.col), u);
  rt.orderDirty = true;
}
