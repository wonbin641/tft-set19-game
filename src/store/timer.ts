import type { StoreKit } from "./core";

/**
 * 남은 시간을 프레임마다 정확히 세되, 화면 상태는 보이는 숫자(초)가 바뀔 때만 고친다.
 * 준비 시간이나 결과 화면을 초당 60번 다시 그리지 않게 하려는 것이다.
 */
export function createTimer(kit: StoreKit, key: "phaseTimer" | "autoNextTimer") {
  let exact = 0;
  let shown = -1;
  /** dt 초를 뺀다. 다 되었으면 true */
  return function countDown(dt: number): boolean {
    const now = kit.get()[key];
    // 다른 곳에서 시간을 새로 정했으면 그 값부터 센다
    if (now !== shown) exact = now;
    exact -= dt;
    shown = Math.max(0, Math.ceil(exact));
    if (exact <= 0) {
      shown = -1;
      return true;
    }
    if (shown !== now) kit.set({ [key]: shown });
    return false;
  };
}
