import React from "react";
import { useGameStore } from "@/store/gameStore";

const Panel: React.FC<{ title: string; detail: string; children: React.ReactNode }> = ({ title, detail, children }) => (
  <div className="modal-backdrop" style={{ zIndex: 95 }}>
    <div className="modal-card" role="alertdialog" aria-label={title} style={{ maxWidth: 480, padding: "20px 22px" }}>
      <h2 style={{ fontSize: 18, fontWeight: 900, color: "#fda4af" }}>{title}</h2>
      <p style={{ fontSize: 13, color: "#cbd5e1", lineHeight: 1.6, marginTop: 8 }}>
        하던 경기는 저장되어 있습니다. 아래에서 어떻게 할지 골라 주세요.
      </p>
      <pre
        style={{
          margin: "10px 0 14px", padding: "8px 10px", borderRadius: 7, background: "#090d16", color: "#94a3b8",
          fontSize: 11, whiteSpace: "pre-wrap", maxHeight: 120, overflowY: "auto",
        }}
      >
        {detail}
      </pre>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{children}</div>
    </div>
  </div>
);

/** 게임 진행(시계, 전투, 라운드 넘기기)이 오류로 멈췄을 때 */
export const LoopErrorPanel: React.FC = () => {
  const detail = useGameStore((s) => s.loopError);
  const phase = useGameStore((s) => s.phase);
  const setLoopError = useGameStore((s) => s.setLoopError);
  const skipRound = useGameStore((s) => s.skipRound);
  const returnToLobby = useGameStore((s) => s.returnToLobby);
  if (!detail) return null;
  return (
    <Panel title="게임 진행 중에 오류가 났습니다" detail={detail}>
      <button className="hex-btn hex-btn-gold" style={{ flex: 1, padding: 9 }} onClick={() => setLoopError(null)}>
        다시 시도
      </button>
      {phase !== "gameover" && (
        <button className="hex-btn hex-btn-cyan" style={{ flex: 1, padding: 9 }} onClick={skipRound}>
          이 라운드 건너뛰기
        </button>
      )}
      <button className="hex-btn" style={{ flex: 1, padding: 9 }} onClick={returnToLobby}>
        로비로 나가기
      </button>
    </Panel>
  );
};

interface BoundaryState {
  error: Error | null;
}

/** 화면을 그리다 난 오류를 잡아, 빈 화면 대신 안내를 보여 준다 */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, BoundaryState> {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: unknown): BoundaryState {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error("화면 오류", error, info.componentStack);
  }

  render(): React.ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <Panel title="화면을 그리다 오류가 났습니다" detail={error.message}>
        <button className="hex-btn hex-btn-gold" style={{ flex: 1, padding: 9 }} onClick={() => this.setState({ error: null })}>
          화면 다시 그리기
        </button>
        <button className="hex-btn" style={{ flex: 1, padding: 9 }} onClick={() => window.location.reload()}>
          새로 고침
        </button>
      </Panel>
    );
  }
}
