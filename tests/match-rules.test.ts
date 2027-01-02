import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getChampionDef, getChampionsByCost } from "@/game/champions";
import { createCombatRuntime, seededRandom, stepCombat, type CombatRuntime } from "@/game/combat";
import { MAX_ITEM_BENCH } from "@/game/hex";
import { canEquipItem, getItemDef, isThiefsGloves, MAGNETIC_REMOVER_ID, REFORGER_ID } from "@/game/items";
import { runBotTurn } from "@/game/match/bots";
import { getMaxTeamSize, stageBaseDamage, usedTeamSlots } from "@/game/match/economy";
import { applyItemToUnit } from "@/game/match/equip";
import { advanceRound, compareEliminated, lockBoards, settleFights, type Fight } from "@/game/match/flow";
import { buildCarousel, closeCarousel, takeCarouselEntry } from "@/game/match/loot";
import { setMatchRandom } from "@/game/match/random";
import { createInitialPool, sellUnitOf } from "@/game/match/roster";
import { buyChampion } from "@/game/match/shop";
import { brainFinder, createLeagueBots, playSelfMatch } from "@/ai/selfPlay";
import { createDefaultLeagueDb } from "@/ai/leagueDb";
import type { PlayerState } from "@/game/types";
import { makeMatch, makePlayer, onBench, onBoard } from "./helpers";

beforeEach(() => setMatchRandom(seededRandom(21)));
afterEach(() => setMatchRandom(null));

/** 정해진 승자로 끝난 전투 */
function finished(home: PlayerState, away: PlayerState, winner: CombatRuntime["winner"]): Fight {
  const rt = createCombatRuntime({
    allyBoardUnits: home.units, enemyBoardUnits: away.units, opponentId: away.id, opponentName: away.name, stage: 4, seed: 1, silent: true,
  });
  stepCombat(rt, 1 / 60);
  rt.finished = true;
  rt.winner = winner;
  return { id: home.id, homeId: home.id, awayId: away.id, isGhost: false, isPve: false, rt };
}

describe("심각 4: 같은 라운드에 함께 탈락할 때의 순위", () => {
  const board = () => [onBoard("DA_Braum19", 0, 3)];
  const four = (hp: number[]) => hp.map((x, i) => makePlayer({ id: `p${i}`, name: `p${i}`, isHuman: i === 0, hp: x, units: board() }));

  it("체력이 더 많이 남았던 사람이 더 높은 순위를 받는다(사람이라고 낮아지지 않는다)", () => {
    const [me, a, bot, b] = four([8, 60, 1, 60]);
    const m = makeMatch([me, a, bot, b], { stage: 4 });
    settleFights(m, [finished(a, me, "ally"), finished(b, bot, "ally")]);
    expect(me.eliminatedRank).toBe(3);
    expect(bot.eliminatedRank).toBe(4);
  });

  it("마지막 두 명이 비겨 함께 쓰러지면 체력이 많던 쪽이 이긴다", () => {
    for (const [mine, theirs, rank] of [[9, 3, 1], [3, 9, 2]] as const) {
      const [me, foe] = four([mine, theirs]);
      settleFights(makeMatch([me, foe], { stage: 5 }), [finished(me, foe, "draw")]);
      expect(me.eliminatedRank).toBe(rank);
      expect(foe.eliminatedRank).toBe(3 - rank);
    }
  });

  it("깎인 뒤의 체력이 같으면 라운드 전의 체력으로 정한다", () => {
    expect(compareEliminated({ hp: -5, before: 3 }, { hp: -5, before: 9 })).toBeLessThan(0);
    expect(compareEliminated({ hp: -9, before: 20 }, { hp: -2, before: 1 })).toBeLessThan(0);
  });
});

describe("보통 2: 전투 중에 산 유닛", () => {
  it("전장의 유닛은 그대로 두고, 전투가 끝난 준비 시간에 합쳐진다", () => {
    const p = makePlayer({ isHuman: true, gold: 50, level: 5, units: [onBoard("DA_Zoe19", 0, 1), onBoard("DA_Zoe19", 0, 2)] });
    const m = makeMatch([p], { inCombat: true });
    expect(typeof buyChampion(m, p, "DA_Zoe19")).toBe("object");
    expect(p.units.filter((u) => u.defId === "DA_Zoe19")).toHaveLength(3);
    m.inCombat = false;
    advanceRound(m);
    const zoe = p.units.filter((u) => u.defId === "DA_Zoe19");
    expect(zoe).toHaveLength(1);
    expect(zoe[0].star).toBe(2);
    expect(zoe[0].boardPos).not.toBeNull();
  });
});

describe("보통 3: 아이템 칸이 차도 아이템이 사라지지 않는다", () => {
  const full = () => Array.from({ length: MAX_ITEM_BENCH }, () => "ChainVest");
  const items = ["DA_Deathblade", "DA_InfinityEdge", "DA_GiantSlayer"];

  it("판매", () => {
    const u = onBench("DA_Ashe19", 0, 1, [...items]);
    const p = makePlayer({ units: [u], itemBench: full() });
    sellUnitOf(makeMatch([p]), p, u.uid);
    expect(p.itemBench).toHaveLength(MAX_ITEM_BENCH + 3);
    for (const id of items) expect(p.itemBench).toContain(id);
  });

  it("자석 제거기", () => {
    const u = onBench("DA_Ashe19", 0, 1, [...items]);
    const p = makePlayer({ units: [u], itemBench: [MAGNETIC_REMOVER_ID, ...full()] });
    expect(applyItemToUnit(makeMatch([p]), p, u.uid, 0).ok).toBe(true);
    expect(u.items).toEqual([]);
    expect(p.itemBench.filter((i) => items.includes(i))).toHaveLength(3);
  });
});

describe("가벼움 3: 봇도 사람과 같은 아이템 규칙을 따른다", () => {
  it("AI 경기를 끝까지 돌려도 어긋난 아이템 조합이 없다", () => {
    const bad: string[] = [];
    const m = playSelfMatch(createDefaultLeagueDb(), "galaxy-emblem-ensemble");
    for (const p of m.players) {
      for (const u of p.finalUnitsSnapshot ?? []) {
        u.items.forEach((id, i) => {
          const rest = u.items.filter((_, k) => k !== i);
          if (isThiefsGloves(id) ? rest.length > 0 : !canEquipItem(rest, getChampionDef(u.defId)!.traitsEn, id)) {
            bad.push(`${p.name} ${u.defId}: ${u.items.map((x) => getItemDef(x)?.nameKo).join("+")}`);
          }
        });
      }
    }
    expect(bad).toEqual([]);
    expect(new Set(m.players.map((p) => p.eliminatedRank)).size).toBe(8);
  });

  it("전략가의 왕관은 보드의 유닛이 껴야 팀 규모가 는다", () => {
    const held = makePlayer({ level: 5, itemBench: ["DA_TacticiansCrown"], units: [onBoard("DA_Ashe19", 3, 3)] });
    const worn = makePlayer({ level: 5, units: [onBoard("DA_Ashe19", 3, 3, 1, ["DA_TacticiansCrown"])] });
    const benched = makePlayer({ level: 5, units: [onBench("DA_Ashe19", 0, 1, ["DA_TacticiansCrown"])] });
    expect([held, worn, benched].map(getMaxTeamSize)).toEqual([5, 6, 5]);
  });

  it("봇의 차례가 끝나면 팀 규모를 넘지 않는다", () => {
    const db = createDefaultLeagueDb();
    const players = createLeagueBots(db, "galaxy-prismatic-tour");
    const m = makeMatch(players, { stage: 3, round: 2 });
    const brain = brainFinder(db);
    for (const p of players) {
      Object.assign(p, { gold: 40, level: 6, itemBench: ["DA_TacticiansCrown", "BFSword", "RecurveBow"] });
      runBotTurn(m, p, brain(p));
      expect(usedTeamSlots(p)).toBeLessThanOrEqual(getMaxTeamSize(p));
    }
  });
});

describe("가벼움 6: 대전 속 작은 규칙", () => {
  it("스테이지별 기본 피해는 economy.json과 같다(3스테이지는 6)", () => {
    expect([2, 3, 4, 5, 6, 7].map(stageBaseDamage)).toEqual([2, 6, 7, 10, 12, 17]);
  });

  it("왕관을 재조합하면 줄어든 팀 규모만큼만 싸운다", () => {
    const units = [onBoard("DA_Ashe19", 3, 3, 1, ["DA_TacticiansCrown"]), onBoard("DA_Zoe19", 3, 2), onBoard("DA_Taric19", 0, 3)];
    const p = makePlayer({ isHuman: true, level: 2, units, itemBench: [REFORGER_ID] });
    const m = makeMatch([p]);
    expect(getMaxTeamSize(p)).toBe(3);
    expect(applyItemToUnit(m, p, units[0].uid, 0).ok).toBe(true);
    lockBoards(m);
    expect(p.units.filter((u) => u.boardPos)).toHaveLength(getMaxTeamSize(p));
    expect(p.units).toHaveLength(3);
  });

  it("초밥집: 자리가 없어도 챔피언을 잃지 않고, 공용 상점의 수가 맞는다", () => {
    const defs = getChampionsByCost(1).slice(0, 12);
    const units = defs.slice(0, 9).map((c, i) => onBench(c.id, i));
    const p = makePlayer({ isHuman: true, level: 1, units: [...units, onBoard(defs[9].id, 0, 3)] });
    const m = makeMatch([p], { stage: 2, round: 4 });
    const before = { ...m.pool };
    const entries = buildCarousel(m);
    const mine = entries.find((e) => !p.units.some((u) => u.defId === e.unitDefId))!;
    takeCarouselEntry(m, p, mine);
    closeCarousel(m, entries);
    expect(p.pendingUnits.map((u) => u.defId)).toEqual([mine.unitDefId]);
    for (const id of Object.keys(createInitialPool())) {
      expect(m.pool[id], id).toBe(before[id] - (id === mine.unitDefId ? 1 : 0));
    }
    sellUnitOf(m, p, units[0].uid);
    advanceRound(m);
    expect(p.pendingUnits).toEqual([]);
    expect(p.units.some((u) => u.defId === mine.unitDefId)).toBe(true);
  });
});
