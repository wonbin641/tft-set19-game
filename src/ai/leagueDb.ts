import type { BotPolicy } from "@/game/match/bots";
import type { StarLevel, UnitCost } from "@/game/types";

/** 브라우저에 저장된 학습 기록의 이름. 예전 버전에서 쌓은 기록을 그대로 읽는다 */
const STORAGE_KEY = "tft_set19_ai_learning_league_v1";
/** 읽을 수 없는 기록을 지우지 않고 따로 남겨 두는 이름 */
const BACKUP_KEY = `${STORAGE_KEY}_backup`;
/** 전투 규칙을 크게 고친 뒤 처음부터 쌓은 기록에만 붙는다 */
export const CURRENT_RULES = 2;

/** 에이전트가 매 판 배우는 운영 성향 6가지 (0.08 ~ 0.96). 뜻은 match/bots.ts 에서 쓰이는 대로다 */
export type AgentPolicy = BotPolicy;
export const POLICY_KEYS: readonly (keyof AgentPolicy)[] = [
  "econGreed", "levelAggression", "rollDiscipline", "slamReadiness", "flexPivot", "positioningCare",
];

export interface CompMemory {
  plays: number;
  top4: number;
  wins: number;
  avgPlacement: number;
  /** 학습된 기대 보상 Q값 (-1.0 ~ +1.0) */
  qValue: number;
}

export interface LearnedAgentProfile {
  id: string;
  name: string;
  emoji: string;
  color: string;
  archetypeLabel: string;
  elo: number;
  gamesPlayed: number;
  wins: number;
  top4Count: number;
  totalPlacementSum: number;
  recentPlacements: number[];
  policy: AgentPolicy;
  compMemory: Record<string, CompMemory>;
  augmentQ: Record<string, number>;
}

export interface RecordedItemInfo {
  itemId: string;
  nameKo: string;
  category: string;
}

export interface RecordedUnitInfo {
  unitId: string;
  nameKo: string;
  cost: UnitCost;
  star: StarLevel;
  traitsKo: string[];
  boardPos: { row: number; col: number } | null;
  items: RecordedItemInfo[];
}

export interface RecordedTraitInfo {
  traitId: string;
  nameKo: string;
  count: number;
  activeBreakpoint: number;
  tier: string;
}

export interface RecordedAugmentInfo {
  augmentId: string;
  nameKo: string;
  tier: string;
  descKo: string;
}

export interface MatchStandingRecord {
  agentId: string;
  agentName: string;
  emoji: string;
  placement: number;
  compSlug: string;
  compNameKo: string;
  finalLevel: number;
  finalGold?: number;
  eliminatedStage?: string;
  eloBefore: number;
  eloAfter: number;
  eloDelta: number;
  /** 최종 전장 배치 챔피언 & 각 챔피언이 장착한 아이템 상세 목록 */
  finalBoard?: RecordedUnitInfo[];
  /** 최종 대기석 보유 챔피언 목록 */
  benchUnits?: RecordedUnitInfo[];
  /** 미장착 보유 아이템 목록 */
  unequippedItems?: RecordedItemInfo[];
  /** 활성화된 시너지 상세 목록 */
  activeTraits?: RecordedTraitInfo[];
  /** 선택한 마법공학 증강 상세 목록 */
  augmentsDetail?: RecordedAugmentInfo[];
}

export interface MatchHistoryRecord {
  matchId: string;
  playedAt: string;
  galaxyId: string;
  galaxyNameKo: string;
  mode: "live_spectate" | "human_tournament" | "fast_selfplay";
  totalStages: number;
  standings: MatchStandingRecord[];
  lessonSummaryKo: string;
}

export interface LearningLeagueDatabase {
  version: 1;
  generation: number;
  totalMatches: number;
  agents: LearnedAgentProfile[];
  matchHistory: MatchHistoryRecord[];
  /** CURRENT_RULES 로 처음부터 쌓은 기록이면 그 번호. 예전 전투 규칙으로 배운 기록에는 없다 */
  rules?: number;
}

const INITIAL_AGENTS_SEED: Omit<
  LearnedAgentProfile,
  "elo" | "gamesPlayed" | "wins" | "top4Count" | "totalPlacementSum" | "recentPlacements" | "compMemory" | "augmentQ"
>[] = [
  {
    id: "agent_alpha",
    name: "알파-펭구",
    emoji: "🐧",
    color: "#38bdf8",
    archetypeLabel: "밸런스 올라운더",
    policy: { econGreed: 0.65, levelAggression: 0.62, rollDiscipline: 0.58, slamReadiness: 0.72, flexPivot: 0.75, positioningCare: 0.78 },
  },
  {
    id: "agent_beta",
    name: "베타-패스트9",
    emoji: "👑",
    color: "#f59e0b",
    archetypeLabel: "고밸류 패스트 8·9",
    policy: { econGreed: 0.86, levelAggression: 0.88, rollDiscipline: 0.38, slamReadiness: 0.68, flexPivot: 0.64, positioningCare: 0.72 },
  },
  {
    id: "agent_gamma",
    name: "감마-리롤러",
    emoji: "🎸",
    color: "#f43f5e",
    archetypeLabel: "저코스트 3성 리롤",
    policy: { econGreed: 0.55, levelAggression: 0.24, rollDiscipline: 0.9, slamReadiness: 0.82, flexPivot: 0.45, positioningCare: 0.65 },
  },
  {
    id: "agent_delta",
    name: "델타-플렉스",
    emoji: "🦊",
    color: "#2dd4bf",
    archetypeLabel: "정찰·비경합 피벗형",
    policy: { econGreed: 0.68, levelAggression: 0.6, rollDiscipline: 0.62, slamReadiness: 0.78, flexPivot: 0.94, positioningCare: 0.85 },
  },
  {
    id: "agent_epsilon",
    name: "엡실론-템포",
    emoji: "⚡",
    color: "#fb923c",
    archetypeLabel: "초반 연승·슬램 압박",
    policy: { econGreed: 0.34, levelAggression: 0.76, rollDiscipline: 0.54, slamReadiness: 0.94, flexPivot: 0.52, positioningCare: 0.7 },
  },
  {
    id: "agent_zeta",
    name: "제타-이코노미",
    emoji: "💎",
    color: "#a855f7",
    archetypeLabel: "극한 50G 이자 운영",
    policy: { econGreed: 0.93, levelAggression: 0.58, rollDiscipline: 0.5, slamReadiness: 0.42, flexPivot: 0.66, positioningCare: 0.68 },
  },
  {
    id: "agent_eta",
    name: "에타-하모니",
    emoji: "🎤",
    color: "#ec4899",
    archetypeLabel: "시너지·콜라보 조합가",
    policy: { econGreed: 0.6, levelAggression: 0.65, rollDiscipline: 0.68, slamReadiness: 0.64, flexPivot: 0.8, positioningCare: 0.9 },
  },
  {
    id: "agent_theta",
    name: "세타-도전자",
    emoji: "🐉",
    color: "#4ade80",
    archetypeLabel: "적응형 진화 에이전트",
    policy: { econGreed: 0.5, levelAggression: 0.5, rollDiscipline: 0.5, slamReadiness: 0.5, flexPivot: 0.5, positioningCare: 0.5 },
  },
];

export function clampPolicy(v: number): number {
  return Number(Math.min(0.96, Math.max(0.08, v)).toFixed(3));
}

export function createDefaultLeagueDb(): LearningLeagueDatabase {
  return {
    version: 1,
    generation: 1,
    totalMatches: 0,
    agents: INITIAL_AGENTS_SEED.map((seed) => ({
      ...seed,
      policy: { ...seed.policy },
      elo: 1200,
      gamesPlayed: 0,
      wins: 0,
      top4Count: 0,
      totalPlacementSum: 0,
      recentPlacements: [],
      compMemory: {},
      augmentQ: {},
    })),
    matchHistory: [],
    rules: CURRENT_RULES,
  };
}


// ------------------------------------------------------------ 기록 확인

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isText = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const num = (v: unknown, fallback: number): number => (isNum(v) ? v : fallback);

function readCompMemory(v: unknown): Record<string, CompMemory> {
  const out: Record<string, CompMemory> = {};
  if (!isObject(v)) return out;
  for (const [slug, m] of Object.entries(v)) {
    if (!isObject(m) || !isNum(m.plays) || !isNum(m.qValue)) continue;
    out[slug] = {
      plays: m.plays, top4: num(m.top4, 0), wins: num(m.wins, 0), avgPlacement: num(m.avgPlacement, 4.5), qValue: m.qValue,
    };
  }
  return out;
}

function readAgent(v: unknown, at: number): LearnedAgentProfile {
  const fail = (what: string): never => {
    throw new Error(`${at + 1}번째 AI의 ${what} 값이 올바르지 않습니다.`);
  };
  if (!isObject(v)) return fail("정보");
  if (!isText(v.id)) return fail("id");
  if (!isText(v.name)) return fail("이름");
  if (!isNum(v.elo)) return fail("ELO");
  const policy = v.policy;
  if (!isObject(policy)) return fail("운영 성향");
  const read = {} as AgentPolicy;
  for (const k of POLICY_KEYS) {
    const x = policy[k];
    if (!isNum(x)) return fail(`운영 성향(${k})`);
    read[k] = clampPolicy(x);
  }
  const q: Record<string, number> = {};
  if (isObject(v.augmentQ)) for (const [k, x] of Object.entries(v.augmentQ)) if (isNum(x)) q[k] = x;
  return {
    id: v.id,
    name: v.name,
    emoji: isText(v.emoji) ? v.emoji : "🤖",
    color: isText(v.color) ? v.color : "#94a3b8",
    archetypeLabel: isText(v.archetypeLabel) ? v.archetypeLabel : "",
    elo: v.elo,
    gamesPlayed: num(v.gamesPlayed, 0),
    wins: num(v.wins, 0),
    top4Count: num(v.top4Count, 0),
    totalPlacementSum: num(v.totalPlacementSum, 0),
    recentPlacements: Array.isArray(v.recentPlacements) ? v.recentPlacements.filter(isNum).slice(-20) : [],
    policy: read,
    compMemory: readCompMemory(v.compMemory),
    augmentQ: q,
  };
}

const isStanding = (v: unknown): boolean =>
  isObject(v) && isText(v.agentName) && isNum(v.placement) && isNum(v.finalLevel) && isNum(v.eloAfter) && isNum(v.eloDelta) &&
  ["finalBoard", "benchUnits", "unequippedItems", "activeTraits", "augmentsDetail"].every(
    (k) => v[k] === undefined || (Array.isArray(v[k]) && (v[k] as unknown[]).every(isObject)),
  ) &&
  [v.finalBoard, v.benchUnits].every(
    (list) => list === undefined || (list as Record<string, unknown>[]).every((u) => Array.isArray(u.items) && Array.isArray(u.traitsKo) && isNum(u.star)),
  );
const isHistory = (v: unknown): v is MatchHistoryRecord =>
  isObject(v) && isText(v.matchId) && isText(v.playedAt) && Array.isArray(v.standings) && v.standings.length > 0 && v.standings.every(isStanding);

/** 저장된 값이나 불러온 파일을 확인해 쓸 수 있는 기록으로 만든다. 꼭 있어야 하는 값이 틀리면 이유를 담아 던진다 */
export function parseLeagueDb(raw: unknown): LearningLeagueDatabase {
  if (!isObject(raw)) throw new Error("학습 기록 파일이 아닙니다.");
  if (raw.version !== undefined && raw.version !== 1) throw new Error("이 버전에서 읽을 수 없는 학습 기록입니다.");
  if (!Array.isArray(raw.agents) || raw.agents.length !== 8) throw new Error("AI 8명의 기록이 들어 있어야 합니다.");
  const agents = raw.agents.map(readAgent);
  if (new Set(agents.map((a) => a.id)).size !== agents.length) throw new Error("같은 AI가 두 번 들어 있습니다.");
  return {
    version: 1,
    generation: Math.max(1, Math.round(num(raw.generation, 1))),
    totalMatches: Math.max(0, Math.round(num(raw.totalMatches, 0))),
    agents,
    matchHistory: Array.isArray(raw.matchHistory)
      ? raw.matchHistory.filter(isHistory).slice(0, 60).map((h) => ({ ...h, lessonSummaryKo: h.lessonSummaryKo ?? "", galaxyNameKo: h.galaxyNameKo ?? "" }))
      : [],
    ...(isNum(raw.rules) ? { rules: raw.rules } : {}),
  };
}

// ------------------------------------------------------------ 저장과 불러오기

const storage = (): Storage | null => {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
};

let cache: LearningLeagueDatabase | null = null;

export function loadLeagueDb(): LearningLeagueDatabase {
  if (cache) return cache;
  const store = storage();
  const raw = store?.getItem(STORAGE_KEY);
  if (raw) {
    try {
      cache = parseLeagueDb(JSON.parse(raw));
      return cache;
    } catch {
      // 읽을 수 없는 기록은 지우지 않고 옆에 남겨 둔다
      try {
        store?.setItem(BACKUP_KEY, raw);
      } catch {
        // 저장 공간이 모자라면 원래 자리에 그대로 둔다
      }
    }
  }
  cache = createDefaultLeagueDb();
  return cache;
}

/** 저장 공간이 모자라면 오래된 경기부터 덜어 내고 다시 저장한다 */
export function saveLeagueDb(db: LearningLeagueDatabase): void {
  cache = db;
  const store = storage();
  if (!store) return;
  for (const keep of [60, 30, 10, 0]) {
    try {
      store.setItem(STORAGE_KEY, JSON.stringify({ ...db, matchHistory: db.matchHistory.slice(0, keep) }));
      return;
    } catch {
      // 다음으로 적은 양을 시도한다
    }
  }
}

export function resetLeagueDb(): LearningLeagueDatabase {
  const fresh = createDefaultLeagueDb();
  saveLeagueDb(fresh);
  return fresh;
}

/** 예전 전투 규칙으로 배운 기록인지(초기화를 권하는 안내에 쓴다) */
export function isOldRulesDb(db: LearningLeagueDatabase): boolean {
  return db.totalMatches > 0 && db.rules !== CURRENT_RULES;
}

export function exportLeagueDbJson(): string {
  return JSON.stringify(loadLeagueDb(), null, 2);
}

/** 파일 내용을 확인한 뒤에만 지금 기록을 바꾼다 */
export function importLeagueDbJson(jsonText: string): LearningLeagueDatabase {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    throw new Error("JSON 형식이 아니라 읽을 수 없습니다.");
  }
  const db = parseLeagueDb(raw);
  saveLeagueDb(db);
  return db;
}
