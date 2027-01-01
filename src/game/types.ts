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
  /** 세라핀/성장형 영구 중첩 등 */
  permanentStacks?: number;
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
  /** 자가학습 AI 에이전트 식별자 (`agent_alpha` ~ `agent_theta`) */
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
