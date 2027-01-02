import React, { useEffect } from "react";
import { useGameStore } from "@/store/gameStore";

/** 되돌리기 어려운 일을 하기 전에 한 번 묻는다 */
export const ConfirmDialog: React.FC = () => {
  const ask = useGameStore((s) => s.confirm);
  const close = useGameStore((s) => s.closeConfirm);

  useEffect(() => {
    if (!ask) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ask, close]);

  if (!ask) return null;
  return (
    <div className="modal-backdrop" style={{ zIndex: 90 }} onClick={close}>
      <div
        className="modal-card"
        role="alertdialog"
        aria-label={ask.title}
        style={{ maxWidth: 420, padding: "20px 22px" }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 style={{ fontSize: 18, fontWeight: 900, color: "#fde68a" }}>{ask.title}</h2>
        <p style={{ fontSize: 13, color: "#cbd5e1", lineHeight: 1.6, margin: "8px 0 16px" }}>{ask.text}</p>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="hex-btn" style={{ flex: 1, padding: "9px" }} onClick={close} autoFocus>
            취소
          </button>
          <button
            className={`hex-btn ${ask.danger ? "hex-btn-crimson" : "hex-btn-gold"}`}
            style={{ flex: 1, padding: "9px" }}
            onClick={() => {
              close();
              ask.onOk();
            }}
          >
            {ask.okLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
