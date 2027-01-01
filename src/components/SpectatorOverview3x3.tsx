import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  type ArenaPairingBinding,
  getPlayerMaxInterest,
  useGameStore,
} from "@/store/gameStore";
import type { CombatRuntime } from "@/game/combat";
import { getChampionDef } from "@/game/champions";
import { getItemDef } from "@/game/items";
import {
  getCachedCanvasImage,
  getItemImageUrl,
  getUnitImageUrl,
  subscribeAssetLoads,
} from "@/game/assets";
import { getKdaSpotlightHexes } from "@/game/traits";
import {
  ARENA_COLS,
  ARENA_ROWS,
  BENCH_SLOTS,
  hexToLogical,
  playerBoardToAllyArena,
} from "@/game/hex";
import { useMobileViewport } from "@/hooks/useMobileViewport";
import type { PlayerState, UnitCost } from "@/game/types";

const COST_COLOR: Record<UnitCost, string> = {
  1: "#94a3b8",
  2: "#22c55e",
  3: "#38bdf8",
  4: "#c084fc",
  5: "#f59e0b",
  7: "#fde047",
};

/**
 * 3×3 9칸 그리드 매핑:
 * 가운데 칸 (row=1, col=1, index=4)은 완전히 비워 두고,
 * 바깥 8칸에 8명의 플레이어 전장을 배치합니다.
 */
const GRID_3X3_SLOTS: (number | null)[] = [
  0,
  1,
  2,
  3,
  null, // (1, 1) 정중앙 빈칸!
  4,
  5,
  6,
  7,
];

const SLOT_ROW_COL: Record<number, { r: number; c: number }> = {
  0: { r: 0, c: 0 },
  1: { r: 0, c: 1 },
  2: { r: 0, c: 2 },
  3: { r: 1, c: 0 },
  4: { r: 1, c: 2 },
  5: { r: 2, c: 0 },
  6: { r: 2, c: 1 },
  7: { r: 2, c: 2 },
};

const MAX_LOGICAL_X = 6.5;
const MAX_LOGICAL_Y = 7 * 0.8660254;

function drawTopDownHex(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    const px = cx + rx * Math.cos(angle);
    const py = cy + ry * Math.sin(angle);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** 높은 조감도(High Bird's-Eye Overview) 투영 함수 — 전장 점유율 극대화 */
function projectHighOverview(
  lx: number,
  ly: number,
  width: number,
  height: number,
): { sx: number; sy: number; hexR: number } {
  const padX = width * 0.032;
  const padY = height * 0.048;
  const availW = Math.max(40, width - padX * 2);
  const availH = Math.max(40, height - padY * 2);

  const stepX = availW / 7.02;
  const stepY = availH / 6.35;
  const step = Math.min(stepX, stepY * 1.06);

  const gridW = MAX_LOGICAL_X * step;
  const gridH = MAX_LOGICAL_Y * step * 0.91;
  const originX = (width - gridW) * 0.5;
  const originY = (height - gridH) * 0.5 + 1;

  return {
    sx: originX + lx * step,
    sy: originY + ly * step * 0.91,
    hexR: step * 0.5,
  };
}

interface MiniArenaCellProps {
  player: PlayerState;
  slotNumber: number;
  stage: number;
  phase: string;
  isSelected: boolean;
  compactMobile: boolean;
  runtime: CombatRuntime | null;
  binding?: ArenaPairingBinding;
  combatTickVersion: number;
  assetVer: number;
  onSelect: () => void;
  onEnterSingleView: () => void;
  onFocusZoom: () => void;
}

const MiniArenaCell: React.FC<MiniArenaCellProps> = ({
  player,
  slotNumber,
  stage,
  phase,
  isSelected,
  compactMobile,
  runtime,
  binding,
  combatTickVersion,
  assetVer,
  onSelect,
  onEnterSingleView,
  onFocusZoom,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDead = player.eliminatedRank !== null;
  const isMirrored = binding?.perspective === "enemy";
  const interest = Math.min(
    getPlayerMaxInterest(player),
    Math.floor(Math.max(0, player.gold) / 10),
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.max(120, parent.clientWidth);
    const height = Math.max(80, parent.clientHeight);
    if (
      canvas.width !== Math.floor(width * dpr) ||
      canvas.height !== Math.floor(height * dpr)
    ) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    // 전장 배경 그라데이션
    const bg = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      8,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.65,
    );
    bg.addColorStop(0, isDead ? "rgba(15, 23, 42, 0.45)" : "rgba(26, 43, 78, 0.72)");
    bg.addColorStop(1, "rgba(6, 10, 20, 0.96)");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const rawSpotlights = runtime?.spotlightHexes ?? getKdaSpotlightHexes(stage);
    const spotlights = isMirrored
      ? rawSpotlights.map((h) => ({ row: 7 - h.row, col: 6 - h.col }))
      : rawSpotlights;

    const inCombat =
      Boolean(runtime) && (phase === "combat" || phase === "post_combat") && !isDead;

    // 8×7 육각형 조감도 타일 렌더링
    for (let r = 0; r < ARENA_ROWS; r++) {
      for (let c = 0; c < ARENA_COLS; c++) {
        const isEnemyHalf = r < 4;
        const log = hexToLogical(r, c);
        const pt = projectHighOverview(log.x, log.y, width, height);
        const isSpot = spotlights.some((s) => s.row === r && s.col === c);

        drawTopDownHex(ctx, pt.sx, pt.sy, pt.hexR * 0.96, pt.hexR * 0.88);
        if (isSpot && (!isEnemyHalf || inCombat)) {
          ctx.fillStyle = "rgba(192, 132, 252, 0.25)";
        } else if (isEnemyHalf) {
          ctx.fillStyle = inCombat
            ? "rgba(54, 24, 52, 0.62)"
            : "rgba(15, 23, 42, 0.28)";
        } else {
          ctx.fillStyle = "rgba(18, 35, 64, 0.8)";
        }
        ctx.fill();

        ctx.lineWidth = isSpot ? 1.2 : 0.75;
        ctx.strokeStyle = isSpot
          ? "rgba(232, 121, 249, 0.7)"
          : isEnemyHalf
            ? inCombat
              ? "rgba(244, 114, 182, 0.28)"
              : "rgba(148, 163, 184, 0.1)"
            : "rgba(125, 211, 252, 0.28)";
        ctx.stroke();
      }
    }

    // 중앙 강(전선) 구분선
    const midL = projectHighOverview(-0.2, 3.5 * 0.8660254, width, height);
    const midR = projectHighOverview(6.7, 3.5 * 0.8660254, width, height);
    ctx.save();
    ctx.strokeStyle = inCombat ? "rgba(251, 113, 133, 0.35)" : "rgba(56, 189, 248, 0.25)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(midL.sx, midL.sy);
    ctx.lineTo(midR.sx, midR.sy);
    ctx.stroke();
    ctx.restore();

    const drawMiniUnit = (params: {
      defId: string;
      team: "ally" | "enemy";
      star: 1 | 2 | 3;
      items: string[];
      lx: number;
      ly: number;
      hpRatio: number;
      manaRatio: number;
      maxMana: number;
      castAnim?: number;
    }) => {
      const def = getChampionDef(params.defId);
      if (!def) return;
      const pt = projectHighOverview(params.lx, params.ly, width, height);
      const r =
        pt.hexR * (params.star === 3 ? 0.95 : params.star === 2 ? 0.87 : 0.8);

      // 스킬 시전 파동
      if ((params.castAnim ?? 0) > 0.05 || params.star === 3) {
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, r + 3, 0, Math.PI * 2);
        ctx.strokeStyle =
          (params.castAnim ?? 0) > 0.05 ? def.skill.color : "rgba(250, 204, 21, 0.85)";
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }

      // 초상화 원형 토큰
      const img = getCachedCanvasImage(getUnitImageUrl(def.id));
      ctx.save();
      ctx.beginPath();
      ctx.arc(pt.sx, pt.sy, r, 0, Math.PI * 2);
      ctx.clip();
      if (img) {
        ctx.drawImage(img, pt.sx - r * 1.06, pt.sy - r * 1.06, r * 2.12, r * 2.12);
      } else {
        ctx.fillStyle = def.accentColor;
        ctx.fillRect(pt.sx - r, pt.sy - r, r * 2, r * 2);
      }
      ctx.restore();

      // 코스트 링 + 진영 하단 아크
      ctx.beginPath();
      ctx.arc(pt.sx, pt.sy, r, 0, Math.PI * 2);
      ctx.strokeStyle = COST_COLOR[def.cost] ?? "#94a3b8";
      ctx.lineWidth = params.star >= 2 ? 2.2 : 1.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(pt.sx, pt.sy, r + 1.5, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.strokeStyle = params.team === "ally" ? "#4ade80" : "#fb7185";
      ctx.lineWidth = 1.9;
      ctx.stroke();

      // 상단 미니 체력·마나바 + 성급
      const bw = Math.max(16, r * 2.15);
      const bx = pt.sx - bw * 0.5;
      const by = pt.sy - r - 5.5;
      ctx.fillStyle = "rgba(5, 8, 16, 0.92)";
      ctx.fillRect(bx - 0.5, by - 0.5, bw + 1, 5.2);
      ctx.fillStyle = params.team === "ally" ? "#22c55e" : "#ef4444";
      ctx.fillRect(bx, by, Math.max(0, Math.min(1, params.hpRatio)) * bw, 2.8);
      if (params.maxMana > 0) {
        ctx.fillStyle = "#38bdf8";
        ctx.fillRect(bx, by + 3.0, Math.max(0, Math.min(1, params.manaRatio)) * bw, 1.6);
      }

      if (params.star >= 1) {
        ctx.font = `900 ${Math.max(7.5, Math.round(r * 0.58))}px sans-serif`;
        ctx.textAlign = "center";
        ctx.strokeStyle = "rgba(0,0,0,0.9)";
        ctx.lineWidth = 2;
        ctx.strokeText("★".repeat(params.star), pt.sx, by - 1.5);
        ctx.fillStyle =
          params.star === 3 ? "#fde047" : params.star === 2 ? "#e2e8f0" : "#f59e0b";
        ctx.fillText("★".repeat(params.star), pt.sx, by - 1.5);
      }

      // 실제 장착 아이템 아이콘 이미지 렌더링 (색상 점 대신 선명한 실제 아이템 아이콘!)
      if (params.items.length > 0) {
        const iconSz = Math.max(8.5, r * 0.68);
        const gap = 1.2;
        const totalW = params.items.length * iconSz + (params.items.length - 1) * gap;
        let ix = pt.sx - totalW * 0.5;
        const iy = pt.sy + r - iconSz * 0.42;
        for (const iid of params.items) {
          const iDef = getItemDef(iid);
          const itemImg = getCachedCanvasImage(getItemImageUrl(iid));
          ctx.fillStyle = "#060912";
          ctx.fillRect(ix - 0.8, iy - 0.8, iconSz + 1.6, iconSz + 1.6);
          if (itemImg) {
            ctx.drawImage(itemImg, ix, iy, iconSz, iconSz);
          } else {
            ctx.fillStyle = iDef?.color ?? "#fde047";
            ctx.fillRect(ix, iy, iconSz, iconSz);
          }
          ctx.strokeStyle = iDef?.color ?? "#fde68a";
          ctx.lineWidth = 1;
          ctx.strokeRect(ix, iy, iconSz, iconSz);
          ix += iconSz + gap;
        }
      }

      // 충분한 타일 크기이거나 줌인 시 챔피언 한글 이름 배지 표시
      if (r >= 9.5) {
        const nameY =
          params.items.length > 0 ? pt.sy + r + Math.max(8.5, r * 0.68) * 0.68 + 6 : pt.sy + r + 8.5;
        ctx.font = `800 ${Math.max(7.5, Math.round(r * 0.54))}px Pretendard, sans-serif`;
        ctx.textAlign = "center";
        ctx.strokeStyle = "rgba(3, 6, 14, 0.95)";
        ctx.lineWidth = 2.4;
        ctx.strokeText(def.nameKo, pt.sx, nameY);
        ctx.fillStyle = "#f8fafc";
        ctx.fillText(def.nameKo, pt.sx, nameY);
      }
    };

    if (inCombat && runtime) {
      const alive = runtime.units.filter((u) => u.alive);
      for (const u of alive) {
        const lx = isMirrored ? MAX_LOGICAL_X - u.renderX : u.renderX;
        const ly = isMirrored ? MAX_LOGICAL_Y - u.renderY : u.renderY;
        const team = isMirrored ? (u.team === "ally" ? "enemy" : "ally") : u.team;
        drawMiniUnit({
          defId: u.defId,
          team,
          star: u.star,
          items: u.items,
          lx,
          ly,
          hpRatio: u.hp / Math.max(1, u.maxHp),
          manaRatio: u.maxMana > 0 ? u.mana / u.maxMana : 0,
          maxMana: u.maxMana,
          castAnim: u.castAnimProgress,
        });
      }

      // 실시간 스킬 VFX 렌더링
      for (const v of runtime.vfx) {
        const t = Math.min(1, v.age / Math.max(0.05, v.duration));
        const vx = isMirrored ? MAX_LOGICAL_X - v.x : v.x;
        const vy = isMirrored ? MAX_LOGICAL_Y - v.y : v.y;
        const p1 = projectHighOverview(vx, vy, width, height);
        ctx.save();
        ctx.globalAlpha = Math.max(0, (1 - t) * 0.85);
        if (
          (v.kind === "beam" || v.kind === "lightning") &&
          v.toX !== undefined &&
          v.toY !== undefined
        ) {
          const tx = isMirrored ? MAX_LOGICAL_X - v.toX : v.toX;
          const ty = isMirrored ? MAX_LOGICAL_Y - v.toY : v.toY;
          const p2 = projectHighOverview(tx, ty, width, height);
          ctx.strokeStyle = v.color;
          ctx.lineWidth = v.kind === "beam" ? 2.6 : 1.5;
          ctx.beginPath();
          ctx.moveTo(p1.sx, p1.sy);
          ctx.lineTo(p2.sx, p2.sy);
          ctx.stroke();
        } else {
          const rad = Math.max(4, v.radius * p1.hexR * (0.6 + t * 0.8));
          ctx.beginPath();
          ctx.arc(p1.sx, p1.sy, rad, 0, Math.PI * 2);
          ctx.strokeStyle = v.color;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 실시간 투사체 렌더링
      for (const p of runtime.projectiles) {
        const rawX = p.fromX + (p.toX - p.fromX) * p.progress;
        const rawY = p.fromY + (p.toY - p.fromY) * p.progress;
        const lx = isMirrored ? MAX_LOGICAL_X - rawX : rawX;
        const ly = isMirrored ? MAX_LOGICAL_Y - rawY : rawY;
        const pt = projectHighOverview(lx, ly, width, height);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, Math.max(2, pt.hexR * 0.22), 0, Math.PI * 2);
        ctx.fill();
      }

      // 전투 승패 배지
      if (runtime.finished) {
        const myWin =
          (runtime.winner === "ally" && !isMirrored) ||
          (runtime.winner === "enemy" && isMirrored);
        const isDraw = runtime.winner === "draw";
        ctx.fillStyle = "rgba(5, 9, 18, 0.58)";
        ctx.fillRect(width * 0.28, height * 0.4, width * 0.44, 22);
        ctx.font = "900 11px Pretendard, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = isDraw ? "#fde047" : myWin ? "#4ade80" : "#fb7185";
        ctx.fillText(
          isDraw ? "무승부" : myWin ? "✦ 전투 승리" : "전투 패배",
          width * 0.5,
          height * 0.4 + 15,
        );
      }
    } else if (!isDead) {
      // 정비 단계: 플레이어 배치 기물 렌더링
      const boardUnits = player.units.filter((u) => u.boardPos !== null);
      for (const u of boardUnits) {
        const def = getChampionDef(u.defId);
        if (!def || !u.boardPos) continue;
        const hex = playerBoardToAllyArena(u.boardPos);
        const log = hexToLogical(hex.row, hex.col);
        drawMiniUnit({
          defId: u.defId,
          team: "ally",
          star: u.star,
          items: u.items,
          lx: log.x,
          ly: log.y,
          hpRatio: 1,
          manaRatio: def.maxMana > 0 ? def.startMana / def.maxMana : 0,
          maxMana: def.maxMana,
        });
      }
    } else {
      // 탈락 전략가 워터마크
      ctx.fillStyle = "rgba(4, 7, 15, 0.65)";
      ctx.fillRect(0, 0, width, height);
      ctx.font = "900 14px Pretendard, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#94a3b8";
      ctx.fillText(`💀 최종 ${player.eliminatedRank}위 탈락`, width * 0.5, height * 0.52);
    }

    ctx.restore();
  }, [
    player,
    stage,
    phase,
    runtime,
    binding,
    isMirrored,
    isDead,
    combatTickVersion,
    assetVer,
  ]);

  return (
    <div
      onClick={onSelect}
      onDoubleClick={onEnterSingleView}
      style={{
        display: "flex",
        flexDirection: "column",
        borderRadius: 10,
        overflow: "hidden",
        background: "rgba(10, 16, 30, 0.94)",
        border: isSelected
          ? "2px solid #38bdf8"
          : player.isHuman
            ? "1.8px solid #fbbf24"
            : "1px solid rgba(148, 163, 184, 0.28)",
        boxShadow: isSelected
          ? "0 0 18px rgba(56, 189, 248, 0.35)"
          : "0 6px 18px rgba(0, 0, 0, 0.5)",
        opacity: isDead ? 0.58 : 1,
        cursor: "pointer",
        minWidth: 0,
        minHeight: 0,
      }}
    >
      {/* 상단 플레이어 상태 헤더 */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: compactMobile ? "2px 4px" : "4px 7px",
          background: isSelected
            ? "linear-gradient(90deg, rgba(14,116,144,0.52), rgba(15,23,42,0.92))"
            : "rgba(7, 11, 22, 0.92)",
          borderBottom: "1px solid rgba(148, 163, 184, 0.16)",
          gap: compactMobile ? 3 : 6,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: compactMobile ? 3 : 5, minWidth: 0 }}>
          <span
            style={{
              fontSize: compactMobile ? 8.5 : 10,
              fontWeight: 900,
              padding: compactMobile ? "0 3px" : "1px 5px",
              borderRadius: 4,
              background: player.avatarColor,
              color: "#090d16",
            }}
          >
            #{slotNumber}
          </span>
          <span style={{ fontSize: compactMobile ? 10 : 12 }}>{player.avatarEmoji}</span>
          <span
            style={{
              fontSize: compactMobile ? 9.5 : 11.5,
              fontWeight: 900,
              color: player.isHuman ? "#fde047" : "#f8fafc",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {player.name}
          </span>
          {!compactMobile && player.elo && (
            <span
              style={{
                fontSize: 9.5,
                fontWeight: 800,
                color: "#c084fc",
                background: "rgba(88, 28, 135, 0.38)",
                padding: "0 4px",
                borderRadius: 4,
              }}
            >
              ELO {player.elo}
            </span>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: compactMobile ? 3 : 5, flexShrink: 0 }}>
          {!compactMobile && (
            <span style={{ fontSize: 10, color: "#94a3b8", fontWeight: 700 }}>
              Lv.{player.level}
            </span>
          )}
          <span style={{ fontSize: compactMobile ? 9 : 10.5, color: "#fde047", fontWeight: 800 }}>
            {compactMobile ? `${player.gold}G` : `🪙${player.gold}G`}
            {!compactMobile && (
              <span style={{ fontSize: 9, color: "#94a3b8" }}>(+{interest})</span>
            )}
          </span>
          <span
            style={{
              fontSize: compactMobile ? 9.5 : 11,
              fontWeight: 900,
              padding: compactMobile ? "0 3px" : "0 5px",
              borderRadius: 4,
              background: isDead
                ? "rgba(51,65,85,0.6)"
                : player.hp <= 25
                  ? "rgba(225,29,72,0.35)"
                  : "rgba(22,163,74,0.28)",
              color: isDead ? "#94a3b8" : player.hp <= 25 ? "#fda4af" : "#86efac",
            }}
          >
            {isDead ? `${player.eliminatedRank}위` : `♥${player.hp}`}
          </span>
          {!compactMobile && (
            <button
              className="hex-btn"
              style={{ padding: "1px 5px", fontSize: 9.5 }}
              onClick={(e) => {
                e.stopPropagation();
                onFocusZoom();
              }}
              title="이 전장으로 오버뷰 줌인 포커스"
            >
              🎯
            </button>
          )}
          <button
            className="hex-btn hex-btn-cyan"
            style={{ padding: compactMobile ? "1px 4px" : "1px 5px", fontSize: compactMobile ? 8.5 : 9.5 }}
            onClick={(e) => {
              e.stopPropagation();
              onEnterSingleView();
            }}
            title="2.5D 전체화면 단일 전장으로 확대 관전 (더블탭/더블클릭)"
          >
            {compactMobile ? "🔍" : "🔍 확대"}
          </button>
        </div>
      </div>

      {/* 서브 배너: 목표 메타 덱 & 현재 교전 상대 */}
      {!compactMobile && (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "2px 7px",
            fontSize: 9.5,
            background: "rgba(15, 23, 42, 0.72)",
            color: "#cbd5e1",
            borderBottom: "1px solid rgba(148,163,184,0.1)",
          }}
        >
          <span
            style={{
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              color: "#7dd3fc",
              fontWeight: 700,
            }}
          >
            {player.isHuman ? "👑 직접 플레이" : `🎯 ${player.aiCompNameKo ?? "유연 운영"}`}
          </span>
          <span
            style={{
              whiteSpace: "nowrap",
              color:
                phase === "combat" && binding
                  ? binding.isPve
                    ? "#fde047"
                    : "#fda4af"
                  : "#94a3b8",
              fontWeight: 700,
            }}
          >
            {phase === "combat" && binding && !isDead
              ? binding.isPve
                ? `🐉 ${binding.opponentName}`
                : `${binding.isHome ? "🏠 홈" : "🚀 원정"} vs ${binding.opponentName}`
              : player.streak >= 2
                ? `🔥 ${player.streak}연승`
                : player.streak <= -2
                  ? `💧 ${Math.abs(player.streak)}연패`
                  : "정비 중"}
          </span>
        </div>
      )}

      {/* 중앙 8×7 조감도 캔버스 */}
      <div style={{ flex: 1, minHeight: 0, position: "relative" }}>
        <canvas
          ref={canvasRef}
          style={{ width: "100%", height: "100%", display: "block" }}
        />
      </div>

      {/* 하단 실시간 전장 배치 챔피언 & 장착 아이템 로스터 바 (모바일·데스크톱 공통 고시인성!) */}
      <div
        style={{
          minHeight: compactMobile ? 26 : 38,
          display: "flex",
          alignItems: "center",
          gap: compactMobile ? 3 : 4,
          padding: compactMobile ? "2px 4px" : "3px 6px",
          background: "rgba(6, 10, 19, 0.96)",
          borderTop: "1px solid rgba(148, 163, 184, 0.2)",
          overflowX: "auto",
        }}
      >
        {(() => {
          const sourceUnits =
            player.units.length > 0 ? player.units : player.finalUnitsSnapshot ?? [];
          const deployed = sourceUnits
            .filter((u) => u.boardPos !== null)
            .sort(
              (a, b) =>
                b.items.length * 18 +
                b.star * 15 +
                (getChampionDef(b.defId)?.cost ?? 1) * 4 -
                (a.items.length * 18 + a.star * 15 + (getChampionDef(a.defId)?.cost ?? 1) * 4),
            );
          if (deployed.length === 0) {
            return (
              <span style={{ fontSize: 9.5, color: "#64748b" }}>
                {isDead ? `최종 ${player.eliminatedRank}위` : "배치 기물 없음"}
              </span>
            );
          }
          return deployed.map((u) => {
            const def = getChampionDef(u.defId);
            if (!def) return null;
            const cCol = COST_COLOR[def.cost];
            return (
              <div
                key={u.uid}
                title={`${def.nameKo} ${"★".repeat(u.star)}${
                  u.items.length > 0
                    ? ` — ${u.items.map((iid) => getItemDef(iid)?.nameKo ?? iid).join(", ")}`
                    : ""
                }`}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 3,
                  padding: compactMobile ? "1px 3px" : "2px 5px",
                  borderRadius: 5,
                  background: "rgba(15, 23, 42, 0.94)",
                  border: `1px solid ${u.items.length > 0 ? cCol : "rgba(148,163,184,0.28)"}`,
                  flexShrink: 0,
                }}
              >
                <div
                  style={{
                    position: "relative",
                    width: compactMobile ? 19 : 24,
                    height: compactMobile ? 19 : 24,
                  }}
                >
                  <img
                    src={getUnitImageUrl(def.id)}
                    alt={def.nameKo}
                    style={{
                      width: "100%",
                      height: "100%",
                      borderRadius: 4,
                      objectFit: "cover",
                      border: `1.5px solid ${cCol}`,
                    }}
                  />
                  <span
                    style={{
                      position: "absolute",
                      left: 1,
                      top: -2,
                      fontSize: compactMobile ? 7 : 8,
                      fontWeight: 900,
                      color: u.star === 3 ? "#fde047" : u.star === 2 ? "#e2e8f0" : "#f59e0b",
                      textShadow: "0 1px 2px #000",
                    }}
                  >
                    {"★".repeat(u.star)}
                  </span>
                </div>

                {!compactMobile && (
                  <span
                    style={{
                      fontSize: 9.8,
                      fontWeight: 800,
                      color: "#f8fafc",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {def.nameKo}
                  </span>
                )}

                {u.items.length > 0 && (
                  <div style={{ display: "flex", gap: 1.5 }}>
                    {u.items.map((iid, iIdx) => (
                      <img
                        key={`${iid}_${iIdx}`}
                        src={getItemImageUrl(iid)}
                        alt={getItemDef(iid)?.nameKo ?? ""}
                        style={{
                          width: compactMobile ? 12 : 15,
                          height: compactMobile ? 12 : 15,
                          borderRadius: 3,
                          background: "#090d16",
                          border: `1px solid ${getItemDef(iid)?.color ?? "#fde047"}`,
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          });
        })()}
      </div>
    </div>
  );
};

export const SpectatorOverview3x3: React.FC = () => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const { isMobile } = useMobileViewport();
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [assetVer, setAssetVer] = useState(0);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{
    startDist: number;
    startZoom: number;
    startMidX: number;
    startMidY: number;
    startPanX: number;
    startPanY: number;
  } | null>(null);
  const lastTapRef = useRef<{ playerId: string; ts: number } | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    originPanX: number;
    originPanY: number;
  }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    originPanX: 0,
    originPanY: 0,
  });

  useEffect(() => {
    return subscribeAssetLoads(() => setAssetVer((v) => v + 1));
  }, []);

  const players = useGameStore((s) => s.players);
  const stage = useGameStore((s) => s.stage);
  const phase = useGameStore((s) => s.phase);
  const scoutingPlayerId = useGameStore((s) => s.scoutingPlayerId);
  const activeCombats = useGameStore((s) => s.activeCombats);
  const playerCombats = useGameStore((s) => s.playerCombats);
  const combatTickVersion = useGameStore((s) => s.combatTickVersion);
  const scoutPlayer = useGameStore((s) => s.scoutPlayer);
  const setCameraView = useGameStore((s) => s.setCameraView);

  const clampZoom = (z: number) => Number(Math.min(3.5, Math.max(0.65, z)).toFixed(3));

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  /** 특정 슬롯(0..7)의 보드가 화면 중앙에 크게 확대되도록 줌 & 패닝 포커스! */
  const focusZoomOnSlot = (playerIdx: number) => {
    const vp = viewportRef.current;
    const rc = SLOT_ROW_COL[playerIdx];
    if (!vp || !rc) return;
    const targetZoom = 2.15;
    const rect = vp.getBoundingClientRect();
    // 3×3 그리드에서 각 셀 중심 오프셋: col 0 -> -1/3, col 1 -> 0, col 2 -> +1/3
    const normOffsetX = (rc.c - 1) / 3;
    const normOffsetY = (rc.r - 1) / 3;
    setZoom(targetZoom);
    setPan({
      x: -normOffsetX * rect.width * targetZoom,
      y: -normOffsetY * rect.height * targetZoom,
    });
    const targetPlayer = players[playerIdx];
    if (targetPlayer) scoutPlayer(targetPlayer.id);
  };

  // 마우스 휠 커서 기준 부드러운 확대/축소
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const vp = viewportRef.current;
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    const cursorOffsetX = e.clientX - (rect.left + rect.width * 0.5);
    const cursorOffsetY = e.clientY - (rect.top + rect.height * 0.5);

    const factor = e.deltaY < 0 ? 1.14 : 0.88;
    const nextZoom = clampZoom(zoom * factor);
    const ratio = nextZoom / zoom;

    setZoom(nextZoom);
    if (nextZoom <= 1.01 && factor < 1) {
      setPan({ x: pan.x * 0.5, y: pan.y * 0.5 });
    } else {
      setPan({
        x: cursorOffsetX - (cursorOffsetX - pan.x) * ratio,
        y: cursorOffsetY - (cursorOffsetY - pan.y) * ratio,
      });
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button, input")) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // 휴대폰 두 손가락 핀치 줌 시작!
    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) * 0.5;
      const midY = (pts[0].y + pts[1].y) * 0.5;
      pinchRef.current = {
        startDist: Math.max(20, dist),
        startZoom: zoom,
        startMidX: midX,
        startMidY: midY,
        startPanX: pan.x,
        startPanY: pan.y,
      };
      dragStateRef.current.active = false;
      dragStateRef.current.moved = true;
      return;
    }

    pinchRef.current = null;
    dragStateRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      originPanX: pan.x,
      originPanY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // 두 손가락 핀치 확대/축소 + 중심점 패닝 동시 처리!
    if (pointersRef.current.size >= 2 && pinchRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) * 0.5;
      const midY = (pts[0].y + pts[1].y) * 0.5;

      const vp = viewportRef.current;
      const rect = vp?.getBoundingClientRect();
      const centerX = rect ? rect.left + rect.width * 0.5 : window.innerWidth * 0.5;
      const centerY = rect ? rect.top + rect.height * 0.5 : window.innerHeight * 0.5;

      const pinch = pinchRef.current;
      const nextZoom = clampZoom(pinch.startZoom * (dist / pinch.startDist));
      const ratio = nextZoom / pinch.startZoom;

      const anchorX = pinch.startMidX - centerX;
      const anchorY = pinch.startMidY - centerY;
      const scaledPanX = anchorX - (anchorX - pinch.startPanX) * ratio;
      const scaledPanY = anchorY - (anchorY - pinch.startPanY) * ratio;

      setZoom(nextZoom);
      setPan({
        x: scaledPanX + (midX - pinch.startMidX),
        y: scaledPanY + (midY - pinch.startMidY),
      });
      dragStateRef.current.moved = true;
      return;
    }

    const st = dragStateRef.current;
    if (!st.active) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (Math.hypot(dx, dy) >= 7) {
      st.moved = true;
    }
    if (st.moved) {
      setPan({
        x: st.originPanX + dx,
        y: st.originPanY + dy,
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      dragStateRef.current.active = false;
    }
  };

  const zoomPct = useMemo(() => Math.round(zoom * 100), [zoom]);

  return (
    <div
      ref={viewportRef}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerUp}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        overflow: "hidden",
        touchAction: "none",
        background:
          "radial-gradient(circle at 50% 50%, rgba(15, 23, 42, 0.45) 0%, rgba(4, 7, 15, 0.96) 100%)",
        cursor: dragStateRef.current.moved ? "grabbing" : zoom > 1.02 ? "grab" : "default",
      }}
    >
      {/* 상단 플로팅 줌/패닝 & 8보드 포커스 컨트롤 독 */}
      <div
        style={{
          position: "absolute",
          top: isMobile ? 5 : 8,
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 18,
          maxWidth: "calc(100% - 14px)",
          overflowX: "auto",
          display: "flex",
          alignItems: "center",
          gap: isMobile ? 4 : 7,
          padding: isMobile ? "3px 9px" : "5px 12px",
          borderRadius: 999,
          background: "rgba(9, 14, 26, 0.92)",
          border: "1px solid rgba(245, 196, 81, 0.45)",
          boxShadow: "0 8px 24px rgba(0, 0, 0, 0.65)",
          backdropFilter: "blur(8px)",
        }}
      >
        {!isMobile && (
          <span style={{ fontSize: 11.5, fontWeight: 900, color: "#fde68a", whiteSpace: "nowrap" }}>
            ⊞ 3×3 8인 하이 오버뷰
          </span>
        )}

        <button
          className="hex-btn"
          style={{ padding: "2px 7px", fontSize: 11 }}
          onClick={() => setZoom((z) => clampZoom(z * 0.85))}
          title="축소"
        >
          ➖
        </button>

        {!isMobile && (
          <input
            type="range"
            min={65}
            max={350}
            value={zoomPct}
            onChange={(e) => setZoom(clampZoom(Number(e.target.value) / 100))}
            style={{ width: 92, accentColor: "#38bdf8", cursor: "pointer" }}
            title="마우스 휠 또는 두 손가락 핀치로 원하는 보드를 확대·축소할 수 있습니다"
          />
        )}

        <span
          style={{
            minWidth: 38,
            textAlign: "center",
            fontSize: isMobile ? 10.5 : 11,
            fontWeight: 800,
            color: "#38bdf8",
          }}
        >
          {zoomPct}%
        </span>

        <button
          className="hex-btn"
          style={{ padding: "2px 7px", fontSize: 11 }}
          onClick={() => setZoom((z) => clampZoom(z * 1.18))}
          title="확대"
        >
          ➕
        </button>

        <button
          className="hex-btn"
          style={{ padding: "2px 7px", fontSize: 10.5, whiteSpace: "nowrap" }}
          onClick={resetView}
          title="전체 3×3 조감도 100% 정렬 복귀"
        >
          {isMobile ? "⟲100%" : "⟲ 전체 맞춤"}
        </button>

        <div
          style={{
            width: 1,
            height: 15,
            background: "rgba(148, 163, 184, 0.3)",
            margin: "0 1px",
            flexShrink: 0,
          }}
        />

        <div style={{ display: "flex", gap: 3, flexShrink: 0 }}>
          {players.map((p, idx) => (
            <button
              key={p.id}
              className={`hex-btn ${scoutingPlayerId === p.id ? "hex-btn-active" : ""}`}
              style={{ padding: isMobile ? "2px 5px" : "2px 6px", fontSize: 10 }}
              onClick={() => focusZoomOnSlot(idx)}
              title={`#${idx + 1} ${p.name} 보드로 215% 줌인 포커스`}
            >
              {idx + 1}
            </button>
          ))}
        </div>
      </div>

      {/* 3×3 9칸 그리드 캔버스 평면 (정중앙 5번째 칸은 비워 둠!) */}
      <div
        style={{
          width: "100%",
          height: "100%",
          padding: isMobile ? "36px 5px 5px" : "44px 10px 10px",
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: "center center",
          transition:
            dragStateRef.current.active || pinchRef.current ? "none" : "transform 0.11s ease-out",
          display: "grid",
          gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
          gridTemplateRows: "repeat(3, minmax(0, 1fr))",
          gap: isMobile ? 5 : 9,
        }}
      >
        {GRID_3X3_SLOTS.map((playerIndex, cellIdx) => {
          // 정중앙 (1, 1) 칸은 요청대로 완전히 비워 둠!
          if (playerIndex === null) {
            return (
              <div
                key={`empty_center_${cellIdx}`}
                aria-label="empty-center-cell"
                style={{
                  borderRadius: 12,
                  border: "1px dashed rgba(148, 163, 184, 0.12)",
                  background: "transparent",
                  pointerEvents: "none",
                }}
              />
            );
          }

          const p = players[playerIndex];
          if (!p) {
            return <div key={`missing_${cellIdx}`} />;
          }

          const binding = playerCombats[p.id];
          const rt = binding ? activeCombats[binding.runtimeId] ?? null : null;

          return (
            <MiniArenaCell
              key={p.id}
              player={p}
              slotNumber={playerIndex + 1}
              stage={stage}
              phase={phase}
              isSelected={scoutingPlayerId === p.id}
              compactMobile={isMobile}
              runtime={rt}
              binding={binding}
              combatTickVersion={combatTickVersion}
              assetVer={assetVer}
              onSelect={() => {
                if (dragStateRef.current.moved) return;
                const now = performance.now();
                const last = lastTapRef.current;
                if (last && last.playerId === p.id && now - last.ts < 320) {
                  lastTapRef.current = null;
                  scoutPlayer(p.id);
                  setCameraView("single");
                  return;
                }
                lastTapRef.current = { playerId: p.id, ts: now };
                scoutPlayer(p.id);
              }}
              onFocusZoom={() => focusZoomOnSlot(playerIndex)}
              onEnterSingleView={() => {
                scoutPlayer(p.id);
                setCameraView("single");
              }}
            />
          );
        })}
      </div>
    </div>
  );
};
