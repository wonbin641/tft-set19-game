import type {
  ArenaHex,
  CombatState,
  CombatUnitSnapshot,
  CombatVfx,
  DamageType,
  OwnedUnit,
} from "./types";
import { getChampionDef, getStarScaledHpAd } from "./champions";
import { getMonsterDef } from "./monsters";
import { getItemDef } from "./items";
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
  bonusAsPct: number;
  attackCooldown: number;
  moveFromX: number;
  moveFromY: number;
  moveToX: number;
  moveToY: number;
  moveTimer: number;
  moveDuration: number;
  attackCount: number;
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

  let flatHp =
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
      hasBlueBuff = true;
      maxMana = maxMana > 0 ? Math.max(20, maxMana - 10) : 0;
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
    (def.passiveManaRegen ?? 0) +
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
      manaPerSec += 3.5;
    }
  }

  if (critChance > 100) {
    critDamage += Math.round((critChance - 100) * 0.5);
    critChance = 100;
  }

  const maxHp = Math.max(180, Math.round((starScaled.hp + flatHp) * (1 + hpPct / 100)));
  const ad = Math.max(15, Math.round(starScaled.ad * (1 + adPct / 100)));
  const effectiveAs = Math.min(
    5.0,
    Number((def.attackSpeed * (1 + bonusAsPct / 100)).toFixed(3)),
  );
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
        healUnit(rt, mate, 650, mate);
        addVfx(rt, "heal", mate.renderX, mate.renderY, 0.85, "#4ade80", 0.55);
        addFloatingText(rt, mate, "돌거북 결속!", "#4ade80", true);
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
    defender.hp = 0;
    defender.alive = false;
    attacker.kills += 1;
    if (attacker.hasBlueBuff) attacker.damageAmp += 8;
    addVfx(rt, "blast", defender.renderX, defender.renderY, 0.75, "#f43f5e", 0.38);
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
  const apRatio = spec.scalesWithAp === false ? 1 : caster.ap / 100;
  const baseVal = spec.baseValue[starIdx] * apRatio * powerScale;
  const adBonus = (spec.adRatio ?? 0) * caster.ad * powerScale;
  const mainDamage = Math.round(baseVal + adBonus);
  const secVal = spec.secondaryValue
    ? Math.round(spec.secondaryValue[starIdx] * apRatio * powerScale)
    : 0;

  caster.castAnimProgress = 1.0;
  if (!rt.silent && !rt.muteAudio && powerScale >= 0.99) {
    sfx.skillCast();
  }

  const enemies = rt.internalUnits.filter((u) => u.alive && u.team !== caster.team);
  const allies = rt.internalUnits.filter((u) => u.alive && u.team === caster.team);
  if (enemies.length === 0) return;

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

    if (u.maxMana > 0 && u.mana >= u.maxMana) {
      u.mana = u.hasBlueBuff ? 10 : 0;
      executeSkill(rt, u, target, 1.0);
      u.attackCooldown = Math.max(u.attackCooldown, Math.min(1.4, Math.max(0.35, u.castSeconds)));
      continue;
    }

    u.attackCooldown -= dt;
    if (u.attackCooldown <= 0) {
      u.attackCooldown = 1 / Math.max(0.35, u.attackSpeed);
      u.attackCount += 1;
      u.attackAnimProgress = 1.0;

      if (u.maxMana > 0) {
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

      dealDamage(rt, u, target, u.ad, "physical", true, false);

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
