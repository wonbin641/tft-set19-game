import React, { useMemo, useState } from "react";
import { useGameStore } from "@/store/gameStore";
import { getAllChampions, getChampionDef } from "@/game/champions";
import {
  getArtifactItems,
  getCompletedCraftableItems,
  getEmblemItems,
  getItemDef,
  getRadiantItems,
} from "@/game/items";
import { META_COMPS } from "@/game/metaComps";
import type { StarLevel, UnitCost } from "@/game/types";

export const SandboxPanel: React.FC = () => {
  const [editTeam, setEditTeam] = useState<"ally" | "enemy">("ally");
  const [subTab, setSubTab] = useState<"presets" | "units" | "items" | "meter">("presets");
  const [costFilter, setCostFilter] = useState<UnitCost | 0>(0);
  const [spawnStar, setSpawnStar] = useState<StarLevel>(2);
  const [query, setQuery] = useState("");
  const [itemCat, setItemCat] = useState<"item" | "emblem" | "artifact" | "radiant">("item");

  const combat = useGameStore((s) => s.combat);
  const combatTickVersion = useGameStore((s) => s.combatTickVersion);
  const selectedUnitUid = useGameStore((s) => s.selectedUnitUid);
  const sandboxAllyUnits = useGameStore((s) => s.sandboxAllyUnits);
  const sandboxEnemyUnits = useGameStore((s) => s.sandboxEnemyUnits);

  const sandboxSpawnUnit = useGameStore((s) => s.sandboxSpawnUnit);
  const sandboxSetUnitStar = useGameStore((s) => s.sandboxSetUnitStar);
  const sandboxEquipItemDirect = useGameStore((s) => s.sandboxEquipItemDirect);
  const sandboxClearUnitItems = useGameStore((s) => s.sandboxClearUnitItems);
  const sandboxLoadMetaPreset = useGameStore((s) => s.sandboxLoadMetaPreset);
  const sandboxClearTeam = useGameStore((s) => s.sandboxClearTeam);
  const sandboxStartBattle = useGameStore((s) => s.sandboxStartBattle);
  const sandboxStopBattle = useGameStore((s) => s.sandboxStopBattle);

  const filteredChamps = useMemo(() => {
    const q = query.trim().toLowerCase();
    return getAllChampions()
      .filter((c) => (costFilter === 0 ? true : c.cost === costFilter))
      .filter(
        (c) =>
          !q ||
          c.nameKo.toLowerCase().includes(q) ||
          c.nameEn.toLowerCase().includes(q) ||
          c.traitsKo.some((t) => t.toLowerCase().includes(q)),
      )
      .sort((a, b) => a.cost - b.cost || a.nameKo.localeCompare(b.nameKo, "ko"));
  }, [costFilter, query]);

  const itemList = useMemo(() => {
    if (itemCat === "item") return getCompletedCraftableItems();
    if (itemCat === "emblem") return getEmblemItems();
    if (itemCat === "artifact") return getArtifactItems();
    return getRadiantItems();
  }, [itemCat]);

  const selectedSandboxInfo = useMemo(() => {
    if (!selectedUnitUid) return null;
    const ally = sandboxAllyUnits.find((u) => u.uid === selectedUnitUid);
    if (ally) return { team: "ally" as const, unit: ally };
    const enemy = sandboxEnemyUnits.find((u) => u.uid === selectedUnitUid);
    if (enemy) return { team: "enemy" as const, unit: enemy };
    return null;
  }, [selectedUnitUid, sandboxAllyUnits, sandboxEnemyUnits]);

  const damageSummary = useMemo(() => {
    void combatTickVersion;
    if (!combat) return [];
    return [...combat.units]
      .map((u) => ({
        uid: u.uid,
        team: u.team,
        defId: u.defId,
        star: u.star,
        total: u.damageDealtPhysical + u.damageDealtMagic + u.damageDealtTrue,
      }))
      .sort((a, b) => b.total - a.total);
  }, [combat, combatTickVersion]);

  return (
    <aside className="side-panel side-right">
      <div className="panel-header" style={{ flexDirection: "column", alignItems: "stretch", gap: 6 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span>🧪 세트 19 샌드박스 실험실</span>
          {!combat ? (
            <button className="hex-btn hex-btn-gold" onClick={sandboxStartBattle}>
              ⚔ 전투 시뮬레이션 시작
            </button>
          ) : (
            <button className="hex-btn hex-btn-crimson" onClick={sandboxStopBattle}>
              ⏹ 배치 화면 복귀
            </button>
          )}
        </div>

        {/* 편집 진영 토글 */}
        <div style={{ display: "flex", gap: 5 }}>
          <button
            className={`hex-btn ${editTeam === "ally" ? "hex-btn-cyan" : ""}`}
            style={{ flex: 1, fontSize: 11.5 }}
            onClick={() => setEditTeam("ally")}
          >
            아군 편집 ({sandboxAllyUnits.length}기)
          </button>
          <button
            className={`hex-btn ${editTeam === "enemy" ? "hex-btn-crimson" : ""}`}
            style={{ flex: 1, fontSize: 11.5 }}
            onClick={() => setEditTeam("enemy")}
          >
            적군 편집 ({sandboxEnemyUnits.length}기)
          </button>
          <button
            className="hex-btn"
            style={{ fontSize: 11, padding: "4px 7px" }}
            onClick={() => sandboxClearTeam(editTeam)}
            title="현재 편집 진영 전체 초기화"
          >
            비우기
          </button>
        </div>

        {/* 서브 탭 */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 4 }}>
          {[
            ["presets", "메타 40덱"],
            ["units", "94 기물"],
            ["items", "아이템창"],
            ["meter", "딜량표"],
          ].map(([k, label]) => (
            <button
              key={k}
              className={`hex-btn ${subTab === k ? "hex-btn-active" : ""}`}
              style={{ fontSize: 11, padding: "4px 4px" }}
              onClick={() => setSubTab(k as typeof subTab)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 선택된 기물 빠른 별 등급 / 아이템 초기화 컨트롤 */}
      {selectedSandboxInfo && !combat && (
        <div
          style={{
            padding: "6px 9px",
            background: "rgba(14, 116, 144, 0.22)",
            borderBottom: "1px solid rgba(56, 189, 248, 0.35)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontSize: 11.5,
          }}
        >
          <span style={{ fontWeight: 800, color: "#fde047" }}>
            {getChampionDef(selectedSandboxInfo.unit.defId)?.nameKo} (
            {selectedSandboxInfo.team === "ally" ? "아군" : "적군"})
          </span>
          <div style={{ display: "flex", gap: 4 }}>
            {([1, 2, 3] as StarLevel[]).map((st) => (
              <button
                key={st}
                className={`hex-btn ${selectedSandboxInfo.unit.star === st ? "hex-btn-active" : ""}`}
                style={{ padding: "2px 6px", fontSize: 10.5 }}
                onClick={() =>
                  sandboxSetUnitStar(selectedSandboxInfo.team, selectedSandboxInfo.unit.uid, st)
                }
              >
                {st}★
              </button>
            ))}
            <button
              className="hex-btn"
              style={{ padding: "2px 6px", fontSize: 10.5 }}
              onClick={() =>
                sandboxClearUnitItems(selectedSandboxInfo.team, selectedSandboxInfo.unit.uid)
              }
            >
              템해제
            </button>
          </div>
        </div>
      )}

      <div className="panel-scroll">
        {subTab === "presets" && (
          <>
            <div style={{ fontSize: 11, color: "#94a3b8", padding: "2px 4px" }}>
              클릭 시 <strong>{editTeam === "ally" ? "아군(하단)" : "적군(상단)"}</strong>에 해당 세트 19(`19.2b`) 메타 덱과 핵심 3신기를 자동 배치합니다.
            </div>
            {META_COMPS.map((comp) => (
              <div
                key={comp.slug}
                onClick={() => sandboxLoadMetaPreset(editTeam, comp.slug)}
                style={{
                  padding: "7px 9px",
                  borderRadius: 7,
                  background: "rgba(19, 29, 51, 0.85)",
                  border: "1px solid rgba(148, 163, 184, 0.22)",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 6,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 800,
                      color: "#f8fafc",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {comp.nameKo}
                  </div>
                  <div style={{ fontSize: 10.5, color: "#94a3b8" }}>
                    {comp.style} · {comp.endBoard.length}기물
                  </div>
                </div>
                <span
                  style={{
                    padding: "2px 7px",
                    borderRadius: 5,
                    fontWeight: 900,
                    fontSize: 11,
                    background:
                      comp.tier === "S"
                        ? "#f43f5e"
                        : comp.tier === "A"
                          ? "#f59e0b"
                          : "#38bdf8",
                    color: "#fff",
                  }}
                >
                  {comp.tier}
                </span>
              </div>
            ))}
          </>
        )}

        {subTab === "units" && (
          <>
            <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="챔피언/특성 검색 (예: 아리, K/DA)"
                style={{
                  width: "100%",
                  padding: "5px 8px",
                  borderRadius: 6,
                  background: "#090e1a",
                  border: "1px solid rgba(148,163,184,0.35)",
                  color: "#f8fafc",
                  fontSize: 11.5,
                }}
              />
              {([0, 1, 2, 3, 4, 5, 7] as const).map((c) => (
                <button
                  key={c}
                  className={`hex-btn ${costFilter === c ? "hex-btn-active" : ""}`}
                  style={{ padding: "2px 6px", fontSize: 10.5 }}
                  onClick={() => setCostFilter(c)}
                >
                  {c === 0 ? "전체" : `${c}코`}
                </button>
              ))}
              <div style={{ marginLeft: "auto", display: "flex", gap: 3 }}>
                {([1, 2, 3] as StarLevel[]).map((st) => (
                  <button
                    key={st}
                    className={`hex-btn ${spawnStar === st ? "hex-btn-gold" : ""}`}
                    style={{ padding: "2px 5px", fontSize: 10.5 }}
                    onClick={() => setSpawnStar(st)}
                  >
                    {st}★
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 5, marginTop: 4 }}>
              {filteredChamps.map((c) => (
                <button
                  key={c.id}
                  onClick={() => sandboxSpawnUnit(editTeam, c.id, spawnStar)}
                  className={`hex-btn cost-border-${c.cost}`}
                  style={{
                    justifyContent: "space-between",
                    padding: "6px 8px",
                    borderWidth: 1.5,
                  }}
                >
                  <span
                    style={{
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {c.nameKo}
                  </span>
                  <span style={{ color: "#fde047", fontSize: 10.5 }}>{c.cost}G</span>
                </button>
              ))}
            </div>
          </>
        )}

        {subTab === "items" && (
          <>
            <div style={{ fontSize: 11, color: "#94a3b8", marginBottom: 4 }}>
              전장에서 기물을 먼저 클릭해 선택한 뒤 아이템을 클릭하면 즉시 장착됩니다.
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 4 }}>
              {[
                ["item", "완성템"],
                ["emblem", "상징"],
                ["artifact", "오른유물"],
                ["radiant", "찬란한템"],
              ].map(([k, label]) => (
                <button
                  key={k}
                  className={`hex-btn ${itemCat === k ? "hex-btn-active" : ""}`}
                  style={{ fontSize: 10.5, padding: "3px 4px" }}
                  onClick={() => setItemCat(k as typeof itemCat)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 5, marginTop: 5 }}>
              {itemList.map((it) => (
                <button
                  key={it.id}
                  className="hex-btn"
                  style={{
                    justifyContent: "flex-start",
                    borderColor: it.color,
                    padding: "5px 7px",
                    fontSize: 11,
                  }}
                  title={it.descKo}
                  onClick={() => {
                    if (!selectedSandboxInfo) return;
                    sandboxEquipItemDirect(
                      selectedSandboxInfo.team,
                      selectedSandboxInfo.unit.uid,
                      it.id,
                    );
                  }}
                >
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      minWidth: 10,
                      borderRadius: 2,
                      background: it.color,
                    }}
                  />
                  <span
                    style={{
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {it.nameKo}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}

        {subTab === "meter" && (
          <>
            {combat?.finished && (
              <div
                style={{
                  padding: "8px 10px",
                  borderRadius: 7,
                  background:
                    combat.winner === "ally"
                      ? "rgba(34, 197, 94, 0.2)"
                      : "rgba(244, 63, 94, 0.2)",
                  border: `1px solid ${combat.winner === "ally" ? "#4ade80" : "#fb7185"}`,
                  fontWeight: 800,
                  fontSize: 12.5,
                  textAlign: "center",
                }}
              >
                전투 종료:{" "}
                {combat.winner === "ally"
                  ? "🏆 아군 승리!"
                  : combat.winner === "enemy"
                    ? "💀 적군 승리!"
                    : "무승부"}
              </div>
            )}
            {damageSummary.map((row) => (
              <div
                key={row.uid}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  padding: "5px 8px",
                  borderRadius: 6,
                  background: "rgba(15, 23, 42, 0.8)",
                  borderLeft: `3px solid ${row.team === "ally" ? "#4ade80" : "#fb7185"}`,
                  fontSize: 11.5,
                }}
              >
                <span>
                  [{row.team === "ally" ? "아군" : "적군"}] {getChampionDef(row.defId)?.nameKo}{" "}
                  {"★".repeat(row.star)}
                </span>
                <strong>{row.total.toLocaleString()}</strong>
              </div>
            ))}
          </>
        )}
      </div>
    </aside>
  );
};
