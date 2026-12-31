import React, { useMemo } from "react";
import {
  getMaxTeamSize,
  getPlayerMaxInterest,
  getXpRequired,
  useGameStore,
} from "@/store/gameStore";
import {
  getChampionDef,
  getStarScaledHpAd,
  getUnitSellValue,
  SHOP_ODDS_BY_LEVEL,
} from "@/game/champions";
import { getCraftedItemForComponents, getItemDef } from "@/game/items";
import {
  getItemImageUrl,
  getTraitImageUrl,
  getUnitImageUrl,
  getUnitSplashUrl,
} from "@/game/assets";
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
              critChance: cu.critChance,
              critDamage: cu.critDamage,
              roleKo: def.officialRoleKo ?? def.role,
              canSell: false,
            }
          : null;
      }
    }
    const poolList =
      mode === "sandbox" ? [...sandboxAllyUnits, ...sandboxEnemyUnits] : human?.units ?? [];
    const ou = poolList.find((u) => u.uid === selectedUnitUid);
    if (!ou) return null;
    const def = getChampionDef(ou.defId);
    if (!def) return null;
    const scaled = getStarScaledHpAd(def, ou.star);
    let itemCrit = def.critChance ?? 25;
    let itemCritDmg = def.critDamage ?? 140;
    let itemAdPct = 0;
    let itemAp = 100;
    let itemArmor = def.armor;
    let itemMr = def.mr;
    let itemAsPct = 0;
    let itemFlatHp = 0;
    let itemHpPct = 0;
    for (const iid of ou.items) {
      const iDef = getItemDef(iid);
      if (!iDef) continue;
      itemCrit += iDef.stats.critChance ?? 0;
      itemCritDmg += iDef.stats.critDamage ?? 0;
      itemAdPct += iDef.stats.adPct ?? 0;
      itemAp += iDef.stats.ap ?? 0;
      itemArmor += iDef.stats.armor ?? 0;
      itemMr += iDef.stats.mr ?? 0;
      itemAsPct += iDef.stats.attackSpeedPct ?? 0;
      itemFlatHp += iDef.stats.hp ?? 0;
      itemHpPct += iDef.stats.hpPct ?? 0;
    }
    if (itemCrit > 100) {
      itemCritDmg += Math.round((itemCrit - 100) * 0.5);
      itemCrit = 100;
    }
    const finalHp = Math.round((scaled.hp + itemFlatHp) * (1 + itemHpPct / 100));
    const finalAd = Math.round(scaled.ad * (1 + itemAdPct / 100));
    const finalAs = Number((def.attackSpeed * (1 + itemAsPct / 100)).toFixed(2));

    return {
      uid: ou.uid,
      def,
      star: ou.star,
      items: ou.items,
      hp: `${finalHp}`,
      mana: `${def.startMana} / ${def.maxMana}`,
      ad: finalAd,
      ap: itemAp,
      armor: itemArmor,
      mr: itemMr,
      as: finalAs,
      critChance: itemCrit,
      critDamage: itemCritDmg,
      roleKo: def.officialRoleKo ?? def.role,
      canSell: mode === "tournament" && (phase === "planning" || ou.benchSlot !== null),
    };
  }, [selectedUnitUid, combat, mode, sandboxAllyUnits, sandboxEnemyUnits, human, phase]);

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
              minWidth: 450,
              padding: "8px 12px",
              borderRadius: 9,
              background: "rgba(15, 23, 42, 0.92)",
              border: `1.5px solid ${COST_COLOR[inspectedUnit.def.cost]}`,
              display: "flex",
              alignItems: "center",
              gap: 12,
            }}
          >
            <img
              src={getUnitImageUrl(inspectedUnit.def.id)}
              alt={inspectedUnit.def.nameKo}
              style={{
                width: 48,
                height: 48,
                borderRadius: 8,
                objectFit: "cover",
                border: `2px solid ${COST_COLOR[inspectedUnit.def.cost]}`,
              }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 900, fontSize: 13.5, color: "#fde68a" }}>
                {inspectedUnit.def.nameKo} {"★".repeat(inspectedUnit.star)}{" "}
                <span style={{ fontSize: 11, color: "#94a3b8" }}>
                  ({inspectedUnit.def.traitsKo.join(" · ")})
                </span>
              </div>
              <div
                style={{
                  fontSize: 11,
                  color: "#cbd5e1",
                  marginTop: 2,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                스킬 [{inspectedUnit.def.skill.nameKo}]: {inspectedUnit.def.skill.descKo}
              </div>
              {inspectedUnit.items.length > 0 && (
                <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
                  {inspectedUnit.items.map((iid, i) => (
                    <img
                      key={i}
                      src={getItemImageUrl(iid)}
                      alt=""
                      title={getItemDef(iid)?.nameKo}
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: 4,
                        border: "1px solid rgba(255,255,255,0.4)",
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
            <div style={{ textAlign: "right", fontSize: 10.5, color: "#94a3b8", whiteSpace: "nowrap" }}>
              <div style={{ color: "#38bdf8", fontWeight: 700 }}>{inspectedUnit.roleKo}</div>
              <div>
                HP {inspectedUnit.hp} · 마나 {inspectedUnit.mana} · 공속 {inspectedUnit.as}
              </div>
              <div>
                AD {inspectedUnit.ad} · 방/마저 {inspectedUnit.armor}/{inspectedUnit.mr} · 치명{" "}
                <strong style={{ color: "#fde047" }}>
                  {inspectedUnit.critChance}%/{inspectedUnit.critDamage}%
                </strong>
              </div>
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
  const interest = Math.min(getPlayerMaxInterest(human), Math.floor(Math.max(0, human.gold) / 10));
  const odds = SHOP_ODDS_BY_LEVEL[human.level] ?? SHOP_ODDS_BY_LEVEL[1];
  const selectedBenchItemId =
    selectedItemBenchIndex !== null ? human.itemBench[selectedItemBenchIndex] : null;
  const selectedBenchItemDef = selectedBenchItemId ? getItemDef(selectedBenchItemId) : undefined;

  return (
    <footer className="tft-bottom">
      {/* 상단 스트립: 좌측 실제 아이템 아이콘 랙 | 중앙 9칸 초상화 대기석 | 우측 상태 바 */}
      <div className="bench-strip">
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
                  <img
                    src={getItemImageUrl(def.id)}
                    alt={def.nameKo}
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 4,
                      objectFit: "cover",
                      marginBottom: 1,
                    }}
                  />
                  <span
                    style={{
                      color: "#f8fafc",
                      fontSize: 9.5,
                      textAlign: "center",
                      lineHeight: 1.05,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      maxWidth: "100%",
                    }}
                  >
                    {def.shortTag}
                  </span>
                </div>
              );
            })
          )}
        </div>

        {/* 9칸 챔피언 대기석 (실제 초상화 + 장착 아이템 아이콘) */}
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
                  overflow: "hidden",
                  padding: 0,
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
                    <img
                      src={getUnitImageUrl(def.id)}
                      alt={def.nameKo}
                      style={{
                        position: "absolute",
                        inset: 0,
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        opacity: 0.78,
                      }}
                    />
                    <div
                      style={{
                        position: "absolute",
                        inset: 0,
                        background:
                          "linear-gradient(180deg, rgba(6,10,20,0.45) 0%, rgba(6,10,20,0.15) 45%, rgba(6,10,20,0.92) 100%)",
                      }}
                    />
                    <div
                      style={{
                        position: "relative",
                        zIndex: 2,
                        width: "100%",
                        height: "100%",
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "2px 3px",
                      }}
                    >
                      <div
                        style={{
                          width: "100%",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <span
                          style={{
                            fontSize: 9.5,
                            fontWeight: 900,
                            color:
                              unit.star === 3
                                ? "#fde047"
                                : unit.star === 2
                                  ? "#e2e8f0"
                                  : "#f59e0b",
                            textShadow: "0 1px 3px #000",
                          }}
                        >
                          {"★".repeat(unit.star)}
                        </span>
                        {unit.items.length > 0 && (
                          <div style={{ display: "flex", gap: 1 }}>
                            {unit.items.map((iid, i) => (
                              <img
                                key={i}
                                src={getItemImageUrl(iid)}
                                alt=""
                                style={{
                                  width: 12,
                                  height: 12,
                                  borderRadius: 2,
                                  border: "1px solid rgba(255,255,255,0.6)",
                                }}
                              />
                            ))}
                          </div>
                        )}
                      </div>

                      <div
                        style={{
                          fontSize: 10.5,
                          fontWeight: 800,
                          color: "#ffffff",
                          textShadow: "0 1px 3px #000",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          maxWidth: "100%",
                        }}
                      >
                        {def.nameKo}
                      </div>
                    </div>
                  </>
                ) : (
                  <span style={{ fontSize: 10, color: "#334155" }}>{slotIdx + 1}</span>
                )}
              </div>
            );
          })}
        </div>

        <div
          style={{
            height: 60,
            padding: "6px 10px",
            borderRadius: 7,
            background: "rgba(11, 17, 30, 0.9)",
            border: "1px solid rgba(218, 173, 76, 0.3)",
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 11.5,
          }}
        >
          {selectedBenchItemDef ? (
            <>
              <img
                src={getItemImageUrl(selectedBenchItemDef.id)}
                alt={selectedBenchItemDef.nameKo}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 6,
                  border: `1.5px solid ${selectedBenchItemDef.color}`,
                }}
              />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, color: "#38bdf8" }}>
                  [{selectedBenchItemDef.nameKo}] 선택됨
                </div>
                <div style={{ fontSize: 10.5, color: "#cbd5e1", marginTop: 1 }}>
                  장착할 기물 또는 조합 재료를 클릭하세요.
                </div>
              </div>
            </>
          ) : (
            <div style={{ width: "100%" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 800 }}>
                <span style={{ color: "#fde68a" }}>
                  전장 배치: {boardCount} / {maxTeam}명
                </span>
                <span style={{ color: "#94a3b8", fontSize: 10.5 }}>단축키 D/F/E/W</span>
              </div>
              <div style={{ fontSize: 10.5, color: "#94a3b8", marginTop: 3 }}>
                기물 드래그·클릭 배치 | 더블클릭 승하차 | 우클릭 판매
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 하단 메인 상점 행 */}
      <div className="shop-bar">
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

          {/* 실제 TFT 초상화 아트워크가 꽉 차는 5칸 상점 카드 */}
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
                    opacity: canAfford ? 1 : 0.56,
                    padding: 0,
                  }}
                >
                  {/* 배경 Riot 공식 16.24.1 세트 19 와이드 스플래시 카드 */}
                  <img
                    src={getUnitSplashUrl(def.id)}
                    alt={def.nameKo}
                    style={{
                      position: "absolute",
                      inset: 0,
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      objectPosition: "center 18%",
                    }}
                  />
                  {/* 가독성 그라데이션 오버레이 */}
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      background:
                        "linear-gradient(95deg, rgba(8,12,24,0.88) 0%, rgba(8,12,24,0.42) 52%, rgba(8,12,24,0.08) 100%), linear-gradient(180deg, rgba(8,12,22,0.04) 52%, rgba(5,8,16,0.92) 100%)",
                    }}
                  />

                  <div
                    style={{
                      position: "relative",
                      zIndex: 2,
                      height: "100%",
                      padding: "5px 7px",
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                      }}
                    >
                      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                        {def.traitsKo.map((tk, tIdx) => {
                          const tIcon = getTraitImageUrl(def.traitsEn[tIdx]);
                          return (
                            <span
                              key={tk}
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 3,
                                fontSize: 9.5,
                                fontWeight: 700,
                                color: "#f1f5f9",
                                background: "rgba(6, 10, 20, 0.78)",
                                padding: "1px 5px",
                                borderRadius: 4,
                                width: "fit-content",
                              }}
                            >
                              {tIcon && (
                                <img
                                  src={tIcon}
                                  alt=""
                                  style={{ width: 10, height: 10, opacity: 0.9 }}
                                />
                              )}
                              {tk}
                            </span>
                          );
                        })}
                      </div>

                      {(willThreeStar || willTwoStar) && (
                        <span
                          style={{
                            fontSize: 9.5,
                            fontWeight: 900,
                            padding: "2px 6px",
                            borderRadius: 99,
                            background: willThreeStar ? "#fde047" : "#38bdf8",
                            color: "#090d16",
                            boxShadow: "0 2px 6px rgba(0,0,0,0.6)",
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
                            background: "rgba(15, 23, 42, 0.88)",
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
                            background: "rgba(15, 23, 42, 0.88)",
                            border: "1px solid #4ade80",
                            color: "#4ade80",
                          }}
                        >
                          시너지
                        </span>
                      )}
                    </div>

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <span
                        style={{
                          fontSize: 12.5,
                          fontWeight: 900,
                          color: "#ffffff",
                          textShadow: "0 1px 4px #000",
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
                          textShadow: "0 1px 4px #000",
                          marginLeft: 4,
                        }}
                      >
                        🪙{def.cost}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 우측 선택된 기물 상세 초상화 & 장착 아이템 & 판매 인스펙터 */}
        <div
          style={{
            borderRadius: 8,
            background: "rgba(13, 20, 36, 0.94)",
            border: "1px solid rgba(148, 163, 184, 0.24)",
            padding: "6px 9px",
            display: "flex",
            alignItems: "center",
            gap: 9,
            fontSize: 11,
          }}
        >
          {inspectedUnit ? (
            <>
              <img
                src={getUnitImageUrl(inspectedUnit.def.id)}
                alt={inspectedUnit.def.nameKo}
                style={{
                  width: 54,
                  height: 54,
                  minWidth: 54,
                  borderRadius: 8,
                  objectFit: "cover",
                  border: `2px solid ${COST_COLOR[inspectedUnit.def.cost]}`,
                }}
              />
              <div
                style={{
                  flex: 1,
                  minWidth: 0,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: 3,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div
                    style={{
                      fontWeight: 900,
                      fontSize: 12,
                      color: "#fde68a",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {inspectedUnit.def.nameKo} {"★".repeat(inspectedUnit.star)}
                  </div>
                  {inspectedUnit.canSell && (
                    <button
                      className="hex-btn hex-btn-crimson"
                      style={{ padding: "2px 7px", fontSize: 10 }}
                      onClick={() => sellUnit(inspectedUnit.uid)}
                    >
                      판매 +{getUnitSellValue(inspectedUnit.def.cost, inspectedUnit.star)}G
                    </button>
                  )}
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
                  <span style={{ color: "#cbd5e1", fontSize: 9.8 }}>
                    HP {inspectedUnit.hp} · AD {inspectedUnit.ad} · AP {inspectedUnit.ap} · 공속{" "}
                    {inspectedUnit.as}
                  </span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                  <span style={{ color: "#94a3b8", fontSize: 9.8 }}>
                    방/마 {inspectedUnit.armor}/{inspectedUnit.mr} · 마나 {inspectedUnit.mana} · 치명{" "}
                    <strong style={{ color: "#fde047" }}>
                      {inspectedUnit.critChance}%/{inspectedUnit.critDamage}%
                    </strong>
                  </span>
                  {inspectedUnit.items.length > 0 && (
                    <div style={{ display: "flex", gap: 2, marginLeft: "auto" }}>
                      {inspectedUnit.items.map((iid, i) => (
                        <img
                          key={i}
                          src={getItemImageUrl(iid)}
                          alt=""
                          title={getItemDef(iid)?.nameKo}
                          style={{
                            width: 15,
                            height: 15,
                            borderRadius: 3,
                            border: "1px solid rgba(255,255,255,0.45)",
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>

                <div
                  style={{
                    color: "#cbd5e1",
                    fontSize: 10,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                  title={`${inspectedUnit.def.skill.nameKo}: ${inspectedUnit.def.skill.descKo}`}
                >
                  <strong style={{ color: "#38bdf8" }}>[{inspectedUnit.def.skill.nameKo}]</strong>{" "}
                  {inspectedUnit.def.skill.descKo}
                </div>
              </div>
            </>
          ) : (
            <div
              style={{
                width: "100%",
                height: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#64748b",
                textAlign: "center",
                lineHeight: 1.45,
              }}
            >
              전장 또는 대기석의 챔피언을 클릭하면
              <br />
              초상화·능력치·스킬·판매 버튼이 표시됩니다.
            </div>
          )}
        </div>
      </div>
    </footer>
  );
};
