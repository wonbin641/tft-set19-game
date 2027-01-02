import snapshotJson from "@/data/snapshot.json";
import koDictJson from "@/data/ko-dict.json";
import exact192bJson from "@/data/exact-192b-stats.json";
import type {
  ChampionDef,
  ChampionSkillSpec,
  StarLevel,
  UnitCost,
  UnitRole,
} from "./types";
import { getMonsterDef } from "./monsters";
import { getSummonDef } from "./summons";
import {
  buildChampionSkillSpec192b,
  getSpecialManaProfile192b,
  getUnit192bRecord,
} from "./skills192b";

interface Exact192bChampionEntry {
  officialRoleEn: string;
  officialRoleKo: string;
  role: UnitRole;
  manaPerAttack: number;
  passiveManaRegen: number;
  isTankManaOnHit: boolean;
  isFighterStageAs: boolean;
  isAssassinOffTargetDr: boolean;
  hp: number;
  hpByStar: [number, number, number];
  ad: number;
  adByStar: [number, number, number];
  ap: number;
  armor: number;
  mr: number;
  attackSpeed: number;
  critChance: number;
  critDamage: number;
  range: number;
  startMana: number;
  maxMana: number;
  castSeconds: number;
  abilityScalings: [number, number, number][];
}

const exactChamps = (exact192bJson as unknown as {
  champions: Record<string, Exact192bChampionEntry>;
}).champions;

interface RawSnapshotUnit {
  id: string;
  name: string;
  cost: number;
  traits: string[];
  icon: string;
}

interface RawSnapshotTrait {
  id: string;
  name: string;
}

const raw = snapshotJson as unknown as {
  units: RawSnapshotUnit[];
  traits: RawSnapshotTrait[];
};

const koDict = koDictJson as unknown as {
  idToKo: Record<string, string>;
  traitKoByEn: Record<string, string>;
};

const TRAIT_ID_BY_EN = new Map<string, string>();
for (const t of raw.traits) {
  TRAIT_ID_BY_EN.set(t.name, t.id);
}

const TRAIT_ACCENT: Record<string, string> = {
  "K/DA": "#c084fc",
  Heartsteel: "#f43f5e",
  "True Damage": "#22d3ee",
  Pentakill: "#ef4444",
  "Ionic Spark": "#e879f9",
  "Beach Pop": "#38bdf8",
  Rock: "#f97316",
  Classical: "#fbbf24",
  Hyperpop: "#f472b6",
  Jazz: "#f59e0b",
  Illbeats: "#a3e635",
  "Gu Feng": "#2dd4bf",
  EDM: "#06b6d4",
  Indie: "#fb7185",
  Collab: "#fde047",
  Country: "#d97706",
  Disco: "#ec4899",
  Emo: "#818cf8",
  Synthwave: "#38bdf8",
  "R&B": "#a855f7",
};

interface UnitOverride {
  role?: UnitRole;
  range?: number;
  startMana?: number;
  maxMana?: number;
  skill?: Partial<ChampionSkillSpec> & Pick<ChampionSkillSpec, "nameKo" | "descKo" | "pattern">;
}

/** 세트 19 (19.2b) 주요 챔피언별 고유 역할·사거리·스킬 명세 */
const UNIT_OVERRIDES: Record<string, UnitOverride> = {
  // 1코스트
  DA_Elise19: {
    role: "tank",
    range: 1,
    startMana: 30,
    maxMana: 75,
    skill: { nameKo: "고치 강타", descKo: "대상을 기절시키고 보호막을 얻으며 마법 피해를 입힙니다.", pattern: "shield_slam", damageType: "magic", baseValue: [220, 310, 450], secondaryValue: [180, 260, 390], ccDuration: 1.25 },
  },
  DA_Gnar19: {
    role: "marksman",
    range: 3,
    startMana: 20,
    maxMana: 65,
    skill: { nameKo: "부메랑 투척", descKo: "관통 부메랑을 던져 경로의 적들에게 물리 피해를 입힙니다.", pattern: "ricochet_barrage", damageType: "physical", baseValue: [165, 250, 385], adRatio: 1.45, targets: 3 },
  },
  DA_Katarina19: {
    role: "assassin",
    range: 1,
    startMana: 15,
    maxMana: 55,
    skill: { nameKo: "단검 도약", descKo: "후열 적 사이로 도약해 회전 단검 마법 피해를 입힙니다.", pattern: "assassin_leap", damageType: "magic", baseValue: [230, 345, 520], radius: 1 },
  },
  DA_Kayn19: {
    role: "fighter",
    range: 1,
    startMana: 20,
    maxMana: 60,
    skill: { nameKo: "살상돌진", descKo: "주변 적들을 베어 물리 피해를 입히고 체력을 회복합니다.", pattern: "aoe_circle", damageType: "physical", baseValue: [180, 270, 415], adRatio: 1.5, radius: 1 },
  },
  DA_Kennen19: {
    role: "tank",
    range: 2,
    startMana: 30,
    maxMana: 80,
    skill: { nameKo: "날카로운 소용돌이", descKo: "번개 폭풍을 일으켜 주변 적에게 마법 피해와 기절을 부여합니다.", pattern: "aoe_circle", damageType: "magic", baseValue: [210, 315, 480], secondaryValue: [220, 300, 420], radius: 1, ccDuration: 1.2 },
  },
  DA_Lillia19: {
    role: "tank",
    range: 1,
    startMana: 25,
    maxMana: 70,
    skill: { nameKo: "데굴데굴 자장가", descKo: "체력을 330/400/600 회복하고 인접 적들에게 마법 피해를 입힙니다.", pattern: "shield_slam", damageType: "magic", baseValue: [210, 315, 470], secondaryValue: [330, 400, 600], radius: 1 },
  },
  DA_Neeko19: {
    role: "tank",
    range: 2,
    startMana: 30,
    maxMana: 75,
    skill: { nameKo: "만개 코스프레", descKo: "보호막을 얻고 착지하여 주변 적들에게 마법 피해를 입힙니다.", pattern: "shield_slam", damageType: "magic", baseValue: [195, 290, 440], secondaryValue: [260, 340, 480], radius: 1 },
  },
  DA_Varus19: {
    role: "marksman",
    range: 4,
    startMana: 30,
    maxMana: 65,
    skill: { nameKo: "락 관통 화살", descKo: "일직선 적들을 꿰뚫는 음파 화살로 강력한 물리 피해를 입힙니다.", pattern: "line_wave", damageType: "physical", baseValue: [210, 315, 485], adRatio: 1.65 },
  },
  DA_Yunara19: {
    role: "marksman",
    range: 4,
    startMana: 15,
    maxMana: 55,
    skill: { nameKo: "전류 연사", descKo: "공격 속도가 증가하고 3발의 전류 화살을 연속 발사합니다.", pattern: "multi_missile", damageType: "physical", baseValue: [140, 210, 330], adRatio: 1.25, targets: 3 },
  },
  DA_Ziggs19: {
    role: "caster",
    range: 4,
    startMana: 15,
    maxMana: 50,
    skill: { nameKo: "하이퍼 반동 폭탄", descKo: "대상에게 폭탄을 던져 마법 피해를 입히고 파편을 튀깁니다.", pattern: "multi_missile", damageType: "magic", baseValue: [225, 340, 515], targets: 3 },
  },
  DA_Zoe19: {
    role: "caster",
    range: 4,
    startMana: 20,
    maxMana: 60,
    skill: { nameKo: "통통 별", descKo: "별빛 구체를 날려 대상과 주변 적에게 마법 피해를 입힙니다.", pattern: "ricochet_barrage", damageType: "magic", baseValue: [235, 355, 535], targets: 2 },
  },

  // 2코스트
  DA_Annie19: {
    role: "tank",
    range: 2,
    startMana: 30,
    maxMana: 75,
    skill: { nameKo: "용암 방패 (19.2b)", descKo: "300/350/475 보호막을 얻고 전방 적들을 불태웁니다.", pattern: "shield_slam", damageType: "magic", baseValue: [240, 360, 540], secondaryValue: [300, 350, 475], radius: 1 },
  },
  DA_Ashe19: {
    role: "marksman",
    range: 4,
    startMana: 20,
    maxMana: 65,
    skill: { nameKo: "비치 발리 일제사격", descKo: "부채꼴 화살 세례로 적 다수에게 물리 피해를 입힙니다.", pattern: "multi_missile", damageType: "physical", baseValue: [175, 265, 415], adRatio: 1.45, targets: 4 },
  },
  DA_Camille19: {
    role: "fighter",
    range: 1,
    startMana: 20,
    maxMana: 60,
    skill: { nameKo: "전술적 휩쓸기 (19.2b)", descKo: "강화된 다리 베기로 195/290/475 물리 피해와 보호막을 얻습니다.", pattern: "single_burst", damageType: "physical", baseValue: [195, 290, 475], secondaryValue: [180, 250, 370], adRatio: 1.65 },
  },
  DA_Ezreal19: {
    role: "marksman",
    range: 4,
    startMana: 15,
    maxMana: 50,
    skill: { nameKo: "신비한 앙코르 화살", descKo: "순간 위치 조정 후 강력한 에너지 화살을 발사합니다.", pattern: "single_burst", damageType: "physical", baseValue: [230, 345, 540], adRatio: 1.7 },
  },
  DA_Jax19: {
    role: "fighter",
    range: 1,
    startMana: 20,
    maxMana: 60,
    skill: { nameKo: "EDM 반격 레이저 (19.2b)", descKo: "회피 태세 후 내려찍어 190/285/450 마법 피해와 레이저를 방출합니다.", pattern: "aoe_circle", damageType: "magic", baseValue: [190, 285, 450], secondaryValue: [200, 280, 400], radius: 1 },
  },
  DA_Karthus19: {
    role: "caster",
    range: 4,
    startMana: 30,
    maxMana: 85,
    skill: { nameKo: "펜타킬 진혼곡", descKo: "체력이 가장 낮은 적 4명에게 죽음의 벼락을 내리꽂습니다.", pattern: "global_requiem", damageType: "magic", baseValue: [255, 385, 610], targets: 4 },
  },
  DA_Lucian19: {
    role: "marksman",
    range: 4,
    startMana: 20,
    maxMana: 60,
    skill: { nameKo: "재즈 빛의 심판", descKo: "리듬에 맞춰 관통 탄환 세례를 퍼붓습니다.", pattern: "multi_missile", damageType: "physical", baseValue: [185, 280, 445], adRatio: 1.5, targets: 3 },
  },
  DA_Qiyana19: {
    role: "assassin",
    range: 1,
    startMana: 20,
    maxMana: 60,
    skill: { nameKo: "블링 원소의 분노", descKo: "적 측면으로 파고들어 충격파 물리 피해와 짧은 기절을 입힙니다.", pattern: "assassin_leap", damageType: "physical", baseValue: [240, 360, 565], adRatio: 1.65, ccDuration: 1.0 },
  },
  DA_RenataGlasc19: {
    role: "support",
    range: 4,
    startMana: 30,
    maxMana: 75,
    skill: { nameKo: "충성 고객 파동 (19.2b)", descKo: "175/260/600 마법 피해 파동을 날리고 인접 아군에게 보호막을 줍니다.", pattern: "heal_nova", damageType: "magic", baseValue: [175, 260, 600], secondaryValue: [200, 275, 420] },
  },
  DA_Samira19: {
    role: "marksman",
    range: 3,
    startMana: 15,
    maxMana: 55,
    skill: { nameKo: "천부적 재주 사격", descKo: "도탄되는 연속 사격으로 치명적인 물리 피해를 입힙니다.", pattern: "ricochet_barrage", damageType: "physical", baseValue: [205, 310, 490], adRatio: 1.6, targets: 3 },
  },
  DA_Seraphine19_Indie: {
    role: "caster",
    range: 4,
    startMana: 25,
    maxMana: 70,
    skill: { nameKo: "하이노트 슈퍼스타 (19.2b)", descKo: "음파로 적들에게 520/780/1150 마법 피해를 입히고 아군을 치유합니다.", pattern: "heal_nova", damageType: "magic", baseValue: [360, 540, 860], secondaryValue: [220, 320, 490] },
  },
  DA_Tristana19: {
    role: "marksman",
    range: 4,
    startMana: 20,
    maxMana: 60,
    skill: { nameKo: "하이퍼 화약 구름", descKo: "폭발 탄환을 부착하고 공격 속도가 급증합니다.", pattern: "frenzy_buff", damageType: "physical", baseValue: [215, 325, 510], adRatio: 1.55 },
  },

  // 3코스트
  DA_Amumu19: {
    role: "tank",
    range: 1,
    startMana: 40,
    maxMana: 95,
    skill: { nameKo: "이모코어의 저주", descKo: "2칸 반경 적 전체에게 마법 피해를 입히고 1.5초 기절시킵니다.", pattern: "aoe_circle", damageType: "magic", baseValue: [260, 390, 650], secondaryValue: [380, 500, 780], radius: 2, ccDuration: 1.5 },
  },
  DA_Bard19: {
    role: "support",
    range: 4,
    startMana: 20,
    maxMana: 65,
    skill: { nameKo: "재즈 정령 트럼펫", descKo: "음표 탄환을 튕겨 마법 피해를 입히고 아군 공격 속도를 높입니다.", pattern: "ricochet_barrage", damageType: "magic", baseValue: [250, 375, 620], targets: 3 },
  },
  DA_Briar19: {
    role: "fighter",
    range: 1,
    startMana: 20,
    maxMana: 65,
    skill: { nameKo: "핏빛 광란 도약 (19.2b)", descKo: "적 무리로 돌진해 광역 물리 피해를 입히고 흡혈·공속 광란에 돌입합니다.", pattern: "frenzy_buff", damageType: "physical", baseValue: [275, 415, 680], adRatio: 1.75 },
  },
  DA_Draven19: {
    role: "marksman",
    range: 4,
    startMana: 15,
    maxMana: 50,
    skill: { nameKo: "일류 회전 도끼", descKo: "거대한 회전 도끼를 투척해 막대한 물리 피해와 도탄을 일으킵니다.", pattern: "ricochet_barrage", damageType: "physical", baseValue: [270, 405, 690], adRatio: 1.85, targets: 2 },
  },
  DA_Ekko19: {
    role: "tank",
    range: 1,
    startMana: 30,
    maxMana: 80,
    skill: { nameKo: "시간 교차 비트 (19.2b)", descKo: "시간장을 펼쳐 보호막을 얻고 주변 적을 둔화·타격합니다.", pattern: "shield_slam", damageType: "magic", baseValue: [270, 405, 650], secondaryValue: [460, 580, 860], radius: 1, ccDuration: 1.0 },
  },
  DA_Evelynn19: {
    role: "assassin",
    range: 1,
    startMana: 20,
    maxMana: 60,
    skill: { nameKo: "최후의 포옹 (19.2b)", descKo: "방어/마저를 35% 무시하며 암살 가시로 치명타 마법 피해를 입힙니다.", pattern: "execute_reset", damageType: "magic", baseValue: [340, 510, 860] },
  },
  DA_KSante19: {
    role: "tank",
    range: 1,
    startMana: 35,
    maxMana: 85,
    skill: { nameKo: "총공세 태세 (19.2b)", descKo: "600/700/850 보호막을 획득하고 전방 적을 밀쳐내며 강타합니다.", pattern: "shield_slam", damageType: "physical", baseValue: [260, 390, 640], secondaryValue: [600, 700, 850], adRatio: 1.4 },
  },
  DA_KaiSa19: {
    role: "marksman",
    range: 4,
    startMana: 15,
    maxMana: 55,
    skill: { nameKo: "K/DA 이카시아 폭우", descKo: "안전 거리로 스텝을 밟으며 6발의 유도 미사일을 분산 발사합니다.", pattern: "multi_missile", damageType: "physical", baseValue: [240, 360, 610], adRatio: 1.55, targets: 4 },
  },
  DA_Senna19: {
    role: "marksman",
    range: 4,
    startMana: 25,
    maxMana: 70,
    skill: { nameKo: "여명의 프리즘 광선", descKo: "전장을 가로지르는 음파 레이저로 적들을 꿰뚫고 아군에게 보호막을 줍니다.", pattern: "line_wave", damageType: "physical", baseValue: [275, 415, 690], secondaryValue: [180, 250, 380], adRatio: 1.65 },
  },
  DA_Viego19: {
    role: "fighter",
    range: 1,
    startMana: 25,
    maxMana: 70,
    skill: { nameKo: "심장 파괴자", descKo: "검을 내리꽂아 광역 물리 피해를 입히고 처치 시 즉시 재도약합니다.", pattern: "execute_reset", damageType: "physical", baseValue: [295, 445, 740], adRatio: 1.75 },
  },

  // 4코스트
  DA_19_Ahri: {
    role: "caster",
    range: 4,
    startMana: 0,
    maxMana: 45,
    skill: { nameKo: "K/DA 매혹의 구슬", descKo: "하트 구슬을 날려 폭발적인 마법 피해를 입히고 정기를 흡수합니다.", pattern: "single_burst", damageType: "magic", baseValue: [430, 645, 1650] },
  },
  DA_Alistar19: {
    role: "tank",
    range: 1,
    startMana: 40,
    maxMana: 95,
    skill: { nameKo: "컨트리 분쇄", descKo: "대지를 울려 거대한 보호막을 얻고 주변 적 전체를 공중으로 띄웁니다.", pattern: "shield_slam", damageType: "magic", baseValue: [340, 510, 1400], secondaryValue: [620, 820, 1800], radius: 2, ccDuration: 1.5 },
  },
  DA_Aurora19: {
    role: "caster",
    range: 3,
    startMana: 20,
    maxMana: 65,
    skill: { nameKo: "세계의 경계 도약 (19.2b)", descKo: "최대 4칸 도약해 영혼 파동을 폭발시켜 밀집한 적들을 초토화합니다.", pattern: "assassin_leap", damageType: "magic", baseValue: [410, 615, 1680], radius: 2 },
  },
  DA_Graves19: {
    role: "fighter",
    range: 2,
    startMana: 20,
    maxMana: 60,
    skill: { nameKo: "비치 산탄 폭격 (19.2b)", descKo: "근접 산탄포를 연사하여 전방 부채꼴 적들에게 치명적인 물리 피해를 입힙니다.", pattern: "aoe_circle", damageType: "physical", baseValue: [380, 570, 1550], adRatio: 1.9, radius: 2 },
  },
  DA_Jhin19: {
    role: "marksman",
    range: 4,
    startMana: 0,
    maxMana: 40,
    skill: { nameKo: "커튼 콜 교향곡", descKo: "4번째 크레센도 탄환으로 대상을 관통하는 초고화력 물리 피해를 입힙니다.", pattern: "line_wave", damageType: "physical", baseValue: [470, 710, 1950], adRatio: 2.2 },
  },
  DA_Jinx19: {
    role: "marksman",
    range: 4,
    startMana: 15,
    maxMana: 55,
    skill: { nameKo: "초강력 초토화 로켓!", descKo: "적을 밀집 타격하는 메가 로켓을 발사하고 신난다! 공속 가속을 얻습니다.", pattern: "aoe_circle", damageType: "physical", baseValue: [395, 595, 1650], adRatio: 1.95, radius: 2 },
  },
  DA_Kayle19: {
    role: "marksman",
    range: 4,
    startMana: 10,
    maxMana: 50,
    skill: { nameKo: "펜타킬 승천의 불꽃파", descKo: "검을 각성해 공격 속도가 증가하고 광역 마법 화염파를 연사합니다.", pattern: "frenzy_buff", damageType: "magic", baseValue: [390, 585, 1620] },
  },
  DA_Leona19: {
    role: "tank",
    range: 1,
    startMana: 40,
    maxMana: 95,
    skill: { nameKo: "흑점 폭발 스포트라이트", descKo: "태양 방패로 피해를 흡수하고 적 밀집 지역에 기절 광선을 내립니다.", pattern: "shield_slam", damageType: "magic", baseValue: [320, 480, 1350], secondaryValue: [680, 900, 2100], radius: 2, ccDuration: 1.6 },
  },
  DA_Locke19: {
    role: "fighter",
    range: 1,
    startMana: 25,
    maxMana: 70,
    skill: { nameKo: "락 리프 연격", descKo: "전광석화 같은 연속 베기와 보호막으로 적 전열을 붕괴시킵니다.", pattern: "frenzy_buff", damageType: "physical", baseValue: [380, 570, 1520], secondaryValue: [380, 520, 1200], adRatio: 1.8 },
  },
  DA_Mel19: {
    role: "caster",
    range: 4,
    startMana: 25,
    maxMana: 75,
    skill: { nameKo: "황금 반사 프리즘", descKo: "아군에게 황금 보호막을 두르고 적 진영에 연쇄 빛줄기를 방출합니다.", pattern: "chain_lightning", damageType: "magic", baseValue: [405, 610, 1680], secondaryValue: [260, 380, 950], targets: 4 },
  },
  DA_Vayne19: {
    role: "marksman",
    range: 4,
    startMana: 0,
    maxMana: 40,
    skill: { nameKo: "은화살 결전의 시간", descKo: "구르기와 함께 방어력을 무시하는 고정 피해 은화살을 꽂아 넣습니다.", pattern: "single_burst", damageType: "true", baseValue: [365, 550, 1580], adRatio: 1.75 },
  },
  DA_Xayah19: {
    role: "marksman",
    range: 4,
    startMana: 20,
    maxMana: 65,
    skill: { nameKo: "저항의 깃털 폭풍", descKo: "도약하며 적 다수에게 날카로운 깃털을 흩뿌리고 회수해 관통 피해를 줍니다.", pattern: "multi_missile", damageType: "physical", baseValue: [385, 580, 1640], adRatio: 1.85, targets: 5 },
  },
  DA_Yuumi19: {
    role: "support",
    range: 4,
    startMana: 20,
    maxMana: 60,
    skill: { nameKo: "일류 대단원 파동", descKo: "아군 캐리를 치유·가속하고 유도 마법 책갈피로 적들을 타격합니다.", pattern: "heal_nova", damageType: "magic", baseValue: [390, 585, 1600], secondaryValue: [340, 490, 1250] },
  },

  // 5코스트
  DA_AkaliKDA19: {
    role: "assassin",
    range: 1,
    startMana: 20,
    maxMana: 60,
    skill: { nameKo: "K/DA 무결점 처형", descKo: "가장 먼 후열 캐리에게 표식을 남기고 관통 돌진해 치명적인 물리 피해를 입힙니다.", pattern: "assassin_leap", damageType: "physical", baseValue: [540, 820, 4200], adRatio: 2.2 },
  },
  DA_Akali_TrueDamage19: {
    role: "assassin",
    range: 1,
    startMana: 15,
    maxMana: 55,
    skill: { nameKo: "프리스타일 비트 베기", descKo: "고정 피해 수리검과 함께 적 핵심 딜러를 연속 베어 처형합니다.", pattern: "execute_reset", damageType: "true", baseValue: [490, 750, 3900], adRatio: 2.0 },
  },
  DA_Aphelios19: {
    role: "marksman",
    range: 4,
    startMana: 20,
    maxMana: 65,
    skill: { nameKo: "HEARTSTEEL 월광포화", descKo: "5가지 성위 무기를 동시 개방해 적 진영 전체에 월광 탄막을 퍼붓습니다.", pattern: "aoe_circle", damageType: "physical", baseValue: [520, 790, 4200], adRatio: 2.15, radius: 2 },
  },
  DA_DrMundo19: {
    role: "tank",
    range: 1,
    startMana: 35,
    maxMana: 85,
    skill: { nameKo: "음반계 거물의 폭주", descKo: "체력을 대폭 재생하며 주변 적들에게 최대 체력 비례 충격파를 날립니다.", pattern: "shield_slam", damageType: "magic", baseValue: [480, 740, 3800], secondaryValue: [850, 1300, 5000], radius: 2 },
  },
  DA_Gwen19: {
    role: "fighter",
    range: 2,
    startMana: 15,
    maxMana: 50,
    skill: { nameKo: "싹둑싹둑 선율의 가위", descKo: "적 사이를 재봉하듯 돌진하며 마법 및 고정 피해 난도질을 가합니다.", pattern: "aoe_circle", damageType: "magic", baseValue: [530, 810, 4100], radius: 1 },
  },
  DA_Janna19: {
    role: "support",
    range: 4,
    startMana: 30,
    maxMana: 75,
    skill: { nameKo: "계절풍의 축복", descKo: "아군 전체에 보호막과 공속을 부여하고 회오리바람으로 적들을 띄웁니다.", pattern: "heal_nova", damageType: "magic", baseValue: [440, 680, 3600], secondaryValue: [420, 650, 3200], ccDuration: 1.4 },
  },
  DA_MissFortune19: {
    role: "marksman",
    range: 4,
    startMana: 25,
    maxMana: 75,
    skill: { nameKo: "8비트 쌍권총 난사", descKo: "넓은 원뿔 범위에 고화력 아케이드 탄막을 쏟아부어 적들을 녹입니다.", pattern: "multi_missile", damageType: "physical", baseValue: [530, 810, 4300], adRatio: 2.15, targets: 6 },
  },
  DA_Mordekaiser19: {
    role: "fighter",
    range: 1,
    startMana: 35,
    maxMana: 85,
    skill: { nameKo: "펜타킬 죽음의 세계", descKo: "거대한 보호막을 두르고 강철 철퇴로 전장을 분쇄해 마법 피해를 입힙니다.", pattern: "shield_slam", damageType: "magic", baseValue: [540, 830, 4400], secondaryValue: [750, 1150, 4500], radius: 2 },
  },
  DA_Pyke19: {
    role: "assassin",
    range: 1,
    startMana: 25,
    maxMana: 65,
    skill: { nameKo: "깊은 바다의 처형", descKo: "낮은 체력의 적 위로 뛰어올라 처형하고 성공 시 연속 재시전합니다.", pattern: "execute_reset", damageType: "physical", baseValue: [520, 800, 4200], adRatio: 2.1 },
  },
  DA_TwistedFate19: {
    role: "caster",
    range: 4,
    startMana: 20,
    maxMana: 65,
    skill: { nameKo: "탱고 운명의 카드", descKo: "수십 장의 황금/푸른/붉은 카드를 부채꼴로 투척해 광역 마법 피해를 줍니다.", pattern: "multi_missile", damageType: "magic", baseValue: [515, 790, 4150], targets: 6 },
  },
  DA_Zeri19: {
    role: "marksman",
    range: 4,
    startMana: 15,
    maxMana: 55,
    skill: { nameKo: "고스 번개 방출", descKo: "과충전 상태에 돌입해 모든 공격이 연쇄 번개 탄환으로 폭발합니다.", pattern: "chain_lightning", damageType: "physical", baseValue: [510, 780, 4200], adRatio: 2.05, targets: 5 },
  },

  // 7코스트 (세트 19 투어 레전드 4인방)
  DA_BaronNashor19: {
    role: "tank",
    range: 2,
    startMana: 40,
    maxMana: 95,
    skill: { nameKo: "원 몬스터 밴드 대재앙", descKo: "전장 전체에 공허 산성 폭풍과 촉수 분출을 일으켜 압도적인 피해와 기절을 가합니다.", pattern: "global_requiem", damageType: "magic", baseValue: [720, 1180, 7500], secondaryValue: [950, 1500, 8000], targets: 7, ccDuration: 1.6 },
  },
  DA_Rakan19: {
    role: "support",
    range: 2,
    startMana: 30,
    maxMana: 80,
    skill: { nameKo: "보이 밴드 화려한 등장", descKo: "적 진영 한가운데로 매혹 돌진하여 광역 기절을 걸고 아군 전원에게 보호막을 부여합니다.", pattern: "heal_nova", damageType: "magic", baseValue: [660, 1050, 6800], secondaryValue: [620, 980, 6500], ccDuration: 1.75 },
  },
  DA_Smeech19: {
    role: "assassin",
    range: 1,
    startMana: 15,
    maxMana: 55,
    skill: { nameKo: "재즈 건틀릿 난도질", descKo: "적 최고 화력 캐리를 추적 도약해 난도질하고 처치 시 체력을 회복하며 다음 표적으로 뜁니다.", pattern: "execute_reset", damageType: "physical", baseValue: [740, 1200, 7800], adRatio: 2.4 },
  },
  DA_Sona19: {
    role: "caster",
    range: 4,
    startMana: 25,
    maxMana: 75,
    skill: { nameKo: "프리즘 투어 크레센도", descKo: "전장 전체를 물들이는 프리즘 화음으로 적 전원을 기절·타격하고 아군 전원을 치유·가속합니다.", pattern: "heal_nova", damageType: "magic", baseValue: [690, 1120, 7200], secondaryValue: [540, 890, 6200], ccDuration: 1.5 },
  },
};

function inferRole(traitsEn: string[]): UnitRole {
  if (traitsEn.some((t) => t === "Bodyguard" || t === "Juggernaut" || t === "Frontman" || t === "Country" || t === "Emo")) {
    return "tank";
  }
  if (traitsEn.some((t) => t === "Renegade" || t === "Freestyle")) {
    return "assassin";
  }
  if (traitsEn.some((t) => t === "Slayer")) {
    return "fighter";
  }
  if (traitsEn.some((t) => t === "Swiftstriker" || t === "Trickshot" || t === "Hitmaker")) {
    return "marksman";
  }
  if (traitsEn.some((t) => t === "Choreographer" || t === "Manager" || t === "Windblessed" || t === "Producer")) {
    return "support";
  }
  return "caster";
}

function defaultBaseStats(cost: UnitCost, role: UnitRole) {
  const costTier = cost === 7 ? 6.2 : cost;
  const isMelee = role === "tank" || role === "fighter" || role === "assassin";

  const baseHpByCost: Record<UnitCost, number> = {
    1: isMelee ? 680 : 540,
    2: isMelee ? 800 : 630,
    3: isMelee ? 950 : 740,
    4: isMelee ? 1150 : 860,
    5: isMelee ? 1350 : 980,
    7: isMelee ? 1850 : 1380,
  };

  const baseAdByCost: Record<UnitCost, number> = {
    1: role === "marksman" || role === "fighter" || role === "assassin" ? 54 : 44,
    2: role === "marksman" || role === "fighter" || role === "assassin" ? 62 : 48,
    3: role === "marksman" || role === "fighter" || role === "assassin" ? 72 : 54,
    4: role === "marksman" || role === "fighter" || role === "assassin" ? 84 : 60,
    5: role === "marksman" || role === "fighter" || role === "assassin" ? 96 : 68,
    7: role === "marksman" || role === "fighter" || role === "assassin" ? 125 : 88,
  };

  const armor = role === "tank" ? 45 + Math.round(costTier * 5) : isMelee ? 38 + Math.round(costTier * 3) : 25 + Math.round(costTier * 2);
  const mr = armor;
  const attackSpeed =
    role === "marksman"
      ? Number((0.72 + costTier * 0.03).toFixed(2))
      : role === "assassin" || role === "fighter"
        ? Number((0.7 + costTier * 0.025).toFixed(2))
        : Number((0.62 + costTier * 0.02).toFixed(2));
  const range = isMelee ? 1 : role === "marksman" || role === "caster" || role === "support" ? 4 : 3;
  const startMana = role === "tank" ? 30 : 20;
  const maxMana = role === "tank" ? 85 : role === "marksman" ? 60 : 70;

  return {
    hp: baseHpByCost[cost],
    ad: baseAdByCost[cost],
    armor,
    mr,
    attackSpeed,
    range,
    startMana,
    maxMana,
  };
}

function defaultSkillForRole(nameKo: string, cost: UnitCost, role: UnitRole, color: string): ChampionSkillSpec {
  const mult = cost === 7 ? 3.2 : 0.75 + cost * 0.38;
  const v1 = Math.round(220 * mult);
  const v2 = Math.round(v1 * 1.52);
  const v3 = Math.round(v1 * (cost >= 4 ? 3.8 : 2.35));

  switch (role) {
    case "tank":
      return {
        nameKo: `${nameKo}의 수호 강타`,
        descKo: "단단한 보호막을 두르고 주변 적에게 충격파 마법 피해와 기절을 부여합니다.",
        pattern: "shield_slam",
        damageType: "magic",
        baseValue: [Math.round(v1 * 0.8), Math.round(v2 * 0.8), Math.round(v3 * 0.8)],
        secondaryValue: [Math.round(v1 * 1.3), Math.round(v2 * 1.3), Math.round(v3 * 1.3)],
        radius: 1,
        ccDuration: 1.15,
        color,
      };
    case "fighter":
      return {
        nameKo: `${nameKo}의 광란 연격`,
        descKo: "강화된 연격으로 주변 적에게 물리 피해를 입히고 체력을 회복합니다.",
        pattern: "aoe_circle",
        damageType: "physical",
        baseValue: [v1, v2, v3],
        adRatio: 1.65,
        radius: 1,
        color,
      };
    case "assassin":
      return {
        nameKo: `${nameKo}의 그림자 습격`,
        descKo: "취약한 적에게 도약하여 치명적인 폭발 피해를 입힙니다.",
        pattern: "assassin_leap",
        damageType: "physical",
        baseValue: [Math.round(v1 * 1.15), Math.round(v2 * 1.15), Math.round(v3 * 1.15)],
        adRatio: 1.75,
        color,
      };
    case "marksman":
      return {
        nameKo: `${nameKo}의 집중 탄막`,
        descKo: "연속 탄환을 발사해 적 다수에게 강력한 물리 피해를 입힙니다.",
        pattern: "multi_missile",
        damageType: "physical",
        baseValue: [v1, v2, v3],
        adRatio: 1.6,
        targets: 3,
        color,
      };
    case "support":
      return {
        nameKo: `${nameKo}의 앙코르 화음`,
        descKo: "적에게 음파 마법 피해를 입히고 가장 약한 아군들에게 보호막/치유를 부여합니다.",
        pattern: "heal_nova",
        damageType: "magic",
        baseValue: [Math.round(v1 * 0.9), Math.round(v2 * 0.9), Math.round(v3 * 0.9)],
        secondaryValue: [Math.round(v1 * 0.85), Math.round(v2 * 0.85), Math.round(v3 * 0.85)],
        color,
      };
    default:
      return {
        nameKo: `${nameKo}의 프리즘 파동`,
        descKo: "집중된 마력 구체로 대상과 주변 적들에게 마법 피해를 입힙니다.",
        pattern: "aoe_circle",
        damageType: "magic",
        baseValue: [Math.round(v1 * 1.1), Math.round(v2 * 1.1), Math.round(v3 * 1.1)],
        radius: 1,
        color,
      };
  }
}

const CHAMPIONS_BY_ID = new Map<string, ChampionDef>();

for (const u of raw.units) {
  const exact = exactChamps[u.id];
  const cost = ([1, 2, 3, 4, 5, 7].includes(u.cost) ? u.cost : 1) as UnitCost;
  let nameKo = koDict.idToKo[u.id] ?? u.name;
  if (u.id === "DA_AkaliKDA19") nameKo = "아칼리 (K/DA)";
  if (u.id === "DA_Akali_TrueDamage19") nameKo = "아칼리 (TD)";

  const override = UNIT_OVERRIDES[u.id];
  const role: UnitRole = exact?.role ?? override?.role ?? inferRole(u.traits);
  const base = defaultBaseStats(cost, role);
  const accentColor =
    TRAIT_ACCENT[u.traits[0]] ??
    (cost === 7
      ? "#fde047"
      : cost === 5
        ? "#f59e0b"
        : cost === 4
          ? "#c084fc"
          : cost === 3
            ? "#38bdf8"
            : cost === 2
              ? "#34d399"
              : "#94a3b8");

  const defaultSkill = defaultSkillForRole(nameKo, cost, role, accentColor);
  if (!override?.skill && exact?.abilityScalings?.length) {
    defaultSkill.baseValue = exact.abilityScalings[0];
    if (exact.abilityScalings[1]) {
      defaultSkill.secondaryValue = exact.abilityScalings[1];
    }
  }

  const baseSkillNameKo = override?.skill?.nameKo ?? defaultSkill.nameKo;
  const basePattern = override?.skill?.pattern ?? defaultSkill.pattern;
  const skill192b = buildChampionSkillSpec192b(u.id, baseSkillNameKo, basePattern, accentColor);

  const skill: ChampionSkillSpec = skill192b
    ? {
        ...defaultSkill,
        ...(override?.skill ?? {}),
        ...skill192b,
        color: override?.skill?.color ?? accentColor,
      }
    : override?.skill
      ? {
          ...defaultSkill,
          ...override.skill,
          color: override.skill.color ?? accentColor,
        }
      : defaultSkill;

  const rec192b = getUnit192bRecord(u.id);
  const manaProfile = getSpecialManaProfile192b(u.id);

  const hpByStar = rec192b?.hpByStar ?? exact?.hpByStar;
  const adByStar = rec192b?.adByStar ?? exact?.adByStar;

  const traitsKo = u.traits.map((en) => koDict.traitKoByEn[en] ?? en);
  const traitIds = u.traits.map((en) => TRAIT_ID_BY_EN.get(en) ?? en);

  CHAMPIONS_BY_ID.set(u.id, {
    id: u.id,
    nameEn: u.name,
    nameKo,
    cost,
    traitsEn: u.traits,
    traitIds,
    traitsKo,
    iconUrl: u.icon,
    role,
    officialRoleKo: rec192b?.roleKo ?? exact?.officialRoleKo,
    hp: hpByStar ? hpByStar[0] : (exact?.hp ?? base.hp),
    hpByStar,
    ad: adByStar ? adByStar[0] : (exact?.ad ?? base.ad),
    adByStar,
    armor: rec192b?.armor ?? exact?.armor ?? base.armor,
    mr: rec192b?.mr ?? exact?.mr ?? base.mr,
    attackSpeed: rec192b?.attackSpeed ?? exact?.attackSpeed ?? base.attackSpeed,
    critChance: exact?.critChance ?? 25,
    critDamage: exact?.critDamage ?? 140,
    range: rec192b
      ? Math.min(10, Math.max(1, rec192b.range))
      : exact
        ? Math.min(10, Math.max(1, exact.range))
        : (override?.range ?? base.range),
    startMana: manaProfile
      ? manaProfile.startMana
      : exact
        ? exact.startMana
        : (override?.startMana ?? base.startMana),
    maxMana: manaProfile
      ? manaProfile.maxMana
      : exact
        ? exact.maxMana
        : (override?.maxMana ?? base.maxMana),
    manaPerAttack: manaProfile?.manaPerAttack ?? exact?.manaPerAttack ?? 10,
    passiveManaRegen: manaProfile?.passiveManaRegen ?? exact?.passiveManaRegen ?? 0,
    isTankManaOnHit: manaProfile?.noMana || manaProfile?.isAttackStackMana || manaProfile?.isTimerMana
      ? false
      : (exact?.isTankManaOnHit ?? role === "tank"),
    isFighterStageAs: exact?.isFighterStageAs ?? role === "fighter",
    isAssassinOffTargetDr: exact?.isAssassinOffTargetDr ?? role === "assassin",
    noMana: manaProfile?.noMana ?? false,
    isAttackStackMana: manaProfile?.isAttackStackMana ?? false,
    isTimerMana: manaProfile?.isTimerMana ?? false,
    noBasicAttack: manaProfile?.noBasicAttack ?? false,
    castSeconds: manaProfile?.isAttackStackMana ? 0.12 : (exact?.castSeconds ?? 0.45),
    accentColor,
    skill,
  });
}

export function getChampionDef(id: string): ChampionDef | undefined {
  return CHAMPIONS_BY_ID.get(id) ?? getMonsterDef(id) ?? getSummonDef(id);
}

/** 상점·풀·초밥집·챔피언 도감 전용: 몬스터를 제외한 순수 세트 19 플레이어블 챔피언 94종만 반환 */
export function getAllChampions(): ChampionDef[] {
  return Array.from(CHAMPIONS_BY_ID.values());
}

export function getChampionsByCost(cost: UnitCost): ChampionDef[] {
  return getAllChampions().filter((c) => c.cost === cost);
}

/** 콜라보 매칭용 기본 한글 챔피언명 ("아칼리 (K/DA)" -> "아칼리") */
export function getChampionCollabBaseNameKo(def: ChampionDef): string {
  return def.nameKo.replace(/\s*\([^)]+\)$/, "").trim();
}

/** 별 등급(1★/2★/3★)에 따른 공식 19.2b 체력(1.8x / 3.24x) 및 공격력(floor 1.5x / 2.25x) 반환 */
/**
 * 비싼 챔피언이 3성일 때 더 붙는 체력.
 * 4단계 +1000, 5단계 +5000 은 저장소 자료(exact-192b-stats.json)와 19.2b 제리의 체력 900/1620/7916 을 따랐다.
 * 7단계는 확인된 자료가 없어 이 게임이 쓰던 +4000 을 그대로 둔다.
 */
const THREE_STAR_BONUS_HP: Partial<Record<UnitCost, number>> = { 4: 1000, 5: 5000, 7: 4000 };

export function threeStarBonusHp(def: Pick<ChampionDef, "id" | "cost">, star: StarLevel): number {
  return star >= 3 && !def.id.startsWith("PVE_") ? (THREE_STAR_BONUS_HP[def.cost] ?? 0) : 0;
}

export function getStarScaledHpAd(def: ChampionDef, star: StarLevel): { hp: number; ad: number } {
  const idx = Math.min(2, Math.max(0, star - 1));
  if (def.hpByStar && def.adByStar) {
    return {
      hp: def.hpByStar[idx],
      ad: def.adByStar[idx],
    };
  }
  const hpMult = star === 1 ? 1 : star === 2 ? 1.8 : 3.24;
  const adMult = star === 1 ? 1 : star === 2 ? 1.5 : 2.25;
  return {
    hp: Math.round(def.hp * hpMult),
    ad: Math.floor(def.ad * adMult),
  };
}

/** 코스트별 공식 상점 기물 풀 장수 (세트 19 기준) */
export const POOL_COPIES_BY_COST: Record<UnitCost, number> = {
  1: 30,
  2: 25,
  3: 18,
  4: 10,
  5: 9,
  7: 8,
};

/** 레벨별(1~10) 코스트 등장 확률표 [1코, 2코, 3코, 4코, 5코, 7코] (%) */
export const SHOP_ODDS_BY_LEVEL: Record<number, [number, number, number, number, number, number]> = {
  1: [100, 0, 0, 0, 0, 0],
  2: [100, 0, 0, 0, 0, 0],
  3: [75, 25, 0, 0, 0, 0],
  4: [55, 30, 15, 0, 0, 0],
  5: [45, 33, 20, 2, 0, 0],
  6: [30, 40, 25, 5, 0, 0],
  7: [19, 30, 40, 10, 1, 0],
  8: [17, 24, 32, 22, 4, 1],
  9: [12, 18, 25, 30, 12, 3],
  10: [5, 10, 20, 35, 22, 8],
};

/** 기물 판매 골드 계산 */
export function getUnitSellValue(cost: UnitCost, star: StarLevel): number {
  const effectiveCost = cost === 7 ? 7 : cost;
  if (star === 1) return effectiveCost;
  const totalCopiesValue = effectiveCost * (star === 2 ? 3 : 9);
  return effectiveCost === 1 ? totalCopiesValue : Math.max(effectiveCost, totalCopiesValue - 1);
}
