import React from "react";
import { COST_COLOR } from "@/components/common/theme";
import { getItemImageUrl, getUnitImageUrl, getUnitSplashUrl } from "@/game/assets";
import { getChampionDef } from "@/game/champions";
import { BENCH_SLOTS } from "@/game/hex";
import { getItemDef } from "@/game/items";
import { isShopClosed } from "@/game/match/augmentRules";
import { getMaxTeamSize, interestFor, MAX_LEVEL, usedTeamSlots, xpBuyCost } from "@/game/match/economy";
import { REROLL_COST } from "@/game/match/shop";
import type { PlayerState } from "@/game/types";
import { useGameStore } from "@/store/gameStore";
import { PendingBadges } from "./PendingBadges";
import { useInspectedUnit } from "./useInspectedUnit";

/** 휴대폰: 내 대기석, 아이템, 상점 */
export const PlayerHudMobile: React.FC<{ human: PlayerState }> = ({ human }) => {
  const galaxyId = useGameStore((s) => s.galaxyId);
  const shop = useGameStore((s) => s.shop);
  const selectedUnitUid = useGameStore((s) => s.selectedUnitUid);
  const selectedItemBenchIndex = useGameStore((s) => s.selectedItemBenchIndex);
  const buyShopSlot = useGameStore((s) => s.buyShopSlot);
  const rerollShop = useGameStore((s) => s.rerollShop);
  const buyXp = useGameStore((s) => s.buyXp);
  const sellUnit = useGameStore((s) => s.sellUnit);
  const moveUnitToBench = useGameStore((s) => s.moveUnitToBench);
  const selectUnit = useGameStore((s) => s.selectUnit);
  const selectItemBench = useGameStore((s) => s.selectItemBench);
  const equipItemOnUnit = useGameStore((s) => s.equipItemOnUnit);
  const combineBenchItems = useGameStore((s) => s.combineBenchItems);
  const inspectedUnit = useInspectedUnit(human);

  const xpCost = xpBuyCost(human, galaxyId);
  const canLevel = human.level < MAX_LEVEL && human.gold >= xpCost;
  const shopClosed = isShopClosed(human);
  const canReroll = !shopClosed && (human.freeRerolls > 0 || human.gold >= REROLL_COST);
  const maxTeam = getMaxTeamSize(human);
  const boardCount = usedTeamSlots(human);
  const interest = interestFor(human);
  const selectedBenchItemId = selectedItemBenchIndex !== null ? human.itemBench[selectedItemBenchIndex] : null;
  const selectedBenchItemDef = selectedBenchItemId ? getItemDef(selectedBenchItemId) : undefined;

  return (
    <footer className="tft-bottom tft-bottom-mobile">
      {/* 모바일 직접 플레이 모드: 가로 스크롤 대기석 + 아이템 */}
      <div style={{ display: "flex", gap: 6, alignItems: "center", overflowX: "auto" }}>
        <div style={{ display: "flex", gap: 3, flexShrink: 0 }}>
          {Array.from({ length: BENCH_SLOTS }).map((_, slotIdx) => {
            const unit = human.units.find((u) => u.benchSlot === slotIdx);
            const def = unit ? getChampionDef(unit.defId) : undefined;
            const isSelected = Boolean(unit && selectedUnitUid === unit.uid);
            return (
              <div
                key={slotIdx}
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
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 6,
                  position: "relative",
                  overflow: "hidden",
                  background: "rgba(15,23,42,0.85)",
                  border: isSelected
                    ? "2px solid #38bdf8"
                    : def
                      ? `1.5px solid ${COST_COLOR[def.cost]}`
                      : "1px dashed rgba(148,163,184,0.28)",
                }}
              >
                {unit && def && (
                  <>
                    <img
                      src={getUnitImageUrl(def.id)}
                      alt={def.nameKo}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                    <span
                      style={{
                        position: "absolute",
                        left: 2,
                        top: 0,
                        fontSize: 8.5,
                        fontWeight: 900,
                        color: "#fde047",
                        textShadow: "0 1px 2px #000",
                      }}
                    >
                      {"★".repeat(unit.star)}
                    </span>
                  </>
                )}
              </div>
            );
          })}
        </div>

        {human.itemBench.map((itemId, idx) => {
          const def = getItemDef(itemId);
          if (!def) return null;
          const isSelected = selectedItemBenchIndex === idx;
          return (
            <div
              key={`${itemId}_${idx}`}
              onClick={() => {
                if (
                  selectedBenchItemId &&
                  selectedItemBenchIndex !== null &&
                  selectedItemBenchIndex !== idx &&
                  selectedBenchItemDef?.category === "component" &&
                  def.category === "component"
                ) {
                  combineBenchItems(selectedItemBenchIndex, idx);
                } else {
                  selectItemBench(isSelected ? null : idx);
                }
              }}
              style={{
                width: 34,
                height: 34,
                minWidth: 34,
                borderRadius: 6,
                border: isSelected ? "2px solid #38bdf8" : `1.5px solid ${def.color}`,
                background: "#131d33",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <img
                src={getItemImageUrl(def.id)}
                alt={def.nameKo}
                style={{ width: 26, height: 26, borderRadius: 4 }}
              />
            </div>
          );
        })}
      </div>

      {human.pendingChoices.length + human.pendingUnits.length > 0 && (
        <div style={{ display: "flex", gap: 6, alignItems: "center", overflowX: "auto" }}>
          <PendingBadges human={human} />
        </div>
      )}

      {/* 모바일 경제 & 액션 버튼 행 */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 5 }}>
        <div style={{ display: "flex", gap: 5, alignItems: "center" }}>
          <button
            className="hex-btn hex-btn-cyan"
            style={{ padding: "5px 9px", fontSize: 11 }}
            onClick={buyXp}
            disabled={!canLevel}
          >
            +XP ({xpCost}G) · Lv.{human.level}
          </button>
          <button
            className="hex-btn hex-btn-gold"
            style={{ padding: "5px 9px", fontSize: 11 }}
            onClick={rerollShop}
            disabled={!canReroll}
          >
            🔄 리롤 ({human.freeRerolls > 0 ? "무료" : "2G"})
          </button>
          {inspectedUnit?.canSell && (
            <button
              className="hex-btn hex-btn-crimson"
              style={{ padding: "5px 8px", fontSize: 10.5 }}
              onClick={() => sellUnit(inspectedUnit.uid)}
            >
              판매 +{inspectedUnit.sellGold}G
            </button>
          )}
        </div>
        <span style={{ fontSize: 12, fontWeight: 900, color: "#fde047" }}>
          🪙 {human.gold}G (+{interest}) · {boardCount}/{maxTeam}명
        </span>
      </div>

      {/* 모바일 5칸 터치 상점 카드 */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(5, minmax(64px, 1fr))",
          gap: 5,
          height: 58,
          overflowX: "auto",
        }}
      >
        {Array.from({ length: 5 }).map((_, idx) => {
          const slot = shop[idx];
          const def = slot?.defId && !slot.purchased ? getChampionDef(slot.defId) : undefined;
          if (!def) return <div key={idx} className="shop-card shop-card-empty" />;
          const canAfford = human.gold >= def.cost;
          return (
            <div
              key={idx}
              onClick={() => buyShopSlot(idx)}
              className={`shop-card cost-border-${def.cost}`}
              style={{ opacity: canAfford ? 1 : 0.5, padding: 0 }}
            >
              <img
                src={getUnitSplashUrl(def.id)}
                alt={def.nameKo}
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                }}
              />
              <div
                style={{
                  position: "relative",
                  zIndex: 2,
                  height: "100%",
                  padding: "3px 5px",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  background: "linear-gradient(180deg, rgba(6,10,20,0.45), rgba(6,10,20,0.9))",
                }}
              >
                <span style={{ fontSize: 9, color: COST_COLOR[def.cost], fontWeight: 900 }}>
                  🪙{def.cost}
                </span>
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 900,
                    color: "#fff",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {def.nameKo}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </footer>
  );
};
