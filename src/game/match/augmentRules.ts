import { getAllAugments, getAugmentDef, UNOFFERED_AUGMENTS } from "../augmentsAndGalaxies";
import { getAllChampions, getChampionDef } from "../champions";
import { isAugmentCombatImplemented, UNLOCKABLE_CHAMPIONS } from "../combat";
import { getCompletedCraftableItems, getComponentItems, getEmblemItems, getItemDef, getRadiantItems, getArtifactItems } from "../items";
import { recommendedItemsFor } from "../recommend";
import { DUMMY_ARMOR, DUMMY_DUMMIFY, DUMMY_OMELAS, DUMMY_PINATA, DUMMY_TOWER } from "../summons";
import { evaluateBoardTraits, getAllTraitNamesEn, getTraitNameKo } from "../traits";
import type {
  ActiveTraitSummary, AugmentTier, CombatTeamReport, Grant, OwnedUnit, PlayerState, UnitCost,
} from "../types";
import { alivePlayers, type MatchCtx, tell } from "./context";
import { addAugValue, augValue, has, setAugValue } from "./economy";
import { addXp, describeGrants, reward, setLevelUpHook } from "./grants";
import * as L from "./lootTables";
import { chance, pick, rndInt, sample } from "./random";
import { copiesOf, findFirstEmptyBoardCoord, giveItem, grantUnit, pickChampion, returnUnitCopiesToPool, setStarUpHook, takeFromPool } from "./roster";

const { gold, xp, reroll, hp, item, comp, full, emblem, artifact, anvil, unit, cost, later, remover, reforger, lesser, dup } = L;

/** 플레이어 대상 전투가 끝난 뒤 한 사람 쪽에서 본 결과 */
export interface FightResult {
  won: boolean;
  lost: boolean;
  isPve: boolean;
  opponent: PlayerState | null;
  /** 전투 전 상대의 체력 */
  opponentHp: number;
  /** 살아남은 내 챔피언 수 */
  survivors: number;
  /** 상대 플레이어에게 준 피해 */
  damageToPlayer: number;
  report: CombatTeamReport;
  /** 이번 전투에 나간 기물 uid */
  fielded: string[];
  /** 전투에서 활성화된 특성 */
  traits: ActiveTraitSummary[];
}

export interface AugmentRule {
  /** 고르는 순간 받는 것 */
  grants?: Grant[];
  /** 전투 중 효과는 combat/augmentEffects.ts 에 있다 */
  combat?: true;
  /** 이자·경험치 가격처럼 economy.ts, flow.ts, carousel.ts 등이 직접 확인하는 효과 */
  passive?: true;
  /** 사람이 직접 조작해야 뜻이 있어 봇은 고르지 않는다 */
  humanOnly?: true;
  onPick?: (m: MatchCtx, p: PlayerState) => void;
  onRound?: (m: MatchCtx, p: PlayerState) => void;
  onStage?: (m: MatchCtx, p: PlayerState) => void;
  /** 플레이어 대상 전투가 시작되는 라운드의 준비 시간 */
  onPvpRound?: (m: MatchCtx, p: PlayerState) => void;
  onPvpEnd?: (m: MatchCtx, p: PlayerState, r: FightResult) => void;
  onFightEnd?: (m: MatchCtx, p: PlayerState, r: FightResult) => void;
  onLevel?: (m: MatchCtx, p: PlayerState, level: number) => void;
  onStarUp?: (m: MatchCtx, p: PlayerState, u: OwnedUnit) => void;
  onIncome?: (m: MatchCtx, p: PlayerState, interest: number) => void;
  onCraft?: (m: MatchCtx, p: PlayerState) => void;
  onBuy?: (m: MatchCtx, p: PlayerState, u: OwnedUnit) => void;
  /** 남은 진행도를 한 줄로 */
  progress?: (p: PlayerState) => string | null;
}

const RULES: Record<string, AugmentRule> = {};
const rule = (id: string, r: AugmentRule): void => void (RULES[id] = { ...(RULES[id] ?? {}), ...r });
const grantsOnly = (id: string, ...grants: Grant[]): void => rule(id, { grants });
const combatOnly = (...ids: string[]): void => ids.forEach((id) => rule(id, { combat: true }));

const say = (m: MatchCtx, p: PlayerState, id: string, grants: Grant[]): void =>
  reward(m, p, getAugmentDef(id)?.nameKo ?? id, grants);

const benchCount = (p: PlayerState) => p.units.filter((u) => u.benchSlot !== null).length;
const fieldedOf = (p: PlayerState, r: FightResult) => p.units.filter((u) => r.fielded.includes(u.uid) && !u.isDummy);

// ------------------------------------------------------------ 왕관·머리띠: 상징 + 아이템 + 챔피언

const CROWNS: Record<string, [string, string, ...string[]]> = {
  arcanist: ["DA_Arcanist19_Emblem", "DA_JeweledGauntlet", "DA_Swain19", "DA_Ziggs19"],
  choreographer: ["DA_Choreographer19_Emblem", "DA_AdaptiveHelm", "DA_Syndra19"],
  demonvision: ["DA_DemonVision19_Emblem", "DA_HandOfJustice", "DA_Camille19"],
  heartsteel: ["DA_Heartsteel19_Emblem", "DA_SteadfastHeart", "DA_KSante19", "DA_Kayn19"],
  hitmaker: ["DA_Hitmaker19_Emblem", "DA_InfinityEdge", "DA_Senna19", "DA_Lucian19"],
  illbeats: ["DA_IllBeats19_Emblem", "BFSword", "DA_Draven19"],
  ionicspark: ["DA_IonicSpark19_Emblem", "NegatronCloak", "DA_Elise19", "DA_Annie19"],
  jazz: ["DA_Jazz19_Emblem", "DA_SpiritVisage", "DA_Galio19", "DA_Lucian19"],
  kda: ["DA_KDA19_Emblem", "NeedlesslyLargeRod", "DA_Neeko19", "DA_Gragas19"],
  mosher: ["DA_Mosher19_Emblem", "DA_TitansResolve", "DA_Camille19"],
  oceansong: ["DA_Oceansong19_Emblem", "TearOfTheGoddess", "DA_Syndra19"],
  pentakill: ["DA_Pentakill19_Emblem", "RecurveBow", "DA_Gnar19"],
  renegade: ["DA_Renegade19_Emblem", "DA_HandOfJustice", "DA_Qiyana19", "DA_Qiyana19"],
  swiftstriker: ["DA_Swiftstriker19_Emblem", "DA_RabadonsDeathcap", "DA_Bard19", "DA_Jax19"],
  truedamage: ["DA_TrueDamage19_Emblem", "DA_InfinityEdge", "DA_Senna19"],
  virtuosos: ["DA_Virtuosos19_Emblem", "DA_GargoyleStoneplate", "DA_Nasus19"],
};
for (const [key, [emb, it, ...units]] of Object.entries(CROWNS)) {
  grantsOnly(`da_19_${key}crown`, item(emb), item(it), ...units.map((u) => unit(u)));
}
const CIRCLETS: Record<string, [string, string, ...(string | [string, 2])[]]> = {
  arcanist: ["DA_Arcanist19_Emblem", "TearOfTheGoddess", "DA_Swain19", "DA_Karthus19"],
  choreographer: ["DA_Choreographer19_Emblem", "GiantsBelt", "DA_Garen19"],
  demonvision: ["DA_DemonVision19_Emblem", "NeedlesslyLargeRod", "DA_Swain19"],
  heartsteel: ["DA_Heartsteel19_Emblem", "SparringGloves", "DA_KSante19", "DA_Ezreal19"],
  hitmaker: ["DA_Hitmaker19_Emblem", "BFSword", "DA_Senna19", "DA_Lucian19"],
  illbeats: ["DA_IllBeats19_Emblem", "TearOfTheGoddess", "DA_Draven19"],
  ionicspark: ["DA_IonicSpark19_Emblem", "NeedlesslyLargeRod", "DA_Briar19"],
  jazz: ["DA_Jazz19_Emblem", "RecurveBow", "DA_Bard19", ["DA_Lucian19", 2]],
  kda: ["DA_KDA19_Emblem", "NeedlesslyLargeRod", "DA_KaiSa19"],
  mosher: ["DA_Mosher19_Emblem", "ChainVest", "DA_Briar19"],
  oceansong: ["DA_Oceansong19_Emblem", "SparringGloves", "DA_Renekton19"],
  pentakill: ["DA_Pentakill19_Emblem", "NegatronCloak", "DA_Karthus19"],
  renegade: ["DA_Renegade19_Emblem", "SparringGloves", ["DA_Qiyana19", 2]],
  swiftstriker: ["DA_Swiftstriker19_Emblem", "RecurveBow", "DA_Bard19", ["DA_Yunara19", 2]],
  truedamage: ["DA_TrueDamage19_Emblem", "GiantsBelt", "DA_Ekko19", "DA_Qiyana19"],
  virtuosos: ["DA_Virtuosos19_Emblem", "TearOfTheGoddess", ["DA_RenataGlasc19", 2]],
};
for (const [key, [emb, it, ...units]] of Object.entries(CIRCLETS)) {
  grantsOnly(`da_19_${key}circlet`, item(emb), item(it), ...units.map((u) => (Array.isArray(u) ? unit(u[0], u[1]) : unit(u))));
}

// ------------------------------------------------------------ 프리즘 투어: 퀘스트는 traitRewards.ts 가 진행한다

const tour = (trait: string, key: string): Grant[] => [
  { t: "traitUnits", trait, n: 3 },
  { t: "state", key, n: 1, labelKo: `${getTraitNameKo(trait)} 프리즘 퀘스트` },
];
grantsOnly("da_19_heartsteelprismatictour", ...tour("Heartsteel", "questHeartsteel"), anvil("lucky"), gold(7));
grantsOnly("da_19_heartsteelprismatictourplus", ...tour("Heartsteel", "questHeartsteel"), comp(3), gold(2));
grantsOnly("da_19_ionicsparkprismatictour", ...tour("Ionic Spark", "questIonicOn"), anvil("lucky"), gold(7));
grantsOnly("da_19_ionicsparkprismatictourplus", ...tour("Ionic Spark", "questIonicOn"), comp(2), gold(10));
grantsOnly("da_19_kdaprismatictour", ...tour("K/DA", "questKda"), L.tiny(2), lesser(), gold(10));
grantsOnly("da_19_kdaprismatictourplus", ...tour("K/DA", "questKda"), lesser(), reroll(8));
grantsOnly("da_19_pentakillprismatictour", ...tour("Pentakill", "questPentakill"), anvil("lucky"), gold(7));
grantsOnly("da_19_pentakillprismatictourplus", ...tour("Pentakill", "questPentakill"), comp(2), gold(6));
rule("da_19_truedamageprismatictour", {
  grants: [...tour("True Damage", "questTrueDamage"), comp(3), gold(2)],
  onPick: (m, p) => {
    p.traitState.tdOrder = rndInt(0, TD_ORDERS.length - 1);
    p.traitState.tdStep = 0;
    tell(m, p, `True Damage 퀘스트 순서: ${tdOrderKo(p)}`, "purple");
  },
});

/** True Damage 퀘스트의 승패 순서 */
export const TD_ORDERS = ["LWLWWLW", "LWWLWWL", "WLLWLWW", "WLWLWLW"] as const;
export const tdOrderOf = (p: PlayerState): string => TD_ORDERS[p.traitState.tdOrder ?? 0] ?? TD_ORDERS[0];
export const tdOrderKo = (p: PlayerState): string =>
  [...tdOrderOf(p)].map((c) => (c === "W" ? "승" : "패")).join("·");

// ------------------------------------------------------------ 즉시 받는 것

grantsOnly("da_allthatshimmers", anvil("goldArtifact"), remover());
grantsOnly("da_allthatshimmers+", anvil("goldArtifact"), remover(), gold(4));
rule("da_advancedloan", { grants: [gold(24)], onPick: (_m, p) => setAugValue(p, "next", "tier", -1) });
rule("da_advancedloanplus", { grants: [gold(33)], onPick: (_m, p) => setAugValue(p, "next", "tier", -1) });
rule("da_augmentedpower", { onPick: (_m, p) => setAugValue(p, "next", "tier", 1) });
grantsOnly("da_branchingout", emblem());
grantsOnly("da_branchingoutplus", emblem(), reforger());
grantsOnly("da_buildabud", cost(1, 1, 3), gold(9));
grantsOnly("da_birthdayreunion", cost(2, 1, 2));
grantsOnly("da_exclusivecustomization", anvil("lucky"), remover(), gold(7));
grantsOnly("da_heroicgrabbag", lesser(2), gold(6));
grantsOnly("da_heroicgrabbagplus", lesser(2), gold(8));
grantsOnly("da_heroicgrabbagplusplus", lesser(2), gold(14));
grantsOnly("da_ironassets", anvil("component"), gold(3));
grantsOnly("da_itemgrabbag", full());
grantsOnly("da_biggrabbag", comp(3), gold(2), reforger());
grantsOnly("da_smallgrabbag", comp(2));
grantsOnly("da_urfsgrabbag", item("Spatula"), comp(3), gold(5));
grantsOnly("da_kickstart", cost(2, 1, 2), gold(1));
grantsOnly("da_onetwosthree", cost(1, 2), cost(2, 2), cost(3));
grantsOnly("da_onetwofive", comp(), gold(2), cost(5));
grantsOnly("da_portableforge", anvil("artifact"));
grantsOnly("da_radiantrelic", anvil("radiant"), remover());
grantsOnly("da_radiantrascal", item("DA_ThiefsGlovesRadiant"));
grantsOnly("da_silverspoon", xp(10));
grantsOnly("da_knowledgedownloadi", xp(20));
grantsOnly("da_knowledgedownloadii", xp(30));
grantsOnly("da_gaingold", gold(21));
grantsOnly("da_gaingoldplus", gold(28));
grantsOnly("da_rollingfordays", reroll(10));
grantsOnly("da_thetraittree", emblem(3), gold(2));
grantsOnly("da_thetraittreeplus", emblem(3), reforger(), gold(4));
grantsOnly("da_spreadingrootsplus", emblem(2), gold(2));
grantsOnly("da_cognitiveoverload", gold(11), cost(1, 1, 2), cost(2), cost(3, 2), xp(1), reroll(1));
grantsOnly("da_heavenscale19_theimmortaljourney", unit("DA_Xayah19"), item("DA_SpearOfShojin"), gold(10));
grantsOnly("da_min_max", L.goldenRemover, comp(4), gold(4));
grantsOnly("da_missedconnections", ...getAllChampions().filter((c) => c.cost === 1).map((c) => unit(c.id)));
grantsOnly("da_nestinganvils", anvil("artifact", 1, [anvil("component", 1, [gold(6)])]));
grantsOnly("da_nestinganvilsplus", anvil("artifact", 1, [anvil("component", 1, [gold(8)])]));
grantsOnly("da_onebufftwobuff", item("DA_RedBuff"), item("DA_BlueBuff"), dup());
grantsOnly("da_bandofthieves", item("DA_ThiefsGloves"));
for (const [id, c, ko] of [["GiantsBelt", "belt", "허리띠"], ["NeedlesslyLargeRod", "staff", "지팡이"], ["BFSword", "sword", "검"]] as const) {
  const once: Grant = { t: "craftedFrom", id };
  grantsOnly(`da_${c}smith1`, once);
  grantsOnly(c === "belt" ? "da_beltsmith2" : `da_${c}smith`, once, later("round", 1, `${ko} 제작자 II`, [once]));
}
rule("da_duoqueue", {
  grants: [cost(5, 2)],
  onPick: (m, p) => say(m, p, "da_duoqueue", [item(pick(getComponentItems()).id, 2)]),
});
rule("da_duplicatordeal", { grants: [dup(3)], passive: true });
for (const [id, base] of [["", 2], ["plus", 3], ["plusplus", 6]] as const) {
  rule(`da_goldengamble${id}`, { onPick: (m, p) => say(m, p, `da_goldengamble${id}`, L.coinFlip([gold(base)])) });
}
for (const [id, base, heads] of [["da_feelinglucky", 12, 4], ["da_feelingluckyplus", 18, 6]] as const) {
  rule(id, { onPick: (m, p) => say(m, p, id, [gold(base + (chance(0.5) ? heads : 0))]) });
}
rule("da_bundleoshroomssilver", { onPick: (m, p) => say(m, p, "da_bundleoshroomssilver", L.mushrooms(6)) });
rule("da_bundleoshroomsgold", { onPick: (m, p) => say(m, p, "da_bundleoshroomsgold", L.mushrooms(11)) });
for (const [id, total, sure] of [["", 12, 3], ["plus", 18, 4], ["plusplus", 26, 5]] as const) {
  rule(`da_boosterpack${id}`, { onPick: (m, p) => say(m, p, `da_boosterpack${id}`, L.boosterPack(total, sure)) });
}
rule("da_calltochaos", { onPick: (m, p) => say(m, p, "da_calltochaos", L.callToChaos()) });
rule("da_slightlymagicroll", {
  onPick: (m, p) => {
    const r = L.slightlyMagicRoll();
    reward(m, p, `주사위 ${r.face}`, r.grants);
  },
});
rule("da_magicroll", {
  onPick: (m, p) => {
    const r = L.magicRoll();
    reward(m, p, `주사위 ${r.dice.join("·")}`, r.grants);
  },
});

// ------------------------------------------------------------ 무작위 증강

function randomAugment(m: MatchCtx, p: PlayerState, tier: AugmentTier): void {
  const stage = m.stage <= 2 ? "2-1" : m.stage === 3 ? "3-2" : "4-2";
  const list = offeredAugments(!p.isHuman).filter(
    (a) => a.tier === tier && a.stages.includes(stage) && !has(p, a.id.toLowerCase()) && !META_AUGMENTS.has(a.id.toLowerCase()),
  );
  if (list.length === 0) return;
  const chosen = pick(list);
  tell(m, p, `무작위 증강: [${chosen.nameKo}]`, "purple");
  takeAugment(m, p, chosen.id);
}
/** 또 다른 증강을 주는 증강은 무작위 증강으로 나오지 않는다 */
const META_AUGMENTS = new Set<string>();
const randomAug = (id: string, tier: AugmentTier, money: number): void => {
  META_AUGMENTS.add(id);
  rule(id, {
    onPick: (m, p) => {
      p.gold = Math.max(0, p.gold + money);
      randomAugment(m, p, tier);
    },
  });
};
randomAug("da_blindbox", "gold", -14);
randomAug("da_blindboxplus", "gold", -14);
randomAug("da_blindboxplusplus", "gold", -14);
randomAug("da_blindboxii", "prismatic", -12);
randomAug("da_blindboxiiplus", "prismatic", -12);
randomAug("da_silverdestiny", "silver", 2);
randomAug("da_silverdestinyplus", "silver", 4);
randomAug("da_silverdestinyplusplus", "silver", 7);
randomAug("da_golddestiny", "gold", 3);
randomAug("da_golddestinyplus", "gold", 5);
randomAug("da_prismaticdestiny", "prismatic", 2);
randomAug("da_prismaticdestinyplus", "prismatic", 7);

// ------------------------------------------------------------ 지금 + 나중에

const delayed = (id: string, now: Grant[], when: "round" | "pvp" | "stage", left: number, then: Grant[], more: { repeat?: number; times?: number } = {}, extra: AugmentRule = {}): void =>
  rule(id, { grants: [...now, later(when, left, getAugmentDef(id)?.nameKo ?? id, then, more)], ...extra });

delayed("da_bandofthievesii", [item("DA_ThiefsGloves", 2)], "pvp", 5, [item("DA_ThiefsGloves")]);
delayed("da_bandofthievesiiplus", [item("DA_ThiefsGloves", 2)], "pvp", 5, [item("DA_ThiefsGloves")]);
delayed("da_bandofthievesiiplusplus", [item("DA_ThiefsGloves", 2)], "pvp", 3, [item("DA_ThiefsGloves")]);
delayed("da_buriedtreasuresiii", [comp()], "round", 1, [comp()], { repeat: 1, times: 6 });
delayed("da_champdelivery", [cost(2, 3)], "round", 6, [cost(2, 3)]);
delayed("da_champdeliveryplus", [cost(3, 3)], "round", 6, [cost(3, 3)]);
delayed("da_champdeliveryplusplus", [cost(4, 3)], "round", 6, [cost(4, 3)]);
delayed("da_futurefocused", [hp(-20)], "pvp", 5, [cost(4, 3), gold(5)]);
delayed("da_latentforge", [], "pvp", 8, [anvil("artifact")]);
delayed("da_livingforge", [anvil("artifact")], "pvp", 10, [anvil("artifact")], { repeat: 10 });
delayed("da_shimmerscaleessence", [item("DA_Artifact_GamblersBlade")], "pvp", 6, [item("DA_Artifact_MogulsMail")]);
delayed("da_spreadingroots", [emblem()], "round", 3, [emblem()]);
delayed("da_statsonstats", [{ t: "random", kind: "boost", n: 2 }], "round", 5, [{ t: "random", kind: "boost", n: 2 }], { repeat: 5 });
delayed("da_statsonstatsii", [{ t: "random", kind: "boost", n: 3 }], "round", 5, [{ t: "random", kind: "boost", n: 3 }], { repeat: 5 });
delayed("da_tacticianskitchen", [emblem()], "round", 3, [item("DA_TacticiansCape")]);
delayed("da_teambuilding", [lesser()], "pvp", 5, [lesser()]);
delayed("da_threefourtime", [gold(3), hp(3), reroll(3)], "round", 4, [cost(3)]);
delayed("da_fourfourtime", [gold(4), hp(4), reroll(4)], "round", 4, [cost(4)]);
delayed("da_worldtour", [], "pvp", 7, [anvil("completed")], { repeat: 7 });
delayed("da_casterapprentice", [item("TearOfTheGoddess")], "pvp", 3, [item("NeedlesslyLargeRod")]);
delayed("da_fighterapprentice", [item("SparringGloves")], "pvp", 3, [item("ChainVest")]);
delayed("da_marksmanapprentice", [item("RecurveBow")], "pvp", 3, [item("BFSword")]);
delayed("da_tankapprentice", [item("GiantsBelt")], "pvp", 3, [item("NegatronCloak")]);
delayed("da_salvagebin", [full()], "pvp", 8, [comp()], {}, { passive: true });
delayed("da_salvagebinplus", [full()], "pvp", 4, [comp()], {}, { passive: true });
delayed("da_timeskip", [], "round", 3, [xp(32)], {}, { passive: true });
delayed("da_luxurysubscription", [cost(5), cost(1, 1, 2), gold(5)], "stage", 1, [cost(5), cost(1, 1, 2), gold(5)], { repeat: 1, times: 2 });
/** 시간 건너뛰기: 상점이 닫혀 있는 동안 참 */
export const isShopClosed = (p: PlayerState): boolean =>
  has(p, "da_timeskip") && p.timers.some((t) => t.labelKo === getAugmentDef("da_timeskip")?.nameKo);

rule("da_replication", {
  onPick: (m, p) =>
    reward(m, p, "복제", [{
      t: "choice",
      titleKo: "복제할 조합 아이템",
      options: sample(getComponentItems(), 3).map((c) => ({
        labelKo: c.nameKo,
        grants: [item(c.id), later("round", 1, "복제", [item(c.id)], { repeat: 1, times: 2 })],
      })),
    }]),
});
rule("da_infinityprotection", {
  grants: [gold(5)],
  combat: true,
  onRound: (m, p) => {
    if (m.stage === 3 && m.round === 7) say(m, p, "da_infinityprotection", [item("DA_Artifact_InfinityForce")]);
  },
});
rule("da_goodfourtune", {
  grants: [gold(16)],
  onPick: (m, p) => {
    const ids: string[] = [];
    while (ids.length < 5) {
      const id = pickChampion(m.pool, { cost: 4, exclude: ids, copies: 3 });
      if (!id) break;
      ids.push(id);
    }
    reward(m, p, "행운의 4단계", [{
      t: "choice",
      titleKo: "4단계 2성 상점 (하나만, 12골드)",
      options: [
        ...ids.map((id) => ({ labelKo: `2성 ${getChampionDef(id)?.nameKo}`, grants: [gold(-12), unit(id, 2)] })),
        { labelKo: "사지 않기", grants: [] },
      ],
    }]);
  },
});

// ------------------------------------------------------------ 라운드마다

const perRound = (id: string, now: Grant[], each: Grant[]): void =>
  rule(id, { grants: now, onRound: (m, p) => say(m, p, id, each) });
perRound("da_moneymonsoon", [gold(7)], [gold(7)]);
perRound("da_royalties", [item("DA_TacticiansCrown"), gold(2)], [gold(2)]);
perRound("da_tradesector", [gold(2), reroll(1)], [reroll(1)]);
perRound("da_tradesectorplus", [gold(8), reroll(1)], [reroll(1)]);
perRound("da_commercecore", [reroll(16)], [reroll(3)]);

const perStage = (id: string, now: Grant[], each: Grant[]): void =>
  rule(id, { grants: now, onStage: (m, p) => say(m, p, id, each) });
perStage("da_epoch", [xp(4), reroll(3)], [xp(4), reroll(3)]);
perStage("da_epochplus", [xp(8), reroll(3)], [xp(8), reroll(3)]);
perStage("da_moneyhungry_notbroken", [gold(7)], [gold(7)]);
perStage("da_moneyhungryplus", [gold(13)], [gold(7)]);
perStage("da_flexible", [emblem()], [emblem()]);
rule("da_flexible", { combat: true });

const limitedStages = (id: string, roll: (stage: number) => Grant[]): void =>
  rule(id, {
    onPick: (m, p) => say(m, p, id, roll(m.stage)),
    onStage: (m, p) => {
      if (augValue(p, id, "stages") >= 2) return;
      addAugValue(p, id, "stages", 1);
      say(m, p, id, roll(m.stage));
    },
    progress: (p) => `남은 스테이지 ${2 - augValue(p, id, "stages")}번`,
  });
limitedStages("da_boosterbox", L.boosterBox);
limitedStages("da_expectedunexpectedness", L.unexpectedRoll);

const invested = (id: string, now: number): void =>
  rule(id, {
    grants: [gold(now)],
    onRound: (m, p) => {
      const n = Math.min(3, Math.floor((p.gold - 50) / 10));
      if (n > 0) say(m, p, id, [reroll(n)]);
    },
  });
invested("da_investedplus", 26);
invested("da_investedplusplus", 45);

rule("da_glitterbomb19_rerollexe", {
  grants: [unit("DA_Ziggs19", 2)],
  onPick: (m, p) => say(m, p, "da_glitterbomb19_rerollexe", [reroll(2 + Math.floor((p.traitState.hype ?? 0) / 250))]),
  onStage: (m, p) => say(m, p, "da_glitterbomb19_rerollexe", [reroll(2 + Math.floor((p.traitState.hype ?? 0) / 250))]),
});

/** 챔피언 공중 보급: 실제 도착 라운드 */
const AIRDROP: Record<string, number> = { "2-7": 3, "3-7": 4, "5-1": 5, "6-3": 6, "7-7": 7 };
rule("da_championairdrop", {
  grants: [cost(2, 3)],
  onRound: (m, p) => {
    const n = AIRDROP[`${m.stage}-${m.round}`];
    if (n) say(m, p, "da_championairdrop", [cost(2, n)]);
  },
});
const SLICE: Record<string, UnitCost> = {
  "2-5": 2, "3-1": 3, "3-5": 3, "4-1": 4, "4-5": 4, "5-1": 5,
};
rule("da_sliceoflife", {
  grants: [cost(2)],
  onRound: (m, p) => {
    const c = SLICE[`${m.stage}-${m.round}`];
    if (c) say(m, p, "da_sliceoflife", [cost(c)]);
  },
});

const copyEachRound = (id: string, c: UnitCost, n: number): void =>
  rule(id, {
    onPick: (m, p) => {
      const chosen = pickChampion(m.pool, { cost: c, copies: 9 });
      if (!chosen) return;
      setAugValue(p, id, "champion", championIndex(chosen));
      say(m, p, id, [unit(chosen, 1, n)]);
    },
    onRound: (m, p) => {
      const chosen = championAt(augValue(p, id, "champion"));
      if (chosen) say(m, p, id, [unit(chosen)]);
    },
    progress: (p) => championName(augValue(p, id, "champion")),
  });
const championIndex = (defId: string): number => getAllChampions().findIndex((c) => c.id === defId) + 1;
const championAt = (i: number): string | undefined => getAllChampions()[i - 1]?.id;
const championName = (i: number): string | null => getAllChampions()[i - 1]?.nameKo ?? null;
copyEachRound("da_worththewait", 1, 1);
copyEachRound("da_worththewaitii", 2, 2);

rule("da_caretakersally", {
  onPick: (m, p) => {
    const chosen = pickChampion(m.pool, { cost: 2, copies: 6 });
    if (!chosen) return;
    setAugValue(p, "da_caretakersally", "champion", championIndex(chosen));
    say(m, p, "da_caretakersally", [unit(chosen)]);
  },
  onLevel: (m, p) => {
    const chosen = championAt(augValue(p, "da_caretakersally", "champion"));
    if (chosen) say(m, p, "da_caretakersally", [unit(chosen)]);
  },
  progress: (p) => championName(augValue(p, "da_caretakersally", "champion")),
});

rule("da_patienceisavirtue", {
  grants: [reroll(5)],
  onRound: (m, p) => {
    if (!p.traitState.boughtLastRound) say(m, p, "da_patienceisavirtue", [reroll(1)]);
  },
});
rule("da_capitalgainsi", capitalGains("da_capitalgainsi", 1, 1));
rule("da_capitalgainsii", capitalGains("da_capitalgainsii", 1.25, 3));
function capitalGains(id: string, rate: number, now: number): AugmentRule {
  return {
    grants: [gold(now)],
    onIncome: (_m, p, interest) => {
      if (!augValue(p, id, "paid")) addAugValue(p, id, "saved", interest);
    },
    onRound: (m, p) => {
      if (m.stage !== 3 || m.round !== 3 || augValue(p, id, "paid")) return;
      setAugValue(p, id, "paid", 1);
      say(m, p, id, [gold(Math.floor(augValue(p, id, "saved") * rate))]);
    },
    progress: (p) => (augValue(p, id, "paid") ? "지급 완료" : `저장된 골드 ${augValue(p, id, "saved")} (3-3에 지급)`),
  };
}
const investment = (id: string, now: number): void =>
  rule(id, {
    grants: [gold(now)],
    combat: true,
    onIncome: (_m, p, interest) => void addAugValue(p, id, "interest", interest),
    progress: (p) => `모은 이자 ${augValue(p, id, "interest")}골드`,
  });
investment("da_investmentstrategyi", 3);
investment("da_investmentstrategy", 6);
rule("da_hedgefund", { grants: [gold(22)], passive: true });
rule("da_hustler", { grants: [gold(3)], passive: true, onPvpRound: (m, p) => say(m, p, "da_hustler", [gold(3)]) });
rule("da_lategamescaling", { combat: true, onPvpRound: (m, p) => addXp(m, p, 2) });
rule("da_levelup", { grants: [xp(8)], passive: true });
rule("da_upwardmobility", { passive: true, onLevel: (m, p) => say(m, p, "da_upwardmobility", [hp(2), reroll(2)]) });
rule("da_prismaticticket", { passive: true });
rule("da_cursedcrown", { passive: true });
rule("da_youngandwildandfree", { grants: [gold(5)], passive: true });
rule("da_hardbargain", { passive: true });
rule("da_quickstreaks", { grants: [gold(2)], passive: true });
rule("da_calledshot", { grants: [gold(4)], onPick: (_m, p) => void (p.streak = 4) });

// ------------------------------------------------------------ 레벨 업

rule("da_birthdaypresent", {
  onLevel: (m, p, level) =>
    say(m, p, "da_birthdaypresent", [cost(Math.min(5, Math.max(1, level - 4)) as UnitCost, 1, 2), gold(1)]),
});
const birthdayReunion = (m: MatchCtx, p: PlayerState, level: number): void => {
  if (level === 6) say(m, p, "da_birthdayreunion", [comp()]);
  if (level === 9) say(m, p, "da_birthdayreunion", [cost(5, 1, 2)]);
};
rule("da_birthdayreunion", {
  // 이미 그 레벨을 지났으면 바로 받는다(무작위 상자로 늦게 얻은 경우)
  onPick: (m, p) => { for (let lv = 6; lv <= p.level; lv++) birthdayReunion(m, p, lv); },
  onLevel: birthdayReunion,
});
rule("da_caretakersfavor", {
  onLevel: (m, p, level) => {
    if (level >= 5 && level <= 8) say(m, p, "da_caretakersfavor", [anvil("component")]);
  },
});
rule("da_shoppingspree", {
  grants: [gold(7)],
  onLevel: (m, p, level) => say(m, p, "da_shoppingspree", [reroll(level + 1)]),
});
/** 정해진 레벨에 닿으면 한 번(이미 그 레벨이면 바로) */
const atLevel = (id: string, level: number, now: Grant[], then: Grant[]): void => {
  const give = (m: MatchCtx, p: PlayerState) => {
    if (p.level < level || augValue(p, id, "paid")) return;
    setAugValue(p, id, "paid", 1);
    say(m, p, id, then);
  };
  rule(id, { grants: now, onPick: give, onLevel: give });
};
atLevel("da_epicrolldown", 8, [], [reroll(20)]);
atLevel("da_lategamespecialist", 9, [], [gold(27)]);
atLevel("da_maxbuild", 9, [reroll(10)], [reroll(3), dup()]);

// ------------------------------------------------------------ 전투가 끝난 뒤

rule("da_calculatedloss", { onFightEnd: (m, p, r) => r.lost && say(m, p, "da_calculatedloss", [gold(2), reroll(1)]) });
rule("da_keepingtempo", { onPvpEnd: (m, p, r) => r.won && say(m, p, "da_keepingtempo", [reroll(1)]) });
rule("da_kingslayer", {
  grants: [gold(1)],
  onPvpEnd: (m, p, r) => r.won && say(m, p, "da_kingslayer", [gold(r.opponentHp > p.hp ? 6 : 1)]),
});
rule("da_patientstudy", { onPvpEnd: (m, p, r) => addXp(m, p, r.won ? 2 : 3) });
rule("da_clearmind", { onPvpEnd: (m, p) => benchCount(p) === 0 && say(m, p, "da_clearmind", [xp(3)]) });
rule("da_clutteredmind", {
  grants: [cost(1, 4)],
  onPvpEnd: (m, p) => benchCount(p) >= 9 && say(m, p, "da_clutteredmind", [xp(3)]),
});
const noBenchItems = (p: PlayerState) => p.itemBench.every((i) => getItemDef(i)?.category === "consumable");
rule("da_slammin", { grants: [gold(3)], onPvpEnd: (m, p) => noBenchItems(p) && say(m, p, "da_slammin", [xp(2)]) });
rule("da_slamminplus", {
  grants: [gold(4), xp(10)],
  onPvpEnd: (m, p) => noBenchItems(p) && say(m, p, "da_slamminplus", [xp(2)]),
});
rule("da_cloning", {
  onPvpEnd: (m, p, r) => {
    const list = fieldedOf(p, r);
    if (new Set(list.map((u) => u.defId)).size < 3) return say(m, p, "da_cloning", [gold(1)]);
    const top = Math.max(...list.map((u) => getChampionDef(u.defId)?.cost ?? 1));
    const from = chance(0.2) ? list.filter((u) => getChampionDef(u.defId)?.cost === top) : list;
    say(m, p, "da_cloning", [unit(pick(from).defId)]);
  },
});
rule("da_componentquest", {
  grants: [comp(), gold(1)],
  onPvpEnd: (m, p, r) => {
    const id = "da_componentquest";
    const wins = augValue(p, id, "wins");
    if (!r.won || wins >= 7) return;
    const all = getComponentItems();
    const left = all.filter((_, i) => !augValue(p, id, `got${i}`));
    const got = pick(left.length > 0 ? left : all);
    setAugValue(p, id, `got${all.indexOf(got)}`, 1);
    addAugValue(p, id, "wins", 1);
    say(m, p, id, [item(got.id), ...(wins + 1 === 7 ? [gold(1)] : [])]);
  },
  progress: (p) => `승리 ${augValue(p, "da_componentquest", "wins")}/7`,
});
rule("da_choreographer19_danceparty", {
  grants: [{ t: "traitUnits", trait: "Choreographer", n: 2, maxCost: 4 }],
  onFightEnd: (m, p, r) => {
    if (!r.won) return;
    const dancers = fieldedOf(p, r).filter((u) => getChampionDef(u.defId)?.traitsEn.includes("Choreographer")).length;
    let n = 0;
    for (let i = 0; i < r.survivors; i++) if (chance(0.05 + 0.15 * dancers)) n += 1;
    if (n > 0) say(m, p, "da_choreographer19_danceparty", [gold(n)]);
  },
});
rule("da_earlylearnings", {
  combat: true,
  onPvpEnd: (_m, p) => void addAugValue(p, "da_earlylearnings", "pvp", 1),
  progress: (p) => `공격력·주문력 ${3 + augValue(p, "da_earlylearnings", "pvp")}%`,
});
rule("da_noscoutnopivot", {
  passive: true,
  humanOnly: true,
  onPvpEnd: (_m, p, r) => {
    for (const u of fieldedOf(p, r)) {
      const g = u.growth ?? {};
      u.growth = { ...g, hpPct: (g.hpPct ?? 0) + 1, adPct: (g.adPct ?? 0) + 1, ap: (g.ap ?? 0) + 1, locked: 1 };
    }
  },
});
/** 단일 조합 사수: 플레이어와 싸운 챔피언은 내리거나 팔 수 없다 */
export const isLockedToBoard = (p: PlayerState, u: OwnedUnit): boolean =>
  has(p, "da_noscoutnopivot") && Boolean(u.growth?.locked) && u.boardPos !== null;

rule("da_pilfer", {
  onFightEnd: (m, p, r) => {
    const id = r.report.firstKillDefId;
    const c = id ? getChampionDef(id)?.cost : undefined;
    if (!id || r.isPve || !c) return;
    const before = augValue(p, "da_pilfer", "value");
    const now = addAugValue(p, "da_pilfer", "value", c);
    say(m, p, "da_pilfer", [unit(id), ...(before < 21 && now >= 21 ? [item("DA_ThiefsGloves")] : [])]);
  },
  progress: (p) => `훔친 가치 ${Math.min(21, augValue(p, "da_pilfer", "value"))}/21골드`,
});
rule("da_threestepsahead", {
  onPvpEnd: (m, p, r) => {
    const id = "da_threestepsahead";
    if (augValue(p, id, "fights") >= 3) return;
    addAugValue(p, id, "fights", 1);
    if (r.lost) say(m, p, id, [cost(5), comp(2)]);
  },
  progress: (p) => `남은 전투 ${3 - augValue(p, "da_threestepsahead", "fights")}번`,
});
rule("da_warpath", {
  grants: [cost(2, 1, 2)],
  onPvpEnd: (m, p, r) => {
    const id = "da_warpath";
    const before = augValue(p, id, "damage");
    const now = addAugValue(p, id, "damage", r.damageToPlayer);
    if (before < 80 && now >= 80) say(m, p, id, L.WARPATH_REWARD);
  },
  progress: (p) => `플레이어에게 준 피해 ${Math.min(80, augValue(p, "da_warpath", "damage"))}/80`,
});
rule("da_goldenegg", {
  onPick: (_m, p) => setAugValue(p, "da_goldenegg", "left", 11),
  onFightEnd: (m, p, r) => {
    const left = augValue(p, "da_goldenegg", "left");
    if (left <= 0) return;
    const next = left - 1 - (r.won && !r.isPve ? 1 : 0);
    setAugValue(p, "da_goldenegg", "left", Math.max(0, next));
    if (next <= 0) say(m, p, "da_goldenegg", L.goldenEgg());
  },
  progress: (p) => `부화까지 ${augValue(p, "da_goldenegg", "left")}라운드`,
});
rule("da_traitladder", {
  grants: [emblem()],
  onPick: (_m, p) => setAugValue(p, "da_traitladder", "step", 2),
  onPvpEnd: (m, p) => {
    const id = "da_traitladder";
    const active = evaluateBoardTraits(p.units.filter((u) => u.boardPos), { traitState: p.traitState, augments: p.augments })
      .filter((t) => t.activeBreakpoint > 0 && t.tier !== "unique").length;
    const step = augValue(p, id, "step");
    const table = L.TRAIT_LADDER[step];
    if (!table || active < step) return;
    say(m, p, id, table());
    setAugValue(p, id, "step", step === 9 ? 13 : step + 1);
  },
  progress: (p) => `다음 단계: 비고유 특성 ${augValue(p, "da_traitladder", "step")}개`,
});
rule("da_oceansong19_econaugment", {
  grants: [unit("DA_Taric19"), unit("DA_Zoe19"), unit("DA_Renekton19")],
  onPvpEnd: (m, p, r) => {
    const loot = L.beachTreasure(m.stage, r.report.counters.beachEmpowered ?? 0);
    if (loot.length > 0) say(m, p, "da_oceansong19_econaugment", loot);
  },
});
rule("da_19_pyramidscheme", {
  onPvpEnd: (m, p, r) => {
    const o = r.opponent;
    if (!o || augValue(p, "da_19_pyramidscheme", `in_${o.id}`)) return;
    setAugValue(p, "da_19_pyramidscheme", `in_${o.id}`, 1);
    const stolen = Math.min(1, o.gold);
    o.gold -= stolen;
    say(m, p, "da_19_pyramidscheme", [gold(stolen)]);
  },
  onRound: (m, p) => {
    const others = alivePlayers(m).filter((x) => x.id !== p.id);
    const n = others.filter((x) => augValue(p, "da_19_pyramidscheme", `in_${x.id}`)).length;
    if (n > 0) say(m, p, "da_19_pyramidscheme", [gold(n === others.length ? 10 : n)]);
  },
});

// ------------------------------------------------------------ 전투 누적치를 채우면

/** 전투 통계(report.counters)를 모아 목표마다 한 번씩 보상 */
function counterGoal(id: string, counter: string, goals: [number, Grant[]][], labelKo: string, extra: AugmentRule = {}): void {
  rule(id, {
    ...extra,
    onFightEnd: (m, p, r) => {
      extra.onFightEnd?.(m, p, r);
      const before = augValue(p, id, "sum");
      const now = addAugValue(p, id, "sum", r.report.counters[counter] ?? 0);
      for (const [goal, grants] of goals) if (before < goal && now >= goal) say(m, p, id, grants);
    },
    progress: (p) => {
      const sum = Math.round(augValue(p, id, "sum"));
      const next = goals.find(([g]) => sum < g);
      return next ? `${labelKo} ${sum.toLocaleString("ko-KR")}/${next[0].toLocaleString("ko-KR")}` : "완료";
    },
  });
}
counterGoal("da_backupbows", "attacks", [[1000, [item("RecurveBow", 2)]]], "기본 공격", { grants: [item("RecurveBow")] });
counterGoal("da_carveapath", "physical", [[65000, [item("BFSword", 2)]]], "물리 피해", { grants: [item("BFSword")] });
counterGoal("da_extrabuckles", "damageTaken", [[75000, [item("GiantsBelt", 2)]]], "받은 피해", { grants: [item("GiantsBelt")] });
counterGoal("da_flowingtears", "manaSpent", [[7000, [item("TearOfTheGoddess", 2)]]], "사용한 마나", { grants: [item("TearOfTheGoddess")] });
counterGoal("da_wovenmagic", "manaSpent", [[2200, [comp()]], [4400, [comp()]], [6600, [comp()]]], "사용한 마나", { grants: [comp()] });
counterGoal(
  "da_swiftstriker19_deathbyathousandcuts", "swiftAttacks",
  [[250, [anvil("completed"), gold(7)]], [1000, [anvil("completed"), gold(7)]]],
  "신속타격대 기본 공격", { grants: [unit("DA_Ziggs19"), unit("DA_Yunara19")] },
);
const MUNDO: Grant[] = [unit("DA_DrMundo19"), item("DA_WarmogsArmor")];
const MANAGER: Grant[] = [item("DA_Manager19_Emblem"), unit("DA_Leona19")];
counterGoal("da_augment19_manager_managementtrack", "managerGold", [[35, MUNDO]], "매니저 골드", { grants: MANAGER, combat: true });
counterGoal("da_augment19_manager_managementtrackplus", "managerGold", [[20, MUNDO]], "매니저 골드", { grants: MANAGER, combat: true });

// ------------------------------------------------------------ 챔피언 구매·3성

rule("da_craftedcrafting", { onCraft: (m, p) => say(m, p, "da_craftedcrafting", [reroll(2)]) });
const nextIsThreeStar = (id: string, now: number): void =>
  rule(id, {
    grants: [gold(now)],
    onPick: (_m, p) => setAugValue(p, id, "ready", 1),
    onBuy: (m, p, u) => {
      if (!augValue(p, id, "ready") || getChampionDef(u.defId)?.cost !== 1 || u.star !== 1) return;
      setAugValue(p, id, "ready", 0);
      takeFromPool(m.pool, u.defId, 8);
      u.star = 3;
      tell(m, p, `${getChampionDef(u.defId)?.nameKo}이(가) 3성이 되었습니다!`, "gold");
      runStarUpHooks(m, p, u);
    },
    progress: (p) => (augValue(p, id, "ready") ? "다음 1단계 챔피언이 3성이 됩니다" : "완료"),
  });
nextIsThreeStar("da_constructacompanion", 2);
nextIsThreeStar("da_forgeafriend", 5);
rule("da_doubletrouble", {
  combat: true,
  onStarUp: (m, p, u) => {
    if (u.star === 3) say(m, p, "da_doubletrouble", [unit(u.defId, 2)]);
  },
});
rule("da_18_weighttheworth", {
  grants: [lesser()],
  onStarUp: (_m, p, u) => {
    const id = "da_18_weighttheworth";
    if (u.star !== 3) return;
    const i = championIndex(u.defId);
    if (!augValue(p, id, "champion")) setAugValue(p, id, "champion", i);
    if (augValue(p, id, "champion") === i) addAugValue(p, id, "copies", 1);
  },
  onRound: (m, p) => {
    const chosen = championAt(augValue(p, "da_18_weighttheworth", "champion"));
    if (chosen) say(m, p, "da_18_weighttheworth", [unit(chosen, 1, augValue(p, "da_18_weighttheworth", "copies"))]);
  },
  progress: (p) => championName(augValue(p, "da_18_weighttheworth", "champion")) ?? "첫 3성을 기다리는 중",
});
rule("da_19_aimhigh", {
  onBuy: (m, p, u) => {
    const id = "da_19_aimhigh";
    const def = getChampionDef(u.defId);
    if (!def || def.cost !== 5 || !UNLOCKABLE_CHAMPIONS.has(def.id)) return;
    if (augValue(p, id, def.id) || augValue(p, id, "times") >= 2) return;
    setAugValue(p, id, def.id, 1);
    addAugValue(p, id, "times", 1);
    say(m, p, id, [item(pick(recommendedItemsFor(def).slice(0, 3))), gold(7)]);
  },
  progress: (p) => `${augValue(p, "da_19_aimhigh", "times")}/2번`,
});
rule("da_speedydoublekill", {
  grants: [item("DA_GuinsoosRageblade")],
  onPick: (m, p) => setAugValue(p, "da_speedydoublekill", "alive", alivePlayers(m).length),
  onRound: (m, p) => {
    const id = "da_speedydoublekill";
    if (augValue(p, id, "paid") || augValue(p, id, "alive") - alivePlayers(m).length < 2) return;
    setAugValue(p, id, "paid", 1);
    say(m, p, id, [gold(40)]);
  },
});

// ------------------------------------------------------------ 대기석이 바뀌는 증강

rule("da_pandorasbench", {
  grants: [gold(1)],
  onRound: (m, p) => {
    for (const u of p.units) {
      if (u.benchSlot === null || u.benchSlot < 6 || u.isDummy) continue;
      transformUnit(m, u, getChampionDef(u.defId)?.cost ?? 1);
    }
  },
});
/** 기물을 같은 별의 다른 무작위 챔피언으로 바꾼다 */
function transformUnit(m: MatchCtx, u: OwnedUnit, c: UnitCost): void {
  const next = pickChampion(m.pool, { cost: c, exclude: [u.defId] });
  if (!next) return;
  returnUnitCopiesToPool(u, m.pool);
  takeFromPool(m.pool, next, copiesOf(u.star));
  u.defId = next;
}
/** 전장의 챔피언을 1단계 높은 챔피언으로 */
function upgradeBoard(m: MatchCtx, p: PlayerState): void {
  for (const u of p.units) {
    if (!u.boardPos || u.isDummy) continue;
    const c = getChampionDef(u.defId)?.cost ?? 1;
    transformUnit(m, u, Math.min(5, c + 1) as UnitCost);
  }
}
rule("da_recombobulator", {
  onPick: upgradeBoard,
  grants: [remover(2), reroll(3)],
});
rule("da_pandorasbox", {
  grants: [full()],
  onPick: (m, p) => {
    upgradeBoard(m, p);
    p.itemBench = p.itemBench.map(rerollItem);
    for (const u of p.units) u.items = u.items.map(rerollItem);
    randomAugment(m, p, "gold");
  },
});
META_AUGMENTS.add("da_pandorasbox");

/** 같은 종류의 다른 무작위 아이템 */
export function rerollItem(id: string): string {
  const def = getItemDef(id);
  const other = (list: { id: string }[]) => pick(list.filter((i) => i.id !== id)).id;
  switch (def?.category) {
    case "component":
      return id === "Spatula" || id === "FryingPan" ? other(getComponentItems(true).filter((i) => i.id === "Spatula" || i.id === "FryingPan")) : other(getComponentItems());
    case "item": return other(getCompletedCraftableItems());
    case "emblem": return other(getEmblemItems());
    case "artifact": return def.augmentOnly ? id : other(getArtifactItems());
    case "radiant": return other(getRadiantItems());
    default: return id;
  }
}
const pandoraItems = (id: string, ...grants: Grant[]): void =>
  rule(id, { grants, onRound: (_m, p) => void (p.itemBench = p.itemBench.map(rerollItem)) });
pandoraItems("da_pandorasitemsi", comp());
pandoraItems("da_pandorasitemsiiminus", comp(2), gold(1));
pandoraItems("da_pandorasitemsiiplus", comp(2), gold(4));
pandoraItems("da_pandorasitemsiiplusplus", comp(2), gold(7));
pandoraItems("da_pandorasitemsiii", L.radiant());

rule("da_expedition", {
  grants: [cost(3)],
  onRound: (m, p) => {
    const id = "da_expedition";
    if (augValue(p, id, "paid")) return;
    const u = p.units.find((x) => x.benchSlot === 8 && !x.isDummy);
    if (!u) return;
    for (const it of u.items) giveItem(p, it);
    p.units = p.units.filter((x) => x.uid !== u.uid);
    returnUnitCopiesToPool(u, m.pool);
    const value = (getChampionDef(u.defId)?.cost ?? 1) * copiesOf(u.star);
    const now = addAugValue(p, id, "value", value);
    tell(m, p, `탐사: ${getChampionDef(u.defId)?.nameKo}이(가) 떠났습니다 (${Math.min(33, now)}/33)`, "cyan");
    if (now < 33) return;
    setAugValue(p, id, "paid", 1);
    say(m, p, id, L.EXPEDITION_REWARD);
  },
  progress: (p) => `떠나보낸 가치 ${Math.min(33, augValue(p, "da_expedition", "value"))}/33골드`,
});

// ------------------------------------------------------------ 상징과 챔피언 묶음

const START_EMBLEM: Record<string, string> = {
  Prodigy: "TFT_Emblem_CHANGEME", Slayer: "DA_Mosher19_Emblem", Renegade: "DA_Renegade19_Emblem",
  Swiftstriker: "DA_Swiftstriker19_Emblem", Hitmaker: "DA_Hitmaker19_Emblem", Choreographer: "DA_Choreographer19_Emblem",
  Bodyguard: "DA_Bodyguard19_Emblem", Frontman: "DA_Frontman19_Emblem", Juggernaut: "DA_Juggernaut19_Emblem",
  Pentakill: "DA_Pentakill19_Emblem", Classical: "DA_Virtuosos19_Emblem", Heartsteel: "DA_Heartsteel19_Emblem",
  "K/DA": "DA_KDA19_Emblem", Rock: "DA_DemonVision19_Emblem", "Ionic Spark": "DA_IonicSpark19_Emblem",
  Arcanist: "DA_Arcanist19_Emblem", "Beach Pop": "DA_Oceansong19_Emblem",
};
const pairOf = (id: string, star: 1 | 2, table: [string, ...string[]][]): void =>
  rule(id, {
    onPick: (m, p) => {
      const [who, ...traits] = pick(table);
      setAugValue(p, id, "champion", championIndex(who));
      say(m, p, id, [unit(who, star), item(START_EMBLEM[pick(traits)])]);
    },
  });
pairOf("da_backlineblueprint", 1, [
  ["DA_Malzahar19", "Prodigy"], ["DA_Viego19", "Slayer"], ["DA_Evelynn19", "Renegade"], ["DA_Bard19", "Swiftstriker"],
  ["DA_Senna19", "Hitmaker"], ["DA_Briar19", "Slayer"], ["DA_Syndra19", "Choreographer"],
]);
pairOf("da_frontlinefoundation", 2, [
  ["DA_Kennen19", "Bodyguard"], ["DA_Lillia19", "Bodyguard"], ["DA_Elise19", "Frontman"], ["DA_Olaf19", "Juggernaut"],
  ["DA_Taric19", "Juggernaut"], ["DA_Sett19", "Frontman"], ["DA_Kobuko19", "Frontman"],
]);
pairOf("da_staroftheshow", 2, [
  ["DA_Gnar19", "Pentakill"], ["DA_Katarina19", "Classical", "Slayer"], ["DA_Kayn19", "Heartsteel", "Slayer"],
  ["DA_Neeko19", "K/DA", "Prodigy"], ["DA_Varus19", "Rock"], ["DA_Yunara19", "Ionic Spark", "Swiftstriker"],
  ["DA_Ziggs19", "Arcanist", "Swiftstriker"], ["DA_Zoe19", "Beach Pop", "Arcanist"],
]);
rule("da_staroftheshow", {
  onRound: (m, p) => {
    const who = championAt(augValue(p, "da_staroftheshow", "champion"));
    if (m.stage === 3 && m.round === 1 && who) say(m, p, "da_staroftheshow", [unit(who, 1, 6)]);
  },
  progress: (p) => championName(augValue(p, "da_staroftheshow", "champion")),
});
const STICK_TRAITS = ["Rock", "Arcanist", "Beach Pop", "Swiftstriker", "Choreographer", "Pentakill", "Slayer", "Heartsteel", "Ionic Spark", "K/DA"];
rule("da_westicktogether", {
  combat: true,
  onPick: (m, p) => {
    const trait = pick(STICK_TRAITS);
    setAugValue(p, "da_westicktogether", "trait", getAllTraitNamesEn().indexOf(trait) + 1);
    say(m, p, "da_westicktogether", [item(START_EMBLEM[trait]), anvil("completed")]);
  },
  progress: (p) => {
    const t = getAllTraitNamesEn()[augValue(p, "da_westicktogether", "trait") - 1];
    return t ? getTraitNameKo(t) : null;
  },
});
rule("da_18_fourcing", {
  combat: true,
  onPick: (m, p) => {
    const who = pickChampion(m.pool, { cost: 4 });
    if (!who) return;
    setAugValue(p, "da_18_fourcing", "champion", championIndex(who));
    say(m, p, "da_18_fourcing", [unit(who)]);
  },
  progress: (p) => championName(augValue(p, "da_18_fourcing", "champion")),
});
const reunion = (id: string, value: 10 | 16): void =>
  rule(id, {
    onPick: (m, p) => {
      const wanted = L.reunionPack(value);
      const costs = wanted.map((x) => (typeof x === "number" ? x : x[0]));
      const traits = getAllTraitNamesEn().filter((t) =>
        costs.every((c) => getAllChampions().some((d) => d.cost === c && d.traitsEn.includes(t))));
      const trait = traits.length > 0 ? pick(traits) : undefined;
      if (trait) tell(m, p, `공유 특성: ${getTraitNameKo(trait)}`, "cyan");
      say(m, p, id, wanted.map((x) => ({
        t: "cost" as const, cost: typeof x === "number" ? x : x[0], star: typeof x === "number" ? 1 : x[1], ...(trait ? { trait } : {}),
      })));
    },
  });
reunion("da_reunionshowi", 10);
reunion("da_reunionshowii", 16);

// ------------------------------------------------------------ 훈련 봇

rule("da_armorstand", { grants: [{ t: "dummy", id: DUMMY_ARMOR, items: ["DA_ThiefsGloves"] }], passive: true });
rule("da_omelas", { grants: [{ t: "dummy", id: DUMMY_OMELAS }], passive: true });
rule("da_pinata", { grants: [{ t: "dummy", id: DUMMY_PINATA, items: ["GiantsBelt", "GiantsBelt", "GiantsBelt"] }], passive: true });
rule("da_thetower", { grants: [{ t: "dummy", id: DUMMY_TOWER }], passive: true });
rule("da_dummify", {
  humanOnly: true,
  onPick: (m, p) => {
    let total = 0;
    for (const u of p.units) {
      if (u.isDummy) continue;
      total += (getChampionDef(u.defId)?.hpByStar?.[u.star - 1] ?? 0);
      for (const it of u.items) giveItem(p, it);
      returnUnitCopiesToPool(u, m.pool);
    }
    p.units = p.units.filter((u) => u.isDummy);
    grantUnit(m, p, DUMMY_DUMMIFY, 1);
    const bot = p.units.find((u) => u.defId === DUMMY_DUMMIFY);
    if (bot) {
      bot.growth = { dummyHp: Math.round(total * 0.75), dummyStage: m.stage };
      bot.boardPos ??= findFirstEmptyBoardCoord(p.units);
    }
    say(m, p, "da_dummify", [{ t: "cost", cost: 2, star: 2, nonTank: true }]);
  },
});

// ------------------------------------------------------------ 전투 효과 + 시작 보상

const combatWith = (id: string, ...grants: Grant[]): void => rule(id, { grants, combat: true });
combatWith("da_armedandgenerous", item("DA_HextechGunblade"));
combatWith("da_augment19_heartsteel_bigsolo", unit("DA_Sett19"), unit("DA_Kayn19"), unit("DA_Ezreal19"));
combatWith("da_augment19_heartsteel_smallsquad", unit("DA_Sett19"), unit("DA_Ezreal19"));
combatWith("da_classical19_combataugment", unit("DA_Katarina19"), unit("DA_RenataGlasc19"));
combatWith("da_cookingpot", item("FryingPan"));
combatWith("da_critquintessence", gold(8));
combatWith("da_critquintessenceplus", gold(14));
combatWith("da_crymeariver", item("TearOfTheGoddess"));
combatWith("da_deadlierblades", item("DA_Deathblade"));
combatWith("da_deadliercaps", item("DA_RabadonsDeathcap"));
const ROCKERS = [unit("DA_Varus19"), unit("DA_Olaf19"), unit("DA_Camille19")];
combatWith("da_demonvision19_deathbringer", ...ROCKERS);
combatWith("da_demonvision19_rockallnite", ...ROCKERS);
combatWith("da_heartofsteel", item("DA_SteadfastHeart"));
const SPARKS = [unit("DA_Elise19"), unit("DA_Yunara19"), unit("DA_Annie19")];
combatWith("da_ionicspark19_foreverburningbrighter", ...SPARKS);
rule("da_ionicspark19_foreverburningbrighter", {
  onFightEnd: (_m, p, r) =>
    void addAugValue(p, "da_ionicspark19_foreverburningbrighter", "gifts", r.report.counters.ionicGifts ?? 0),
  progress: (p) => `팬의 선물 ${augValue(p, "da_ionicspark19_foreverburningbrighter", "gifts")}개`,
});
combatWith("da_ionicspark19_lightupthesky", ...SPARKS);
combatWith("da_ionicspark19_ourheartsaligned", ...SPARKS);
combatWith("da_jazz19_digonthis", unit("DA_Lucian19"), unit("DA_Galio19"));
combatWith("da_legionofthrees", emblem());
combatWith("da_luckygloves", item("SparringGloves", 2), gold(4));
combatWith("da_luckyglovesplus", item("SparringGloves", 2), later("pvp", 4, "행운의 장갑+", [item("SparringGloves")]));
combatWith("da_pentakill19_gatheringstorm", unit("DA_Olaf19"), unit("DA_Gnar19"), unit("DA_Karthus19"));
combatWith("da_promisedprotection", item("DA_ProtectorsVow"));
combatWith("da_renegade19_highrolling", unit("DA_Qiyana19"));
combatWith("da_seraphimsstaff", item("DA_ArchangelsStaff"));
rule("da_sololeveling", {
  combat: true,
  passive: true,
  onFightEnd: (m, p) => {
    const id = "da_sololeveling";
    if (augValue(p, id, "fights") >= 5) return;
    if (addAugValue(p, id, "fights", 1) === 5) say(m, p, id, [comp(2)]);
  },
  progress: (p) => `혼자 싸울 전투 ${Math.max(0, 5 - augValue(p, "da_sololeveling", "fights"))}번 남음`,
});
combatWith("da_soloplate", item("DA_GargoyleStoneplate"));
combatWith("da_spiritofredemption", item("DA_SpiritVisage"));
combatWith("da_thatsthatespresso", item("RecurveBow"));
combatWith("da_truedamage19_painintopassion", unit("DA_Kennen19"), unit("DA_Qiyana19"), unit("DA_Senna19"));
rule("da_truedamage19_painintopassion", {
  onPvpEnd: (m, p, r) => {
    if (r.lost && p.traitState.tdSideB) say(m, p, "da_truedamage19_painintopassion", [gold(3)]);
  },
});
combatWith("da_urf", item("Spatula"));
rule("da_zzrotaugment", { grants: [item("DA_Item_ZzRotPortal")] });
rule("da_randuinsomenaugment", { grants: [item("DA_Item_RanduinsOmen")] });
rule("da_zekesheraldaugment", { grants: [item("DA_Item_ZekesHerald")] });
rule("da_chaliceofpoweraugment", { grants: [item("DA_Item_ChaliceOfPower")] });
combatWith("da_19_hundredpercentchanceofslay", unit("DA_KaiSa19"), unit("DA_Evelynn19"));
const STAKE: Grant[] = [unit("DA_Leona19"), { t: "traitUnits", trait: "Prodigy", n: 2, maxCost: 4 }];
combatWith("da_augment19_manager_stakeholdermeeting", later("round", 4, "투자자 관리", STAKE));
combatWith("da_augment19_manager_stakeholdermeetinglate", ...STAKE);
combatWith("da_baronslair", { t: "random", kind: "tankItem" });
combatWith("da_beltoverflow", item("GiantsBelt", 4));
combatWith("da_swordoverflow", item("BFSword", 4));
combatWith("da_wandoverflow", item("NeedlesslyLargeRod", 4));
combatWith("da_cyberneticimplants_gold", item("BFSword"));
combatWith("da_cyberneticuplink_gold", item("TearOfTheGoddess"));
combatWith("da_kda19_runningwild", unit("DA_Neeko19"), unit("DA_Lillia19"));
combatWith("da_sweettreats", anvil("artifact"));
combatWith("da_thegoldendragon", item("DA_Artifact_MogulsMail"));
rule("da_thegoldendragon", { passive: true });
combatWith("da_gildedsteel", cost(5, 2));
rule("da_forgedinstrength", {
  grants: [artifact()],
  onRound: (m, p) => {
    const id = "da_forgedinstrength";
    if (p.hp >= 35 || augValue(p, id, "paid")) return;
    setAugValue(p, id, "paid", 1);
    say(m, p, id, [artifact(), full(), comp(3)]);
  },
});
combatOnly(
  "da_bodyguardtraining", "da_comebackstory", "da_electrochargei", "da_electrochargeii", "da_goodforsomethingi",
  "da_19_rarecollection", "da_arcaneviktory", "da_ascension", "da_partialascension", "da_battleofthebands",
  "da_boxinglessons", "da_celestialblessingi", "da_celestialblessingii", "da_celestialblessingiii", "da_corrosion",
  "da_fighterflight", "da_fighterflightii", "da_findyourcenter", "da_focusedfire", "da_giantandmighty",
  "da_glasscannon_silver", "da_glasscannon_gold", "da_grouphugi", "da_grouphugii", "da_healingorbsi", "da_healingorbsii",
  "da_holdtheline", "da_itsmebaby", "da_jeweledlotus_i", "da_jeweledlotus_ii", "da_madscience", "da_makeshiftarmori",
  "da_makeshiftarmorii", "da_plotarmor", "da_soulawakening", "da_strangeduet", "da_strangeduetii", "da_strangeduetiii",
  "da_submittothepit", "da_thedrop", "da_thedropgold", "da_tonsofstatsi", "da_tonsofstatsii", "da_twinguardians",
  "da_verticalityi", "da_verticalityii", "da_verticalityiii",
);
/** 영웅 증강: 전투에서 바뀌는 내용은 heroAugments.ts 에 있다 */
for (const [key, who] of [["elise", "DA_Elise19"], ["kennen", "DA_Kennen19"], ["lillia", "DA_Lillia19"], ["olaf", "DA_Olaf19"], ["sett", "DA_Sett19"], ["annie", "DA_Annie19"], ["renekton", "DA_Renekton19"]]) {
  rule(`da_${key}19_heroaugment`, { grants: [unit(who)], passive: true });
}

// ------------------------------------------------------------ 추가 선물: 전리품 구를 열 때마다

for (const [id, n] of [["da_bonusgift", 1], ["da_bonusgiftplus", 2]] as const) {
  rule(id, {
    onPick: (m, p) => {
      for (let i = 0; i < n; i++) say(m, p, id, L.grayLoot(m.stage));
    },
  });
}
/** 전리품 구를 하나 연 뒤 부른다. 몬스터가 떨어뜨린 구는 35%, 그 밖은 18% */
export function afterOrbOpened(m: MatchCtx, p: PlayerState, fromMonster: boolean): void {
  const id = has(p, "da_bonusgift") ? "da_bonusgift" : has(p, "da_bonusgiftplus") ? "da_bonusgiftplus" : null;
  if (!id) return;
  for (let depth = 0; depth < 2; depth++) {
    const sure = augValue(p, id, "misses") >= 3;
    if (!sure && !chance(fromMonster ? 0.35 : 0.18)) {
      addAugValue(p, id, "misses", 1);
      return;
    }
    setAugValue(p, id, "misses", 0);
    say(m, p, id, L.grayLoot(m.stage));
  }
}

// ------------------------------------------------------------ 치트 코드

const CHEAT_KEYS = ["", "B", "X", "R", "S"];
const CHEAT_KO: Record<string, string> = { B: "구매", X: "경험치", R: "새로고침", S: "판매" };
export type CheatAction = "B" | "X" | "R" | "S";
const cheatIds: [string, "s" | "g" | "p"][] = [["da_cheatcode", "s"], ["da_cheatcodegold", "g"], ["da_cheatcodeprismatic", "p"]];
const cheatCode = (p: PlayerState, id: string): string =>
  [...String(augValue(p, id, "code") || "")].map((d) => CHEAT_KEYS[Number(d)]).join("");
function newCheatCode(m: MatchCtx, p: PlayerState, id: string): void {
  const code = pick(L.CHEAT_CODES[Math.min(6, Math.max(2, m.stage))]);
  setAugValue(p, id, "code", Number([...code].map((c) => CHEAT_KEYS.indexOf(c)).join("")));
  setAugValue(p, id, "at", 0);
  tell(m, p, `새 치트 코드: ${[...code].map((c) => CHEAT_KO[c]).join(" → ")}`, "purple");
}
for (const [id] of cheatIds) {
  rule(id, {
    humanOnly: true,
    onPick: (m, p) => newCheatCode(m, p, id),
    onStage: (m, p) => newCheatCode(m, p, id),
    progress: (p) => {
      const code = cheatCode(p, id);
      return code ? `${[...code].map((c) => CHEAT_KO[c]).join(" → ")} (${augValue(p, id, "at")}/${code.length})` : "이번 스테이지 완료";
    },
  });
}
/** 상점에서 한 행동을 치트 코드와 맞춰 본다 */
export function recordAction(m: MatchCtx, p: PlayerState, action: CheatAction): void {
  for (const [id, tier] of cheatIds) {
    const code = has(p, id) ? cheatCode(p, id) : "";
    if (!code) continue;
    const at = augValue(p, id, "at");
    const next = code[at] === action ? at + 1 : code[0] === action ? 1 : 0;
    setAugValue(p, id, "at", next);
    if (next < code.length) continue;
    setAugValue(p, id, "code", 0);
    say(m, p, id, L.CHEAT_REWARDS[tier][Math.min(6, Math.max(2, m.stage))]);
  }
}

// ------------------------------------------------------------ 바깥에서 쓰는 함수

export const getAugmentRule = (id: string): AugmentRule | undefined => RULES[id.toLowerCase()];

/** 적힌 효과가 실제로 있는 증강인지 */
export function isAugmentImplemented(id: string): boolean {
  const key = id.toLowerCase();
  const r = RULES[key];
  if (!r || UNOFFERED_AUGMENTS[key]) return false;
  return !r.combat || isAugmentCombatImplemented(key);
}

let offered: ReturnType<typeof getAllAugments> | null = null;
/** 선택지에 나올 수 있는 증강 */
export function offeredAugments(forBot = false): ReturnType<typeof getAllAugments> {
  offered ??= getAllAugments().filter((a) => isAugmentImplemented(a.id));
  return forBot ? offered.filter((a) => !getAugmentRule(a.id)?.humanOnly) : offered;
}

/** 증강을 고른다: 목록에 넣고 바로 받는 것을 준다 */
export function takeAugment(m: MatchCtx, p: PlayerState, id: string): void {
  const key = id.toLowerCase();
  const def = getAugmentDef(key);
  const r = RULES[key];
  if (!def || !r) return;
  p.augments.push(key);
  if (r.grants?.length) say(m, p, key, r.grants);
  r.onPick?.(m, p);
}

function each(p: PlayerState, run: (r: AugmentRule) => void): void {
  for (const id of [...p.augments]) {
    const r = RULES[id.toLowerCase()];
    if (r) run(r);
  }
}
export const runRoundHooks = (m: MatchCtx, p: PlayerState) => each(p, (r) => r.onRound?.(m, p));
export const runStageHooks = (m: MatchCtx, p: PlayerState) => each(p, (r) => r.onStage?.(m, p));
export const runPvpRoundHooks = (m: MatchCtx, p: PlayerState) => each(p, (r) => r.onPvpRound?.(m, p));
export const runIncomeHooks = (m: MatchCtx, p: PlayerState, interest: number) => each(p, (r) => r.onIncome?.(m, p, interest));
export const runCraftHooks = (m: MatchCtx, p: PlayerState) => each(p, (r) => r.onCraft?.(m, p));
export const runBuyHooks = (m: MatchCtx, p: PlayerState, u: OwnedUnit) => each(p, (r) => r.onBuy?.(m, p, u));
export const runStarUpHooks = (m: MatchCtx, p: PlayerState, u: OwnedUnit) => each(p, (r) => r.onStarUp?.(m, p, u));
export function runFightHooks(m: MatchCtx, p: PlayerState, res: FightResult): void {
  each(p, (r) => {
    r.onFightEnd?.(m, p, res);
    if (!res.isPve) r.onPvpEnd?.(m, p, res);
  });
}
setStarUpHook(runStarUpHooks);
setLevelUpHook((m, p, level) => each(p, (r) => r.onLevel?.(m, p, level)));

/** 증강이 지금 어디까지 왔는지 한 줄로 (없으면 null) */
export function augmentProgress(p: PlayerState, id: string): string | null {
  const own = RULES[id.toLowerCase()]?.progress?.(p) ?? null;
  const name = getAugmentDef(id)?.nameKo;
  const timer = p.timers.find((t) => t.labelKo === name);
  const wait = timer
    ? `${timer.left}${timer.when === "pvp" ? "번의 플레이어 대상 전투" : timer.when === "stage" ? "스테이지" : "라운드"} 뒤 ${describeGrants(timer.grants)}`
    : null;
  return [own, wait].filter(Boolean).join(" · ") || null;
}
