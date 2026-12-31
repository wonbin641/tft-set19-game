import { create } from "zustand";
import economyJson from "@/data/economy.json";
import type {
  AppMode,
  AugmentDef,
  AugmentTier,
  BoardCoord,
  CarouselEntry,
  GamePhase,
  LootOrb,
  OwnedUnit,
  PlayerState,
  RoundKind,
  StarLevel,
  UnitCost,
} from "@/game/types";
import {
  getAllChampions,
  getChampionDef,
  getChampionsByCost,
  getUnitSellValue,
  POOL_COPIES_BY_COST,
  SHOP_ODDS_BY_LEVEL,
} from "@/game/champions";
import {
  getArtifactItems,
  getCompletedCraftableItems,
  getComponentItems,
  getCraftedItemForComponents,
  getEmblemItems,
  getItemDef,
  getRadiantItems,
  MAGNETIC_REMOVER_ID,
  REFORGER_ID,
} from "@/game/items";
import {
  ALL_GALAXIES,
  evaluateAugmentCombatRules,
  getAugmentDef,
  getGalaxyDef,
  parseAugmentGrantFromDesc,
  rollAugmentChoices,
} from "@/game/augmentsAndGalaxies";
import { spawnAuthenticPveWave } from "@/game/monsters";
import {
  autoPositionBoardUnits,
  getMetaCompBySlug,
  instantiateMetaCompPreset,
  META_COMPS,
} from "@/game/metaComps";
import {
  type CombatRuntime,
  createCombatRuntime,
  simulateHeadlessCombat,
  stepCombat,
} from "@/game/combat";
import { evaluateBoardTraits } from "@/game/traits";
import { BENCH_SLOTS, MAX_ITEM_BENCH } from "@/game/hex";
import { sfx } from "@/game/sound";

const XP_TO_NEXT_LEVEL: Record<number, number> = {
  1: 2,
  2: 2,
  3: 6,
  4: 10,
  5: 20,
  6: 36,
  7: 60,
  8: 68,
  9: 68,
  10: 999,
};

const STAGE_BASE_DAMAGE: Record<number, number> =
  (economyJson as unknown as { stageDamage: Record<string, number> }).stageDamage
    ? { 1: 0, 2: 2, 3: 5, 4: 7, 5: 10, 6: 12, 7: 17, 8: 150 }
    : { 1: 0, 2: 2, 3: 5, 4: 7, 5: 10, 6: 12, 7: 17, 8: 150 };

const BOT_PROFILES = [
  { name: "펭구 기사", emoji: "🐧", color: "#38bdf8" },
  { name: "배불뚝이 마스터", emoji: "🦎", color: "#4ade80" },
  { name: "배불뚝 K/DA", emoji: "🎤", color: "#c084fc" },
  { name: "어둠의 별 초신성", emoji: "☄️", color: "#f43f5e" },
  { name: "프리즘 지휘자", emoji: "🎹", color: "#fbbf24" },
  { name: "HEARTSTEEL 광팬", emoji: "🎸", color: "#fb923c" },
  { name: "챌린저 정찰꾼", emoji: "🦊", color: "#2dd4bf" },
];

let uidCounter = 1;
function makeUid(prefix = "u"): string {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter}`;
}

function randomPick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function getXpRequired(level: number): number {
  return XP_TO_NEXT_LEVEL[level] ?? 999;
}

export function getPlayerMaxInterest(player: PlayerState): number {
  let cap = 5;
  for (const augId of player.augments) {
    const aug = getAugmentDef(augId);
    if (aug) {
      cap += parseAugmentGrantFromDesc(aug).maxInterestCapBonus;
    }
  }
  return cap;
}

export function getMaxTeamSize(player: PlayerState): number {
  let bonus = 0;
  for (const itemId of player.itemBench) {
    const def = getItemDef(itemId);
    if (def?.stats.teamSizeBonus) bonus += def.stats.teamSizeBonus;
  }
  for (const u of player.units) {
    for (const itemId of u.items) {
      const def = getItemDef(itemId);
      if (def?.stats.teamSizeBonus) bonus += def.stats.teamSizeBonus;
    }
  }
  for (const augId of player.augments) {
    const aug = getAugmentDef(augId);
    if (aug) {
      const parsed = parseAugmentGrantFromDesc(aug);
      bonus += parsed.teamSizeDelta;
      if (parsed.teamSizeDelta === 0 && aug.effectKind === "trait_crown" && aug.nameKo.includes("왕관")) {
        bonus += 1;
      }
    }
  }
  return player.level + bonus;
}

export function getRoundKind(stage: number, round: number): RoundKind {
  if (stage === 1) return "pve";
  if (round === 4) return "carousel";
  if (round === 7) return "pve";
  return "pvp";
}

export interface ShopSlot {
  defId: string | null;
  purchased: boolean;
}

export interface ToastNotice {
  id: string;
  text: string;
  tone: "gold" | "cyan" | "purple" | "red" | "green";
}

export interface GameStoreState {
  mode: AppMode;
  phase: GamePhase;
  galaxyId: string;
  stage: number;
  round: number;
  phaseTimer: number;
  combatSpeed: 1 | 2 | 4;
  muted: boolean;

  players: PlayerState[];
  humanPlayerId: string;
  scoutingPlayerId: string;
  currentOpponentId: string | null;
  lastOpponentId: string | null;

  pool: Record<string, number>;
  shop: ShopSlot[];
  shopLocked: boolean;

  augmentTier: AugmentTier;
  augmentChoices: AugmentDef[];
  augmentRerolled: [boolean, boolean, boolean];

  carouselEntries: CarouselEntry[];
  carouselAngle: number;
  carouselCanHumanPick: boolean;
  carouselPickTimer: number;

  lootOrbs: LootOrb[];
  combat: CombatRuntime | null;
  combatTickVersion: number;

  selectedUnitUid: string | null;
  selectedItemBenchIndex: number | null;
  toasts: ToastNotice[];

  // 샌드박스 전용 적군 유닛 목록
  sandboxAllyUnits: OwnedUnit[];
  sandboxEnemyUnits: OwnedUnit[];

  // 액션
  setMode: (mode: AppMode) => void;
  startNewTournament: (galaxyId?: string) => void;
  returnToLobby: () => void;
  setCombatSpeed: (speed: 1 | 2 | 4) => void;
  toggleMute: () => void;
  scoutPlayer: (playerId: string) => void;

  buyShopSlot: (slotIndex: number) => void;
  rerollShop: () => void;
  toggleShopLock: () => void;
  buyXp: () => void;
  sellUnit: (unitUid: string) => void;

  moveUnitToBoard: (unitUid: string, target: BoardCoord) => void;
  moveUnitToBench: (unitUid: string, targetBenchSlot?: number) => void;
  quickToggleUnitBoardBench: (unitUid: string) => void;
  selectUnit: (unitUid: string | null) => void;
  selectItemBench: (index: number | null) => void;
  equipItemOnUnit: (unitUid: string, itemBenchIndex: number) => void;
  combineBenchItems: (indexA: number, indexB: number) => void;
  collectLootOrb: (orbId: string) => void;

  chooseAugment: (index: number) => void;
  rerollAugmentSlot: (index: number) => void;
  pickCarouselEntry: (entryId: string) => void;

  startCombatNow: () => void;
  tickLoop: (dtSeconds: number) => void;

  // 샌드박스 전용 액션
  sandboxSpawnUnit: (team: "ally" | "enemy", defId: string, star?: StarLevel) => void;
  sandboxMoveUnit: (team: "ally" | "enemy", unitUid: string, pos: BoardCoord) => void;
  sandboxRemoveUnit: (team: "ally" | "enemy", unitUid: string) => void;
  sandboxSetUnitStar: (team: "ally" | "enemy", unitUid: string, star: StarLevel) => void;
  sandboxEquipItemDirect: (team: "ally" | "enemy", unitUid: string, itemId: string) => void;
  sandboxClearUnitItems: (team: "ally" | "enemy", unitUid: string) => void;
  sandboxLoadMetaPreset: (team: "ally" | "enemy", compSlug: string) => void;
  sandboxClearTeam: (team: "ally" | "enemy") => void;
  sandboxStartBattle: () => void;
  sandboxStopBattle: () => void;
}

function createInitialPool(): Record<string, number> {
  const pool: Record<string, number> = {};
  for (const c of getAllChampions()) {
    pool[c.id] = POOL_COPIES_BY_COST[c.cost] ?? 15;
  }
  return pool;
}

function drawFromPoolByLevel(level: number, pool: Record<string, number>): string | null {
  const odds = SHOP_ODDS_BY_LEVEL[Math.min(10, Math.max(1, level))] ?? SHOP_ODDS_BY_LEVEL[1];
  const costs: UnitCost[] = [1, 2, 3, 4, 5, 7];

  const roll = Math.random() * 100;
  let acc = 0;
  let chosenCost: UnitCost = 1;
  for (let i = 0; i < costs.length; i++) {
    acc += odds[i];
    if (roll <= acc) {
      chosenCost = costs[i];
      break;
    }
  }

  const candidates = getChampionsByCost(chosenCost).filter((c) => (pool[c.id] ?? 0) > 0);
  const list = candidates.length > 0 ? candidates : getChampionsByCost(1).filter((c) => (pool[c.id] ?? 0) > 0);
  if (list.length === 0) return null;

  let totalWeight = 0;
  for (const c of list) totalWeight += pool[c.id] ?? 1;
  let r = Math.random() * totalWeight;
  for (const c of list) {
    r -= pool[c.id] ?? 1;
    if (r <= 0) {
      pool[c.id] = Math.max(0, (pool[c.id] ?? 1) - 1);
      return c.id;
    }
  }
  const fallback = list[0];
  pool[fallback.id] = Math.max(0, (pool[fallback.id] ?? 1) - 1);
  return fallback.id;
}

function returnUnitCopiesToPool(unit: OwnedUnit, pool: Record<string, number>) {
  const copies = unit.star === 3 ? 9 : unit.star === 2 ? 3 : 1;
  const def = getChampionDef(unit.defId);
  const maxCap = def ? POOL_COPIES_BY_COST[def.cost] : 30;
  pool[unit.defId] = Math.min(maxCap, (pool[unit.defId] ?? 0) + copies);
}

function findFirstEmptyBenchSlot(units: OwnedUnit[]): number | null {
  const used = new Set(units.filter((u) => u.benchSlot !== null).map((u) => u.benchSlot!));
  for (let i = 0; i < BENCH_SLOTS; i++) {
    if (!used.has(i)) return i;
  }
  return null;
}

function findFirstEmptyBoardCoord(units: OwnedUnit[], preferFront = true): BoardCoord | null {
  const used = new Set(
    units.filter((u) => u.boardPos !== null).map((u) => `${u.boardPos!.row},${u.boardPos!.col}`),
  );
  const rows = preferFront ? [0, 1, 2, 3] : [3, 2, 1, 0];
  const cols = [3, 2, 4, 1, 5, 0, 6];
  for (const r of rows) {
    for (const c of cols) {
      if (!used.has(`${r},${c}`)) return { row: r, col: c };
    }
  }
  return null;
}

/** 3장 보유 시 자동 2★ -> 3★ 연쇄 합성! */
function resolveStarUpsForPlayer(
  player: PlayerState,
  playSound: boolean,
  onStarUp?: (nameKo: string, newStar: 2 | 3) => void,
): void {
  let mergedAny = true;
  while (mergedAny) {
    mergedAny = false;
    const groups = new Map<string, OwnedUnit[]>();
    for (const u of player.units) {
      if (u.star >= 3) continue;
      const key = `${u.defId}__${u.star}`;
      const list = groups.get(key) ?? [];
      list.push(u);
      groups.set(key, list);
    }

    for (const [, list] of groups.entries()) {
      if (list.length >= 3) {
        // 보드에 배치된 기물을 우선 본체로 유지!
        list.sort((a, b) => (a.boardPos ? 0 : 1) - (b.boardPos ? 0 : 1));
        const [keep, sac1, sac2] = list;
        const nextStar = (keep.star + 1) as 2 | 3;
        keep.star = nextStar;

        // 아이템 병합 (최대 3개, 초과분은 아이템 대기석으로 반환)
        const allItems = [...keep.items, ...sac1.items, ...sac2.items];
        keep.items = [];
        for (const it of allItems) {
          // 두 개의 조합 아이템이 만나면 자동 완성템 합성 시도
          const existingCompIdx = keep.items.findIndex((eid) => getItemDef(eid)?.category === "component");
          if (getItemDef(it)?.category === "component" && existingCompIdx >= 0) {
            const crafted = getCraftedItemForComponents(keep.items[existingCompIdx], it);
            if (crafted) {
              keep.items[existingCompIdx] = crafted.id;
              continue;
            }
          }
          if (keep.items.length < 3 && !keep.items.includes("DA_ThiefsGloves")) {
            keep.items.push(it);
          } else if (player.itemBench.length < MAX_ITEM_BENCH) {
            player.itemBench.push(it);
          }
        }

        const removeSet = new Set([sac1.uid, sac2.uid]);
        player.units = player.units.filter((u) => !removeSet.has(u.uid));

        if (playSound) sfx.starUp(nextStar);
        const def = getChampionDef(keep.defId);
        if (onStarUp && def) onStarUp(def.nameKo, nextStar);
        mergedAny = true;
        break;
      }
    }
  }
}

function grantUnitToPlayer(
  player: PlayerState,
  defId: string,
  star: StarLevel,
  playSound: boolean,
  onStarUp?: (nameKo: string, newStar: 2 | 3) => void,
): OwnedUnit | null {
  const benchSlot = findFirstEmptyBenchSlot(player.units);
  const boardCount = player.units.filter((u) => u.boardPos !== null).length;
  const maxTeam = getMaxTeamSize(player);

  let boardPos: BoardCoord | null = null;
  let assignedBench: number | null = benchSlot;

  if (assignedBench === null) {
    if (boardCount < maxTeam) {
      const def = getChampionDef(defId);
      boardPos = findFirstEmptyBoardCoord(player.units, (def?.range ?? 1) <= 2);
    } else {
      // 대기석도 꽉 찼지만 합성이 가능한지 체크 (2장 보유 중이면 임시 추가 후 즉시 합성)
      const sameStarCount = player.units.filter((u) => u.defId === defId && u.star === star).length;
      if (sameStarCount < 2) return null;
      assignedBench = 0;
    }
  }

  const created: OwnedUnit = {
    uid: makeUid("unit"),
    defId,
    star,
    items: [],
    boardPos,
    benchSlot: boardPos ? null : assignedBench,
  };
  player.units.push(created);
  resolveStarUpsForPlayer(player, playSound, onStarUp);
  return created;
}

function pushItemToBench(player: PlayerState, itemId: string) {
  if (player.itemBench.length < MAX_ITEM_BENCH) {
    player.itemBench.push(itemId);
  }
}

function addXpToPlayer(player: PlayerState, amount: number, playSound = false) {
  player.xp += amount;
  while (player.level < 10 && player.xp >= getXpRequired(player.level)) {
    player.xp -= getXpRequired(player.level);
    player.level += 1;
    if (playSound) sfx.levelUp();
  }
  if (player.level >= 10) player.xp = 0;
}

/** 증강 선택 즉시: 공식 한국어 설명문에서 파싱한 정확한 아이템·챔피언·골드·XP·리롤·체력 지급! */
function applyAugmentImmediateReward(
  player: PlayerState,
  aug: AugmentDef,
  pool: Record<string, number>,
  playSound: boolean,
) {
  player.augments.push(aug.id);
  const parsed = parseAugmentGrantFromDesc(aug);

  if (parsed.gold > 0) player.gold += parsed.gold;
  if (parsed.freeRerolls > 0) player.freeRerolls += parsed.freeRerolls;
  if (parsed.xp > 0) addXpToPlayer(player, parsed.xp, playSound);
  if (parsed.tacticianHeal > 0) {
    player.hp = Math.min(135, player.hp + parsed.tacticianHeal);
    player.maxHp = Math.max(player.maxHp, player.hp);
  }

  // 명시된 특정 아이템 지급 (예: 비전 마법사 상징, 보석 건틀릿, 마법공학 총검 등)
  for (const itemId of parsed.specificItemIds) {
    pushItemToBench(player, itemId);
  }
  if (aug.grantedEmblemId && !parsed.specificItemIds.includes(aug.grantedEmblemId)) {
    pushItemToBench(player, aug.grantedEmblemId);
  }

  // 무작위 아이템 지급
  const comps = getComponentItems(false);
  for (let i = 0; i < parsed.randomComponentCount; i++) {
    pushItemToBench(player, randomPick(comps).id);
  }
  for (let i = 0; i < parsed.randomCompletedCount; i++) {
    pushItemToBench(player, randomPick(getCompletedCraftableItems()).id);
  }
  for (let i = 0; i < parsed.randomArtifactCount; i++) {
    pushItemToBench(player, randomPick(getArtifactItems()).id);
  }
  for (let i = 0; i < parsed.randomRadiantCount; i++) {
    pushItemToBench(player, randomPick(getRadiantItems()).id);
  }
  for (let i = 0; i < parsed.randomEmblemCount; i++) {
    pushItemToBench(player, randomPick(getEmblemItems()).id);
  }

  // 명시된 특정 챔피언 지급 (예: 스웨인, 직스, 카이사, 이블린 등)
  for (const unitId of parsed.specificUnitIds) {
    if ((pool[unitId] ?? 0) > 0) pool[unitId] -= 1;
    grantUnitToPlayer(player, unitId, 1, playSound);
  }

  // 무작위 코스트별 챔피언 지급
  for (const req of parsed.randomUnitByCost) {
    const candidates = getChampionsByCost(req.cost);
    if (candidates.length === 0) continue;
    for (let k = 0; k < req.count; k++) {
      const ch = randomPick(candidates);
      const dec = req.star === 2 ? 3 : 1;
      pool[ch.id] = Math.max(0, (pool[ch.id] ?? dec) - dec);
      grantUnitToPlayer(player, ch.id, req.star, playSound);
    }
  }
}

/** 게임 시작 시 선택된 세트 19 은하계 효과를 8명 전원에게 동일하게 적용 */
function applyGalaxyStartBonus(
  player: PlayerState,
  galaxyId: string,
  pool: Record<string, number>,
) {
  const comps = getComponentItems(false);
  pushItemToBench(player, MAGNETIC_REMOVER_ID);

  switch (galaxyId) {
    case "galaxy-2-cost-start": {
      const c2 = randomPick(getChampionsByCost(2));
      pool[c2.id] = Math.max(0, (pool[c2.id] ?? 1) - 1);
      grantUnitToPlayer(player, c2.id, 1, false);
      player.gold += 2;
      break;
    }
    case "galaxy-3-cost-start": {
      const c3 = randomPick(getChampionsByCost(3));
      pool[c3.id] = Math.max(0, (pool[c3.id] ?? 1) - 1);
      grantUnitToPlayer(player, c3.id, 1, false);
      break;
    }
    case "galaxy-upgraded-start": {
      const c1 = randomPick(getChampionsByCost(1));
      pool[c1.id] = Math.max(0, (pool[c1.id] ?? 3) - 3);
      grantUnitToPlayer(player, c1.id, 2, false);
      break;
    }
    case "galaxy-completed-item-anvil": {
      const completed = randomPick(getCompletedCraftableItems());
      if (completed) pushItemToBench(player, completed.id);
      const c1 = randomPick(getChampionsByCost(1));
      pool[c1.id] = Math.max(0, (pool[c1.id] ?? 1) - 1);
      grantUnitToPlayer(player, c1.id, 1, false);
      break;
    }
    case "galaxy-component-anvils": {
      pushItemToBench(player, randomPick(comps).id);
      pushItemToBench(player, randomPick(comps).id);
      const c1 = randomPick(getChampionsByCost(1));
      pool[c1.id] = Math.max(0, (pool[c1.id] ?? 1) - 1);
      grantUnitToPlayer(player, c1.id, 1, false);
      break;
    }
    case "galaxy-item-forge": {
      const art = randomPick(getArtifactItems());
      if (art) pushItemToBench(player, art.id);
      const c1 = randomPick(getChampionsByCost(1));
      pool[c1.id] = Math.max(0, (pool[c1.id] ?? 1) - 1);
      grantUnitToPlayer(player, c1.id, 1, false);
      break;
    }
    case "galaxy-emblem-ensemble": {
      const embs = getEmblemItems();
      pushItemToBench(player, randomPick(embs).id);
      pushItemToBench(player, randomPick(embs).id);
      const c1 = randomPick(getChampionsByCost(1));
      pool[c1.id] = Math.max(0, (pool[c1.id] ?? 1) - 1);
      grantUnitToPlayer(player, c1.id, 1, false);
      break;
    }
    case "galaxy-prismatic-tour": {
      const embs = getEmblemItems();
      pushItemToBench(player, randomPick(embs).id);
      player.gold += 5;
      const c1 = randomPick(getChampionsByCost(1));
      pool[c1.id] = Math.max(0, (pool[c1.id] ?? 1) - 1);
      grantUnitToPlayer(player, c1.id, 1, false);
      break;
    }
    case "galaxy-reroll-subscription": {
      player.freeRerolls += 5;
      const c1 = randomPick(getChampionsByCost(1));
      pool[c1.id] = Math.max(0, (pool[c1.id] ?? 1) - 1);
      grantUnitToPlayer(player, c1.id, 1, false);
      break;
    }
    case "galaxy-scouting-party": {
      player.gold += 4;
      const c1 = randomPick(getChampionsByCost(1));
      pool[c1.id] = Math.max(0, (pool[c1.id] ?? 1) - 1);
      grantUnitToPlayer(player, c1.id, 1, false);
      break;
    }
    case "galaxy-golden-prelude": {
      player.gold += 3;
      const c1 = randomPick(getChampionsByCost(1));
      pool[c1.id] = Math.max(0, (pool[c1.id] ?? 1) - 1);
      grantUnitToPlayer(player, c1.id, 1, false);
      break;
    }
    default: {
      const c1 = randomPick(getChampionsByCost(1));
      pool[c1.id] = Math.max(0, (pool[c1.id] ?? 1) - 1);
      grantUnitToPlayer(player, c1.id, 1, false);
      pushItemToBench(player, randomPick(comps).id);
      break;
    }
  }

  // 시작 기물 즉시 보드 자동 배치
  for (const u of player.units) {
    if (!u.boardPos) {
      u.boardPos = { row: 0, col: 3 };
      u.benchSlot = null;
      break;
    }
  }
}

/** AI 봇의 매 라운드 지능형 레벨업·상점 리롤·메타 덱 구축·아이템 장착 루틴 */
function runAiBotPlanningTurn(
  bot: PlayerState,
  stage: number,
  round: number,
  galaxyId: string,
  pool: Record<string, number>,
) {
  if (bot.eliminatedRank !== null) return;
  const comp = bot.aiCompSlug ? getMetaCompBySlug(bot.aiCompSlug) : META_COMPS[0];
  const desiredSet = new Set([
    ...(comp?.endBoard ?? []),
    ...(stage <= 2 ? comp?.openerUnits ?? [] : []),
  ]);
  const xpCost = galaxyId === "galaxy-cheaper-levels" ? 3 : 4;

  // 1) 목표 레벨 관리 (패스트 8/9 vs 리롤 덱 운영 스타일 반영)
  const targetLevelByStage =
    comp?.style === "reroll-1"
      ? [2, 4, 5, 6, 7, 8, 9][Math.min(6, stage - 1)]
      : comp?.style === "reroll-2"
        ? [2, 4, 6, 7, 8, 8, 9][Math.min(6, stage - 1)]
        : comp?.style === "reroll-3"
          ? [2, 4, 6, 7, 8, 9, 9][Math.min(6, stage - 1)]
          : [2, 4, 6, 8, 8, 9, 10][Math.min(6, stage - 1)];

  while (
    bot.level < targetLevelByStage &&
    bot.gold >= (stage >= 4 || bot.hp <= 30 ? xpCost : 20 + xpCost)
  ) {
    bot.gold -= xpCost;
    addXpToPlayer(bot, 4, false);
  }

  // 2) 상점 탐색 및 메타 덱 기물 구매
  const interestFloor = bot.hp <= 28 || stage >= 5 ? 0 : stage === 1 ? 0 : 20;
  let rollsAllowed = bot.freeRerolls + (stage >= 3 ? 4 : 2);

  while (rollsAllowed >= 0 && (bot.gold >= interestFloor + 2 || bot.freeRerolls > 0)) {
    for (let s = 0; s < 5; s++) {
      const drawnId = drawFromPoolByLevel(bot.level, pool);
      if (!drawnId) continue;
      const def = getChampionDef(drawnId);
      if (!def) continue;

      const ownedCopies = bot.units.filter((u) => u.defId === drawnId).length;
      const wants =
        desiredSet.has(drawnId) ||
        (bot.units.length < bot.level && def.cost <= 2 && stage <= 2);

      const alreadyThreeStar = bot.units.some((u) => u.defId === drawnId && u.star === 3);
      const alreadyTwoStarNonCarry =
        bot.units.some((u) => u.defId === drawnId && u.star >= 2) &&
        !(comp?.carries.includes(drawnId) && comp.style.startsWith("reroll"));

      if (wants && !alreadyThreeStar && !alreadyTwoStarNonCarry && bot.gold >= def.cost && ownedCopies < 6) {
        if (grantUnitToPlayer(bot, drawnId, 1, false)) {
          bot.gold -= def.cost;
          continue;
        }
      }
      // 구매하지 않은 기물은 풀에 복구
      pool[drawnId] = (pool[drawnId] ?? 0) + 1;
    }

    if (rollsAllowed === 0) break;
    rollsAllowed--;
    if (bot.freeRerolls > 0) {
      bot.freeRerolls -= 1;
    } else if (bot.gold >= interestFloor + 2) {
      bot.gold -= 2;
    } else {
      break;
    }
  }

  // 3) 최종 덱에 불필요한 임시 저코스트 기물 정리 & 최정예 기물 보드 배치
  const maxTeam = getMaxTeamSize(bot);
  const scored = [...bot.units].sort((a, b) => {
    const aDesired = desiredSet.has(a.defId) ? 100 : 0;
    const bDesired = desiredSet.has(b.defId) ? 100 : 0;
    const da = getChampionDef(a.defId)?.cost ?? 1;
    const db = getChampionDef(b.defId)?.cost ?? 1;
    return bDesired + b.star * 25 + db * 5 - (aDesired + a.star * 25 + da * 5);
  });

  const onBoard = scored.slice(0, maxTeam);
  const onBench = scored.slice(maxTeam);

  autoPositionBoardUnits(onBoard, comp);
  onBench.forEach((u, idx) => {
    u.boardPos = null;
    if (idx < BENCH_SLOTS) {
      u.benchSlot = idx;
    } else {
      // 대기석 초과 임시 기물 자동 판매
      const def = getChampionDef(u.defId);
      if (def && !desiredSet.has(u.defId)) {
        bot.gold += getUnitSellValue(def.cost, u.star);
        returnUnitCopiesToPool(u, pool);
        u.benchSlot = -1;
      } else {
        u.benchSlot = BENCH_SLOTS - 1;
      }
    }
  });
  bot.units = bot.units.filter((u) => u.benchSlot !== -1);

  // 4) 보유 조합템을 완성템으로 합성해 핵심 캐리와 메인 탱커에게 장착
  const usableItems = bot.itemBench.filter(
    (id) => id !== MAGNETIC_REMOVER_ID && id !== REFORGER_ID,
  );
  const consumables: string[] = bot.itemBench.filter(
    (id) => id === MAGNETIC_REMOVER_ID || id === REFORGER_ID,
  );

  const craftedQueue: string[] = [];
  const componentsOnly: string[] = [];
  for (const id of usableItems) {
    if (getItemDef(id)?.category === "component") componentsOnly.push(id);
    else craftedQueue.push(id);
  }
  while (componentsOnly.length >= 2) {
    const a = componentsOnly.shift()!;
    const b = componentsOnly.shift()!;
    const made = getCraftedItemForComponents(a, b);
    if (made) craftedQueue.push(made.id);
  }

  // 캐리 우선 장착
  const boardCarries = onBoard.filter((u) => comp?.carries.includes(u.defId));
  const boardTanks = onBoard.filter((u) => comp?.frontline.includes(u.defId));
  const priorityHolders = [...boardCarries, ...boardTanks, ...onBoard];

  for (const itemId of craftedQueue) {
    const itemDef = getItemDef(itemId);
    if (!itemDef || itemDef.category === "tactician") {
      consumables.push(itemId);
      continue;
    }
    const holder = priorityHolders.find((u) => u.items.length < 3);
    if (holder) {
      holder.items.push(itemId);
    } else {
      consumables.push(itemId);
    }
  }
  bot.itemBench = [...consumables, ...componentsOnly].slice(0, MAX_ITEM_BENCH);
}

/** 라운드 종료 후 이자(부익부/헤지펀드 반영) + 기본 골드 + 연승/연패 골드 + 증강 라운드 효과 정산 */
function grantEndOfRoundEconomy(
  player: PlayerState,
  stage: number,
  round: number,
  isFirstRoundOfStage: boolean,
  galaxyId: string,
  pool?: Record<string, number>,
) {
  if (player.eliminatedRank !== null) return;

  const maxInterest = getPlayerMaxInterest(player);
  const interest = Math.min(maxInterest, Math.floor(Math.max(0, player.gold) / 10));
  const baseGold = stage === 1 ? (round === 2 ? 2 : round === 3 ? 3 : 4) : stage === 2 && round === 1 ? 4 : 5;
  const absStreak = Math.abs(player.streak);
  const streakGold = absStreak >= 6 ? 3 : absStreak >= 5 ? 2 : absStreak >= 2 ? 1 : 0;

  player.gold += baseGold + interest + streakGold;
  addXpToPlayer(player, 2, player.isHuman);

  // 보유 증강의 라운드 종료 고유 효과 적용 (교환의 장, 작은 거인, 맑은 정신, 판도라의 아이템/대기석)
  const benchUnitsCount = player.units.filter((u) => u.benchSlot !== null).length;
  for (const augId of player.augments) {
    const aug = getAugmentDef(augId);
    if (!aug) continue;
    const parsed = parseAugmentGrantFromDesc(aug);
    if (parsed.roundFreeRerolls > 0) player.freeRerolls += parsed.roundFreeRerolls;
    if (parsed.roundGold > 0) player.gold += parsed.roundGold;
    if (parsed.roundHeal > 0) {
      player.hp = Math.min(135, player.hp + parsed.roundHeal);
      player.maxHp = Math.max(player.maxHp, player.hp);
    }
    if (parsed.roundXpIfEmptyBench > 0 && benchUnitsCount === 0) {
      addXpToPlayer(player, parsed.roundXpIfEmptyBench, player.isHuman);
    }
    if (parsed.pandoraItems) {
      player.itemBench = player.itemBench.map((oldId) => {
        if (oldId === MAGNETIC_REMOVER_ID || oldId === REFORGER_ID) return oldId;
        const def = getItemDef(oldId);
        if (def?.category === "component") return randomPick(getComponentItems(false)).id;
        if (def?.category === "emblem") return randomPick(getEmblemItems()).id;
        if (def?.category === "artifact") return randomPick(getArtifactItems()).id;
        if (def?.category === "radiant") return randomPick(getRadiantItems()).id;
        if (def?.category === "item") return randomPick(getCompletedCraftableItems()).id;
        return oldId;
      });
    }
    if (parsed.pandoraBench && pool) {
      for (const u of player.units) {
        if (u.benchSlot !== null && u.benchSlot >= 6) {
          const oldDef = getChampionDef(u.defId);
          if (oldDef) {
            const candidates = getChampionsByCost(oldDef.cost);
            if (candidates.length > 0) {
              u.defId = randomPick(candidates).id;
            }
          }
        }
      }
      resolveStarUpsForPlayer(player, player.isHuman);
    }
  }

  if (isFirstRoundOfStage) {
    if (galaxyId === "galaxy-gold-subscription") {
      player.gold += 7;
    }
    if (galaxyId === "galaxy-reroll-subscription") {
      player.freeRerolls += 5;
    }
    if (galaxyId === "galaxy-gwens-gifts" && (stage === 2 || stage === 3)) {
      pushItemToBench(player, randomPick(getComponentItems(false)).id);
      player.gold += 3;
    }
    if (galaxyId === "galaxy-star-attraction" && (stage === 3 || stage === 4)) {
      addXpToPlayer(player, 6, player.isHuman);
    }
    if (galaxyId === "galaxy-beat-drop" && stage >= 2) {
      player.gold += 4;
    }
  }

  if (galaxyId === "galaxy-superstar" && round % 3 === 0) {
    addXpToPlayer(player, 4, player.isHuman);
    player.freeRerolls += 1;
  }
}

/** PvE 전리품 구슬 생성 */
function generatePveLootOrbs(stage: number, round: number, galaxyId: string): LootOrb[] {
  const comps = getComponentItems(stage >= 3);
  const orbs: LootOrb[] = [];
  const isScuttle = galaxyId === "galaxy-scuttle-party";
  const isLucky = galaxyId === "galaxy-lucky-treasure";

  const count = isScuttle ? 3 : stage === 1 ? (round === 2 ? 1 : 2) : 3;
  for (let i = 0; i < count; i++) {
    const row = 2 + (i % 2);
    const col = 1 + i * 2;
    const roll = Math.random();
    if (stage >= 4 && i === 0) {
      const completed = randomPick(getCompletedCraftableItems());
      orbs.push({
        id: makeUid("orb"),
        rarity: "gold",
        arenaRow: row,
        arenaCol: Math.min(6, col),
        labelKo: completed.nameKo,
        itemIds: [completed.id],
        gold: isScuttle ? 5 : 2,
      });
    } else if (roll < 0.68 || i === 0) {
      const c = randomPick(comps);
      orbs.push({
        id: makeUid("orb"),
        rarity: "blue",
        arenaRow: row,
        arenaCol: Math.min(6, col),
        labelKo: c.nameKo,
        itemIds: isLucky && i === 0 ? [c.id, REFORGER_ID] : [c.id],
        gold: isScuttle ? 4 : 1,
      });
    } else {
      const g = (stage + 2) * (isScuttle ? 2 : 1);
      orbs.push({
        id: makeUid("orb"),
        rarity: "gray",
        arenaRow: row,
        arenaCol: Math.min(6, col),
        labelKo: `${g} 골드`,
        gold: g,
      });
    }
  }
  return orbs;
}

/** 공동 선택 초밥집 9기물 회전 원판 생성 */
function buildCarouselEntries(stage: number): CarouselEntry[] {
  const entries: CarouselEntry[] = [];
  const comps = getComponentItems(true);
  const completed = getCompletedCraftableItems();
  const emblems = getEmblemItems();

  const allowedCosts: UnitCost[] =
    stage <= 2 ? [1, 2, 3] : stage === 3 ? [2, 3, 4] : [3, 4, 5];

  for (let i = 0; i < 9; i++) {
    const cost = randomPick(allowedCosts);
    const champ = randomPick(getChampionsByCost(cost));
    const item =
      stage >= 5
        ? i === 0
          ? randomPick(emblems)
          : randomPick(completed)
        : i === 0 && Math.random() < 0.45
          ? randomPick(comps.filter((c) => c.id === "Spatula" || c.id === "FryingPan"))
          : randomPick(getComponentItems(false));

    entries.push({
      id: makeUid("car"),
      unitDefId: champ.id,
      itemId: item.id,
      angleRad: (i / 9) * Math.PI * 2,
      pickedByPlayerId: null,
    });
  }
  return entries;
}

export const useGameStore = create<GameStoreState>((set, get) => {
  const pushToast = (text: string, tone: ToastNotice["tone"] = "gold") => {
    const id = makeUid("toast");
    set((s) => ({
      toasts: [...s.toasts.slice(-4), { id, text, tone }],
    }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 3400);
  };

  const rollHumanShop = (level: number, pool: Record<string, number>, prevShop?: ShopSlot[]): ShopSlot[] => {
    if (prevShop) {
      for (const slot of prevShop) {
        if (slot.defId && !slot.purchased) {
          pool[slot.defId] = (pool[slot.defId] ?? 0) + 1;
        }
      }
    }
    const next: ShopSlot[] = [];
    for (let i = 0; i < 5; i++) {
      next.push({
        defId: drawFromPoolByLevel(level, pool),
        purchased: false,
      });
    }
    return next;
  };

  // 초기 샌드박스 기본 양팀 샘플 (즉시 플레이 가능)
  const defaultAllyComp = META_COMPS[0];
  const defaultEnemyComp = META_COMPS[3] ?? META_COMPS[1];

  return {
    mode: "tournament",
    phase: "lobby",
    galaxyId: "galaxy-prismatic-tour",
    stage: 1,
    round: 2,
    phaseTimer: 25,
    combatSpeed: 1,
    muted: false,

    players: [],
    humanPlayerId: "human",
    scoutingPlayerId: "human",
    currentOpponentId: null,
    lastOpponentId: null,

    pool: createInitialPool(),
    shop: [],
    shopLocked: false,

    augmentTier: "gold",
    augmentChoices: [],
    augmentRerolled: [false, false, false],

    carouselEntries: [],
    carouselAngle: 0,
    carouselCanHumanPick: false,
    carouselPickTimer: 0,

    lootOrbs: [],
    combat: null,
    combatTickVersion: 0,

    selectedUnitUid: null,
    selectedItemBenchIndex: null,
    toasts: [],

    sandboxAllyUnits: defaultAllyComp ? instantiateMetaCompPreset(defaultAllyComp, 2) : [],
    sandboxEnemyUnits: defaultEnemyComp ? instantiateMetaCompPreset(defaultEnemyComp, 2) : [],

    setMode: (mode) => {
      set({
        mode,
        combat: null,
        selectedUnitUid: null,
        selectedItemBenchIndex: null,
      });
    },

    returnToLobby: () => {
      set({
        phase: "lobby",
        combat: null,
        lootOrbs: [],
      });
    },

    setCombatSpeed: (speed) => set({ combatSpeed: speed }),

    toggleMute: () => {
      sfx.muted = !sfx.muted;
      set({ muted: sfx.muted });
    },

    scoutPlayer: (playerId) => {
      set({ scoutingPlayerId: playerId, selectedUnitUid: null });
    },

    startNewTournament: (requestedGalaxyId) => {
      const galaxyId =
        requestedGalaxyId && requestedGalaxyId !== "random"
          ? requestedGalaxyId
          : randomPick(ALL_GALAXIES).id;
      const galaxy = getGalaxyDef(galaxyId);
      const pool = createInitialPool();

      // 상위 S/A 티어 메타 덱 중 서로 다른 7개를 AI 봇에게 배정
      const topComps = META_COMPS.filter((c) => c.tier === "S" || c.tier === "A");
      const shuffledComps = [...(topComps.length >= 7 ? topComps : META_COMPS)].sort(
        () => Math.random() - 0.5,
      );

      const human: PlayerState = {
        id: "human",
        name: "나 (전략가)",
        isHuman: true,
        avatarColor: "#f59e0b",
        avatarEmoji: "👑",
        hp: 100,
        maxHp: 100,
        gold: 2,
        level: 2,
        xp: 0,
        streak: 0,
        units: [],
        itemBench: [],
        augments: [],
        eliminatedRank: null,
        heartsteelHearts: 0,
        freeRerolls: 0,
      };

      const bots: PlayerState[] = BOT_PROFILES.map((bp, idx) => {
        const comp = shuffledComps[idx % shuffledComps.length];
        return {
          id: `bot_${idx + 1}`,
          name: bp.name,
          isHuman: false,
          avatarColor: bp.color,
          avatarEmoji: bp.emoji,
          hp: 100,
          maxHp: 100,
          gold: 2,
          level: 2,
          xp: 0,
          streak: 0,
          units: [],
          itemBench: [],
          augments: [],
          eliminatedRank: null,
          aiCompSlug: comp.slug,
          aiCompNameKo: comp.nameKo,
          heartsteelHearts: 0,
          freeRerolls: 0,
        };
      });

      const players = [human, ...bots];
      for (const p of players) {
        applyGalaxyStartBonus(p, galaxyId, pool);
      }
      for (const b of bots) {
        runAiBotPlanningTurn(b, 1, 2, galaxyId, pool);
      }

      const shop = rollHumanShop(human.level, pool);

      set({
        mode: "tournament",
        phase: "planning",
        galaxyId,
        stage: 1,
        round: 2,
        phaseTimer: 26,
        players,
        scoutingPlayerId: "human",
        currentOpponentId: null,
        lastOpponentId: null,
        pool,
        shop,
        shopLocked: false,
        lootOrbs: [],
        combat: null,
        selectedUnitUid: null,
        selectedItemBenchIndex: null,
      });

      pushToast(`은하계 [${galaxy.nameKo}] 매치가 시작되었습니다!`, "purple");
    },

    buyShopSlot: (slotIndex) => {
      const s = get();
      if (s.mode !== "tournament" || s.phase === "gameover") return;
      const slot = s.shop[slotIndex];
      if (!slot || !slot.defId || slot.purchased) return;
      const def = getChampionDef(slot.defId);
      if (!def) return;

      const players = s.players.map((p) => ({ ...p, units: [...p.units], itemBench: [...p.itemBench] }));
      const human = players.find((p) => p.id === s.humanPlayerId);
      if (!human || human.gold < def.cost) {
        pushToast("골드가 부족합니다!", "red");
        return;
      }

      let starToast: { name: string; star: 2 | 3 } | null = null;
      // 전투 중에는 대기석에만 구매 가능
      let created: OwnedUnit | null = null;
      if (s.phase === "combat" || s.phase === "post_combat") {
        const benchSlot = findFirstEmptyBenchSlot(human.units);
        const sameOneStarOnBench = human.units.filter(
          (u) => u.benchSlot !== null && u.defId === def.id && u.star === 1,
        ).length;
        if (benchSlot === null && sameOneStarOnBench < 2) {
          pushToast("대기석이 가득 찼습니다!", "red");
          return;
        }
        created = {
          uid: makeUid("unit"),
          defId: def.id,
          star: 1,
          items: [],
          boardPos: null,
          benchSlot: benchSlot ?? 0,
        };
        human.units.push(created);
        // 전투 중에는 대기석 기물끼리만 합성 (보드 위 전투 중 기물 보호)
        const benchOnly = human.units.filter((u) => u.benchSlot !== null);
        const boardOnly = human.units.filter((u) => u.boardPos !== null);
        const tempHolder: PlayerState = { ...human, units: benchOnly };
        resolveStarUpsForPlayer(tempHolder, true, (name, st) => {
          starToast = { name, star: st };
        });
        human.units = [...boardOnly, ...tempHolder.units];
      } else {
        created = grantUnitToPlayer(human, def.id, 1, true, (name, st) => {
          starToast = { name, star: st };
        });
      }

      if (!created) {
        pushToast("대기석과 전장이 모두 가득 찼습니다!", "red");
        return;
      }

      human.gold -= def.cost;
      sfx.buy();
      const nextShop = s.shop.map((item, idx) =>
        idx === slotIndex ? { ...item, purchased: true } : item,
      );

      set({ players, shop: nextShop });
      if (starToast) {
        const st: { name: string; star: 2 | 3 } = starToast;
        pushToast(`★ ${st.name} ${st.star}성 달성! ★`, st.star === 3 ? "gold" : "cyan");
      }
    },

    rerollShop: () => {
      const s = get();
      if (s.mode !== "tournament" || s.phase === "gameover") return;
      const players = s.players.map((p) => ({ ...p }));
      const human = players.find((p) => p.id === s.humanPlayerId);
      if (!human) return;

      if (human.freeRerolls > 0) {
        human.freeRerolls -= 1;
      } else if (human.gold >= 2) {
        human.gold -= 2;
      } else {
        pushToast("새로고침에 필요한 2골드가 부족합니다!", "red");
        return;
      }

      // 황금/프리즘 티켓 증강: 확률적 무료 새로고침 환급!
      let ticketChance = 0;
      for (const augId of human.augments) {
        const aug = getAugmentDef(augId);
        if (aug) ticketChance = Math.max(ticketChance, parseAugmentGrantFromDesc(aug).ticketFreeRollChance);
      }
      if (ticketChance > 0 && Math.random() < ticketChance) {
        human.freeRerolls += 1;
        pushToast("🎟️ 티켓 증강 발동! 무료 새로고침 +1 획득!", "purple");
      }

      const pool = { ...s.pool };
      const shop = rollHumanShop(human.level, pool, s.shop);
      sfx.reroll();
      set({ players, pool, shop, shopLocked: false });
    },

    toggleShopLock: () => {
      set((s) => ({ shopLocked: !s.shopLocked }));
    },

    buyXp: () => {
      const s = get();
      if (s.mode !== "tournament" || s.phase === "gameover") return;
      const players = s.players.map((p) => ({ ...p }));
      const human = players.find((p) => p.id === s.humanPlayerId);
      if (!human) return;
      if (human.level >= 10) {
        pushToast("이미 최대 레벨(10레벨)에 도달했습니다!", "cyan");
        return;
      }
      const cost = s.galaxyId === "galaxy-cheaper-levels" ? 3 : 4;
      if (human.gold < cost) {
        pushToast(`경험치 구매에 ${cost}골드가 필요합니다!`, "red");
        return;
      }
      const prevLevel = human.level;
      human.gold -= cost;
      let bonusXp = 0;
      for (const augId of human.augments) {
        const aug = getAugmentDef(augId);
        if (aug) bonusXp += parseAugmentGrantFromDesc(aug).xpPerBuyBonus;
      }
      addXpToPlayer(human, 4 + bonusXp, true);
      set({ players });
      if (human.level > prevLevel) {
        pushToast(`레벨 ${human.level} 달성! 최대 배치 인원이 증가했습니다.`, "cyan");
      }
    },

    sellUnit: (unitUid) => {
      const s = get();
      if (s.mode !== "tournament") return;
      const players = s.players.map((p) => ({
        ...p,
        units: p.units.map((u) => ({ ...u, items: [...u.items] })),
        itemBench: [...p.itemBench],
      }));
      const human = players.find((p) => p.id === s.humanPlayerId);
      if (!human) return;
      const target = human.units.find((u) => u.uid === unitUid);
      if (!target) return;
      if ((s.phase === "combat" || s.phase === "post_combat") && target.boardPos !== null) {
        pushToast("전투 중인 전장 기물은 판매할 수 없습니다! (대기석 기물만 가능)", "red");
        return;
      }

      const def = getChampionDef(target.defId);
      const refund = def ? getUnitSellValue(def.cost, target.star) : 1;
      human.gold += refund;

      // 장착 아이템 안전 회수
      for (const itemId of target.items) {
        pushItemToBench(human, itemId);
      }

      const pool = { ...s.pool };
      returnUnitCopiesToPool(target, pool);
      human.units = human.units.filter((u) => u.uid !== unitUid);
      sfx.sell();

      set({
        players,
        pool,
        selectedUnitUid: s.selectedUnitUid === unitUid ? null : s.selectedUnitUid,
      });
    },

    moveUnitToBoard: (unitUid, targetCoord) => {
      const s = get();
      if (s.mode !== "tournament") return;
      if (s.phase !== "planning") {
        pushToast("준비 단계에서만 전장 배치를 변경할 수 있습니다!", "red");
        return;
      }
      if (s.scoutingPlayerId !== s.humanPlayerId) {
        set({ scoutingPlayerId: s.humanPlayerId });
      }

      const players = s.players.map((p) => ({
        ...p,
        units: p.units.map((u) => ({ ...u })),
      }));
      const human = players.find((p) => p.id === s.humanPlayerId);
      if (!human) return;
      const unit = human.units.find((u) => u.uid === unitUid);
      if (!unit) return;

      const occupant = human.units.find(
        (u) =>
          u.uid !== unitUid &&
          u.boardPos?.row === targetCoord.row &&
          u.boardPos?.col === targetCoord.col,
      );

      if (occupant) {
        // 위치 맞교환(스왑)!
        const prevBoard = unit.boardPos ? { ...unit.boardPos } : null;
        const prevBench = unit.benchSlot;
        unit.boardPos = { ...targetCoord };
        unit.benchSlot = null;
        occupant.boardPos = prevBoard;
        occupant.benchSlot = prevBench;
      } else {
        // 빈 칸으로 이동: 대기석 -> 보드인 경우 최대 팀 규모 체크
        if (unit.boardPos === null) {
          const currentOnBoard = human.units.filter((u) => u.boardPos !== null).length;
          const maxTeam = getMaxTeamSize(human);
          if (currentOnBoard >= maxTeam) {
            pushToast(`최대 팀 규모(${maxTeam}명)를 초과할 수 없습니다! 레벨업을 진행하세요.`, "red");
            return;
          }
        }
        unit.boardPos = { ...targetCoord };
        unit.benchSlot = null;
      }

      set({ players, selectedUnitUid: null });
    },

    moveUnitToBench: (unitUid, targetBenchSlot) => {
      const s = get();
      if (s.mode !== "tournament") return;
      const players = s.players.map((p) => ({
        ...p,
        units: p.units.map((u) => ({ ...u })),
      }));
      const human = players.find((p) => p.id === s.humanPlayerId);
      if (!human) return;
      const unit = human.units.find((u) => u.uid === unitUid);
      if (!unit) return;

      if ((s.phase === "combat" || s.phase === "post_combat") && unit.boardPos !== null) {
        pushToast("전투 중에는 전장 기물을 대기석으로 내릴 수 없습니다!", "red");
        return;
      }

      const slot = targetBenchSlot ?? findFirstEmptyBenchSlot(human.units);
      if (slot === null) {
        pushToast("대기석에 빈자리가 없습니다!", "red");
        return;
      }

      const occupant = human.units.find((u) => u.uid !== unitUid && u.benchSlot === slot);
      if (occupant) {
        occupant.boardPos = unit.boardPos ? { ...unit.boardPos } : null;
        occupant.benchSlot = unit.benchSlot;
      }

      unit.boardPos = null;
      unit.benchSlot = slot;
      set({ players, selectedUnitUid: null });
    },

    quickToggleUnitBoardBench: (unitUid) => {
      const s = get();
      const human = s.players.find((p) => p.id === s.humanPlayerId);
      const unit = human?.units.find((u) => u.uid === unitUid);
      if (!human || !unit) return;
      if (unit.boardPos) {
        s.moveUnitToBench(unitUid);
      } else {
        const def = getChampionDef(unit.defId);
        const spot = findFirstEmptyBoardCoord(human.units, (def?.range ?? 1) <= 2);
        if (spot) s.moveUnitToBoard(unitUid, spot);
      }
    },

    selectUnit: (unitUid) => set({ selectedUnitUid: unitUid }),
    selectItemBench: (index) => set({ selectedItemBenchIndex: index }),

    combineBenchItems: (indexA, indexB) => {
      if (indexA === indexB) return;
      const s = get();
      const players = s.players.map((p) => ({ ...p, itemBench: [...p.itemBench] }));
      const human = players.find((p) => p.id === s.humanPlayerId);
      if (!human) return;
      const idA = human.itemBench[indexA];
      const idB = human.itemBench[indexB];
      if (!idA || !idB) return;
      const crafted = getCraftedItemForComponents(idA, idB);
      if (!crafted) return;

      const hi = Math.max(indexA, indexB);
      const lo = Math.min(indexA, indexB);
      human.itemBench.splice(hi, 1);
      human.itemBench[lo] = crafted.id;
      sfx.craftItem();
      set({ players, selectedItemBenchIndex: null });
      pushToast(`[${crafted.nameKo}] 아이템을 조합했습니다!`, "cyan");
    },

    equipItemOnUnit: (unitUid, itemBenchIndex) => {
      const s = get();
      const players = s.players.map((p) => ({
        ...p,
        units: p.units.map((u) => ({ ...u, items: [...u.items] })),
        itemBench: [...p.itemBench],
      }));
      const human = players.find((p) => p.id === s.humanPlayerId);
      if (!human) return;

      const itemId = human.itemBench[itemBenchIndex];
      const itemDef = itemId ? getItemDef(itemId) : undefined;
      const unit = human.units.find((u) => u.uid === unitUid);
      const unitDef = unit ? getChampionDef(unit.defId) : undefined;
      if (!itemDef || !unit || !unitDef) return;

      // 1) 자석 제거기
      if (itemId === MAGNETIC_REMOVER_ID) {
        if (unit.items.length === 0) {
          pushToast("분리할 장착 아이템이 없습니다.", "red");
          return;
        }
        for (const it of unit.items) pushItemToBench(human, it);
        unit.items = [];
        sfx.craftItem();
        set({ players, selectedItemBenchIndex: null });
        pushToast(`${unitDef.nameKo}의 모든 아이템을 분리했습니다. (자석 제거기는 계속 재사용 가능)`, "cyan");
        return;
      }

      // 2) 재조합기
      if (itemId === REFORGER_ID) {
        if (unit.items.length === 0) {
          pushToast("재조합할 장착 아이템이 없습니다.", "red");
          return;
        }
        human.itemBench.splice(itemBenchIndex, 1);
        unit.items = unit.items.map((oldId) => {
          const oldDef = getItemDef(oldId);
          if (oldDef?.category === "component") {
            return randomPick(getComponentItems(false)).id;
          }
          if (oldDef?.category === "artifact") {
            return randomPick(getArtifactItems()).id;
          }
          if (oldDef?.category === "radiant") {
            return randomPick(getRadiantItems()).id;
          }
          if (oldDef?.category === "emblem") {
            return randomPick(getEmblemItems()).id;
          }
          return randomPick(getCompletedCraftableItems()).id;
        });
        sfx.craftItem();
        set({ players, selectedItemBenchIndex: null });
        pushToast(`${unitDef.nameKo}의 아이템을 재조합했습니다!`, "purple");
        return;
      }

      // 3) 이미 장착된 조합 아이템과 자동 완성 합성
      if (itemDef.category === "component") {
        const compSlot = unit.items.findIndex((eid) => getItemDef(eid)?.category === "component");
        if (compSlot >= 0) {
          const crafted = getCraftedItemForComponents(unit.items[compSlot], itemId);
          if (crafted) {
            // 중복 특성 상징 체크
            if (
              crafted.grantedTraitEn &&
              (unitDef.traitsEn.includes(crafted.grantedTraitEn) ||
                unit.items.some((eid) => getItemDef(eid)?.grantedTraitEn === crafted.grantedTraitEn))
            ) {
              pushToast(`${unitDef.nameKo}은(는) 이미 [${crafted.grantedTraitKo}] 특성을 보유하고 있습니다!`, "red");
              return;
            }
            human.itemBench.splice(itemBenchIndex, 1);
            unit.items[compSlot] = crafted.id;
            sfx.craftItem();
            set({ players, selectedItemBenchIndex: null });
            pushToast(`${unitDef.nameKo}에게 [${crafted.nameKo}] 조합 완료!`, "gold");
            return;
          }
        }
      }

      // 4) 도적의 장갑 단독 장착 규칙
      if (unit.items.includes("DA_ThiefsGloves")) {
        pushToast("도적의 장갑을 장착한 챔피언은 추가 아이템을 장착할 수 없습니다!", "red");
        return;
      }
      if (itemId === "DA_ThiefsGloves" && unit.items.length > 0) {
        pushToast("도적의 장갑은 빈 슬롯(3칸) 챔피언에게만 장착할 수 있습니다!", "red");
        return;
      }

      // 5) 상징 중복 특성 체크
      if (
        itemDef.grantedTraitEn &&
        (unitDef.traitsEn.includes(itemDef.grantedTraitEn) ||
          unit.items.some((eid) => getItemDef(eid)?.grantedTraitEn === itemDef.grantedTraitEn))
      ) {
        pushToast(`${unitDef.nameKo}은(는) 이미 [${itemDef.grantedTraitKo}] 특성을 보유하고 있습니다!`, "red");
        return;
      }

      if (unit.items.length >= 3) {
        pushToast("챔피언당 최대 3개의 아이템만 장착할 수 있습니다!", "red");
        return;
      }

      human.itemBench.splice(itemBenchIndex, 1);
      unit.items.push(itemId);
      sfx.buy();
      set({ players, selectedItemBenchIndex: null });
    },

    collectLootOrb: (orbId) => {
      const s = get();
      const orb = s.lootOrbs.find((o) => o.id === orbId);
      if (!orb) return;
      const players = s.players.map((p) => ({
        ...p,
        units: [...p.units],
        itemBench: [...p.itemBench],
      }));
      const human = players.find((p) => p.id === s.humanPlayerId);
      if (!human) return;

      if (orb.gold) human.gold += orb.gold;
      if (orb.itemIds) {
        for (const itemId of orb.itemIds) pushItemToBench(human, itemId);
      }
      if (orb.unitDefIds) {
        for (const uId of orb.unitDefIds) grantUnitToPlayer(human, uId, 1, true);
      }
      sfx.buy();
      set({
        players,
        lootOrbs: s.lootOrbs.filter((o) => o.id !== orbId),
      });
      pushToast(`전리품 구슬 획득: ${orb.labelKo}`, orb.rarity === "gold" ? "gold" : "cyan");
    },

    chooseAugment: (index) => {
      const s = get();
      if (s.phase !== "augment") return;
      const aug = s.augmentChoices[index];
      if (!aug) return;

      const pool = { ...s.pool };
      const players = s.players.map((p) => ({
        ...p,
        units: [...p.units],
        itemBench: [...p.itemBench],
        augments: [...p.augments],
      }));
      const human = players.find((p) => p.id === s.humanPlayerId);
      if (!human) return;

      applyAugmentImmediateReward(human, aug, pool, true);

      // AI 봇들도 동일 라운드 증강 선택 및 보상 획득
      const augStage = `${s.stage}-${s.round}` as "2-1" | "3-2" | "4-2";
      for (const bot of players) {
        if (bot.isHuman || bot.eliminatedRank !== null) continue;
        const botRoll = rollAugmentChoices(augStage, s.galaxyId, bot.augments, s.augmentTier);
        if (botRoll.choices[0]) {
          applyAugmentImmediateReward(bot, botRoll.choices[0], pool, false);
        }
      }

      sfx.craftItem();
      set({
        players,
        pool,
        phase: "planning",
        phaseTimer: 26,
      });
      pushToast(`증강 [${aug.nameKo}] 선택 완료!`, "purple");
    },

    rerollAugmentSlot: (index) => {
      const s = get();
      if (s.phase !== "augment" || s.augmentRerolled[index]) return;
      const human = s.players.find((p) => p.id === s.humanPlayerId);
      if (!human) return;

      const augStage = `${s.stage}-${s.round}` as "2-1" | "3-2" | "4-2";
      const exclude = [...human.augments, ...s.augmentChoices.map((c) => c.id)];
      const fresh = rollAugmentChoices(augStage, s.galaxyId, exclude, s.augmentTier);
      if (!fresh.choices[0]) return;

      const nextChoices = [...s.augmentChoices];
      nextChoices[index] = fresh.choices[0];
      const nextFlags: [boolean, boolean, boolean] = [...s.augmentRerolled];
      nextFlags[index] = true;
      sfx.reroll();
      set({ augmentChoices: nextChoices, augmentRerolled: nextFlags });
    },

    pickCarouselEntry: (entryId) => {
      const s = get();
      if (s.phase !== "carousel" || !s.carouselCanHumanPick) return;
      const entry = s.carouselEntries.find((e) => e.id === entryId && !e.pickedByPlayerId);
      if (!entry) return;

      const players = s.players.map((p) => ({
        ...p,
        units: [...p.units],
        itemBench: [...p.itemBench],
      }));
      const human = players.find((p) => p.id === s.humanPlayerId);
      if (!human) return;

      const created = grantUnitToPlayer(human, entry.unitDefId, 1, true);
      if (created && created.items.length < 3) {
        // 만약 합성되지 않은 신규 유닛이면 아이템 장착, 이미 합성되었으면 대기석으로 안전 지급
        const stillExists = human.units.find((u) => u.uid === created.uid);
        if (stillExists && stillExists.items.length < 3) {
          stillExists.items.push(entry.itemId);
        } else {
          pushItemToBench(human, entry.itemId);
        }
      } else {
        pushItemToBench(human, entry.itemId);
      }

      const updatedEntries = s.carouselEntries.map((e) =>
        e.id === entry.id ? { ...e, pickedByPlayerId: human.id } : e,
      );

      // 아직 선택하지 않은 상위 체력 AI 봇들도 남은 초밥 기물을 하나씩 획득
      const remainingEntries = updatedEntries.filter((e) => !e.pickedByPlayerId);
      for (const bot of players) {
        if (bot.isHuman || bot.eliminatedRank !== null) continue;
        const alreadyPicked = updatedEntries.some((e) => e.pickedByPlayerId === bot.id);
        if (!alreadyPicked && remainingEntries.length > 0) {
          const pick = remainingEntries.shift()!;
          pick.pickedByPlayerId = bot.id;
          grantUnitToPlayer(bot, pick.unitDefId, 1, false);
          pushItemToBench(bot, pick.itemId);
        }
      }

      const champName = getChampionDef(entry.unitDefId)?.nameKo ?? "";
      const itemName = getItemDef(entry.itemId)?.nameKo ?? "";
      sfx.craftItem();
      pushToast(`공동 선택 획득: ${champName} + [${itemName}]`, "gold");

      // 초밥집 완료 후 다음 라운드(X-5) 준비 단계로 전환
      const pool = { ...s.pool };
      const nextRound = 5;
      for (const p of players) {
        grantEndOfRoundEconomy(p, s.stage, 4, false, s.galaxyId);
      }
      for (const b of players) {
        if (!b.isHuman && b.eliminatedRank === null) {
          runAiBotPlanningTurn(b, s.stage, nextRound, s.galaxyId, pool);
        }
      }
      const nextShop = s.shopLocked ? s.shop : rollHumanShop(human.level, pool, s.shop);

      set({
        players,
        pool,
        shop: nextShop,
        round: nextRound,
        phase: "planning",
        phaseTimer: 26,
        carouselEntries: updatedEntries,
        carouselCanHumanPick: false,
      });
    },

    startCombatNow: () => {
      const s = get();
      if (s.mode !== "tournament" || s.phase !== "planning") return;

      const players = s.players.map((p) => ({
        ...p,
        units: p.units.map((u) => ({ ...u, items: [...u.items] })),
        itemBench: [...p.itemBench],
      }));
      const human = players.find((p) => p.id === s.humanPlayerId);
      if (!human) return;

      // 미수령 구슬 자동 수령
      for (const orb of s.lootOrbs) {
        if (orb.gold) human.gold += orb.gold;
        if (orb.itemIds) {
          for (const it of orb.itemIds) pushItemToBench(human, it);
        }
      }

      // 실제 TFT 규칙: 준비 시간 종료 시 보드 인원이 최대 팀 규모보다 적고 대기석에 기물이 있으면 자동 투입!
      const maxTeam = getMaxTeamSize(human);
      let onBoardCount = human.units.filter((u) => u.boardPos !== null).length;
      if (onBoardCount < maxTeam) {
        const benchUnits = human.units
          .filter((u) => u.benchSlot !== null)
          .sort((a, b) => (a.benchSlot ?? 0) - (b.benchSlot ?? 0));
        for (const bu of benchUnits) {
          if (onBoardCount >= maxTeam) break;
          const def = getChampionDef(bu.defId);
          const spot = findFirstEmptyBoardCoord(human.units, (def?.range ?? 1) <= 2);
          if (spot) {
            bu.boardPos = spot;
            bu.benchSlot = null;
            onBoardCount++;
          }
        }
      }

      const rk = getRoundKind(s.stage, s.round);
      const allyBoard = human.units.filter((u) => u.boardPos !== null);

      if (rk === "pve") {
        const wave = spawnAuthenticPveWave(
          s.stage,
          s.round,
          s.galaxyId === "galaxy-scuttle-party",
        );

        const rt = createCombatRuntime({
          allyBoardUnits: allyBoard,
          enemyBoardUnits: wave.units,
          allyAugments: human.augments,
          opponentId: "pve",
          opponentName: wave.titleKo,
          stage: s.stage,
          isPve: true,
        });

        set({
          players,
          scoutingPlayerId: s.humanPlayerId,
          phase: "combat",
          phaseTimer: 48,
          currentOpponentId: "pve",
          lootOrbs: [],
          combat: rt,
          selectedUnitUid: null,
        });
        return;
      }

      // PvP 매칭: 생존한 AI 봇 중 직전 상대가 아닌 봇 선택
      const aliveBots = players.filter((p) => !p.isHuman && p.eliminatedRank === null);
      const nonRepeat = aliveBots.filter((b) => b.id !== s.lastOpponentId);
      const opponent = randomPick(nonRepeat.length > 0 ? nonRepeat : aliveBots);

      if (!opponent) {
        set({ phase: "gameover" });
        return;
      }

      const enemyBoard = opponent.units.filter((u) => u.boardPos !== null);
      const rt = createCombatRuntime({
        allyBoardUnits: allyBoard,
        enemyBoardUnits: enemyBoard,
        allyAugments: human.augments,
        enemyAugments: opponent.augments,
        opponentId: opponent.id,
        opponentName: `${opponent.avatarEmoji} ${opponent.name}`,
        stage: s.stage,
        isPve: false,
      });

      set({
        players,
        scoutingPlayerId: s.humanPlayerId,
        phase: "combat",
        phaseTimer: 48,
        currentOpponentId: opponent.id,
        lastOpponentId: opponent.id,
        lootOrbs: [],
        combat: rt,
        selectedUnitUid: null,
      });
    },

    tickLoop: (dtSeconds) => {
      const s = get();
      const dt = Math.min(0.1, Math.max(0.001, dtSeconds));

      // 샌드박스 전투 루프
      if (s.mode === "sandbox") {
        if (s.combat && !s.combat.finished) {
          const steps = s.combatSpeed;
          for (let i = 0; i < steps; i++) {
            stepCombat(s.combat, dt);
            if (s.combat.finished) break;
          }
          set({ combatTickVersion: s.combatTickVersion + 1 });
        }
        return;
      }

      if (s.phase === "lobby" || s.phase === "gameover" || s.phase === "augment") return;

      // 초밥집 회전 애니메이션 & 역순 선택 타이머
      if (s.phase === "carousel") {
        const nextAngle = (s.carouselAngle + dt * 0.72) % (Math.PI * 2);
        let pickTimer = s.carouselPickTimer - dt;
        let canPick = s.carouselCanHumanPick;

        if (!canPick && pickTimer <= 0) {
          canPick = true;
          pickTimer = 14;
        } else if (canPick && pickTimer <= 0) {
          // 시간 초과 시 남은 기물 중 첫 번째 자동 선택
          const avail = s.carouselEntries.find((e) => !e.pickedByPlayerId);
          if (avail) {
            s.pickCarouselEntry(avail.id);
            return;
          }
        }

        set({
          carouselAngle: nextAngle,
          carouselEntries: s.carouselEntries.map((e, i) => ({
            ...e,
            angleRad: (i / s.carouselEntries.length) * Math.PI * 2 + nextAngle,
          })),
          carouselCanHumanPick: canPick,
          carouselPickTimer: pickTimer,
        });
        return;
      }

      // 준비 단계 카운트다운
      if (s.phase === "planning") {
        const nextTimer = s.phaseTimer - dt;
        if (nextTimer <= 0) {
          s.startCombatNow();
        } else {
          set({ phaseTimer: nextTimer });
        }
        return;
      }

      // 전투 진행 중
      if (s.phase === "combat" && s.combat) {
        const steps = s.combatSpeed;
        for (let i = 0; i < steps; i++) {
          stepCombat(s.combat, dt);
          if (s.combat.finished) break;
        }

        if (!s.combat.finished) {
          set({ combatTickVersion: s.combatTickVersion + 1 });
          return;
        }

        // 전투 종료! 승패·피해량·AI 대 AI 매치·탈락 처리
        const rt = s.combat;
        const players = s.players.map((p) => ({
          ...p,
          units: [...p.units],
          itemBench: [...p.itemBench],
        }));
        const pool = { ...s.pool };
        const human = players.find((p) => p.id === s.humanPlayerId)!;
        const baseStageDmg = STAGE_BASE_DAMAGE[s.stage] ?? 12;

        let newOrbs: LootOrb[] = [];

        if (rt.isPve) {
          if (rt.winner === "ally") {
            sfx.victory();
            newOrbs = generatePveLootOrbs(s.stage, s.round, s.galaxyId);
          } else {
            sfx.defeat();
            const survEnemies = rt.internalUnits.filter((u) => u.alive && u.team === "enemy").length;
            human.hp = Math.max(0, human.hp - (2 + survEnemies * 2));
            newOrbs = generatePveLootOrbs(s.stage, s.round, s.galaxyId).slice(0, 1);
          }
          // AI 봇들도 크립 라운드 전리품 획득
          const comps = getComponentItems(s.stage >= 3);
          for (const b of players) {
            if (!b.isHuman && b.eliminatedRank === null) {
              pushItemToBench(b, randomPick(comps).id);
              if (s.stage >= 2) pushItemToBench(b, randomPick(comps).id);
              b.gold += 3;
            }
          }
        } else {
          // 인간 vs 현재 상대 봇 결과 반영
          const opp = players.find((p) => p.id === rt.opponentId);
          if (rt.winner === "ally") {
            sfx.victory();
            human.gold += 1; // PvP 승리 즉시 +1 골드!
            human.streak = human.streak > 0 ? human.streak + 1 : 1;
            const survAllies = rt.internalUnits.filter((u) => u.alive && u.team === "ally").length;
            const dmg = baseStageDmg + survAllies * 2;
            if (opp) {
              opp.hp = Math.max(0, opp.hp - dmg);
              opp.streak = opp.streak < 0 ? opp.streak - 1 : -1;
            }
            pushToast(`전투 승리! (${opp?.name ?? "상대"}에게 -${dmg} 피해, +1 골드)`, "green");
          } else if (rt.winner === "enemy") {
            sfx.defeat();
            human.streak = human.streak < 0 ? human.streak - 1 : -1;
            const survEnemies = rt.internalUnits.filter((u) => u.alive && u.team === "enemy").length;
            const dmg = baseStageDmg + survEnemies * 2;
            human.hp = Math.max(0, human.hp - dmg);
            if (opp) {
              opp.gold += 1;
              opp.streak = opp.streak > 0 ? opp.streak + 1 : 1;
            }
            pushToast(`전투 패배 (-${dmg} 체력 피해)`, "red");
          } else {
            // 시간 초과 무승부: 양측 모두 스테이지 기본 피해
            human.hp = Math.max(0, human.hp - baseStageDmg);
            if (opp) opp.hp = Math.max(0, opp.hp - baseStageDmg);
          }

          // 일류 비트 골드 드롭, 전리품 증강 & HEARTSTEEL 하트 적립
          const allyKills = rt.internalUnits
            .filter((u) => u.team === "ally")
            .reduce((acc, u) => acc + u.kills, 0);
          const totalKillGoldChance =
            rt.allyMods.illbeatsGoldChance +
            evaluateAugmentCombatRules(human.augments).killGoldChance;
          if (totalKillGoldChance > 0 && allyKills > 0) {
            let bonusG = 0;
            for (let k = 0; k < allyKills; k++) {
              if (Math.random() < totalKillGoldChance) bonusG++;
            }
            if (bonusG > 0) {
              human.gold += Math.min(4, bonusG);
              pushToast(`전투 전리품 처치 보너스 +${Math.min(4, bonusG)} 골드!`, "gold");
            }
          }
          if (rt.allyMods.heartsteelMultiplier > 0) {
            const baseHearts = allyKills * 4 + (rt.winner === "enemy" ? 22 : 8);
            const gainedHearts = Math.round(baseHearts * rt.allyMods.heartsteelMultiplier);
            human.heartsteelHearts += gainedHearts;
            if (human.heartsteelHearts >= 80) {
              const cashGold = Math.round(human.heartsteelHearts * 0.12);
              human.heartsteelHearts = 0;
              human.gold += cashGold;
              pushItemToBench(human, randomPick(getComponentItems(true)).id);
              pushToast(`HEARTSTEEL 박스 정산! +${cashGold} 골드 & 조합 아이템 획득!`, "purple");
            }
          }

          // 나머지 생존 AI 봇들끼리 실제 헤드리스 전투 시뮬레이션 매칭!
          const otherBots = players.filter(
            (p) => !p.isHuman && p.id !== rt.opponentId && p.eliminatedRank === null,
          );
          for (let i = 0; i < otherBots.length; i += 2) {
            const botA = otherBots[i];
            const botB = otherBots[i + 1];
            if (!botB) {
              // 홀수 생존 시 유령(Ghost) 상대전
              const ghost = opp ?? human;
              const sim = simulateHeadlessCombat(
                botA.units.filter((u) => u.boardPos !== null),
                ghost.units.filter((u) => u.boardPos !== null),
                s.stage,
                botA.augments,
                ghost.augments,
              );
              if (sim.winner === "ally") {
                botA.gold += 1;
                botA.streak = botA.streak > 0 ? botA.streak + 1 : 1;
              } else if (sim.winner === "enemy") {
                botA.streak = botA.streak < 0 ? botA.streak - 1 : -1;
                botA.hp = Math.max(0, botA.hp - (baseStageDmg + sim.survivingWinners * 2));
              }
              continue;
            }
            const sim = simulateHeadlessCombat(
              botA.units.filter((u) => u.boardPos !== null),
              botB.units.filter((u) => u.boardPos !== null),
              s.stage,
              botA.augments,
              botB.augments,
            );
            if (sim.winner === "ally") {
              botA.gold += 1;
              botA.streak = botA.streak > 0 ? botA.streak + 1 : 1;
              botB.streak = botB.streak < 0 ? botB.streak - 1 : -1;
              botB.hp = Math.max(0, botB.hp - (baseStageDmg + sim.survivingWinners * 2));
            } else if (sim.winner === "enemy") {
              botB.gold += 1;
              botB.streak = botB.streak > 0 ? botB.streak + 1 : 1;
              botA.streak = botA.streak < 0 ? botA.streak - 1 : -1;
              botA.hp = Math.max(0, botA.hp - (baseStageDmg + sim.survivingWinners * 2));
            }
          }
        }

        // 탈락자 순위 확정 및 보유 기물 상점 풀 반환
        const newlyDead = players
          .filter((p) => p.eliminatedRank === null && p.hp <= 0)
          .sort((a, b) => a.hp - b.hp);

        for (const dead of newlyDead) {
          const aliveCountBefore = players.filter((p) => p.eliminatedRank === null).length;
          dead.eliminatedRank = aliveCountBefore;
          for (const u of dead.units) {
            returnUnitCopiesToPool(u, pool);
          }
          dead.units = [];
          if (!dead.isHuman) {
            pushToast(`${dead.avatarEmoji} ${dead.name} 탈락! (${dead.eliminatedRank}위)`, "cyan");
          }
        }

        // 인간 플레이어 탈락 또는 최후의 1인 우승 판정
        const remainingAlive = players.filter((p) => p.eliminatedRank === null);
        if (human.eliminatedRank !== null) {
          set({
            players,
            pool,
            phase: "gameover",
            lootOrbs: [],
            combatTickVersion: s.combatTickVersion + 1,
          });
          return;
        }
        if (remainingAlive.length <= 1 && remainingAlive[0]?.isHuman) {
          human.eliminatedRank = 1;
          sfx.starUp(3);
          set({
            players,
            pool,
            phase: "gameover",
            lootOrbs: [],
            combatTickVersion: s.combatTickVersion + 1,
          });
          return;
        }

        set({
          players,
          pool,
          lootOrbs: newOrbs,
          phase: "post_combat",
          phaseTimer: 2.2,
          combatTickVersion: s.combatTickVersion + 1,
        });
        return;
      }

      // 전투 직후 2.2초 브리핑 후 다음 스테이지/라운드로 전환
      if (s.phase === "post_combat") {
        const nextTimer = s.phaseTimer - dt;
        if (nextTimer > 0) {
          set({ phaseTimer: nextTimer });
          return;
        }

        let nextStage = s.stage;
        let nextRound = s.round + 1;
        if (s.stage === 1 && nextRound > 4) {
          nextStage = 2;
          nextRound = 1;
        } else if (s.stage >= 2 && nextRound > 7) {
          nextStage = s.stage + 1;
          nextRound = 1;
        }

        const isFirstOfStage = nextRound === 1 && nextStage >= 2;
        const players = s.players.map((p) => ({
          ...p,
          units: [...p.units],
          itemBench: [...p.itemBench],
          augments: [...p.augments],
        }));
        const pool = { ...s.pool };
        const human = players.find((p) => p.id === s.humanPlayerId)!;

        // 라운드 종료 이자·골드·XP 정산
        for (const p of players) {
          grantEndOfRoundEconomy(p, s.stage, s.round, isFirstOfStage, s.galaxyId, pool);
        }

        // AI 봇 다음 라운드 준비 운영
        for (const b of players) {
          if (!b.isHuman && b.eliminatedRank === null) {
            runAiBotPlanningTurn(b, nextStage, nextRound, s.galaxyId, pool);
          }
        }

        const nextShop = s.shopLocked ? s.shop : rollHumanShop(human.level, pool, s.shop);
        const nextShopLocked = false;

        // X-4 공동 선택 초밥집 라운드 진입!
        if (nextStage >= 2 && nextRound === 4) {
          const entries = buildCarouselEntries(nextStage);
          // 체력이 인간보다 낮은 AI 봇들이 먼저 1~2개 집어가도록 현실적인 역순 픽 구현!
          const lowerHpBots = players
            .filter((p) => !p.isHuman && p.eliminatedRank === null && p.hp < human.hp)
            .sort((a, b) => a.hp - b.hp)
            .slice(0, 4);

          for (const bot of lowerHpBots) {
            const avail = entries.find((e) => !e.pickedByPlayerId);
            if (avail) {
              avail.pickedByPlayerId = bot.id;
              grantUnitToPlayer(bot, avail.unitDefId, 1, false);
              pushItemToBench(bot, avail.itemId);
            }
          }

          set({
            players,
            pool,
            shop: nextShop,
            shopLocked: nextShopLocked,
            stage: nextStage,
            round: nextRound,
            phase: "carousel",
            carouselEntries: entries,
            carouselAngle: 0,
            carouselCanHumanPick: lowerHpBots.length === 0,
            carouselPickTimer: lowerHpBots.length === 0 ? 14 : 1.6,
            combat: null,
          });
          pushToast(`스테이지 ${nextStage}-4 공동 선택(초밥집)이 시작됩니다!`, "gold");
          return;
        }

        // 2-1 / 3-2 / 4-2 마법공학 증강 선택 라운드 진입!
        const stageKey = `${nextStage}-${nextRound}`;
        if (stageKey === "2-1" || stageKey === "3-2" || stageKey === "4-2") {
          const rolled = rollAugmentChoices(
            stageKey,
            s.galaxyId,
            human.augments,
          );
          set({
            players,
            pool,
            shop: nextShop,
            shopLocked: nextShopLocked,
            stage: nextStage,
            round: nextRound,
            phase: "augment",
            augmentTier: rolled.tier,
            augmentChoices: rolled.choices,
            augmentRerolled: [false, false, false],
            combat: null,
          });
          return;
        }

        set({
          players,
          pool,
          shop: nextShop,
          shopLocked: nextShopLocked,
          stage: nextStage,
          round: nextRound,
          phase: "planning",
          phaseTimer: 26,
          combat: null,
        });
      }
    },

    // ================== 샌드박스 모드 전용 액션 ==================
    sandboxSpawnUnit: (team, defId, star = 2) => {
      const s = get();
      const key = team === "ally" ? "sandboxAllyUnits" : "sandboxEnemyUnits";
      const list = s[key].map((u) => ({ ...u, items: [...u.items] }));
      const def = getChampionDef(defId);
      const spot = findFirstEmptyBoardCoord(list, (def?.range ?? 1) <= 2);
      if (!spot) {
        pushToast("해당 진영의 4×7 전장이 가득 찼습니다!", "red");
        return;
      }
      list.push({
        uid: makeUid("sb"),
        defId,
        star,
        items: [],
        boardPos: spot,
        benchSlot: null,
      });
      sfx.buy();
      set({ [key]: list, combat: null } as Partial<GameStoreState>);
    },

    sandboxMoveUnit: (team, unitUid, pos) => {
      const s = get();
      const key = team === "ally" ? "sandboxAllyUnits" : "sandboxEnemyUnits";
      const list = s[key].map((u) => ({ ...u }));
      const unit = list.find((u) => u.uid === unitUid);
      if (!unit) return;
      const occupant = list.find(
        (u) => u.uid !== unitUid && u.boardPos?.row === pos.row && u.boardPos?.col === pos.col,
      );
      if (occupant) {
        occupant.boardPos = unit.boardPos ? { ...unit.boardPos } : null;
      }
      unit.boardPos = { ...pos };
      set({ [key]: list, combat: null, selectedUnitUid: unitUid } as Partial<GameStoreState>);
    },

    sandboxRemoveUnit: (team, unitUid) => {
      const s = get();
      const key = team === "ally" ? "sandboxAllyUnits" : "sandboxEnemyUnits";
      set({
        [key]: s[key].filter((u) => u.uid !== unitUid),
        combat: null,
        selectedUnitUid: s.selectedUnitUid === unitUid ? null : s.selectedUnitUid,
      } as Partial<GameStoreState>);
      sfx.sell();
    },

    sandboxSetUnitStar: (team, unitUid, star) => {
      const s = get();
      const key = team === "ally" ? "sandboxAllyUnits" : "sandboxEnemyUnits";
      const list = s[key].map((u) => (u.uid === unitUid ? { ...u, star } : u));
      if (star === 2 || star === 3) sfx.starUp(star);
      set({ [key]: list, combat: null } as Partial<GameStoreState>);
    },

    sandboxEquipItemDirect: (team, unitUid, itemId) => {
      const s = get();
      const key = team === "ally" ? "sandboxAllyUnits" : "sandboxEnemyUnits";
      const list = s[key].map((u) => ({ ...u, items: [...u.items] }));
      const unit = list.find((u) => u.uid === unitUid);
      if (!unit) return;
      if (unit.items.length >= 3) {
        unit.items.shift();
      }
      unit.items.push(itemId);
      sfx.craftItem();
      set({ [key]: list, combat: null } as Partial<GameStoreState>);
    },

    sandboxClearUnitItems: (team, unitUid) => {
      const s = get();
      const key = team === "ally" ? "sandboxAllyUnits" : "sandboxEnemyUnits";
      const list = s[key].map((u) => (u.uid === unitUid ? { ...u, items: [] } : u));
      set({ [key]: list, combat: null } as Partial<GameStoreState>);
    },

    sandboxLoadMetaPreset: (team, compSlug) => {
      const comp = getMetaCompBySlug(compSlug);
      if (!comp) return;
      const units = instantiateMetaCompPreset(comp);
      const key = team === "ally" ? "sandboxAllyUnits" : "sandboxEnemyUnits";
      sfx.levelUp();
      set({ [key]: units, combat: null, selectedUnitUid: null } as Partial<GameStoreState>);
      pushToast(
        `${team === "ally" ? "아군" : "적군"} 진영에 [${comp.nameKo}] 메타 덱 로드 완료!`,
        team === "ally" ? "cyan" : "purple",
      );
    },

    sandboxClearTeam: (team) => {
      const key = team === "ally" ? "sandboxAllyUnits" : "sandboxEnemyUnits";
      set({ [key]: [], combat: null, selectedUnitUid: null } as Partial<GameStoreState>);
    },

    sandboxStartBattle: () => {
      const s = get();
      if (s.sandboxAllyUnits.length === 0 || s.sandboxEnemyUnits.length === 0) {
        pushToast("아군과 적군 진영에 각각 최소 1기 이상의 기물을 배치해 주세요!", "red");
        return;
      }
      const rt = createCombatRuntime({
        allyBoardUnits: s.sandboxAllyUnits,
        enemyBoardUnits: s.sandboxEnemyUnits,
        opponentId: "sandbox_enemy",
        opponentName: "샌드박스 대항군",
        stage: 4,
        isPve: false,
      });
      set({ combat: rt, combatTickVersion: s.combatTickVersion + 1 });
    },

    sandboxStopBattle: () => {
      set({ combat: null });
    },
  };
});
