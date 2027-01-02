import type { CombatContext, CombatTeamReport, OwnedUnit } from "../types";
import { getChampionDef } from "../champions";
import { getHeroAugmentFor, withHeroAugment } from "../heroAugments";
import { playerBoardToAllyArena, playerBoardToEnemyArena } from "../hex";
import { isDummyId } from "../summons";
import { resolveBoardTraits, type ResolvedTraits } from "../traits";
import { applyAugments, augmentTempItems, resolveThiefGloves, setupDummy } from "./augmentEffects";
import { attach } from "./effects";
import { applyItems } from "./itemEffects";
import { sfx } from "../sound";
import { addStats, refresh } from "./stats";
import { kitOf } from "./step";
import { settleCloneHp } from "./summons";
import { applyTraits, pickBiases, prayerItem } from "./traitEffects";
import type { CombatRuntime, RuntimeUnit, StatBlock, Team, TeamState } from "./types";
import { addUnitToBattle, makeUnit } from "./units";

export interface CreateCombatOptions {
  allyBoardUnits: OwnedUnit[];
  enemyBoardUnits: OwnedUnit[];
  allyAugments?: string[];
  enemyAugments?: string[];
  /** 플레이어 레벨·골드·누적 상태. 생략하면 기본값(특성 누적 없음)으로 싸운다 */
  allyContext?: Partial<CombatContext>;
  enemyContext?: Partial<CombatContext>;
  opponentId: string;
  opponentName: string;
  stage?: number;
  isPve?: boolean;
  /** 화면 효과와 소리를 만들지 않는다(고속 학습) */
  silent?: boolean;
  muteAudio?: boolean;
  /** 같은 값이면 언제나 같은 전투가 된다 */
  seed?: number;
}

/** 작고 빠른 난수(mulberry32) */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const emptyReport = (): CombatTeamReport => ({
  gold: 0,
  xp: 0,
  items: [],
  units: [],
  counters: {},
  growth: {},
  firstKillDefId: null,
});

/** 전투에서 그대로 능력치가 되는 영구 성장치 이름 */
const GROWTH_STATS = ["hp", "hpPct", "adPct", "ap", "armor", "mr", "asPct", "crit", "manaRegen", "amp", "dr"] as const;

function makeTeam(team: Team, traits: ResolvedTraits, ctx: CombatContext): TeamState {
  const bps = new Map(traits.summaries.map((t) => [t.nameEn, t.activeBreakpoint]));
  return {
    team,
    ctx,
    traits: traits.summaries,
    bp: (name) => bps.get(name) ?? 0,
    activeTraitCount: traits.summaries.filter((t) => t.activeBreakpoint > 0 && t.tier !== "unique").length,
    report: emptyReport(),
    every: [],
    onEnemyDeath: [],
    onAllyDeath: [],
    onAllyDealt: [],
    onAllyCast: [],
    onAllyAttack: [],
    redirect: null,
    mem: {},
  };
}

function fieldUnits(
  rt: CombatRuntime,
  team: TeamState,
  board: OwnedUnit[],
  traits: ResolvedTraits,
  isMonsterSide: boolean,
): void {
  const toArena = team.team === "ally" ? playerBoardToAllyArena : playerBoardToEnemyArena;
  // 영웅 증강은 같은 챔피언 중 가장 강한 1명에게만 적용된다
  const heroUid = new Map<string, string>();
  for (const u of board) {
    if (!getHeroAugmentFor(u.defId, team.ctx.augments)) continue;
    const cur = board.find((x) => x.uid === heroUid.get(u.defId));
    if (!cur || u.star > cur.star || (u.star === cur.star && u.items.length > cur.items.length)) {
      heroUid.set(u.defId, u.uid);
    }
  }
  for (const owned of board) {
    const baseDef = getChampionDef(owned.defId);
    if (!baseDef || !owned.boardPos) continue;
    const hero = heroUid.get(owned.defId) === owned.uid ? getHeroAugmentFor(owned.defId, team.ctx.augments) : undefined;
    const u = makeUnit({
      uid: `${team.team}_${owned.uid}`,
      ownedUid: owned.uid,
      def: hero ? withHeroAugment(baseDef, hero) : baseDef,
      team: team.team,
      star: owned.star,
      items: owned.items,
      hex: toArena(owned.boardPos),
      growth: owned.growth,
      isMonster: isMonsterSide,
      isDummy: owned.isDummy || isDummyId(owned.defId),
      heroKit: Boolean(hero),
    });
    u.traitsEn = new Set(traits.traitsByUid.get(owned.uid) ?? []);
    if (traits.collabUids.has(owned.uid)) u.mem.collabMember = 1;
    if (owned.defId === "DA_Sett19") u.hpGainMult = 1.3;
    addUnitToBattle(rt, u);
  }
}

function applyGrowth(u: RuntimeUnit): void {
  const b: StatBlock = {};
  for (const k of GROWTH_STATS) if (u.growth[k]) b[k] = u.growth[k];
  addStats(u, b);
}

/** 전투 한 판을 준비한다 */
export function createCombatRuntime(opts: CreateCombatOptions): CombatRuntime {
  const stage = opts.stage ?? 2;
  const allyCtx: CombatContext = {
    level: 1, gold: 0, playerHp: 100, augState: {}, traitState: {},
    ...opts.allyContext,
    augments: opts.allyAugments ?? opts.allyContext?.augments ?? [],
  };
  const enemyCtx: CombatContext = {
    level: 1, gold: 0, playerHp: 100, augState: {}, traitState: {},
    ...opts.enemyContext,
    augments: opts.enemyAugments ?? opts.enemyContext?.augments ?? [],
  };
  // 레벨을 모르면 배치한 기물 수를 레벨로 본다(고풍 등 레벨 비례 효과)
  if (!opts.allyContext?.level) allyCtx.level = Math.min(10, Math.max(1, opts.allyBoardUnits.length));
  if (!opts.enemyContext?.level) enemyCtx.level = Math.min(10, Math.max(1, opts.enemyBoardUnits.length));

  const placed = (list: OwnedUnit[]) => list.filter((u) => u.boardPos !== null);
  const allyBoard = placed(opts.allyBoardUnits);
  const enemyBoard = placed(opts.enemyBoardUnits);
  const allyTraits = resolveBoardTraits(allyBoard, allyCtx);
  const enemyTraits = resolveBoardTraits(enemyBoard, enemyCtx);

  const units: RuntimeUnit[] = [];
  const rt: CombatRuntime = {
    elapsed: 0,
    overtime: false,
    finished: false,
    winner: null,
    opponentId: opts.opponentId,
    opponentName: opts.opponentName,
    isPve: Boolean(opts.isPve),
    units,
    internalUnits: units,
    projectiles: [],
    vfx: [],
    floatingTexts: [],
    spotlightHexes: [],
    teams: {
      ally: makeTeam("ally", allyTraits, allyCtx),
      enemy: makeTeam("enemy", enemyTraits, enemyCtx),
    },
    stage,
    acc: 0,
    tasks: [],
    rng: seededRandom(opts.seed ?? Math.floor(Math.random() * 4294967296)),
    seq: 0,
    silent: Boolean(opts.silent),
    muteAudio: Boolean(opts.muteAudio) || Boolean(opts.silent),
    occupied: new Map(),
    order: [],
    orderDirty: true,
    startedHooks: false,
    lastOverkill: 0,
  };

  fieldUnits(rt, rt.teams.ally, allyBoard, allyTraits, false);
  fieldUnits(rt, rt.teams.enemy, enemyBoard, enemyTraits, Boolean(opts.isPve));

  for (const team of [rt.teams.ally, rt.teams.enemy]) {
    const all = units.filter((u) => u.team === team.team);
    const champs = all.filter((u) => !u.isDummy && !u.isMonster);

    for (const u of all) {
      applyGrowth(u);
      // 전사: 스테이지가 지날수록 기본 공격 속도 증가
      if (u.def.isFighterStageAs) addStats(u, { asPct: Math.min(30, stage * 5) });
      if (u.isDummy) setupDummy(rt, team, u);
    }
    pickBiases(team, champs);
    prayerItem(team, champs, rt.rng);
    augmentTempItems(rt, team, champs);
    for (const u of all) {
      resolveThiefGloves(team, u, rt.rng);
      applyItems(rt, u);
    }
    applyTraits(rt, team, champs);
    applyAugments(rt, team, champs);
  }

  for (const u of [...units]) {
    const hooks = kitOf(u)?.setup?.(rt, u);
    if (!hooks) continue;
    for (const h of Array.isArray(hooks) ? hooks : [hooks]) attach(u, h);
  }

  for (const u of units) {
    if (!u.noMana && !u.isAttackStackMana && !u.isTimerMana) {
      u.maxMana = Math.max(10, Math.round(u.baseMaxMana * (1 - u.manaCostCutPct / 100) - u.manaCostFlat));
      u.mana = Math.min(u.mana, u.maxMana);
    }
    refresh(u);
    // 첫 공격은 전투 시작 0.15~0.4초 뒤
    u.attackProgress = Math.max(0, 1 - u.attackSpeed * (0.15 + rt.rng() * 0.25));
  }
  for (const u of units) if (u.defId === "DA_Rakan19" && !u.mem.rakanClone) settleCloneHp(rt, u);
  for (const u of units) u.hp = Math.max(1, Math.round(u.maxHp * (u.mem.startHpPct ?? 1)));

  if (!rt.silent && !rt.muteAudio) sfx.combatStart();
  return rt;
}
