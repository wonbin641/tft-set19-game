import { getChampionDef } from "../champions";
import { BOOST_DATA } from "../itemData";
import { getEmblemItems } from "../items";
import { atBreakpoint, HYPERPOP, PRODUCER_BANDS, TRUE_DAMAGE } from "../traitData";
import { breakpointOf, getTraitNameKo, resolveBoardTraits } from "../traits";
import type { Grant, OwnedUnit, PlayerState } from "../types";
import { type FightResult, tdOrderOf } from "./augmentRules";
import { type MatchCtx, tell } from "./context";
import { applyGrants, reward } from "./grants";
import {
  anvil, BIT8_REWARDS, BLING_REWARDS, collabOrb, comp, cost, gold, hp, HYPE_REWARDS, item, lesser,
  SMEECH_EMBLEM_GOALS, unit, xp,
} from "./lootTables";
import { pick, shuffle } from "./random";
import { drawFromPoolByLevel, returnToPool } from "./roster";

const state = (p: PlayerState, key: string): number => p.traitState[key] ?? 0;
const bump = (p: PlayerState, key: string, n: number): number => (p.traitState[key] = state(p, key) + n);

/** 전투에 들어가기 전에 특성 계산에 쓰는 값을 맞춘다 */
export function syncTraitState(p: PlayerState): void {
  p.traitState.threeStars = new Set(
    p.units.filter((u) => u.star >= 3 && !u.isDummy && u.defId !== "DA_Seraphine19_Indie").map((u) => u.defId),
  ).size;
}

/** 지금 보드에서 활성화된 특성의 단계 */
export function boardBreakpoint(p: PlayerState, traitEn: string): number {
  const board = p.units.filter((u) => u.boardPos);
  return breakpointOf(resolveBoardTraits(board, { traitState: p.traitState, augments: p.augments }).summaries, traitEn);
}

/** 누적값이 기준을 넘을 때마다 보상을 준다 */
function crossed(before: number, now: number, table: readonly (readonly [number, Grant[]])[]): Grant[] {
  return table.filter(([goal]) => before < goal && now >= goal).flatMap(([, g]) => g);
}

// ------------------------------------------------------------ 전투가 끝난 뒤

export function runTraitRewards(m: MatchCtx, p: PlayerState, r: FightResult): void {
  const c = r.report.counters;
  const bp = (name: string) => breakpointOf(r.traits, name);
  const fielded = p.units.filter((u) => r.fielded.includes(u.uid) && !u.isDummy);

  heartsteelHearts(m, p, r, bp("Heartsteel"));
  if (c.playerHeal) reward(m, p, "프리스타일", [hp(c.playerHeal)]);
  if (r.isPve) return;

  // 하이퍼팝: 별 등급과 처치 관여만큼 열광
  const hyper = atBreakpoint(HYPERPOP, bp("Hyperpop"));
  if (hyper) {
    const members = fielded.filter((u) => hasTrait(u, "Hyperpop"));
    const base = members.reduce((s, u) => s + [3, 6, 12, 40][u.star - 1], 0) + (c.hyperpopTakedowns ?? 0);
    const extra = bp("Hype Man") > 0 ? Math.floor(((c.hyperpopDealt ?? 0) + (c.hyperpopTaken ?? 0)) / 2500) : 0;
    const gain = Math.round(base * hyper.hype) + extra;
    const before = state(p, "hype");
    const got = crossed(before, bump(p, "hype", gain), HYPE_REWARDS);
    if (got.length > 0) reward(m, p, `하이퍼팝 열광 ${state(p, "hype")}`, got);
  }

  // 콜라보: 영감 7번마다 콜라보 챔피언
  if (bp("Collab") > 0) {
    const before = Math.floor(state(p, "inspired") / 7);
    const now = Math.floor(bump(p, "inspired", c.collabInspired ?? 0) / 7);
    for (let i = before; i < now; i++) reward(m, p, "콜라보 영감", collabCopies(m, p, fielded));
  }

  trueDamage(m, p, r, bp("True Damage"));
  ionicSpark(m, p, bp("Ionic Spark"));
  bandQuests(m, p, r, bp);

  // 인디: 상점 확률로 무작위 챔피언. 세라핀은 3성 챔피언 수에 따라 성장한다
  if (bp("Indie") + bp("Rising Star") + bp("Superstar") > 0) {
    const id = drawFromPoolByLevel(p.level, m.pool);
    if (id) {
      returnToPool(m.pool, id, 1);
      reward(m, p, "인디", [unit(id)]);
    }
  }
  if (bp("Rising Star") > 0 && !state(p, "risingPaid")) {
    p.traitState.risingPaid = 1;
    reward(m, p, "떠오르는 별", [lesser()]);
  }
  if (bp("Superstar") > 0 && !state(p, "superstarPaid")) {
    p.traitState.superstarPaid = 1;
    reward(m, p, "슈퍼스타", [anvil("component"), gold(5)]);
  }

  // 8비트: 최고 점수를 넘을 때마다
  if (c.bit8Score) {
    const before = state(p, "bit8Best");
    if (c.bit8Score > before) {
      p.traitState.bit8Best = Math.round(c.bit8Score);
      const got = crossed(before, c.bit8Score, BIT8_REWARDS);
      if (got.length > 0) reward(m, p, `8비트 최고 점수 ${Math.round(c.bit8Score).toLocaleString("ko-KR")}`, got);
    }
  }

  // 작곡가: 말자하와 싸운 스테이지마다 악기 하나 (최대 5개)
  if (bp("Composer") > 0 && state(p, "instruments") < 5 && state(p, "instrumentStage") !== m.stage) {
    p.traitState.instrumentStage = m.stage;
    bump(p, "instruments", 1);
    tell(m, p, `작곡가: 악기를 얻었습니다 (${state(p, "instruments")}/5)`, "purple");
  }

  // 음반 거물: 4라운드마다 계약 하나 더
  if (bp("Record Mogul") > 0) {
    if (state(p, "mogulContracts") === 0) p.traitState.mogulContracts = 1;
    else if (bump(p, "mogulRounds", 1) % 4 === 0) bump(p, "mogulContracts", 1);
  }

  // 스미치: 비트를 모으면 켜지지 않은 특성의 상징
  if (c.smeechBeats) {
    const before = state(p, "smeechBeats");
    const now = bump(p, "smeechBeats", c.smeechBeats);
    const times = SMEECH_EMBLEM_GOALS.filter((g) => before < g && now >= g).length;
    for (let i = 0; i < times; i++) {
      const off = getEmblemItems().filter((e) => e.grantedTraitEn && bp(e.grantedTraitEn) === 0);
      if (off.length > 0) reward(m, p, "스미치의 비트", [item(pick(off).id)]);
    }
  }
}

const hasTrait = (u: OwnedUnit, trait: string): boolean =>
  Boolean(getChampionDef(u.defId)?.traitsEn.includes(trait)) ||
  u.items.some((i) => getEmblemItems().find((e) => e.id === i)?.grantedTraitEn === trait);

function collabCopies(m: MatchCtx, p: PlayerState, fielded: OwnedUnit[]): Grant[] {
  const collab = resolveBoardTraits(fielded, { traitState: p.traitState, augments: p.augments }).collabUids;
  const members = fielded.filter((u) => collab.has(u.uid)).map((u) => u.defId);
  return collabOrb(m.stage).map((c) => {
    const same = members.filter((id) => getChampionDef(id)?.cost === c);
    return same.length > 0 ? unit(pick(same)) : cost(c);
  });
}

/**
 * HEARTSTEEL 하트 보상. 19.2b 에는 없는 이 게임 고유의 규칙이라 원래 수치를 그대로 둔다.
 */
function heartsteelHearts(m: MatchCtx, p: PlayerState, r: FightResult, bp: number): void {
  if (bp <= 0) return;
  const mult = bp >= 7 ? 2.4 : bp >= 5 ? 1.8 : bp >= 3 ? 1.25 : 1;
  p.heartsteelHearts += Math.round(((r.report.counters.kills ?? 0) * 4 + (r.won ? 8 : 22)) * mult);
  if (p.heartsteelHearts < 80) return;
  const money = Math.round(p.heartsteelHearts * 0.12);
  p.heartsteelHearts = 0;
  reward(m, p, "HEARTSTEEL 정산", [gold(money), comp()]);
}

// ------------------------------------------------------------ True Damage

function trueDamage(m: MatchCtx, p: PlayerState, r: FightResult, bp: number): void {
  const row = atBreakpoint(TRUE_DAMAGE, bp);
  if (!row) return;
  const sideB = state(p, "tdSideB") > 0;
  let gain = 0;
  if (!sideB) {
    gain = (r.report.counters.trueDamageKills ?? 0) * row.killBling + (r.won ? row.winBling : 0);
  } else if (r.lost) {
    gain = 22 + 4 * Math.max(0, -p.streak);
  } else if (r.won) {
    p.traitState.bling = Math.floor(state(p, "bling") * 0.9);
  }
  if (gain > 0) {
    bump(p, "bling", gain);
    bump(p, "blingTotal", gain);
  }
  if (sideB && bp >= 5) applyGrants(m, p, [hp(2), xp(2)]);

  // 프리즘 퀘스트: 정해진 순서대로 이기고 지기
  if (state(p, "questTrueDamage") && !state(p, "questTrueDamageDone") && bp >= 5 && (m.stage > 4 || m.round >= 2)) {
    const order = tdOrderOf(p);
    const mark = r.won ? "W" : "L";
    const step = state(p, "tdStep");
    p.traitState.tdStep = order[step] === mark ? step + 1 : order[0] === mark ? 1 : 0;
    if (state(p, "tdStep") >= order.length) {
      p.traitState.questTrueDamageDone = 1;
      tell(m, p, "True Damage 프리즘 퀘스트 완료!", "gold");
    }
  }

  if (bump(p, "blingRounds", 1) % 4 === 0) offerBling(m, p);
}

const blingTier = (p: PlayerState) => [...BLING_REWARDS].reverse().find(([need]) => state(p, "bling") >= need);

/** 4라운드마다: 모은 블링을 보상으로 바꾸거나 더 모은다 */
function offerBling(m: MatchCtx, p: PlayerState): void {
  const tier = blingTier(p);
  if (!tier) return;
  const bling = state(p, "bling");
  const cash = (g: Grant[]): Grant[] => [{ t: "state", key: "bling", n: 0, labelKo: "" }, ...g];
  const last = tier[0] === BLING_REWARDS[BLING_REWARDS.length - 1][0];
  if (!p.isHuman) {
    // 봇은 400 이상이거나 체력이 적을 때 바꾼다
    if (last || bling >= 400 || p.hp <= 40) reward(m, p, `블링 ${bling}`, cash(pick(tier[1])));
    return;
  }
  reward(m, p, "블링", [{
    t: "choice",
    titleKo: `블링 ${bling}개를 보상으로 바꿀까요?`,
    options: [
      ...shuffle(tier[1]).slice(0, 2).map((g) => ({ labelKo: "", grants: cash(g) })),
      { labelKo: "더 모으기", grants: [] },
    ],
  }]);
}

/** A면·B면을 바꾼다. 전투마다 한 번만 바꿀 수 있다 */
export function setTrueDamageSide(p: PlayerState, sideB: boolean): void {
  p.traitState.tdSideB = sideB ? 1 : 0;
}

// ------------------------------------------------------------ Ionic Spark 와 프리즘 퀘스트

function ionicSpark(m: MatchCtx, p: PlayerState, bp: number): void {
  if (bp < 7) return;
  // (7) 플레이어 대상 전투 2번마다 골드와 소모품. 골드 양은 공개된 값이 없어 4골드로 둔다
  if (bump(p, "ionicFights", 1) % 2 === 0) {
    const boosts = Object.keys(BOOST_DATA).filter((id) => id.includes("_Charm_"));
    reward(m, p, "팬들의 선물", [gold(4), item(pick(boosts))]);
  }
  if (!state(p, "questIonicOn") || state(p, "questIonic")) return;
  if (bump(p, "signatures", 1) >= 10) {
    p.traitState.questIonic = 1;
    tell(m, p, "앨범 사인 10개 완성! (10) Ionic Spark를 배치할 수 있습니다.", "gold");
  }
}

const HEARTSTEEL_GOALS: [string, string, number][] = [
  ["hsPhysical", "heartsteel_physical", 125_000],
  ["hsMagic", "heartsteel_magic", 75_000],
  ["hsMitigated", "heartsteelMitigated", 130_000],
  ["hsHealed", "heartsteelHealed", 32_000],
];
function bandQuests(m: MatchCtx, p: PlayerState, r: FightResult, bp: (t: string) => number): void {
  const c = r.report.counters;
  if (state(p, "questHeartsteel") && !state(p, "questHeartsteelDone") && bp("Heartsteel") >= 7) {
    for (const [key, counter] of HEARTSTEEL_GOALS) bump(p, key, c[counter] ?? 0);
    if (HEARTSTEEL_GOALS.every(([key, , goal]) => state(p, key) >= goal)) {
      p.traitState.questHeartsteelDone = 1;
      tell(m, p, "HEARTSTEEL 프리즘 퀘스트 완료!", "gold");
    }
  }
  if (state(p, "questPentakill") && !state(p, "questPentakillDone")) {
    if (bp("Pentakill") >= 7) bump(p, "pentakillExecutes", c.pentakillExecutes ?? 0);
    if (state(p, "pentakillExecutes") >= 55 && p.level >= 10) {
      p.traitState.questPentakillDone = 1;
      tell(m, p, "펜타킬 프리즘 퀘스트 완료!", "gold");
    }
  }
}

// ------------------------------------------------------------ 준비 시간: 처음 켜진 특성의 선택

/** 고풍 (4) 를 처음 켜면 두루마리 2개 중 1개를 고른다 */
export function offerTraitChoices(m: MatchCtx, p: PlayerState): void {
  if (state(p, "gufengScroll") || state(p, "gufengAsked") || boardBreakpoint(p, "Gu Feng") < 4) return;
  p.traitState.gufengAsked = 1;
  const pickOne = (n: number, labelKo: string): Grant => ({ t: "state", key: "gufengScroll", n, labelKo });
  reward(m, p, "고풍", [{
    t: "choice",
    titleKo: "고풍 두루마리",
    options: [
      { labelKo: "야수의 두루마리: 가장 강한 고풍 챔피언 공격력·주문력 20%, 모든 피해 흡혈 15%, 초당 마나 3", grants: [pickOne(1, "야수의 두루마리")] },
      { labelKo: "천상의 기도: 라운드마다 추천 아이템 1개", grants: [pickOne(2, "천상의 기도")] },
    ],
  }]);
}

// ------------------------------------------------------------ 화면에 보여 줄 진행도

/** 특성마다 모은 값을 한 줄로 */
export function traitProgress(p: PlayerState, traitEn: string): string | null {
  const n = (k: string) => Math.round(state(p, k)).toLocaleString("ko-KR");
  const next = <T,>(table: readonly (readonly [number, T])[], v: number) => table.find(([g]) => v < g)?.[0];
  switch (traitEn) {
    case "Hyperpop": {
      const goal = next(HYPE_REWARDS, state(p, "hype"));
      return state(p, "hype") > 0 ? `열광 ${n("hype")}${goal ? ` / 다음 보상 ${goal}` : ""}` : null;
    }
    case "True Damage": {
      const quest = state(p, "questTrueDamage")
        ? state(p, "questTrueDamageDone") ? " · 퀘스트 완료" : ` · 퀘스트 ${state(p, "tdStep")}/${tdOrderOf(p).length} (${[...tdOrderOf(p)].map((x) => (x === "W" ? "승" : "패")).join("")})`
        : "";
      return `${state(p, "tdSideB") ? "B면" : "A면"} · 블링 ${n("bling")} · 정산까지 ${4 - (state(p, "blingRounds") % 4)}번${quest}`;
    }
    case "Collab": return state(p, "inspired") > 0 ? `영감 ${state(p, "inspired") % 7}/7` : null;
    case "Ionic Spark":
      return state(p, "questIonicOn") ? (state(p, "questIonic") ? "사인 수집 완료" : `앨범 사인 ${n("signatures")}/10`) : null;
    case "Heartsteel": {
      const hearts = `하트 ${p.heartsteelHearts}/80`;
      if (!state(p, "questHeartsteel")) return hearts;
      if (state(p, "questHeartsteelDone")) return `${hearts} · 퀘스트 완료`;
      const done = HEARTSTEEL_GOALS.filter(([k, , g]) => state(p, k) >= g).length;
      return `${hearts} · 퀘스트 ${done}/4`;
    }
    case "Pentakill":
      return state(p, "questPentakill")
        ? state(p, "questPentakillDone") ? "퀘스트 완료" : `퀘스트 처형 ${n("pentakillExecutes")}/55, 레벨 ${p.level}/10`
        : null;
    case "8-Bit": return state(p, "bit8Best") > 0 ? `최고 점수 ${n("bit8Best")}` : null;
    case "Composer": return `악기 ${n("instruments")}/5`;
    case "Record Mogul": return `음반 계약 ${Math.max(1, state(p, "mogulContracts"))}장`;
    case "Producer": {
      const band = PRODUCER_BANDS[state(p, "producerBand") - 1];
      return band ? `참여 밴드: ${getTraitNameKo(band)}` : "참여 밴드: 자동";
    }
    case "Illbeats": {
      const set = ["mixAd", "mixAp", "mixHp", "mixGold"].map((k) => state(p, k));
      return set.some(Boolean) ? `공격력 ${set[0]} · 주문력 ${set[1]} · 체력 ${set[2]} · 골드 ${set[3]}` : "믹서: 자동";
    }
    default: return null;
  }
}

/** 전투가 남긴 영구 성장치와 누적값을 플레이어에게 옮긴다 */
export function applyReport(m: MatchCtx, p: PlayerState, r: FightResult): void {
  const rep = r.report;
  for (const u of p.units) {
    const add = rep.growth[u.uid];
    if (!add) continue;
    const g = { ...(u.growth ?? {}) };
    for (const [k, v] of Object.entries(add)) g[k] = (g[k] ?? 0) + v;
    u.growth = g;
  }
  for (const [key, v] of Object.entries(rep.counters)) {
    if (!key.startsWith("aug:")) continue;
    const [, id, name] = key.split(":");
    p.augState[id] = { ...(p.augState[id] ?? {}), [name]: (p.augState[id]?.[name] ?? 0) + v };
  }
  const grants: Grant[] = [
    ...(rep.gold > 0 ? [gold(rep.gold)] : []),
    ...(rep.xp > 0 ? [xp(rep.xp)] : []),
    ...rep.items.map((id) => item(id)),
    ...rep.units.map((u) => unit(u.defId, u.star)),
  ];
  if (grants.length > 0) reward(m, p, "전투 보상", grants);
}
