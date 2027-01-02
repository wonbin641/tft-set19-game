import { getAugmentDef } from "@/game/augmentsAndGalaxies";
import { getChampionDef } from "@/game/champions";
import type { StoreApi } from "zustand";
import type { AugmentDef, GamePhase, PlayerState } from "@/game/types";
import type { GameStoreState } from "./types";

/**
 * 사람이 하던 경기를 브라우저에 저장하고 불러온다.
 * 규칙이 바뀌어 옛 저장을 이어 갈 수 없게 되면 VERSION 을 올린다.
 */
const VERSION = 1;
const KEY = "tft_set19_match_v1";
const WRITE_EVERY_MS = 1500;

const SAVED_KEYS = [
  "galaxyId", "stage", "round", "phase", "phaseTimer", "players", "pool", "shop", "shopLocked", "lootOrbs",
  "augmentTier", "augmentRerolled", "carouselEntries", "carouselAngle", "carouselCanHumanPick", "carouselPickTimer",
  "lastOpponents", "combatSpeed",
] as const satisfies readonly (keyof GameStoreState)[];

type SavedFields = Pick<GameStoreState, (typeof SAVED_KEYS)[number]>;
interface SavedFile extends SavedFields {
  version: number;
  savedAt: number;
  augmentChoiceIds: string[];
}
export type SavedMatch = SavedFields & { augmentChoices: AugmentDef[] };

/** 시작 화면의 "이어하기" 단추에 보여 줄 내용 */
export interface SavedMatchInfo {
  savedAt: number;
  stage: number;
  round: number;
  hp: number;
  level: number;
}

const storage = (): Storage | null => {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
};

const canSave = (s: GameStoreState): boolean =>
  (s.parkedMatch?.mode ?? s.mode) === "tournament" && s.phase !== "lobby" && s.phase !== "gameover" && s.players.length > 0;

export function saveMatch(s: GameStoreState): void {
  const store = storage();
  // 오류로 망가진 상태가 마지막으로 멀쩡했던 저장을 덮지 않게 한다
  if (!store || !canSave(s) || !s.players.every(isPlayer)) return;
  const fields = Object.fromEntries(SAVED_KEYS.map((k) => [k, s[k]])) as unknown as SavedFields;
  const file: SavedFile = {
    ...fields, version: VERSION, savedAt: Date.now(), augmentChoiceIds: s.augmentChoices.map((a) => a.id),
  };
  try {
    store.setItem(KEY, JSON.stringify(file));
  } catch {
    // 저장 공간이 모자라면 경기는 그대로 이어 가고 저장만 건너뛴다
  }
}

export function clearSavedMatch(): void {
  storage()?.removeItem(KEY);
}

const PHASES: GamePhase[] = ["planning", "augment", "carousel", "combat", "post_combat"];

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function isPlayer(v: unknown): v is PlayerState {
  const p = v as PlayerState | null;
  return (
    typeof p === "object" && p !== null && typeof p.id === "string" &&
    [p.hp, p.gold, p.level, p.xp, p.streak].every(isNumber) &&
    [p.units, p.itemBench, p.augments, p.timers, p.pendingChoices, p.pendingUnits].every(Array.isArray) &&
    typeof p.augState === "object" && typeof p.traitState === "object" &&
    p.units.every((u) => typeof u.uid === "string" && Array.isArray(u.items) && Boolean(getChampionDef(u.defId)))
  );
}

/** 저장한 내용이 지금 게임에서 이어 갈 수 있는 것인지 확인한다 */
function parse(raw: string): SavedFile | null {
  const f = JSON.parse(raw) as SavedFile;
  const ok =
    f.version === VERSION && PHASES.includes(f.phase) && [f.stage, f.round, f.phaseTimer, f.savedAt].every(isNumber) &&
    Array.isArray(f.players) && f.players.length === 8 && f.players.every(isPlayer) &&
    f.players.filter((p) => p.isHuman && p.eliminatedRank === null).length === 1 &&
    [f.shop, f.lootOrbs, f.augmentChoiceIds, f.carouselEntries].every(Array.isArray) &&
    typeof f.pool === "object" && f.pool !== null;
  return ok ? f : null;
}

function readFile(): SavedFile | null {
  const raw = storage()?.getItem(KEY);
  if (!raw) return null;
  try {
    return parse(raw);
  } catch {
    return null;
  }
}

export function readSavedMatch(): SavedMatch | null {
  const f = readFile();
  if (!f) return null;
  const augmentChoices = f.augmentChoiceIds.flatMap((id) => getAugmentDef(id) ?? []);
  if (f.phase === "augment" && augmentChoices.length === 0) return null;
  const fields = Object.fromEntries(SAVED_KEYS.map((k) => [k, f[k]])) as unknown as SavedFields;
  return { ...fields, augmentChoices };
}

export function savedMatchInfo(): SavedMatchInfo | null {
  const f = readFile();
  const me = f?.players.find((p) => p.isHuman);
  return f && me ? { savedAt: f.savedAt, stage: f.stage, round: f.round, hp: me.hp, level: me.level } : null;
}

/** 경기가 바뀔 때마다(많아야 1.5초에 한 번), 그리고 창을 닫거나 숨길 때 저장한다 */
export function startAutoSave(store: StoreApi<GameStoreState>): () => void {
  if (typeof window === "undefined" || !storage()) return () => {};
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    saveMatch(store.getState());
  };
  const stop = store.subscribe((s, prev) => {
    const changed = s.players !== prev.players || s.phase !== prev.phase || s.shop !== prev.shop || s.lootOrbs !== prev.lootOrbs;
    if (changed && !timer && canSave(s)) timer = setTimeout(flush, WRITE_EVERY_MS);
  });
  const onHide = () => {
    if (document.visibilityState === "hidden") flush();
  };
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", onHide);
  return () => {
    stop();
    flush();
    window.removeEventListener("pagehide", flush);
    document.removeEventListener("visibilitychange", onHide);
  };
}
