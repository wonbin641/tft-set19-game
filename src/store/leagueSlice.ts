import { importLeagueDbJson, resetLeagueDb, trainInBackground } from "@/ai/learningLeague";
import type { StoreKit } from "./core";
import type { LeagueSlice } from "./types";

export function createLeagueSlice({ set, get, toast }: StoreKit): LeagueSlice {
  const bump = () => set((s) => ({ leagueRevision: s.leagueRevision + 1 }));
  return {
    leagueRevision: 0,
    training: null,

    trainLeagueBatch: async (matchCount) => {
      if (get().training) return;
      set({ training: { done: 0, total: matchCount } });
      try {
        const { db, records } = await trainInBackground(matchCount, (training) => {
          set({ training });
          bump();
        });
        const best = records[records.length - 1]?.standings[0];
        toast(
          `⚡ 고속 자가학습 ${records.length}판 완료! (세대 #${db.generation} · 최근 우승: ${best?.emoji ?? ""} ${best?.agentName ?? ""})`,
          "purple",
        );
      } catch (err) {
        console.error("학습 오류", err);
        toast("학습 중 오류가 나서 멈췄습니다. 끝난 경기까지는 기록되었습니다.", "red");
      } finally {
        set({ training: null });
      }
    },

    resetLearningLeague: () => {
      resetLeagueDb();
      bump();
      toast("8인 AI 자가학습 기록과 정책을 처음으로 되돌렸습니다.", "cyan");
    },

    importLearningLeague: (jsonText) => {
      const db = importLeagueDbJson(jsonText);
      bump();
      toast(`학습 데이터 로드 완료! (세대 #${db.generation}, 누적 ${db.totalMatches}판)`, "green");
    },
  };
}
