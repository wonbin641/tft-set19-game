import React, { useState } from "react";
import type { RecordedAugmentInfo, RecordedItemInfo, RecordedTraitInfo, RecordedUnitInfo } from "@/ai/learningLeague";
import { getChampionDef } from "@/game/champions";
import { getItemDef } from "@/game/items";
import {
  getAugmentImageUrl,
  getItemImageUrl,
  getTraitImageUrl,
  getUnitImageUrl,
} from "@/game/assets";
import type { OwnedUnit, UnitCost } from "@/game/types";

export const UNIT_COST_COLOR: Record<UnitCost, string> = {
  1: "#94a3b8",
  2: "#22c55e",
  3: "#38bdf8",
  4: "#c084fc",
  5: "#f59e0b",
  7: "#fde047",
};

export function ownedUnitsToRecorded(units: OwnedUnit[]): RecordedUnitInfo[] {
  return units
    .map((u) => {
      const def = getChampionDef(u.defId);
      return {
        unitId: u.defId,
        nameKo: def?.nameKo ?? u.defId,
        cost: (def?.cost ?? 1) as UnitCost,
        star: u.star,
        traitsKo: def?.traitsKo ? [...def.traitsKo] : [],
        boardPos: u.boardPos ? { ...u.boardPos } : null,
        items: u.items.map((iid) => {
          const iDef = getItemDef(iid);
          return {
            itemId: iid,
            nameKo: iDef?.nameKo ?? iid,
            category: iDef?.category ?? "item",
          };
        }),
      };
    })
    .sort(
      (a, b) =>
        b.items.length * 18 +
        b.star * 15 +
        b.cost * 4 -
        (a.items.length * 18 + a.star * 15 + a.cost * 4),
    );
}

interface ChampionLoadoutStripProps {
  units: RecordedUnitInfo[];
  unequippedItems?: RecordedItemInfo[];
  activeTraits?: RecordedTraitInfo[];
  augments?: RecordedAugmentInfo[];
  showItemNames?: boolean;
  size?: "sm" | "md" | "lg";
  onSelectUnitId?: (unitId: string, index: number) => void;
}

export const ChampionLoadoutStrip: React.FC<ChampionLoadoutStripProps> = ({
  units,
  unequippedItems = [],
  activeTraits = [],
  augments = [],
  showItemNames = true,
  size = "md",
  onSelectUnitId,
}) => {
  const [focusedIdx, setFocusedIdx] = useState<number | null>(null);

  const portraitPx = size === "lg" ? 48 : size === "md" ? 42 : 34;
  const itemPx = size === "lg" ? 21 : size === "md" ? 18 : 15;
  const focusedUnit = focusedIdx !== null ? units[focusedIdx] ?? null : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {/* 활성 시너지 & 선택 증강 배지 행 */}
      {(activeTraits.length > 0 || augments.length > 0) && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4, alignItems: "center" }}>
          {activeTraits.map((tr) => {
            const tIcon = getTraitImageUrl(tr.traitId);
            return (
              <span
                key={tr.traitId}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 3,
                  padding: "1px 6px",
                  borderRadius: 5,
                  fontSize: 10.5,
                  fontWeight: 800,
                  background:
                    tr.tier === "prismatic"
                      ? "rgba(232,121,249,0.25)"
                      : tr.tier === "gold"
                        ? "rgba(250,204,21,0.22)"
                        : "rgba(30,41,59,0.9)",
                  border:
                    tr.tier === "prismatic"
                      ? "1px solid #e879f9"
                      : tr.tier === "gold"
                        ? "1px solid #fbbf24"
                        : "1px solid rgba(148,163,184,0.35)",
                  color: "#f8fafc",
                }}
              >
                {tIcon && <img src={tIcon} alt="" style={{ width: 12, height: 12 }} />}
                {tr.nameKo} {tr.count}
              </span>
            );
          })}

          {augments.map((aug) => (
            <span
              key={aug.augmentId}
              title={aug.descKo}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                padding: "1px 6px",
                borderRadius: 5,
                fontSize: 10.5,
                fontWeight: 800,
                background: "rgba(88, 28, 135, 0.36)",
                border: "1px solid rgba(192, 132, 252, 0.55)",
                color: "#f3e8ff",
              }}
            >
              <img
                src={getAugmentImageUrl(aug.augmentId)}
                alt=""
                style={{ width: 14, height: 14, borderRadius: 3 }}
              />
              ✦ {aug.nameKo}
            </span>
          ))}
        </div>
      )}

      {/* 챔피언 초상화 + 별 등급 + 한글 이름 + 장착 아이템 아이콘/한글명 카드 리스트 */}
      {units.length === 0 ? (
        <div style={{ fontSize: 11, color: "#64748b" }}>기록된 전장 배치 기물이 없습니다.</div>
      ) : (
        <div style={{ display: "flex", flexWrap: "wrap", gap: size === "sm" ? 5 : 7 }}>
          {units.map((u, idx) => {
            const borderCol = UNIT_COST_COLOR[u.cost] ?? "#94a3b8";
            const isFocused = focusedIdx === idx;
            return (
              <div
                key={`${u.unitId}_${idx}`}
                onClick={() => {
                  setFocusedIdx(isFocused ? null : idx);
                  onSelectUnitId?.(u.unitId, idx);
                }}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  padding: size === "sm" ? "3px 4px" : "5px 6px",
                  borderRadius: 8,
                  background: isFocused
                    ? "rgba(14, 116, 144, 0.36)"
                    : "rgba(11, 17, 31, 0.92)",
                  border: isFocused
                    ? "1.5px solid #38bdf8"
                    : `1px solid ${u.items.length > 0 ? borderCol : "rgba(148,163,184,0.26)"}`,
                  minWidth: showItemNames ? 72 : portraitPx + 10,
                  maxWidth: showItemNames ? 116 : undefined,
                  cursor: "pointer",
                  gap: 2,
                }}
                title={`${u.nameKo} ${"★".repeat(u.star)} (${u.cost}코스트)\n장착 아이템: ${
                  u.items.length > 0 ? u.items.map((i) => i.nameKo).join(", ") : "없음"
                }`}
              >
                {/* 별 등급 */}
                <span
                  style={{
                    fontSize: size === "sm" ? 9.5 : 10.5,
                    fontWeight: 900,
                    lineHeight: 1,
                    color:
                      u.star === 3 ? "#fde047" : u.star === 2 ? "#e2e8f0" : "#f59e0b",
                    textShadow: "0 1px 3px #000",
                  }}
                >
                  {"★".repeat(u.star)}
                </span>

                {/* 초상화 */}
                <div style={{ position: "relative", width: portraitPx, height: portraitPx }}>
                  <img
                    src={getUnitImageUrl(u.unitId)}
                    alt={u.nameKo}
                    style={{
                      width: portraitPx,
                      height: portraitPx,
                      borderRadius: 7,
                      objectFit: "cover",
                      border: `2px solid ${borderCol}`,
                      display: "block",
                    }}
                  />
                  <span
                    style={{
                      position: "absolute",
                      right: -2,
                      bottom: -2,
                      fontSize: 8.5,
                      fontWeight: 900,
                      padding: "0 3px",
                      borderRadius: 3,
                      background: "#090d16",
                      color: borderCol,
                      border: `1px solid ${borderCol}`,
                    }}
                  >
                    {u.cost}코
                  </span>
                </div>

                {/* 챔피언 한글 이름 */}
                <span
                  style={{
                    fontSize: size === "sm" ? 10 : 11,
                    fontWeight: 900,
                    color: "#f8fafc",
                    maxWidth: "100%",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    marginTop: 1,
                  }}
                >
                  {u.nameKo}
                </span>

                {/* 장착 아이템 아이콘 행 */}
                {u.items.length > 0 && (
                  <div style={{ display: "flex", gap: 2, marginTop: 1 }}>
                    {u.items.map((it, iIdx) => {
                      const iDef = getItemDef(it.itemId);
                      return (
                        <img
                          key={`${it.itemId}_${iIdx}`}
                          src={getItemImageUrl(it.itemId)}
                          alt={it.nameKo}
                          title={`${it.nameKo}${iDef ? `\n${iDef.descKo}` : ""}`}
                          style={{
                            width: itemPx,
                            height: itemPx,
                            borderRadius: 4,
                            objectFit: "cover",
                            background: "#090d16",
                            border: `1.5px solid ${iDef?.color ?? "#fde047"}`,
                          }}
                        />
                      );
                    })}
                  </div>
                )}

                {/* 장착 아이템 한글 이름 명시 */}
                {showItemNames && u.items.length > 0 && (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      width: "100%",
                      marginTop: 1,
                    }}
                  >
                    {u.items.map((it, iIdx) => (
                      <span
                        key={`lbl_${it.itemId}_${iIdx}`}
                        style={{
                          fontSize: 9,
                          fontWeight: 700,
                          color: "#fde68a",
                          maxWidth: "100%",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          lineHeight: 1.18,
                        }}
                      >
                        {it.nameKo}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 미장착 보유 아이템 표시 */}
      {unequippedItems.length > 0 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 4,
            fontSize: 10.5,
            color: "#94a3b8",
          }}
        >
          <span style={{ fontWeight: 800 }}>보유(미장착) 아이템:</span>
          {unequippedItems.map((it, idx) => (
            <span
              key={`${it.itemId}_${idx}`}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 3,
                padding: "1px 5px",
                borderRadius: 4,
                background: "rgba(15, 23, 42, 0.9)",
                border: "1px solid rgba(148,163,184,0.28)",
                color: "#e2e8f0",
              }}
            >
              <img
                src={getItemImageUrl(it.itemId)}
                alt={it.nameKo}
                style={{ width: 14, height: 14, borderRadius: 3 }}
              />
              {it.nameKo}
            </span>
          ))}
        </div>
      )}

      {/* 클릭/탭한 챔피언 & 아이템 효과 상세 설명 박스 (모바일 터치 완벽 대응!) */}
      {focusedUnit && (
        <div
          style={{
            padding: "8px 10px",
            borderRadius: 8,
            background: "rgba(7, 12, 24, 0.96)",
            border: `1.5px solid ${UNIT_COST_COLOR[focusedUnit.cost] ?? "#38bdf8"}`,
            fontSize: 11.5,
            display: "flex",
            flexDirection: "column",
            gap: 5,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ fontWeight: 900, color: "#fde047" }}>
              {focusedUnit.nameKo} {"★".repeat(focusedUnit.star)} ({focusedUnit.cost}코스트 ·{" "}
              {focusedUnit.traitsKo.join(" / ")})
            </div>
            <button
              className="hex-btn"
              style={{ padding: "1px 6px", fontSize: 10 }}
              onClick={() => setFocusedIdx(null)}
            >
              닫기
            </button>
          </div>
          {getChampionDef(focusedUnit.unitId) && (
            <div style={{ color: "#cbd5e1", fontSize: 11 }}>
              <strong style={{ color: "#38bdf8" }}>
                스킬 [{getChampionDef(focusedUnit.unitId)!.skill.nameKo}]:
              </strong>{" "}
              {getChampionDef(focusedUnit.unitId)!.skill.descKo}
            </div>
          )}
          {focusedUnit.items.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {focusedUnit.items.map((it, i) => {
                const iDef = getItemDef(it.itemId);
                return (
                  <div
                    key={i}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 7,
                      padding: "4px 6px",
                      borderRadius: 6,
                      background: "rgba(15, 23, 42, 0.85)",
                    }}
                  >
                    <img
                      src={getItemImageUrl(it.itemId)}
                      alt={it.nameKo}
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: 5,
                        border: `1.5px solid ${iDef?.color ?? "#fde047"}`,
                      }}
                    />
                    <div>
                      <div style={{ fontWeight: 800, color: "#fde68a", fontSize: 11.5 }}>
                        {it.nameKo}
                      </div>
                      {iDef && (
                        <div style={{ fontSize: 10.5, color: "#94a3b8" }}>{iDef.descKo}</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ fontSize: 11, color: "#64748b" }}>장착된 아이템이 없습니다.</div>
          )}
        </div>
      )}
    </div>
  );
};
