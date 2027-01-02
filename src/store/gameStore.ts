import { create } from "zustand";
import { sfx } from "@/game/sound";
import { createKit } from "./core";
import { createLeagueSlice } from "./leagueSlice";
import { createMatchSlice, NEXT_MATCH_SEC } from "./matchSlice";
import { createPlayerActions } from "./playerActions";
import { createSandboxSlice } from "./sandboxSlice";
import type { GameStoreState, SetState, UiSlice } from "./types";

export { getMaxTeamSize, getPlayerMaxInterest, getXpRequired, interestFor } from "@/game/match/economy";
export { getRoundKind } from "@/game/match/flow";
export type { ArenaPairingBinding, GameStoreState, ShopSlot, ToastNotice } from "./types";

const createUiSlice = (set: SetState): UiSlice => ({
  mode: "tournament",
  cameraView: "single",
  combatSpeed: 1,
  muted: false,
  autoNextMatch: true,
  autoNextTimer: NEXT_MATCH_SEC,
  aiLabOpen: false,
  mobileModalOpen: false,
  rosterModalOpen: false,
  toasts: [],
  confirm: null,
  choicesHidden: false,
  lobbyGalaxyId: "galaxy-prismatic-tour",
  loopError: null,

  setCameraView: (cameraView) => set({ cameraView }),
  setAiLabOpen: (aiLabOpen) => set({ aiLabOpen }),
  setMobileModalOpen: (mobileModalOpen) => set({ mobileModalOpen }),
  setRosterModalOpen: (rosterModalOpen) => set({ rosterModalOpen }),
  setAutoNextMatch: (autoNextMatch) => set({ autoNextMatch, autoNextTimer: NEXT_MATCH_SEC }),
  setCombatSpeed: (combatSpeed) => set({ combatSpeed }),
  toggleMute: () => {
    sfx.muted = !sfx.muted;
    set({ muted: sfx.muted });
  },
  askConfirm: (confirm) => set({ confirm }),
  closeConfirm: () => set({ confirm: null }),
  setChoicesHidden: (choicesHidden) => set({ choicesHidden }),
  setLobbyGalaxy: (lobbyGalaxyId) => set({ lobbyGalaxyId }),
  setLoopError: (loopError) => set({ loopError }),
});

/**
 * 게임 화면의 상태. 규칙은 @/game/match 와 @/game/combat 에 있고, 여기서는 그 결과를 화면으로 옮긴다.
 * - matchSlice: 경기 진행(라운드, 전투, 증강, 공동 선택)
 * - playerActions: 사람의 조작
 * - sandboxSlice: 샌드박스
 * - leagueSlice: AI 학습
 */
export const useGameStore = create<GameStoreState>((set, get) => {
  const kit = createKit(set, get);
  return {
    ...createUiSlice(set),
    ...createMatchSlice(kit),
    ...createPlayerActions(kit),
    ...createSandboxSlice(kit),
    ...createLeagueSlice(kit),
  };
});
