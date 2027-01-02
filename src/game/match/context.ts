import type { PlayerState } from "../types";

export type NoticeTone = "gold" | "cyan" | "purple" | "red" | "green";

/** 경기 규칙 함수가 함께 쓰는 경기 상태 */
export interface MatchCtx {
  galaxyId: string;
  stage: number;
  round: number;
  players: PlayerState[];
  /** 챔피언별 상점에 남은 장수 */
  pool: Record<string, number>;
  /** 사람 플레이어에게 보여 줄 알림(봇의 일은 알리지 않는다) */
  notify: (text: string, tone?: NoticeTone) => void;
  sound: (kind: "starUp2" | "starUp3" | "levelUp" | "craft") => void;
  /** 전투가 벌어지는 중. 새 챔피언은 대기석에만 들어가고 대기석끼리만 합쳐진다 */
  inCombat?: boolean;
}

export const alivePlayers = (m: Pick<MatchCtx, "players">): PlayerState[] =>
  m.players.filter((p) => p.eliminatedRank === null);

export function appendDecisionLog(player: PlayerState, line: string): void {
  player.decisionLog = [line, ...(player.decisionLog ?? [])].slice(0, 14);
}

/** 사람이면 알림, 봇이면 작전 기록으로 남긴다 */
export function tell(m: MatchCtx, p: PlayerState, text: string, tone: NoticeTone = "gold"): void {
  if (p.isHuman) m.notify(text, tone);
  else appendDecisionLog(p, `[${m.stage}-${m.round}] ${text}`);
}
