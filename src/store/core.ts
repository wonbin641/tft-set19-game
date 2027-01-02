import { alivePlayers, type MatchCtx, type NoticeTone } from "@/game/match/context";
import { makeUid } from "@/game/match/random";
import { sfx } from "@/game/sound";
import type { PlayerState } from "@/game/types";
import type { GameStoreState, GetState, SetState } from "./types";

const TOAST_MS = 4200;
const MAX_TOASTS = 6;

/** 저장소의 여러 조각이 함께 쓰는 도구 */
export interface StoreKit {
  set: SetState;
  get: GetState;
  toast: (text: string, tone?: NoticeTone) => void;
}

export function createKit(set: SetState, get: GetState): StoreKit {
  const toast: StoreKit["toast"] = (text, tone = "gold") => {
    const id = makeUid("toast");
    // 같은 말이 이미 떠 있으면 한 줄 더 쌓지 않고 새것으로 바꾼다
    set((s) => ({
      toasts: [...s.toasts.filter((t) => t.text !== text).slice(1 - MAX_TOASTS), { id, text, tone }],
    }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), TOAST_MS);
  };
  return { set, get, toast };
}

const SOUNDS = {
  starUp2: () => sfx.starUp(2),
  starUp3: () => sfx.starUp(3),
  levelUp: () => sfx.levelUp(),
  craft: () => sfx.craftItem(),
};

export const isFighting = (phase: GameStoreState["phase"]): boolean => phase === "combat";

/**
 * 지금 경기를 마음대로 고칠 수 있는 사본.
 * 규칙 함수(@/game/match)가 사본을 바꾸고, commitMatch 가 한 번에 화면 상태로 옮긴다.
 */
export function openMatch(kit: StoreKit): MatchCtx {
  const s = kit.get();
  return {
    galaxyId: s.galaxyId,
    stage: s.stage,
    round: s.round,
    players: structuredClone(s.players),
    pool: { ...s.pool },
    inCombat: isFighting(s.phase),
    notify: kit.toast,
    sound: (k) => SOUNDS[k](),
  };
}

export function commitMatch(kit: StoreKit, m: MatchCtx, extra: Partial<GameStoreState> = {}): void {
  const choices = (players: PlayerState[]) => players.find((p) => p.isHuman)?.pendingChoices.length ?? 0;
  // 고를 보상이 새로 생기면 접어 둔 창을 다시 편다(전투 중에는 전투를 가리지 않는다)
  const more = !m.inCombat && choices(m.players) > choices(kit.get().players);
  kit.set({
    players: m.players, pool: m.pool, stage: m.stage, round: m.round, ...(more ? { choicesHidden: false } : {}), ...extra,
  });
}

export const humanOf = (m: Pick<MatchCtx, "players">): PlayerState | null =>
  m.players.find((p) => p.isHuman) ?? null;

export const botsOf = (m: Pick<MatchCtx, "players">): PlayerState[] => alivePlayers(m).filter((p) => !p.isHuman);

/**
 * 사람의 조작 하나를 실행한다.
 * fn 이 false 를 돌려주면 아무것도 바꾸지 않는다.
 */
export function act(
  kit: StoreKit,
  fn: (m: MatchCtx, me: PlayerState, s: GameStoreState) => Partial<GameStoreState> | false | void,
): void {
  const s = kit.get();
  if (s.mode !== "tournament" || s.phase === "lobby" || s.phase === "gameover") return;
  const m = openMatch(kit);
  const me = humanOf(m);
  if (!me || me.eliminatedRank !== null) return;
  const extra = fn(m, me, s);
  if (extra === false) return;
  commitMatch(kit, m, extra ?? {});
}
