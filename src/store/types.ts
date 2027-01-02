import type { StoreApi } from "zustand";
import type { CombatRuntime } from "@/game/combat";
import type { NoticeTone } from "@/game/match/context";
import type { Fight } from "@/game/match/flow";
import type { ShopSlot } from "@/game/match/shop";
import type {
  AppMode, AugmentDef, AugmentTier, BoardCoord, CameraViewMode, CarouselEntry, GamePhase, LootOrb, OwnedUnit,
  PlayerState, StarLevel,
} from "@/game/types";

export type { ShopSlot } from "@/game/match/shop";

export interface ToastNotice {
  id: string;
  text: string;
  tone: NoticeTone;
}

export interface ArenaPairingBinding {
  runtimeId: string;
  /** "ally": 아래쪽(홈), "enemy": 위쪽. 화면에서는 180도 돌려 늘 자기 쪽이 아래에 보인다 */
  perspective: "ally" | "enemy";
  opponentId: string;
  opponentName: string;
  isHome: boolean;
  isGhost: boolean;
  isPve: boolean;
}

/** 되돌리기 어려운 일을 하기 전에 묻는 창 */
export interface ConfirmRequest {
  title: string;
  text: string;
  okLabel: string;
  danger?: boolean;
  onOk: () => void;
}

/** 샌드박스에 다녀오는 동안 멈춰 두는 경기 화면 */
export interface ParkedMatch {
  mode: Exclude<AppMode, "sandbox">;
  cameraView: CameraViewMode;
  combat: CombatRuntime | null;
  combatPerspective: "ally" | "enemy";
}

/** 일류 비트 믹서의 네 눈금 */
export interface BeatMix {
  mixAd: number;
  mixAp: number;
  mixHp: number;
  mixGold: number;
}

export interface MatchSlice {
  phase: GamePhase;
  galaxyId: string;
  stage: number;
  round: number;
  /** 화면에 보이는 남은 시간(초). 정수로만 바뀐다 */
  phaseTimer: number;
  players: PlayerState[];
  humanPlayerId: string;
  scoutingPlayerId: string;
  currentOpponentId: string | null;
  /** 사람마다 바로 전에 만난 상대 */
  lastOpponents: Record<string, string>;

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
  /** 지금 화면에 보이는 전투 */
  combat: CombatRuntime | null;
  combatPerspective: "ally" | "enemy";
  fights: Fight[];
  activeCombats: Record<string, CombatRuntime>;
  playerCombats: Record<string, ArenaPairingBinding>;
  combatTickVersion: number;

  startNewTournament: (galaxyId?: string) => void;
  startAiSpectateMatch: (galaxyId?: string) => void;
  returnToLobby: () => void;
  /** 저장해 둔 경기를 이어서 한다 */
  resumeSavedMatch: () => void;
  scoutPlayer: (playerId: string) => void;
  startCombatNow: () => void;
  tickLoop: (dtSeconds: number) => void;
  /** 오류로 넘어가지 못하는 라운드를 건너뛴다. 승패와 체력은 그대로 둔다 */
  skipRound: () => void;

  chooseAugment: (index: number) => void;
  rerollAugmentSlot: (index: number) => void;
  pickCarouselEntry: (entryId: string) => void;
}

export interface PlayerActionSlice {
  selectedUnitUid: string | null;
  selectedItemBenchIndex: number | null;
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
  /** 모루·제안 창에서 하나를 고른다 */
  resolvePendingChoice: (choiceId: string, index: number) => void;
  /** True Damage 앨범의 A면·B면 */
  setAlbumSide: (sideB: boolean) => void;
  /** 일류 비트 믹서. null 이면 자동 */
  setBeatMix: (mix: BeatMix | null) => void;
  /** 소나가 참여할 밴드(0: 자동) */
  setProducerBand: (index: number) => void;
}

export interface SandboxSlice {
  sandboxAllyUnits: OwnedUnit[];
  sandboxEnemyUnits: OwnedUnit[];
  parkedMatch: ParkedMatch | null;
  setMode: (mode: AppMode) => void;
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

export interface LeagueSlice {
  /** 학습 기록이 바뀔 때마다 1씩 오른다 */
  leagueRevision: number;
  training: { done: number; total: number } | null;
  trainLeagueBatch: (matchCount: number) => Promise<void>;
  resetLearningLeague: () => void;
  importLearningLeague: (jsonText: string) => void;
}

export interface UiSlice {
  mode: AppMode;
  cameraView: CameraViewMode;
  combatSpeed: 1 | 2 | 4 | 8;
  muted: boolean;
  autoNextMatch: boolean;
  autoNextTimer: number;
  aiLabOpen: boolean;
  mobileModalOpen: boolean;
  rosterModalOpen: boolean;
  toasts: ToastNotice[];
  confirm: ConfirmRequest | null;
  /** 보상 고르기 창을 잠시 접어 둔 상태 */
  choicesHidden: boolean;
  /** 시작 화면에서 고른 은하계 ("random" 이면 무작위) */
  lobbyGalaxyId: string;
  /** 게임 진행이 오류로 멈췄을 때의 내용 */
  loopError: string | null;

  setCameraView: (view: CameraViewMode) => void;
  setAiLabOpen: (open: boolean) => void;
  setMobileModalOpen: (open: boolean) => void;
  setRosterModalOpen: (open: boolean) => void;
  setAutoNextMatch: (enabled: boolean) => void;
  setCombatSpeed: (speed: 1 | 2 | 4 | 8) => void;
  toggleMute: () => void;
  askConfirm: (request: ConfirmRequest) => void;
  closeConfirm: () => void;
  setChoicesHidden: (hidden: boolean) => void;
  setLobbyGalaxy: (galaxyId: string) => void;
  setLoopError: (message: string | null) => void;
}

export type GameStoreState = MatchSlice & PlayerActionSlice & SandboxSlice & LeagueSlice & UiSlice;

export type SetState = StoreApi<GameStoreState>["setState"];
export type GetState = StoreApi<GameStoreState>["getState"];
