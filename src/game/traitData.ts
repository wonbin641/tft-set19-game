/**
 * 세트 19 (19.2b) 특성 수치표. 전투 효과와 화면 설명이 모두 이 표를 쓴다.
 * 키는 활성 단계(필요 인원)이고, K/DA 만 별 등급 합계다.
 */
export const ARCANIST: Record<number, { team: number; own: number }> = {
  2: { team: 12, own: 25 },
  4: { team: 18, own: 50 },
  6: { team: 35, own: 80 },
};
export const BEACH_POP: Record<number, { instruments: number; asPct: number; mana: number }> = {
  3: { instruments: 1, asPct: 25, mana: 5 },
  5: { instruments: 2, asPct: 45, mana: 9 },
  7: { instruments: 2, asPct: 45, mana: 9 },
};
export const BODYGUARD: Record<number, number> = { 2: 22, 4: 55, 6: 105 };
export const BODYGUARD_TEAM = 15;
export const CHOREOGRAPHER: Record<number, { shield: number; amp: number }> = {
  2: { shield: 150, amp: 6 },
  3: { shield: 225, amp: 9 },
  4: { shield: 375, amp: 13 },
  5: { shield: 550, amp: 18 },
};
export const CLASSICAL: Record<number, number> = { 2: 8, 4: 20, 6: 38 };
export const COLLAB: Record<number, number> = { 3: 12, 5: 25 };
export const ENCORE: Record<number, number> = { 2: 25, 4: 50 };
export const FRONTMAN: Record<number, { base: number; afterCast: number }> = {
  2: { base: 15, afterCast: 25 },
  4: { base: 22, afterCast: 40 },
  6: { base: 35, afterCast: 60 },
};
export const HITMAKER: Record<number, { tycoons: number; adPct: number }> = {
  2: { tycoons: 1, adPct: 20 },
  4: { tycoons: 2, adPct: 45 },
};
export const HYPERPOP: Record<number, { hp: number; asPct: number; hype: number }> = {
  2: { hp: 100, asPct: 10, hype: 1 },
  3: { hp: 150, asPct: 15, hype: 1.5 },
  4: { hp: 200, asPct: 20, hype: 2.5 },
  5: { hp: 350, asPct: 33, hype: 3 },
};
export const ILLBEATS_DB: Record<number, number> = { 2: 10, 3: 16, 4: 18 };
/** 데시벨을 1씩 올릴 때마다 더해지는 수치(종류마다 최대 10) */
export const ILLBEATS_STEP = {
  ad: [3.5, 3.5, 3.2, 3.2, 2.8, 2.8, 2.5, 2.5, 2, 2],
  ap: [3.2, 3.2, 3, 3, 2.5, 2.5, 2.3, 2.3, 2, 2],
  hp: [1.8, 1.8, 1.6, 1.6, 1.6, 1.6, 1.6, 1.6, 1.4, 1.4],
  gold: [2, 2, 2, 2, 2, 2, 1.6, 1.6, 1.4, 1.4],
} as const;
export type IllbeatsKind = keyof typeof ILLBEATS_STEP;
/** 일류 비트 처치 골드(스테이지 1부터) */
export const ILLBEATS_GOLD = [1, 1, 1, 2, 2, 3, 4, 6, 6];
export const IONIC_HP: Record<number, number> = { 3: 100, 5: 225, 7: 400, 10: 1200 };
export const JAZZ: Record<number, number> = { 2: 1, 3: 1.5, 4: 1.5 };
export const JUGGERNAUT: Record<number, [number, number]> = { 2: [18, 25], 4: [28, 35], 6: [35, 48] };
export const PENTAKILL: Record<number, { power: number; executes: number }> = {
  3: { power: 15, executes: 2 },
  5: { power: 35, executes: 3 },
  7: { power: 40, executes: 4 },
};
export const PRODIGY: Record<number, number> = { 2: 2, 3: 3, 4: 5, 5: 6 };
export const RENEGADE: Record<number, { crit: number; critDmg: number }> = {
  2: { crit: 15, critDmg: 12 },
  3: { crit: 20, critDmg: 16 },
  4: { crit: 25, critDmg: 20 },
  5: { crit: 35, critDmg: 22 },
};
export const SLAYER: Record<number, { asPct: number; vamp: number }> = {
  2: { asPct: 20, vamp: 8 },
  4: { asPct: 35, vamp: 10 },
  6: { asPct: 55, vamp: 12 },
};
export const SWIFTSTRIKER: Record<number, number> = { 2: 5, 3: 8, 4: 15, 5: 22 };
export const TRICKSHOT: Record<number, { bounces: number; pct: number }> = {
  2: { bounces: 1, pct: 22 },
  3: { bounces: 1, pct: 30 },
  4: { bounces: 2, pct: 30 },
};
export const TRUE_DAMAGE: Record<number, { pct: number; killBling: number; winBling: number }> = {
  3: { pct: 18, killBling: 2, winBling: 15 },
  5: { pct: 30, killBling: 4, winBling: 20 },
};
/** 지옥의 우상: 공격력, 3번째 공격 피해·회복, 스킬 피해·회복 (단계별) */
export const INFERNAL_IDOL: Record<number, { ad: number; slam: number; slamHeal: number; blast: number; blastHeal: number }> = {
  3: { ad: 40, slam: 50, slamHeal: 30, blast: 0, blastHeal: 0 },
  4: { ad: 60, slam: 75, slamHeal: 50, blast: 0, blastHeal: 0 },
  5: { ad: 110, slam: 115, slamHeal: 85, blast: 450, blastHeal: 200 },
  7: { ad: 175, slam: 175, slamHeal: 120, blast: 650, blastHeal: 275 },
};
export const GHOUL = {
  hp: [300, 300, 400, 500, 650, 800, 800],
  ad: [25, 37.5, 56.25, 85, 85, 85, 85],
};
export const IRON_MAIDEN_HP = [1000, 1200, 1300, 1750, 2500, 3000, 3000];

/** HEARTSTEEL 멤버가 아군 모두에게 주는 추가 효과 */
export const HEARTSTEEL_BONUS: Record<string, { ko: string; stats: Record<string, number> }> = {
  DA_Sett19: { ko: "체력 75", stats: { hp: 75 } },
  DA_Kayn19: { ko: "공격력 7%", stats: { adPct: 7 } },
  DA_Ezreal19: { ko: "치명타 확률 10%", stats: { crit: 10 } },
  DA_KSante19: { ko: "방어력·마법 저항력 8", stats: { armor: 8, mr: 8 } },
  DA_Alune19: { ko: "주문력 7", stats: { ap: 7 } },
  DA_Yone19: { ko: "모든 피해 흡혈 5%", stats: { omnivamp: 5 } },
  DA_Aphelios19: { ko: "공격 속도 6%", stats: { asPct: 6 } },
  DA_Sona19: { ko: "회복·보호막 효과 5%", stats: { healPower: 5 } },
};
export const HEARTSTEEL_EMBLEM_DR = 3;

/** 소나(프로듀서)가 참여할 수 있는 밴드 */
export const PRODUCER_BANDS = ["Pentakill", "Heartsteel", "Ionic Spark", "K/DA", "True Damage"] as const;

export interface KdaSong {
  stars: number;
  nameKo: string;
  descKo: string;
}
export const KDA_SONGS: KdaSong[] = [
  { stars: 3, nameKo: "POP/STARS", descKo: "스킬 마나 소모량 8% 감소" },
  { stars: 5, nameKo: "DRUM GO DUM", descKo: "8초 동안 최대 체력 12% 보호막" },
  { stars: 7, nameKo: "VILLAIN", descKo: "공격 속도 45%, 8초에 걸쳐 사라짐" },
  { stars: 10, nameKo: "I'LL SHOW YOU", descKo: "앞의 효과 모두 25% 강화" },
  { stars: 13, nameKo: "WATCH ME", descKo: "모든 적 0.8초 기절" },
  { stars: 15, nameKo: "FIRESTARTER", descKo: "적이 8초 동안 최대 체력의 8% 마법 피해" },
  { stars: 21, nameKo: "GIRLS", descKo: "프리즘 퀘스트 보유 시 멤버가 4성으로 승천" },
];

/** 활성 단계에 해당하는 표의 값(정확한 단계가 없으면 그 아래 가장 높은 단계) */
export function atBreakpoint<T>(table: Record<number, T>, bp: number): T | undefined {
  let best: T | undefined;
  for (const k of Object.keys(table).map(Number).sort((a, b) => a - b)) {
    if (k <= bp) best = table[k];
  }
  return best;
}

export function illbeatsSum(kind: IllbeatsKind, db: number): number {
  return ILLBEATS_STEP[kind].slice(0, Math.max(0, Math.min(10, Math.round(db)))).reduce((a, b) => a + b, 0);
}


/** 특성 설명(19.2b 기준) */
export const TRAIT_DESCRIPTIONS_KO: Record<string, string> = {
  "K/DA": `K/DA 챔피언의 별 등급 합계로 노래가 열립니다. 전투 시작 때와 8초 뒤에 부릅니다. ${KDA_SONGS.map((s) => `${s.stars}★ ${s.descKo}`).join(" · ")}`,
  Heartsteel: "(1) 멤버마다 아군 모두에게 추가 효과를 줍니다. (3) 최애 1명의 스킬 강화 (5) 최애 2명 (7) HEARTSTEEL 챔피언이 추가 효과를 120% 더 얻습니다. 전투마다 하트를 모아 보상으로 바꿉니다.",
  "True Damage": "A면: 멤버가 (3) 18% (5) 30% 추가 고정 피해를 입히고 처치와 승리로 블링을 얻습니다. B면: 패배하면 블링을 얻고 (5) 라운드마다 플레이어 체력 2와 경험치 2를 얻습니다. 4라운드마다 블링을 보상으로 바꿀 수 있습니다.",
  Collab: "콜라보 챔피언은 피해를 8번 주고받으면 영감을 받아 공격력·주문력 (3) 12% (5) 25%를 얻습니다. 플레이어 대상 전투에서 영감 7번마다 콜라보 챔피언 1명을 얻습니다.",
  Pentakill: "멤버가 공격력·주문력 (3) 15% (5) 35% (7) 40%를 얻습니다. 체력 10% 아래로 떨어진 첫 적 2/3/4명을 처형하고 그 자리에 구울을 부릅니다. (7) 첫 번째는 강철의 여인입니다.",
  "Ionic Spark": "멤버가 체력 100/225/400/1200을 얻습니다. 4초마다 팬의 선물이 옵니다. (3) 체력 2% 회복과 공격 속도 7% (5) 공격력 또는 주문력 25% (7) 플레이어 대상 전투 2번마다 골드와 소모품 (10) 팬들의 무대 난입",
  "Beach Pop": "악기 (3) 1개 (5) 2개가 놓입니다. 악기 옆 아군은 3초마다 체력 2%를 회복하고, 비치 팝 챔피언은 공격 속도 25/45%와 3초마다 마나 5/9를 더 얻습니다. (7) 10초마다 체력 20%와 마나 30",
  Rock: "(3) 지옥의 우상 소환 (4) 락 챔피언이 입힌 피해의 10% 회복 (5) 우상이 스킬로 적을 꿰뚫는 폭발 발사 (7) 우상이 3초마다 탄환 2개로 락 챔피언이 입힌 피해의 18%를 되풀이합니다.",
  Classical: "클래식 챔피언이 피해 증폭 8/20/38%를 얻고, 적을 매료시킨 6초마다 1%씩 더 얻습니다. (2) 매료된 적의 피해 10% 감소 (4) 매료된 적이 쓰러지면 체력 8% 회복 (6) 매료된 적이 15% 확률로 대기석에 합류",
  Hyperpop: "하이퍼팝 챔피언이 체력 100/150/200/350과 공격 속도 10/15/20/33%를 얻습니다. 플레이어 대상 전투 뒤 별 등급과 처치 관여만큼 열광을 쌓아 보상을 받습니다. (열광 x1/1.5/2.5/3)",
  Jazz: "활성화된 특성(고유 특성 제외) 하나마다 아군이 체력과 피해 증폭을 (2) 1% (3) 1.5% 얻습니다. (4) 재즈 챔피언은 50% 더 얻습니다.",
  Illbeats: "믹서의 데시벨 (2) 10 (3) 16 (4) 18을 공격력·주문력·체력·골드에 나눕니다. 일류 비트 챔피언이 모두, 아군이 절반을 얻습니다. (4) 믹스 50% 강화",
  "Gu Feng": "고풍 챔피언이 플레이어 레벨마다 (2) 공격력·주문력 2%와 방어력·마법 저항력 2 (3) 체력 2%를 얻습니다. (4) 두루마리 2개 중 1개를 고릅니다.",
  EDM: "(2) 잭스가 가까운 적 2명에게 관통 광선을 쏘고, 바이가 한 번 더 치며 입힌 피해의 15%를 회복합니다.",
  Encore: "앙코르 챔피언의 스킬이 투사체를 1개 더 쏩니다. 위력은 (2) 25% (4) 50%입니다.",
  Arcanist: "아군이 주문력 12/18/35%를 얻고, 비전 마법사는 대신 25/50/80%를 얻습니다.",
  Bodyguard: "경호대가 1명이라도 살아 있으면 아군이 방어력·마법 저항력 15를 얻고, 경호대는 22/55/105를 더 얻습니다.",
  Juggernaut: "잃은 체력에 비례해 내구력이 18~25% / 28~35% / 35~48%로 커집니다.",
  Frontman: "아군이 체력 100을 얻습니다. 프론트맨은 체력 15/22/35%를 더 얻고, 스킬을 처음 쓰면 25/40/60%가 됩니다.",
  Slayer: "학살자가 공격 속도 20/35/55%와 모든 피해 흡혈 8/10/12%를 얻습니다. 잃은 체력에 비례해 두 배까지 커집니다.",
  Swiftstriker: "아군이 공격 속도 10%를 얻습니다. 신속타격대는 2초마다 5/8/15/22%씩 더 얻습니다. (최대 5번)",
  Trickshot: "재주꾼의 기본 공격과 스킬이 다른 적에게 튕깁니다. (2) 1번, 22% (3) 1번, 30% (4) 2번, 30%",
  Hitmaker: "스타 제조기가 공격력 12%를 얻습니다. 아이템이 가장 많은 스타 제조기 (2) 1명은 20% (4) 2명은 45%를 더 얻습니다.",
  Choreographer: "앞 2줄에서 시작한 아군은 보호막 150/225/375/550, 나머지는 피해 증폭 6/9/13/18%를 얻습니다. 안무가는 두 배입니다.",
  Prodigy: "아군이 초당 마나 1을 얻고, 신동은 2/3/5/6을 더 얻습니다. (5) 신동 스킬 피해의 10%만큼 가장 약한 아군 회복",
  Renegade: "스킬에 치명타가 적용되고 치명타 확률 15/20/25/35%, 치명타 피해 12/16/20/22%를 얻습니다. (5) 내구력 10%",
  Manager: "맨 뒷줄 오른쪽 끝이 스포트라이트 칸이 됩니다. 그 칸의 아군은 전투 시작 때와 5초마다 (2) 공격력·주문력 6% (3) 마나 8 (4) 1골드를 얻습니다.",
  "R&B": "(1) 아군이 스킬로 받는 피해 6% 감소 (2) 멜이 받는 피해의 70%를 렐이 대신 받고, 렐은 멜이 입힌 피해의 25%를 회복합니다.",
  Indie: "플레이어 대상 전투 뒤 무작위 챔피언 1명을 얻습니다. 3성 챔피언 1명이면 떠오르는 별, 4명이면 슈퍼스타가 됩니다.",
  "Rising Star": "세라핀의 스킬이 강해집니다. 처음 되면 하급 챔피언 복제기를 얻습니다. 3성 챔피언 4명이면 슈퍼스타가 됩니다.",
  Superstar: "세라핀의 스킬이 가장 강해집니다. 처음 되면 조합 아이템 모루와 5골드를 얻습니다.",
  "8-Bit": "아군이 입힌 피해로 점수를 얻습니다(미스 포츈은 세 배). 5만·8만·12만 5천처럼 최고 점수를 넘을 때마다 보상을 받습니다.",
  "Beat Master": "체력이 50%가 되면 렐이 말에 올라타 체력을 모두 회복하고 최대 마나가 45 줄어듭니다. 기본 공격 3번마다 일직선에 방어력·마법 저항력의 70/105/500% 피해",
  "Boy Band": "라칸이 분신 2/2/9명과 함께 싸웁니다. 분신은 체력 50%, 피해 30%이고 완성·찬란한 아이템과 상징을 복제합니다.",
  Composer: "악기를 단계마다 하나씩 모읍니다. 악기 하나마다 아군이 주문력 3%(말자하는 6%)를 얻습니다.",
  Country: "전투 시작 때 알리스타의 추가 체력이 450 이상이면 내구력 15%를 얻습니다.",
  Disco: "아군이 매초 최대 체력의 0.8%를 회복합니다. 스킬을 5번 쓰면 아군 모두 공격 속도 125%를 얻습니다.",
  Emo: "전투 시작 때 인접한 아군이 없으면 아무무가 방어력·마법 저항력 25/40/55를 얻습니다.",
  Freestyle: "아칼리가 처치 관여 4번마다 A면에서는 골드, B면에서는 플레이어 체력을 1/1/10 얻습니다.",
  Goth: "제리가 적에게 처음 피해를 입힐 때마다 그 적의 공격력 8%를 훔칩니다.",
  "Hype Man": "하이퍼팝 챔피언이 주거나 받은 피해 2500마다 열광을 1씩 더 얻습니다.",
  Mariachi: "니달리가 체력 75% 이상에서 스킬을 쓰면 쿠거로 변해 덮칩니다. 체력 50% 아래로 떨어지면 물러나 인간으로 돌아옵니다.",
  "Melodic Heart": "전투 시작 후 12초 동안 그웬이 안개에 싸여 기본 공격 대상이 되지 않습니다. 안개 속 아군은 내구력 10%",
  "One Monster Band": "내셔 남작은 팀 자리 2칸을 차지하고 저지 불가입니다. 처음 스킬을 쓰면 모든 적의 공격력·주문력·공격 속도·치명타 확률을 5/5/30% 훔칩니다.",
  Producer: "소나가 밴드 하나(펜타킬·HEARTSTEEL·Ionic Spark·K/DA·True Damage)에 참여합니다. 추가 공격력과 공격 속도는 주문력으로 바뀝니다.",
  "Record Mogul": "처음과 4라운드마다 음반 계약을 1장 얻습니다. 계약한 아군은 피해 증폭 5%를 얻고, 그 아군이 처치할 때마다 문도의 체력이 영구히 25 늘어납니다.",
  Synthwave: "체력이 35%가 되면 가렌이 이번 전투에서 받은 회복과 보호막 흡수량의 40%만큼 4초 동안 보호막을 얻습니다.",
  Tango: "트위스티드 페이트와 가장 가까운 아군이 공격 속도 15%를 얻고, 피해를 입힌 적에게 3초 동안 화상 1%와 상처를 겁니다.",
  Windblessed: "전투 시작 때 잔나가 앞으로 회오리를 보내 지나간 적을 1.25/1.75/99초 띄웁니다.",
};

