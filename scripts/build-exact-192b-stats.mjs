/**
 * 로컬 검증 데이터셋 3종:
 * 1) moreda-a/tft-simulator: data_19.2b_champions.json (패치 19.2b 최신 스탯·역할군·시전시간)
 * 2) EchoKong24/hadestft: public_data_champion-details.json (사거리·시작마나·1/2/3성 배열·치명타 25%/140%)
 * 3) moreda-a/tft-simulator: data_19.2b_calculator_items.json & data_19.2b_items.json (19.2b 아이템 정밀 수치)
 * 을 병합하여 src/data/exact-192b-stats.json 을 생성합니다.
 *
 * 쓰는 법: node scripts/build-exact-192b-stats.mjs --research <원본 자료 폴더> [--out <저장할 파일>]
 * 손으로 바로잡은 값은 scripts/data/overrides.json 에 두고 마지막에 덮어씁니다.
 */
import path from "node:path";
import { ROOT, readArg, readJson, resolveResearchDir, writeJson } from "./lib/paths.mjs";

const SOURCES = {
  champions: "moreda-a__tft-simulator__data_19.2b_champions.json",
  details: "EchoKong24__hadestft__public_data_champion-details.json",
  calculatorItems: "moreda-a__tft-simulator__data_19.2b_calculator_items.json",
  items: "moreda-a__tft-simulator__data_19.2b_items.json",
};
const RESEARCH_DIR = resolveResearchDir(Object.values(SOURCES));
const readSource = (name) => readJson(path.join(RESEARCH_DIR, SOURCES[name]));

const snapshot = readJson(path.join(ROOT, "src", "data", "snapshot.json"));
const overrides = readJson(path.join(ROOT, "scripts", "data", "overrides.json"));
const mc = readSource("champions");
const cd = readSource("details");
const calcItems = readSource("calculatorItems");
const items192b = readSource("items");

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

/** 손으로 바로잡은 값을 마지막에 덮어씁니다. 체력과 공격력은 성급별 값도 함께 다시 계산합니다. */
function applyOverrides(champions) {
  let applied = 0;
  for (const [id, fix] of Object.entries(overrides.champions ?? {})) {
    const target = champions[id];
    if (!target) throw new Error(`overrides.json 의 ${id} 를 찾을 수 없습니다.`);
    Object.assign(target, fix);
    if (fix.hp !== undefined && !fix.hpByStar) {
      target.hpByStar = [fix.hp, Math.round(fix.hp * 1.8), Math.round(fix.hp * 3.24)];
    }
    if (fix.ad !== undefined && !fix.adByStar) {
      target.adByStar = [fix.ad, Math.floor(fix.ad * 1.5), Math.floor(fix.ad * 2.25)];
    }
    applied++;
  }
  for (const [id, scalings] of Object.entries(overrides.abilityScalings ?? {})) {
    if (!champions[id]) throw new Error(`overrides.json 의 ${id} 를 찾을 수 없습니다.`);
    champions[id].abilityScalings = scalings;
  }
  return applied;
}
const overridden = applyOverrides(championsOut);

const outPath = path.resolve(
  readArg("out") ?? path.join(ROOT, "src", "data", "exact-192b-stats.json"),
);
writeJson(outPath, {
  patch: "19.2b",
  ddragonVersion: "16.24.1",
  championsCount: matchedAll,
  champions: championsOut,
  calculatorItems: calcItems,
  items192b,
  _dataNotes: overrides.dataNotes,
});

console.log(
  `19.2b 공식 정밀 스탯 테이블 생성 완료: ${matchedAll}/94 챔피언 매칭, 손으로 바로잡은 값 ${overridden}종 적용 (예: Ahri HP=${championsOut.DA_19_Ahri.hpByStar}, AD=${championsOut.DA_19_Ahri.adByStar}, Mana=${championsOut.DA_19_Ahri.startMana}/${championsOut.DA_19_Ahri.maxMana}, Crit=${championsOut.DA_19_Ahri.critChance}%/${championsOut.DA_19_Ahri.critDamage}%)`,
);
