import React, { useMemo, useState } from "react";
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
import { loadLeagueDb } from "@/ai/learningLeague";
import { useMobileViewport } from "@/hooks/useMobileViewport";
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
  const { isMobile } = useMobileViewport();
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [spectateRackMode, setSpectateRackMode] = useState<"board" | "bench">("board");
  const mode = useGameStore((s) => s.mode);
  const cameraView = useGameStore((s) => s.cameraView);
  const phase = useGameStore((s) => s.phase);
  const galaxyId = useGameStore((s) => s.galaxyId);
  const players = useGameStore((s) => s.players);
  const humanPlayerId = useGameStore((s) => s.humanPlayerId);
  const scoutingPlayerId = useGameStore((s) => s.scoutingPlayerId);
  const leagueRevision = useGameStore((s) => s.leagueRevision);
  const autoNextMatch = useGameStore((s) => s.autoNextMatch);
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
  const scoutPlayer = useGameStore((s) => s.scoutPlayer);
  const setCameraView = useGameStore((s) => s.setCameraView);
  const setAutoNextMatch = useGameStore((s) => s.setAutoNextMatch);
  const setAiLabOpen = useGameStore((s) => s.setAiLabOpen);
  const setRosterModalOpen = useGameStore((s) => s.setRosterModalOpen);

  const human = useMemo(
    () => players.find((p) => p.id === humanPlayerId) ?? null,
    [players, humanPlayerId],
  );

  const viewedPlayer = useMemo(
    () => players.find((p) => p.id === scoutingPlayerId) ?? human ?? players[0] ?? null,
    [players, scoutingPlayerId, human],
  );

  const watchedAgentProfile = useMemo(() => {
    void leagueRevision;
    if (!viewedPlayer?.agentId) return null;
    return loadLeagueDb().agents.find((a) => a.id === viewedPlayer.agentId) ?? null;
  }, [viewedPlayer, leagueRevision]);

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
    const viewedUnits =
      viewedPlayer && viewedPlayer.units.length > 0
        ? viewedPlayer.units
        : viewedPlayer?.finalUnitsSnapshot ?? [];
    const poolList =
      mode === "sandbox"
        ? [...sandboxAllyUnits, ...sandboxEnemyUnits]
        : viewedUnits.length > 0
          ? viewedUnits
          : human?.units ?? [];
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
      canSell:
        mode === "tournament" &&
        Boolean(viewedPlayer?.isHuman) &&
        (phase === "planning" || ou.benchSlot !== null),
    };
  }, [selectedUnitUid, combat, mode, sandboxAllyUnits, sandboxEnemyUnits, viewedPlayer, human, phase]);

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

  // 8인 AI 자율 대결 모드 또는 다른 전략가 관전 시: 실시간 AI 에이전트 관전 & 학습 로그 HUD 표시!
  if (mode === "ai_spectate" || (viewedPlayer && !viewedPlayer.isHuman)) {
    const sp = viewedPlayer;
    if (!sp) return null;
    const spUnitsSource = sp.units.length > 0 ? sp.units : sp.finalUnitsSnapshot ?? [];
    const spItemSource =
      sp.units.length > 0 || !sp.finalItemBenchSnapshot
        ? sp.itemBench
        : sp.finalItemBenchSnapshot;
    const spBoardUnits = spUnitsSource
      .filter((u) => u.boardPos !== null)
      .sort(
        (a, b) =>
          b.items.length * 18 +
          b.star * 15 +
          (getChampionDef(b.defId)?.cost ?? 1) * 4 -
          (a.items.length * 18 + a.star * 15 + (getChampionDef(a.defId)?.cost ?? 1) * 4),
      );
    const spInterest = Math.min(getPlayerMaxInterest(sp), Math.floor(Math.max(0, sp.gold) / 10));
    const spBoardCount = spBoardUnits.length;
    const spMaxTeam = getMaxTeamSize(sp);
    const curIdx = players.findIndex((p) => p.id === sp.id);
    const cycleSpectate = (delta: number) => {
      if (players.length === 0) return;
      const nxt = (curIdx + delta + players.length) % players.length;
      scoutPlayer(players[nxt].id);
    };

    if (isMobile) {
      return (
        <footer className="tft-bottom tft-bottom-mobile">
          {/* 1열: 8인 AI 원탭 관전 스위처 + 8인 전체 덱·아이템 표 버튼 */}
          <div
            style={{
              display: "flex",
              gap: 4,
              overflowX: "auto",
              paddingBottom: 2,
            }}
          >
            <button
              className="hex-btn hex-btn-cyan"
              style={{ padding: "4px 8px", fontSize: 10.5, flexShrink: 0 }}
              onClick={() => setRosterModalOpen(true)}
            >
              📋 8인 덱·아이템
            </button>
            {mode === "tournament" && human && (
              <button
                className="hex-btn hex-btn-gold"
                style={{ padding: "4px 8px", fontSize: 11, flexShrink: 0 }}
                onClick={() => scoutPlayer(human.id)}
              >
                ↩ 내 보드
              </button>
            )}
            {players.map((p, idx) => {
              const active = p.id === sp.id;
              const dead = p.eliminatedRank !== null;
              return (
                <button
                  key={p.id}
                  className={`hex-btn ${active ? "hex-btn-active" : ""}`}
                  style={{
                    padding: "4px 7px",
                    fontSize: 10.5,
                    flexShrink: 0,
                    opacity: dead ? 0.48 : 1,
                    borderColor: active ? "#fde047" : p.avatarColor,
                  }}
                  onClick={() => {
                    if (active) {
                      setCameraView(cameraView === "overview3x3" ? "single" : "overview3x3");
                    } else {
                      scoutPlayer(p.id);
                    }
                  }}
                >
                  #{idx + 1} {p.avatarEmoji} {dead ? `${p.eliminatedRank}위` : `♥${p.hp}`}
                </button>
              );
            })}
          </div>

          {/* 2열(항상 노출!): 현재 관전 중인 전략가의 전장 배치 챔피언 + 한글 이름 + 장착 아이템 아이콘 카드 */}
          <div
            style={{
              display: "flex",
              gap: 5,
              overflowX: "auto",
              padding: "3px 4px",
              borderRadius: 7,
              background: "rgba(8, 13, 25, 0.94)",
              border: "1px solid rgba(245, 196, 81, 0.3)",
            }}
          >
            {spBoardUnits.length === 0 ? (
              <span style={{ fontSize: 11, color: "#64748b", padding: "4px 6px" }}>
                배치된 챔피언 없음
              </span>
            ) : (
              spBoardUnits.map((u) => {
                const def = getChampionDef(u.defId);
                if (!def) return null;
                const isSelected = selectedUnitUid === u.uid;
                const borderCol = COST_COLOR[def.cost];
                return (
                  <div
                    key={u.uid}
                    onClick={() => selectUnit(isSelected ? null : u.uid)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 5,
                      padding: "3px 6px",
                      borderRadius: 7,
                      background: isSelected
                        ? "rgba(14, 116, 144, 0.42)"
                        : "rgba(15, 23, 42, 0.95)",
                      border: isSelected
                        ? "1.5px solid #38bdf8"
                        : `1px solid ${u.items.length > 0 ? borderCol : "rgba(148,163,184,0.28)"}`,
                      flexShrink: 0,
                    }}
                  >
                    <div style={{ position: "relative", width: 34, height: 34 }}>
                      <img
                        src={getUnitImageUrl(def.id)}
                        alt={def.nameKo}
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 6,
                          objectFit: "cover",
                          border: `2px solid ${borderCol}`,
                        }}
                      />
                      <span
                        style={{
                          position: "absolute",
                          left: 2,
                          top: -2,
                          fontSize: 8.5,
                          fontWeight: 900,
                          color: u.star === 3 ? "#fde047" : "#f8fafc",
                          textShadow: "0 1px 2px #000",
                        }}
                      >
                        {"★".repeat(u.star)}
                      </span>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                      <span style={{ fontSize: 11, fontWeight: 900, color: "#f8fafc" }}>
                        {def.nameKo}
                      </span>
                      {u.items.length > 0 ? (
                        <div style={{ display: "flex", gap: 2 }}>
                          {u.items.map((iid, iIdx) => (
                            <img
                              key={`${iid}_${iIdx}`}
                              src={getItemImageUrl(iid)}
                              alt={getItemDef(iid)?.nameKo ?? ""}
                              style={{
                                width: 16,
                                height: 16,
                                borderRadius: 3,
                                background: "#090d16",
                                border: `1px solid ${getItemDef(iid)?.color ?? "#fde047"}`,
                              }}
                            />
                          ))}
                        </div>
                      ) : (
                        <span style={{ fontSize: 9, color: "#64748b" }}>노템</span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* 챔피언 탭 시 장착 아이템 한글 이름 & 상세 스탯 배너 즉시 표시! */}
          {inspectedUnit && (
            <div
              style={{
                padding: "6px 8px",
                borderRadius: 7,
                background: "rgba(9, 15, 29, 0.97)",
                border: `1.5px solid ${COST_COLOR[inspectedUnit.def.cost]}`,
                fontSize: 11,
                display: "flex",
                flexDirection: "column",
                gap: 4,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong style={{ color: "#fde047" }}>
                  {inspectedUnit.def.nameKo} {"★".repeat(inspectedUnit.star)} ({inspectedUnit.def.traitsKo.join("·")})
                </strong>
                <span style={{ color: "#cbd5e1", fontSize: 10 }}>
                  HP {inspectedUnit.hp} · AD {inspectedUnit.ad} · 치명 {inspectedUnit.critChance}%/{inspectedUnit.critDamage}%
                </span>
              </div>
              {inspectedUnit.items.length > 0 ? (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                  {inspectedUnit.items.map((iid, i) => {
                    const iDef = getItemDef(iid);
                    return (
                      <span
                        key={i}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                          padding: "2px 6px",
                          borderRadius: 5,
                          background: "rgba(19, 29, 52, 0.95)",
                          border: `1px solid ${iDef?.color ?? "#fde047"}`,
                          color: "#fde68a",
                          fontWeight: 800,
                          fontSize: 10.5,
                        }}
                      >
                        <img
                          src={getItemImageUrl(iid)}
                          alt=""
                          style={{ width: 16, height: 16, borderRadius: 3 }}
                        />
                        {iDef?.nameKo ?? iid}
                      </span>
                    );
                  })}
                </div>
              ) : (
                <div style={{ fontSize: 10, color: "#64748b" }}>장착된 아이템 없음</div>
              )}
            </div>
          )}

          {/* 3열: 선택된 AI 실시간 요약 + 최신 전술 로그 + 대기석 토글 */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 6,
              padding: "4px 7px",
              borderRadius: 7,
              background: "rgba(13, 20, 36, 0.94)",
              border: "1px solid rgba(56, 189, 248, 0.32)",
            }}
          >
            <div style={{ minWidth: 0, flex: 1 }}>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 900,
                  color: "#fde68a",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {sp.avatarEmoji} {sp.name} · <span style={{ color: "#7dd3fc" }}>{sp.aiCompNameKo ?? "유연 운영"}</span> · Lv.{sp.level} · {sp.gold}G(+{spInterest})
              </div>
              <div
                style={{
                  fontSize: 10,
                  color: "#cbd5e1",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                📜 {sp.decisionLog?.[0] ?? "실시간 AI 전술 판단 대기 중..."}
              </div>
            </div>

            <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
              {mode === "ai_spectate" && (
                <button
                  className={`hex-btn ${autoNextMatch ? "hex-btn-active" : ""}`}
                  style={{ padding: "4px 7px", fontSize: 10 }}
                  onClick={() => setAutoNextMatch(!autoNextMatch)}
                >
                  {autoNextMatch ? "🔁자동" : "⏸수동"}
                </button>
              )}
              <button
                className={`hex-btn ${mobileDetailOpen ? "hex-btn-cyan" : ""}`}
                style={{ padding: "4px 8px", fontSize: 10 }}
                onClick={() => setMobileDetailOpen((v) => !v)}
              >
                {mobileDetailOpen ? "▼ 닫기" : "▲ 대기석·로그"}
              </button>
            </div>
          </div>

          {/* 4열(펼침 시): 대기석 기물 + 미장착 아이템 + 전술 로그 상세 */}
          {mobileDetailOpen && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 6,
                padding: "6px 8px",
                borderRadius: 8,
                background: "rgba(9, 14, 26, 0.96)",
                border: "1px solid rgba(192, 132, 252, 0.35)",
              }}
            >
              {spItemSource.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                  {spItemSource.map((iid, idx) => {
                    const iDef = getItemDef(iid);
                    return (
                      <span
                        key={`${iid}_${idx}`}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 3,
                          padding: "1px 5px",
                          borderRadius: 4,
                          background: "rgba(19, 29, 52, 0.9)",
                          border: "1px solid rgba(148,163,184,0.3)",
                          fontSize: 10,
                          color: "#e2e8f0",
                        }}
                      >
                        <img src={getItemImageUrl(iid)} alt="" style={{ width: 14, height: 14 }} />
                        {iDef?.nameKo ?? iid}
                      </span>
                    );
                  })}
                </div>
              )}

              <div style={{ display: "flex", gap: 4, overflowX: "auto" }}>
                {Array.from({ length: BENCH_SLOTS }).map((_, slotIdx) => {
                  const unit = spUnitsSource.find((u) => u.benchSlot === slotIdx);
                  const def = unit ? getChampionDef(unit.defId) : undefined;
                  return (
                    <div
                      key={slotIdx}
                      onClick={() => selectUnit(unit ? unit.uid : null)}
                      style={{
                        width: 38,
                        height: 38,
                        minWidth: 38,
                        borderRadius: 6,
                        overflow: "hidden",
                        position: "relative",
                        background: "rgba(15,23,42,0.85)",
                        border: def
                          ? `1.5px solid ${COST_COLOR[def.cost]}`
                          : "1px dashed rgba(148,163,184,0.25)",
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

              <div style={{ maxHeight: 72, overflowY: "auto", fontSize: 10.5, color: "#cbd5e1" }}>
                {(sp.decisionLog ?? []).slice(0, 5).map((line, i) => (
                  <div key={i}>• {line}</div>
                ))}
              </div>
            </div>
          )}
        </footer>
      );
    }

    return (
      <footer className="tft-bottom">
        {/* 상단 스트립: [전장 배치 기물 & 장착 아이템 상세 카드] <-> [대기석 9칸 & 미장착 아이템] 전환 + 8인 스위처 */}
        <div
          className="bench-strip"
          style={{ gridTemplateColumns: "1fr 315px" }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              overflowX: "auto",
              height: 62,
              padding: "3px 6px",
              borderRadius: 7,
              background: "rgba(6, 10, 20, 0.85)",
              border: "1px solid rgba(245, 196, 81, 0.32)",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 3, flexShrink: 0 }}>
              <button
                className={`hex-btn ${spectateRackMode === "board" ? "hex-btn-active" : ""}`}
                style={{ padding: "2px 7px", fontSize: 10 }}
                onClick={() => setSpectateRackMode("board")}
              >
                ⚔ 배치기물·템 ({spBoardUnits.length})
              </button>
              <button
                className={`hex-btn ${spectateRackMode === "bench" ? "hex-btn-active" : ""}`}
                style={{ padding: "2px 7px", fontSize: 10 }}
                onClick={() => setSpectateRackMode("bench")}
              >
                🪑 대기석·보유템
              </button>
            </div>

            {spectateRackMode === "board" ? (
              spBoardUnits.length === 0 ? (
                <span style={{ fontSize: 11.5, color: "#64748b", paddingLeft: 8 }}>
                  현재 전장에 배치된 챔피언이 없습니다.
                </span>
              ) : (
                spBoardUnits.map((u) => {
                  const def = getChampionDef(u.defId);
                  if (!def) return null;
                  const isSelected = selectedUnitUid === u.uid;
                  const borderCol = COST_COLOR[def.cost];
                  return (
                    <div
                      key={u.uid}
                      onClick={() => selectUnit(isSelected ? null : u.uid)}
                      title={`${def.nameKo} ${"★".repeat(u.star)}\n장착 아이템: ${
                        u.items.length > 0
                          ? u.items.map((iid) => getItemDef(iid)?.nameKo ?? iid).join(", ")
                          : "없음"
                      }`}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        padding: "4px 7px",
                        borderRadius: 7,
                        background: isSelected
                          ? "rgba(14, 116, 144, 0.42)"
                          : "rgba(15, 23, 42, 0.94)",
                        border: isSelected
                          ? "1.5px solid #38bdf8"
                          : `1.5px solid ${u.items.length > 0 ? borderCol : "rgba(148,163,184,0.26)"}`,
                        cursor: "pointer",
                        flexShrink: 0,
                      }}
                    >
                      <div style={{ position: "relative", width: 40, height: 40 }}>
                        <img
                          src={getUnitImageUrl(def.id)}
                          alt={def.nameKo}
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: 7,
                            objectFit: "cover",
                            border: `2px solid ${borderCol}`,
                          }}
                        />
                        <span
                          style={{
                            position: "absolute",
                            left: 2,
                            top: -2,
                            fontSize: 9.5,
                            fontWeight: 900,
                            color: u.star === 3 ? "#fde047" : "#f8fafc",
                            textShadow: "0 1px 3px #000",
                          }}
                        >
                          {"★".repeat(u.star)}
                        </span>
                      </div>

                      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                        <span style={{ fontSize: 11.5, fontWeight: 900, color: "#f8fafc" }}>
                          {def.nameKo}
                        </span>
                        {u.items.length > 0 ? (
                          <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
                            {u.items.map((iid, iIdx) => {
                              const iDef = getItemDef(iid);
                              return (
                                <span
                                  key={`${iid}_${iIdx}`}
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 2,
                                    padding: "1px 4px",
                                    borderRadius: 4,
                                    background: "#090d16",
                                    border: `1px solid ${iDef?.color ?? "#fde047"}`,
                                    fontSize: 9.5,
                                    fontWeight: 700,
                                    color: "#fde68a",
                                  }}
                                >
                                  <img
                                    src={getItemImageUrl(iid)}
                                    alt={iDef?.nameKo ?? ""}
                                    style={{ width: 15, height: 15, borderRadius: 3 }}
                                  />
                                  {iDef?.nameKo ?? iid}
                                </span>
                              );
                            })}
                          </div>
                        ) : (
                          <span style={{ fontSize: 9.5, color: "#64748b" }}>장착 아이템 없음</span>
                        )}
                      </div>
                    </div>
                  );
                })
              )
            ) : (
              <>
                {spItemSource.map((itemId, idx) => {
                  const def = getItemDef(itemId);
                  if (!def) return null;
                  return (
                    <div
                      key={`${itemId}_${idx}`}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        padding: "4px 7px",
                        borderRadius: 6,
                        background: "#131d33",
                        border: `1.5px solid ${def.color}`,
                        flexShrink: 0,
                      }}
                      title={def.descKo}
                    >
                      <img
                        src={getItemImageUrl(def.id)}
                        alt={def.nameKo}
                        style={{ width: 22, height: 22, borderRadius: 4 }}
                      />
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: "#fde68a" }}>
                        {def.nameKo}
                      </span>
                    </div>
                  );
                })}
                {spUnitsSource
                  .filter((u) => u.benchSlot !== null)
                  .map((unit) => {
                    const def = getChampionDef(unit.defId);
                    if (!def) return null;
                    return (
                      <div
                        key={unit.uid}
                        onClick={() => selectUnit(unit.uid)}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 5,
                          padding: "3px 7px",
                          borderRadius: 6,
                          background: "rgba(15, 23, 42, 0.9)",
                          border: `1.5px solid ${COST_COLOR[def.cost]}`,
                          cursor: "pointer",
                          flexShrink: 0,
                        }}
                      >
                        <img
                          src={getUnitImageUrl(def.id)}
                          alt={def.nameKo}
                          style={{ width: 28, height: 28, borderRadius: 5 }}
                        />
                        <span style={{ fontSize: 10.5, fontWeight: 800, color: "#f8fafc" }}>
                          {def.nameKo} {"★".repeat(unit.star)}
                        </span>
                      </div>
                    );
                  })}
              </>
            )}
          </div>

          {/* 우측 8인 자유 관전 순환 컨트롤 + 전체 덱·아이템 표 */}
          <div
            style={{
              height: 62,
              padding: "5px 9px",
              borderRadius: 7,
              background: "rgba(11, 17, 30, 0.92)",
              border: "1px solid rgba(56, 189, 248, 0.4)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 4 }}>
              <button
                className="hex-btn hex-btn-gold"
                style={{ padding: "2px 7px", fontSize: 10.5 }}
                onClick={() => setRosterModalOpen(true)}
              >
                📋 8인 전체 덱·아이템 크게 보기
              </button>
              {mode === "tournament" && human && (
                <button
                  className="hex-btn hex-btn-cyan"
                  style={{ padding: "2px 7px", fontSize: 10 }}
                  onClick={() => scoutPlayer(human.id)}
                >
                  ↩ 내 보드
                </button>
              )}
            </div>
            <div style={{ display: "flex", gap: 4 }}>
              <button
                className="hex-btn"
                style={{ flex: 1, padding: "2px 6px", fontSize: 10.5 }}
                onClick={() => cycleSpectate(-1)}
              >
                ◀ 이전 전략가
              </button>
              <button
                className="hex-btn"
                style={{ flex: 1, padding: "2px 6px", fontSize: 10.5 }}
                onClick={() => cycleSpectate(1)}
              >
                다음 전략가 ▶
              </button>
            </div>
          </div>
        </div>

        {/* 하단 메인 관전 행: 에이전트 프로필 | 학습 정책 & 전술 로그 | 선택 기물 인스펙터 */}
        <div className="shop-bar">
          {/* 좌측: 관전 대상 AI 에이전트 경제 & 목표 덱 */}
          <div
            style={{
              borderRadius: 8,
              background: "rgba(13, 20, 36, 0.94)",
              border: "1px solid rgba(56, 189, 248, 0.32)",
              padding: "8px 10px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              fontSize: 11.5,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontWeight: 900, color: "#fde68a", fontSize: 13 }}>
                {sp.avatarEmoji} {sp.name}
              </span>
              {sp.elo && (
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 900,
                    color: "#c084fc",
                    background: "rgba(88, 28, 135, 0.4)",
                    padding: "1px 6px",
                    borderRadius: 4,
                  }}
                >
                  ELO {sp.elo}
                </span>
              )}
            </div>
            <div style={{ fontSize: 11, color: "#7dd3fc", fontWeight: 800 }}>
              🎯 목표 덱: {sp.aiCompNameKo ?? "유연 운영"}
            </div>
            <div style={{ fontSize: 11, color: "#cbd5e1" }}>
              Lv.{sp.level} ({spBoardCount}/{spMaxTeam}명) · 🪙{" "}
              <strong style={{ color: "#fde047" }}>{sp.gold}G</strong> (이자 +{spInterest}) · ♥{" "}
              <strong style={{ color: "#86efac" }}>{sp.hp}</strong>
            </div>
            <div style={{ display: "flex", gap: 5 }}>
              <button
                className="hex-btn hex-btn-cyan"
                style={{ flex: 1, padding: "3px 6px", fontSize: 10.5 }}
                onClick={() => setAiLabOpen(true)}
              >
                🧠 AI 학습실·기록
              </button>
              {mode === "ai_spectate" && (
                <button
                  className={`hex-btn ${autoNextMatch ? "hex-btn-active" : ""}`}
                  style={{ padding: "3px 7px", fontSize: 10.5 }}
                  onClick={() => setAutoNextMatch(!autoNextMatch)}
                  title="매치 종료 후 다음 세대 AI 자율 대결 자동 시작"
                >
                  {autoNextMatch ? "🔁 자동연속 ON" : "🔁 자동연속 OFF"}
                </button>
              )}
            </div>
          </div>

          {/* 중앙: 학습된 6차원 전술 정책 & 실시간 의사결정 기록 */}
          <div
            style={{
              borderRadius: 8,
              background: "rgba(11, 17, 30, 0.94)",
              border: "1px solid rgba(192, 132, 252, 0.3)",
              padding: "7px 11px",
              display: "grid",
              gridTemplateColumns: "230px 1fr",
              gap: 12,
              minWidth: 0,
              overflow: "hidden",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div style={{ fontSize: 10.5, fontWeight: 900, color: "#e9d5ff" }}>
                진화 정책 파라미터 ({sp.archetypeLabel ?? "AI 전략가"})
              </div>
              {watchedAgentProfile ? (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "3px 8px" }}>
                  {(
                    [
                      ["이자", watchedAgentProfile.policy.econGreed, "#fde047"],
                      ["레벨", watchedAgentProfile.policy.levelAggression, "#38bdf8"],
                      ["리롤", watchedAgentProfile.policy.rollDiscipline, "#fb923c"],
                      ["슬램", watchedAgentProfile.policy.slamReadiness, "#f43f5e"],
                      ["피벗", watchedAgentProfile.policy.flexPivot, "#2dd4bf"],
                      ["배치", watchedAgentProfile.policy.positioningCare, "#c084fc"],
                    ] as const
                  ).map(([lbl, val, col]) => (
                    <div key={lbl} style={{ fontSize: 9.8 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", color: "#94a3b8" }}>
                        <span>{lbl}</span>
                        <span style={{ color: col, fontWeight: 800 }}>{Math.round(val * 100)}%</span>
                      </div>
                      <div style={{ height: 4, background: "#090d16", borderRadius: 3, overflow: "hidden" }}>
                        <div style={{ width: `${Math.round(val * 100)}%`, height: "100%", background: col }} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: 11, color: "#64748b" }}>정책 데이터 동기화 중...</div>
              )}
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                minWidth: 0,
                overflowY: "auto",
                borderLeft: "1px solid rgba(148,163,184,0.18)",
                paddingLeft: 10,
                gap: 2.5,
              }}
            >
              <div style={{ fontSize: 10.5, fontWeight: 900, color: "#38bdf8" }}>
                📜 실시간 AI 전술 판단 & 학습 로그
              </div>
              {(sp.decisionLog && sp.decisionLog.length > 0
                ? sp.decisionLog
                : ["전술 로그 기록 대기 중..."]
              ).map((line, i) => (
                <div
                  key={i}
                  style={{
                    fontSize: 10.8,
                    color: i === 0 ? "#fde68a" : "#cbd5e1",
                    fontWeight: i === 0 ? 800 : 500,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  • {line}
                </div>
              ))}
            </div>
          </div>

          {/* 우측: 선택된 기물 인스펙터 */}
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
                    width: 52,
                    height: 52,
                    minWidth: 52,
                    borderRadius: 8,
                    objectFit: "cover",
                    border: `2px solid ${COST_COLOR[inspectedUnit.def.cost]}`,
                  }}
                />
                <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2.5 }}>
                  <div style={{ fontWeight: 900, fontSize: 12, color: "#fde68a" }}>
                    {inspectedUnit.def.nameKo} {"★".repeat(inspectedUnit.star)}
                  </div>
                  <div style={{ fontSize: 9.8, color: "#cbd5e1" }}>
                    HP {inspectedUnit.hp} · AD {inspectedUnit.ad} · AP {inspectedUnit.ap} · 공속{" "}
                    {inspectedUnit.as} · 치명{" "}
                    <strong style={{ color: "#fde047" }}>
                      {inspectedUnit.critChance}%/{inspectedUnit.critDamage}%
                    </strong>
                  </div>
                  {inspectedUnit.items.length > 0 ? (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
                      {inspectedUnit.items.map((iid, i) => {
                        const iDef = getItemDef(iid);
                        return (
                          <span
                            key={i}
                            title={iDef?.descKo}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 3,
                              padding: "1px 5px",
                              borderRadius: 4,
                              background: "#090d16",
                              border: `1px solid ${iDef?.color ?? "#fde047"}`,
                              fontSize: 9.5,
                              fontWeight: 800,
                              color: "#fde68a",
                            }}
                          >
                            <img
                              src={getItemImageUrl(iid)}
                              alt=""
                              style={{ width: 14, height: 14, borderRadius: 2 }}
                            />
                            {iDef?.nameKo ?? iid}
                          </span>
                        );
                      })}
                    </div>
                  ) : (
                    <div style={{ fontSize: 9.5, color: "#64748b" }}>장착 아이템 없음</div>
                  )}
                </div>
              </>
            ) : (
              <div
                style={{
                  width: "100%",
                  textAlign: "center",
                  color: "#64748b",
                  lineHeight: 1.45,
                }}
              >
                관전 중인 전장·대기석의 챔피언을 클릭하면
                <br />
                19.2b 상세 스탯과 스킬이 표시됩니다.
              </div>
            )}
          </div>
        </div>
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

  if (isMobile) {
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

        {/* 모바일 경제 & 액션 버튼 행 */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 5 }}>
          <div style={{ display: "flex", gap: 5, alignItems: "center" }}>
            <button
              className="hex-btn hex-btn-cyan"
              style={{ padding: "5px 9px", fontSize: 11 }}
              onClick={buyXp}
              disabled={human.level >= 10 || human.gold < xpCost}
            >
              +XP ({xpCost}G) · Lv.{human.level}
            </button>
            <button
              className="hex-btn hex-btn-gold"
              style={{ padding: "5px 9px", fontSize: 11 }}
              onClick={rerollShop}
              disabled={human.freeRerolls <= 0 && human.gold < 2}
            >
              🔄 리롤 ({human.freeRerolls > 0 ? "무료" : "2G"})
            </button>
            {inspectedUnit?.canSell && (
              <button
                className="hex-btn hex-btn-crimson"
                style={{ padding: "5px 8px", fontSize: 10.5 }}
                onClick={() => sellUnit(inspectedUnit.uid)}
              >
                판매 +{getUnitSellValue(inspectedUnit.def.cost, inspectedUnit.star)}G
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
  }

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
