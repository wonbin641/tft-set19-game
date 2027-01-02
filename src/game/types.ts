export type UnitCost = 1 | 2 | 3 | 4 | 5 | 7;
export type StarLevel = 1 | 2 | 3;
export type UnitRole = "tank" | "fighter" | "assassin" | "marksman" | "caster" | "support";
export type DamageType = "physical" | "magic" | "true";

export type SkillPattern =
  | "single_burst"
  | "aoe_circle"
  | "multi_missile"
  | "line_wave"
  | "shield_slam"
  | "heal_nova"
  | "assassin_leap"
  | "execute_reset"
  | "frenzy_buff"
  | "global_requiem"
  | "chain_lightning"
  | "ricochet_barrage";

export interface ChampionSkillSpec {
  nameKo: string;
  descKo: string;
  pattern: SkillPattern;
  damageType: DamageType;
  /** 1성, 2성, 3성 주 수치(피해량 또는 보호막량) */
  baseValue: [number, number, number];
  /** 보조 수치(보호막, 체력 회복, 추가 타수 등) */
  secondaryValue?: [number, number, number];
  /** 공격력(AD) 계수 (기본 0) */
  adRatio?: number;
  /** 주문력(AP/100) 배율 적용 여부 (기본 true) */
  scalesWithAp?: boolean;
  /** 효과 반경 (육각형 칸 거리) */
  radius?: number;
  /** 타격 대상 수 */
  targets?: number;
  /** 기절/빙결 지속 시간(초) */
  ccDuration?: number;
  /** 이펙트 대표 색상 */
  color: string;
}

export interface ChampionDef {
  id: string;
  nameEn: string;
  nameKo: string;
  cost: UnitCost;
  traitsEn: string[];
  traitIds: string[];
  traitsKo: string[];
  iconUrl: string;
  role: UnitRole;
  /** 세트 19 공식 역할군 명칭 (예: 마법 캐스터, 물리 원거리 딜러, 마법 탱커) */
  officialRoleKo?: string;
  /** 1성 기준 기본 능력치 및 [1★, 2★, 3★] 공식 수치 배열 */
  hp: number;
  hpByStar?: [number, number, number];
  ad: number;
  adByStar?: [number, number, number];
  armor: number;
  mr: number;
  attackSpeed: number;
  critChance: number;
  critDamage: number;
  range: number;
  startMana: number;
  maxMana: number;
  /** 세트 19 역할군 공식 마나·패시브 규칙 */
  manaPerAttack?: number;
  passiveManaRegen?: number;
  isTankManaOnHit?: boolean;
  isFighterStageAs?: boolean;
  isAssassinOffTargetDr?: boolean;
  noMana?: boolean;
  isAttackStackMana?: boolean;
  isTimerMana?: boolean;
  noBasicAttack?: boolean;
  castSeconds?: number;
  accentColor: string;
  skill: ChampionSkillSpec;
}

export type ItemCategory = "component" | "item" | "emblem" | "tactician" | "artifact" | "radiant" | "consumable";

export interface ItemStatsBonus {
  hp?: number;
  hpPct?: number;
  adPct?: number;
  ap?: number;
  armor?: number;
  mr?: number;
  attackSpeedPct?: number;
  critChance?: number;
  critDamage?: number;
  startingMana?: number;
  omnivamp?: number;
  damageAmp?: number;
  damageReduction?: number;
  rangeBonus?: number;
  teamSizeBonus?: number;
  /** 초당 마나 재생 */
  manaRegen?: number;
  /** 주는 체력 회복·보호막 증가(%) */
  healShieldPower?: number;
}

export interface ItemDef {
  id: string;
  nameEn: string;
  nameKo: string;
  category: ItemCategory;
  iconUrl: string;
  components?: [string, string];
  grantedTraitEn?: string;
  grantedTraitKo?: string;
  radiantBaseId?: string;
  /** 증강으로만 얻는 아이템(모루·초밥집에 나오지 않음) */
  augmentOnly?: boolean;
  stats: ItemStatsBonus;
  descKo: string;
  color: string;
  shortTag: string;
}

export type TraitTierLevel = "inactive" | "bronze" | "silver" | "gold" | "prismatic" | "unique";

export interface ActiveTraitSummary {
  id: string;
  nameEn: string;
  nameKo: string;
  count: number;
  breakpoints: number[];
  activeBreakpoint: number;
  tier: TraitTierLevel;
  descKo: string;
  /** 세트 19 콜라보 매칭 세트 정보 */
  collabMatch?: {
    groupId: number;
    matchedMembersKo: string[];
    fullMembersKo: string[];
  };
}

/** 플레이어 개인 보드 좌표: row 0(전열) ~ 3(후열), col 0 ~ 6 */
export interface BoardCoord {
  row: number;
  col: number;
}

/** 8x7 전체 전투 전장 좌표: row 0~3(적군), row 4~7(아군), col 0~6 */
export interface ArenaHex {
  row: number;
  col: number;
}

export interface OwnedUnit {
  uid: string;
  defId: string;
  star: StarLevel;
  items: string[];
  /** 보드에 배치된 경우 row 0..3, col 0..6 / 대기석인 경우 null */
  boardPos: BoardCoord | null;
  /** 대기석 슬롯 0..8 / 보드인 경우 null */
  benchSlot: number | null;
  /** 전투가 끝나도 남는 영구 성장치 (예: ap, adPct, hp, viegoSwords) */
  growth?: Record<string, number>;
  /** 훈련 봇·즈롯 생물처럼 챔피언이 아닌 기물 */
  isDummy?: boolean;
}

export type AugmentTier = "silver" | "gold" | "prismatic";

export interface AugmentDef {
  id: string;
  nameEn: string;
  nameKo: string;
  tier: AugmentTier;
  stages: ("2-1" | "3-2" | "4-2")[];
  descKo: string;
  effectKind:
    | "econ_gold"
    | "econ_xp"
    | "free_rerolls"
    | "combat_stats"
    | "item_grant"
    | "artifact_grant"
    | "radiant_grant"
    | "trait_crown"
    | "team_size"
    | "tactician_heal"
    | "prismatic_tour";
  grantedTraitEn?: string;
  grantedEmblemId?: string;
}

export interface GalaxyDef {
  id: string;
  nameEn: string;
  nameKo: string;
  descKo: string;
  adviceKo: string;
}

export interface LootOrb {
  id: string;
  rarity: "gray" | "blue" | "gold" | "prismatic";
  arenaRow: number;
  arenaCol: number;
  labelKo: string;
  gold?: number;
  itemIds?: string[];
  unitDefIds?: string[];
}

export interface CarouselEntry {
  id: string;
  unitDefId: string;
  itemId: string;
  angleRad: number;
  pickedByPlayerId: string | null;
}

export type AnvilKind =
  | "component"
  | "completed"
  | "artifact"
  | "goldArtifact"
  | "radiant"
  | "lucky"
  | "luckyRadiant";

/** 보상 한 줄. 저장할 수 있도록 함수 없이 값으로만 적는다 */
export type Grant =
  | { t: "gold"; n: number }
  | { t: "xp"; n: number }
  | { t: "reroll"; n: number }
  /** 플레이어 체력 (음수면 잃는다) */
  | { t: "hp"; n: number }
  | { t: "item"; id: string; n?: number }
  | {
      t: "random";
      kind: "component" | "completed" | "emblem" | "artifact" | "radiant" | "tankItem" | "boost" | "duplicator";
      n?: number;
      /** 뽑을 후보(없으면 그 종류 전체) */
      from?: string[];
      /** 서로 다른 것으로 */
      distinct?: boolean;
    }
  /** 이 조합 아이템이 들어가는 무작위 완성 아이템 */
  | { t: "craftedFrom"; id: string; n?: number }
  | { t: "anvil"; kind: AnvilKind; n?: number; then?: Grant[] }
  | { t: "unit"; id: string; star?: StarLevel; n?: number }
  /** 무작위 챔피언. same 이면 같은 챔피언으로 n명 */
  | { t: "cost"; cost: UnitCost; star?: StarLevel; n?: number; trait?: string; same?: boolean; nonTank?: boolean }
  /** 이 특성을 가진 서로 다른 챔피언 n명 */
  | { t: "traitUnits"; trait: string; n: number; maxCost?: UnitCost }
  | { t: "dummy"; id: string; star?: StarLevel; items?: string[] }
  /** 경기 내내 남는 값 (열광, 반짝이, 고른 두루마리 등) */
  | { t: "state"; key: string; n: number; add?: boolean; labelKo: string }
  /** 나중에 받는 보상을 예약한다 */
  | { t: "later"; timer: PlayerTimer }
  /** 전장의 챔피언 모두에게 영구 성장치 */
  | { t: "fielded"; key: string; n: number; labelKo: string }
  /** 여러 보상 묶음 중 하나를 고르는 선택창 */
  | { t: "choice"; titleKo: string; options: ChoiceOption[] };

export interface ChoiceOption {
  labelKo: string;
  grants: Grant[];
}

/** 모루·상자처럼 사람이 고를 때까지 기다리는 선택 */
export interface PendingChoice {
  id: string;
  titleKo: string;
  options: ChoiceOption[];
  /** 고른 뒤 이어서 받는 것 */
  then?: Grant[];
}

/** 몇 라운드(전투, 스테이지) 뒤에 받는 보상 */
export interface PlayerTimer {
  when: "round" | "pvp" | "stage";
  left: number;
  grants: Grant[];
  /** 받은 뒤 다시 기다릴 횟수(없으면 한 번만) */
  repeat?: number;
  /** 남은 반복 횟수(없으면 끝없이) */
  times?: number;
  labelKo: string;
}

export interface PlayerState {
  id: string;
  name: string;
  isHuman: boolean;
  avatarColor: string;
  avatarEmoji: string;
  hp: number;
  maxHp: number;
  gold: number;
  level: number;
  xp: number;
  streak: number; // 양수=연승, 음수=연패
  units: OwnedUnit[];
  itemBench: string[];
  augments: string[];
  eliminatedRank: number | null;
  /** AI 전용 목표 메타 덱 슬러그 */
  aiCompSlug?: string;
  aiCompNameKo?: string;
  /** HEARTSTEEL 하트 스택 */
  heartsteelHearts: number;
  /** 무료 상점 새로고침 횟수 */
  freeRerolls: number;
  /** 증강별 누적값: 증강 id(소문자) → 이름 → 수치 */
  augState: Record<string, Record<string, number>>;
  /** 특성별 누적값 (열광, 반짝이, 선물 수, 퀘스트 진행 등) */
  traitState: Record<string, number>;
  timers: PlayerTimer[];
  pendingChoices: PendingChoice[];
  /** 대기석이 가득 차 아직 들어오지 못한 챔피언 */
  pendingUnits: { defId: string; star: StarLevel; items?: string[] }[];
  /** 자가학습 AI 에이전트 식별자 (`agent_gamma_1~3`, `agent_alpha_1~3`, `agent_epsilon_1~2`) */
  agentId?: string;
  /** 현재 학습된 ELO 레이팅 */
  elo?: number;
  /** 에이전트 전술 아키타입 라벨 */
  archetypeLabel?: string;
  /** 실시간 AI 전술 의사결정 기록 (최신 14줄) */
  decisionLog?: string[];
  /** 탈락 또는 경기 종료 시점의 최종 기물(전장+대기석) 스냅샷 */
  finalUnitsSnapshot?: OwnedUnit[];
  /** 탈락 또는 경기 종료 시점의 미장착 아이템 대기석 스냅샷 */
  finalItemBenchSnapshot?: string[];
  /** 탈락/종료 라운드 표기 (예: "4-6", "5-5 (우승)") */
  eliminatedStage?: string;
}

export type RoundKind = "pve" | "pvp" | "carousel";
export type GamePhase = "lobby" | "planning" | "augment" | "carousel" | "combat" | "post_combat" | "gameover";
export type AppMode = "tournament" | "ai_spectate" | "sandbox";
export type CameraViewMode = "single" | "overview3x3";

export interface CombatUnitSnapshot {
  uid: string;
  defId: string;
  team: "ally" | "enemy";
  star: StarLevel;
  items: string[];
  row: number;
  col: number;
  renderX: number;
  renderY: number;
  hp: number;
  maxHp: number;
  shield: number;
  mana: number;
  maxMana: number;
  ad: number;
  ap: number;
  armor: number;
  mr: number;
  attackSpeed: number;
  critChance: number;
  critDamage: number;
  range: number;
  omnivamp: number;
  damageAmp: number;
  damageReduction: number;
  alive: boolean;
  stunTimer: number;
  burnTimer: number;
  woundTimer: number;
  sunderTimer: number;
  shredTimer: number;
  stealthTimer: number;
  attackAnimProgress: number;
  castAnimProgress: number;
  facingLeft: boolean;
  targetUid: string | null;
  damageDealtPhysical: number;
  damageDealtMagic: number;
  damageDealtTrue: number;
  damageTaken: number;
  healingDone: number;
  kills: number;
  onSpotlight: boolean;
}

export interface CombatProjectile {
  id: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  progress: number;
  speed: number;
  color: string;
  size: number;
  style: "orb" | "arrow" | "note" | "laser" | "feather";
}

export interface CombatVfx {
  id: string;
  kind: "ring" | "blast" | "beam" | "slash" | "shield" | "heal" | "lightning" | "star_up";
  x: number;
  y: number;
  toX?: number;
  toY?: number;
  radius: number;
  color: string;
  age: number;
  duration: number;
}

export interface FloatingText {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  isCrit: boolean;
  age: number;
  duration: number;
}

/** 전투에 들어갈 때 그 팀 플레이어의 상태(특성·증강 계산용) */
export interface CombatContext {
  level: number;
  gold: number;
  playerHp: number;
  augments: string[];
  /** 증강별 누적값: 증강 id(소문자) → 이름 → 수치 */
  augState: Record<string, Record<string, number>>;
  /** 특성별 누적값 (열광, 반짝이, 선물 수 등) */
  traitState: Record<string, number>;
}

/** 전투가 끝난 뒤 그 팀 플레이어에게 반영할 결과 */
export interface CombatTeamReport {
  gold: number;
  xp: number;
  items: string[];
  units: { defId: string; star: StarLevel }[];
  /** 누적 통계 (attacks, physical, magic, mitigated, healed, manaSpent, damageTaken, kills ...) */
  counters: Record<string, number>;
  /** 기물 uid → 이번 전투에서 더해진 영구 성장치 */
  growth: Record<string, Record<string, number>>;
  /** 처음 처치한 적 챔피언 */
  firstKillDefId: string | null;
}

export interface CombatState {
  elapsed: number;
  overtime: boolean;
  finished: boolean;
  winner: "ally" | "enemy" | "draw" | null;
  opponentId: string;
  opponentName: string;
  isPve: boolean;
  units: CombatUnitSnapshot[];
  projectiles: CombatProjectile[];
  vfx: CombatVfx[];
  floatingTexts: FloatingText[];
  spotlightHexes: ArenaHex[];
}
