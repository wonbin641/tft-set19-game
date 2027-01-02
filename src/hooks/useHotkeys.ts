import { useEffect } from "react";
import type { GameStoreState } from "@/store/gameStore";
import { useGameStore } from "@/store/gameStore";

/** 단축키 하나를 처리한다. 쓰는 키였으면 true */
export function runHotkey(st: GameStoreState, rawKey: string): boolean {
  const key = rawKey.toLowerCase();
  if (key === "tab") {
    st.setCameraView(st.cameraView === "overview3x3" ? "single" : "overview3x3");
    return true;
  }
  if (/^[1-8]$/.test(key)) {
    const target = st.players[Number(key) - 1];
    if (target) st.scoutPlayer(target.id);
    return Boolean(target);
  }
  if (key === " " && st.phase === "planning") {
    st.startCombatNow();
    return true;
  }
  if (st.mode !== "tournament") return false;
  if (key === "d") st.rerollShop();
  else if (key === "f") st.buyXp();
  else if (key === "e" && st.selectedUnitUid) st.sellUnit(st.selectedUnitUid);
  else if (key === "w" && st.selectedUnitUid) st.quickToggleUnitBoardBench(st.selectedUnitUid);
  else return false;
  return true;
}

/** 단축키로 볼 눌림인지. Ctrl 조합(찾기 등)과 길게 누르기는 게임이 쓰지 않는다 */
export const isPlainPress = (e: Pick<KeyboardEvent, "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "repeat">): boolean =>
  !(e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat);

/** Tab: 3×3 전체 보기, 1~8: 관전, Space: 전투 시작, D/F/E/W: 새로고침·경험치·판매·승하차 */
export function useHotkeys(): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (!isPlainPress(e) || (el && ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName))) return;
      const st = useGameStore.getState();
      if (st.mode === "sandbox" || st.phase === "lobby" || st.phase === "gameover" || st.confirm || st.loopError) return;
      if (runHotkey(st, e.key)) e.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
