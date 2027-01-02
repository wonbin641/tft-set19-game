import { getChampionDef } from "../champions";
import {
  DUPLICATOR_ID, DUPLICATOR_LESSER_ID, DUPLICATOR_SMALL_ID, getArtifactItems, getCompletedCraftableItems,
  getComponentItems, getEmblemItems, getItemDef, getRadiantItems, getRadiantVersion,
} from "../items";
import { BOOST_DATA } from "../itemData";
import { recommendedItemsFor } from "../recommend";
import { getTraitNameKo } from "../traits";
import type { AnvilKind, ChoiceOption, Grant, PendingChoice, PlayerState, PlayerTimer, UnitCost } from "../types";
import { type MatchCtx, tell } from "./context";
import { getXpRequired, MAX_LEVEL } from "./economy";
import { makeUid, pick, rndInt, sample, shuffle } from "./random";
import { copiesOf, giveItem, grantUnit, pickChampion } from "./roster";

/** 체력이 0 아래로 내려가도 그대로 둔다(같은 라운드에 탈락한 사람끼리 순위를 가리는 데 쓴다) */
export function changePlayerHp(p: PlayerState, amount: number): void {
  p.hp += amount;
  p.maxHp = Math.max(p.maxHp, p.hp);
}

type LevelUpHook = (m: MatchCtx, p: PlayerState, level: number) => void;
let onLevelUp: LevelUpHook = () => {};
/** 레벨 업 때 발동하는 증강을 augmentRules 가 등록한다 */
export function setLevelUpHook(fn: LevelUpHook): void {
  onLevelUp = fn;
}

export function addXp(m: MatchCtx, p: PlayerState, amount: number): void {
  if (p.level >= MAX_LEVEL) return;
  p.xp += amount;
  while (p.level < MAX_LEVEL && p.xp >= getXpRequired(p.level)) {
    p.xp -= getXpRequired(p.level);
    p.level += 1;
    if (p.isHuman) m.sound("levelUp");
    onLevelUp(m, p, p.level);
  }
  if (p.level >= MAX_LEVEL) p.xp = 0;
}

const TANK_ITEMS = [
  "DA_WarmogsArmor", "DA_GargoyleStoneplate", "DA_DragonsClaw", "DA_BrambleVest", "DA_SpiritVisage",
  "DA_SteadfastHeart", "DA_ProtectorsVow", "DA_SunfireCape", "DA_Evenshroud", "DA_Crownguard",
];
const GOLD_ARTIFACTS = ["DA_Artifact_GoldCollector", "DA_Artifact_GamblersBlade", "DA_Artifact_MogulsMail"];

type RandomKind = Extract<Grant, { t: "random" }>["kind"];
const idsOf = (list: { id: string }[]) => list.map((i) => i.id);

function randomPool(kind: RandomKind): string[] {
  switch (kind) {
    case "component": return idsOf(getComponentItems(false));
    case "completed": return idsOf(getCompletedCraftableItems());
    case "emblem": return idsOf(getEmblemItems());
    case "artifact": return idsOf(getArtifactItems());
    case "radiant": return idsOf(getRadiantItems());
    case "tankItem": return TANK_ITEMS.filter((id) => getItemDef(id));
    case "boost": return Object.keys(BOOST_DATA).filter((id) => id.includes("_Boost_"));
    case "duplicator": return [DUPLICATOR_SMALL_ID, DUPLICATOR_LESSER_ID, DUPLICATOR_ID];
  }
}

const RANDOM_KO: Record<RandomKind, string> = {
  component: "무작위 조합 아이템",
  completed: "무작위 완성 아이템",
  emblem: "무작위 상징",
  artifact: "무작위 유물",
  radiant: "무작위 찬란한 아이템",
  tankItem: "무작위 탱커 아이템",
  boost: "능력치 강화 소모품",
  duplicator: "무작위 챔피언 복제기",
};
export const ANVIL_KO: Record<AnvilKind, string> = {
  component: "조합 아이템 모루",
  completed: "완성 아이템 모루",
  artifact: "유물 모루",
  goldArtifact: "골드를 만드는 유물",
  radiant: "찬란한 아이템 모루",
  lucky: "행운의 아이템 상자",
  luckyRadiant: "찬란한 행운의 아이템 상자",
};

const times = (n: number | undefined, unit = "개") => ((n ?? 1) > 1 ? ` ${n}${unit}` : "");
const stars = (s?: number) => ((s ?? 1) > 1 ? `${s}성 ` : "");

export function describeGrant(g: Grant): string {
  switch (g.t) {
    case "gold": return `${g.n}골드`;
    case "xp": return `경험치 ${g.n}`;
    case "reroll": return `새로고침 ${g.n}회`;
    case "hp": return `플레이어 체력 ${g.n > 0 ? "+" : ""}${g.n}`;
    case "item": return `${getItemDef(g.id)?.nameKo ?? g.id}${times(g.n)}`;
    case "random": return `${RANDOM_KO[g.kind]}${times(g.n)}`;
    case "craftedFrom": return `${getItemDef(g.id)?.nameKo ?? ""}(으)로 만드는 완성 아이템${times(g.n)}`;
    case "anvil": return `${ANVIL_KO[g.kind]}${times(g.n)}`;
    case "unit": return `${stars(g.star)}${getChampionDef(g.id)?.nameKo ?? g.id}${times(g.n, "명")}`;
    case "cost": return `${stars(g.star)}${g.cost}단계 챔피언${times(g.n, "명")}`;
    case "traitUnits": return `${getTraitNameKo(g.trait)} 챔피언 ${g.n}명`;
    case "later": return `${g.timer.left}${g.timer.when === "pvp" ? "번의 플레이어 대상 전투" : g.timer.when === "stage" ? "스테이지" : "라운드"} 뒤 ${describeGrants(g.timer.grants)}`;
    case "dummy": return getChampionDef(g.id)?.nameKo ?? "훈련 봇";
    case "state":
    case "fielded": return g.labelKo;
    case "choice": return g.titleKo;
  }
}
export const describeGrants = (gs: readonly Grant[]): string => gs.map(describeGrant).filter(Boolean).join(", ");

/** 전장의 챔피언에게 어울리는 완성 아이템을 앞에 둔 목록 */
function luckyItems(p: PlayerState, radiant: boolean): string[] {
  const fielded = [...p.units]
    .filter((u) => !u.isDummy)
    .sort((a, b) => Number(!a.boardPos) - Number(!b.boardPos) || copiesOf(b.star) - copiesOf(a.star));
  const out: string[] = [];
  for (let rank = 0; rank < 4 && out.length < 8; rank++) {
    for (const u of fielded) {
      const def = getChampionDef(u.defId);
      const id = def ? recommendedItemsFor(def)[rank] : undefined;
      const final = id && radiant ? getRadiantVersion(id)?.id : id;
      if (final && getItemDef(final) && !out.includes(final)) out.push(final);
    }
  }
  for (const id of shuffle(randomPool(radiant ? "radiant" : "completed"))) {
    if (out.length >= 8) break;
    if (!out.includes(id)) out.push(id);
  }
  return sample(out.slice(0, 8), 5);
}

function anvilOptions(p: PlayerState, kind: AnvilKind): ChoiceOption[] {
  const ids =
    kind === "component" ? sample(randomPool("component"), 4)
      : kind === "completed" ? sample(randomPool("completed"), 5)
        : kind === "artifact" ? sample(randomPool("artifact"), 4)
          : kind === "goldArtifact" ? GOLD_ARTIFACTS.filter((id) => getItemDef(id))
            : kind === "radiant" ? sample(randomPool("radiant"), 5)
              : luckyItems(p, kind === "luckyRadiant");
  return ids.map((id) => ({ labelKo: getItemDef(id)?.nameKo ?? id, grants: [{ t: "item", id }] }));
}

function openChoice(m: MatchCtx, p: PlayerState, titleKo: string, options: ChoiceOption[], then?: Grant[]): void {
  if (options.length === 0) return;
  const named = options.map((o) => ({ ...o, labelKo: o.labelKo || describeGrants(o.grants) }));
  const choice: PendingChoice = { id: makeUid("choice"), titleKo, options: named, ...(then ? { then } : {}) };
  if (p.isHuman) {
    p.pendingChoices.push(choice);
    return;
  }
  const index = botChoiceIndex(p, options);
  applyGrants(m, p, [...options[index].grants, ...(then ?? [])]);
}

/** 봇은 목표 덱에서 쓰는 아이템·챔피언이 있으면 그것을, 없으면 첫 번째를 고른다 */
function botChoiceIndex(p: PlayerState, options: ChoiceOption[]): number {
  const wanted = new Set(
    p.units.flatMap((u) => {
      const def = getChampionDef(u.defId);
      return def ? recommendedItemsFor(def).slice(0, 4) : [];
    }),
  );
  const owned = new Set(p.units.map((u) => u.defId));
  const index = options.findIndex((o) =>
    o.grants.some((g) => (g.t === "item" && wanted.has(g.id)) || (g.t === "unit" && owned.has(g.id))),
  );
  return index >= 0 ? index : rndInt(0, options.length - 1);
}

export function resolveChoice(m: MatchCtx, p: PlayerState, choiceId: string, index: number): boolean {
  const choice = p.pendingChoices.find((c) => c.id === choiceId);
  const option = choice?.options[index];
  if (!choice || !option) return false;
  p.pendingChoices = p.pendingChoices.filter((c) => c.id !== choiceId);
  applyGrants(m, p, [...option.grants, ...(choice.then ?? [])]);
  return true;
}

export function applyGrants(m: MatchCtx, p: PlayerState, grants: readonly Grant[]): void {
  for (const g of grants) applyGrant(m, p, g);
}

function applyGrant(m: MatchCtx, p: PlayerState, g: Grant): void {
  const n = "n" in g && typeof g.n === "number" ? g.n : 1;
  switch (g.t) {
    case "gold":
      p.gold = Math.max(0, p.gold + g.n);
      break;
    case "xp":
      addXp(m, p, g.n);
      break;
    case "reroll":
      p.freeRerolls += g.n;
      break;
    case "hp":
      // 체력을 내는 보상으로는 탈락하지 않는다
      changePlayerHp(p, g.n < 0 ? Math.max(g.n, 1 - p.hp) : g.n);
      break;
    case "item":
      for (let i = 0; i < n; i++) giveItem(p, g.id);
      break;
    case "random": {
      const pool = g.from ?? randomPool(g.kind);
      const ids = g.distinct ? sample(pool, n) : Array.from({ length: n }, () => pick(pool));
      for (const id of ids) giveItem(p, id);
      break;
    }
    case "craftedFrom": {
      const made = getCompletedCraftableItems().filter((i) => i.components?.includes(g.id));
      for (let i = 0; i < n && made.length > 0; i++) giveItem(p, pick(made).id);
      break;
    }
    case "anvil":
      for (let i = 0; i < n; i++) openChoice(m, p, ANVIL_KO[g.kind], anvilOptions(p, g.kind), g.then);
      break;
    case "choice":
      openChoice(m, p, g.titleKo, g.options);
      break;
    case "unit":
      for (let i = 0; i < n; i++) grantUnit(m, p, g.id, g.star ?? 1);
      break;
    case "cost": {
      const star = g.star ?? 1;
      const find = () => pickChampion(m.pool, { cost: g.cost, trait: g.trait, nonTank: g.nonTank, copies: copiesOf(star) });
      let id = find();
      for (let i = 0; i < n; i++) {
        if (i > 0 && !g.same) id = find();
        if (id) grantUnit(m, p, id, star);
      }
      break;
    }
    case "traitUnits": {
      const used: string[] = [];
      for (let i = 0; i < n; i++) {
        const costs = ([1, 2, 3, 4, 5] as UnitCost[]).filter((c) => c <= (g.maxCost ?? 3));
        const list = costs.flatMap((cost) => {
          const id = pickChampion(m.pool, { cost, trait: g.trait, exclude: used });
          return id ? [id] : [];
        });
        if (list.length === 0) break;
        const id = pick(list);
        used.push(id);
        grantUnit(m, p, id, 1);
      }
      break;
    }
    case "later":
      addTimer(p, g.timer);
      break;
    case "dummy":
      grantUnit(m, p, g.id, g.star ?? 1, g.items ?? []);
      break;
    case "state":
      if (g.key === "radiantAll") {
        makeAllRadiant(p);
        break;
      }
      p.traitState[g.key] = (g.add ? (p.traitState[g.key] ?? 0) : 0) + g.n;
      break;
    case "fielded":
      for (const u of p.units) {
        if (!u.boardPos || u.isDummy) continue;
        u.growth = { ...(u.growth ?? {}), [g.key]: (u.growth?.[g.key] ?? 0) + g.n };
      }
      break;
  }
}

/** 가진 완성 아이템을 모두 찬란한 아이템으로 바꾼다 */
function makeAllRadiant(p: PlayerState): void {
  const up = (id: string) => (getItemDef(id)?.category === "item" ? (getRadiantVersion(id)?.id ?? id) : id);
  p.itemBench = p.itemBench.map(up);
  for (const u of p.units) u.items = u.items.map(up);
}

/** 보상을 주고 무엇을 받았는지 알린다 */
export function reward(m: MatchCtx, p: PlayerState, source: string, grants: readonly Grant[]): void {
  if (grants.length === 0) return;
  applyGrants(m, p, grants);
  tell(m, p, `${source}: ${describeGrants(grants)}`, "purple");
}

export function addTimer(p: PlayerState, timer: PlayerTimer): void {
  p.timers.push({ ...timer });
}

/** 기다리던 보상의 남은 횟수를 하나 줄이고, 다 된 것을 지급한다 */
export function tickTimers(m: MatchCtx, p: PlayerState, when: PlayerTimer["when"], by = 1): void {
  const due: PlayerTimer[] = [];
  const keep: PlayerTimer[] = [];
  for (const t of p.timers) {
    if (t.when !== when) {
      keep.push(t);
      continue;
    }
    const left = t.left - by;
    if (left > 0) {
      keep.push({ ...t, left });
      continue;
    }
    due.push(t);
    const moreTimes = t.times === undefined ? undefined : t.times - 1;
    if (t.repeat && moreTimes !== 0) {
      keep.push({ ...t, left: t.repeat, ...(moreTimes === undefined ? {} : { times: moreTimes }) });
    }
  }
  p.timers = keep;
  for (const t of due) reward(m, p, t.labelKo, t.grants);
}
