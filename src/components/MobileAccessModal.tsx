import React, { useEffect, useMemo, useState } from "react";
import { encodeQrMatrix } from "@/utils/qrSvg";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const CLOUD_BASE_URL = "https://wonbin641.github.io/tft-set19-game/";

interface MobileAccessModalProps {
  open: boolean;
  onClose: () => void;
  installPrompt: BeforeInstallPromptEvent | null;
  onTriggerInstall: () => Promise<void>;
}

export const MobileAccessModal: React.FC<MobileAccessModalProps> = ({
  open,
  onClose,
  installPrompt,
  onTriggerInstall,
}) => {
  const [targetType, setTargetType] = useState<"ai_spectate" | "lobby">("ai_spectate");
  const [sourceType, setSourceType] = useState<"cloud" | "lan">("cloud");
  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const [lanEnabled, setLanEnabled] = useState(false);
  const [copied, setCopied] = useState(false);

  const isDesktopElectron = Boolean(window.tftDesktop?.isDesktop);

  useEffect(() => {
    if (!open || !isDesktopElectron || !window.tftDesktop?.getLanStatus) return;
    void window.tftDesktop.getLanStatus().then((st) => {
      setLanEnabled(st.enabled);
      setLanUrls(st.urls);
    });
  }, [open, isDesktopElectron]);

  const handleToggleLan = async () => {
    if (!window.tftDesktop?.toggleLanServer) return;
    const st = await window.tftDesktop.toggleLanServer(!lanEnabled);
    setLanEnabled(st.enabled);
    setLanUrls(st.urls);
    if (st.enabled && st.urls.length > 0) {
      setSourceType("lan");
    } else {
      setSourceType("cloud");
    }
  };

  const activeUrl = useMemo(() => {
    const suffix = targetType === "ai_spectate" ? "?mode=ai_spectate" : "";
    if (sourceType === "lan" && lanEnabled && lanUrls[0]) {
      return `${lanUrls[0]}${suffix}`;
    }
    // 웹 배포 환경에서 열려 있고 localhost가 아니면 현재 주소 우선 활용
    if (
      typeof window !== "undefined" &&
      window.location.protocol === "https:" &&
      !window.location.hostname.includes("127.0.0.1")
    ) {
      const cleanBase = `${window.location.origin}${window.location.pathname}`;
      return `${cleanBase}${suffix}`;
    }
    return `${CLOUD_BASE_URL}${suffix}`;
  }, [targetType, sourceType, lanEnabled, lanUrls]);

  const qrMatrix = useMemo(() => {
    try {
      return encodeQrMatrix(activeUrl);
    } catch {
      return null;
    }
  }, [activeUrl]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore
    }
  };

  return (
    <div className="modal-backdrop" style={{ zIndex: 75 }} onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: 680 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <div>
            <div style={{ fontSize: 11.5, fontWeight: 800, color: "#38bdf8" }}>
              MOBILE PWA & INSTANT QR SPECTATOR
            </div>
            <h2 style={{ fontSize: 21, fontWeight: 900, color: "#fde68a", marginTop: 2 }}>
              📱 휴대폰에서 실행 · 8인 AI 관전 & 앱 설치
            </h2>
          </div>
          <button className="hex-btn" onClick={onClose}>
            ✕ 닫기
          </button>
        </div>

        <p style={{ fontSize: 12.5, color: "#cbd5e1", marginTop: 8, lineHeight: 1.55 }}>
          휴대폰 기본 카메라로 아래 <strong>QR 코드</strong>를 비추거나 링크를 열면, PC 없이도 스마트폰에서 바로{" "}
          <strong>8인 AI 자율 대결(3×3 중앙 빈칸 오버뷰 · 두 손가락 핀치 줌)</strong>을 실행하고 홈 화면 앱으로 설치할 수 있습니다.
        </p>

        {/* 시작 모드 선택 */}
        <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
          <button
            className={`hex-btn ${targetType === "ai_spectate" ? "hex-btn-active" : ""}`}
            style={{ flex: 1, padding: "8px 10px" }}
            onClick={() => setTargetType("ai_spectate")}
          >
            🤖 8인 AI 자율 관전 바로 시작 링크
          </button>
          <button
            className={`hex-btn ${targetType === "lobby" ? "hex-btn-active" : ""}`}
            style={{ flex: 1, padding: "8px 10px" }}
            onClick={() => setTargetType("lobby")}
          >
            ⚔ 은하계 메인 로비(직접 플레이) 링크
          </button>
        </div>

        {/* PC 데스크톱 EXE에서 같은 공유기 Wi-Fi 로컬 서버 옵션 */}
        {isDesktopElectron && (
          <div
            style={{
              marginTop: 10,
              padding: "9px 12px",
              borderRadius: 8,
              background: "rgba(15, 23, 42, 0.85)",
              border: "1px solid rgba(56, 189, 248, 0.3)",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              fontSize: 12,
            }}
          >
            <div style={{ display: "flex", gap: 6 }}>
              <button
                className={`hex-btn ${sourceType === "cloud" ? "hex-btn-cyan" : ""}`}
                onClick={() => setSourceType("cloud")}
              >
                🌐 클라우드 웹앱 (LTE/5G 어디서나)
              </button>
              <button
                className={`hex-btn ${sourceType === "lan" && lanEnabled ? "hex-btn-cyan" : ""}`}
                onClick={() => {
                  if (!lanEnabled) void handleToggleLan();
                  else setSourceType("lan");
                }}
              >
                📡 같은 Wi-Fi 로컬 서버 {lanEnabled ? "(켜짐)" : "(켜기)"}
              </button>
            </div>
            {lanEnabled && (
              <button className="hex-btn hex-btn-crimson" onClick={() => void handleToggleLan()}>
                로컬 서버 끄기
              </button>
            )}
          </div>
        )}

        {/* 중앙 QR 코드 + URL 복사 박스 */}
        <div
          style={{
            marginTop: 14,
            padding: "16px",
            borderRadius: 12,
            background: "rgba(8, 13, 24, 0.92)",
            border: "1px solid rgba(245, 196, 81, 0.4)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 12,
          }}
        >
          {qrMatrix && (
            <div
              style={{
                padding: 12,
                borderRadius: 12,
                background: "#ffffff",
                boxShadow: "0 10px 28px rgba(0, 0, 0, 0.65)",
              }}
            >
              <svg
                width={188}
                height={188}
                viewBox={`0 0 ${qrMatrix.length + 4} ${qrMatrix.length + 4}`}
                shapeRendering="crispEdges"
              >
                <rect width="100%" height="100%" fill="#ffffff" />
                {qrMatrix.map((row, rIdx) =>
                  row.map((dark, cIdx) =>
                    dark ? (
                      <rect
                        key={`${rIdx}_${cIdx}`}
                        x={cIdx + 2}
                        y={rIdx + 2}
                        width={1}
                        height={1}
                        fill="#090d16"
                      />
                    ) : null,
                  ),
                )}
              </svg>
            </div>
          )}

          <div
            style={{
              width: "100%",
              display: "flex",
              gap: 8,
              alignItems: "center",
              flexWrap: "wrap",
            }}
          >
            <input
              type="text"
              readOnly
              value={activeUrl}
              onFocus={(e) => e.currentTarget.select()}
              style={{
                flex: 1,
                minWidth: 200,
                padding: "8px 10px",
                borderRadius: 7,
                background: "#0f172a",
                border: "1px solid rgba(148, 163, 184, 0.35)",
                color: "#fde68a",
                fontSize: 12,
                fontWeight: 700,
              }}
            />
            <button className="hex-btn hex-btn-gold" onClick={() => void handleCopy()}>
              {copied ? "✓ 복사 완료!" : "📋 주소 복사"}
            </button>
          </div>
        </div>

        {/* 휴대폰 홈 화면 전체화면 앱(PWA) 설치 가이드 */}
        <div
          style={{
            marginTop: 14,
            padding: "12px 14px",
            borderRadius: 10,
            background: "rgba(15, 23, 42, 0.86)",
            border: "1px solid rgba(192, 132, 252, 0.35)",
            fontSize: 12,
            lineHeight: 1.6,
            color: "#e2e8f0",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <strong style={{ color: "#e9d5ff", fontSize: 13 }}>
              📲 스마트폰 홈 화면에 진짜 앱처럼 설치하기 (전체화면 실행)
            </strong>
            {installPrompt && (
              <button
                className="hex-btn hex-btn-gold"
                onClick={() => void onTriggerInstall()}
              >
                📲 지금 홈 화면에 앱 설치
              </button>
            )}
          </div>
          <div style={{ marginTop: 4, color: "#cbd5e1" }}>
            • <strong>갤럭시 / Android (Chrome)</strong>: 휴대폰으로 위 주소 접속 후 우측 상단 메뉴(⋮) →{" "}
            <strong>[앱 설치]</strong> 또는 <strong>[홈 화면에 추가]</strong> 탭
          </div>
          <div style={{ color: "#cbd5e1" }}>
            • <strong>아이폰 / iPad (Safari)</strong>: Safari로 위 주소 접속 후 하단 <strong>공유 버튼 [↑]</strong> →{" "}
            <strong>[홈 화면에 추가]</strong> 탭 → 주소창 없는 전체화면 앱으로 실행!
          </div>
          <div style={{ color: "#7dd3fc", marginTop: 3 }}>
            • <strong>휴대폰 터치 조작</strong>: 3×3 오버뷰에서 <strong>두 손가락 핀치 줌(확대/축소)</strong> ·{" "}
            <strong>한 손가락 드래그 이동</strong> · 보드 <strong>두 번 탭(더블탭)</strong> 시 단일 전장 2.5D 클로즈업 전환!
          </div>
        </div>
      </div>
    </div>
  );
};
