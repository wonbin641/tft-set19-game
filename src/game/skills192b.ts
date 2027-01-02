import units192bJson from "@/data/units-192b.json";
import type {
  ChampionSkillSpec,
  DamageType,
  SkillPattern,
  StarLevel,
} from "./types";

export type ComponentKind192b =
  | "AP"
  | "AD"
  | "FLAT"
  | "HP%"
  | "DEF%"
  | "TARGETHP%"
  | "APTARGETHP%";

export type SkillEntryType192b =
  | "magic"
  | "physical"
  | "true"
  | "heal"
  | "shield"
  | "maxhp"
  | "drain"
  | "execute"
  | "damage_reduction"
  | "buff";

export interface SkillComponent192b {
  kind: ComponentKind192b;
  values: [number, number, number];
}

export interface SkillEntry192b {
  label: string;
  type: SkillEntryType192b;
  components: SkillComponent192b[];
  note?: string;
}

export interface Unit192bRecord {
  id: string;
  nameKo: string;
  nameEn: string;
  cost: number;
  traitsKo: string[];
  roleKo: string;
  hpByStar: [number, number, number];
  adByStar: [number, number, number];
  attackSpeed: number;
  armor: number;
  mr: number;
  range: number;
  startMana: number | null;
  maxMana: number | null;
  noMana: boolean;
  skill: SkillEntry192b[];
}

const rawData = units192bJson as unknown as {
  patch: string;
  units: Unit192bRecord[];
};

const UNITS_192B_MAP = new Map<string, Unit192bRecord>();
for (const u of rawData.units) {
  UNITS_192B_MAP.set(u.id, u);
}

export function getUnit192bRecord(unitId: string): Unit192bRecord | undefined {
  return UNITS_192B_MAP.get(unitId);
}

export function getAllUnits192bRecords(): Unit192bRecord[] {
  return rawData.units;
}

/** 19.2b 기물별 특수 마나·기본 공격 방식 분류 */
export interface SpecialManaProfile192b {
  noMana: boolean;
  /** 나르(3타), 진(4타)처럼 기본 공격 횟수로만 차오르는 타수형 스킬 */
  isAttackStackMana: boolean;
  /** 스미치(4초)처럼 초당 타이머로만 발동하는 시간형 스킬 */
  isTimerMana: boolean;
  /** 소나처럼 기본 공격(AD=0)을 하지 않고 주기적 화음만 연주하는 기물 */
  noBasicAttack: boolean;
  startMana: number;
  maxMana: number;
  manaPerAttack?: number;
  passiveManaRegen?: number;
}

export function getSpecialManaProfile192b(unitId: string): SpecialManaProfile192b | null {
  const rec = UNITS_192B_MAP.get(unitId);
  if (!rec) return null;

  if (rec.noMana || unitId === "DA_Kennen19" || unitId === "DA_Olaf19") {
    return {
      noMana: true,
      isAttackStackMana: false,
      isTimerMana: false,
      noBasicAttack: false,
      startMana: 0,
      maxMana: 0,
      manaPerAttack: 0,
      passiveManaRegen: 0,
    };
  }

  if (unitId === "DA_Gnar19") {
    return {
      noMana: false,
      isAttackStackMana: true,
      isTimerMana: false,
      noBasicAttack: false,
      startMana: 0,
      maxMana: 3,
      manaPerAttack: 1,
      passiveManaRegen: 0,
    };
  }

  if (unitId === "DA_Jhin19") {
    return {
      noMana: false,
      isAttackStackMana: true,
      isTimerMana: false,
      noBasicAttack: false,
      // 19.2b: 4/4 — 첫 공격부터 네 번째 탄환이다
      startMana: 4,
      maxMana: 4,
      manaPerAttack: 1,
      passiveManaRegen: 0,
    };
  }

  if (unitId === "DA_Smeech19") {
    return {
      noMana: false,
      isAttackStackMana: false,
      isTimerMana: true,
      noBasicAttack: false,
      startMana: 0,
      maxMana: 4,
      manaPerAttack: 0,
      passiveManaRegen: 1,
    };
  }

  if (unitId === "DA_Sona19") {
    return {
      noMana: false,
      isAttackStackMana: false,
      isTimerMana: false,
      noBasicAttack: true,
      startMana: rec.startMana ?? 0,
      maxMana: rec.maxMana ?? 240,
      manaPerAttack: 0,
      passiveManaRegen: 0,
    };
  }

  if (unitId === "DA_Nunu19") {
    return {
      noMana: false,
      isAttackStackMana: false,
      isTimerMana: false,
      noBasicAttack: false,
      startMana: rec.startMana ?? 20,
      maxMana: rec.maxMana ?? 75,
      passiveManaRegen: 10,
    };
  }

  return {
    noMana: false,
    isAttackStackMana: false,
    isTimerMana: false,
    noBasicAttack: rec.adByStar[0] === 0,
    startMana: rec.startMana ?? 0,
    maxMana: rec.maxMana ?? 60,
  };
}

function formatValuesTriplet(vals: [number, number, number], kind: ComponentKind192b): string {
  const s = vals.map((v) => (Number.isInteger(v) ? String(v) : v.toFixed(1))).join("/");
  if (kind === "HP%") return `최대체력 ${s}%`;
  if (kind === "DEF%") return `방마저 ${s}%`;
  if (kind === "TARGETHP%" || kind === "APTARGETHP%") return `대상체력 ${s}%`;
  if (kind === "AD") return `${s}(AD)`;
  if (kind === "AP") return `${s}(AP)`;
  return s;
}

/** UI 인스펙터·툴팁용 19.2b 공식 수치 기반 한국어 스킬 명세 생성 */
export function buildChampionSkillSpec192b(
  unitId: string,
  skillNameKo: string,
  fallbackPattern: SkillPattern,
  accentColor: string,
): ChampionSkillSpec | null {
  const rec = UNITS_192B_MAP.get(unitId);
  if (!rec || rec.skill.length === 0) return null;

  let primaryDmgType: DamageType = "magic";
  let baseValue: [number, number, number] = [0, 0, 0];
  let secondaryValue: [number, number, number] | undefined;

  for (const entry of rec.skill) {
    const summed: [number, number, number] = [0, 0, 0];
    for (const c of entry.components) {
      summed[0] += Math.round(c.values[0]);
      summed[1] += Math.round(c.values[1]);
      summed[2] += Math.round(c.values[2]);
    }
    if (entry.type === "physical" || entry.type === "magic" || entry.type === "true") {
      if (baseValue[2] === 0 || summed[2] > baseValue[2]) {
        primaryDmgType = entry.type;
        baseValue = summed;
      }
    } else if (entry.type === "heal" || entry.type === "shield" || entry.type === "maxhp") {
      if (!secondaryValue || summed[2] > secondaryValue[2]) {
        secondaryValue = summed;
      }
    }
  }
  if (baseValue[0] === 0 && secondaryValue) {
    baseValue = secondaryValue;
  }

  const parts: string[] = [];
  for (const entry of rec.skill) {
    const compStr = entry.components
      .map((c) => formatValuesTriplet(c.values, c.kind))
      .join(" + ");
    const noteStr = entry.note ? ` (${entry.note})` : "";
    parts.push(`${entry.label}: ${compStr}${noteStr}`);
  }

  return {
    nameKo: skillNameKo,
    descKo: parts.join(" · "),
    pattern: fallbackPattern,
    damageType: primaryDmgType,
    baseValue,
    secondaryValue,
    color: accentColor,
  };
}

export interface EvalUnitContext192b {
  star: StarLevel;
  ad: number;
  ap: number;
  maxHp: number;
  hp: number;
  armor: number;
  mr: number;
  baseAd: number;
}

/** units-192b.json의 howToRead 공식 계산식을 1:1 반영한 수치 계산 */
export function evalEntry192b(
  entry: SkillEntry192b,
  caster: EvalUnitContext192b,
  targetMaxHp?: number,
  powerScale = 1.0,
): number {
  const starIdx = Math.min(2, Math.max(0, caster.star - 1));
  const tHp = targetMaxHp ?? caster.maxHp;
  const baseAd = Math.max(1, caster.baseAd);
  let total = 0;

  for (const comp of entry.components) {
    const raw = comp.values[starIdx] ?? comp.values[0] ?? 0;
    switch (comp.kind) {
      case "AP":
        total += raw * (caster.ap / 100);
        break;
      case "AD":
        total += raw * (caster.ad / baseAd);
        break;
      case "FLAT":
        total += raw;
        break;
      case "HP%":
        total += caster.maxHp * (raw / 100);
        break;
      case "DEF%":
        total += (caster.armor + caster.mr) * (raw / 100);
        break;
      case "TARGETHP%":
        total += tHp * (raw / 100);
        break;
      case "APTARGETHP%":
        total += tHp * (raw / 100) * (caster.ap / 100);
        break;
    }
  }
  return total * powerScale;
}
