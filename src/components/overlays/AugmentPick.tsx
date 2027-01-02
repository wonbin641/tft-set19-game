import React, { useState } from "react";
import { getAugmentImageUrl, getItemImageUrl } from "@/game/assets";
import { useGameStore } from "@/store/gameStore";

/** 2-1, 3-2, 4-2 의 증강 고르기 */
export const AugmentPick: React.FC = () => {
  const stage = useGameStore((s) => s.stage);
  const round = useGameStore((s) => s.round);
  const augmentTier = useGameStore((s) => s.augmentTier);
  const augmentChoices = useGameStore((s) => s.augmentChoices);
  const augmentRerolled = useGameStore((s) => s.augmentRerolled);
  const chooseAugment = useGameStore((s) => s.chooseAugment);
  const rerollAugmentSlot = useGameStore((s) => s.rerollAugmentSlot);
  const [peekBoard, setPeekBoard] = useState(false);

  if (peekBoard) {
    return (
      <div
        style={{
          position: "absolute",
          top: 58,
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 55,
        }}
      >
        <button
          className="hex-btn hex-btn-gold"
          style={{ padding: "9px 18px", fontSize: 13.5 }}
          onClick={() => setPeekBoard(false)}
        >
          ✦ 증강 선택 화면으로 돌아가기 ({stage}-{round})
        </button>
      </div>
    );
  }

  const tier = augmentChoices[0]?.tier ?? augmentTier;
  const tierLabel = tier === "prismatic" ? "프리즘 증강" : tier === "gold" ? "골드 증강" : "실버 증강";

  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ maxWidth: 880 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <div style={{ fontSize: 12, color: "#c084fc", fontWeight: 800 }}>
              스테이지 {stage}-{round} 마법공학 증강
            </div>
            <h2 style={{ fontSize: 22, fontWeight: 900, color: "#fde68a", marginTop: 2 }}>
              {tierLabel}을 하나 선택하세요
            </h2>
          </div>
          <button className="hex-btn" onClick={() => setPeekBoard(true)}>
            👁 전장 확인하기
          </button>
        </div>

        <div className="augment-grid">
          {augmentChoices.map((aug, idx) => (
            <div
              key={`${aug.id}_${idx}`}
              className={`augment-card aug-${aug.tier}`}
              onClick={() => chooseAugment(idx)}
            >
              <div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    marginBottom: 10,
                  }}
                >
                  <img
                    src={getAugmentImageUrl(aug.id)}
                    alt={aug.nameKo}
                    style={{
                      width: 52,
                      height: 52,
                      minWidth: 52,
                      borderRadius: 10,
                      objectFit: "cover",
                      background: "#090d16",
                      border: `2px solid ${
                        aug.tier === "prismatic"
                          ? "#f0abfc"
                          : aug.tier === "gold"
                            ? "#fde047"
                            : "#cbd5e1"
                      }`,
                    }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 10.5,
                        fontWeight: 800,
                        color:
                          aug.tier === "prismatic"
                            ? "#f0abfc"
                            : aug.tier === "gold"
                              ? "#fde047"
                              : "#cbd5e1",
                      }}
                    >
                      {aug.tier.toUpperCase()} AUGMENT
                    </div>
                    <div style={{ fontSize: 16.5, fontWeight: 900, color: "#ffffff", marginTop: 2 }}>
                      {aug.nameKo}
                    </div>
                  </div>
                  {aug.grantedEmblemId && (
                    <img
                      src={getItemImageUrl(aug.grantedEmblemId)}
                      alt=""
                      style={{ width: 26, height: 26, borderRadius: 6 }}
                    />
                  )}
                </div>
                <div style={{ fontSize: 12.5, color: "#cbd5e1", lineHeight: 1.55 }}>
                  {aug.descKo}
                </div>
              </div>

              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <button
                  className="hex-btn hex-btn-gold"
                  style={{ flex: 1 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    chooseAugment(idx);
                  }}
                >
                  선택
                </button>
                <button
                  className="hex-btn"
                  disabled={augmentRerolled[idx]}
                  onClick={(e) => {
                    e.stopPropagation();
                    rerollAugmentSlot(idx);
                  }}
                  title="슬롯당 1회 새로운 증강으로 교체 가능"
                >
                  🔄 {augmentRerolled[idx] ? "완료" : "교체"}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
