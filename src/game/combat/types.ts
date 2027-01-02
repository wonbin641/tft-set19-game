import type {
  ActiveTraitSummary,
  ArenaHex,
  ChampionDef,
  CombatContext,
  CombatState,
  CombatTeamReport,
  CombatUnitSnapshot,
  DamageType,
} from "../types";

/** 전투는 화면 주사율·배속과 상관없이 언제나 이 간격(초)으로만 진행한다 */
export const COMBAT_STEP = 1 / 60;
/** 연장전 시작 시각과 무승부 시각(초) */
export const OVERTIME_AT = 30;
export const COMBAT_LIMIT = 48;
/** 처치 관여로 인정하는 마지막 피해 후 시간(초) */
export const TAKEDOWN_WINDOW = 3;
export const NO_LIMIT = Number.POSITIVE_INFINITY;

export type Team = "ally" | "enemy";

/** 더하기로 쌓이는 능력치 묶음. 단위: adPct·asPct 등은 %, ap·armor·mr 은 그대로의 수치 */
export interface StatBlock {
  hp?: number;
  hpPct?: number;
  adPct?: number;
  ap?: number;
  armor?: number;
  mr?: number;
  asPct?: number;
  crit?: number;
  critDmg?: number;
  omnivamp?: number;
  /** 피해 증폭(%) */
  amp?: number;
  /** 내구력(%) — 다른 내구력과 곱으로 겹친다 */
  dr?: number;
  manaRegen?: number;
  /** 주는 체력 회복·보호막 증가(%) */
  healPower?: number;
  /** 받는 체력 회복·보호막 증가(%) */
  healTaken?: number;
  range?: number;
  /** 공격력·주문력·마나 획득량 증가(%) */
  adGain?: number;
  apGain?: number;
  manaGain?: number;
  /** 정밀(스킬 치명타) 획득 횟수. 두 번째부터는 치명타 피해량 +10%씩 */
  precision?: number;
}

export type StatTotals = Required<Omit<StatBlock, "dr">> & { drKeep: number };

export interface TimedStat {
  key: string;
  stats: StatBlock;
  remaining: number;
  total: number;
  /** 남은 시간에 비례해 점차 줄어드는 효과 */
  decay: boolean;
  /** 기본 공격을 이 횟수만큼 하면 사라지는 효과(없으면 시간만 따진다) */
  attacksLeft: number | null;
}

export interface ShieldPart {
  amount: number;
  remaining: number;
  /** 초당 줄어드는 양(스테락의 도전처럼 점차 사라지는 보호막) */
  decayPerSec: number;
}

export interface HitOptions {
  /** 치명타 가능 여부. 생략하면 기본 공격은 항상, 스킬은 정밀이 있을 때만 */
  crit?: boolean;
  basic?: boolean;
  skill?: boolean;
  /** 화상·독소 같은 지속 피해 */
  dot?: boolean;
  /** 다른 효과가 일으킨 추가 피해(추가 피해가 또 추가 피해를 부르지 않게 막는다) */
  proc?: boolean;
  /** 피해 증폭·내구력 등을 적용하지 않는 피해(화상) */
  flat?: boolean;
  /** 이 피해만 무시하는 방어력·마법 저항력 비율(%) */
  ignoreResistPct?: number;
  /** 피해 증폭에 더할 값(%) */
  bonusAmp?: number;
  label?: string;
}

export interface Hit {
  type: DamageType;
  amount: number;
  /** 방어력 등을 적용하기 전 수치 */
  raw: number;
  crit: boolean;
  basic: boolean;
  skill: boolean;
  dot: boolean;
  proc: boolean;
  killed: boolean;
  /** 대상을 쓰러뜨리고 남은 피해 */
  overkill: number;
}

export interface EffectHooks {
  /** 전투 시작 */
  start?: (rt: CombatRuntime, u: RuntimeUnit) => void;
  /** N초마다 */
  every?: { sec: number; first?: number; run: (rt: CombatRuntime, u: RuntimeUnit) => void };
  /** 기본 공격 1회를 마친 뒤 */
  attack?: (rt: CombatRuntime, u: RuntimeUnit, target: RuntimeUnit) => void;
  /** 피해를 입힌 뒤 */
  dealt?: (rt: CombatRuntime, u: RuntimeUnit, target: RuntimeUnit, hit: Hit) => void;
  /** 피해를 입은 뒤(살아 있을 때) */
  taken?: (rt: CombatRuntime, u: RuntimeUnit, attacker: RuntimeUnit | null, hit: Hit) => void;
  /** 입히는 피해에 더할 피해 증폭(%) */
  outAmp?: (rt: CombatRuntime, u: RuntimeUnit, target: RuntimeUnit, opts: HitOptions, type: DamageType) => number;
  /** 받는 피해 배율 */
  inMult?: (rt: CombatRuntime, u: RuntimeUnit, attacker: RuntimeUnit | null, opts: HitOptions, type: DamageType) => number;
  /** 스킬 사용 직후 */
  cast?: (rt: CombatRuntime, u: RuntimeUnit, target: RuntimeUnit | null, manaSpent: number) => void;
  /** 처치 관여 */
  takedown?: (rt: CombatRuntime, u: RuntimeUnit, victim: RuntimeUnit, killed: boolean) => void;
  /** 죽을 피해를 받았을 때. true 를 돌려주면 살아남는다 */
  lethal?: (rt: CombatRuntime, u: RuntimeUnit, attacker: RuntimeUnit | null) => boolean;
  /** 자신이 사망했을 때 */
  death?: (rt: CombatRuntime, u: RuntimeUnit, killer: RuntimeUnit | null) => void;
  /** 체력이 비율(0~1) 아래로 처음 내려갔을 때 */
  below?: { ratio: number; run: (rt: CombatRuntime, u: RuntimeUnit) => void };
  /** 보호막을 얻었을 때 */
  shielded?: (rt: CombatRuntime, u: RuntimeUnit, amount: number) => void;
  /** 적에게 기절·공중 띄우기를 적용했을 때 */
  stunned?: (rt: CombatRuntime, u: RuntimeUnit, target: RuntimeUnit) => void;
  /** 우리 팀이 전투에서 이겼을 때 */
  won?: (rt: CombatRuntime, u: RuntimeUnit) => void;
}

export interface PeriodicTimer {
  sec: number;
  left: number;
  run: (rt: CombatRuntime, u: RuntimeUnit) => void;
}

export interface RuntimeUnit extends CombatUnitSnapshot {
  def: ChampionDef;
  isMonster: boolean;
  /** 이동·기본 공격·스킬이 없는 소환물(훈련 봇, 조각상) */
  isDummy: boolean;
  isSummon: boolean;
  /** 해당 별 등급의 기본 능력치 */
  baseHp: number;
  baseAd: number;
  baseAttackSpeed: number;
  baseArmor: number;
  baseMr: number;
  baseRange: number;
  /** 전투 중 고정 공격 속도(은빛 여명 등). null 이면 계산값 사용 */
  fixedAttackSpeed: number | null;
  /** 추가 공격 속도(%)와 그 밖의 계산값 */
  bonusAsPct: number;
  /** 연장전에서 모든 기물이 얻는 공격 속도(%) */
  overtimeAsPct: number;
  manaRegen: number;
  healPower: number;
  healTaken: number;
  manaGain: number;
  /** 얻는 체력 배율(세트: 1.3) */
  hpGainMult: number;
  totals: StatTotals;
  timed: TimedStat[];
  shields: ShieldPart[];
  /** 공격 준비도(1이 되면 공격). 나머지는 다음 공격으로 넘어간다 */
  attackProgress: number;
  attackCount: number;
  castCount: number;
  /** 스킬 시전 동작이 끝날 때까지 남은 시간 */
  castLock: number;
  /** 이 시간 동안은 마나를 얻지 않는다 */
  manaLock: number;
  isAttackStackMana: boolean;
  isTimerMana: boolean;
  noMana: boolean;
  noBasicAttack: boolean;
  traitsEn: Set<string>;
  traitsOwn: Set<string>;
  starIdx: 0 | 1 | 2;
  spawnRow: number;
  spawnCol: number;
  moveFromX: number;
  moveFromY: number;
  moveToX: number;
  moveToY: number;
  moveTimer: number;
  moveDuration: number;
  manaPerAttack: number;
  /** 스킬 비용 감소(%)와 고정 감소 */
  manaCostCutPct: number;
  manaCostFlat: number;
  baseMaxMana: number;
  // 상태 이상
  burnPct: number;
  burnTick: number;
  burnSource: RuntimeUnit | null;
  sunderPct: number;
  shredPct: number;
  charmTimer: number;
  slowTimer: number;
  slowPct: number;
  weakenTimer: number;
  weakenPct: number;
  vulnTimer: number;
  vulnPct: number;
  tauntTimer: number;
  tauntBy: string | null;
  ccImmuneTimer: number;
  invulnTimer: number;
  /** 기본 공격 대상으로만 지정되지 않는 시간(선율의 심장) */
  untargetByAttackTimer: number;
  immuneDots: boolean;
  skillPrecision: boolean;
  /** 다음 기본 공격들을 대체하는 강화 공격 */
  empowered: { left: number; run: (rt: CombatRuntime, u: RuntimeUnit, target: RuntimeUnit) => void } | null;
  /** 남은 강화 공격 수(점검용) */
  empoweredAttacks: number;
  /** 스킬·특성·아이템이 쓰는 숫자 기억 칸 */
  mem: Record<string, number>;
  /** 영구 성장치(다음 전투로 이어지는 값) */
  growth: Record<string, number>;
  damagers: Map<RuntimeUnit, number>;
  hooks: {
    attack: NonNullable<EffectHooks["attack"]>[];
    dealt: NonNullable<EffectHooks["dealt"]>[];
    taken: NonNullable<EffectHooks["taken"]>[];
    outAmp: NonNullable<EffectHooks["outAmp"]>[];
    inMult: NonNullable<EffectHooks["inMult"]>[];
    cast: NonNullable<EffectHooks["cast"]>[];
    takedown: NonNullable<EffectHooks["takedown"]>[];
    lethal: NonNullable<EffectHooks["lethal"]>[];
    death: NonNullable<EffectHooks["death"]>[];
    shielded: NonNullable<EffectHooks["shielded"]>[];
    stunned: NonNullable<EffectHooks["stunned"]>[];
    won: NonNullable<EffectHooks["won"]>[];
    start: NonNullable<EffectHooks["start"]>[];
    below: { ratio: number; done: boolean; run: (rt: CombatRuntime, u: RuntimeUnit) => void }[];
    every: PeriodicTimer[];
  };
  /** 기본 공격 피해를 대체하는 동작(나르 바위, 모데카이저 내려치기 등) */
  attackOverride: ((rt: CombatRuntime, u: RuntimeUnit, target: RuntimeUnit) => void) | null;
  /** 받는 모든 피해에서 빼는 고정치(케넨) */
  flatBlock: ((u: RuntimeUnit) => number) | null;
  heroKit: boolean;
  /** HEARTSTEEL 최애로 뽑혀 스킬이 강화되었는지 */
  biasUpgraded: boolean;
  /** K/DA 21단계로 4성에 오른 상태 */
  ascended: boolean;
  encorePower: number;
  /** 입히는 모든 피해에 곱하는 배율(라칸 분신 30%) */
  damageMult: number;
  /** 이번 전투에서 받은 회복과 보호막이 흡수한 피해(신스웨이브) */
  healReceived: number;
  shieldAbsorbed: number;
  ownedUid: string;
}

export interface TeamState {
  team: Team;
  ctx: CombatContext;
  traits: ActiveTraitSummary[];
  /** 활성 단계(없으면 0) */
  bp: (traitEn: string) => number;
  activeTraitCount: number;
  report: CombatTeamReport;
  every: { sec: number; left: number; run: (rt: CombatRuntime, team: TeamState) => void }[];
  onEnemyDeath: ((rt: CombatRuntime, victim: RuntimeUnit, killer: RuntimeUnit | null) => void)[];
  onAllyDeath: ((rt: CombatRuntime, victim: RuntimeUnit, killer: RuntimeUnit | null) => void)[];
  onAllyDealt: ((rt: CombatRuntime, attacker: RuntimeUnit, target: RuntimeUnit, hit: Hit) => void)[];
  onAllyCast: ((rt: CombatRuntime, u: RuntimeUnit, manaSpent: number) => void)[];
  onAllyAttack: ((rt: CombatRuntime, u: RuntimeUnit, target: RuntimeUnit) => void)[];
  /** 아군이 받을 피해를 대신 받는 대상(제물 봇) */
  redirect: ((rt: CombatRuntime, victim: RuntimeUnit, amount: number, attacker: RuntimeUnit | null) => number) | null;
  /** 특성·증강이 쓰는 숫자 기억 칸 */
  mem: Record<string, number>;
}

export interface ScheduledTask {
  at: number;
  run: (rt: CombatRuntime) => void;
}

export interface CombatRuntime extends CombatState {
  internalUnits: RuntimeUnit[];
  teams: Record<Team, TeamState>;
  stage: number;
  /** 아직 진행하지 못하고 남은 시간(초) */
  acc: number;
  tasks: ScheduledTask[];
  rng: () => number;
  seq: number;
  silent: boolean;
  muteAudio: boolean;
  occupied: Map<string, RuntimeUnit>;
  /** 행동 순서(양 팀이 번갈아 나오도록 섞은 목록) */
  order: RuntimeUnit[];
  orderDirty: boolean;
  startedHooks: boolean;
  /** 가장 최근 피해가 대상을 쓰러뜨리고 남긴 양 */
  lastOverkill: number;
}
