import React, { useMemo } from "react";
import { getMaxTeamSize, getXpRequired, useGameStore } from "@/store/gameStore";
import {
  getChampionDef,
  getStarScaledHpAd,
  getUnitSellValue,
  SHOP_ODDS_BY_LEVEL,
} from "@/game/champions";
import { getCraftedItemForComponents, getItemDef } from "@/game/items";
import { evaluateBoardTraits } from "@/game/traits";
import { BENCH_SLOTS } from "@/game/hex";
import type { UnitCost } from "@/game/types";

const COST_COLOR: Record<UnitCost, string> = {
  1: "#94a3b8",
  2: "#22c55e",
  3: "#38bdf8",
  4: "#c084fc",
  5: "#f59e0b",
  7: "#fde047",
};

export const BottomHud: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const phase = useGameStore((s) => s.phase);
  const galaxyId = useGameStore((s) => s.galaxyId);
  const players = useGameStore((s) => s.players);
  const humanPlayerId = useGameStore((s) => s.humanPlayerId);
  const shop = useGameStore((s) => s.shop);
  const shopLocked = useGameStore((s) => s.shopLocked);
  const combat = useGameStore((s) => s.combat);
  const selectedUnitUid = useGameStore((s) => s.selectedUnitUid);
  const selectedItemBenchIndex = useGameStore((s) => s.selectedItemBenchIndex);
  const sandboxAllyUnits = useGameStore((s) => s.sandboxAllyUnits);
  const sandboxEnemyUnits = useGameStore((s) => s.sandboxEnemyUnits);

  const buyShopSlot = useGameStore((s) => s.buyShopSlot);
  const rerollShop = useGameStore((s) => s.rerollShop);
  const toggleShopLock = useGameStore((s) => s.toggleShopLock);
  const buyXp = useGameStore((s) => s.buyXp);
  const sellUnit = useGameStore((s) => s.sellUnit);
  const moveUnitToBench = useGameStore((s) => s.moveUnitToBench);
  const quickToggleUnitBoardBench = useGameStore((s) => s.quickToggleUnitBoardBench);
  const selectUnit = useGameStore((s) => s.selectUnit);
  const selectItemBench = useGameStore((s) => s.selectItemBench);
  const equipItemOnUnit = useGameStore((s) => s.equipItemOnUnit);
  const combineBenchItems = useGameStore((s) => s.combineBenchItems);

  const human = useMemo(
    () => players.find((p) => p.id === humanPlayerId) ?? null,
    [players, humanPlayerId],
  );

  const activeTraitNamesEn = useMemo(() => {
    if (!human) return new Set<string>();
    const summaries = evaluateBoardTraits(human.units.filter((u) => u.boardPos !== null));
    return new Set(summaries.filter((t) => t.activeBreakpoint > 0).map((t) => t.nameEn));
  }, [human]);

  // 현재 선택된 기물 상세 정보 조회
  const inspectedUnit = useMemo(() => {
    if (!selectedUnitUid) return null;
    if (combat) {
      const cu = combat.units.find((u) => u.uid === selectedUnitUid);
      if (cu) {
        const def = getChampionDef(cu.defId);
        return def
          ? {
              uid: cu.uid,
              def,
              star: cu.star,
              items: cu.items,
              hp: `${cu.hp} / ${cu.maxHp}`,
              mana: `${Math.round(cu.mana)} / ${cu.maxMana}`,
              ad: cu.ad,
              ap: cu.ap,
              armor: cu.armor,
              mr: cu.mr,
              as: cu.attackSpeed,
              canSell: false,
            }
          : null;
      }
    }
    const poolList =
      mode === "sandbox"
        ? [...sandboxAllyUnits, ...sandboxEnemyUnits]
        : human?.units ?? [];
    const ou = poolList.find((u) => u.uid === selectedUnitUid);
    if (!ou) return null;
    const def = getChampionDef(ou.defId);
    if (!def) return null;
    const scaled = getStarScaledHpAd(def, ou.star);
    return {
      uid: ou.uid,
      def,
      star: ou.star,
      items: ou.items,
      hp: `${scaled.hp}`,
      mana: `${def.startMana} / ${def.maxMana}`,
      ad: scaled.ad,
      ap: 100,
      armor: def.armor,
      mr: def.mr,
      as: def.attackSpeed,
      canSell: mode === "tournament" && (phase === "planning" || ou.benchSlot !== null),
    };
  }, [selectedUnitUid, combat, mode, sandboxAllyUnits, sandboxEnemyUnits, human, phase]);

  // 샌드박스 모드에서는 하단에 간결한 선택 기물 인스펙터 바만 렌더링
  if (mode === "sandbox") {
    return (
      <footer
        className="tft-bottom"
        style={{
          height: 112,
          minHeight: 112,
          padding: "10px 16px",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
        }}
      >
        <div style={{ fontSize: 12.5, color: "#cbd5e1", lineHeight: 1.6 }}>
          <strong style={{ color: "#fde047" }}>🧪 샌드박스 전투 실험실 안내</strong>
          <div>
            • 우측 실험실 패널에서 <strong>세트 19 공식 메타 40덱</strong>을 아군/적군에 원클릭 로드하거나 94종 기물·아이템·유물·찬란한 템을 자유 배치하세요.
          </div>
          <div>
            • 전장 위 기물을 <strong>드래그</strong>하여 위치를 바꾸고, <strong>우클릭</strong>으로 즉시 제거할 수 있습니다.
          </div>
        </div>

        {inspectedUnit && (
          <div
            style={{
              minWidth: 420,
              padding: "8px 12px",
              borderRadius: 9,
              background: "rgba(15, 23, 42, 0.92)",
              border: `1.5px solid ${COST_COLOR[inspectedUnit.def.cost]}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <div>
              <div style={{ fontWeight: 900, fontSize: 13.5, color: "#fde68a" }}>
                {inspectedUnit.def.nameKo} {"★".repeat(inspectedUnit.star)}{" "}
                <span style={{ fontSize: 11, color: "#94a3b8" }}>
                  ({inspectedUnit.def.traitsKo.join(" · ")})
                </span>
              </div>
              <div style={{ fontSize: 11, color: "#cbd5e1", marginTop: 2 }}>
                스킬 [{inspectedUnit.def.skill.nameKo}]: {inspectedUnit.def.skill.descKo}
              </div>
            </div>
            <div style={{ textAlign: "right", fontSize: 11, color: "#94a3b8", whiteSpace: "nowrap" }}>
              <div>체력 {inspectedUnit.hp} · 마나 {inspectedUnit.mana}</div>
              <div>공격 {inspectedUnit.ad} · 방/마저 {inspectedUnit.armor}/{inspectedUnit.mr}</div>
            </div>
          </div>
        )}
      </footer>
    );
  }

  if (!human) return null;

  const xpReq = getXpRequired(human.level);
  const xpCost = galaxyId === "galaxy-cheaper-levels" ? 3 : 4;
  const maxTeam = getMaxTeamSize(human);
  const boardCount = human.units.filter((u) => u.boardPos !== null).length;
  const interest = Math.min(5, Math.floor(Math.max(0, human.gold) / 10));
  const odds = SHOP_ODDS_BY_LEVEL[human.level] ?? SHOP_ODDS_BY_LEVEL[1];
  const selectedBenchItemId =
    selectedItemBenchIndex !== null ? human.itemBench[selectedItemBenchIndex] : null;
  const selectedBenchItemDef = selectedBenchItemId ? getItemDef(selectedBenchItemId) : undefined;

  return (
    <footer className="tft-bottom">
      {/* 상단 스트립: 좌측 아이템 모루 랙 | 중앙 9칸 챔피언 대기석 | 우측 기물 인스펙터 */}
      <div className="bench-strip">
        {/* 아이템 대기석 */}
        <div className="item-rack">
          {human.itemBench.length === 0 ? (
            <span style={{ fontSize: 11, color: "#64748b", paddingLeft: 8 }}>
              보유 아이템 없음 (크립 구슬·초밥집에서 획득)
            </span>
          ) : (
            human.itemBench.map((itemId, idx) => {
              const def = getItemDef(itemId);
              if (!def) return null;
              const isSelected = selectedItemBenchIndex === idx;
              const combinableResult =
                selectedBenchItemId &&
                selectedItemBenchIndex !== idx &&
                selectedBenchItemDef?.category === "component" &&
                def.category === "component"
                  ? getCraftedItemForComponents(selectedBenchItemId, itemId)
                  : undefined;

              return (
                <div
                  key={`${itemId}_${idx}`}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("application/tft-item-index", String(idx));
                  }}
                  onClick={() => {
                    if (combinableResult && selectedItemBenchIndex !== null) {
                      combineBenchItems(selectedItemBenchIndex, idx);
                    } else {
                      selectItemBench(isSelected ? null : idx);
                    }
                  }}
                  className={`item-slot ${isSelected ? "item-slot-selected" : ""} ${
                    combinableResult ? "item-slot-combinable" : ""
                  }`}
                  style={{ borderColor: def.color }}
                  title={
                    combinableResult
                      ? `클릭 시 즉시 조합 → [${combinableResult.nameKo}] (${combinableResult.descKo})`
                      : `${def.nameKo}\n${def.descKo}\n(클릭 후 챔피언 클릭 또는 드래그하여 장착)`
                  }
                >
                  <span
                    style={{
                      width: 14,
                      height: 14,
                      borderRadius: 3,
                      background: def.color,
                      marginBottom: 2,
                    }}
                  />
                  <span style={{ color: "#f8fafc", textAlign: "center", lineHeight: 1.05 }}>
                    {def.shortTag}
                  </span>
                </div>
              );
            })
          )}
        </div>

        {/* 9칸 챔피언 대기석 */}
        <div className="unit-bench">
          {Array.from({ length: BENCH_SLOTS }).map((_, slotIdx) => {
            const unit = human.units.find((u) => u.benchSlot === slotIdx);
            const def = unit ? getChampionDef(unit.defId) : undefined;
            const isSelected = Boolean(unit && selectedUnitUid === unit.uid);

            return (
              <div
                key={slotIdx}
                className={`bench-cell ${unit ? "bench-cell-filled" : ""} ${
                  isSelected ? "bench-cell-selected" : ""
                }`}
                style={{
                  borderColor: def ? COST_COLOR[def.cost] : undefined,
                  background: def
                    ? `linear-gradient(180deg, rgba(19, 29, 51, 0.95), rgba(10, 15, 28, 0.95))`
                    : undefined,
                }}
                draggable={Boolean(unit)}
                onDragStart={(e) => {
                  if (unit) e.dataTransfer.setData("application/tft-unit", unit.uid);
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const draggedUid = e.dataTransfer.getData("application/tft-unit");
                  const draggedItemStr = e.dataTransfer.getData("application/tft-item-index");
                  if (draggedUid) {
                    moveUnitToBench(draggedUid, slotIdx);
                  } else if (draggedItemStr !== "" && unit) {
                    equipItemOnUnit(unit.uid, Number(draggedItemStr));
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  if (unit) sellUnit(unit.uid);
                }}
                onDoubleClick={() => {
                  if (unit) quickToggleUnitBoardBench(unit.uid);
                }}
                onClick={() => {
                  if (unit && selectedItemBenchIndex !== null) {
                    equipItemOnUnit(unit.uid, selectedItemBenchIndex);
                    return;
                  }
                  if (!unit && selectedUnitUid) {
                    moveUnitToBench(selectedUnitUid, slotIdx);
                    return;
                  }
                  selectUnit(unit ? (isSelected ? null : unit.uid) : null);
                }}
              >
                {unit && def ? (
                  <>
                    <div
                      style={{
                        fontSize: 9.5,
                        fontWeight: 900,
                        color: unit.star === 3 ? "#fde047" : unit.star === 2 ? "#e2e8f0" : "#d97706",
                      }}
                    >
                      {"★".repeat(unit.star)}
                    </div>
                    <div
                      style={{
                        fontSize: 11,
                        fontWeight: 800,
                        color: "#f8fafc",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        maxWidth: "100%",
                      }}
                    >
                      {def.nameKo}
                    </div>
                    {unit.items.length > 0 && (
                      <div style={{ display: "flex", gap: 2, marginTop: 2 }}>
                        {unit.items.map((iid, i) => (
                          <span
                            key={i}
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: 2,
                              background: getItemDef(iid)?.color ?? "#fbbf24",
                            }}
                          />
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <span style={{ fontSize: 10, color: "#334155" }}>{slotIdx + 1}</span>
                )}
              </div>
            );
          })}
        </div>

        {/* 우측 선택 아이템/기물 퀵 안내 또는 배치 인원 표시 */}
        <div
          style={{
            height: 60,
            padding: "6px 10px",
            borderRadius: 7,
            background: "rgba(11, 17, 30, 0.9)",
            border: "1px solid rgba(218, 173, 76, 0.3)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            fontSize: 11.5,
          }}
        >
          {selectedBenchItemDef ? (
            <>
              <div style={{ fontWeight: 800, color: "#38bdf8" }}>
                선택됨: [{selectedBenchItemDef.nameKo}]
              </div>
              <div style={{ fontSize: 10.5, color: "#cbd5e1", marginTop: 2 }}>
                장착할 챔피언 또는 조합할 다른 재료를 클릭하세요.
              </div>
            </>
          ) : (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 800 }}>
                <span style={{ color: "#fde68a" }}>
                  전장 배치: {boardCount} / {maxTeam}명
                </span>
                <span style={{ color: "#94a3b8", fontSize: 10.5 }}>단축키 D/F/E/W</span>
              </div>
              <div style={{ fontSize: 10.5, color: "#94a3b8", marginTop: 3 }}>
                기물 드래그·클릭 배치 | 더블클릭 승하차 | 우클릭 판매
              </div>
            </>
          )}
        </div>
      </div>

      {/* 하단 메인 상점 행 */}
      <div className="shop-bar">
        {/* 좌측 레벨/XP 구매 & 상점 새로고침 */}
        <div className="xp-reroll-col">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              fontSize: 12,
              fontWeight: 800,
              padding: "0 2px",
            }}
          >
            <span style={{ color: "#fde047" }}>레벨 {human.level}</span>
            <span style={{ color: "#94a3b8", fontSize: 11 }}>
              {human.level >= 10 ? "MAX" : `XP ${human.xp} / ${xpReq}`}
            </span>
          </div>

          <button
            className="shop-action-btn btn-xp"
            onClick={buyXp}
            disabled={human.level >= 10 || human.gold < xpCost}
          >
            <span>경험치 구매 (F)</span>
            <span style={{ color: "#fde047" }}>{xpCost}G</span>
          </button>

          <button
            className="shop-action-btn btn-reroll"
            onClick={rerollShop}
            disabled={human.freeRerolls <= 0 && human.gold < 2}
          >
            <span>새로고침 (D)</span>
            <span style={{ color: "#fef08a" }}>
              {human.freeRerolls > 0 ? `무료 (${human.freeRerolls})` : "2G"}
            </span>
          </button>
        </div>

        {/* 중앙 확률 바 + 골드/이자 + 5칸 상점 카드 */}
        <div className="shop-center-col">
          <div className="shop-meta-strip">
            <div style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 700 }}>
              <span style={{ color: "#94a3b8" }}>● {odds[0]}%</span>
              <span style={{ color: "#22c55e" }}>● {odds[1]}%</span>
              <span style={{ color: "#38bdf8" }}>● {odds[2]}%</span>
              <span style={{ color: "#c084fc" }}>● {odds[3]}%</span>
              <span style={{ color: "#f59e0b" }}>● {odds[4]}%</span>
              {odds[5] > 0 && <span style={{ color: "#fde047" }}>★7코 {odds[5]}%</span>}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              {human.heartsteelHearts > 0 && (
                <span style={{ color: "#fb7185", fontWeight: 800 }}>
                  ♥ {human.heartsteelHearts}/80
                </span>
              )}
              <span style={{ color: "#fde047", fontWeight: 900, fontSize: 13.5 }}>
                🪙 {human.gold} G{" "}
                <span style={{ fontSize: 11, color: "#94a3b8", fontWeight: 700 }}>
                  (이자 +{interest})
                </span>
              </span>
              <button
                className={`hex-btn ${shopLocked ? "hex-btn-active" : ""}`}
                style={{ padding: "2px 8px", fontSize: 11 }}
                onClick={toggleShopLock}
              >
                {shopLocked ? "🔒 잠김" : "🔓 잠금"}
              </button>
            </div>
          </div>

          <div className="shop-cards-grid">
            {Array.from({ length: 5 }).map((_, idx) => {
              const slot = shop[idx];
              const def = slot?.defId && !slot.purchased ? getChampionDef(slot.defId) : undefined;
              if (!def) {
                return <div key={idx} className="shop-card shop-card-empty" />;
              }

              const oneStarCount = human.units.filter(
                (u) => u.defId === def.id && u.star === 1,
              ).length;
              const twoStarCount = human.units.filter(
                (u) => u.defId === def.id && u.star === 2,
              ).length;
              const willThreeStar = twoStarCount >= 2 && oneStarCount >= 2;
              const willTwoStar = oneStarCount >= 2;
              const hasPair = oneStarCount === 1 || twoStarCount >= 1;
              const sharesActiveTrait = def.traitsEn.some((t) => activeTraitNamesEn.has(t));
              const canAfford = human.gold >= def.cost;

              return (
                <div
                  key={idx}
                  onClick={() => buyShopSlot(idx)}
                  className={`shop-card cost-border-${def.cost}`}
                  style={{
                    opacity: canAfford ? 1 : 0.58,
                    background: `linear-gradient(155deg, ${def.accentColor}28 0%, #10182b 65%, #0a0f1d 100%)`,
                  }}
                >
                  {/* 상단 페어/합성/시너지 배지 */}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                      {def.traitsKo.map((tk) => (
                        <span
                          key={tk}
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            color: "#e2e8f0",
                            background: "rgba(9, 13, 24, 0.72)",
                            padding: "1px 5px",
                            borderRadius: 4,
                            width: "fit-content",
                          }}
                        >
                          {tk}
                        </span>
                      ))}
                    </div>

                    {(willThreeStar || willTwoStar) && (
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 900,
                          padding: "2px 6px",
                          borderRadius: 99,
                          background: willThreeStar ? "#fde047" : "#38bdf8",
                          color: "#090d16",
                        }}
                      >
                        {willThreeStar ? "★★★ 합성!" : "★★ 합성!"}
                      </span>
                    )}
                    {!willTwoStar && hasPair && (
                      <span
                        style={{
                          fontSize: 9.5,
                          fontWeight: 800,
                          padding: "1px 5px",
                          borderRadius: 99,
                          background: "rgba(250, 204, 21, 0.22)",
                          border: "1px solid #fde047",
                          color: "#fde047",
                        }}
                      >
                        보유 중
                      </span>
                    )}
                    {!hasPair && sharesActiveTrait && (
                      <span
                        style={{
                          fontSize: 9.5,
                          fontWeight: 800,
                          padding: "1px 5px",
                          borderRadius: 99,
                          background: "rgba(74, 222, 128, 0.18)",
                          color: "#4ade80",
                        }}
                      >
                        시너지
                      </span>
                    )}
                  </div>

                  {/* 하단 이름 & 가격 */}
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      borderTop: "1px solid rgba(255,255,255,0.1)",
                      paddingTop: 4,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 12.5,
                        fontWeight: 900,
                        color: "#ffffff",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {def.nameKo}
                    </span>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 900,
                        color: COST_COLOR[def.cost],
                        marginLeft: 4,
                      }}
                    >
                      🪙{def.cost}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 우측 선택된 기물 상세 능력치 & 스킬 & 판매 카드 */}
        <div
          style={{
            borderRadius: 8,
            background: "rgba(13, 20, 36, 0.94)",
            border: "1px solid rgba(148, 163, 184, 0.24)",
            padding: "7px 10px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            fontSize: 11,
          }}
        >
          {inspectedUnit ? (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ fontWeight: 900, fontSize: 12.5, color: "#fde68a" }}>
                  {inspectedUnit.def.nameKo} {"★".repeat(inspectedUnit.star)}
                </div>
                {inspectedUnit.canSell && (
                  <button
                    className="hex-btn hex-btn-crimson"
                    style={{ padding: "2px 8px", fontSize: 10.5 }}
                    onClick={() => sellUnit(inspectedUnit.uid)}
                  >
                    판매 (E) +{getUnitSellValue(inspectedUnit.def.cost, inspectedUnit.star)}G
                  </button>
                )}
              </div>

              <div style={{ color: "#94a3b8", fontSize: 10.5 }}>
                체력 {inspectedUnit.hp} · 마나 {inspectedUnit.mana} · 사거리 {inspectedUnit.def.range}칸
                <br />
                공격 {inspectedUnit.ad} · 주문 {inspectedUnit.ap} · 방/마저 {inspectedUnit.armor}/{inspectedUnit.mr}
              </div>

              <div
                style={{
                  color: "#cbd5e1",
                  fontSize: 10.5,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
                title={`${inspectedUnit.def.skill.nameKo}: ${inspectedUnit.def.skill.descKo}`}
              >
                <strong style={{ color: "#38bdf8" }}>[{inspectedUnit.def.skill.nameKo}]</strong>{" "}
                {inspectedUnit.def.skill.descKo}
              </div>
            </>
          ) : (
            <div
              style={{
                height: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#64748b",
                textAlign: "center",
                lineHeight: 1.5,
              }}
            >
              전장 또는 대기석의 챔피언을 클릭하면
              <br />
              상세 능력치·스킬·판매 버튼이 표시됩니다.
            </div>
          )}
        </div>
      </div>
    </footer>
  );
};
