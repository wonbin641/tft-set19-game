import { type LearningLeagueDatabase, loadLeagueDb, type MatchHistoryRecord } from "./leagueDb";
import { type MatchOutcome, recordMatchAndImproveAgents } from "./learning";
import { clampBatch, playTrainingMatch } from "./selfPlay";
import type { TrainReply, TrainRequest } from "./training.worker";

export interface TrainingProgress {
  done: number;
  total: number;
}

/**
 * 화면을 멈추지 않고 여러 경기를 학습한다.
 * 경기는 작업자(Web Worker)가 하고, 학습 기록은 경기가 끝날 때마다 이쪽에서 읽어 고친다.
 * 그래서 학습하는 동안 화면의 경기가 끝나도 그 기록이 지워지지 않고, 중간에 창을 닫아도 배운 만큼 남는다.
 */
export async function trainInBackground(
  matchCount: number,
  onProgress: (p: TrainingProgress) => void,
): Promise<{ db: LearningLeagueDatabase; records: MatchHistoryRecord[] }> {
  const total = clampBatch(matchCount);
  const records: MatchHistoryRecord[] = [];
  let worker = createWorker();
  try {
    while (records.length < total) {
      let outcome: MatchOutcome;
      try {
        outcome = worker ? await askWorker(worker, loadLeagueDb()) : await playHere();
      } catch (err) {
        if (!worker) throw err;
        // 작업자를 쓸 수 없는 환경(파일로 바로 연 경우 등)에서는 이 자리에서 이어 간다
        worker.terminate();
        worker = null;
        continue;
      }
      records.push(recordMatchAndImproveAgents(outcome).record);
      onProgress({ done: records.length, total });
    }
  } finally {
    worker?.terminate();
  }
  return { db: loadLeagueDb(), records };
}

async function playHere(): Promise<MatchOutcome> {
  await new Promise((r) => setTimeout(r, 0));
  return playTrainingMatch(loadLeagueDb());
}

function askWorker(worker: Worker, db: TrainRequest): Promise<MatchOutcome> {
  return new Promise((resolve, reject) => {
    worker.onmessage = (e: MessageEvent<TrainReply>) => {
      if ("error" in e.data) reject(new Error(e.data.error));
      else resolve(e.data.outcome);
    };
    worker.onerror = (e) => reject(new Error(e.message || "학습 작업자를 시작하지 못했습니다."));
    worker.postMessage(db);
  });
}

function createWorker(): Worker | null {
  if (typeof Worker === "undefined") return null;
  try {
    return new Worker(new URL("./training.worker.ts", import.meta.url), { type: "module" });
  } catch {
    return null;
  }
}
