import { useEffect } from "react";
import { useGameStore } from "@/store/gameStore";

/** 연달아 이만큼 실패하면 멈추고 묻는다. 한 번 튄 오류로는 멈추지 않는다 */
const MAX_FAILS = 3;

/** 화면 주사율에 맞춰 게임을 진행한다 */
export function useGameLoop(): void {
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let fails = 0;
    const loop = (now: number) => {
      // 계산하다 오류가 나도 게임이 굳지 않게 다음 프레임부터 예약한다
      rafId = requestAnimationFrame(loop);
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      const s = useGameStore.getState();
      try {
        s.tickLoop(dt);
        fails = 0;
      } catch (err) {
        fails += 1;
        console.error("게임 진행 오류", err);
        if (fails < MAX_FAILS) return;
        fails = 0;
        s.setLoopError(err instanceof Error ? err.message : String(err));
      }
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);
}
