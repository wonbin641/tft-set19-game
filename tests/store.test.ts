import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GameStoreState } from "@/store/gameStore";

/** 브라우저 저장소를 흉내 낸다 */
class FakeStorage implements Storage {
  private map = new Map<string, string>();
  get length() { return this.map.size; }
  clear() { this.map.clear(); }
  getItem(k: string) { return this.map.get(k) ?? null; }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  removeItem(k: string) { this.map.delete(k); }
  setItem(k: string, v: string) { this.map.set(k, v); }
}

let storage: FakeStorage;
let open: Awaited<ReturnType<typeof load>>;

/** 새로 고침: 모듈을 처음부터 다시 읽는다(저장소만 남는다) */
async function load() {
  vi.resetModules();
  const { useGameStore } = await import("@/store/gameStore");
  const { startAutoSave } = await import("@/store/persist");
  const stop = startAutoSave(useGameStore);
  return { s: (): GameStoreState => useGameStore.getState(), set: useGameStore.setState, stop };
}

beforeEach(async () => {
  vi.useFakeTimers();
  storage = new FakeStorage();
  vi.stubGlobal("window", { localStorage: storage, addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal("document", { visibilityState: "visible", addEventListener() {}, removeEventListener() {} });
  open = await load();
});
afterEach(() => {
  open.stop();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const ticks = (n: number, dt = 1 / 20) => { for (let i = 0; i < n; i++) open.s().tickLoop(dt); };

describe("심각 5: 샌드박스에 다녀와도 경기가 그대로다", () => {
  it("전투 중에 다녀오면 그 전투가 멈췄던 시각부터 이어진다", () => {
    const { s } = open;
    s().startNewTournament("galaxy-prismatic-tour");
    s().startCombatNow();
    ticks(40);
    const before = { phase: s().phase, elapsed: s().combat!.elapsed, hp: s().combat!.internalUnits.map((u) => u.hp) };
    expect(before.phase).toBe("combat");
    s().setMode("sandbox");
    s().sandboxStartBattle();
    ticks(60);
    s().setMode("tournament");
    expect(s().phase).toBe("combat");
    expect(s().combat!.elapsed).toBe(before.elapsed);
    expect(s().combat!.internalUnits.map((u) => u.hp)).toEqual(before.hp);
    ticks(1200, 0.1);
    expect(s().phase).not.toBe("combat");
  });

  it("AI 관전 중에 다녀와도 관전으로 돌아와 초밥집을 지나 끝까지 간다", () => {
    const { s } = open;
    s().startAiSpectateMatch("galaxy-prismatic-tour");
    s().setAutoNextMatch(false);
    s().setCombatSpeed(8);
    s().setMode("sandbox");
    s().setMode("tournament");
    expect(s().mode).toBe("ai_spectate");
    for (let i = 0; i < 60_000 && !(s().stage > 2 || s().phase === "gameover"); i++) {
      if (s().phase === "planning") s().startCombatNow();
      s().tickLoop(0.1);
    }
    expect(s().stage).toBeGreaterThan(2);
  });
});

describe("보통 15: 하던 경기를 저장하고 이어서 한다", () => {
  const playToSave = () => {
    const { s } = open;
    s().startNewTournament("galaxy-prismatic-tour");
    for (let i = 0; i < 5; i++) s().buyShopSlot(i);
    vi.advanceTimersByTime(2000);
  };

  it("새로 고쳐도 같은 라운드, 같은 유닛과 골드로 이어진다", async () => {
    playToSave();
    const me = structuredClone(open.s().players[0]);
    open.stop();
    open = await load();
    expect(open.s().phase).toBe("lobby");
    open.s().resumeSavedMatch();
    const back = open.s().players[0];
    expect(open.s().phase).toBe("planning");
    expect([open.s().stage, open.s().round]).toEqual([1, 2]);
    expect(back.units).toEqual(me.units);
    expect([back.gold, back.hp, back.level, back.itemBench]).toEqual([me.gold, me.hp, me.level, me.itemBench]);
  });

  it("전투 중에 닫았으면 그 라운드의 준비 시간부터 다시 한다", async () => {
    playToSave();
    open.s().startCombatNow();
    ticks(20);
    vi.advanceTimersByTime(2000);
    open.stop();
    open = await load();
    open.s().resumeSavedMatch();
    expect(open.s().phase).toBe("planning");
    open.s().startCombatNow();
    expect(open.s().phase).toBe("combat");
  });

  it("망가졌거나 다른 버전인 저장은 읽지 않는다", async () => {
    playToSave();
    const key = storage.key(0)!;
    const good = storage.getItem(key)!;
    const { savedMatchInfo } = await import("@/store/persist");
    expect(savedMatchInfo()).not.toBeNull();
    for (const bad of ["{", "{}", good.replace('"version":1', '"version":99'), good.replace(/"units":\[/g, '"units":null,"x":[')]) {
      storage.setItem(key, bad);
      expect(savedMatchInfo()).toBeNull();
    }
  });

  it("경기가 끝나면 저장도 지운다", () => {
    playToSave();
    const { s, set } = open;
    expect(storage.length).toBeGreaterThan(0);
    set({ players: s().players.map((p) => (p.isHuman ? { ...p, hp: 1, units: [] } : p)), stage: 2, round: 1 });
    s().startCombatNow();
    for (let i = 0; i < 900 && s().phase !== "gameover"; i++) s().tickLoop(0.1);
    vi.advanceTimersByTime(3000);
    expect(s().phase).toBe("gameover");
    expect([...Array(storage.length)].map((_, i) => storage.key(i)).filter((k) => k?.includes("match"))).toEqual([]);
  });
});

describe("보통 1과 2: 사람의 조작", () => {
  it("같은 칸에 다시 놓아도 선택이 풀리지 않고, 옮기거나 팔 수 있다", () => {
    const { s } = open;
    s().startNewTournament("galaxy-prismatic-tour");
    const u = s().players[0].units.find((x) => x.boardPos)!;
    s().selectUnit(u.uid);
    s().quickToggleUnitBoardBench(u.uid);
    expect(s().players[0].units.find((x) => x.uid === u.uid)!.boardPos).toBeNull();
    s().moveUnitToBoard(u.uid, { row: 1, col: 2 });
    expect(s().players[0].units.find((x) => x.uid === u.uid)!.boardPos).toEqual({ row: 1, col: 2 });
    s().sellUnit(u.uid);
    expect(s().players[0].units.some((x) => x.uid === u.uid)).toBe(false);
  });
});

describe("가벼움 8: 준비 시간에 화면 상태를 매 장면 바꾸지 않는다", () => {
  it("보이는 초가 바뀔 때만 상태를 고친다", async () => {
    const { s } = open;
    s().startNewTournament("galaxy-prismatic-tour");
    const { useGameStore } = await import("@/store/gameStore");
    let changes = 0;
    const off = useGameStore.subscribe(() => { changes++; });
    for (let i = 0; i < 300; i++) s().tickLoop(1 / 60);
    off();
    expect(changes).toBeGreaterThanOrEqual(4);
    expect(changes).toBeLessThanOrEqual(7);
  });
});

describe("보통 8: AI 학습 기록", () => {
  it("빈 에이전트 8개짜리 파일은 거절하고, 지금 기록과 새 경기는 그대로다", async () => {
    const { s } = open;
    const ai = await import("@/ai/learningLeague");
    const before = ai.exportLeagueDbJson();
    for (const bad of [
      JSON.stringify({ agents: Array.from({ length: 8 }, () => ({})) }), "[]", "{", '{"agents":[]}',
      before.replace(/"elo": \d+/, '"elo": "높음"'),
      before.replace(/"agent_gamma_1"/, '"agent_beta"'),
    ]) {
      expect(() => ai.importLeagueDbJson(bad)).toThrow();
    }
    expect(ai.exportLeagueDbJson()).toBe(before);
    s().startNewTournament("galaxy-prismatic-tour");
    expect(s().players).toHaveLength(8);
  });

  it("이미 망가진 기록이 저장돼 있어도 기본값으로 시작하고, 원본은 옆에 남긴다", async () => {
    const ai = await import("@/ai/learningLeague");
    ai.saveLeagueDb(ai.createDefaultLeagueDb());
    const key = [...Array(storage.length)].map((_, i) => storage.key(i)!).find((k) => !k.includes("match"))!;
    const broken = JSON.stringify({ agents: Array.from({ length: 8 }, () => ({})) });
    storage.setItem(key, broken);
    open.stop();
    open = await load();
    open.s().startAiSpectateMatch("galaxy-prismatic-tour");
    expect(open.s().players).toHaveLength(8);
    expect([...Array(storage.length)].some((_, i) => storage.getItem(storage.key(i)!) === broken)).toBe(true);
  });

  it("v1.7.0에서 저장한 기록은 지우지 않고 그대로 읽고, 옛 규칙으로 배웠다고 알려 준다", async () => {
    const ai = await import("@/ai/learningLeague");
    const old = JSON.parse(ai.exportLeagueDbJson());
    delete old.rules;
    old.totalMatches = 12;
    old.agents[0].elo = 1337;
    const db = ai.importLeagueDbJson(JSON.stringify(old));
    expect(db.agents[0].elo).toBe(1337);
    expect(ai.isOldRulesDb(db)).toBe(true);
    expect(ai.isOldRulesDb(ai.resetLeagueDb())).toBe(false);
  });
});

describe("가벼움 5: 단축키", () => {
  it("Ctrl, Alt, Shift 조합과 길게 누르기는 게임이 쓰지 않는다", async () => {
    const { isPlainPress } = await import("@/hooks/useHotkeys");
    const plain = { ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false };
    expect(isPlainPress(plain)).toBe(true);
    for (const k of Object.keys(plain)) expect(isPlainPress({ ...plain, [k]: true }), k).toBe(false);
  });
});
