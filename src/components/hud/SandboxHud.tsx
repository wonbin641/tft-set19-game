import React from "react";
import { COST_COLOR } from "@/components/common/theme";
import { getItemImageUrl, getUnitImageUrl } from "@/game/assets";
import { getItemDef } from "@/game/items";
import { useInspectedUnit } from "./useInspectedUnit";

/** 샌드박스의 안내와 선택한 기물 정보 */
export const SandboxHud: React.FC = () => {
  const inspectedUnit = useInspectedUnit(null);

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
};
