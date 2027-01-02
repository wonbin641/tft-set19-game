import type { LearningLeagueDatabase } from "./leagueDb";
import type { MatchOutcome } from "./learning";
import { playTrainingMatch } from "./selfPlay";

/** 학습 기록을 받아 한 경기를 한다 */
export type TrainRequest = LearningLeagueDatabase;
export type TrainReply = { outcome: MatchOutcome } | { error: string };

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<TrainRequest>) => void) | null;
  postMessage: (m: TrainReply) => void;
};

scope.onmessage = (e) => {
  try {
    scope.postMessage({ outcome: playTrainingMatch(e.data) });
  } catch (err) {
    scope.postMessage({ error: err instanceof Error ? err.message : String(err) });
  }
};
