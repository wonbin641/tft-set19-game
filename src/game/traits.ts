import snapshotJson from "@/data/snapshot.json";
import koDictJson from "@/data/ko-dict.json";
import set19IntelJson from "@/data/set19-intel.json";
import type { ActiveTraitSummary, ArenaHex, OwnedUnit, TraitTierLevel } from "./types";
import { getChampionCollabBaseNameKo, getChampionDef } from "./champions";
import { getItemDef } from "./items";

interface RawTrait {
  id: string;
  name: string;
  icon: string;
  breakpoints: number[];
}

const rawTraits = (snapshotJson as unknown as { traits: RawTrait[] }).traits;
const koDict = koDictJson as unknown as {
  idToKo: Record<string, string>;
  traitKoByEn: Record<string, string>;
};
const intel = set19IntelJson as unknown as {
  collabSona: string;
  collabGroups: { id: number; champions: string[] }[];
};

/** snapshot.json에서 빈 배열로 내려오는 특성의 세트 19 실제 구간 보정 */
const BREAKPOINT_OVERRIDES: Record<string, number[]> = {
  "True Damage": [2, 4, 6, 9],
  "Rising Star": [1],
  Superstar: [1],
};

const TRAIT_DESCRIPTIONS_KO: Record<string, string> = {
  "K/DA": "전장의 스포트라이트 칸에서 전투를 시작하는 아군이 최대 체력과 공격력·주문력을 얻습니다. K/DA 챔피언은 두 배로 얻습니다.",
  Heartsteel: "적 처치 및 플레이어 전투 후 하트를 획득하며 4라운드마다 누적 하트를 골드·아이템 보상으로 전환합니다.",
  "True Damage": "공격 및 스킬이 추가 고정 피해를 입힙니다. 아이템 장착 시 [블링 보너스]로 고정 피해가 추가 상승합니다.",
  Collab: "세트 19 공식 콜라보 40세트 중 동일 세트의 멤버를 3명/5명 배치하면 팀 전체 피해 증폭·보호막·흡혈을 획득합니다. (소나는 모든 콜라보 와일드카드)",
  Pentakill: "펜타킬 챔피언이 피해 감소와 추가 피해량을 얻으며, 킬 달성 시 메탈 폭주로 효과가 증폭됩니다.",
  "Ionic Spark": "전투 중 주기적으로 적 진영에 연쇄 번개를 내리꽂고 마법 저항력을 감소시킵니다.",
  "Beach Pop": "주기적인 해변 파도가 아군을 치유하고 주변 적에게 마법 물보라 피해를 입힙니다.",
  Rock: "공격력·주문력이 증가하며 체력 50% 이하 시 강인한 보호막과 피해 흡혈이 발동합니다.",
  Classical: "아군이 모든 피해 흡혈(8%)과 교향곡 피해 증폭(최대 38%)을 획득합니다.",
  Hyperpop: "스킬 사용 시 인접 아군에게 마나와 공격 속도를 부여합니다.",
  Jazz: "현재 활성화된 고유 외 특성 하나당 아군 전체가 추가 최대 체력과 피해 증폭을 얻습니다.",
  Illbeats: "방어력·마법 저항력을 얻으며 적 처치 시 최대 24% 확률로 1골드를 드롭합니다.",
  "Gu Feng": "천상의 기운으로 아군 전체가 체력, 공격 속도, 모든 피해 흡혈을 얻습니다.",
  EDM: "EDM 챔피언이 스킬 시전 시 동기화된 레이저 파동이 추가 폭발합니다.",
  Encore: "스킬 시전 시 확률적으로(4앙코르 시 확정) 55% 위력의 앙코르 스킬을 한 번 더 발동합니다.",
  Arcanist: "아군 전체가 주문력을 얻고, 비전 마법사는 대폭 강화된 추가 주문력(최대 +80)을 얻습니다.",
  Bodyguard: "방어력이 크게 증가하고 전투 시작 시 보호막을 획득해 주변 적의 공격을 유도합니다.",
  Juggernaut: "받는 피해가 감소하며 체력이 50% 아래로 내려가면 피해 감소량이 크게 상승합니다.",
  Frontman: "최대 체력이 비율로 증가하며 체력 40% 도달 시 두꺼운 보호막을 획득합니다.",
  Slayer: "모든 피해 흡혈과 추가 공격력을 얻으며 잃은 체력에 비례해 공격력이 증폭됩니다.",
  Swiftstriker: "기본 공격 시마다 공격 속도가 중첩되어 급격히 빨라집니다.",
  Trickshot: "투사체와 스킬이 주변 다른 적에게 추가 도탄됩니다.",
  Hitmaker: "공격력이 크게 증가(4스타 제조기 +45%)하고 체력이 낮은 적에게 치명적인 마무리 피해를 입힙니다.",
  Choreographer: "아군에게 공격 속도·주문력과 회복/보호막 강화 효과를 제공합니다.",
  Prodigy: "아군 전체가 초당 마나 재생 효과를 얻고 신동 챔피언은 두 배로 회복합니다.",
  Renegade: "치명타 확률이 증가하고 스킬에 치명타가 적용됩니다.",
  Manager: "전투 시작 시 인접 캐리에게 마나와 보호막을 지원합니다.",
  "R&B": "부드러운 그루브 오라로 주변 적의 방어/마저를 약화시키고 아군 체력을 회복시킵니다.",
  Indie: "세라핀 전용 특성 — 별 등급 상승 시 [떠오르는 별(2★)] → [슈퍼스타(3★)]로 진화합니다.",
  "8-Bit": "전투 중 입힌 누적 피해량으로 하이스코어를 갱신할 때마다 미스 포츈의 공격력이 영구 상승합니다.",
  "Beat Master": "렐이 전열과 후열을 잇는 자기장 방벽으로 아군 방어력을 강화합니다.",
  "Boy Band": "라칸이 매혹의 퍼포먼스로 주변 아군의 마나 회복과 보호막 효율을 극대화합니다.",
  Composer: "말자하의 공허 선율이 지속 마법 피해를 증폭시킵니다.",
  Country: "알리스타가 공포의 군마 기운으로 전열 돌파력과 광역 군중 제어를 얻습니다.",
  Disco: "누누와 윌럼프가 미러볼 오라로 주변 아군의 공속과 체력 회복을 매초 높입니다.",
  Emo: "아무무가 아군의 스킬 사망/피격 시 마나를 빠르게 충전합니다.",
  Freestyle: "아칼리(TD)가 전장 위치에 따라 추가 고정 피해와 회피 기동을 얻습니다.",
  Goth: "제리가 과충전 번개 사격을 개방합니다.",
  "Hype Man": "티모가 무대 열기를 띄워 주변 아군의 치명타와 속도를 높입니다.",
  Mariachi: "니달리가 야성 도약과 처치 관여 시 공속 폭주를 얻습니다.",
  "Melodic Heart": "그웬이 가위질마다 선율 중첩을 쌓아 절단 범위를 넓힙니다.",
  "One Monster Band": "내셔 남작 단독 전설 특성 — 팀 슬롯 1칸으로 보스급 체력과 군중 제어 저항을 가집니다.",
  Producer: "소나가 모든 [콜라보] 세트의 와일드카드 멤버로 인정되며 아군 전체에 프리즘 화음을 부여합니다.",
  "Record Mogul": "문도 박사가 보유 골드에 비례해 추가 최대 체력과 재생력을 얻습니다.",
  Synthwave: "가렌이 신스웨이브 파동으로 회전 타격과 마법 저항력을 얻습니다.",
  Tango: "트위스티드 페이트가 카드 투척 속도와 골드 카드 기절 확률을 얻습니다.",
  Windblessed: "잔나가 순풍으로 아군 전체의 공격 속도와 이동 속도를 상승시킵니다.",
};

const TRAIT_META_BY_EN = new Map<string, RawTrait & { nameKo: string; effectiveBreakpoints: number[] }>();
for (const t of rawTraits) {
  const nameKo = koDict.idToKo[t.id] ?? koDict.traitKoByEn[t.name] ?? t.name;
  const effectiveBreakpoints =
    BREAKPOINT_OVERRIDES[t.name] ?? (t.breakpoints.length > 0 ? t.breakpoints : [1]);
  TRAIT_META_BY_EN.set(t.name, {
    ...t,
    nameKo,
    effectiveBreakpoints,
  });
}

function computeTierLevel(
  nameEn: string,
  breakpoints: number[],
  activeBp: number,
): TraitTierLevel {
  if (activeBp <= 0) return "inactive";
  if (breakpoints.length === 1 && breakpoints[0] === 1 && nameEn !== "Heartsteel" && nameEn !== "R&B") {
    return "unique";
  }
  const idx = breakpoints.indexOf(activeBp);
  if (breakpoints.length >= 4 && idx >= breakpoints.length - 1 && activeBp >= 7) {
    return "prismatic";
  }
  if (breakpoints.length === 1) return "gold";
  if (idx === 0) return "bronze";
  if (idx === 1 && breakpoints.length >= 3) return "silver";
  if (idx === 2 && breakpoints.length >= 4) return "gold";
  return idx >= breakpoints.length - 1 ? (activeBp >= 9 ? "prismatic" : "gold") : "silver";
}

/** 보드에 배치된 기물들로부터 활성/비활성 특성 요약을 정확히 계산 */
export function evaluateBoardTraits(boardUnits: OwnedUnit[]): ActiveTraitSummary[] {
  // 동일 챔피언(defId)은 시너지 카운트에서 1회만 집계 (단, 장착한 상징은 각각 유효 챔피언 기준으로 집계)
  const uniqueUnitsByDef = new Map<string, { traitsEn: Set<string>; star: number; baseNameKo: string }>();

  for (const u of boardUnits) {
    const def = getChampionDef(u.defId);
    if (!def) continue;

    let entry = uniqueUnitsByDef.get(u.defId);
    if (!entry) {
      entry = {
        traitsEn: new Set(def.traitsEn),
        star: u.star,
        baseNameKo: getChampionCollabBaseNameKo(def),
      };
      uniqueUnitsByDef.set(u.defId, entry);
    } else if (u.star > entry.star) {
      entry.star = u.star;
    }

    // 세라핀 별 등급 진화 특성 반영
    if (u.defId === "DA_Seraphine19_Indie") {
      entry.traitsEn.delete("Indie");
      entry.traitsEn.delete("Rising Star");
      entry.traitsEn.delete("Superstar");
      if (entry.star >= 3) entry.traitsEn.add("Superstar");
      else if (entry.star === 2) entry.traitsEn.add("Rising Star");
      else entry.traitsEn.add("Indie");
    }

    // 상징 아이템 특성 추가
    for (const itemId of u.items) {
      const itemDef = getItemDef(itemId);
      if (itemDef?.grantedTraitEn) {
        entry.traitsEn.add(itemDef.grantedTraitEn);
      }
    }
  }

  const traitCounts = new Map<string, number>();
  const boardChampionKoNames = new Set<string>();

  for (const entry of uniqueUnitsByDef.values()) {
    boardChampionKoNames.add(entry.baseNameKo);
    for (const tEn of entry.traitsEn) {
      traitCounts.set(tEn, (traitCounts.get(tEn) ?? 0) + 1);
    }
  }

  // 세트 19 공식 콜라보 40세트 + 소나 와일드카드 계산!
  const hasSona = boardChampionKoNames.has(intel.collabSona) || boardChampionKoNames.has("소나");
  let bestCollabGroup: {
    groupId: number;
    count: number;
    matchedMembersKo: string[];
    fullMembersKo: string[];
  } | null = null;

  for (const grp of intel.collabGroups) {
    const matched = grp.champions.filter((ko) => boardChampionKoNames.has(ko));
    const totalCount = matched.length + (hasSona && !matched.includes("소나") ? 1 : 0);
    const matchedWithSona = hasSona && !matched.includes("소나") ? [...matched, "소나(와일드카드)"] : matched;
    if (
      totalCount >= 2 &&
      (!bestCollabGroup || totalCount > bestCollabGroup.count)
    ) {
      bestCollabGroup = {
        groupId: grp.id,
        count: totalCount,
        matchedMembersKo: matchedWithSona,
        fullMembersKo: grp.champions,
      };
    }
  }

  if (bestCollabGroup && bestCollabGroup.count >= 2) {
    traitCounts.set("Collab", Math.max(traitCounts.get("Collab") ?? 0, bestCollabGroup.count));
  }

  const summaries: ActiveTraitSummary[] = [];
  for (const [tEn, count] of traitCounts.entries()) {
    if (count <= 0) continue;
    const meta = TRAIT_META_BY_EN.get(tEn);
    const breakpoints = meta?.effectiveBreakpoints ?? [2, 4, 6];
    let activeBp = 0;
    for (const bp of breakpoints) {
      if (count >= bp) activeBp = bp;
    }
    const tier = computeTierLevel(tEn, breakpoints, activeBp);
    const nameKo = meta?.nameKo ?? koDict.traitKoByEn[tEn] ?? tEn;
    let descKo = TRAIT_DESCRIPTIONS_KO[tEn] ?? `${nameKo} 시너지 효과`;

    let collabMatch: ActiveTraitSummary["collabMatch"];
    if (tEn === "Collab" && bestCollabGroup) {
      collabMatch = {
        groupId: bestCollabGroup.groupId,
        matchedMembersKo: bestCollabGroup.matchedMembersKo,
        fullMembersKo: bestCollabGroup.fullMembersKo,
      };
      descKo = `[콜라보 #${bestCollabGroup.groupId} 세트] (${bestCollabGroup.fullMembersKo.join(" · ")}) — 현재 ${bestCollabGroup.matchedMembersKo.join(", ")} 배치됨`;
    }

    summaries.push({
      id: meta?.id ?? tEn,
      nameEn: tEn,
      nameKo,
      count,
      breakpoints,
      activeBreakpoint: activeBp,
      tier,
      descKo,
      collabMatch,
    });
  }

  const tierRank: Record<TraitTierLevel, number> = {
    prismatic: 6,
    unique: 5,
    gold: 4,
    silver: 3,
    bronze: 2,
    inactive: 1,
  };

  summaries.sort((a, b) => {
    const rDiff = tierRank[b.tier] - tierRank[a.tier];
    if (rDiff !== 0) return rDiff;
    return b.count - a.count || a.nameKo.localeCompare(b.nameKo, "ko");
  });

  return summaries;
}

/** K/DA 스포트라이트 전장 칸 생성 (라운드/스테이지마다 대칭 패턴 제공) */
export function getKdaSpotlightHexes(stage: number): ArenaHex[] {
  const patterns: [number, number][][] = [
    [
      [0, 1],
      [0, 5],
      [3, 0],
      [3, 3],
      [3, 6],
    ],
    [
      [0, 2],
      [0, 4],
      [2, 1],
      [2, 5],
      [3, 3],
    ],
    [
      [1, 1],
      [1, 3],
      [1, 5],
      [3, 1],
      [3, 5],
    ],
  ];
  const p = patterns[stage % patterns.length];
  const hexes: ArenaHex[] = [];
  for (const [pRow, pCol] of p) {
    // 아군 영역 (row 4..7)
    const allyRow = 4 + pRow;
    hexes.push({ row: allyRow, col: pCol });
    // 적군 180도 점대칭 영역 (row 0..3)
    hexes.push({ row: 7 - allyRow, col: 6 - pCol });
  }
  return hexes;
}

/** 활성 특성을 전투 스탯 보너스로 변환 */
export interface TeamTraitCombatModifiers {
  teamApBonus: number;
  arcanistExtraAp: number;
  teamHpPct: number;
  teamDamageAmp: number;
  teamOmnivamp: number;
  teamArmor: number;
  teamMr: number;
  teamManaPerSec: number;
  teamAttackSpeedPct: number;
  kdaLevel: number;
  trueDamageBonusPct: number;
  pentakillReduction: number;
  pentakillAmp: number;
  bodyguardArmor: number;
  bodyguardShield: number;
  juggernautReduction: number;
  frontmanHpPct: number;
  slayerOmnivamp: number;
  slayerAdPct: number;
  swiftstrikerAsPerHit: number;
  trickshotBounces: number;
  hitmakerAdPct: number;
  renegadeCrit: number;
  renegadeSkillCrit: boolean;
  encoreDoubleCastChance: number;
  ionicSparkLightningDmg: number;
  beachPopHeal: number;
  illbeatsGoldChance: number;
  heartsteelMultiplier: number;
}

export function computeTeamTraitModifiers(traits: ActiveTraitSummary[]): TeamTraitCombatModifiers {
  const m: TeamTraitCombatModifiers = {
    teamApBonus: 0,
    arcanistExtraAp: 0,
    teamHpPct: 0,
    teamDamageAmp: 0,
    teamOmnivamp: 0,
    teamArmor: 0,
    teamMr: 0,
    teamManaPerSec: 0,
    teamAttackSpeedPct: 0,
    kdaLevel: 0,
    trueDamageBonusPct: 0,
    pentakillReduction: 0,
    pentakillAmp: 0,
    bodyguardArmor: 0,
    bodyguardShield: 0,
    juggernautReduction: 0,
    frontmanHpPct: 0,
    slayerOmnivamp: 0,
    slayerAdPct: 0,
    swiftstrikerAsPerHit: 0,
    trickshotBounces: 0,
    hitmakerAdPct: 0,
    renegadeCrit: 0,
    renegadeSkillCrit: false,
    encoreDoubleCastChance: 0,
    ionicSparkLightningDmg: 0,
    beachPopHeal: 0,
    illbeatsGoldChance: 0,
    heartsteelMultiplier: 0,
  };

  const activeNonUniqueCount = traits.filter((t) => t.tier !== "inactive" && t.tier !== "unique").length;

  for (const t of traits) {
    if (t.activeBreakpoint <= 0) continue;
    const bp = t.activeBreakpoint;

    switch (t.nameEn) {
      case "Arcanist":
        // 19.2b 패치 노트 반영: (6) 아군 주문력 35, 비전 마법사 80
        m.teamApBonus += bp >= 6 ? 35 : bp >= 4 ? 22 : 15;
        m.arcanistExtraAp += bp >= 6 ? 80 : bp >= 4 ? 50 : 25;
        break;
      case "Bodyguard":
        m.bodyguardArmor += bp >= 6 ? 130 : bp >= 4 ? 75 : 35;
        m.bodyguardShield += bp >= 6 ? 550 : bp >= 4 ? 320 : 160;
        break;
      case "Juggernaut":
        m.juggernautReduction += bp >= 6 ? 32 : bp >= 4 ? 22 : 14;
        break;
      case "Frontman":
        m.frontmanHpPct += bp >= 6 ? 48 : bp >= 4 ? 30 : 16;
        break;
      case "Slayer":
        m.slayerOmnivamp += bp >= 6 ? 25 : bp >= 4 ? 18 : 12;
        m.slayerAdPct += bp >= 6 ? 45 : bp >= 4 ? 28 : 15;
        break;
      case "Swiftstriker":
        m.swiftstrikerAsPerHit += bp >= 5 ? 11 : bp >= 4 ? 8 : bp >= 3 ? 6 : 4;
        break;
      case "Trickshot":
        m.trickshotBounces = bp >= 4 ? 2 : 1;
        break;
      case "Hitmaker":
        // 19.2b 패치 노트 반영: (4) 스타 제조기 공격력 +45%
        m.hitmakerAdPct += bp >= 4 ? 45 : 22;
        break;
      case "Renegade":
        m.renegadeCrit += bp >= 5 ? 45 : bp >= 4 ? 35 : bp >= 3 ? 25 : 15;
        m.renegadeSkillCrit = true;
        break;
      case "Prodigy":
        m.teamManaPerSec += bp >= 5 ? 7 : bp >= 4 ? 5 : bp >= 3 ? 3.5 : 2;
        break;
      case "Choreographer":
        m.teamAttackSpeedPct += bp >= 5 ? 32 : bp >= 4 ? 22 : bp >= 3 ? 15 : 10;
        m.teamApBonus += bp >= 5 ? 28 : bp >= 4 ? 18 : 10;
        break;
      case "Classical":
        // 19.2b 패치 노트 반영: (4) 흡혈 8%, (6) 피해 증폭 38%
        m.teamOmnivamp += bp >= 4 ? 8 : 5;
        m.teamDamageAmp += bp >= 6 ? 38 : bp >= 4 ? 20 : 10;
        break;
      case "K/DA":
        m.kdaLevel = bp >= 10 ? 4 : bp >= 7 ? 3 : bp >= 5 ? 2 : 1;
        break;
      case "True Damage":
        m.trueDamageBonusPct = bp >= 9 ? 65 : bp >= 6 ? 38 : bp >= 4 ? 24 : 14;
        break;
      case "Pentakill":
        m.pentakillReduction = bp >= 7 ? 24 : bp >= 5 ? 16 : 10;
        m.pentakillAmp = bp >= 7 ? 42 : bp >= 5 ? 26 : 15;
        break;
      case "Collab":
        m.teamDamageAmp += bp >= 5 ? 24 : 12;
        m.teamHpPct += bp >= 5 ? 18 : 9;
        m.teamOmnivamp += bp >= 5 ? 10 : 5;
        break;
      case "Jazz": {
        const hpPer = bp >= 4 ? 4 : bp >= 3 ? 3 : 2;
        const ampPer = bp >= 4 ? 3 : bp >= 3 ? 2 : 1.2;
        m.teamHpPct += Math.round(activeNonUniqueCount * hpPer);
        m.teamDamageAmp += Math.round(activeNonUniqueCount * ampPer);
        break;
      }
      case "Hyperpop":
        m.teamAttackSpeedPct += bp >= 4 ? 22 : 12;
        m.teamManaPerSec += bp >= 4 ? 3 : 1.5;
        break;
      case "Gu Feng":
        m.teamHpPct += bp >= 4 ? 18 : bp >= 3 ? 12 : 8;
        m.teamAttackSpeedPct += bp >= 4 ? 18 : 10;
        m.teamOmnivamp += bp >= 4 ? 10 : 5;
        break;
      case "Rock":
        m.teamDamageAmp += bp >= 7 ? 32 : bp >= 5 ? 22 : 12;
        break;
      case "Encore":
        m.encoreDoubleCastChance = bp >= 4 ? 1.0 : 0.45;
        break;
      case "Ionic Spark":
        m.ionicSparkLightningDmg = bp >= 10 ? 520 : bp >= 7 ? 280 : bp >= 5 ? 175 : 100;
        break;
      case "Beach Pop":
        m.beachPopHeal = bp >= 7 ? 260 : bp >= 5 ? 160 : 95;
        break;
      case "Illbeats":
        m.teamArmor += bp >= 4 ? 35 : 18;
        m.teamMr += bp >= 4 ? 35 : 18;
        m.illbeatsGoldChance = bp >= 4 ? 0.24 : bp >= 3 ? 0.16 : 0.1;
        break;
      case "Heartsteel":
        // 19.2b 패치 노트 반영: (7) +140% (2.4배)
        m.heartsteelMultiplier = bp >= 7 ? 2.4 : bp >= 5 ? 1.8 : bp >= 3 ? 1.25 : 1.0;
        break;
      case "Manager":
      case "R&B":
      case "EDM":
        m.teamArmor += 12;
        m.teamMr += 12;
        m.teamDamageAmp += 8;
        break;
      case "Producer":
      case "Windblessed":
      case "Disco":
      case "Boy Band":
        m.teamAttackSpeedPct += 12;
        m.teamManaPerSec += 1.5;
        break;
      default:
        break;
    }
  }

  return m;
}
