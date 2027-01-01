import type {
  ArenaHex,
  CombatState,
  CombatUnitSnapshot,
  CombatVfx,
  DamageType,
  OwnedUnit,
} from "./types";
import { getChampionDef, getStarScaledHpAd } from "./champions";
import { getMonsterDef, isMonsterId } from "./monsters";
import { getItemDef } from "./items";
import {
  evalEntry192b,
  getUnit192bRecord,
  type EvalUnitContext192b,
  type SkillEntry192b,
} from "./skills192b";
import {
  computeTeamTraitModifiers,
  evaluateBoardTraits,
  getKdaSpotlightHexes,
  type TeamTraitCombatModifiers,
} from "./traits";
import {
  findEmptyHexNear,
  findNextHexStep,
  hexDistance,
  hexKey,
  hexToLogical,
  playerBoardToAllyArena,
  playerBoardToEnemyArena,
} from "./hex";
import {
  type AugmentCombatRules,
  evaluateAugmentCombatRules,
} from "./augmentsAndGalaxies";
import { sfx } from "./sound";

interface RuntimeUnit extends CombatUnitSnapshot {
  baseAttackSpeed: number;
  baseAdByStar: number;
  bonusAsPct: number;
  attackCooldown: number;
  moveFromX: number;
  moveFromY: number;
  moveToX: number;
  moveToY: number;
  moveTimer: number;
  moveDuration: number;
  attackCount: number;
  castCount: number;
  noMana: boolean;
  isAttackStackMana: boolean;
  isTimerMana: boolean;
  noBasicAttack: boolean;
  empoweredAttacks: number;
  yunaraStacks: number;
  jhinViolins: number;
  apheliosChakrams: number;
  apheliosMaxTriggered: boolean;
  olafRevived: boolean;
  olafUndyingActive: boolean;
  shyvanaTransformed: boolean;
  tibbersEnraged: boolean;
  mordekaiserEmpowered: boolean;
  sonaChordTimer: number;
  passiveOneSecTimer: number;
  auraRemaining: number;
  auraDps: number;
  auraHealSelf: number;
  auraHealAlly: number;
  auraRadius: number;
  titanStacks: number;
  archangelTimer: number;
  sunfireTimer: number;
  dragonClawTimer: number;
  spiritVisageTimer: number;
  quicksilverTimer: number;
  nashorTimer: number;
  manazaneTimer: number;
  manaPerSec: number;
  manaPerAttack: number;
  isTankManaOnHit: boolean;
  isAssassinOffTargetDr: boolean;
  castSeconds: number;
  skillCanCrit: boolean;
  hasBlueBuff: boolean;
  hasShojin: boolean;
  hasGuinsoo: boolean;
  hasGiantSlayer: boolean;
  hasLastWhisper: boolean;
  hasVoidStaff: boolean;
  hasMorelloOrRed: boolean;
  hasBramble: boolean;
  hasGargoyle: boolean;
  hasGunblade: boolean;
  hasKrakens: boolean;
  hasGoldCollector: boolean;
  edgeOfNightTriggered: boolean;
  bloodthirsterTriggered: boolean;
  sterakTriggered: boolean;
  protectorsVowTriggered: boolean;
  zhonyaTriggered: boolean;
  frontmanShieldTriggered: boolean;
  crownguardTimer: number;
  crownguardExpired: boolean;
  traitsEn: Set<string>;
}

export interface CombatRuntime extends CombatState {
  internalUnits: RuntimeUnit[];
  allyMods: TeamTraitCombatModifiers;
  enemyMods: TeamTraitCombatModifiers;
  allyAugRules: AugmentCombatRules;
  enemyAugRules: AugmentCombatRules;
  allyAscended: boolean;
  enemyAscended: boolean;
  allyStun8Triggered: boolean;
  allyStun18Triggered: boolean;
  enemyStun8Triggered: boolean;
  enemyStun18Triggered: boolean;
  wolfAmbushTriggered: boolean;
  periodicTimer: number;
  seq: number;
  silent: boolean;
  muteAudio: boolean;
}

function nextId(rt: CombatRuntime, prefix: string): string {
  rt.seq += 1;
  return `${prefix}_${rt.seq}`;
}

function buildRuntimeUnit(
  owned: OwnedUnit,
  team: "ally" | "enemy",
  arenaPos: ArenaHex,
  stage: number,
  mods: TeamTraitCombatModifiers,
  augRules: AugmentCombatRules,
  activeTraitCount: number,
  allTeamPositions: ArenaHex[],
  spotlights: ArenaHex[],
): RuntimeUnit | null {
  const def = getChampionDef(owned.defId);
  if (!def) return null;

  const starScaled = getStarScaledHpAd(def, owned.star);
  const starIdx = Math.min(2, Math.max(0, owned.star - 1));
  const isMonster = isMonsterId(def.id);
  const noMana = Boolean(def.noMana);
  const isAttackStackMana = Boolean(def.isAttackStackMana);
  const isTimerMana = Boolean(def.isTimerMana);
  const noBasicAttack = Boolean(def.noBasicAttack) || starScaled.ad <= 0;

  const traitsEn = new Set(def.traitsEn);
  for (const itemId of owned.items) {
    const itemDef = getItemDef(itemId);
    if (itemDef?.grantedTraitEn) traitsEn.add(itemDef.grantedTraitEn);
  }

  const hasAdjacentAlly = allTeamPositions.some(
    (p) => (p.row !== arenaPos.row || p.col !== arenaPos.col) && hexDistance(p, arenaPos) === 1,
  );
  const isFrontTwoRows = team === "ally" ? arenaPos.row <= 5 : arenaPos.row >= 2;
  const hasAnyItem = owned.items.length > 0;

  // 실제 TFT 고코스트 3성 전장 보너스 체력 반영 (4코스트 3성 +1000, 5·7코스트 3성 +4000)
  const highCostThreeStarHpBonus =
    !isMonster && owned.star === 3
      ? def.cost >= 5
        ? 4000
        : def.cost === 4
          ? 1000
          : 0
      : 0;

  let flatHp =
    highCostThreeStarHpBonus +
    augRules.flatHp +
    augRules.perTraitHp * activeTraitCount +
    (hasAnyItem ? augRules.cyberHp : 0) +
    (isFrontTwoRows ? augRules.frontRowHp : 0) +
    (def.cost === 3 ? augRules.threeCostHp : 0) +
    (def.cost === 4 ? augRules.fourCostHp : 0);

  let hpPct =
    mods.teamHpPct +
    augRules.hpPct +
    (traitsEn.has("Frontman") ? mods.frontmanHpPct : 0);

  let adPct =
    augRules.adPct +
    (hasAnyItem ? augRules.cyberAdPct : 0) +
    (traitsEn.has("Slayer") ? mods.slayerAdPct : 0) +
    (traitsEn.has("Hitmaker") ? mods.hitmakerAdPct : 0);

  let ap =
    100 +
    mods.teamApBonus +
    augRules.ap +
    (traitsEn.has("Arcanist") ? mods.arcanistExtraAp : 0);

  let armor =
    def.armor +
    mods.teamArmor +
    augRules.armor +
    (hasAdjacentAlly ? augRules.unitedArmorMr : 0) +
    (isFrontTwoRows ? augRules.frontRowArmorMr : 0) +
    (traitsEn.has("Bodyguard") ? mods.bodyguardArmor : 0);

  let mr =
    def.mr +
    mods.teamMr +
    augRules.mr +
    (hasAdjacentAlly ? augRules.unitedArmorMr : 0) +
    (isFrontTwoRows ? augRules.frontRowArmorMr : 0);

  const fighterStageAsBonus = def.isFighterStageAs ? Math.min(30, Math.max(1, stage) * 5) : 0;

  let bonusAsPct =
    mods.teamAttackSpeedPct +
    fighterStageAsBonus +
    augRules.asPct +
    (!isFrontTwoRows ? augRules.backRowAsPct : 0) +
    (def.cost <= 2 ? augRules.lowCostAsPct : 0) +
    (def.cost === 3 ? augRules.threeCostAsPct : 0);

  let critChance =
    (def.critChance ?? 25) +
    augRules.critChance +
    (traitsEn.has("Renegade") ? mods.renegadeCrit : 0);

  let critDamage = def.critDamage ?? 140;
  let startMana = def.startMana;
  let maxMana = def.maxMana;
  let range = def.range + (!isFrontTwoRows ? augRules.backRowRangeBonus : 0);
  let omnivamp =
    mods.teamOmnivamp +
    augRules.omnivamp +
    (hasAnyItem ? augRules.cyberOmnivamp : 0) +
    (traitsEn.has("Slayer") ? mods.slayerOmnivamp : 0);

  let damageAmp =
    mods.teamDamageAmp +
    augRules.damageAmp +
    augRules.perTraitAmp * activeTraitCount +
    (hasAdjacentAlly ? augRules.unitedAmp : 0) +
    (traitsEn.has("Pentakill") ? mods.pentakillAmp : 0);

  let damageReduction =
    augRules.damageReduction +
    (traitsEn.has("Juggernaut") ? mods.juggernautReduction : 0) +
    (traitsEn.has("Pentakill") ? mods.pentakillReduction : 0);

  let skillCanCrit =
    augRules.teamSkillCrit || (traitsEn.has("Renegade") && mods.renegadeSkillCrit);

  let hasBlueBuff = false;
  let hasShojin = false;
  let hasGuinsoo = false;
  let hasGiantSlayer = false;
  let hasLastWhisper = false;
  let hasVoidStaff = false;
  let hasMorelloOrRed = augRules.attacksBurn;
  let hasBramble = false;
  let hasGargoyle = false;
  let hasGunblade = false;
  let hasKrakens = false;
  let hasGoldCollector = false;
  let hasEdgeOfNight = false;
  let hasBloodthirster = false;
  let hasSterak = false;
  let hasProtectorsVow = false;
  let hasZhonya = false;
  let hasCrownguard = false;
  let hasSunfire = false;
  let hasDragonsClaw = false;
  let hasSpiritVisage = false;
  let hasQuicksilver = false;
  let hasAdaptiveHelm = false;

  for (const rawItemId of owned.items) {
    const itemDef = getItemDef(rawItemId);
    if (!itemDef) continue;
    const s = itemDef.stats;
    flatHp += s.hp ?? 0;
    hpPct += s.hpPct ?? 0;
    adPct += s.adPct ?? 0;
    ap += s.ap ?? 0;
    armor += s.armor ?? 0;
    mr += s.mr ?? 0;
    bonusAsPct += s.attackSpeedPct ?? 0;
    critChance += s.critChance ?? 0;
    critDamage += s.critDamage ?? 0;
    startMana += s.startingMana ?? 0;
    omnivamp += s.omnivamp ?? 0;
    damageAmp += s.damageAmp ?? 0;
    damageReduction += s.damageReduction ?? 0;
    range += s.rangeBonus ?? 0;

    const baseCheck = (itemDef.radiantBaseId ?? itemDef.id).toLowerCase();
    if (baseCheck.includes("bluebuff")) {
      if (!noMana && !isAttackStackMana && !isTimerMana) {
        hasBlueBuff = true;
        maxMana = maxMana > 0 ? Math.max(20, maxMana - 10) : 0;
      }
    }
    if (baseCheck.includes("shojin")) hasShojin = true;
    if (baseCheck.includes("guinsoo") || baseCheck.includes("flicker")) hasGuinsoo = true;
    if (baseCheck.includes("giantslayer")) hasGiantSlayer = true;
    if (baseCheck.includes("lastwhisper")) hasLastWhisper = true;
    if (
      baseCheck.includes("voidstaff") ||
      baseCheck.includes("statikk") ||
      baseCheck.includes("blighting")
    ) {
      hasVoidStaff = true;
    }
    if (baseCheck.includes("morello") || baseCheck.includes("redbuff")) hasMorelloOrRed = true;
    if (baseCheck.includes("bramble")) hasBramble = true;
    if (baseCheck.includes("gargoyle")) hasGargoyle = true;
    if (baseCheck.includes("gunblade")) hasGunblade = true;
    if (baseCheck.includes("kraken")) hasKrakens = true;
    if (baseCheck.includes("goldcollector")) hasGoldCollector = true;
    if (baseCheck.includes("edgeofnight")) hasEdgeOfNight = true;
    if (baseCheck.includes("bloodthirster")) hasBloodthirster = true;
    if (baseCheck.includes("sterak")) hasSterak = true;
    if (baseCheck.includes("protectorsvow")) hasProtectorsVow = true;
    if (baseCheck.includes("zhonya")) hasZhonya = true;
    if (baseCheck.includes("crownguard")) hasCrownguard = true;
    if (baseCheck.includes("sunfire")) hasSunfire = true;
    if (baseCheck.includes("dragonsclaw")) hasDragonsClaw = true;
    if (baseCheck.includes("spiritvisage")) hasSpiritVisage = true;
    if (baseCheck.includes("quicksilver")) hasQuicksilver = true;
    if (baseCheck.includes("adaptivehelm")) hasAdaptiveHelm = true;
    if (baseCheck.includes("infinityedge") || baseCheck.includes("jeweledgauntlet")) {
      if (skillCanCrit) critDamage += 10;
      skillCanCrit = true;
    }
  }

  const onSpotlight = spotlights.some((h) => h.row === arenaPos.row && h.col === arenaPos.col);
  if (onSpotlight && mods.kdaLevel > 0) {
    const mult = traitsEn.has("K/DA") ? 2 : 1;
    const baseHpBonus = [0, 10, 15, 22, 35][mods.kdaLevel] ?? 10;
    const baseOffBonus = [0, 12, 18, 28, 45][mods.kdaLevel] ?? 12;
    hpPct += baseHpBonus * mult;
    adPct += baseOffBonus * mult;
    ap += baseOffBonus * mult;
  }

  let manaPerSec =
    noMana || isAttackStackMana
      ? 0
      : isTimerMana
        ? 1.0
        : (def.passiveManaRegen ?? 0) +
          (def.id === "DA_Nunu19" && owned.star === 3 ? 30 : 0) +
          (!isMonster && def.cost >= 5 && owned.star === 3 ? 25 : 0) +
          (hasBlueBuff ? 6 : 0) +
          mods.teamManaPerSec * (traitsEn.has("Prodigy") ? 2 : 1) +
          augRules.manaPerSec +
          (hasAnyItem ? augRules.cyberManaPerSec : 0);

  if (hasAdaptiveHelm) {
    if (isFrontTwoRows) {
      armor += 35;
      mr += 35;
    } else {
      ap += 20;
      if (!noMana && !isAttackStackMana && !isTimerMana) {
        manaPerSec += 3.5;
      }
    }
  }

  if (noMana || isAttackStackMana) {
    startMana = 0;
  } else if (!isMonster && def.cost >= 5 && owned.star === 3) {
    if (def.id === "DA_Smeech19") {
      startMana = 3.2;
    } else if (def.id === "DA_Sona19") {
      startMana = Math.max(startMana, 150);
    } else if (maxMana > 0) {
      startMana = Math.max(startMana, Math.round(maxMana * 0.55));
    }
  }

  // 진 (19.2b): 추가 공격 속도 1%당 공격력 0.8% 전환 (고정 공격 속도 유지)
  if (def.id === "DA_Jhin19" && bonusAsPct > 0) {
    adPct += bonusAsPct * 0.8;
  }

  if (critChance > 100) {
    critDamage += Math.round((critChance - 100) * 0.5);
    critChance = 100;
  }

  let maxHp = Math.max(120, Math.round((starScaled.hp + flatHp) * (1 + hpPct / 100)));
  // 문도 박사 (19.2b): 최대 체력 3000 이상일 때 최대 체력 +25/25/300%
  if (def.id === "DA_DrMundo19" && maxHp >= 3000) {
    const mundoMult = [0.25, 0.25, 3.0][starIdx] ?? 0.25;
    maxHp = Math.round(maxHp * (1 + mundoMult));
  }

  const ad = noBasicAttack
    ? 0
    : Math.max(10, Math.round(starScaled.ad * (1 + adPct / 100)));
  const effectiveAs =
    def.id === "DA_Jhin19"
      ? def.attackSpeed
      : Math.min(5.0, Number((def.attackSpeed * (1 + bonusAsPct / 100)).toFixed(3)));
  let shield = traitsEn.has("Bodyguard") ? mods.bodyguardShield : 0;
  if (hasCrownguard) shield += Math.round(maxHp * 0.3);
  if (!hasAdjacentAlly && augRules.exilesShieldPct > 0) {
    shield += Math.round((maxHp * augRules.exilesShieldPct) / 100);
  }

  const logPos = hexToLogical(arenaPos.row, arenaPos.col);

  return {
    uid: owned.uid,
    defId: owned.defId,
    team,
    star: owned.star,
    items: [...owned.items],
    row: arenaPos.row,
    col: arenaPos.col,
    renderX: logPos.x,
    renderY: logPos.y,
    hp: maxHp,
    maxHp,
    shield,
    mana: maxMana > 0 ? Math.min(maxMana, startMana) : 0,
    maxMana,
    ad,
    ap,
    armor,
    mr,
    attackSpeed: effectiveAs,
    baseAttackSpeed: def.attackSpeed,
    baseAdByStar: Math.max(1, starScaled.ad),
    bonusAsPct,
    critChance,
    critDamage,
    range: Math.max(1, Math.min(6, range)),
    omnivamp,
    damageAmp,
    damageReduction: Math.min(75, damageReduction),
    alive: true,
    stunTimer: 0,
    burnTimer: 0,
    woundTimer: 0,
    sunderTimer: 0,
    shredTimer: 0,
    stealthTimer: 0,
    attackAnimProgress: 0,
    castAnimProgress: 0,
    facingLeft: team === "enemy",
    targetUid: null,
    damageDealtPhysical: 0,
    damageDealtMagic: 0,
    damageDealtTrue: 0,
    damageTaken: 0,
    healingDone: 0,
    kills: 0,
    onSpotlight,
    attackCooldown: 0.15 + Math.random() * 0.25,
    moveFromX: logPos.x,
    moveFromY: logPos.y,
    moveToX: logPos.x,
    moveToY: logPos.y,
    moveTimer: 0,
    moveDuration: 0,
    attackCount: 0,
    castCount: 0,
    noMana,
    isAttackStackMana,
    isTimerMana,
    noBasicAttack,
    empoweredAttacks: 0,
    yunaraStacks: 0,
    jhinViolins: 0,
    apheliosChakrams: def.id === "DA_Aphelios19" ? (owned.star === 3 ? 8 : 2) : 0,
    apheliosMaxTriggered: false,
    olafRevived: false,
    olafUndyingActive: false,
    shyvanaTransformed: false,
    tibbersEnraged: false,
    mordekaiserEmpowered: false,
    sonaChordTimer: def.id === "DA_Sona19" ? 2.0 : 0,
    passiveOneSecTimer: 0,
    auraRemaining: 0,
    auraDps: 0,
    auraHealSelf: 0,
    auraHealAlly: 0,
    auraRadius: 1,
    titanStacks: 0,
    archangelTimer: owned.items.some((i) => i.toLowerCase().includes("archangel")) ? 0 : -1,
    sunfireTimer: hasSunfire ? 0.5 : -1,
    dragonClawTimer: hasDragonsClaw ? 0 : -1,
    spiritVisageTimer: hasSpiritVisage ? 0 : -1,
    quicksilverTimer: hasQuicksilver ? 18 : 0,
    nashorTimer: 0,
    manazaneTimer: 0,
    manaPerSec,
    manaPerAttack: def.manaPerAttack ?? 10,
    isTankManaOnHit: def.isTankManaOnHit ?? def.role === "tank",
    isAssassinOffTargetDr: def.isAssassinOffTargetDr ?? def.role === "assassin",
    castSeconds: def.castSeconds ?? 0.45,
    skillCanCrit,
    hasBlueBuff,
    hasShojin,
    hasGuinsoo,
    hasGiantSlayer,
    hasLastWhisper,
    hasVoidStaff,
    hasMorelloOrRed,
    hasBramble,
    hasGargoyle,
    hasGunblade,
    hasKrakens,
    hasGoldCollector,
    edgeOfNightTriggered: !hasEdgeOfNight,
    bloodthirsterTriggered: !hasBloodthirster,
    sterakTriggered: !hasSterak,
    protectorsVowTriggered: !hasProtectorsVow,
    zhonyaTriggered: !hasZhonya,
    frontmanShieldTriggered: !traitsEn.has("Frontman") || mods.frontmanHpPct <= 0,
    crownguardTimer: hasCrownguard ? 8 : -1,
    crownguardExpired: !hasCrownguard,
    traitsEn,
  };
}

export function createCombatRuntime(params: {
  allyBoardUnits: OwnedUnit[];
  enemyBoardUnits: OwnedUnit[];
  allyAugments?: string[];
  enemyAugments?: string[];
  opponentId: string;
  opponentName: string;
  stage: number;
  isPve: boolean;
  silent?: boolean;
  muteAudio?: boolean;
}): CombatRuntime {
  const spotlights = getKdaSpotlightHexes(params.stage);
  const allyTraits = evaluateBoardTraits(params.allyBoardUnits);
  const enemyTraits = evaluateBoardTraits(params.enemyBoardUnits);
  const allyMods = computeTeamTraitModifiers(allyTraits);
  const enemyMods = computeTeamTraitModifiers(enemyTraits);
  const allyAugRules = evaluateAugmentCombatRules(params.allyAugments ?? []);
  const enemyAugRules = evaluateAugmentCombatRules(params.enemyAugments ?? []);

  const allyActiveTraitCount = allyTraits.filter((t) => t.activeBreakpoint > 0).length;
  const enemyActiveTraitCount = enemyTraits.filter((t) => t.activeBreakpoint > 0).length;

  const allyPositions = params.allyBoardUnits
    .filter((u) => u.boardPos !== null)
    .map((u) => playerBoardToAllyArena(u.boardPos!));
  const enemyPositions = params.enemyBoardUnits
    .filter((u) => u.boardPos !== null)
    .map((u) => playerBoardToEnemyArena(u.boardPos!));

  const internalUnits: RuntimeUnit[] = [];

  for (const u of params.allyBoardUnits) {
    if (!u.boardPos) continue;
    const arenaPos = playerBoardToAllyArena(u.boardPos);
    const built = buildRuntimeUnit(
      u,
      "ally",
      arenaPos,
      params.stage,
      allyMods,
      allyAugRules,
      allyActiveTraitCount,
      allyPositions,
      spotlights,
    );
    if (built) internalUnits.push(built);
  }

  for (const u of params.enemyBoardUnits) {
    if (!u.boardPos) continue;
    const arenaPos = playerBoardToEnemyArena(u.boardPos);
    const built = buildRuntimeUnit(
      u,
      "enemy",
      arenaPos,
      params.stage,
      enemyMods,
      enemyAugRules,
      enemyActiveTraitCount,
      enemyPositions,
      spotlights,
    );
    if (built) internalUnits.push(built);
  }

  if (!params.silent && !params.muteAudio) {
    sfx.combatStart();
  }

  return {
    elapsed: 0,
    overtime: false,
    finished: false,
    winner: null,
    opponentId: params.opponentId,
    opponentName: params.opponentName,
    isPve: params.isPve,
    units: internalUnits,
    internalUnits,
    projectiles: [],
    vfx: [],
    floatingTexts: [],
    spotlightHexes: spotlights,
    allyMods,
    enemyMods,
    allyAugRules,
    enemyAugRules,
    allyAscended: false,
    enemyAscended: false,
    allyStun8Triggered: false,
    allyStun18Triggered: false,
    enemyStun8Triggered: false,
    enemyStun18Triggered: false,
    wolfAmbushTriggered: false,
    periodicTimer: 0,
    seq: 0,
    silent: Boolean(params.silent),
    muteAudio: Boolean(params.muteAudio),
  };
}

function addFloatingText(
  rt: CombatRuntime,
  unit: RuntimeUnit,
  text: string,
  color: string,
  isCrit = false,
) {
  if (rt.silent) return;
  if (rt.floatingTexts.length > 48) rt.floatingTexts.shift();
  rt.floatingTexts.push({
    id: nextId(rt, "ft"),
    x: unit.renderX + (Math.random() - 0.5) * 0.35,
    y: unit.renderY - 0.2,
    text,
    color,
    isCrit,
    age: 0,
    duration: isCrit ? 0.95 : 0.72,
  });
}

function addVfx(
  rt: CombatRuntime,
  kind: CombatVfx["kind"],
  x: number,
  y: number,
  radius: number,
  color: string,
  duration = 0.45,
  toX?: number,
  toY?: number,
) {
  if (rt.silent) return;
  if (rt.vfx.length > 45) rt.vfx.shift();
  rt.vfx.push({
    id: nextId(rt, "vfx"),
    kind,
    x,
    y,
    toX,
    toY,
    radius,
    color,
    age: 0,
    duration,
  });
}

function healUnit(
  rt: CombatRuntime,
  unit: RuntimeUnit,
  rawAmount: number,
  sourceUnit?: RuntimeUnit,
) {
  if (!unit.alive || rawAmount <= 0) return;
  let mult = unit.woundTimer > 0 ? 0.67 : 1.0;
  if (rt.overtime) mult *= 0.35;
  const amount = Math.round(rawAmount * mult);
  if (amount <= 0) return;
  const before = unit.hp;
  unit.hp = Math.min(unit.maxHp, unit.hp + amount);
  const gained = unit.hp - before;
  if (gained > 0) {
    (sourceUnit ?? unit).healingDone += gained;
    if (gained >= 80) {
      addFloatingText(rt, unit, `+${gained}`, "#4ade80");
    }
  }
}

function recomputeAttackSpeed(unit: RuntimeUnit, overtime: boolean) {
  let pct = unit.bonusAsPct;
  if (unit.nashorTimer > 0) pct += 60;
  if (overtime) pct += 180;
  if (unit.defId === "DA_Jhin19") {
    unit.attackSpeed = overtime ? Number((unit.baseAttackSpeed * 1.35).toFixed(3)) : unit.baseAttackSpeed;
    unit.ad = Math.max(10, Math.round(unit.baseAdByStar * (1 + (pct * 0.8) / 100)));
    return;
  }
  unit.attackSpeed = Math.min(
    5.0,
    Math.max(0.35, Number((unit.baseAttackSpeed * (1 + pct / 100)).toFixed(3))),
  );
}

function addTitanStack(unit: RuntimeUnit, overtime: boolean) {
  const hasTitan = unit.items.some((i) => i.toLowerCase().includes("titan"));
  if (!hasTitan || unit.titanStacks >= 25) return;
  unit.titanStacks += 1;
  unit.ad = Math.round(unit.ad * 1.02);
  unit.ap += 2;
  if (unit.titanStacks === 25) {
    unit.armor += 20;
    unit.mr += 20;
  }
  recomputeAttackSpeed(unit, overtime);
}

/** PvE 몬스터 사망 시 실제 TFT 크립 고유 기믹 발동 (2-7 돌거북 결속 회복 / 4-7 칼날부리 광폭화!) */
function triggerMonsterDeathGimmicks(rt: CombatRuntime, deadUnit: RuntimeUnit) {
  const monDef = getMonsterDef(deadUnit.defId);
  if (!monDef) return;

  if (monDef.monsterGimmick === "krug_brotherhood") {
    for (const mate of rt.internalUnits) {
      if (
        mate.alive &&
        mate.team === deadUnit.team &&
        getMonsterDef(mate.defId)?.monsterGimmick === "krug_brotherhood"
      ) {
        const missing = Math.max(0, mate.maxHp - mate.hp);
        mate.hp = mate.maxHp;
        mate.healingDone += missing;
        addVfx(rt, "heal", mate.renderX, mate.renderY, 0.85, "#4ade80", 0.55);
        addFloatingText(rt, mate, "돌거북 전체 회복!", "#4ade80", true);
      }
    }
  } else if (monDef.monsterGimmick === "raptor_enrage") {
    for (const mate of rt.internalUnits) {
      if (
        mate.alive &&
        mate.team === deadUnit.team &&
        getMonsterDef(mate.defId)?.monsterGimmick === "raptor_enrage"
      ) {
        mate.bonusAsPct += 25;
        mate.ad = Math.round(mate.ad * 1.2);
        recomputeAttackSpeed(mate, rt.overtime);
        healUnit(rt, mate, 220, mate);
        addVfx(rt, "ring", mate.renderX, mate.renderY, 0.9, "#fb923c", 0.5);
        addFloatingText(rt, mate, "광폭화!", "#fb923c", true);
      }
    }
  }
}

function dealDamage(
  rt: CombatRuntime,
  attacker: RuntimeUnit,
  defender: RuntimeUnit,
  rawDamage: number,
  damageType: DamageType,
  canCrit: boolean,
  isSkill = false,
): boolean {
  if (!defender.alive || rawDamage <= 0) return false;

  let dmg = rawDamage * (1 + attacker.damageAmp / 100);
  if (rt.overtime) dmg *= 1.65;
  if (attacker.hasGiantSlayer && defender.maxHp >= 1750) {
    dmg *= 1.25;
  }

  let isCrit = false;
  if (canCrit && Math.random() * 100 < attacker.critChance) {
    isCrit = true;
    dmg *= attacker.critDamage / 100;
    if (!rt.silent && !rt.muteAudio && Math.random() < 0.45) {
      sfx.hit(true);
    }
  }

  // 세트 19 암살자 공식 역할군 패시브: 현재 공격 대상 외의 적에게 받는 피해 15% 감소
  if (defender.isAssassinOffTargetDr && defender.targetUid && defender.targetUid !== attacker.uid) {
    dmg *= 0.85;
  }

  let attackerCountBonus = 0;
  if (defender.hasGargoyle) {
    for (const u of rt.internalUnits) {
      if (u.alive && u.team !== defender.team && u.targetUid === defender.uid) {
        attackerCountBonus += 10;
      }
    }
  }

  if (damageType === "physical") {
    if (!isSkill && defender.hasBramble) dmg *= 0.92;
    const effArmor = Math.max(
      0,
      (defender.armor + attackerCountBonus) * (defender.sunderTimer > 0 ? 0.7 : 1.0),
    );
    dmg *= 100 / (100 + effArmor);
  } else if (damageType === "magic") {
    const effMr = Math.max(
      0,
      (defender.mr + attackerCountBonus) * (defender.shredTimer > 0 ? 0.7 : 1.0),
    );
    dmg *= 100 / (100 + effMr);
  }

  dmg *= 1 - defender.damageReduction / 100;
  // 케넨 (19.2b): 지속 효과 받는 피해 고정치 감소 (7 + 6/9/14 AP)
  if (defender.defId === "DA_Kennen19") {
    const kIdx = Math.min(2, Math.max(0, defender.star - 1));
    const flatDr = 7 + [6, 9, 14][kIdx] * (defender.ap / 100);
    dmg = Math.max(1, dmg - flatDr);
  }
  const finalDmg = Math.max(1, Math.round(dmg));

  if (attacker.hasLastWhisper && damageType === "physical") {
    defender.sunderTimer = Math.max(defender.sunderTimer, 3.0);
  }
  if (attacker.hasVoidStaff) {
    defender.shredTimer = Math.max(defender.shredTimer, 4.0);
  }
  if (
    attacker.hasMorelloOrRed ||
    (isSkill && getMonsterDef(attacker.defId)?.monsterGimmick === "dragon_breath")
  ) {
    defender.burnTimer = Math.max(defender.burnTimer, 8.0);
    defender.woundTimer = Math.max(defender.woundTimer, 8.0);
  }

  const attackerMods = attacker.team === "ally" ? rt.allyMods : rt.enemyMods;
  if (
    damageType !== "true" &&
    attacker.traitsEn.has("True Damage") &&
    attackerMods.trueDamageBonusPct > 0
  ) {
    const bling = attacker.items.length > 0 ? 15 : 0;
    const bonusTrue = Math.max(
      1,
      Math.round((finalDmg * (attackerMods.trueDamageBonusPct + bling)) / 100),
    );
    attacker.damageDealtTrue += bonusTrue;
    applyHpAndShieldLoss(rt, attacker, defender, bonusTrue, "true", false);
  }

  if (!defender.alive) return true;

  if (damageType === "physical") attacker.damageDealtPhysical += finalDmg;
  else if (damageType === "magic") attacker.damageDealtMagic += finalDmg;
  else attacker.damageDealtTrue += finalDmg;

  if (attacker.omnivamp > 0) {
    healUnit(rt, attacker, (finalDmg * attacker.omnivamp) / 100, attacker);
  }
  if (attacker.hasGunblade) {
    let lowestAlly: RuntimeUnit | null = null;
    let lowestRatio = 2;
    for (const u of rt.internalUnits) {
      if (u.alive && u.team === attacker.team && u.hp / u.maxHp < lowestRatio) {
        lowestRatio = u.hp / u.maxHp;
        lowestAlly = u;
      }
    }
    if (lowestAlly) healUnit(rt, lowestAlly, finalDmg * 0.2, attacker);
  }

  return applyHpAndShieldLoss(rt, attacker, defender, finalDmg, damageType, isCrit);
}

function applyHpAndShieldLoss(
  rt: CombatRuntime,
  attacker: RuntimeUnit,
  defender: RuntimeUnit,
  dmg: number,
  damageType: DamageType,
  isCrit: boolean,
): boolean {
  defender.damageTaken += dmg;
  addTitanStack(defender, rt.overtime);

  // 세트 19 탱커 공식 역할군 패시브: 탱커 역할군만 피격 시 마나 회복!
  if (defender.maxMana > 0 && defender.isTankManaOnHit) {
    const manaGain = Math.min(28, Math.max(3, Math.round(dmg * 0.06)));
    defender.mana = Math.min(defender.maxMana, defender.mana + manaGain);
  }

  let remaining = dmg;
  if (defender.shield > 0) {
    const absorbed = Math.min(defender.shield, remaining);
    defender.shield -= absorbed;
    remaining -= absorbed;
  }
  if (remaining > 0) {
    defender.hp = Math.max(0, defender.hp - remaining);
  }

  const color =
    damageType === "physical" ? "#fb923c" : damageType === "magic" ? "#38bdf8" : "#f8fafc";
  if (dmg >= 45 || isCrit) {
    addFloatingText(rt, defender, `${dmg}${isCrit ? "!" : ""}`, isCrit ? "#fde047" : color, isCrit);
  }

  const hpRatio = defender.hp / defender.maxHp;
  if (defender.hp > 0) {
    // 쉬바나 (19.2b): 체력 70/70/95% 이하에서 용 형상 변신 (최대 체력 +250/450/2000, 공속 +150/150/250%)
    if (
      defender.defId === "DA_Shyvana19" &&
      !defender.shyvanaTransformed &&
      hpRatio <= ([0.7, 0.7, 0.95][defender.star - 1] ?? 0.7)
    ) {
      defender.shyvanaTransformed = true;
      const bonusHp = [250, 450, 2000][defender.star - 1] ?? 250;
      defender.maxHp += bonusHp;
      defender.hp += bonusHp;
      defender.bonusAsPct += [150, 150, 250][defender.star - 1] ?? 150;
      recomputeAttackSpeed(defender, rt.overtime);
      addVfx(rt, "ring", defender.renderX, defender.renderY, 1.1, "#f97316", 0.55);
      addFloatingText(rt, defender, "용 변신!", "#f97316", true);
    }
    // 티버 (19.2b): 체력 30% 이하에서 분노 (최대 체력 +300/500/800, 공격력 +100%, 공속 +200%)
    if (
      defender.defId === "DA_Tibbers19" &&
      !defender.tibbersEnraged &&
      hpRatio <= 0.35
    ) {
      defender.tibbersEnraged = true;
      const bonusHp = [300, 500, 800][defender.star - 1] ?? 300;
      defender.maxHp += bonusHp;
      defender.hp += bonusHp;
      defender.ad = Math.round(defender.ad * 2);
      defender.bonusAsPct += 160;
      recomputeAttackSpeed(defender, rt.overtime);
      addVfx(rt, "ring", defender.renderX, defender.renderY, 1.0, "#ef4444", 0.5);
      addFloatingText(rt, defender, "티버 분노!", "#ef4444", true);
    }
    if (!defender.edgeOfNightTriggered && hpRatio <= 0.6) {
      defender.edgeOfNightTriggered = true;
      defender.stealthTimer = 1.0;
      defender.burnTimer = 0;
      defender.stunTimer = 0;
      defender.bonusAsPct += 15;
      recomputeAttackSpeed(defender, rt.overtime);
      for (const u of rt.internalUnits) {
        if (u.targetUid === defender.uid) u.targetUid = null;
      }
      addVfx(rt, "shield", defender.renderX, defender.renderY, 0.7, "#818cf8", 0.5);
    }
    if (!defender.sterakTriggered && hpRatio <= 0.6) {
      defender.sterakTriggered = true;
      const bonusHp = Math.round(defender.maxHp * 0.25);
      defender.maxHp += bonusHp;
      defender.hp += bonusHp;
      defender.ad = Math.round(defender.ad * 1.35);
      addVfx(rt, "ring", defender.renderX, defender.renderY, 0.85, "#ef4444", 0.5);
    }
    if (!defender.bloodthirsterTriggered && hpRatio <= 0.4) {
      defender.bloodthirsterTriggered = true;
      defender.shield += Math.round(defender.maxHp * 0.25);
      addVfx(rt, "shield", defender.renderX, defender.renderY, 0.8, "#f87171", 0.5);
    }
    if (!defender.protectorsVowTriggered && hpRatio <= 0.4) {
      defender.protectorsVowTriggered = true;
      defender.shield += Math.round(defender.maxHp * 0.25);
      defender.armor += 20;
      defender.mr += 20;
      addVfx(rt, "shield", defender.renderX, defender.renderY, 0.8, "#38bdf8", 0.5);
    }
    if (!defender.frontmanShieldTriggered && hpRatio <= 0.4) {
      defender.frontmanShieldTriggered = true;
      defender.shield += Math.round(defender.maxHp * 0.22);
      addVfx(rt, "shield", defender.renderX, defender.renderY, 0.8, "#fbbf24", 0.5);
    }
    if (!defender.zhonyaTriggered && hpRatio <= 0.4) {
      defender.zhonyaTriggered = true;
      defender.stealthTimer = 2.0;
      defender.shield += Math.round(defender.maxHp * 0.35);
      for (const u of rt.internalUnits) {
        if (u.targetUid === defender.uid) u.targetUid = null;
      }
      addVfx(rt, "shield", defender.renderX, defender.renderY, 0.9, "#fde047", 0.8);
    }

    const attackerAugRules = attacker.team === "ally" ? rt.allyAugRules : rt.enemyAugRules;
    const evelynnSlayExecute =
      attackerAugRules.kaisaEvelynnSlay &&
      attacker.defId === "DA_Evelynn19" &&
      attacker.critChance >= 100 &&
      defender.hp / defender.maxHp <= 0.12;

    if (
      evelynnSlayExecute ||
      ((attacker.hasGoldCollector || attacker.traitsEn.has("Hitmaker")) &&
        defender.hp / defender.maxHp <= 0.1)
    ) {
      defender.hp = 0;
      addFloatingText(rt, defender, "처형!", "#fde047", true);
    }
  }

  if (defender.hp <= 0) {
    // 올라프 (19.2b): 사망 시 1회 체력 100% 부활 + 공격 속도 +100%, 이후 매초 최대 체력 22% 감소
    if (defender.defId === "DA_Olaf19" && !defender.olafRevived) {
      defender.olafRevived = true;
      defender.olafUndyingActive = true;
      defender.hp = defender.maxHp;
      defender.stunTimer = 0;
      defender.bonusAsPct += 100;
      recomputeAttackSpeed(defender, rt.overtime);
      addVfx(rt, "ring", defender.renderX, defender.renderY, 1.0, "#ef4444", 0.55);
      addFloatingText(rt, defender, "라그나로크!", "#ef4444", true);
      return false;
    }

    defender.hp = 0;
    defender.alive = false;
    attacker.kills += 1;
    if (attacker.hasBlueBuff) attacker.damageAmp += 8;
    addVfx(rt, "blast", defender.renderX, defender.renderY, 0.75, "#f43f5e", 0.38);

    // 애니 사망 시 아군 티버 즉시 분노!
    if (defender.defId === "DA_Annie19") {
      for (const mate of rt.internalUnits) {
        if (mate.alive && mate.team === defender.team && mate.defId === "DA_Tibbers19" && !mate.tibbersEnraged) {
          mate.tibbersEnraged = true;
          const bonusHp = [300, 500, 800][mate.star - 1] ?? 300;
          mate.maxHp += bonusHp;
          mate.hp += bonusHp;
          mate.ad = Math.round(mate.ad * 2);
          mate.bonusAsPct += 160;
          recomputeAttackSpeed(mate, rt.overtime);
        }
      }
    }

    // 럭스 (19.2b): 적 사망마다 마나 +8
    for (const u of rt.internalUnits) {
      if (u.alive && u.team !== defender.team && u.defId === "DA_Lux19" && u.maxMana > 0) {
        u.mana = Math.min(u.maxMana, u.mana + 8);
      }
    }

    // 카밀 (19.2b): 대상 사망 시 다음 적에게 갈고리 물리 피해
    if (attacker.alive && attacker.defId === "DA_Camille19") {
      const nextPrey = selectTarget(attacker, rt.internalUnits);
      if (nextPrey && nextPrey.alive) {
        const hookBase = [90, 135, 210][attacker.star - 1] ?? 90;
        const hookDmg = Math.round(hookBase * (attacker.ad / Math.max(1, attacker.baseAdByStar)));
        dealDamage(rt, attacker, nextPrey, hookDmg, "physical", attacker.skillCanCrit, true);
      }
    }

    triggerMonsterDeathGimmicks(rt, defender);
    return true;
  }
  return false;
}

function selectTarget(unit: RuntimeUnit, allUnits: RuntimeUnit[]): RuntimeUnit | null {
  if (unit.targetUid) {
    const cur = allUnits.find((u) => u.uid === unit.targetUid);
    if (cur && cur.alive && cur.stealthTimer <= 0) {
      return cur;
    }
  }

  let best: RuntimeUnit | null = null;
  let bestDist = Infinity;
  for (const other of allUnits) {
    if (!other.alive || other.team === unit.team) continue;
    if (other.stealthTimer > 0) continue;
    const d = hexDistance(unit, other);
    if (d < bestDist) {
      bestDist = d;
      best = other;
    } else if (d === bestDist && best) {
      // 동일 거리에서는 세트 19 공식 탱커 어그로 우선순위 반영!
      if (other.isTankManaOnHit !== best.isTankManaOnHit) {
        if (other.isTankManaOnHit) best = other;
        continue;
      }
      const lUnit = hexToLogical(unit.row, unit.col);
      const lOther = hexToLogical(other.row, other.col);
      const lBest = hexToLogical(best.row, best.col);
      const euOther = (lUnit.x - lOther.x) ** 2 + (lUnit.y - lOther.y) ** 2;
      const euBest = (lUnit.x - lBest.x) ** 2 + (lUnit.y - lBest.y) ** 2;
      if (euOther < euBest) best = other;
    }
  }
  if (!best) {
    for (const other of allUnits) {
      if (other.alive && other.team !== unit.team) return other;
    }
  }
  return best;
}

function applyStun(target: RuntimeUnit, duration: number) {
  if (duration <= 0 || target.quicksilverTimer > 0) return;
  target.stunTimer = Math.max(target.stunTimer, duration);
}

function toEvalCtx192b(u: RuntimeUnit): EvalUnitContext192b {
  return {
    star: u.star,
    ad: u.ad,
    ap: u.ap,
    maxHp: u.maxHp,
    hp: u.hp,
    armor: u.armor,
    mr: u.mr,
    baseAd: Math.max(1, u.baseAdByStar),
  };
}

function parseStunSeconds192b(note: string | undefined, starIdx: number): number {
  if (!note) return 0;
  if (!note.includes("기절") && !note.includes("공중에 띄움")) return 0;
  const slashMatch = note.match(/(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)초\s*(?:기절|공중에)/);
  if (slashMatch) {
    const vals = [Number(slashMatch[1]), Number(slashMatch[2]), Number(slashMatch[3])];
    return vals[starIdx] ?? vals[0] ?? 1.25;
  }
  const singleMatch = note.match(/(\d+(?:\.\d+)?)초\s*(?:기절|공중에)/);
  if (singleMatch) return Number(singleMatch[1]);
  if (note.includes("잠시 공중에")) return 0.75;
  if (note.includes("공중에 띄움")) return 1.0;
  return 1.25;
}

const ASSASSIN_LEAP_IDS = new Set<string>([
  "DA_Katarina19",
  "DA_Qiyana19",
  "DA_Evelynn19",
  "DA_Locke19",
  "DA_AkaliKDA19",
  "DA_Akali_TrueDamage19",
  "DA_Pyke19",
  "DA_Smeech19",
]);

function executeAuthentic192bEntries(
  rt: CombatRuntime,
  caster: RuntimeUnit,
  initialPrimaryTarget: RuntimeUnit,
  entries: SkillEntry192b[],
  color: string,
  powerScale: number,
) {
  const starIdx = Math.min(2, Math.max(0, caster.star - 1));
  let enemies = rt.internalUnits.filter((u) => u.alive && u.team !== caster.team);
  const allies = rt.internalUnits.filter((u) => u.alive && u.team === caster.team);
  if (enemies.length === 0) return;

  let primaryTarget = initialPrimaryTarget.alive ? initialPrimaryTarget : enemies[0];

  // 암살자·돌진형 기물의 후열/처형 대상 도약
  if (ASSASSIN_LEAP_IDS.has(caster.defId)) {
    const sorted = [...enemies].sort((a, b) =>
      caster.defId === "DA_Pyke19" || caster.defId === "DA_Evelynn19"
        ? a.hp - b.hp
        : hexDistance(caster, b) - hexDistance(caster, a),
    );
    const leapPrey = sorted[0] ?? primaryTarget;
    primaryTarget = leapPrey;
    if (hexDistance(caster, leapPrey) > 1) {
      const occupied = new Set(
        rt.internalUnits
          .filter((u) => u.alive && u.uid !== caster.uid)
          .map((u) => hexKey(u.row, u.col)),
      );
      const dest = findEmptyHexNear(leapPrey, occupied, 2);
      if (dest) {
        addVfx(rt, "beam", caster.renderX, caster.renderY, 0.4, color, 0.35, leapPrey.renderX, leapPrey.renderY);
        caster.row = dest.row;
        caster.col = dest.col;
        const lp = hexToLogical(dest.row, dest.col);
        caster.renderX = lp.x;
        caster.renderY = lp.y;
        caster.moveTimer = 0;
        caster.targetUid = leapPrey.uid;
      }
    }
  }

  // 기물별 시전 즉시 버프 및 강화 공격 충전 처리
  switch (caster.defId) {
    case "DA_Gnar19":
      caster.bonusAsPct += 9 * (caster.ap / 100);
      recomputeAttackSpeed(caster, rt.overtime);
      break;
    case "DA_Yunara19": {
      caster.yunaraStacks += 1;
      caster.bonusAsPct += 18;
      recomputeAttackSpeed(caster, rt.overtime);
      const orbDmg = Math.round(
        ([14, 21, 33][starIdx] * (caster.ad / Math.max(1, caster.baseAdByStar)) +
          [3, 5, 7][starIdx] * (caster.ap / 100)) *
          powerScale,
      );
      const shots = caster.yunaraStacks + 2;
      for (let i = 0; i < shots; i++) {
        const live = rt.internalUnits.filter((u) => u.alive && u.team !== caster.team);
        if (live.length === 0) break;
        dealDamage(rt, caster, live[i % live.length], orbDmg, "physical", caster.skillCanCrit, true);
      }
      return;
    }
    case "DA_Ashe19": {
      caster.bonusAsPct += 30 + 20 * (caster.ap / 100);
      caster.empoweredAttacks = Math.max(caster.empoweredAttacks, 6);
      recomputeAttackSpeed(caster, rt.overtime);
      const arrowDmg = Math.round(evalEntry192b(entries[0], toEvalCtx192b(caster), primaryTarget.maxHp, powerScale));
      for (let i = 0; i < 3; i++) {
        const live = rt.internalUnits.filter((u) => u.alive && u.team !== caster.team);
        if (live.length === 0) break;
        dealDamage(rt, caster, live[i % live.length], arrowDmg, "physical", caster.skillCanCrit, true);
      }
      return;
    }
    case "DA_Graves19": {
      caster.bonusAsPct += 125;
      caster.empoweredAttacks = Math.max(caster.empoweredAttacks, 2);
      recomputeAttackSpeed(caster, rt.overtime);
      const pelletDmg = Math.round(evalEntry192b(entries[0], toEvalCtx192b(caster), primaryTarget.maxHp, powerScale));
      for (let i = 0; i < 5; i++) {
        const live = rt.internalUnits.filter((u) => u.alive && u.team !== caster.team);
        if (live.length === 0) break;
        const near = live.filter((e) => hexDistance(caster, e) <= 2);
        const pool = near.length > 0 ? near : live;
        dealDamage(rt, caster, pool[i % pool.length], pelletDmg, "physical", caster.skillCanCrit, true);
      }
      return;
    }
    case "DA_Vayne19": {
      caster.empoweredAttacks = Math.max(caster.empoweredAttacks, 3);
      const ctx = toEvalCtx192b(caster);
      const phys = Math.round(evalEntry192b(entries[0], ctx, primaryTarget.maxHp, powerScale));
      const tr = entries[1] ? Math.round(evalEntry192b(entries[1], ctx, primaryTarget.maxHp, powerScale)) : 0;
      dealDamage(rt, caster, primaryTarget, phys, "physical", caster.skillCanCrit, true);
      if (tr > 0 && primaryTarget.alive) {
        dealDamage(rt, caster, primaryTarget, tr, "true", false, true);
      }
      return;
    }
    case "DA_TwistedFate19":
      caster.bonusAsPct += 100;
      caster.empoweredAttacks = Math.max(caster.empoweredAttacks, 5);
      recomputeAttackSpeed(caster, rt.overtime);
      break;
    case "DA_Gragas19":
      caster.empoweredAttacks = Math.max(caster.empoweredAttacks, 4);
      break;
    case "DA_Jax19":
    case "DA_KaiSa19":
      caster.bonusAsPct += 15;
      recomputeAttackSpeed(caster, rt.overtime);
      break;
    case "DA_Briar19":
    case "DA_Kayle19":
      caster.bonusAsPct += 80;
      recomputeAttackSpeed(caster, rt.overtime);
      break;
    case "DA_Aphelios19":
      caster.bonusAsPct += 75;
      recomputeAttackSpeed(caster, rt.overtime);
      break;
    case "DA_Mordekaiser19":
      if (!caster.mordekaiserEmpowered) {
        caster.mordekaiserEmpowered = true;
        caster.omnivamp += 20;
        caster.range = Math.min(4, caster.range + 1);
      }
      break;
    case "DA_Vladimir19":
      caster.omnivamp = Math.max(caster.omnivamp, [30, 30, 100][starIdx] ?? 30);
      break;
    default:
      break;
  }

  let gwenHitCount = 0;

  for (let idx = 0; idx < entries.length; idx++) {
    const entry = entries[idx];
    const label = entry.label;
    const note = entry.note ?? "";

    // 기본 공격/피격/사망 시 이미 상시 처리되는 순수 패시브 항목은 액티브 시전에서 제외
    if (
      caster.defId !== "DA_Gnar19" &&
      caster.defId !== "DA_Jhin19" &&
      ((note.includes("지속 효과") && caster.defId !== "DA_Nunu19") ||
        label.includes("기본 공격 추가") ||
        label.includes("기본 공격 원뿔") ||
        label.includes("기본 공격 피해(대체)") ||
        label.includes("대상 사망 시 갈고리") ||
        label.includes("입소문") ||
        label.includes("바이올린 1대당") ||
        label.includes("용 형상") ||
        label.includes("분노 시") ||
        label.includes("3초마다"))
    ) {
      continue;
    }

    if (caster.defId === "DA_Jhin19" && label.includes("바이올린")) continue;

    // 시전 횟수 조건부 스킬 분기
    if ((label.includes("첫 사용") || note.includes("첫 사용")) && caster.castCount !== 1) {
      continue;
    }
    if (
      (label.includes("두 번째 사용부터") || label.includes("이후 사용")) &&
      caster.castCount < 2
    ) {
      continue;
    }
    if (caster.defId === "DA_Lulu19") {
      const isWhimsy = caster.castCount % 2 === 1;
      if (isWhimsy && !label.includes("변덕쟁이")) continue;
      if (!isWhimsy && label.includes("변덕쟁이")) continue;
      if (isWhimsy) {
        const buffTarget =
          [...allies].sort((a, b) => b.ad * b.attackSpeed - a.ad * a.attackSpeed)[0] ?? caster;
        buffTarget.bonusAsPct += [45, 55, 65][starIdx] * (caster.ap / 100);
        recomputeAttackSpeed(buffTarget, rt.overtime);
      }
    }
    if (caster.defId === "DA_Nidalee19" && caster.star < 3) {
      const isHumanCast = caster.castCount % 2 === 1;
      if (isHumanCast && label.startsWith("쿠거:")) continue;
      if (!isHumanCast && label.startsWith("인간:")) continue;
    }
    if (caster.defId === "DA_LeeSin19" && caster.star < 3) {
      const stageIdx = (caster.castCount - 1) % 3;
      if (idx !== stageIdx) continue;
    }
    if (label.includes("3번째 사용") && caster.star < 3 && caster.castCount % 3 !== 0) {
      continue;
    }
    if (note.includes("3/3/1회마다") && caster.star < 3 && caster.castCount % 3 !== 0) {
      continue;
    }
    if (note.includes("4/4/1회") && caster.star < 3 && caster.castCount % 4 !== 0) {
      continue;
    }
    if (note.includes("5/5/1회마다") && caster.star < 3 && caster.castCount % 5 !== 0) {
      continue;
    }
    if (label.includes("HEARTSTEEL") && !caster.traitsEn.has("Heartsteel")) {
      continue;
    }
    if (caster.defId === "DA_Seraphine19_Indie") {
      if (label.includes("떠오르는 스타") && caster.star < 2) continue;
      if (label.includes("슈퍼스타") && caster.star < 3) continue;
    }

    enemies = rt.internalUnits.filter((u) => u.alive && u.team !== caster.team);
    if (!primaryTarget.alive && enemies.length > 0) {
      primaryTarget = enemies[0];
    }

    const ctx = toEvalCtx192b(caster);
    const rawVal = evalEntry192b(entry, ctx, primaryTarget?.maxHp, powerScale);

    if (entry.type === "maxhp") {
      const gain = Math.max(1, Math.round(rawVal));
      const recipient =
        label.includes("아군")
          ? ([...allies].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0] ?? caster)
          : caster;
      recipient.maxHp += gain;
      recipient.hp += gain;
      addVfx(rt, "heal", recipient.renderX, recipient.renderY, 0.85, "#4ade80", 0.5);
      continue;
    }

    if (entry.type === "heal") {
      let healVal = rawVal;
      if (caster.defId === "DA_Alistar19") {
        healVal *= 1 + Math.max(0, 1 - caster.hp / Math.max(1, caster.maxHp));
      }
      if (label.includes("매초")) {
        const dur = note.includes("8초") ? 8 : 5;
        if (label.includes("아군")) {
          caster.auraHealAlly = healVal;
          caster.auraRadius = 2;
          caster.auraRemaining = Math.max(caster.auraRemaining, dur);
        } else {
          healUnit(rt, caster, healVal * 2, caster);
          caster.auraHealSelf = healVal;
          caster.auraRemaining = Math.max(caster.auraRemaining, dur - 2);
        }
      } else {
        healUnit(rt, caster, healVal, caster);
      }
      addVfx(rt, "heal", caster.renderX, caster.renderY, 0.75, "#4ade80", 0.45);
      continue;
    }

    if (entry.type === "shield") {
      const sh = Math.max(1, Math.round(rawVal));
      if (label.includes("나눠서")) {
        const perAlly = Math.max(1, Math.round(sh / Math.max(1, allies.length)));
        for (const a of allies) {
          a.shield += perAlly;
        }
      } else if (label.includes("자신과 주변 아군")) {
        for (const a of allies) {
          if (a.uid === caster.uid || hexDistance(caster, a) <= 1) {
            a.shield += sh;
          }
        }
      } else if (label.includes("아군")) {
        const cnt = note.includes("2/2/10") ? ([2, 2, 10][starIdx] ?? 2) : 2;
        const targets = [...allies]
          .filter((a) => a.uid !== caster.uid)
          .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)
          .slice(0, cnt);
        if (targets.length === 0) caster.shield += sh;
        for (const a of targets) a.shield += sh;
      } else {
        caster.shield += sh;
      }
      addVfx(rt, "shield", caster.renderX, caster.renderY, 0.9, color, 0.5);
      continue;
    }

    if (entry.type === "buff" || entry.type === "damage_reduction") {
      if (caster.defId === "DA_Swain19") {
        caster.auraDps += rawVal;
      }
      continue;
    }

    if (entry.type === "drain") {
      if (enemies.length === 0) continue;
      const drainTargets = [...enemies]
        .sort((a, b) => hexDistance(caster, a) - hexDistance(caster, b))
        .slice(0, 3);
      let totalDrained = 0;
      for (const v of drainTargets) {
        const amt = Math.max(1, Math.round(rawVal));
        dealDamage(rt, caster, v, amt, "magic", caster.skillCanCrit, true);
        totalDrained += amt;
      }
      if (totalDrained > 0) {
        caster.maxHp += Math.round(totalDrained * 0.5);
        healUnit(rt, caster, totalDrained, caster);
      }
      continue;
    }

    if (entry.type === "execute") {
      const pct = Math.min(98, rawVal);
      for (const e of enemies) {
        if (e.alive && hexDistance(caster, e) <= 2 && (e.hp / e.maxHp) * 100 <= pct) {
          dealDamage(rt, caster, e, e.hp + e.shield + 999, "true", false, true);
          if (!e.alive && caster.maxMana > 0) {
            caster.mana = Math.min(caster.maxMana, Math.round(caster.maxMana * 0.85));
          }
        }
      }
      continue;
    }

    if (enemies.length === 0) break;

    const dmgType: DamageType =
      entry.type === "physical" || entry.type === "true" ? entry.type : "magic";
    const stunSec = parseStunSeconds192b(note, starIdx);
    const ignoreArmor = note.includes("방어력 35% 무시") || note.includes("방어력 -1");
    const ignoreMr =
      note.includes("마법 저항력 35% 무시") ||
      note.includes("파쇄") ||
      note.includes("마법 저항력 -4");
    const applyBurn = note.includes("화상") || note.includes("독소");

    // 지속 장판형 매초 피해(스웨인, 나서스, 요릭, 문도 박사, 룰루 급성장)는 즉시 첫 타격 + 지속 오라 등록
    if (label.includes("매초")) {
      const rad = label.includes("2칸") || note.includes("2칸")
        ? (note.includes("2/2/5") ? ([2, 2, 5][starIdx] ?? 2) : 2)
        : 1;
      const dur = caster.defId === "DA_Swain19" ? 99 : note.includes("3.5초") && starIdx === 2 ? 4 : 5;
      caster.auraDps = Math.max(caster.auraDps, rawVal);
      caster.auraRadius = rad;
      caster.auraRemaining = Math.max(caster.auraRemaining, dur);
      for (const e of enemies) {
        if (hexDistance(caster, e) <= rad) {
          dealDamage(rt, caster, e, Math.max(1, Math.round(rawVal * 2)), dmgType, caster.skillCanCrit, true);
        }
      }
      continue;
    }

    // 1) 피해 총량을 적중 대상들에게 나눠 입히는 스킬 ("나눠서" — 단일 적에게는 100% 집중!)
    const isSplitPool =
      (label.includes("나눠서") || note.includes("나눠서")) &&
      !label.includes("1개당") &&
      !label.includes("1발당") &&
      !label.includes("1회당");

    if (isSplitPool) {
      let pool: RuntimeUnit[];
      if (label.includes("모든 적")) {
        pool = enemies;
      } else {
        const rad = note.includes("2/2/8") ? ([2, 2, 8][starIdx] ?? 2) : 2;
        const center = caster.defId === "DA_Gwen19" || caster.defId === "DA_Rell19" ? caster : primaryTarget;
        const inRad = enemies.filter((e) => hexDistance(center, e) <= rad);
        pool = inRad.length > 0 ? inRad : [primaryTarget];
      }
      const perVictim = Math.max(1, Math.round(rawVal / Math.max(1, pool.length)));
      addVfx(rt, "blast", primaryTarget.renderX, primaryTarget.renderY, 1.6, color, 0.5);
      for (const v of pool) {
        if (ignoreArmor) v.sunderTimer = Math.max(v.sunderTimer, 3.5);
        if (ignoreMr) v.shredTimer = Math.max(v.shredTimer, 3.5);
        dealDamage(rt, caster, v, perVictim, dmgType, caster.skillCanCrit, true);
        if (stunSec > 0 && v.alive) applyStun(v, stunSec);
      }
      if (caster.defId === "DA_Gwen19") {
        gwenHitCount = Math.max(gwenHitCount, pool.length);
      }
      continue;
    }

    // 2) 다단히트 / 다중 투사체 스킬 (살아있는 적들에게 순환 분배 및 사망 시 즉시 다음 적으로 타겟 전환!)
    let hitCount = 0;
    let poolRadius = 99;
    let maxDistinctTargets = 99;

    if (caster.defId === "DA_Neeko19") {
      hitCount = 3;
      maxDistinctTargets = 1;
    } else if (caster.defId === "DA_Sett19" && label.includes("1회당")) {
      hitCount = 2;
      maxDistinctTargets = 1;
    } else if (caster.defId === "DA_Lucian19") {
      hitCount = 2;
      maxDistinctTargets = 1;
    } else if (caster.defId === "DA_Samira19") {
      hitCount = 10;
      maxDistinctTargets = 3;
    } else if (caster.defId === "DA_Seraphine19_Indie" && label.includes("추가 음파")) {
      hitCount = 6;
      maxDistinctTargets = 3;
    } else if (caster.defId === "DA_Tristana19" && label.includes("1개당")) {
      hitCount = 3;
      maxDistinctTargets = 3;
    } else if (caster.defId === "DA_Briar19" && label.includes("1회당")) {
      hitCount = 3;
      maxDistinctTargets = 1;
    } else if (caster.defId === "DA_KaiSa19") {
      hitCount = 6;
      maxDistinctTargets = 4;
    } else if (caster.defId === "DA_Malzahar19" && label.includes("1회당")) {
      hitCount = 4;
      poolRadius = 1;
    } else if (caster.defId === "DA_Viego19") {
      hitCount = 10;
      poolRadius = 2;
    } else if (caster.defId === "DA_19_Ahri" && label.includes("여우불")) {
      const perCast = [2, 2, 4][starIdx] ?? 2;
      hitCount = Math.min(14, 6 + (caster.castCount - 1) * perCast);
      poolRadius = 2;
    } else if (caster.defId === "DA_Alune19" && label.includes("투사체")) {
      hitCount = 5;
    } else if (caster.defId === "DA_Jinx19") {
      hitCount = 16 + Math.floor(Math.max(0, caster.bonusAsPct) / 35);
      poolRadius = 2;
    } else if (caster.defId === "DA_Leona19" && label.includes("빛줄기")) {
      hitCount = [7, 7, 25][starIdx] ?? 7;
      poolRadius = 2;
    } else if (caster.defId === "DA_Locke19" && label.includes("대못")) {
      hitCount = 3;
      maxDistinctTargets = 2;
    } else if (caster.defId === "DA_Mel19") {
      hitCount = [30, 30, 60][starIdx] ?? 30;
      maxDistinctTargets = 3;
    } else if (caster.defId === "DA_Wukong19" && label.includes("분신")) {
      hitCount = 6;
      maxDistinctTargets = 6;
    } else if (caster.defId === "DA_Xayah19") {
      hitCount = [30, 30, 60][starIdx] ?? 30;
      poolRadius = 4;
    } else if (caster.defId === "DA_Yone19" && label.includes("연속 타격")) {
      hitCount = [10, 10, 30][starIdx] ?? 10;
      maxDistinctTargets = 3;
    } else if (caster.defId === "DA_Aphelios19" && label.includes("갈라진 탄환")) {
      hitCount = 16;
    } else if (caster.defId === "DA_Janna19" && label.includes("용 1마리당")) {
      hitCount = 3;
      maxDistinctTargets = 3;
    } else if (caster.defId === "DA_MissFortune19") {
      hitCount = 12;
    } else if (caster.defId === "DA_Nidalee19" && label.includes("꽃 1개당")) {
      hitCount = 3;
      poolRadius = 1;
    } else if (caster.defId === "DA_Nidalee19" && label.includes("쿠거:")) {
      hitCount = [4, 4, 24][starIdx] ?? 4;
    } else if (caster.defId === "DA_Rell19" && label.includes("스피커")) {
      hitCount = 3;
      poolRadius = 2;
    } else if (caster.defId === "DA_Taliyah19" && label.includes("바위 1개당")) {
      hitCount = 3;
      maxDistinctTargets = 1;
    } else if (caster.defId === "DA_Vi19" && label.includes("주먹 1회당 대상")) {
      hitCount = [5, 5, 40][starIdx] ?? 5;
      maxDistinctTargets = 1;
    } else if (caster.defId === "DA_Vi19" && label.includes("주먹 1회당 2칸")) {
      hitCount = [5, 5, 12][starIdx] ?? 5;
      poolRadius = 2;
    } else if (caster.defId === "DA_Zeri19") {
      hitCount = 6;
    } else if (caster.defId === "DA_BaronNashor19" && label.includes("하수인")) {
      hitCount = 32;
    } else if (caster.defId === "DA_Rakan19") {
      hitCount = [8, 8, 32][starIdx] ?? 8;
      poolRadius = starIdx === 2 ? 8 : 2;
    } else if (caster.defId === "DA_Smeech19" && label.includes("1회당")) {
      hitCount = 4;
      maxDistinctTargets = 1;
    } else if (caster.defId === "DA_Smeech19" && label.includes("비트 1개")) {
      hitCount = Math.max(1, caster.items.length * 4);
      maxDistinctTargets = 1;
    }

    if (hitCount > 0) {
      addVfx(rt, "ring", primaryTarget.renderX, primaryTarget.renderY, 1.15, color, 0.45);
      for (let h = 0; h < hitCount; h++) {
        const liveEnemies = rt.internalUnits.filter((u) => u.alive && u.team !== caster.team);
        if (liveEnemies.length === 0) break;

        let candidates = liveEnemies;
        if (poolRadius < 50) {
          const anchor = primaryTarget.alive ? primaryTarget : caster;
          const local = liveEnemies.filter((e) => hexDistance(anchor, e) <= poolRadius);
          if (local.length > 0) candidates = local;
        }
        candidates = [...candidates].sort(
          (a, b) => hexDistance(primaryTarget.alive ? primaryTarget : caster, a) - hexDistance(primaryTarget.alive ? primaryTarget : caster, b),
        );
        if (maxDistinctTargets < candidates.length) {
          candidates = candidates.slice(0, maxDistinctTargets);
        }

        const victim = candidates[h % candidates.length];
        let hitDmg = rawVal;
        if (caster.defId === "DA_MissFortune19") {
          hitDmg *= Math.max(0.2, 1 - h * 0.3);
        } else if (caster.defId === "DA_Mel19") {
          hitDmg *= 1 + Math.floor(h / 3) * 0.05;
        } else if (caster.defId === "DA_Nidalee19" && label.includes("쿠거:")) {
          const ramp = [0.4, 0.4, 0.75][starIdx] ?? 0.4;
          hitDmg *= 1 + Math.min(8, h) * ramp;
        }

        if (ignoreArmor) victim.sunderTimer = Math.max(victim.sunderTimer, 3.5);
        if (ignoreMr) victim.shredTimer = Math.max(victim.shredTimer, 3.5);
        if (!rt.silent && h < 6) {
          rt.projectiles.push({
            id: nextId(rt, "prj"),
            fromX: caster.renderX,
            fromY: caster.renderY,
            toX: victim.renderX,
            toY: victim.renderY,
            progress: 0,
            speed: 5.4,
            color,
            size: 6.5,
            style: dmgType === "physical" ? "arrow" : "note",
          });
        }
        dealDamage(rt, caster, victim, Math.max(1, Math.round(hitDmg)), dmgType, caster.skillCanCrit, true);
        if (stunSec > 0 && victim.alive) applyStun(victim, stunSec);
      }
      continue;
    }

    // 3) 광역 / 복수 대상 / 단일 대상 타격
    let targets: RuntimeUnit[] = [primaryTarget];
    if (label.includes("모든 적")) {
      if (label.includes("2칸")) {
        const local = enemies.filter((e) => hexDistance(caster, e) <= 2);
        targets = local.length > 0 ? local : [primaryTarget];
      } else {
        targets = enemies;
      }
    } else if (label.includes("체력 최고 적 2명")) {
      targets = [...enemies].sort((a, b) => b.hp - a.hp).slice(0, 2);
    } else if (note.includes("가장 가까운 적 4명") || label.includes("가까운 적 4명")) {
      targets = [...enemies].sort((a, b) => hexDistance(caster, a) - hexDistance(caster, b)).slice(0, 4);
    } else if (
      note.includes("가장 가까운 적 3명") ||
      label.includes("가까운 적 3명") ||
      label.includes("주변 적 2명")
    ) {
      const cnt = label.includes("2명") ? 2 : 3;
      targets = [...enemies].sort((a, b) => hexDistance(caster, a) - hexDistance(caster, b)).slice(0, cnt);
    } else if (note.includes("가장 가까운 적 2명")) {
      targets = [...enemies].sort((a, b) => hexDistance(caster, a) - hexDistance(caster, b)).slice(0, 2);
    } else if (label.includes("3칸") || note.includes("3칸")) {
      const center = caster.defId === "DA_Alistar19" ? caster : primaryTarget;
      const inRad = enemies.filter((e) => hexDistance(center, e) <= 3);
      targets = inRad.length > 0 ? inRad : [primaryTarget];
    } else if (label.includes("2칸") || note.includes("2칸")) {
      const center = hexDistance(caster, primaryTarget) <= 2 ? caster : primaryTarget;
      const inRad = enemies.filter((e) => hexDistance(center, e) <= 2);
      targets = inRad.length > 0 ? inRad : [primaryTarget];
    } else if (
      label.includes("1칸") ||
      label.includes("인접") ||
      label.includes("주변") ||
      label.includes("원뿔") ||
      label.includes("반원") ||
      label.includes("X 범위")
    ) {
      const center =
        label.includes("대상 주변") || label.includes("폭탄 인접") || label.includes("X 범위")
          ? primaryTarget
          : hexDistance(caster, primaryTarget) <= 1
            ? caster
            : primaryTarget;
      const inRad = enemies.filter((e) => hexDistance(center, e) <= 1);
      targets = inRad.length > 0 ? inRad : [primaryTarget];
    } else if (
      label.includes("일직선") ||
      label.includes("경로") ||
      label.includes("정령 무리")
    ) {
      const maxLine = caster.defId === "DA_Nunu19" && caster.star === 3 ? enemies.length : 3;
      targets = [...enemies]
        .sort((a, b) => hexDistance(primaryTarget, a) - hexDistance(primaryTarget, b))
        .slice(0, maxLine);
    }

    if (caster.defId === "DA_Gwen19" && label.includes("가위질")) {
      const inCone = enemies.filter((e) => hexDistance(caster, e) <= 2);
      targets = inCone.length > 0 ? inCone : [primaryTarget];
      gwenHitCount = Math.max(gwenHitCount, targets.length);
    }

    addVfx(
      rt,
      targets.length > 1 ? "blast" : "slash",
      primaryTarget.renderX,
      primaryTarget.renderY,
      targets.length > 1 ? 1.45 : 0.85,
      color,
      0.45,
    );

    for (let ti = 0; ti < targets.length; ti++) {
      const v = targets[ti];
      if (!v.alive) continue;
      let hitDmg = rawVal;

      if (caster.defId === "DA_Nunu19") {
        const snowballScale = [0.3, 0.3, 2.0][starIdx] ?? 0.3;
        hitDmg *= 1 + (caster.castCount - 1) * snowballScale;
      } else if (caster.defId === "DA_Akali_TrueDamage19" && v.isTankManaOnHit) {
        hitDmg *= 1.5;
      } else if (caster.defId === "DA_LeeSin19" && label.includes("천상의 주먹")) {
        // 리 신 천상의 주먹: 표식 대상 고정 피해 +400%
        dealDamage(rt, caster, v, Math.max(1, Math.round(hitDmg)), "physical", caster.skillCanCrit, true);
        if (v.alive) {
          dealDamage(rt, caster, v, Math.max(1, Math.round(hitDmg * 4)), "true", false, true);
        }
        continue;
      } else if (caster.defId === "DA_Bard19" && ti > 0) {
        hitDmg *= Math.max(0.25, 1 - ti * 0.3);
      } else if (caster.defId === "DA_RenataGlasc19" && ti === 0) {
        hitDmg *= 2;
      } else if (caster.defId === "DA_Yuumi19" && caster.castCount % 5 === 0) {
        hitDmg *= 2.8;
      }

      if (ignoreArmor) v.sunderTimer = Math.max(v.sunderTimer, 3.5);
      if (ignoreMr) v.shredTimer = Math.max(v.shredTimer, 3.5);
      if (applyBurn) {
        v.burnTimer = Math.max(v.burnTimer, 6.0);
        v.woundTimer = Math.max(v.woundTimer, 6.0);
      }

      const hpBefore = v.hp + v.shield;
      const killed = dealDamage(
        rt,
        caster,
        v,
        Math.max(1, Math.round(hitDmg)),
        dmgType,
        caster.skillCanCrit,
        true,
      );
      if (stunSec > 0 && v.alive) applyStun(v, stunSec);

      if (caster.defId === "DA_Jax19" && label.includes("강타")) {
        healUnit(rt, caster, hitDmg * 0.2, caster);
      }

      // 조이 (19.2b): 대상 사망 시 초과 피해가 다음 적으로 전이
      if (killed && caster.defId === "DA_Zoe19" && hitDmg > hpBefore) {
        const nextEnemy = rt.internalUnits.find((u) => u.alive && u.team !== caster.team);
        if (nextEnemy) {
          dealDamage(rt, caster, nextEnemy, Math.round(hitDmg - hpBefore), "magic", caster.skillCanCrit, true);
        }
      }

      // 카서스 (19.2b): 대상 처치 시 70% 위력으로 즉시 재사용
      if (killed && caster.defId === "DA_Karthus19" && powerScale >= 0.99) {
        const nextEnemy = rt.internalUnits.find((u) => u.alive && u.team !== caster.team);
        if (nextEnemy) {
          executeAuthentic192bEntries(rt, caster, nextEnemy, entries, color, 0.7);
        }
      }
    }
  }

  // 그웬 (19.2b): 적중 대상이 1명 이하면 마나 50/50/200 반환
  if (caster.defId === "DA_Gwen19" && gwenHitCount <= 1 && caster.maxMana > 0) {
    const refund = [50, 50, 100][starIdx] ?? 50;
    caster.mana = Math.min(caster.maxMana, caster.mana + refund);
  }
}

function applyAuthentic192bOnHitPassives(
  rt: CombatRuntime,
  u: RuntimeUnit,
  target: RuntimeUnit,
) {
  const starIdx = Math.min(2, Math.max(0, u.star - 1));
  const adRatio = u.ad / Math.max(1, u.baseAdByStar);
  const apRatio = u.ap / 100;

  switch (u.defId) {
    case "DA_Olaf19": {
      const healAmt = u.maxHp * 0.01 + [12, 16, 25][starIdx] * apRatio;
      healUnit(rt, u, healAmt, u);
      break;
    }
    case "DA_Ziggs19": {
      dealDamage(rt, u, target, Math.round([33, 50, 75][starIdx] * apRatio), "magic", false, true);
      break;
    }
    case "DA_Kayle19": {
      dealDamage(rt, u, target, Math.round([45, 67, 500][starIdx] * apRatio), "magic", false, true);
      break;
    }
    case "DA_Locke19": {
      dealDamage(rt, u, target, Math.round([50, 75, 500][starIdx] * apRatio), "magic", false, true);
      break;
    }
    case "DA_Gwen19": {
      dealDamage(rt, u, target, Math.round([60, 90, 1000][starIdx] * apRatio), "magic", false, true);
      const coneDmg = Math.round([22, 35, 500][starIdx] * apRatio);
      for (const e of rt.internalUnits) {
        if (e.alive && e.team !== u.team && e.uid !== target.uid && hexDistance(target, e) <= 1) {
          dealDamage(rt, u, e, coneDmg, "magic", false, true);
        }
      }
      break;
    }
    case "DA_Teemo19": {
      const shroomDot = Math.round([85, 130, 1337][starIdx] * apRatio * 0.5);
      target.burnTimer = Math.max(target.burnTimer, 8.0);
      target.woundTimer = Math.max(target.woundTimer, 8.0);
      dealDamage(rt, u, target, shroomDot, "magic", false, true);
      break;
    }
    case "DA_Jhin19": {
      u.jhinViolins = Math.min(3, u.jhinViolins + 1);
      const violinDmg = Math.round([25, 38, 124][starIdx] * adRatio * u.jhinViolins);
      if (target.alive && violinDmg > 0) {
        dealDamage(rt, u, target, violinDmg, "physical", u.skillCanCrit, true);
      }
      break;
    }
    case "DA_KaiSa19": {
      if (u.attackCount % 3 === 0) {
        const mDmg = Math.round([35, 53, 85][starIdx] * adRatio + [6, 9, 15][starIdx] * apRatio);
        for (let i = 0; i < 3; i++) {
          const live = rt.internalUnits.filter((e) => e.alive && e.team !== u.team);
          if (live.length === 0) break;
          dealDamage(rt, u, live[i % live.length], mDmg, "physical", u.skillCanCrit, true);
        }
      }
      break;
    }
    case "DA_Aphelios19": {
      if (u.attackCount % 4 === 0 && u.apheliosChakrams < 15) {
        u.apheliosChakrams = Math.min(15, u.apheliosChakrams + 1);
        if (u.apheliosChakrams >= 15 && !u.apheliosMaxTriggered) {
          u.apheliosMaxTriggered = true;
          const mult = 1 + ([0.3, 0.3, 5.0][starIdx] ?? 0.3);
          u.ad = Math.round(u.ad * mult);
        }
      }
      if (u.apheliosChakrams > 0 && target.alive) {
        const chakDmg = Math.round([9, 14, 200][starIdx] * adRatio * u.apheliosChakrams);
        dealDamage(rt, u, target, chakDmg, "physical", u.skillCanCrit, true);
      }
      break;
    }
    case "DA_DrMundo19": {
      if (u.maxHp >= 3000 && target.alive) {
        const bonus = Math.round(
          u.maxHp * (([3, 3, 100][starIdx] ?? 3) / 100) + ([50, 75, 1000][starIdx] ?? 50),
        );
        dealDamage(rt, u, target, bonus, "magic", false, true);
      }
      break;
    }
    case "DA_Yunara19": {
      if (u.yunaraStacks > 0 && target.alive) {
        const orbDmg = Math.round(
          ([14, 21, 33][starIdx] * adRatio + [3, 5, 7][starIdx] * apRatio) * u.yunaraStacks,
        );
        dealDamage(rt, u, target, orbDmg, "physical", u.skillCanCrit, true);
      }
      break;
    }
    case "DA_Shyvana19": {
      if (u.shyvanaTransformed && u.attackCount % 3 === 0) {
        const flameDmg = Math.round([100, 150, 3000][starIdx] * apRatio);
        for (const e of rt.internalUnits) {
          if (e.alive && e.team !== u.team && hexDistance(target, e) <= 1) {
            dealDamage(rt, u, e, flameDmg, "magic", u.skillCanCrit, true);
          }
        }
      }
      break;
    }
    case "DA_Mordekaiser19": {
      if (u.mordekaiserEmpowered && target.alive) {
        const slamMain = Math.round([315, 500, 3000][starIdx] * apRatio);
        const slamAoe = Math.round([70, 105, 1500][starIdx] * apRatio);
        dealDamage(rt, u, target, slamMain, "magic", u.skillCanCrit, true);
        for (const e of rt.internalUnits) {
          if (e.alive && e.team !== u.team && e.uid !== target.uid && hexDistance(target, e) <= 2) {
            dealDamage(rt, u, e, slamAoe, "magic", u.skillCanCrit, true);
          }
        }
      }
      break;
    }
    default:
      break;
  }

  // 시전 후 남은 강화 기본 공격 소모 (애쉬, 그레이브즈, 베인, 트위스티드 페이트, 그라가스)
  if (u.empoweredAttacks > 0) {
    u.empoweredAttacks -= 1;
    const rec = getUnit192bRecord(u.defId);
    const ctx = toEvalCtx192b(u);
    if (rec && rec.skill.length > 0) {
      if (u.defId === "DA_Ashe19") {
        const arrow = Math.round(evalEntry192b(rec.skill[0], ctx, target.maxHp, 1.0));
        for (let i = 0; i < 3; i++) {
          const live = rt.internalUnits.filter((e) => e.alive && e.team !== u.team);
          if (live.length === 0) break;
          dealDamage(rt, u, live[i % live.length], arrow, "physical", u.skillCanCrit, true);
        }
      } else if (u.defId === "DA_Graves19") {
        const pellet = Math.round(evalEntry192b(rec.skill[0], ctx, target.maxHp, 1.0));
        for (let i = 0; i < 5; i++) {
          const live = rt.internalUnits.filter((e) => e.alive && e.team !== u.team);
          if (live.length === 0) break;
          dealDamage(rt, u, live[i % live.length], pellet, "physical", u.skillCanCrit, true);
        }
      } else if (u.defId === "DA_Vayne19") {
        const phys = Math.round(evalEntry192b(rec.skill[0], ctx, target.maxHp, 1.0));
        const tr = rec.skill[1] ? Math.round(evalEntry192b(rec.skill[1], ctx, target.maxHp, 1.0)) : 0;
        if (target.alive) dealDamage(rt, u, target, phys, "physical", u.skillCanCrit, true);
        if (target.alive && tr > 0) dealDamage(rt, u, target, tr, "true", false, true);
      } else if (u.defId === "DA_TwistedFate19") {
        const cardMain = Math.round(evalEntry192b(rec.skill[0], ctx, target.maxHp, 1.0));
        const cardSide = rec.skill[1] ? Math.round(evalEntry192b(rec.skill[1], ctx, target.maxHp, 1.0)) : 0;
        if (target.alive) dealDamage(rt, u, target, cardMain, "magic", u.skillCanCrit, true);
        const sideTargets = rt.internalUnits
          .filter((e) => e.alive && e.team !== u.team && e.uid !== target.uid)
          .slice(0, 2);
        for (const st of sideTargets) {
          dealDamage(rt, u, st, cardSide, "magic", u.skillCanCrit, true);
        }
      } else if (u.defId === "DA_Gragas19" && target.alive) {
        const bonus = Math.round(u.maxHp * 0.06 + [60, 80, 100][starIdx] * apRatio);
        dealDamage(rt, u, target, bonus, "magic", u.skillCanCrit, true);
      }
    }
  }
}

function executeSkill(
  rt: CombatRuntime,
  caster: RuntimeUnit,
  primaryTarget: RuntimeUnit,
  powerScale = 1.0,
) {
  const def = getChampionDef(caster.defId);
  if (!def) return;
  const spec = def.skill;
  const starIdx = Math.min(2, Math.max(0, caster.star - 1));

  caster.castAnimProgress = 1.0;
  if (powerScale >= 0.99) {
    caster.castCount += 1;
  }
  if (!rt.silent && !rt.muteAudio && powerScale >= 0.99 && !caster.isAttackStackMana) {
    sfx.skillCast();
  }

  const enemies = rt.internalUnits.filter((u) => u.alive && u.team !== caster.team);
  const allies = rt.internalUnits.filter((u) => u.alive && u.team === caster.team);
  if (enemies.length === 0) return;

  const rec192b = getUnit192bRecord(caster.defId);
  if (rec192b) {
    executeAuthentic192bEntries(rt, caster, primaryTarget, rec192b.skill, spec.color, powerScale);
  } else {
    const apRatio = spec.scalesWithAp === false ? 1 : caster.ap / 100;
    const baseVal = spec.baseValue[starIdx] * apRatio * powerScale;
    const adBonus = (spec.adRatio ?? 0) * caster.ad * powerScale;
    const mainDamage = Math.round(baseVal + adBonus);
    const secVal = spec.secondaryValue
      ? Math.round(spec.secondaryValue[starIdx] * apRatio * powerScale)
      : 0;

    switch (spec.pattern) {
    case "shield_slam": {
      if (secVal > 0) {
        if (caster.defId === "DA_Lillia19" || caster.defId === "DA_DrMundo19") {
          healUnit(rt, caster, secVal, caster);
        } else {
          caster.shield += secVal;
        }
        addVfx(rt, "shield", caster.renderX, caster.renderY, 0.95, spec.color, 0.55);
      }
      const rad = spec.radius ?? 1;
      const victims = enemies.filter(
        (e) => hexDistance(caster, e) <= Math.max(rad, hexDistance(caster, primaryTarget)),
      );
      const hitList = victims.length > 0 ? victims.slice(0, 5) : [primaryTarget];
      addVfx(rt, "ring", caster.renderX, caster.renderY, rad + 0.6, spec.color, 0.5);
      for (const v of hitList) {
        dealDamage(rt, caster, v, mainDamage, spec.damageType, caster.skillCanCrit, true);
        if (spec.ccDuration) applyStun(v, spec.ccDuration);
      }
      break;
    }

    case "aoe_circle": {
      const center = hexDistance(caster, primaryTarget) <= 1 ? caster : primaryTarget;
      const rad = spec.radius ?? 1;
      addVfx(rt, "blast", center.renderX, center.renderY, rad + 0.75, spec.color, 0.5);
      if (secVal > 0) caster.shield += secVal;
      for (const e of enemies) {
        if (hexDistance(center, e) <= rad) {
          dealDamage(rt, caster, e, mainDamage, spec.damageType, caster.skillCanCrit, true);
          if (spec.ccDuration) applyStun(e, spec.ccDuration);
        }
      }
      break;
    }

    case "assassin_leap":
    case "execute_reset": {
      const sorted = [...enemies].sort((a, b) =>
        spec.pattern === "execute_reset"
          ? a.hp - b.hp
          : hexDistance(caster, b) - hexDistance(caster, a),
      );
      const victim = sorted[0] ?? primaryTarget;
      const occupied = new Set(
        rt.internalUnits
          .filter((u) => u.alive && u.uid !== caster.uid)
          .map((u) => hexKey(u.row, u.col)),
      );
      const dest = findEmptyHexNear(victim, occupied, 2);
      if (dest && hexDistance(caster, victim) > 1) {
        addVfx(
          rt,
          "beam",
          caster.renderX,
          caster.renderY,
          0.4,
          spec.color,
          0.35,
          victim.renderX,
          victim.renderY,
        );
        caster.row = dest.row;
        caster.col = dest.col;
        const lp = hexToLogical(dest.row, dest.col);
        caster.renderX = lp.x;
        caster.renderY = lp.y;
        caster.moveTimer = 0;
        caster.targetUid = victim.uid;
      }
      addVfx(rt, "slash", victim.renderX, victim.renderY, 0.9, spec.color, 0.42);
      const killed = dealDamage(
        rt,
        caster,
        victim,
        mainDamage,
        spec.damageType,
        caster.skillCanCrit,
        true,
      );
      if (spec.ccDuration && victim.alive) applyStun(victim, spec.ccDuration);
      if (spec.radius && spec.radius >= 1) {
        for (const e of enemies) {
          if (e.uid !== victim.uid && hexDistance(victim, e) <= spec.radius) {
            dealDamage(
              rt,
              caster,
              e,
              Math.round(mainDamage * 0.65),
              spec.damageType,
              caster.skillCanCrit,
              true,
            );
          }
        }
      }
      if (killed && spec.pattern === "execute_reset") {
        healUnit(rt, caster, Math.round(caster.maxHp * 0.18), caster);
        caster.mana = Math.min(caster.maxMana, Math.round(caster.maxMana * 0.6));
      }
      break;
    }

    case "multi_missile":
    case "ricochet_barrage":
    case "chain_lightning": {
      const count = spec.targets ?? 3;
      const sorted = [...enemies].sort((a, b) => hexDistance(caster, a) - hexDistance(caster, b));
      const targets = sorted.slice(0, count);
      if (secVal > 0) {
        for (const a of allies.slice(0, 3)) a.shield += Math.round(secVal * 0.6);
      }
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        const falloff = spec.pattern === "ricochet_barrage" && i > 0 ? 0.72 : 1.0;
        if (!rt.silent) {
          rt.projectiles.push({
            id: nextId(rt, "prj"),
            fromX:
              i === 0 || spec.pattern === "multi_missile"
                ? caster.renderX
                : targets[i - 1].renderX,
            fromY:
              i === 0 || spec.pattern === "multi_missile"
                ? caster.renderY
                : targets[i - 1].renderY,
            toX: t.renderX,
            toY: t.renderY,
            progress: 0,
            speed: 4.5,
            color: spec.color,
            size: 7,
            style: spec.pattern === "chain_lightning" ? "laser" : "note",
          });
        }
        if (spec.pattern === "chain_lightning") {
          addVfx(
            rt,
            "lightning",
            i === 0 ? caster.renderX : targets[i - 1].renderX,
            i === 0 ? caster.renderY : targets[i - 1].renderY,
            0.5,
            spec.color,
            0.35,
            t.renderX,
            t.renderY,
          );
        }
        dealDamage(
          rt,
          caster,
          t,
          Math.round(mainDamage * falloff),
          spec.damageType,
          caster.skillCanCrit,
          true,
        );
      }
      break;
    }

    case "line_wave": {
      addVfx(
        rt,
        "beam",
        caster.renderX,
        caster.renderY,
        0.7,
        spec.color,
        0.48,
        primaryTarget.renderX,
        primaryTarget.renderY,
      );
      const victims = [...enemies]
        .sort((a, b) => hexDistance(primaryTarget, a) - hexDistance(primaryTarget, b))
        .slice(0, 3);
      for (const v of victims) {
        dealDamage(rt, caster, v, mainDamage, spec.damageType, caster.skillCanCrit, true);
      }
      if (secVal > 0) {
        for (const a of allies.slice(0, 2)) a.shield += secVal;
      }
      break;
    }

    case "heal_nova": {
      addVfx(rt, "ring", caster.renderX, caster.renderY, 2.2, spec.color, 0.6);
      const hitEnemies = [...enemies]
        .sort((a, b) => hexDistance(primaryTarget, a) - hexDistance(primaryTarget, b))
        .slice(0, 4);
      for (const e of hitEnemies) {
        dealDamage(rt, caster, e, mainDamage, spec.damageType, caster.skillCanCrit, true);
        if (spec.ccDuration) applyStun(e, spec.ccDuration);
      }
      if (secVal > 0) {
        const woundedAllies = [...allies]
          .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)
          .slice(0, 4);
        for (const a of woundedAllies) {
          healUnit(rt, a, Math.round(secVal * 0.65), caster);
          a.shield += Math.round(secVal * 0.45);
          addVfx(rt, "heal", a.renderX, a.renderY, 0.55, "#4ade80", 0.45);
        }
      }
      break;
    }

    case "global_requiem": {
      const count = spec.targets ?? 4;
      const lowestEnemies = [...enemies].sort((a, b) => a.hp - b.hp).slice(0, count);
      if (secVal > 0) caster.shield += secVal;
      for (const e of lowestEnemies) {
        addVfx(
          rt,
          "lightning",
          e.renderX,
          Math.max(0, e.renderY - 1.6),
          0.85,
          spec.color,
          0.55,
          e.renderX,
          e.renderY,
        );
        dealDamage(rt, caster, e, mainDamage, spec.damageType, caster.skillCanCrit, true);
        if (spec.ccDuration) applyStun(e, spec.ccDuration);
      }
      break;
    }

    case "frenzy_buff": {
      caster.bonusAsPct += 45;
      caster.omnivamp += 10;
      if (secVal > 0) caster.shield += secVal;
      recomputeAttackSpeed(caster, rt.overtime);
      addVfx(rt, "ring", caster.renderX, caster.renderY, 0.9, spec.color, 0.45);
      dealDamage(rt, caster, primaryTarget, mainDamage, spec.damageType, caster.skillCanCrit, true);
      break;
    }

    case "single_burst":
    default: {
      if (secVal > 0) caster.shield += secVal;
      if (!rt.silent) {
        rt.projectiles.push({
          id: nextId(rt, "prj"),
          fromX: caster.renderX,
          fromY: caster.renderY,
          toX: primaryTarget.renderX,
          toY: primaryTarget.renderY,
          progress: 0,
          speed: 5.2,
          color: spec.color,
          size: 9,
          style: "orb",
        });
      }
      addVfx(rt, "blast", primaryTarget.renderX, primaryTarget.renderY, 0.75, spec.color, 0.4);
      dealDamage(rt, caster, primaryTarget, mainDamage, spec.damageType, caster.skillCanCrit, true);
      break;
    }
    }
  }

  if (caster.isAttackStackMana) {
    return;
  }

  if (caster.traitsEn.has("Hyperpop")) {
    for (const a of allies) {
      if (a.uid !== caster.uid && hexDistance(caster, a) <= 2) {
        a.mana = Math.min(a.maxMana, a.mana + 8);
        a.bonusAsPct += 6;
        recomputeAttackSpeed(a, rt.overtime);
      }
    }
  }

  if (caster.items.some((i) => i.toLowerCase().includes("nashor"))) {
    caster.nashorTimer = 5.0;
    recomputeAttackSpeed(caster, rt.overtime);
  }
  if (
    caster.items.some((i) => i.toLowerCase().includes("manazane")) &&
    caster.manazaneTimer === 0
  ) {
    caster.manazaneTimer = 5.0;
  }

  for (const e of enemies) {
    if (
      e.items.some((i) => i.toLowerCase().includes("ionicspark")) &&
      hexDistance(caster, e) <= 2
    ) {
      e.shredTimer = Math.max(e.shredTimer, 3.0);
      dealDamage(rt, e, caster, Math.round(caster.maxMana * 1.6), "magic", false, true);
      addVfx(
        rt,
        "lightning",
        e.renderX,
        e.renderY,
        0.4,
        "#e879f9",
        0.3,
        caster.renderX,
        caster.renderY,
      );
      break;
    }
  }

  const mods = caster.team === "ally" ? rt.allyMods : rt.enemyMods;
  if (
    powerScale >= 0.99 &&
    caster.traitsEn.has("Encore") &&
    mods.encoreDoubleCastChance > 0 &&
    Math.random() < mods.encoreDoubleCastChance
  ) {
    const nextTarget = selectTarget(caster, rt.internalUnits);
    if (nextTarget) {
      addFloatingText(rt, caster, "앙코르!", "#f472b6");
      executeSkill(rt, caster, nextTarget, 0.55);
    }
  }
}

export function stepCombat(rt: CombatRuntime, dt: number): void {
  if (rt.finished) return;

  rt.elapsed += dt;
  if (!rt.overtime && rt.elapsed >= 30) {
    rt.overtime = true;
    for (const u of rt.internalUnits) {
      if (u.alive) recomputeAttackSpeed(u, true);
    }
  }

  // 3-7 어스름늑대 전투 시작 후열 기습 도약 기믹!
  if (!rt.wolfAmbushTriggered && rt.elapsed >= 0.15) {
    rt.wolfAmbushTriggered = true;
    const wolves = rt.internalUnits.filter(
      (u) => u.alive && getMonsterDef(u.defId)?.monsterGimmick === "wolf_ambush",
    );
    if (wolves.length > 0) {
      const allyBackline = rt.internalUnits
        .filter((u) => u.alive && u.team === "ally")
        .sort((a, b) => b.row - a.row);
      const occupied = new Set(
        rt.internalUnits.filter((u) => u.alive).map((u) => hexKey(u.row, u.col)),
      );
      wolves.forEach((wolf, idx) => {
        const prey = allyBackline[idx % Math.max(1, allyBackline.length)];
        if (!prey) return;
        occupied.delete(hexKey(wolf.row, wolf.col));
        const dest = findEmptyHexNear(prey, occupied, 2);
        if (dest) {
          addVfx(
            rt,
            "beam",
            wolf.renderX,
            wolf.renderY,
            0.4,
            "#818cf8",
            0.45,
            prey.renderX,
            prey.renderY,
          );
          wolf.row = dest.row;
          wolf.col = dest.col;
          const lp = hexToLogical(dest.row, dest.col);
          wolf.renderX = lp.x;
          wolf.renderY = lp.y;
          wolf.targetUid = prey.uid;
        }
        occupied.add(hexKey(wolf.row, wolf.col));
      });
    }
  }

  // 초월(Ascension) 시간차 증강 발동!
  if (
    !rt.allyAscended &&
    rt.allyAugRules.ascensionTime > 0 &&
    rt.elapsed >= rt.allyAugRules.ascensionTime
  ) {
    rt.allyAscended = true;
    for (const u of rt.internalUnits) {
      if (u.alive && u.team === "ally") {
        u.damageAmp += rt.allyAugRules.ascensionAmp;
        addVfx(rt, "ring", u.renderX, u.renderY, 0.9, "#fde047", 0.55);
        addFloatingText(rt, u, "초월!", "#fde047", true);
      }
    }
  }
  if (
    !rt.enemyAscended &&
    rt.enemyAugRules.ascensionTime > 0 &&
    rt.elapsed >= rt.enemyAugRules.ascensionTime
  ) {
    rt.enemyAscended = true;
    for (const u of rt.internalUnits) {
      if (u.alive && u.team === "enemy") {
        u.damageAmp += rt.enemyAugRules.ascensionAmp;
      }
    }
  }

  // 아케인 빅토르이! (8초, 18초 적 전체 1.5초 기절)
  if (rt.allyAugRules.globalStunWaves) {
    if (!rt.allyStun8Triggered && rt.elapsed >= 8) {
      rt.allyStun8Triggered = true;
      for (const e of rt.internalUnits) {
        if (e.alive && e.team === "enemy") {
          applyStun(e, 1.5);
          addVfx(rt, "lightning", e.renderX, Math.max(0, e.renderY - 1.2), 0.7, "#38bdf8", 0.45, e.renderX, e.renderY);
        }
      }
    }
    if (!rt.allyStun18Triggered && rt.elapsed >= 18) {
      rt.allyStun18Triggered = true;
      for (const e of rt.internalUnits) {
        if (e.alive && e.team === "enemy") applyStun(e, 1.5);
      }
    }
  }
  if (rt.enemyAugRules.globalStunWaves) {
    if (!rt.enemyStun8Triggered && rt.elapsed >= 8) {
      rt.enemyStun8Triggered = true;
      for (const a of rt.internalUnits) {
        if (a.alive && a.team === "ally") applyStun(a, 1.5);
      }
    }
    if (!rt.enemyStun18Triggered && rt.elapsed >= 18) {
      rt.enemyStun18Triggered = true;
      for (const a of rt.internalUnits) {
        if (a.alive && a.team === "ally") applyStun(a, 1.5);
      }
    }
  }

  if (!rt.silent) {
    for (let i = rt.projectiles.length - 1; i >= 0; i--) {
      const p = rt.projectiles[i];
      p.progress += dt * p.speed;
      if (p.progress >= 1) rt.projectiles.splice(i, 1);
    }
    for (let i = rt.vfx.length - 1; i >= 0; i--) {
      const v = rt.vfx[i];
      v.age += dt;
      if (v.age >= v.duration) rt.vfx.splice(i, 1);
    }
    for (let i = rt.floatingTexts.length - 1; i >= 0; i--) {
      const f = rt.floatingTexts[i];
      f.age += dt;
      f.y -= dt * 0.45;
      if (f.age >= f.duration) rt.floatingTexts.splice(i, 1);
    }
  }

  rt.periodicTimer += dt;
  if (rt.periodicTimer >= 3.5) {
    rt.periodicTimer -= 3.5;
    for (const team of ["ally", "enemy"] as const) {
      const mods = team === "ally" ? rt.allyMods : rt.enemyMods;
      const teamAllies = rt.internalUnits.filter((u) => u.alive && u.team === team);
      const teamEnemies = rt.internalUnits.filter((u) => u.alive && u.team !== team);
      if (teamAllies.length === 0 || teamEnemies.length === 0) continue;

      if (mods.ionicSparkLightningDmg > 0) {
        const sparkSource = teamAllies[0];
        for (const victim of teamEnemies.slice(0, 3)) {
          victim.shredTimer = Math.max(victim.shredTimer, 4.0);
          dealDamage(rt, sparkSource, victim, mods.ionicSparkLightningDmg, "magic", false, true);
          addVfx(
            rt,
            "lightning",
            sparkSource.renderX,
            sparkSource.renderY,
            0.45,
            "#e879f9",
            0.35,
            victim.renderX,
            victim.renderY,
          );
        }
      }
      if (mods.beachPopHeal > 0) {
        for (const ally of teamAllies) {
          healUnit(rt, ally, mods.beachPopHeal, ally);
        }
      }
    }
  }

  let allyAlive = 0;
  let enemyAlive = 0;
  for (const u of rt.internalUnits) {
    if (!u.alive) continue;
    if (u.team === "ally") allyAlive++;
    else enemyAlive++;
  }

  if (allyAlive === 0 || enemyAlive === 0 || rt.elapsed >= 48) {
    rt.finished = true;
    if (allyAlive > 0 && enemyAlive === 0) rt.winner = "ally";
    else if (enemyAlive > 0 && allyAlive === 0) rt.winner = "enemy";
    else rt.winner = "draw";
    return;
  }

  const occupied = new Set<string>();
  for (const u of rt.internalUnits) {
    if (u.alive) occupied.add(hexKey(u.row, u.col));
  }

  for (const u of rt.internalUnits) {
    if (!u.alive) continue;

    if (u.stunTimer > 0) u.stunTimer = Math.max(0, u.stunTimer - dt);
    if (u.woundTimer > 0) u.woundTimer = Math.max(0, u.woundTimer - dt);
    if (u.sunderTimer > 0) u.sunderTimer = Math.max(0, u.sunderTimer - dt);
    if (u.shredTimer > 0) u.shredTimer = Math.max(0, u.shredTimer - dt);
    if (u.stealthTimer > 0) u.stealthTimer = Math.max(0, u.stealthTimer - dt);
    if (u.quicksilverTimer > 0) u.quicksilverTimer = Math.max(0, u.quicksilverTimer - dt);
    if (u.attackAnimProgress > 0)
      u.attackAnimProgress = Math.max(0, u.attackAnimProgress - dt * 4.2);
    if (u.castAnimProgress > 0) u.castAnimProgress = Math.max(0, u.castAnimProgress - dt * 2.5);

    if (u.nashorTimer > 0) {
      u.nashorTimer = Math.max(0, u.nashorTimer - dt);
      if (u.nashorTimer === 0) recomputeAttackSpeed(u, rt.overtime);
    }
    if (u.manazaneTimer > 0) {
      u.manazaneTimer = Math.max(0, u.manazaneTimer - dt);
      u.mana = Math.min(u.maxMana, u.mana + 24 * dt);
      if (u.manazaneTimer === 0) u.manazaneTimer = -1;
    }
    if (u.manaPerSec > 0 && u.maxMana > 0) {
      u.mana = Math.min(u.maxMana, u.mana + u.manaPerSec * dt);
    }

    if (!u.crownguardExpired && u.crownguardTimer > 0) {
      u.crownguardTimer -= dt;
      if (u.crownguardTimer <= 0) {
        u.crownguardExpired = true;
        u.ap += 35;
      }
    }

    if (u.archangelTimer >= 0) {
      u.archangelTimer += dt;
      if (u.archangelTimer >= 5.0) {
        u.archangelTimer -= 5.0;
        u.ap += 30;
        addFloatingText(rt, u, "AP+30", "#38bdf8");
      }
    }

    if (u.sunfireTimer >= 0) {
      u.sunfireTimer += dt;
      if (u.sunfireTimer >= 2.0) {
        u.sunfireTimer -= 2.0;
        for (const e of rt.internalUnits) {
          if (e.alive && e.team !== u.team && hexDistance(u, e) <= 2) {
            e.burnTimer = Math.max(e.burnTimer, 8.0);
            e.woundTimer = Math.max(e.woundTimer, 8.0);
            break;
          }
        }
      }
    }

    if (u.dragonClawTimer >= 0) {
      u.dragonClawTimer += dt;
      if (u.dragonClawTimer >= 2.0) {
        u.dragonClawTimer -= 2.0;
        healUnit(rt, u, u.maxHp * 0.05, u);
      }
    }

    if (u.spiritVisageTimer >= 0) {
      u.spiritVisageTimer += dt;
      if (u.spiritVisageTimer >= 1.0) {
        u.spiritVisageTimer -= 1.0;
        healUnit(rt, u, (u.maxHp - u.hp) * 0.025, u);
      }
    }

    // 19.2b 초당 패시브 및 지속 장판(케넨, 올라프 체력 소모, 스웨인/나서스/요릭/문도/코부코/그라가스 오라)
    if (u.olafUndyingActive) {
      const drainLoss = Math.max(1, Math.round(u.maxHp * 0.22 * dt));
      u.hp = Math.max(0, u.hp - drainLoss);
      if (u.hp <= 0) {
        u.alive = false;
        occupied.delete(hexKey(u.row, u.col));
        continue;
      }
    }

    u.passiveOneSecTimer += dt;
    if (u.passiveOneSecTimer >= 1.0) {
      u.passiveOneSecTimer -= 1.0;
      const sIdx = Math.min(2, Math.max(0, u.star - 1));
      if (u.defId === "DA_Kennen19") {
        const kDmg = Math.round([12, 18, 30][sIdx] * (u.ap / 100));
        for (const e of rt.internalUnits) {
          if (e.alive && e.team !== u.team && hexDistance(u, e) <= 1) {
            dealDamage(rt, u, e, kDmg, "magic", false, true);
          }
        }
      }
      if (u.auraRemaining > 0) {
        u.auraRemaining = Math.max(0, u.auraRemaining - 1);
        if (u.auraHealSelf > 0) {
          healUnit(rt, u, u.auraHealSelf, u);
        }
        if (u.auraHealAlly > 0) {
          for (const a of rt.internalUnits) {
            if (a.alive && a.team === u.team && hexDistance(u, a) <= u.auraRadius) {
              healUnit(rt, a, u.auraHealAlly, u);
            }
          }
        }
        if (u.auraDps > 0) {
          for (const e of rt.internalUnits) {
            if (e.alive && e.team !== u.team && hexDistance(u, e) <= u.auraRadius) {
              dealDamage(rt, u, e, Math.max(1, Math.round(u.auraDps)), "magic", u.skillCanCrit, true);
            }
          }
        }
        if (u.auraRemaining === 0) {
          u.auraDps = 0;
          u.auraHealSelf = 0;
          u.auraHealAlly = 0;
        }
      }
    }

    if (u.burnTimer > 0) {
      u.burnTimer = Math.max(0, u.burnTimer - dt);
      const burnLoss = Math.max(1, Math.round(u.maxHp * 0.01 * dt));
      u.hp = Math.max(0, u.hp - burnLoss);
      if (u.hp <= 0) {
        u.alive = false;
        occupied.delete(hexKey(u.row, u.col));
        triggerMonsterDeathGimmicks(rt, u);
        continue;
      }
    }

    if (u.moveTimer > 0) {
      u.moveTimer = Math.max(0, u.moveTimer - dt);
      const t = 1 - u.moveTimer / Math.max(0.01, u.moveDuration);
      u.renderX = u.moveFromX + (u.moveToX - u.moveFromX) * t;
      u.renderY = u.moveFromY + (u.moveToY - u.moveFromY) * t;
      if (u.moveTimer > 0) continue;
    }

    if (u.stunTimer > 0) continue;

    // 소나 (19.2b): 기본 공격(AD=0)을 하지 않고 3초마다 아군 보호막 + 적 타격 + 마나 +30/30/100 화음 발동
    if (u.defId === "DA_Sona19") {
      const target = selectTarget(u, rt.internalUnits);
      if (!target) continue;
      u.targetUid = target.uid;
      u.facingLeft = target.renderX < u.renderX;

      if (u.maxMana > 0 && u.mana >= u.maxMana) {
        u.mana = u.hasBlueBuff ? 10 : 0;
        executeSkill(rt, u, target, 1.0);
        continue;
      }

      u.sonaChordTimer += dt;
      if (u.sonaChordTimer >= 3.0) {
        u.sonaChordTimer -= 3.0;
        const sIdx = Math.min(2, Math.max(0, u.star - 1));
        const chordShield = Math.round([40, 65, 9999][sIdx] * (u.ap / 100));
        const chordDmg = Math.round([120, 180, 1000][sIdx] * (u.ap / 100));
        const allyCnt = [2, 2, 5][sIdx] ?? 2;
        const enemyCnt = [3, 3, 10][sIdx] ?? 3;
        const manaGain = [30, 30, 100][sIdx] ?? 30;

        const teamAllies = rt.internalUnits
          .filter((a) => a.alive && a.team === u.team)
          .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)
          .slice(0, allyCnt);
        for (const a of teamAllies) {
          a.shield += chordShield;
        }
        const nearEnemies = rt.internalUnits
          .filter((e) => e.alive && e.team !== u.team)
          .sort((a, b) => hexDistance(u, a) - hexDistance(u, b))
          .slice(0, enemyCnt);
        for (const e of nearEnemies) {
          dealDamage(rt, u, e, chordDmg, "magic", u.skillCanCrit, true);
        }
        u.mana = Math.min(u.maxMana, u.mana + manaGain);
        u.castAnimProgress = 0.85;
        addVfx(rt, "ring", u.renderX, u.renderY, 1.35, "#38bdf8", 0.45);
      }
      continue;
    }

    // 보물 바위 게 등 기본 공격이 없는 몬스터 처리
    if (u.noBasicAttack) continue;

    const target = selectTarget(u, rt.internalUnits);
    if (!target) continue;
    u.targetUid = target.uid;
    u.facingLeft = target.renderX < u.renderX;

    const dist = hexDistance(u, target);
    if (dist > u.range) {
      occupied.delete(hexKey(u.row, u.col));
      const step = findNextHexStep(u, target, u.range, occupied);
      if (step) {
        u.moveFromX = u.renderX;
        u.moveFromY = u.renderY;
        const destLog = hexToLogical(step.row, step.col);
        u.moveToX = destLog.x;
        u.moveToY = destLog.y;
        u.row = step.row;
        u.col = step.col;
        u.moveDuration = rt.overtime ? 0.17 : 0.28;
        u.moveTimer = u.moveDuration;
      }
      occupied.add(hexKey(u.row, u.col));
      continue;
    }

    if (u.maxMana > 0 && u.mana >= u.maxMana && !u.isAttackStackMana) {
      u.mana = u.hasBlueBuff && !u.isTimerMana ? 10 : 0;
      executeSkill(rt, u, target, 1.0);
      u.attackCooldown = Math.max(u.attackCooldown, Math.min(1.4, Math.max(0.35, u.castSeconds)));
      continue;
    }

    u.attackCooldown -= dt;
    if (u.attackCooldown <= 0) {
      u.attackCooldown = 1 / Math.max(0.35, u.attackSpeed);
      u.attackCount += 1;
      u.attackAnimProgress = 1.0;

      if (u.isAttackStackMana) {
        u.mana = Math.min(u.maxMana, u.mana + 1);
      } else if (u.maxMana > 0 && !u.noMana && !u.isTimerMana) {
        u.mana = Math.min(u.maxMana, u.mana + u.manaPerAttack + (u.hasShojin ? 5 : 0));
      }

      const mods = u.team === "ally" ? rt.allyMods : rt.enemyMods;
      const augRules = u.team === "ally" ? rt.allyAugRules : rt.enemyAugRules;

      // 무대를 장악할 확률 100%: 카이사 공격 시 카이사 & 이블린 치명타 확률 +3% 중첩!
      if (augRules.kaisaEvelynnSlay && u.defId === "DA_KaiSa19") {
        u.critChance = Math.min(100, u.critChance + 3);
        for (const mate of rt.internalUnits) {
          if (mate.alive && mate.team === u.team && mate.defId === "DA_Evelynn19") {
            mate.critChance = Math.min(100, mate.critChance + 3);
          }
        }
      }

      let asChanged = false;
      if (u.hasGuinsoo) {
        u.bonusAsPct += 5;
        asChanged = true;
      }
      if (u.traitsEn.has("Swiftstriker") && mods.swiftstrikerAsPerHit > 0) {
        u.bonusAsPct += mods.swiftstrikerAsPerHit;
        asChanged = true;
      }
      if (asChanged) recomputeAttackSpeed(u, rt.overtime);
      addTitanStack(u, rt.overtime);

      if (!rt.silent && u.range >= 2) {
        const def = getChampionDef(u.defId);
        rt.projectiles.push({
          id: nextId(rt, "atk"),
          fromX: u.renderX,
          fromY: u.renderY,
          toX: target.renderX,
          toY: target.renderY,
          progress: 0,
          speed: 6.5,
          color: def?.accentColor ?? "#f8fafc",
          size: 4.5,
          style: def?.role === "marksman" ? "arrow" : "orb",
        });
      }

      if (!rt.silent && !rt.muteAudio && Math.random() < 0.35) {
        sfx.hit(false);
      }

      // 타수형 스킬(나르 3번째 기본 공격, 진 4번째 기본 공격) 발동 시 기본 공격을 강화 탄환으로 대체!
      if (u.isAttackStackMana && u.maxMana > 0 && u.mana >= u.maxMana) {
        u.mana = 0;
        executeSkill(rt, u, target, 1.0);
      } else if (u.defId === "DA_Yone19") {
        // 요네 (19.2b): 공격력과 주문력 배율 중 높은 쪽의 물리/마법 피해 적용
        const sIdx = Math.min(2, Math.max(0, u.star - 1));
        const baseYone = [58, 87, 130.5][sIdx] ?? 58;
        const adScale = u.ad / Math.max(1, u.baseAdByStar);
        const apScale = u.ap / 100;
        const useMagic = apScale > adScale;
        const yoneDmg = Math.round(baseYone * Math.max(adScale, apScale));
        dealDamage(rt, u, target, yoneDmg, useMagic ? "magic" : "physical", true, false);
      } else {
        dealDamage(rt, u, target, u.ad, "physical", true, false);
      }

      applyAuthentic192bOnHitPassives(rt, u, target);

      if (u.hasKrakens && u.attackCount % 3 === 0 && target.alive) {
        dealDamage(rt, u, target, 95 + Math.round(u.ap * 0.45), "magic", false, true);
      }

      if (target.alive && target.hasBramble && hexDistance(u, target) <= 1) {
        dealDamage(rt, target, u, 85, "magic", false, true);
      }

      if (u.traitsEn.has("Trickshot") && mods.trickshotBounces > 0) {
        const bounceTargets = rt.internalUnits
          .filter((e) => e.alive && e.team !== u.team && e.uid !== target.uid)
          .slice(0, mods.trickshotBounces);
        for (const bt of bounceTargets) {
          dealDamage(rt, u, bt, Math.round(u.ad * 0.5), "physical", true, false);
        }
      }
    }
  }
}

export function simulateHeadlessCombat(
  teamAUnits: OwnedUnit[],
  teamBUnits: OwnedUnit[],
  stage: number,
  teamAAugments: string[] = [],
  teamBAugments: string[] = [],
): { winner: "ally" | "enemy" | "draw"; survivingWinners: number } {
  const rt = createCombatRuntime({
    allyBoardUnits: teamAUnits,
    enemyBoardUnits: teamBUnits,
    allyAugments: teamAAugments,
    enemyAugments: teamBAugments,
    opponentId: "sim",
    opponentName: "sim",
    stage,
    isPve: false,
    silent: true,
  });

  let guard = 0;
  while (!rt.finished && guard < 1200) {
    stepCombat(rt, 0.05);
    guard++;
  }

  const winner = rt.winner ?? "draw";
  const survivingWinners =
    winner === "ally"
      ? rt.internalUnits.filter((u) => u.alive && u.team === "ally").length
      : winner === "enemy"
        ? rt.internalUnits.filter((u) => u.alive && u.team === "enemy").length
        : 0;

  return { winner, survivingWinners };
}
