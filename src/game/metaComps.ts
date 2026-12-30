import compsJson from "@/data/comps-tftacademy.json";
import type { BoardCoord, OwnedUnit, StarLevel } from "./types";
import { getChampionDef } from "./champions";
import { getItemDef } from "./items";

export type CompStyle = "reroll-1" | "reroll-2" | "reroll-3" | "fast-8" | "fast-9";

export interface MetaCompDef {
  slug: string;
  nameEn: string;
  nameKo: string;
  tier: "S" | "A" | "B" | "C";
  style: CompStyle;
  summary: string;
  carries: string[];
  frontline: string[];
  endBoard: string[];
  openerUnits: string[];
  targetItems: { item: string; unit: string; weight: number }[];
}

interface RawCompFile {
  comps: {
    slug: string;
    name: string;
    tier: "S" | "A" | "B" | "C";
    style: CompStyle;
    summary: string;
    carries: string[];
    frontline: string[];
    endBoard: string[];
    opener: { units: string[]; note: string };
    targetItems: { item: string; unit: string; weight: number }[];
  }[];
}

const raw = compsJson as unknown as RawCompFile;

export const META_COMPS: MetaCompDef[] = raw.comps.map((c) => {
  const carryNames = c.carries
    .slice(0, 2)
    .map((id) => getChampionDef(id)?.nameKo)
    .filter(Boolean);
  const nameKo = carryNames.length > 0 ? `${c.name} (${carryNames.join(" · ")})` : c.name;
  return {
    slug: c.slug,
    nameEn: c.name,
    nameKo,
    tier: c.tier,
    style: c.style,
    summary: c.summary,
    carries: c.carries,
    frontline: c.frontline,
    endBoard: c.endBoard,
    openerUnits: c.opener?.units ?? [],
    targetItems: c.targetItems ?? [],
  };
});

export function getMetaCompBySlug(slug: string): MetaCompDef | undefined {
  return META_COMPS.find((c) => c.slug === slug);
}

const FRONTLINE_SLOTS: BoardCoord[] = [
  { row: 0, col: 3 },
  { row: 0, col: 2 },
  { row: 0, col: 4 },
  { row: 0, col: 1 },
  { row: 0, col: 5 },
  { row: 0, col: 0 },
  { row: 0, col: 6 },
];

const SECOND_ROW_SLOTS: BoardCoord[] = [
  { row: 1, col: 2 },
  { row: 1, col: 4 },
  { row: 1, col: 1 },
  { row: 1, col: 5 },
  { row: 1, col: 3 },
  { row: 1, col: 0 },
  { row: 1, col: 6 },
];

const BACKLINE_SLOTS: BoardCoord[] = [
  { row: 3, col: 0 },
  { row: 3, col: 6 },
  { row: 3, col: 3 },
  { row: 3, col: 1 },
  { row: 3, col: 5 },
  { row: 3, col: 2 },
  { row: 3, col: 4 },
  { row: 2, col: 1 },
  { row: 2, col: 5 },
];

/** 보유 기물 목록을 역할/사거리에 맞춰 4x7 보드에 전술적으로 자동 배치 */
export function autoPositionBoardUnits(
  units: OwnedUnit[],
  comp?: MetaCompDef,
): void {
  const used = new Set<string>();
  const takeSlot = (slots: BoardCoord[]): BoardCoord => {
    for (const s of slots) {
      const k = `${s.row},${s.col}`;
      if (!used.has(k)) {
        used.add(k);
        return { ...s };
      }
    }
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 7; c++) {
        const k = `${r},${c}`;
        if (!used.has(k)) {
          used.add(k);
          return { row: r, col: c };
        }
      }
    }
    return { row: 0, col: 0 };
  };

  const frontSet = new Set(comp?.frontline ?? []);
  const carrySet = new Set(comp?.carries ?? []);

  // 탱커 -> 근접 딜러 -> 원거리 캐리/서포터 순으로 배치
  const sorted = [...units].sort((a, b) => {
    const da = getChampionDef(a.defId);
    const db = getChampionDef(b.defId);
    return (da?.range ?? 1) - (db?.range ?? 1);
  });

  for (const u of sorted) {
    const def = getChampionDef(u.defId);
    if (!def) continue;
    if (frontSet.has(u.defId) || def.role === "tank" || (def.range === 1 && !carrySet.has(u.defId))) {
      u.boardPos = takeSlot(FRONTLINE_SLOTS);
    } else if (def.range <= 2) {
      u.boardPos = takeSlot(SECOND_ROW_SLOTS);
    } else {
      u.boardPos = takeSlot(BACKLINE_SLOTS);
    }
    u.benchSlot = null;
  }
}

/** 샌드박스 프리셋 또는 테스트용으로 공식 메타 덱 보드 즉시 생성 */
export function instantiateMetaCompPreset(
  comp: MetaCompDef,
  starOverride?: StarLevel,
): OwnedUnit[] {
  const itemsByUnit = new Map<string, string[]>();
  for (const ti of comp.targetItems) {
    if (!getItemDef(ti.item)) continue;
    const list = itemsByUnit.get(ti.unit) ?? [];
    if (list.length < 3 && !list.includes(ti.item)) {
      list.push(ti.item);
      itemsByUnit.set(ti.unit, list);
    }
  }

  const units: OwnedUnit[] = comp.endBoard.slice(0, 10).map((defId, idx) => {
    const def = getChampionDef(defId);
    const defaultStar: StarLevel =
      starOverride ??
      (comp.style.startsWith("reroll") && (def?.cost ?? 4) <= 3 && comp.carries.includes(defId)
        ? 3
        : (def?.cost ?? 4) >= 5
          ? 2
          : 2);
    return {
      uid: `preset_${comp.slug}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
      defId,
      star: defaultStar,
      items: [...(itemsByUnit.get(defId) ?? [])],
      boardPos: null,
      benchSlot: null,
    };
  });

  autoPositionBoardUnits(units, comp);
  return units;
}
