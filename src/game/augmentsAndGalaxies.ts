import aug21Json from "@/data/augments-2-1.json";
import aug32Json from "@/data/augments-3-2.json";
import aug42Json from "@/data/augments-4-2.json";
import augFullJson from "@/data/augments-ko-full.json";
import snapshotJson from "@/data/snapshot.json";
import koDictJson from "@/data/ko-dict.json";
import set19IntelJson from "@/data/set19-intel.json";
import type { AugmentDef, AugmentTier, GalaxyDef, UnitCost } from "./types";
import { getAllChampions, getChampionCollabBaseNameKo } from "./champions";
import { getAllItems, getEmblemItems } from "./items";

interface RawAugStageEntry {
  id: string;
  tier: AugmentTier;
}

interface RawAugFullEntry {
  id: string;
  nameEn: string;
  nameKo: string;
  descKo: string;
  effects?: Record<string, number>;
  icon?: string;
}

const rawSnapAugs = (snapshotJson as unknown as { augments: { id: string; name: string }[] }).augments;
const koDict = koDictJson as unknown as { idToKo: Record<string, string> };
const augFullMap = augFullJson as unknown as Record<string, RawAugFullEntry>;
const intel = set19IntelJson as unknown as {
  galaxies: {
    id: string;
    nameKo: string;
    nameEn: string;
    koAdvice: string;
  }[];
};

const GALAXY_RULE_DESC_KO: Record<string, string> = {
  "galaxy-augment-crescendo": "증강 등급이 실버(2-1) → 골드(3-2) → 프리즘(4-2) 순서로 점진 상승합니다.",
  "galaxy-cheaper-levels": "경험치 구매 비용이 4골드에서 3골드로 할인되어 빠른 고레벨 도달이 가능합니다.",
  "galaxy-golden-gala": "이번 게임에서 등장하는 모든 증강(2-1, 3-2, 4-2)이 골드 등급으로 고정됩니다.",
  "galaxy-scouting-party": "게임 시작 시 보너스 4골드와 자석 제거기를 지급받고 상대 AI 덱 정보가 즉시 공개됩니다.",
  "galaxy-completed-item-anvil": "게임 시작 시 무작위 완성 아이템 1개와 자석 제거기를 가지고 시작합니다.",
  "galaxy-component-anvils": "게임 시작 시 추가 조합 아이템 2개를 즉시 지급받습니다.",
  "galaxy-gold-subscription": "매 스테이지 시작 시 모든 플레이어가 보너스 7골드를 정기 지급받습니다. (19.2b 패치 반영)",
  "galaxy-golden-finale": "마지막 4-2 증강이 확정 골드 등급 및 보너스 8골드와 함께 제공됩니다.",
  "galaxy-golden-prelude": "첫 2-1 증강이 확정 골드 등급으로 등장하며 시작 골드 +3을 얻습니다.",
  "galaxy-gwens-gifts": "스테이지 2-1과 3-1에 그웬의 선물(조합 아이템 + 골드)이 추가 지급됩니다.",
  "galaxy-item-forge": "게임 시작 시 강력한 오른 유물 아이템 1개를 가지고 출발합니다.",
  "galaxy-reroll-subscription": "매 스테이지 시작마다 무료 상점 새로고침(리롤) 5회가 충전됩니다.",
  "galaxy-scuttle-party": "모든 크립(PvE) 라운드가 보물 바위 게로 대체되어 추가 골드와 아이템 구슬을 풍성하게 드롭합니다.",
  "galaxy-2-cost-start": "무작위 2코스트 챔피언 1명과 추가 2골드를 보유한 채 게임을 시작합니다.",
  "galaxy-3-cost-start": "무작위 3코스트 챔피언 1명을 보유한 채 게임을 시작합니다.",
  "galaxy-upgraded-start": "무작위 2성(★★) 1코스트 챔피언을 보유한 채 강력하게 출발합니다.",
  "galaxy-beat-drop": "매 스테이지 첫 전투 시작 시 추가 조합 아이템 또는 골드 비트가 드롭됩니다.",
  "galaxy-emblem-ensemble": "게임 시작 시 무작위 세트 19 특성 상징 2개를 즉시 획득합니다!",
  "galaxy-prismatic-finale": "마지막 4-2 증강이 확정 프리즘 등급으로 등장합니다.",
  "galaxy-prismatic-opener": "첫 2-1 증강이 확정 프리즘 등급으로 등장합니다!",
  "galaxy-prismatic-party": "이번 게임의 모든 증강(2-1, 3-2, 4-2)이 최고 등급인 프리즘으로 등장합니다!",
  "galaxy-star-attraction": "스테이지 3-1과 4-1에 고밸류 챔피언과 경험치 보너스(+6 XP)를 획득합니다.",
  "galaxy-lucky-treasure": "크립 라운드마다 추가 행운의 보물 구슬과 재조합기를 획득합니다.",
  "galaxy-prismatic-tour": "세트 19 대표 은하계! 시작 골드 +5, 상징 1개 지급, 프리즘 증강 확률이 대폭 상승합니다.",
  "galaxy-superstar": "3라운드마다 보너스 경험치(+4 XP)와 무료 리롤 1회를 지원받습니다. (19.2b 패치 반영)",
};

export const ALL_GALAXIES: GalaxyDef[] = intel.galaxies.map((g) => ({
  id: g.id,
  nameEn: g.nameEn,
  nameKo: g.nameKo,
  descKo: GALAXY_RULE_DESC_KO[g.id] ?? g.koAdvice,
  adviceKo: g.koAdvice,
}));

export function getGalaxyDef(id: string): GalaxyDef {
  return ALL_GALAXIES.find((g) => g.id === id) ?? ALL_GALAXIES[0];
}

/** DDragon에 없는 12개 세트 19 증강의 공식 한국어 번역 보강 */
const CUSTOM_KO_AUGMENTS: Record<string, { nameKo: string; descKo: string }> = {
  da_bulkshipping_i: {
    nameKo: "대량 배송 I",
    descKo: "즉시 무작위 조합 아이템 1개와 4골드를 획득합니다. 3라운드 후 조합 아이템 1개를 추가로 획득합니다.",
  },
  da_bulkshipping_ii: {
    nameKo: "대량 배송 II",
    descKo: "즉시 무작위 조합 아이템 2개와 6골드를 획득합니다.",
  },
  da_bulkshipping_iii: {
    nameKo: "대량 배송 III",
    descKo: "즉시 무작위 완성 아이템 1개, 조합 아이템 2개, 8골드를 획득합니다.",
  },
  da_bundleoshroomssilver: {
    nameKo: "버섯 꾸러미",
    descKo: "티모의 행운 꾸러미에서 8골드와 무작위 조합 아이템 1개를 획득하고 아군 공격 속도가 10% 증가합니다.",
  },
  da_diversification: {
    nameKo: "다각화",
    descKo: "활성화된 특성 하나당 아군 전체가 체력 55와 피해 증폭 2.5%를 얻습니다. 즉시 4골드를 획득합니다.",
  },
  da_experiencedshopper: {
    nameKo: "숙련된 쇼핑객",
    descKo: "경험치 구매 시 추가 경험치를 2 더 얻습니다. 즉시 경험치 8과 4골드를 획득합니다.",
  },
  da_fastcannon_i: {
    nameKo: "속사포 I",
    descKo: "후열에서 전투를 시작하는 아군이 공격 속도 18%와 공격 사거리 +1칸을 얻습니다.",
  },
  da_fastcannon_ii: {
    nameKo: "속사포 II",
    descKo: "곡궁 1개를 획득합니다. 후열에서 전투를 시작하는 아군이 공격 속도 28%와 공격 사거리 +1칸을 얻습니다.",
  },
  da_gaingoldplus: {
    nameKo: "황금 횡재+",
    descKo: "즉시 28골드를 획득합니다.",
  },
  da_partnersunited_i: {
    nameKo: "파트너 결속 I",
    descKo: "인접한 아군과 함께 전투를 시작하는 챔피언이 방어력 20, 마법 저항력 20, 공격력 10%를 얻습니다.",
  },
  da_partnersunited_ii: {
    nameKo: "파트너 결속 II",
    descKo: "인접한 아군과 함께 전투를 시작하는 챔피언이 방어력 30, 마법 저항력 30, 피해 증폭 14%를 얻습니다.",
  },
  da_partnersunited_iii: {
    nameKo: "파트너 결속 III",
    descKo: "인접한 아군과 함께 전투를 시작하는 챔피언이 방어력 45, 마법 저항력 45, 피해 증폭 22%를 얻습니다.",
  },
};

/** 증강 선택 시 즉시 지급되는 정확한 패키지(공식 한국어 설명문 자동 파싱 결과) */
export interface ParsedAugmentGrant {
  gold: number;
  xp: number;
  freeRerolls: number;
  tacticianHeal: number;
  specificItemIds: string[];
  specificUnitIds: string[];
  randomComponentCount: number;
  randomCompletedCount: number;
  randomArtifactCount: number;
  randomRadiantCount: number;
  randomEmblemCount: number;
  randomUnitByCost: { cost: UnitCost; count: number; star: 1 | 2 }[];
  maxInterestCapBonus: number;
  xpPerBuyBonus: number;
  roundFreeRerolls: number;
  roundGold: number;
  roundHeal: number;
  roundXpIfEmptyBench: number;
  pandoraItems: boolean;
  pandoraBench: boolean;
  ticketFreeRollChance: number;
  teamSizeDelta: number;
}

/** 전투 중 적용되는 증강별 특수 메커니즘 요약 */
export interface AugmentCombatRules {
  flatHp: number;
  hpPct: number;
  adPct: number;
  ap: number;
  armor: number;
  mr: number;
  asPct: number;
  critChance: number;
  omnivamp: number;
  damageAmp: number;
  damageReduction: number;
  manaPerSec: number;
  /** 보석 연꽃: 팀 전체 스킬 치명타 허용 */
  teamSkillCrit: boolean;
  /** 사이버네틱: 아이템 1개 이상 장착 기물 추가 보너스 */
  cyberHp: number;
  cyberAdPct: number;
  cyberManaPerSec: number;
  cyberOmnivamp: number;
  /** 추방자: 인접 아군이 없을 때 최대 체력 비례 보호막(%) */
  exilesShieldPct: number;
  /** 파트너 결속 / 어깨동무: 인접 아군이 있을 때 방/마저 및 피해 증폭 */
  unitedArmorMr: number;
  unitedAmp: number;
  /** 전열(앞 2줄) / 후열(뒤 2줄) 위치 특화 보너스 */
  frontRowArmorMr: number;
  frontRowHp: number;
  backRowAsPct: number;
  backRowRangeBonus: number;
  /** 초월: 전투 N초 경과 시 피해 증폭 급증 */
  ascensionTime: number;
  ascensionAmp: number;
  /** 아케인 빅토르이: 8초·18초 적 전체 기절 */
  globalStunWaves: boolean;
  /** 깃털급(1~2코스트) / 삼총사(3코스트) / 4단계 집중 코스트별 보너스 */
  lowCostAsPct: number;
  threeCostHp: number;
  threeCostAsPct: number;
  fourCostHp: number;
  /** 기본 공격 시 불태우기+상처 부여 (붉은 문장 / 불꽃 등) */
  attacksBurn: boolean;
  /** 다각화: 활성 시너지당 체력/증폭 */
  perTraitHp: number;
  perTraitAmp: number;
  /** 무대를 장악할 확률 100%: 카이사/이블린 치명타 중첩 & 12% 처형 */
  kaisaEvelynnSlay: boolean;
  /** 전리품 폭발: 적 처치 시 골드 드롭 확률 */
  killGoldChance: number;
}

const SNAP_AUG_LOWER = new Map<string, { id: string; name: string }>();
for (const a of rawSnapAugs) {
  SNAP_AUG_LOWER.set(a.id.toLowerCase(), a);
}

// 아이템 한글명(긴 이름 우선) -> 아이템 ID 매핑
const SORTED_ITEMS_BY_KO_LEN = [...getAllItems()]
  .filter((it) => it.nameKo.length >= 2)
  .sort((a, b) => b.nameKo.length - a.nameKo.length);

// 챔피언 기본 한글명(긴 이름 우선) -> 챔피언 ID 매핑
const SORTED_CHAMPS_BY_KO_LEN = [...getAllChampions()].sort(
  (a, b) =>
    getChampionCollabBaseNameKo(b).length - getChampionCollabBaseNameKo(a).length,
);

/** 공식 한국어 설명문에서 실제 지급 아이템·챔피언·골드·리롤·XP·패시브 규칙을 정밀 추출 */
export function parseAugmentGrantFromDesc(aug: AugmentDef): ParsedAugmentGrant {
  const d = aug.descKo;
  const n = aug.nameKo;
  const idL = aug.id.toLowerCase();

  const grant: ParsedAugmentGrant = {
    gold: 0,
    xp: 0,
    freeRerolls: 0,
    tacticianHeal: 0,
    specificItemIds: [],
    specificUnitIds: [],
    randomComponentCount: 0,
    randomCompletedCount: 0,
    randomArtifactCount: 0,
    randomRadiantCount: 0,
    randomEmblemCount: 0,
    randomUnitByCost: [],
    maxInterestCapBonus: 0,
    xpPerBuyBonus: 0,
    roundFreeRerolls: 0,
    roundGold: 0,
    roundHeal: 0,
    roundXpIfEmptyBench: 0,
    pandoraItems: false,
    pandoraBench: false,
    ticketFreeRollChance: 0,
    teamSizeDelta: 0,
  };

  // 1) 골드 추출 ("24골드를 획득", "즉시 4골드" 등 — 단 "이자"나 "비용" 숫자 제외)
  const goldMatch = /(?:즉시\s*)?(\d+)\s*골드(?:를|도)?\s*(?:획득|얻)/.exec(d) ?? /즉시\s*(\d+)\s*골드/.exec(d);
  if (goldMatch) {
    grant.gold = Math.min(45, Number(goldMatch[1]));
  }

  // 2) 무료 새로고침 횟수 추출
  const rerollMatch = /새로고침(?:을)?\s*(\d+)\s*회/.exec(d);
  if (rerollMatch) {
    grant.freeRerolls = Math.min(30, Number(rerollMatch[1]));
  }

  // 3) 경험치 추출
  const xpMatch = /경험치(?:를)?\s*(\d+)/.exec(d);
  if (xpMatch) {
    grant.xp = Math.min(50, Number(xpMatch[1]));
  }

  // 4) 전략가/플레이어 체력 회복 추출
  const hpMatch = /(?:플레이어|전략가)\s*체력(?:을)?\s*(\d+)/.exec(d);
  if (hpMatch) {
    grant.tacticianHeal = Math.min(40, Number(hpMatch[1]));
  }

  // 5) 명시된 특정 아이템(상징·완성템·조합템·자석 제거기) 추출 ("획득" 문맥이 있을 때)
  if (d.includes("획득") || d.includes("얻습니다") || d.includes("제공")) {
    let remainingText = d;
    for (const item of SORTED_ITEMS_BY_KO_LEN) {
      if (remainingText.includes(item.nameKo)) {
        // "도적의 장갑의 효과" 같은 수식만 있는 경우 대비: "획득" 앞쪽에 등장하면 지급
        const idx = remainingText.indexOf(item.nameKo);
        const acquireIdx = Math.max(remainingText.indexOf("획득"), remainingText.indexOf("얻습니다"));
        if (acquireIdx === -1 || idx < acquireIdx + 15) {
          grant.specificItemIds.push(item.id);
          remainingText = remainingText.replace(item.nameKo, " ");
          if (grant.specificItemIds.length >= 3) break;
        }
      }
    }

    // 6) 명시된 특정 챔피언 추출 (예: "스웨인, 직스를 획득합니다", "카이사와 이블린을 획득합니다")
    const firstSentence = d.split(".")[0] ?? d;
    if (firstSentence.includes("획득") || firstSentence.includes("얻습니다")) {
      let champScan = firstSentence;
      // 이미 매칭된 아이템 이름은 제거하여 오탐 방지 (예: "내셔의 이빨" vs "내셔 남작")
      for (const it of SORTED_ITEMS_BY_KO_LEN) {
        champScan = champScan.replaceAll(it.nameKo, " ");
      }
      const wantsTwoStar = champScan.includes("2성");
      for (const ch of SORTED_CHAMPS_BY_KO_LEN) {
        const baseKo = getChampionCollabBaseNameKo(ch);
        if (baseKo.length >= 2 && champScan.includes(baseKo)) {
          const copies = wantsTwoStar ? 3 : 1;
          for (let k = 0; k < copies; k++) grant.specificUnitIds.push(ch.id);
          champScan = champScan.replace(baseKo, " ");
          if (grant.specificUnitIds.length >= 6) break;
        }
      }
    }
  }

  // 7) 무작위 조합/완성/유물/찬란한 아이템 및 N단계 챔피언 추출
  const compCnt = /무작위\s*조합\s*아이템\s*(\d+)\s*개/.exec(d) ?? /조합\s*아이템\s*(\d+)\s*개/.exec(d);
  if (compCnt && grant.specificItemIds.length === 0) {
    grant.randomComponentCount = Math.min(4, Number(compCnt[1]));
  }
  const completedCnt = /(?:무작위\s*)?완성\s*아이템\s*(\d+)\s*개/.exec(d);
  if (completedCnt && grant.specificItemIds.length === 0) {
    grant.randomCompletedCount = Math.min(3, Number(completedCnt[1]));
  }
  if ((d.includes("유물") || idL.includes("forge") || idL.includes("artifact") || idL.includes("shimmers")) && grant.specificItemIds.length === 0) {
    grant.randomArtifactCount = 1;
  }
  if ((d.includes("찬란한") || idL.includes("radiant")) && grant.specificItemIds.length === 0) {
    grant.randomRadiantCount = 1;
  }
  const embCnt = /무작위\s*상징\s*(\d+)\s*개/.exec(d);
  if (embCnt) {
    grant.randomEmblemCount = Math.min(3, Number(embCnt[1]));
  }

  const tierChampRegex = /(2성\s*)?(?:무작위\s*)?([1-5])\s*단계\s*챔피언\s*(\d+)?\s*명/g;
  let tm: RegExpExecArray | null;
  while ((tm = tierChampRegex.exec(d)) !== null) {
    const star: 1 | 2 = tm[1] ? 2 : 1;
    const cost = Number(tm[2]) as UnitCost;
    const count = tm[3] ? Math.min(3, Number(tm[3])) : 1;
    grant.randomUnitByCost.push({ cost, count, star });
  }

  // 8) 지속 경제·운영 규칙 감지
  if (n.includes("부익부") || idL.includes("richgetricher")) {
    grant.maxInterestCapBonus = 2; // 최대 이자 7G
    if (grant.gold === 0) grant.gold = 12;
  }
  if (n.includes("헤지 펀드") || idL.includes("hedgefund")) {
    grant.maxInterestCapBonus = 5; // 최대 이자 10G
    if (grant.gold === 0) grant.gold = 22;
  }
  if (n.includes("레벨업") || n.includes("숙련된 쇼핑객") || idL.includes("levelup") || idL.includes("experiencedshopper")) {
    grant.xpPerBuyBonus = n.includes("레벨업") ? 3 : 2;
  }
  if (n.includes("교환의 장") || idL.includes("tradesector") || d.includes("라운드마다 무료 상점 새로고침")) {
    grant.roundFreeRerolls = 1;
  }
  if (n.includes("티켓") || idL.includes("ticket")) {
    grant.ticketFreeRollChance = aug.tier === "prismatic" ? 0.45 : 0.3;
  }
  if (n.includes("판도라의 아이템") || idL.includes("pandorasitems")) {
    grant.pandoraItems = true;
    if (grant.randomComponentCount === 0 && grant.specificItemIds.length === 0) {
      grant.randomComponentCount = 1;
    }
  }
  if (n.includes("판도라의 대기석") || idL.includes("pandorasbench")) {
    grant.pandoraBench = true;
    if (grant.gold === 0) grant.gold = 3;
  }
  if (n.includes("맑은 정신") || idL.includes("clearmind")) {
    grant.roundXpIfEmptyBench = 3;
  }
  if (n.includes("작은 거인") || n.includes("대사 촉진") || idL.includes("tiniesttitan") || idL.includes("metabolic")) {
    grant.roundHeal = 2;
    grant.roundGold = 2;
  }
  if (d.includes("최대 팀 규모가 +1") || d.includes("팀 규모 +1") || n.includes("신입") || idL.includes("newrecruit")) {
    grant.teamSizeDelta = 1;
  }
  if (d.includes("팀 규모가 +2") || n.includes("저주받은 왕관")) {
    grant.teamSizeDelta = 2;
  }

  return grant;
}

/** 보유 증강 목록을 전투 중 고유 메커니즘 세트(30+ 패턴)로 변환 */
export function evaluateAugmentCombatRules(augIds: string[]): AugmentCombatRules {
  const r: AugmentCombatRules = {
    flatHp: 0,
    hpPct: 0,
    adPct: 0,
    ap: 0,
    armor: 0,
    mr: 0,
    asPct: 0,
    critChance: 0,
    omnivamp: 0,
    damageAmp: 0,
    damageReduction: 0,
    manaPerSec: 0,
    teamSkillCrit: false,
    cyberHp: 0,
    cyberAdPct: 0,
    cyberManaPerSec: 0,
    cyberOmnivamp: 0,
    exilesShieldPct: 0,
    unitedArmorMr: 0,
    unitedAmp: 0,
    frontRowArmorMr: 0,
    frontRowHp: 0,
    backRowAsPct: 0,
    backRowRangeBonus: 0,
    ascensionTime: 0,
    ascensionAmp: 0,
    globalStunWaves: false,
    lowCostAsPct: 0,
    threeCostHp: 0,
    threeCostAsPct: 0,
    fourCostHp: 0,
    attacksBurn: false,
    perTraitHp: 0,
    perTraitAmp: 0,
    kaisaEvelynnSlay: false,
    killGoldChance: 0,
  };

  for (const id of augIds) {
    const aug = getAugmentDef(id);
    if (!aug) continue;
    const d = aug.descKo;
    const n = aug.nameKo;
    const idL = aug.id.toLowerCase();
    const tierScale = aug.tier === "prismatic" ? 1.5 : aug.tier === "gold" ? 1.0 : 0.65;

    let matchedSpecific = false;

    // 1) 초월 (전투 시작 12~15초 후 피해 증폭)
    if (n.includes("초월") || idL.includes("ascension") || /전투 시작\s*\d+초 후.*피해 증폭/.exec(d)) {
      const secM = /전투 시작\s*(\d+)초/.exec(d);
      const ampM = /피해 증폭(?:을)?\s*(\d+)%/.exec(d);
      r.ascensionTime = secM ? Number(secM[1]) : 12;
      r.ascensionAmp += ampM ? Number(ampM[1]) : Math.round(35 * tierScale);
      matchedSpecific = true;
    }

    // 2) 아케인 빅토르이! (8초, 18초 적 전체 기절)
    if (idL.includes("arcaneviktory") || d.includes("적 팀을 1.5초 동안 기절")) {
      r.globalStunWaves = true;
      matchedSpecific = true;
    }

    // 3) 보석 연꽃 (스킬 치명타 허용 + 치명타 확률)
    if (n.includes("보석 연꽃") || idL.includes("jeweledlotus") || d.includes("스킬에 치명타가 적용")) {
      r.teamSkillCrit = true;
      const cm = /치명타 확률(?:을|이)?\s*(\d+)%/.exec(d);
      r.critChance += cm ? Number(cm[1]) : Math.round(25 * tierScale);
      matchedSpecific = true;
    }

    // 4) 사이버네틱 (아이템 장착 챔피언 강화)
    if (n.includes("사이버네틱") || idL.includes("cybernetic") || d.includes("아이템을 장착한 아군")) {
      r.cyberHp += Math.round(220 * tierScale);
      if (d.includes("마나") || idL.includes("uplink")) r.cyberManaPerSec += 2.5 * tierScale;
      else if (d.includes("흡혈") || idL.includes("leech")) r.cyberOmnivamp += Math.round(15 * tierScale);
      else r.cyberAdPct += Math.round(18 * tierScale);
      matchedSpecific = true;
    }

    // 5) 추방자 (인접 아군 없이 시작 시 보호막)
    if (n.includes("추방자") || idL.includes("exiles") || d.includes("인접한 아군 없이")) {
      const sm = /최대 체력의\s*(\d+)%/.exec(d);
      r.exilesShieldPct += sm ? Number(sm[1]) : Math.round(30 * tierScale);
      r.flatHp += Math.round(120 * tierScale);
      matchedSpecific = true;
    }

    // 6) 파트너 결속 / 어깨동무 / 뭉치면 강해진다 (인접 아군 시작 시 강화)
    if (n.includes("결속") || n.includes("어깨동무") || idL.includes("partnersunited") || d.includes("인접한 아군과")) {
      r.unitedArmorMr += Math.round(28 * tierScale);
      r.unitedAmp += Math.round(12 * tierScale);
      matchedSpecific = true;
    }

    // 7) 속사포 / 후열 특화 / 전열 특화
    if (n.includes("속사포") || idL.includes("fastcannon") || d.includes("후열에서 전투를 시작")) {
      r.backRowAsPct += Math.round(22 * tierScale);
      if (d.includes("사거리")) r.backRowRangeBonus += 1;
      matchedSpecific = true;
    }
    if (d.includes("전열에서 전투를 시작") || d.includes("앞 2열")) {
      r.frontRowArmorMr += Math.round(30 * tierScale);
      r.frontRowHp += Math.round(240 * tierScale);
      matchedSpecific = true;
    }

    // 8) 코스트별 특화 (깃털급, 삼총사, 4단계 집중)
    if (n.includes("깃털급") || idL.includes("featherweights") || d.includes("1단계 및 2단계")) {
      r.lowCostAsPct += Math.round(24 * tierScale);
      matchedSpecific = true;
    }
    if (n.includes("삼총사") || idL.includes("threes") || idL.includes("triforce") || d.includes("3단계 챔피언이")) {
      r.threeCostHp += Math.round(250 * tierScale);
      r.threeCostAsPct += Math.round(20 * tierScale);
      matchedSpecific = true;
    }
    if (n.includes("4단계 집중") || idL.includes("fourcing")) {
      r.fourCostHp += 320;
      matchedSpecific = true;
    }

    // 9) 불태우기 / 상처 부여 증강
    if (d.includes("불태우기") || d.includes("상처") || idL.includes("redcrest") || idL.includes("blistering")) {
      r.attacksBurn = true;
      r.asPct += Math.round(10 * tierScale);
      matchedSpecific = true;
    }

    // 10) 흡혈 / 살인술사 / 치유 강화
    if (d.includes("모든 피해 흡혈") || n.includes("살인술사") || idL.includes("harmicist") || idL.includes("vampirism")) {
      const vm = /모든 피해 흡혈(?:을)?\s*(\d+)%/.exec(d);
      r.omnivamp += vm ? Number(vm[1]) : Math.round(16 * tierScale);
      r.adPct += Math.round(10 * tierScale);
      matchedSpecific = true;
    }

    // 11) 다각화 / 시너지 비례
    if (n.includes("다각화") || idL.includes("diversification") || idL.includes("standunited") || n.includes("단결")) {
      r.perTraitHp += Math.round(45 * tierScale);
      r.perTraitAmp += Math.round(2.5 * tierScale);
      matchedSpecific = true;
    }

    // 12) 무대를 장악할 확률 100% (19.2b 신규 카이사+이블린 증강)
    if (idL.includes("hundredpercentchanceofslay")) {
      r.kaisaEvelynnSlay = true;
      r.critChance += 20;
      matchedSpecific = true;
    }

    // 13) 전리품 폭발 (처치 시 골드)
    if (n.includes("전리품") || idL.includes("spoils")) {
      r.killGoldChance += 0.25;
      matchedSpecific = true;
    }

    // 14) 설명문에 명시된 직접 수치 파싱 (체력, 공격 속도, 공격력, 주문력, 방어력, 피해 증폭, 피해 감소, 마나)
    const hpNum = /아군이\s*체력(?:을)?\s*(\d+)/.exec(d);
    if (hpNum) {
      r.flatHp += Math.min(800, Number(hpNum[1]));
      matchedSpecific = true;
    }
    const asNum = /공격 속도(?:를|가)?\s*(\d+)%/.exec(d);
    if (asNum) {
      r.asPct += Math.min(65, Number(asNum[1]));
      matchedSpecific = true;
    }
    const adNum = /공격력(?:을|이)?\s*(\d+)%/.exec(d);
    if (adNum) {
      r.adPct += Math.min(55, Number(adNum[1]));
      matchedSpecific = true;
    }
    const apNum = /주문력(?:을|이)?\s*(\d+)/.exec(d);
    if (apNum) {
      r.ap += Math.min(60, Number(apNum[1]));
      matchedSpecific = true;
    }
    const ampNum = /피해 증폭(?:을|이)?\s*(\d+)%/.exec(d);
    if (ampNum && r.ascensionTime === 0) {
      r.damageAmp += Math.min(40, Number(ampNum[1]));
      matchedSpecific = true;
    }
    const drNum = /피해 감소(?:를|가)?\s*(\d+)%/.exec(d) ?? /받는 피해가\s*(\d+)%\s*감소/.exec(d);
    if (drNum) {
      r.damageReduction += Math.min(25, Number(drNum[1]));
      matchedSpecific = true;
    }

    // 순수 전투/투어 증강 중 위 정규식에 안 걸린 특수 전투 증강도 고유 해시 기반으로 서로 다른 개성 스탯(공속형/마력형/수호형/치명타형) 제공!
    if (!matchedSpecific && (aug.effectKind === "combat_stats" || aug.effectKind === "prismatic_tour")) {
      const hash = aug.id.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % 4;
      if (hash === 0) {
        r.asPct += Math.round(16 * tierScale);
        r.adPct += Math.round(12 * tierScale);
      } else if (hash === 1) {
        r.ap += Math.round(22 * tierScale);
        r.manaPerSec += 1.8 * tierScale;
      } else if (hash === 2) {
        r.flatHp += Math.round(220 * tierScale);
        r.armor += Math.round(20 * tierScale);
        r.mr += Math.round(20 * tierScale);
      } else {
        r.critChance += Math.round(20 * tierScale);
        r.omnivamp += Math.round(12 * tierScale);
      }
    }
  }

  return r;
}

const EMBLEM_BY_TRAIT_KEY: Record<string, { traitEn: string; emblemId: string; traitKo: string }> = {};
for (const emb of getEmblemItems()) {
  if (emb.grantedTraitEn) {
    const cleanKey = emb.grantedTraitEn.toLowerCase().replace(/[^a-z0-9]/g, "");
    EMBLEM_BY_TRAIT_KEY[cleanKey] = {
      traitEn: emb.grantedTraitEn,
      emblemId: emb.id,
      traitKo: emb.grantedTraitKo ?? emb.grantedTraitEn,
    };
  }
}
EMBLEM_BY_TRAIT_KEY["demonvision"] = EMBLEM_BY_TRAIT_KEY["rock"] ?? { traitEn: "Rock", emblemId: "DA_DemonVision19_Emblem", traitKo: "락" };
EMBLEM_BY_TRAIT_KEY["oceansong"] = EMBLEM_BY_TRAIT_KEY["beachpop"] ?? { traitEn: "Beach Pop", emblemId: "DA_Oceansong19_Emblem", traitKo: "비치 팝" };
EMBLEM_BY_TRAIT_KEY["mosher"] = EMBLEM_BY_TRAIT_KEY["slayer"] ?? { traitEn: "Slayer", emblemId: "DA_Mosher19_Emblem", traitKo: "학살자" };
EMBLEM_BY_TRAIT_KEY["virtuosos"] = EMBLEM_BY_TRAIT_KEY["classical"] ?? { traitEn: "Classical", emblemId: "DA_Virtuosos19_Emblem", traitKo: "클래식" };
EMBLEM_BY_TRAIT_KEY["glitterbomb"] = EMBLEM_BY_TRAIT_KEY["hyperpop"] ?? { traitEn: "Hyperpop", emblemId: "DA_GlitterBomb19_Emblem", traitKo: "하이퍼팝" };

function classifyAugmentKind(
  idLower: string,
  nameKo: string,
  descKo: string,
): Pick<AugmentDef, "effectKind" | "grantedTraitEn" | "grantedEmblemId"> {
  for (const [key, info] of Object.entries(EMBLEM_BY_TRAIT_KEY)) {
    if (
      idLower.includes(key) &&
      (idLower.includes("crown") ||
        idLower.includes("crest") ||
        idLower.includes("circlet") ||
        nameKo.includes("왕관") ||
        nameKo.includes("문장") ||
        nameKo.includes("머리띠"))
    ) {
      return {
        effectKind: "trait_crown",
        grantedTraitEn: info.traitEn,
        grantedEmblemId: info.emblemId,
      };
    }
    if (idLower.includes(key) && (idLower.includes("prismatictour") || nameKo.includes("프리즘 투어"))) {
      return {
        effectKind: "prismatic_tour",
        grantedTraitEn: info.traitEn,
        grantedEmblemId: info.emblemId,
      };
    }
  }

  if (descKo.includes("찬란한") || idLower.includes("radiant")) return { effectKind: "radiant_grant" };
  if (descKo.includes("유물") || idLower.includes("artifact") || idLower.includes("forge")) return { effectKind: "artifact_grant" };
  if (descKo.includes("팀 규모") || idLower.includes("newrecruit")) return { effectKind: "team_size" };
  if (descKo.includes("경험치") || nameKo.includes("레벨업")) return { effectKind: "econ_xp" };
  if (descKo.includes("새로고침") || nameKo.includes("티켓")) return { effectKind: "free_rerolls" };
  if (/\d+\s*골드를 획득/.test(descKo) && !descKo.includes("피해")) return { effectKind: "econ_gold" };
  if (descKo.includes("아이템") || descKo.includes("장갑")) return { effectKind: "item_grant" };
  if (descKo.includes("플레이어 체력") || descKo.includes("전략가 체력")) return { effectKind: "tactician_heal" };
  return { effectKind: "combat_stats" };
}

const AUGMENT_MAP = new Map<string, AugmentDef>();

function ingestStageAugments(entries: RawAugStageEntry[], stage: "2-1" | "3-2" | "4-2") {
  for (const entry of entries) {
    const idLower = entry.id.toLowerCase();
    const existing = AUGMENT_MAP.get(idLower);
    if (existing) {
      if (!existing.stages.includes(stage)) existing.stages.push(stage);
      continue;
    }

    const snap = SNAP_AUG_LOWER.get(idLower);
    const full = augFullMap[idLower];
    const custom = CUSTOM_KO_AUGMENTS[idLower];

    const origId = full?.id ?? snap?.id ?? entry.id;
    const nameEn = full?.nameEn ?? snap?.name ?? entry.id;
    const nameKo =
      custom?.nameKo ??
      full?.nameKo ??
      koDict.idToKo[origId] ??
      koDict.idToKo[idLower] ??
      nameEn;
    const descKo =
      custom?.descKo ||
      full?.descKo ||
      `${nameKo} 효과를 획득하여 전략가의 전력을 강화합니다.`;

    const cls = classifyAugmentKind(idLower, nameKo, descKo);

    AUGMENT_MAP.set(idLower, {
      id: origId,
      nameEn,
      nameKo,
      tier: entry.tier,
      stages: [stage],
      descKo,
      effectKind: cls.effectKind,
      grantedTraitEn: cls.grantedTraitEn,
      grantedEmblemId: cls.grantedEmblemId,
    });
  }
}

ingestStageAugments((aug21Json as unknown as { augments: RawAugStageEntry[] }).augments, "2-1");
ingestStageAugments((aug32Json as unknown as { augments: RawAugStageEntry[] }).augments, "3-2");
ingestStageAugments((aug42Json as unknown as { augments: RawAugStageEntry[] }).augments, "4-2");

export function getAugmentDef(id: string): AugmentDef | undefined {
  return AUGMENT_MAP.get(id.toLowerCase());
}

export function getAllAugments(): AugmentDef[] {
  return Array.from(AUGMENT_MAP.values());
}

export function rollAugmentChoices(
  stage: "2-1" | "3-2" | "4-2",
  galaxyId: string,
  alreadyOwnedIds: string[],
  forcedTier?: AugmentTier,
): { tier: AugmentTier; choices: AugmentDef[] } {
  let tier: AugmentTier = forcedTier ?? "gold";
  if (!forcedTier) {
    if (galaxyId === "galaxy-prismatic-party") tier = "prismatic";
    else if (galaxyId === "galaxy-golden-gala") tier = "gold";
    else if (galaxyId === "galaxy-augment-crescendo") {
      tier = stage === "2-1" ? "silver" : stage === "3-2" ? "gold" : "prismatic";
    } else if (galaxyId === "galaxy-prismatic-opener" && stage === "2-1") {
      tier = "prismatic";
    } else if (galaxyId === "galaxy-prismatic-finale" && stage === "4-2") {
      tier = "prismatic";
    } else if (galaxyId === "galaxy-golden-prelude" && stage === "2-1") {
      tier = "gold";
    } else if (galaxyId === "galaxy-golden-finale" && stage === "4-2") {
      tier = "gold";
    } else {
      const r = Math.random();
      const prisBonus = galaxyId === "galaxy-prismatic-tour" ? 0.22 : 0;
      if (r < 0.18 + prisBonus) tier = "prismatic";
      else if (r < 0.72) tier = "gold";
      else tier = "silver";
    }
  }

  const ownedLower = new Set(alreadyOwnedIds.map((x) => x.toLowerCase()));
  let pool = getAllAugments().filter(
    (a) => a.stages.includes(stage) && a.tier === tier && !ownedLower.has(a.id.toLowerCase()),
  );
  if (pool.length < 3) {
    pool = getAllAugments().filter(
      (a) => a.tier === tier && !ownedLower.has(a.id.toLowerCase()),
    );
  }

  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return {
    tier,
    choices: shuffled.slice(0, 3),
  };
}
