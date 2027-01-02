import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ALL_GALAXIES, getAllAugments, getAugmentDef, UNOFFERED_AUGMENTS } from "@/game/augmentsAndGalaxies";
import { isAugmentCombatImplemented, seededRandom, UNLOCKABLE_CHAMPIONS } from "@/game/combat";
import { getAllChampions, getChampionDef } from "@/game/champions";
import { getItemDef } from "@/game/items";
import {
  augmentProgress, getAugmentRule, isAugmentImplemented, isLockedToBoard, isShopClosed, offeredAugments, recordAction,
  runBuyHooks, runFightHooks, takeAugment, type CheatAction, type FightResult,
} from "@/game/match/augmentRules";
import { getMaxTeamSize, getPlayerMaxInterest, xpBuyCost, xpPerBuy } from "@/game/match/economy";
import { advanceRound, rollAugmentsFor } from "@/game/match/flow";
import { applyGalaxyStart } from "@/game/match/galaxyRules";
import { tickTimers } from "@/game/match/grants";
import { buildCarousel, carouselOrder, closeCarousel } from "@/game/match/loot";
import { setMatchRandom } from "@/game/match/random";
import { maxStarFor, sellUnitOf } from "@/game/match/roster";
import { payReroll } from "@/game/match/shop";
import type { PlayerState } from "@/game/types";
import { dealDamage } from "@/game/combat/damage";
import { makeMatch, makePlayer, onBoard, run, startFight, teamOf } from "./helpers";

beforeEach(() => setMatchRandom(seededRandom(5)));
afterEach(() => setMatchRandom(null));

const byName = (nameKo: string): string => {
  const a = getAllAugments().find((x) => x.nameKo === nameKo);
  if (!a) throw new Error(`증강을 찾을 수 없음: ${nameKo}`);
  return a.id;
};
const take = (nameKo: string, over: Partial<PlayerState> = {}) => {
  const p = makePlayer({ isHuman: true, level: 6, gold: 10, hp: 80, ...over });
  const m = makeMatch([p]);
  takeAugment(m, p, byName(nameKo));
  return { p, m };
};
const unitCosts = (p: PlayerState): number[] => p.units.map((u) => getChampionDef(u.defId)!.cost);
const all = (p: PlayerState) => p.units.length + p.pendingUnits.length;

describe("심각 3: 증강은 설명대로만 작동한다", () => {
  it("선택지에 나오는 증강은 모두 규칙이나 전투 효과가 있다", () => {
    const offered = offeredAugments();
    expect(offered.length).toBeGreaterThan(340);
    for (const a of offered) {
      expect(Boolean(getAugmentRule(a.id)) || isAugmentCombatImplemented(a.id), a.nameKo).toBe(true);
      expect(isAugmentImplemented(a.id), a.nameKo).toBe(true);
    }
  });

  it("아직 만들지 못한 증강은 사람에게도 봇에게도 나오지 않는다", () => {
    const hidden = new Set(Object.keys(UNOFFERED_AUGMENTS));
    expect(hidden.size).toBeGreaterThan(0);
    for (const a of [...offeredAugments(), ...offeredAugments(true)]) expect(hidden.has(a.id.toLowerCase())).toBe(false);
    const p = makePlayer({ level: 5 });
    for (let i = 0; i < 200; i++) {
      for (const a of rollAugmentsFor(p, "3-2", "gold")) expect(hidden.has(a.id.toLowerCase()), a.nameKo).toBe(false);
    }
  });

  it("모든 증강은 골라도 오류가 나지 않고, 준 것은 모두 게임에 있는 것이다", () => {
    for (const a of offeredAugments()) {
      const p = makePlayer({ isHuman: true, level: 7, gold: 30 });
      const m = makeMatch([p, makePlayer()]);
      takeAugment(m, p, a.id);
      for (let i = 0; i < 6; i++) { tickTimers(m, p, "pvp"); advanceRound(m); }
      expect(p.augments, a.nameKo).toContain(a.id.toLowerCase());
      expect(Number.isFinite(p.gold) && Number.isFinite(p.hp) && p.gold >= 0, a.nameKo).toBe(true);
      for (const id of p.itemBench) expect(getItemDef(id), `${a.nameKo}: ${id}`).toBeDefined();
      for (const u of p.units) expect(getChampionDef(u.defId), `${a.nameKo}: ${u.defId}`).toBeDefined();
    }
  });

  it("미래 집중: 체력 20을 잃고, 챔피언은 플레이어 전투 5번 뒤에 받는다", () => {
    const { p, m } = take("미래 집중");
    expect(p.hp).toBe(60);
    expect(unitCosts(p).filter((c) => c === 4)).toHaveLength(0);
    for (let i = 0; i < 4; i++) tickTimers(m, p, "pvp");
    expect(unitCosts(p).filter((c) => c === 4)).toHaveLength(0);
    tickTimers(m, p, "pvp");
    expect(unitCosts(p).filter((c) => c === 4)).toHaveLength(3);
  });

  it("왕관 증강은 설명에 적혀 있지 않으면 팀 규모를 늘리지 않는다", () => {
    const crowns = getAllAugments().filter((x) => x.nameKo.endsWith("왕관") && !x.descKo.includes("팀 규모"));
    expect(crowns.length).toBeGreaterThan(10);
    for (const a of crowns) {
      const p = makePlayer({ level: 6 });
      takeAugment(makeMatch([p]), p, a.id);
      expect(getMaxTeamSize(p), a.nameKo).toBe(6);
    }
  });

  it("투자 전략 II는 최대 이자를 2 올린다", () => {
    const before = getPlayerMaxInterest(makePlayer());
    expect(getPlayerMaxInterest(take("투자 전략 II").p)).toBe(before + 2);
  });

  it("설명에 적힌 챔피언을 준다: 사신, 일류 비트 왕관", () => {
    for (const name of ["사신", "일류 비트 왕관", "스타 제조기 머리띠"]) {
      const { p } = take(name);
      const desc = getAugmentDef(byName(name))!.descKo;
      expect(p.units.length, name).toBeGreaterThan(0);
      expect(p.units.some((u) => desc.includes(getChampionDef(u.defId)!.nameKo.split(" (")[0])), name).toBe(true);
    }
  });

  it("친구 만들기는 3성 챔피언을 주고, 넘치는 지팡이는 적힌 개수를 준다", () => {
    expect(take("친구 만들기").p.units.some((u) => u.star === 3)).toBe(true);
    expect(take("넘치는 지팡이").p.itemBench.filter((i) => i === "NeedlesslyLargeRod").length).toBeGreaterThanOrEqual(3);
  });

  it("피냐타는 거인의 허리띠 3개를 낀 훈련 봇을 준다", () => {
    const { p } = take("피냐타");
    expect(p.units.filter((u) => u.isDummy).map((u) => u.items)).toEqual([["GiantsBelt", "GiantsBelt", "GiantsBelt"]]);
  });

  it("고독한 방패는 가로 열에 혼자 선 가고일 돌갑옷 착용자에게 최대 체력 17%를 준다", () => {
    const hp = (augments: string[], mates: number) => {
      const units = [onBoard("DA_Taric19", 0, 3, 1, ["DA_GargoyleStoneplate"]), ...Array.from({ length: mates }, (_, i) => onBoard("DA_Ashe19", 0, i))];
      return startFight({ ally: units, allyAugments: augments }).internalUnits.find((u) => u.ownedUid === units[0].uid)!.maxHp;
    };
    const id = byName("고독한 방패").toLowerCase();
    expect(hp([id], 0) / hp([], 0)).toBeCloseTo(1.17, 2);
    expect(hp([id], 1)).toBe(hp([], 1));
  });

  it("돈 폭풍은 고르는 순간이 아니라 라운드마다 골드를 준다", () => {
    const gain = (name: string | null) => {
      const p = makePlayer({ isHuman: true, gold: 0, level: 6 });
      const m = makeMatch([p], { stage: 3, round: 2 });
      if (name) takeAugment(m, p, byName(name));
      const start = p.gold;
      advanceRound(m);
      return p.gold - start;
    };
    expect(gain("돈 폭풍")).toBeGreaterThanOrEqual(gain(null) + 5);
  });
});

describe("보통 7: 은하계 보너스가 제때 온다", () => {
  /** 1-4부터 5-1까지 진행하며 라운드별로 받은 것을 적는다 */
  const trace = (galaxyId: string) => {
    const p = makePlayer({ isHuman: true, gold: 0, level: 8 });
    const m = makeMatch([p], { galaxyId, stage: 1, round: 1 });
    applyGalaxyStart(m, p);
    const notes: Record<string, string[]> = {};
    m.notify = (text) => void (notes[`${m.stage}-${m.round}`] ??= []).push(text);
    const name = ALL_GALAXIES.find((g) => g.id === galaxyId)!.nameKo;
    for (let i = 0; i < 30 && !(m.stage === 5 && m.round > 1); i++) advanceRound(m);
    return Object.entries(notes).filter(([, t]) => t.some((x) => x.includes(name))).map(([at]) => at);
  };

  it.each([
    ["galaxy-gwens-gifts", ["2-1", "3-1"]],
    ["galaxy-star-attraction", ["3-1", "4-1"]],
    ["galaxy-beat-drop", ["2-1", "3-1", "4-1", "5-1"]],
    ["galaxy-gold-subscription", ["2-1", "3-1", "4-1", "5-1"]],
    ["galaxy-golden-finale", ["4-2"]],
  ])("%s: %j에 받는다", (id, when) => {
    expect(trace(id)).toEqual(when);
  });

  it("은하계 25종 모두 시작 보상에서 오류가 나지 않는다", () => {
    for (const g of ALL_GALAXIES) {
      const p = makePlayer();
      applyGalaxyStart(makeMatch([p], { galaxyId: g.id, stage: 1, round: 2 }), p);
      expect(all(p), g.nameKo).toBeGreaterThan(0);
    }
  });
});

describe("심각 3: 증강이 주는 훈련 봇", () => {
  const withBot = (nameKo: string) => {
    const { p } = take(nameKo);
    const rt = startFight({
      ally: p.units.map((u) => ({ ...u, boardPos: { row: 0, col: 3 }, benchSlot: null })),
      enemy: [onBoard("DA_Braum19", 0, 3, 2)],
      allyAugments: [byName(nameKo).toLowerCase()],
    });
    return { rt, bot: teamOf(rt, "ally")[0], foe: teamOf(rt, "enemy")[0] };
  };

  it("탑은 4초마다 적의 최대 체력 5%만큼 고정 피해를 준다", () => {
    const { rt, foe } = withBot("탑");
    Object.assign(foe, { noBasicAttack: true, noMana: true });
    run(rt, 4.1);
    expect((foe.maxHp - foe.hp) / foe.maxHp).toBeCloseTo(0.05, 2);
  });

  it("피냐타는 쓰러뜨린 마지막 피해까지 세어 700마다 1골드를 준다", () => {
    const { rt, bot, foe } = withBot("피냐타");
    dealDamage(rt, foe, bot, 699, "true", { crit: false });
    expect(rt.teams.ally.report.gold).toBe(0);
    dealDamage(rt, foe, bot, 5000, "true", { crit: false });
    expect(bot.alive).toBe(false);
    expect(rt.teams.ally.report.gold).toBe(Math.floor(5699 / 700));
  });
});

describe("심각 3: 상점, 공동 선택, 판매 규칙을 바꾸는 증강", () => {
  const fight = (over: Partial<FightResult> = {}): FightResult => ({
    won: true, lost: false, isPve: false, opponent: null, opponentHp: 50, survivors: 3, damageToPlayer: 10,
    report: { gold: 0, xp: 0, units: [], counters: {}, firstKillDefId: null } as unknown as FightResult["report"],
    fielded: [], traits: [], ...over,
  });

  it("프리즘 티켓: 새로고침의 45%쯤이 무료 새로고침을 돌려준다", () => {
    const { p, m } = take("프리즘 티켓", { gold: 100_000 });
    let free = 0;
    for (let i = 0; i < 2000; i++) {
      p.freeRerolls = 0;
      payReroll(m, p);
      free += p.freeRerolls;
    }
    expect(free / 2000).toBeGreaterThan(0.41);
    expect(free / 2000).toBeLessThan(0.49);
  });

  it("유리한 조건: 공동 선택에서 고르지 않고 체력 6, 8골드와 남은 챔피언을 받는다", () => {
    const { p, m } = take("유리한 조건");
    expect(carouselOrder(m)).not.toContain(p);
    const before = { hp: p.hp, gold: p.gold, units: all(p) };
    closeCarousel(m, buildCarousel(m));
    expect([p.hp - before.hp, p.gold - before.gold, all(p) - before.units]).toEqual([6, 8, 1]);
  });

  it("젊음, 광란, 자유: 체력이 가장 높아도 맨 먼저 고른다", () => {
    const { p, m } = take("젊음, 광란, 자유", { hp: 100 });
    m.players.push(makePlayer({ hp: 5 }));
    expect(carouselOrder(m)[0]).toBe(p);
  });

  it("단일 조합 사수: 싸운 챔피언은 묶이고 전투마다 1%씩 강해진다", () => {
    const { p, m } = take("단일 조합 사수");
    const u = onBoard("DA_Ashe19", 3, 3);
    p.units.push(u);
    runFightHooks(m, p, fight({ fielded: [u.uid] }));
    runFightHooks(m, p, fight({ fielded: [u.uid] }));
    expect(isLockedToBoard(p, u)).toBe(true);
    expect(u.growth).toMatchObject({ hpPct: 2, adPct: 2, ap: 2 });
  });

  it("슬쩍하기: 처음 처치한 챔피언을 받고, 21골드어치가 되면 도적의 장갑을 받는다", () => {
    const { p, m } = take("슬쩍하기");
    const kill = (id: string) => {
      const r = fight();
      r.report.firstKillDefId = id;
      runFightHooks(m, p, r);
    };
    for (let i = 0; i < 4; i++) kill("DA_Nidalee19");
    expect(all(p)).toBeGreaterThan(0);
    expect(p.itemBench).not.toContain("DA_ThiefsGloves");
    kill("DA_Ashe19");
    kill("DA_Ashe19");
    expect(p.itemBench).toContain("DA_ThiefsGloves");
  });

  it("높은 곳을 향해: 서로 다른 해금 5단계를 처음 두 번 살 때만 아이템과 7골드를 준다", () => {
    const { p, m } = take("높은 곳을 향해");
    const five = getAllChampions().filter((c) => c.cost === 5 && UNLOCKABLE_CHAMPIONS.has(c.id)).slice(0, 3);
    expect(five).toHaveLength(3);
    const gold = p.gold;
    for (const c of [five[0], five[0], five[1], five[2]]) runBuyHooks(m, p, onBoard(c.id));
    expect(p.gold - gold).toBe(14);
    expect(p.itemBench).toHaveLength(2);
  });

  it("치트 코드: 적힌 순서대로 행동하면 등급마다 보상을 준다", () => {
    for (const name of ["치트 코드", "치트 코드 II", "치트 코드 III"]) {
      const { p, m } = take(name);
      const ko: Record<string, CheatAction> = { 구매: "B", 경험치: "X", 새로고침: "R", 판매: "S" };
      const steps = augmentProgress(p, byName(name))!.replace(/ \(.*/, "").split(" → ").map((s) => ko[s]);
      const before = JSON.stringify([p.gold, p.xp, p.level, p.freeRerolls, p.itemBench, all(p), p.pendingChoices.length]);
      for (const s of steps) recordAction(m, p, s);
      expect(JSON.stringify([p.gold, p.xp, p.level, p.freeRerolls, p.itemBench, all(p), p.pendingChoices.length]), name).not.toBe(before);
    }
  });

  it("경험치: 레벨 업!은 살 때 2를 더 주고, 출세가도는 값이 1 싸다", () => {
    expect(xpPerBuy(take("레벨 업!").p)).toBe(xpPerBuy(makePlayer()) + 2);
    expect(xpBuyCost(take("출세가도").p, "galaxy-prismatic-tour")).toBe(xpBuyCost(makePlayer(), "galaxy-prismatic-tour") - 1);
  });

  it("시간 건너뛰기: 3라운드 동안 상점이 닫혔다가 다시 열린다", () => {
    const { p, m } = take("시간 건너뛰기");
    expect(isShopClosed(p)).toBe(true);
    for (let i = 0; i < 3; i++) tickTimers(m, p, "round");
    expect(isShopClosed(p)).toBe(false);
  });

  it("재활용 쓰레기통: 팔면 완성 아이템이 조합 아이템 2개로 나뉜다", () => {
    const { p, m } = take("재활용 쓰레기통");
    p.itemBench = [];
    const u = onBoard("DA_Ashe19", 3, 3, 1, ["DA_InfinityEdge"]);
    p.units.push(u);
    sellUnitOf(m, p, u.uid);
    expect([...p.itemBench].sort()).toEqual(["BFSword", "SparringGloves"]);
  });

  it("복제기 거래: 3성으로 올라가지 않는다", () => {
    const { p } = take("복제기 거래");
    expect(maxStarFor(p)).toBe(2);
    expect(maxStarFor(makePlayer())).toBe(3);
  });
});
