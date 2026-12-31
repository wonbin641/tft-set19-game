/**
 * 로컬 검증 데이터셋 3종:
 * 1) moreda-a/tft-simulator: data_19.2b_champions.json (패치 19.2b 최신 스탯·역할군·시전시간)
 * 2) EchoKong24/hadestft: public_data_champion-details.json (사거리·시작마나·1/2/3성 배열·치명타 25%/140%)
 * 3) moreda-a/tft-simulator: data_19.2b_calculator_items.json & data_19.2b_items.json (19.2b 아이템 정밀 수치)
 * 을 병합하여 src/data/exact-192b-stats.json 을 생성합니다.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const RESEARCH_DIR =
  "C:/Users/user/.gemini/antigravity/scratch/tft-ai-overlay/data/community-research/github/set19-data";

const snapshot = JSON.parse(
  fs.readFileSync(path.join(ROOT, "src", "data", "snapshot.json"), "utf-8"),
);
const mc = JSON.parse(
  fs.readFileSync(
    path.join(RESEARCH_DIR, "moreda-a__tft-simulator__data_19.2b_champions.json"),
    "utf-8",
  ),
);
const cd = JSON.parse(
  fs.readFileSync(
    path.join(RESEARCH_DIR, "EchoKong24__hadestft__public_data_champion-details.json"),
    "utf-8",
  ),
);
const calcItems = JSON.parse(
  fs.readFileSync(
    path.join(RESEARCH_DIR, "moreda-a__tft-simulator__data_19.2b_calculator_items.json"),
    "utf-8",
  ),
);
const items192b = JSON.parse(
  fs.readFileSync(
    path.join(RESEARCH_DIR, "moreda-a__tft-simulator__data_19.2b_items.json"),
    "utf-8",
  ),
);

const cdLowerMap = new Map();
for (const [k, val] of Object.entries(cd.champions)) {
  cdLowerMap.set(k.toLowerCase(), val);
}

const ROLE_KO_MAP = {
  "Magic Caster": { roleKo: "마법 캐스터", shortRole: "caster", manaPerAttack: 7, passiveManaRegen: 2, isTankManaOnHit: false, isFighterStageAs: false, isAssassinOffTargetDr: false },
  "Attack Caster": { roleKo: "물리 캐스터", shortRole: "caster", manaPerAttack: 7, passiveManaRegen: 2, isTankManaOnHit: false, isFighterStageAs: false, isAssassinOffTargetDr: false },
  "Attack Marksman": { roleKo: "물리 원거리 딜러", shortRole: "marksman", manaPerAttack: 10, passiveManaRegen: 0, isTankManaOnHit: false, isFighterStageAs: false, isAssassinOffTargetDr: false },
  "Magic Marksman": { roleKo: "마법 원거리 딜러", shortRole: "marksman", manaPerAttack: 10, passiveManaRegen: 0, isTankManaOnHit: false, isFighterStageAs: false, isAssassinOffTargetDr: false },
  "Magic Tank": { roleKo: "마법 탱커", shortRole: "tank", manaPerAttack: 5, passiveManaRegen: 0, isTankManaOnHit: true, isFighterStageAs: false, isAssassinOffTargetDr: false },
  "Attack Tank": { roleKo: "물리 탱커", shortRole: "tank", manaPerAttack: 5, passiveManaRegen: 0, isTankManaOnHit: true, isFighterStageAs: false, isAssassinOffTargetDr: false },
  "Attack Fighter": { roleKo: "물리 전사", shortRole: "fighter", manaPerAttack: 10, passiveManaRegen: 0, isTankManaOnHit: false, isFighterStageAs: true, isAssassinOffTargetDr: false },
  "Magic Fighter": { roleKo: "마법 전사", shortRole: "fighter", manaPerAttack: 10, passiveManaRegen: 0, isTankManaOnHit: false, isFighterStageAs: true, isAssassinOffTargetDr: false },
  "Attack Assassin": { roleKo: "물리 암살자", shortRole: "assassin", manaPerAttack: 10, passiveManaRegen: 0, isTankManaOnHit: false, isFighterStageAs: false, isAssassinOffTargetDr: true },
  "Magic Assassin": { roleKo: "마법 암살자", shortRole: "assassin", manaPerAttack: 10, passiveManaRegen: 0, isTankManaOnHit: false, isFighterStageAs: false, isAssassinOffTargetDr: true },
  "Attack Specialist": { roleKo: "물리 전문가", shortRole: "marksman", manaPerAttack: 10, passiveManaRegen: 0, isTankManaOnHit: false, isFighterStageAs: false, isAssassinOffTargetDr: false },
  "Magic Specialist": { roleKo: "마법 전문가", shortRole: "caster", manaPerAttack: 10, passiveManaRegen: 1, isTankManaOnHit: false, isFighterStageAs: false, isAssassinOffTargetDr: false },
};

const championsOut = {};
let matchedAll = 0;

for (const u of snapshot.units) {
  const mEntry = mc[u.name];
  const cEntry = cdLowerMap.get(u.id.toLowerCase());
  if (!mEntry || !cEntry) {
    throw new Error(`Missing 19.2b stat match for ${u.id} (${u.name})`);
  }

  const fallbackHpByCost = { 1: 650, 2: 800, 3: 950, 4: 1100, 5: 1200, 7: 1500 };
  const fallbackAdByCost = { 1: 45, 2: 50, 3: 55, 4: 60, 5: 70, 7: 90 };
  const costVal = mEntry.cost ?? u.cost;
  const baseHp = mEntry.health ?? cEntry.stats?.hp?.[0] ?? fallbackHpByCost[costVal] ?? 850;
  const rawBaseAd = mEntry.attack_damage ?? cEntry.stats?.ad?.[0] ?? fallbackAdByCost[costVal] ?? 50;
  const baseAd = rawBaseAd > 0 ? rawBaseAd : 45;
  const hpByStar = cEntry.stats?.hp ?? [
    baseHp,
    Math.round(baseHp * 1.8),
    Math.round(baseHp * 3.24),
  ];
  // mEntry.health 가 패치 19.2b에서 변경된 경우 1.8x / 3.24x 재계산 적용
  if (typeof mEntry.health === "number" && mEntry.health > 0) {
    hpByStar[0] = mEntry.health;
    hpByStar[1] = Math.round(mEntry.health * 1.8);
    hpByStar[2] = Math.round(mEntry.health * 3.24);
  }
  const adByStar = [
    baseAd,
    Math.floor(baseAd * 1.5),
    Math.floor(baseAd * 1.5 * 1.5),
  ];

  const startMana =
    typeof mEntry.start_mana === "number"
      ? mEntry.start_mana
      : (cEntry.stats.mana?.[0] ?? 0);
  const maxMana =
    typeof mEntry.max_mana === "number"
      ? mEntry.max_mana
      : (cEntry.stats.mana?.[1] ?? 60);

  const officialRoleEn = mEntry.role || "Magic Caster";
  const roleInfo = ROLE_KO_MAP[officialRoleEn] || ROLE_KO_MAP["Magic Caster"];

  // 스킬 기본 피해량/보호막 수치 추출 (cEntry.ability.scaling 의 "180/270/400" 형식 파싱)
  const parsedScalings = [];
  for (const sc of cEntry.ability?.scaling || []) {
    const m = /(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)/.exec(String(sc.value || ""));
    if (m) {
      parsedScalings.push([Number(m[1]), Number(m[2]), Number(m[3])]);
    }
  }

  championsOut[u.id] = {
    id: u.id,
    nameEn: u.name,
    cost: mEntry.cost ?? u.cost,
    officialRoleEn,
    officialRoleKo: roleInfo.roleKo,
    role: roleInfo.shortRole,
    manaPerAttack: roleInfo.manaPerAttack,
    passiveManaRegen: roleInfo.passiveManaRegen,
    isTankManaOnHit: roleInfo.isTankManaOnHit,
    isFighterStageAs: roleInfo.isFighterStageAs,
    isAssassinOffTargetDr: roleInfo.isAssassinOffTargetDr,
    hp: baseHp,
    hpByStar,
    ad: baseAd,
    adByStar,
    ap: cEntry.stats.ap ?? 100,
    armor: mEntry.armor ?? cEntry.stats.armor ?? 40,
    mr: mEntry.mr ?? cEntry.stats.mr ?? 40,
    attackSpeed: mEntry.attack_speed ?? cEntry.stats.attackSpeed ?? 0.75,
    critChance: cEntry.stats.critChance ?? 25,
    critDamage: cEntry.stats.critDamage ?? 140,
    range: cEntry.stats.range ?? 1,
    startMana,
    maxMana,
    castSeconds: mEntry.cast_seconds ?? 0.5,
    abilityScalings: parsedScalings,
  };
  matchedAll++;
}

const outPath = path.join(ROOT, "src", "data", "exact-192b-stats.json");
fs.writeFileSync(
  outPath,
  JSON.stringify(
    {
      patch: "19.2b",
      ddragonVersion: "16.24.1",
      championsCount: matchedAll,
      champions: championsOut,
      calculatorItems: calcItems,
      items192b,
    },
    null,
    2,
  ),
  "utf-8",
);

console.log(
  `19.2b 공식 정밀 스탯 테이블 생성 완료: ${matchedAll}/94 챔피언 매칭 (예: Ahri HP=${championsOut.DA_19_Ahri.hpByStar}, AD=${championsOut.DA_19_Ahri.adByStar}, Mana=${championsOut.DA_19_Ahri.startMana}/${championsOut.DA_19_Ahri.maxMana}, Crit=${championsOut.DA_19_Ahri.critChance}%/${championsOut.DA_19_Ahri.critDamage}%)`,
);
