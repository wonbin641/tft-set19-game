import snapshotJson from "@/data/snapshot.json";
import koDictJson from "@/data/ko-dict.json";
import {
  ARTIFACT_DATA,
  BOOST_DATA,
  COMPONENT_DATA,
  CONSUMABLE_DATA,
  CRAFTED_DATA,
  EMBLEM_DATA,
  SUPPORT_DATA,
  TACTICIAN_DATA,
} from "./itemData";
import type { ItemDef, ItemStatsBonus } from "./types";

export {
  DUPLICATOR_ID,
  DUPLICATOR_LESSER_ID,
  DUPLICATOR_SMALL_ID,
  GOLDEN_REMOVER_ID,
  MAGNETIC_REMOVER_ID,
  MASTERWORK_ID,
  REFORGER_ID,
} from "./itemData";

interface RawSnapshot {
  components: { id: string; name: string; icon: string }[];
  items: { id: string; name: string; kind: string; components: [string, string]; icon: string }[];
  uncraftables: { id: string; name: string; kind: string; icon: string }[];
  radiants: { id: string; name: string; base: string; icon: string }[];
}

const raw = snapshotJson as unknown as RawSnapshot;
const koDict = koDictJson as unknown as {
  idToKo: Record<string, string>;
  traitKoByEn: Record<string, string>;
};

const STAT_LABELS: [keyof ItemStatsBonus, string, string][] = [
  ["hp", "체력", ""],
  ["hpPct", "최대 체력", "%"],
  ["adPct", "공격력", "%"],
  ["ap", "주문력", ""],
  ["attackSpeedPct", "공격 속도", "%"],
  ["armor", "방어력", ""],
  ["mr", "마법 저항력", ""],
  ["critChance", "치명타 확률", "%"],
  ["critDamage", "치명타 피해량", "%"],
  ["omnivamp", "모든 피해 흡혈", "%"],
  ["damageAmp", "피해 증폭", "%"],
  ["damageReduction", "내구력", "%"],
  ["manaRegen", "초당 마나 재생", ""],
  ["startingMana", "시작 마나", ""],
  ["rangeBonus", "사거리", ""],
];

/** 능력치를 사람이 읽는 한 줄로 */
export function describeItemStats(stats: ItemStatsBonus): string {
  const parts: string[] = [];
  for (const [key, label, unit] of STAT_LABELS) {
    const v = stats[key];
    if (v) parts.push(`${label} +${v}${unit}`);
  }
  return parts.join(", ");
}

function withStats(stats: ItemStatsBonus, effect: string): string {
  const s = describeItemStats(stats);
  return s ? `${s}. ${effect}` : effect;
}

function makeShortTag(koName: string): string {
  const cleaned = koName.replace(/^찬란한\s+/, "").replace(/\s*상징$/, "★");
  return cleaned.slice(0, 3);
}

const ALL_ITEMS = new Map<string, ItemDef>();
const RECIPE_MAP = new Map<string, string>();

function recipeKey(a: string, b: string): string {
  return a < b ? `${a}+${b}` : `${b}+${a}`;
}

function register(item: ItemDef): void {
  ALL_ITEMS.set(item.id, item);
}

function emblemDef(
  id: string,
  nameEn: string,
  nameKo: string,
  iconUrl: string,
  components?: [string, string],
): ItemDef | null {
  const row = EMBLEM_DATA[id];
  if (!row) return null;
  const traitKo = koDict.traitKoByEn[row.traitEn] ?? row.traitEn;
  return {
    id,
    nameEn,
    nameKo,
    category: "emblem",
    iconUrl,
    components,
    grantedTraitEn: row.traitEn,
    grantedTraitKo: traitKo,
    stats: row.stats,
    descKo: withStats(
      row.stats,
      `장착한 챔피언이 [${traitKo}] 특성을 얻습니다.${row.extraKo ? ` ${row.extraKo}` : ""}`,
    ),
    color: components ? "#f472b6" : "#e879f9",
    shortTag: makeShortTag(nameKo),
  };
}

// 1. 조합 아이템
for (const comp of raw.components) {
  const nameKo = koDict.idToKo[comp.id] ?? comp.name;
  const row = COMPONENT_DATA[comp.id];
  if (!row) continue;
  register({
    id: comp.id,
    nameEn: comp.name,
    nameKo,
    category: "component",
    iconUrl: comp.icon,
    stats: row.stats,
    descKo: row.descKo,
    color: row.color,
    shortTag: row.shortTag,
  });
}

// 2. 조합 가능한 완성 아이템, 상징, 전략가 아이템
for (const item of raw.items) {
  const nameKo = koDict.idToKo[item.id] ?? item.name;
  RECIPE_MAP.set(recipeKey(item.components[0], item.components[1]), item.id);

  const tactician = TACTICIAN_DATA[item.id];
  if (tactician) {
    register({
      id: item.id,
      nameEn: item.name,
      nameKo,
      category: "tactician",
      iconUrl: item.icon,
      components: item.components,
      stats: { teamSizeBonus: 1 },
      descKo: `챔피언이 장착하고 있으면 팀 규모 +1. ${tactician}`,
      color: "#facc15",
      shortTag: makeShortTag(nameKo),
    });
    continue;
  }
  const emblem = emblemDef(item.id, item.name, nameKo, item.icon, item.components);
  if (emblem) {
    register(emblem);
    continue;
  }
  const row = CRAFTED_DATA[item.id];
  if (!row) throw new Error(`아이템 수치가 없습니다: ${item.id}`);
  register({
    id: item.id,
    nameEn: item.name,
    nameKo,
    category: "item",
    iconUrl: item.icon,
    components: item.components,
    stats: row.base,
    descKo: withStats(row.base, row.desc(false)),
    color: row.color,
    shortTag: makeShortTag(nameKo),
  });
}

// 3. 조합할 수 없는 아이템: 유물과 일부 상징
for (const unc of raw.uncraftables) {
  const nameKo = koDict.idToKo[unc.id] ?? unc.name;
  const emblem = emblemDef(unc.id, unc.name, nameKo, unc.icon);
  if (emblem) {
    register(emblem);
    continue;
  }
  const row = ARTIFACT_DATA[unc.id];
  if (!row) throw new Error(`유물 수치가 없습니다: ${unc.id}`);
  register({
    id: unc.id,
    nameEn: unc.name,
    nameKo,
    category: "artifact",
    iconUrl: unc.icon,
    stats: row.stats,
    descKo: withStats(row.stats, row.descKo),
    color: "#f97316",
    shortTag: makeShortTag(nameKo),
  });
}

// 4. 찬란한 아이템: 아이템마다 따로 정해진 수치
for (const rad of raw.radiants) {
  const nameKo = koDict.idToKo[rad.id] ?? rad.name;
  const row = CRAFTED_DATA[rad.base];
  if (!row) throw new Error(`찬란한 아이템의 원본이 없습니다: ${rad.id}`);
  register({
    id: rad.id,
    nameEn: rad.name,
    nameKo,
    category: "radiant",
    iconUrl: rad.icon,
    radiantBaseId: rad.base,
    stats: row.radiant,
    descKo: withStats(row.radiant, row.desc(true)),
    color: "#fde047",
    shortTag: makeShortTag(nameKo),
  });
}

// 5. 증강으로만 얻는 지원 아이템
for (const [id, row] of Object.entries(SUPPORT_DATA)) {
  register({
    id,
    nameEn: row.nameEn,
    nameKo: row.nameKo,
    category: "artifact",
    augmentOnly: true,
    iconUrl: "",
    stats: row.stats,
    descKo: withStats(row.stats, row.descKo),
    color: row.color,
    shortTag: makeShortTag(row.nameKo),
  });
}

// 6. 소모품
for (const [id, row] of Object.entries({ ...CONSUMABLE_DATA, ...BOOST_DATA })) {
  register({
    id,
    nameEn: row.nameEn,
    nameKo: row.nameKo,
    category: "consumable",
    iconUrl: "",
    stats: {},
    descKo: row.descKo,
    color: row.color,
    shortTag: row.shortTag,
  });
}

export function getItemDef(id: string): ItemDef | undefined {
  return ALL_ITEMS.get(id);
}

export function getAllItems(): ItemDef[] {
  return Array.from(ALL_ITEMS.values());
}

export function getComponentItems(includeSpatulaAndPan = false): ItemDef[] {
  return raw.components
    .filter((c) => includeSpatulaAndPan || (c.id !== "Spatula" && c.id !== "FryingPan"))
    .map((c) => ALL_ITEMS.get(c.id)!)
    .filter(Boolean);
}

export function getCraftedItemForComponents(compA: string, compB: string): ItemDef | undefined {
  const id = RECIPE_MAP.get(recipeKey(compA, compB));
  return id ? ALL_ITEMS.get(id) : undefined;
}

/** 모루·증강에서 나오는 유물(증강 전용 지원 아이템 제외) */
export function getArtifactItems(): ItemDef[] {
  return getAllItems().filter((i) => i.category === "artifact" && !i.augmentOnly);
}

export function getRadiantItems(): ItemDef[] {
  return getAllItems().filter((i) => i.category === "radiant");
}

export function getRadiantVersion(baseId: string): ItemDef | undefined {
  return getRadiantItems().find((i) => i.radiantBaseId === baseId);
}

export function getCompletedCraftableItems(): ItemDef[] {
  return getAllItems().filter((i) => i.category === "item");
}

export function getEmblemItems(): ItemDef[] {
  return getAllItems().filter((i) => i.category === "emblem");
}

/** 도적의 장갑(찬란한 것 포함)은 아이템 칸 3개를 모두 차지한다 */
export function isThiefsGloves(id: string): boolean {
  return id === "DA_ThiefsGloves" || id === "DA_ThiefsGlovesRadiant";
}

/**
 * 챔피언이 이 아이템을 더 장착할 수 있는지.
 * - 칸은 3개이고 도적의 장갑은 혼자 장착해야 한다
 * - 이미 가진 특성의 상징은 장착할 수 없다
 */
export function canEquipItem(
  current: readonly string[],
  ownTraitsEn: readonly string[],
  itemId: string,
): boolean {
  const def = ALL_ITEMS.get(itemId);
  if (!def || def.category === "consumable") return false;
  if (current.some(isThiefsGloves)) return false;
  if (isThiefsGloves(itemId)) return current.length === 0;
  if (current.length >= 3) return false;
  if (def.grantedTraitEn) {
    if (ownTraitsEn.includes(def.grantedTraitEn)) return false;
    if (current.some((id) => ALL_ITEMS.get(id)?.grantedTraitEn === def.grantedTraitEn)) return false;
  }
  return true;
}
