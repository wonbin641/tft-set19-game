import React, { useEffect, useRef, useState } from "react";
import { useGameStore } from "@/store/gameStore";
import { getChampionDef } from "@/game/champions";
import { getItemDef } from "@/game/items";
import { getKdaSpotlightHexes } from "@/game/traits";
import {
  ARENA_COLS,
  ARENA_ROWS,
  hexDistance,
  hexToLogical,
  playerBoardToAllyArena,
  playerBoardToEnemyArena,
} from "@/game/hex";
import type { ArenaHex, CombatUnitSnapshot, OwnedUnit, UnitCost } from "@/game/types";

const COST_COLOR: Record<UnitCost, string> = {
  1: "#94a3b8",
  2: "#22c55e",
  3: "#38bdf8",
  4: "#c084fc",
  5: "#f59e0b",
  7: "#fde047",
};

interface ScreenPt {
  sx: number;
  sy: number;
  scale: number;
}

/**
 * 논리 전장 좌표(lx: 0..6.5, ly: 0..6.06)를 2.5D 아이소메트릭 원근 화면 좌표로 투영
 */
function projectLogicalToScreen(
  lx: number,
  ly: number,
  width: number,
  height: number,
): ScreenPt {
  const normY = ly / (7 * 0.8660254); // 0(최상단 적 후열) .. 1(최하단 아군 후열)
  // 상단은 살짝 좁고 하단은 넓어지는 2.5D 사다리꼴 원근감
  const perspectiveScale = 0.82 + normY * 0.26;
  const usableH = Math.min(height * 0.82, width * 0.56);
  const baseHexW = Math.min((width * 0.78) / 7.4, usableH / 5.4);

  const centerX = width * 0.5;
  const topY = (height - usableH) * 0.5 + 16;

  const dx = (lx - 3.25) * baseHexW * perspectiveScale;
  // 원근 Y 압축 (상단일수록 약간 조밀)
  const perspY = Math.pow(Math.max(0, normY), 1.08) * usableH;

  return {
    sx: centerX + dx,
    sy: topY + perspY,
    scale: (baseHexW / 68) * perspectiveScale,
  };
}

function drawHexPolygon(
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

export const ArenaCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoverHex, setHoverHex] = useState<ArenaHex | null>(null);
  const [draggingUnit, setDraggingUnit] = useState<{
    uid: string;
    team: "ally" | "enemy";
    mouseX: number;
    mouseY: number;
  } | null>(null);

  const mode = useGameStore((s) => s.mode);
  const phase = useGameStore((s) => s.phase);
  const stage = useGameStore((s) => s.stage);
  const players = useGameStore((s) => s.players);
  const humanPlayerId = useGameStore((s) => s.humanPlayerId);
  const scoutingPlayerId = useGameStore((s) => s.scoutingPlayerId);
  const lootOrbs = useGameStore((s) => s.lootOrbs);
  const combat = useGameStore((s) => s.combat);
  const combatTickVersion = useGameStore((s) => s.combatTickVersion);
  const selectedUnitUid = useGameStore((s) => s.selectedUnitUid);
  const selectedItemBenchIndex = useGameStore((s) => s.selectedItemBenchIndex);
  const sandboxAllyUnits = useGameStore((s) => s.sandboxAllyUnits);
  const sandboxEnemyUnits = useGameStore((s) => s.sandboxEnemyUnits);

  const moveUnitToBoard = useGameStore((s) => s.moveUnitToBoard);
  const selectUnit = useGameStore((s) => s.selectUnit);
  const equipItemOnUnit = useGameStore((s) => s.equipItemOnUnit);
  const collectLootOrb = useGameStore((s) => s.collectLootOrb);
  const sellUnit = useGameStore((s) => s.sellUnit);
  const sandboxMoveUnit = useGameStore((s) => s.sandboxMoveUnit);
  const sandboxRemoveUnit = useGameStore((s) => s.sandboxRemoveUnit);

  // 마우스 좌표에서 가장 가까운 육각형 칸 역탐색
  const pickHexAt = (mx: number, my: number): ArenaHex | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    let best: ArenaHex | null = null;
    let bestDist = Infinity;

    for (let r = 0; r < ARENA_ROWS; r++) {
      for (let c = 0; c < ARENA_COLS; c++) {
        const log = hexToLogical(r, c);
        const pt = projectLogicalToScreen(log.x, log.y, rect.width, rect.height);
        const dx = mx - pt.sx;
        const dy = (my - pt.sy) * 1.28; // 2.5D 세로 압축 보정
        const d = Math.hypot(dx, dy);
        if (d < 36 * pt.scale && d < bestDist) {
          bestDist = d;
          best = { row: r, col: c };
        }
      }
    }
    return best;
  };

  // 현재 준비 단계(비전투)에서 전장에 표시할 아군/적군 유닛 계산
  const getPlanningDisplayUnits = (): {
    allyUnits: OwnedUnit[];
    enemyUnits: OwnedUnit[];
    isScoutingOther: boolean;
  } => {
    if (mode === "sandbox") {
      return {
        allyUnits: sandboxAllyUnits,
        enemyUnits: sandboxEnemyUnits,
        isScoutingOther: false,
      };
    }
    const viewed = players.find((p) => p.id === scoutingPlayerId) ?? players.find((p) => p.id === humanPlayerId);
    const isScoutingOther = Boolean(viewed && viewed.id !== humanPlayerId);
    return {
      allyUnits: viewed ? viewed.units.filter((u) => u.boardPos !== null) : [],
      enemyUnits: [],
      isScoutingOther,
    };
  };

  const findPlanningUnitAtHex = (hex: ArenaHex): { unit: OwnedUnit; team: "ally" | "enemy" } | null => {
    const { allyUnits, enemyUnits } = getPlanningDisplayUnits();
    if (hex.row >= 4) {
      const pRow = hex.row - 4;
      const u = allyUnits.find((x) => x.boardPos?.row === pRow && x.boardPos?.col === hex.col);
      return u ? { unit: u, team: "ally" } : null;
    }
    if (mode === "sandbox" && hex.row <= 3) {
      const eRow = 3 - hex.row;
      const eCol = 6 - hex.col;
      const u = enemyUnits.find((x) => x.boardPos?.row === eRow && x.boardPos?.col === eCol);
      return u ? { unit: u, team: "enemy" } : null;
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    // 1) 전리품 구슬 클릭 수령 체크
    if (mode === "tournament" && lootOrbs.length > 0) {
      for (const orb of lootOrbs) {
        const log = hexToLogical(orb.arenaRow, orb.arenaCol);
        const pt = projectLogicalToScreen(log.x, log.y, rect.width, rect.height);
        if (Math.hypot(mx - pt.sx, my - pt.sy) <= 34 * pt.scale) {
          collectLootOrb(orb.id);
          return;
        }
      }
    }

    const hex = pickHexAt(mx, my);
    if (!hex) {
      selectUnit(null);
      return;
    }

    // 전투 진행 중이면 유닛 클릭 시 인스펙터 선택만 수행
    if (combat && (mode === "sandbox" || phase === "combat" || phase === "post_combat")) {
      const clickedCombatUnit = combat.units.find(
        (u) => u.alive && u.row === hex.row && u.col === hex.col,
      );
      selectUnit(clickedCombatUnit?.uid ?? null);
      return;
    }

    const found = findPlanningUnitAtHex(hex);
    const { isScoutingOther } = getPlanningDisplayUnits();

    // 우클릭: 빠른 판매(토너먼트 대기/준비) 또는 삭제(샌드박스)
    if (e.button === 2 && found && !isScoutingOther) {
      if (mode === "sandbox") {
        sandboxRemoveUnit(found.team, found.unit.uid);
      } else if (phase === "planning") {
        sellUnit(found.unit.uid);
      }
      return;
    }

    // 아이템 대기석에서 아이템이 선택된 상태로 아군 유닛을 클릭하면 즉시 장착/합성!
    if (
      mode === "tournament" &&
      !isScoutingOther &&
      selectedItemBenchIndex !== null &&
      found &&
      found.team === "ally"
    ) {
      equipItemOnUnit(found.unit.uid, selectedItemBenchIndex);
      return;
    }

    // 이미 선택된 유닛(대기석 유닛 포함)이 있고 빈 칸/다른 칸을 클릭한 경우 이동!
    if (selectedUnitUid && !isScoutingOther) {
      if (mode === "tournament" && phase === "planning" && hex.row >= 4) {
        if (!found || found.unit.uid !== selectedUnitUid) {
          moveUnitToBoard(selectedUnitUid, { row: hex.row - 4, col: hex.col });
          return;
        }
      } else if (mode === "sandbox" && !combat) {
        const isSelectedAlly = sandboxAllyUnits.some((u) => u.uid === selectedUnitUid);
        const isSelectedEnemy = sandboxEnemyUnits.some((u) => u.uid === selectedUnitUid);
        if (isSelectedAlly && hex.row >= 4) {
          sandboxMoveUnit("ally", selectedUnitUid, { row: hex.row - 4, col: hex.col });
          return;
        }
        if (isSelectedEnemy && hex.row <= 3) {
          sandboxMoveUnit("enemy", selectedUnitUid, { row: 3 - hex.row, col: 6 - hex.col });
          return;
        }
      }
    }

    if (found) {
      selectUnit(found.unit.uid);
      if (!isScoutingOther && (mode === "sandbox" || phase === "planning")) {
        setDraggingUnit({
          uid: found.unit.uid,
          team: found.team,
          mouseX: mx,
          mouseY: my,
        });
      }
    } else {
      selectUnit(null);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    setHoverHex(pickHexAt(mx, my));
    if (draggingUnit) {
      setDraggingUnit((prev) => (prev ? { ...prev, mouseX: mx, mouseY: my } : null));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingUnit) return;
    const canvas = canvasRef.current;
    if (canvas) {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const dropHex = pickHexAt(mx, my);
      if (dropHex) {
        if (mode === "tournament" && phase === "planning" && dropHex.row >= 4) {
          moveUnitToBoard(draggingUnit.uid, { row: dropHex.row - 4, col: dropHex.col });
        } else if (mode === "sandbox" && !combat) {
          if (draggingUnit.team === "ally" && dropHex.row >= 4) {
            sandboxMoveUnit("ally", draggingUnit.uid, { row: dropHex.row - 4, col: dropHex.col });
          } else if (draggingUnit.team === "enemy" && dropHex.row <= 3) {
            sandboxMoveUnit("enemy", draggingUnit.uid, {
              row: 3 - dropHex.row,
              col: 6 - dropHex.col,
            });
          }
        }
      }
    }
    setDraggingUnit(null);
  };

  // HTML5 드래그 앤 드롭 (하단 대기석 기물 / 아이템 슬롯 -> 전장 육각형 직접 드롭 지원!)
  const handleDragOver = (e: React.DragEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    setHoverHex(pickHexAt(e.clientX - rect.left, e.clientY - rect.top));
  };

  const handleDrop = (e: React.DragEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dropHex = pickHexAt(e.clientX - rect.left, e.clientY - rect.top);
    if (!dropHex) return;

    const unitUid = e.dataTransfer.getData("application/tft-unit");
    const itemBenchStr = e.dataTransfer.getData("application/tft-item-index");

    if (unitUid && mode === "tournament" && phase === "planning" && dropHex.row >= 4) {
      moveUnitToBoard(unitUid, { row: dropHex.row - 4, col: dropHex.col });
      return;
    }

    if (itemBenchStr !== "" && mode === "tournament") {
      const itemIdx = Number(itemBenchStr);
      const found = findPlanningUnitAtHex(dropHex);
      if (!Number.isNaN(itemIdx) && found && found.team === "ally") {
        equipItemOnUnit(found.unit.uid, itemIdx);
      }
    }
  };

  // 2.5D 전장 렌더링 루프
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const dpr = window.devicePixelRatio || 1;
    const width = parent.clientWidth;
    const height = parent.clientHeight;
    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    // 1) 세트 19 프리즘 투어 무대 배경 글로우
    const stageGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.42,
      30,
      width * 0.5,
      height * 0.48,
      Math.max(width, height) * 0.62,
    );
    stageGrad.addColorStop(0, "rgba(30, 46, 86, 0.55)");
    stageGrad.addColorStop(0.55, "rgba(12, 19, 38, 0.72)");
    stageGrad.addColorStop(1, "rgba(5, 8, 16, 0.95)");
    ctx.fillStyle = stageGrad;
    ctx.fillRect(0, 0, width, height);

    // 중앙 진영 분리선 (네온 리버 라인)
    const riverLeft = projectLogicalToScreen(-0.3, 3.5 * 0.866, width, height);
    const riverRight = projectLogicalToScreen(6.8, 3.5 * 0.866, width, height);
    ctx.save();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.28)";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(riverLeft.sx, riverLeft.sy);
    ctx.lineTo(riverRight.sx, riverRight.sy);
    ctx.stroke();
    ctx.restore();

    const spotlights = combat?.spotlightHexes ?? getKdaSpotlightHexes(stage);

    // 선택된 유닛의 공격 사거리 표시용 기준 칸
    let selectedHexForRange: { hex: ArenaHex; range: number } | null = null;
    if (!combat && selectedUnitUid) {
      const { allyUnits, enemyUnits } = getPlanningDisplayUnits();
      const au = allyUnits.find((u) => u.uid === selectedUnitUid);
      if (au && au.boardPos) {
        const def = getChampionDef(au.defId);
        selectedHexForRange = {
          hex: playerBoardToAllyArena(au.boardPos),
          range: def?.range ?? 1,
        };
      } else {
        const eu = enemyUnits.find((u) => u.uid === selectedUnitUid);
        if (eu && eu.boardPos) {
          const def = getChampionDef(eu.defId);
          selectedHexForRange = {
            hex: playerBoardToEnemyArena(eu.boardPos),
            range: def?.range ?? 1,
          };
        }
      }
    }

    // 2) 8×7 2.5D 아이소메트릭 육각형 타일 렌더링
    for (let r = 0; r < ARENA_ROWS; r++) {
      for (let c = 0; c < ARENA_COLS; c++) {
        const isEnemyHalf = r < 4;
        // 토너먼트 준비 단계에서는 아군 4×7을 선명하게, 적군 4×7은 은은한 무대 타일로 표현
        const dimEnemy = mode === "tournament" && !combat && isEnemyHalf;
        const log = hexToLogical(r, c);
        const pt = projectLogicalToScreen(log.x, log.y, width, height);
        const rx = 34 * pt.scale;
        const ry = 26 * pt.scale;

        const isHovered = hoverHex?.row === r && hoverHex?.col === c;
        const isSpotlight = spotlights.some((s) => s.row === r && s.col === c);
        const inRange =
          selectedHexForRange &&
          hexDistance(selectedHexForRange.hex, { row: r, col: c }) <= selectedHexForRange.range;

        // 2.5D 타일 측면 두께 음영
        drawHexPolygon(ctx, pt.sx, pt.sy + 4 * pt.scale, rx, ry);
        ctx.fillStyle = dimEnemy ? "rgba(8, 12, 22, 0.35)" : "rgba(6, 10, 20, 0.85)";
        ctx.fill();

        // 상판 타일
        drawHexPolygon(ctx, pt.sx, pt.sy, rx, ry);
        if (isHovered) {
          ctx.fillStyle =
            isEnemyHalf && mode !== "sandbox"
              ? "rgba(244, 63, 94, 0.22)"
              : "rgba(56, 189, 248, 0.34)";
        } else if (isSpotlight && !dimEnemy) {
          ctx.fillStyle = "rgba(192, 132, 252, 0.22)";
        } else if (inRange) {
          ctx.fillStyle = "rgba(250, 204, 21, 0.14)";
        } else {
          ctx.fillStyle = isEnemyHalf
            ? dimEnemy
              ? "rgba(15, 23, 42, 0.32)"
              : "rgba(40, 22, 46, 0.62)"
            : "rgba(18, 32, 58, 0.78)";
        }
        ctx.fill();

        ctx.lineWidth = isHovered ? 2.2 : isSpotlight && !dimEnemy ? 1.8 : 1.1;
        ctx.strokeStyle = isHovered
          ? "#fde047"
          : isSpotlight && !dimEnemy
            ? "rgba(216, 180, 254, 0.75)"
            : isEnemyHalf
              ? dimEnemy
                ? "rgba(148, 163, 184, 0.11)"
                : "rgba(244, 114, 182, 0.32)"
              : "rgba(125, 211, 252, 0.32)";
        ctx.stroke();

        // K/DA 스포트라이트 무대 문양 표시
        if (isSpotlight && !dimEnemy) {
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(pt.sx, pt.sy, rx * 0.45, ry * 0.45, 0, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(232, 121, 249, 0.55)";
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // 3) PvE 전리품 구슬(Loot Orbs) 렌더링
    for (const orb of lootOrbs) {
      const log = hexToLogical(orb.arenaRow, orb.arenaCol);
      const pt = projectLogicalToScreen(log.x, log.y, width, height);
      const r = 18 * pt.scale;
      const orbColor =
        orb.rarity === "gold"
          ? "#fde047"
          : orb.rarity === "blue"
            ? "#38bdf8"
            : "#cbd5e1";

      ctx.save();
      const g = ctx.createRadialGradient(pt.sx - 4, pt.sy - 10, 2, pt.sx, pt.sy - 6, r * 1.4);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.45, orbColor);
      g.addColorStop(1, "rgba(15, 23, 42, 0.1)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(pt.sx, pt.sy - 6, r * 1.25, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#0f172a";
      ctx.font = `800 ${Math.round(10.5 * pt.scale)}px Pretendard, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("클릭!", pt.sx, pt.sy - 3);

      ctx.fillStyle = orbColor;
      ctx.font = `700 ${Math.round(11 * pt.scale)}px Pretendard, sans-serif`;
      ctx.fillText(orb.labelKo, pt.sx, pt.sy + 18 * pt.scale);
      ctx.restore();
    }

    // 4) 유닛 렌더링 헬퍼 (준비 단계 및 실시간 전투 공통 고품질 2.5D 토큰)
    const drawUnitToken = (params: {
      uid: string;
      defId: string;
      team: "ally" | "enemy";
      star: 1 | 2 | 3;
      items: string[];
      lx: number;
      ly: number;
      hpRatio: number;
      shieldRatio: number;
      maxHp: number;
      manaRatio: number;
      maxMana: number;
      stunned?: boolean;
      burning?: boolean;
      stealthed?: boolean;
      attackAnim?: number;
      castAnim?: number;
      facingLeft?: boolean;
    }) => {
      const def = getChampionDef(params.defId);
      if (!def) return;

      const pt = projectLogicalToScreen(params.lx, params.ly, width, height);
      const starSizeMult = params.star === 3 ? 1.24 : params.star === 2 ? 1.11 : 1.0;
      const s = pt.scale * starSizeMult;

      // 공격 모션 살짝 전진 오프셋
      const lungeX = (params.attackAnim ?? 0) * (params.facingLeft ? -9 : 9) * s;
      const lungeY = (params.attackAnim ?? 0) * (params.team === "ally" ? -7 : 7) * s;
      const cx = pt.sx + lungeX;
      const cy = pt.sy - 8 * s + lungeY;

      ctx.save();
      if (params.stealthed) ctx.globalAlpha = 0.48;

      // 바닥 그림자
      ctx.beginPath();
      ctx.ellipse(pt.sx, pt.sy + 8 * pt.scale, 23 * s, 11 * s, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0, 0, 0, 0.52)";
      ctx.fill();

      // 선택 하이라이트 링
      if (selectedUnitUid === params.uid) {
        ctx.beginPath();
        ctx.ellipse(pt.sx, pt.sy + 3 * pt.scale, 28 * s, 16 * s, 0, 0, Math.PI * 2);
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      // 3성 황금 오라 / 스킬 시전 파동
      if (params.star === 3 || (params.castAnim ?? 0) > 0.05) {
        ctx.beginPath();
        ctx.arc(cx, cy, 26 * s + (params.castAnim ?? 0) * 10, 0, Math.PI * 2);
        ctx.strokeStyle =
          (params.castAnim ?? 0) > 0.05
            ? def.skill.color
            : "rgba(250, 204, 21, 0.75)";
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }

      // 기물 원통 받침대 + 코스트 테두리
      const borderCol = COST_COLOR[def.cost] ?? "#94a3b8";
      const radius = 21 * s;
      const bodyGrad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
      bodyGrad.addColorStop(0, def.accentColor);
      bodyGrad.addColorStop(1, "#0f172a");

      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.lineWidth = params.star === 3 ? 3.4 : params.star === 2 ? 2.6 : 2.0;
      ctx.strokeStyle = borderCol;
      ctx.stroke();

      // 팀 구분 하단 반원 링 (아군 에메랄드 / 적군 크림슨)
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 2.2, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.strokeStyle = params.team === "ally" ? "#4ade80" : "#fb7185";
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // 기물 한글 약칭 (2글자 선명 표기)
      const shortKo = def.nameKo.replace(/\s*\([^)]+\)$/, "").slice(0, 2);
      ctx.fillStyle = "#ffffff";
      ctx.font = `900 ${Math.max(10, Math.round(12.5 * s))}px Pretendard, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0,0,0,0.85)";
      ctx.shadowBlur = 4;
      ctx.fillText(shortKo, cx, cy);
      ctx.shadowBlur = 0;

      // 기절/화상 상태 아이콘
      if (params.stunned) {
        ctx.fillStyle = "#fde047";
        ctx.font = `800 ${Math.round(11 * s)}px sans-serif`;
        ctx.fillText("💫", cx + 18 * s, cy - 14 * s);
      } else if (params.burning) {
        ctx.fillStyle = "#fb923c";
        ctx.font = `800 ${Math.round(11 * s)}px sans-serif`;
        ctx.fillText("🔥", cx - 18 * s, cy - 14 * s);
      }

      // 상단 별 등급 + 체력바 + 마나바
      const barW = 48 * pt.scale;
      const hpH = 6 * pt.scale;
      const manaH = 3.6 * pt.scale;
      const barX = cx - barW * 0.5;
      const barY = cy - radius - 14 * pt.scale;

      // 별 표시 (★ / ★★ / ★★★)
      const starsStr = params.star === 3 ? "★★★" : params.star === 2 ? "★★" : "★";
      ctx.font = `900 ${Math.max(9, Math.round(10.5 * pt.scale))}px sans-serif`;
      ctx.fillStyle = params.star === 3 ? "#fde047" : params.star === 2 ? "#e2e8f0" : "#d97706";
      ctx.fillText(starsStr, cx, barY - 6 * pt.scale);

      // 체력 배경
      ctx.fillStyle = "rgba(9, 13, 24, 0.92)";
      ctx.fillRect(barX - 1, barY - 1, barW + 2, hpH + manaH + 3);

      // 체력 게이지
      const hpFillW = Math.max(0, Math.min(1, params.hpRatio)) * barW;
      ctx.fillStyle = params.team === "ally" ? "#22c55e" : "#ef4444";
      ctx.fillRect(barX, barY, hpFillW, hpH);

      // 보호막 흰색 오버레이
      if (params.shieldRatio > 0) {
        const shW = Math.min(barW, params.shieldRatio * barW);
        ctx.fillStyle = "rgba(241, 245, 249, 0.88)";
        ctx.fillRect(barX + Math.max(0, barW - shW), barY, shW, hpH);
      }

      // TFT 스타일 250 HP 눈금선
      const segments = Math.min(12, Math.max(2, Math.floor(params.maxHp / 300)));
      ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
      for (let seg = 1; seg < segments; seg++) {
        ctx.fillRect(barX + (barW * seg) / segments, barY, 0.8, hpH);
      }

      // 마나 게이지
      if (params.maxMana > 0) {
        const manaFillW = Math.max(0, Math.min(1, params.manaRatio)) * barW;
        ctx.fillStyle = "#38bdf8";
        ctx.fillRect(barX, barY + hpH + 1, manaFillW, manaH);
      }

      // 장착 아이템 미니 슬롯 3칸 (기물 발밑 좌우 정렬)
      if (params.items.length > 0) {
        const badgeSize = 11 * pt.scale;
        const totalW = params.items.length * (badgeSize + 2);
        let ix = cx - totalW * 0.5;
        const iy = cy + radius - 2 * pt.scale;
        for (const itemId of params.items) {
          const iDef = getItemDef(itemId);
          ctx.fillStyle = iDef?.color ?? "#fbbf24";
          ctx.fillRect(ix, iy, badgeSize, badgeSize);
          ctx.strokeStyle = "#090d16";
          ctx.lineWidth = 1.2;
          ctx.strokeRect(ix, iy, badgeSize, badgeSize);
          ix += badgeSize + 2;
        }
      }

      // 하단 기물 전체 한글 이름 라벨
      ctx.font = `700 ${Math.max(9, Math.round(10 * pt.scale))}px Pretendard, sans-serif`;
      ctx.fillStyle = "#e2e8f0";
      ctx.shadowColor = "rgba(0,0,0,0.95)";
      ctx.shadowBlur = 3;
      ctx.fillText(def.nameKo, cx, cy + radius + 14 * pt.scale);
      ctx.restore();
    };

    // 5) 전투 중이면 실시간 유닛/투사체/VFX/데미지 텍스트 렌더링, 준비 중이면 보드 유닛 렌더링
    if (combat && (mode === "sandbox" || phase === "combat" || phase === "post_combat")) {
      // Y좌표(원근 깊이) 순 정렬 렌더링으로 자연스러운 2.5D 깊이감 확보
      const aliveUnits = [...combat.units]
        .filter((u) => u.alive)
        .sort((a, b) => a.renderY - b.renderY);

      for (const u of aliveUnits) {
        drawUnitToken({
          uid: u.uid,
          defId: u.defId,
          team: u.team,
          star: u.star,
          items: u.items,
          lx: u.renderX,
          ly: u.renderY,
          hpRatio: u.hp / Math.max(1, u.maxHp),
          shieldRatio: u.shield / Math.max(1, u.maxHp),
          maxHp: u.maxHp,
          manaRatio: u.maxMana > 0 ? u.mana / u.maxMana : 0,
          maxMana: u.maxMana,
          stunned: u.stunTimer > 0,
          burning: u.burnTimer > 0,
          stealthed: u.stealthTimer > 0,
          attackAnim: u.attackAnimProgress,
          castAnim: u.castAnimProgress,
          facingLeft: u.facingLeft,
        });
      }

      // VFX 이펙트 (충격파 링, 광선, 번개, 폭발, 보호막, 치유)
      for (const v of combat.vfx) {
        const t = Math.min(1, v.age / Math.max(0.05, v.duration));
        const p1 = projectLogicalToScreen(v.x, v.y, width, height);
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - t);

        if (v.kind === "ring" || v.kind === "shield") {
          const rad = (14 + v.radius * 34 * (v.kind === "ring" ? 0.4 + t * 0.7 : 0.8)) * p1.scale;
          ctx.beginPath();
          ctx.ellipse(p1.sx, p1.sy, rad, rad * 0.72, 0, 0, Math.PI * 2);
          ctx.strokeStyle = v.color;
          ctx.lineWidth = v.kind === "shield" ? 3.2 : 2.6;
          ctx.stroke();
        } else if (v.kind === "blast" || v.kind === "heal") {
          const rad = (12 + v.radius * 30 * (0.35 + t * 0.75)) * p1.scale;
          const g = ctx.createRadialGradient(p1.sx, p1.sy, 2, p1.sx, p1.sy, rad);
          g.addColorStop(0, "#ffffff");
          g.addColorStop(0.45, v.color);
          g.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p1.sx, p1.sy - 6, rad, 0, Math.PI * 2);
          ctx.fill();
        } else if (v.kind === "slash") {
          const r = 28 * p1.scale;
          ctx.strokeStyle = v.color;
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(p1.sx - r, p1.sy - r * 0.8);
          ctx.lineTo(p1.sx + r, p1.sy + r * 0.6);
          ctx.moveTo(p1.sx + r, p1.sy - r * 0.8);
          ctx.lineTo(p1.sx - r, p1.sy + r * 0.6);
          ctx.stroke();
        } else if ((v.kind === "beam" || v.kind === "lightning") && v.toX !== undefined && v.toY !== undefined) {
          const p2 = projectLogicalToScreen(v.toX, v.toY, width, height);
          ctx.strokeStyle = v.color;
          ctx.lineWidth = v.kind === "beam" ? 5.5 : 2.6;
          ctx.beginPath();
          ctx.moveTo(p1.sx, p1.sy - 10);
          if (v.kind === "lightning") {
            const midX = (p1.sx + p2.sx) * 0.5 + (Math.random() - 0.5) * 18;
            const midY = (p1.sy + p2.sy) * 0.5 - 12;
            ctx.lineTo(midX, midY);
          }
          ctx.lineTo(p2.sx, p2.sy - 10);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 비행 투사체
      for (const p of combat.projectiles) {
        const lx = p.fromX + (p.toX - p.fromX) * p.progress;
        const ly = p.fromY + (p.toY - p.fromY) * p.progress;
        const pt = projectLogicalToScreen(lx, ly, width, height);
        ctx.save();
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy - 12 * pt.scale, p.size * pt.scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 플로팅 데미지 & 치명타 숫자
      for (const ft of combat.floatingTexts) {
        const pt = projectLogicalToScreen(ft.x, ft.y, width, height);
        const alpha = Math.max(0, 1 - ft.age / ft.duration);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = `900 ${Math.round((ft.isCrit ? 16 : 12.5) * pt.scale)}px Pretendard, sans-serif`;
        ctx.textAlign = "center";
        ctx.strokeStyle = "rgba(0, 0, 0, 0.9)";
        ctx.lineWidth = 3;
        ctx.strokeText(ft.text, pt.sx, pt.sy - 26 * pt.scale);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, pt.sx, pt.sy - 26 * pt.scale);
        ctx.restore();
      }
    } else {
      // 준비 단계 보드 기물 렌더링
      const { allyUnits, enemyUnits } = getPlanningDisplayUnits();
      const renderList: { u: OwnedUnit; team: "ally" | "enemy"; hex: ArenaHex }[] = [];

      for (const u of enemyUnits) {
        if (!u.boardPos) continue;
        renderList.push({ u, team: "enemy", hex: playerBoardToEnemyArena(u.boardPos) });
      }
      for (const u of allyUnits) {
        if (!u.boardPos) continue;
        renderList.push({ u, team: "ally", hex: playerBoardToAllyArena(u.boardPos) });
      }

      renderList.sort((a, b) => a.hex.row - b.hex.row);

      for (const item of renderList) {
        const def = getChampionDef(item.u.defId);
        if (!def) continue;
        const log = hexToLogical(item.hex.row, item.hex.col);
        drawUnitToken({
          uid: item.u.uid,
          defId: item.u.defId,
          team: item.team,
          star: item.u.star,
          items: item.u.items,
          lx: log.x,
          ly: log.y,
          hpRatio: 1,
          shieldRatio: 0,
          maxHp: def.hp * (item.u.star === 3 ? 3.24 : item.u.star === 2 ? 1.8 : 1),
          manaRatio: def.maxMana > 0 ? def.startMana / def.maxMana : 0,
          maxMana: def.maxMana,
        });
      }

      // 드래그 중인 고스트 토큰
      if (draggingUnit) {
        const allSource = draggingUnit.team === "ally" ? allyUnits : enemyUnits;
        const du = allSource.find((x) => x.uid === draggingUnit.uid);
        const def = du ? getChampionDef(du.defId) : undefined;
        if (du && def) {
          ctx.save();
          ctx.globalAlpha = 0.72;
          ctx.beginPath();
          ctx.arc(draggingUnit.mouseX, draggingUnit.mouseY, 22, 0, Math.PI * 2);
          ctx.fillStyle = def.accentColor;
          ctx.fill();
          ctx.strokeStyle = "#fde047";
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.fillStyle = "#fff";
          ctx.font = "800 12px Pretendard, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(def.nameKo.slice(0, 3), draggingUnit.mouseX, draggingUnit.mouseY);
          ctx.restore();
        }
      }
    }

    ctx.restore();
  }, [
    mode,
    phase,
    stage,
    players,
    humanPlayerId,
    scoutingPlayerId,
    lootOrbs,
    combat,
    combatTickVersion,
    selectedUnitUid,
    sandboxAllyUnits,
    sandboxEnemyUnits,
    hoverHex,
    draggingUnit,
  ]);

  return (
    <canvas
      ref={canvasRef}
      className="arena-canvas"
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={() => {
        setHoverHex(null);
        setDraggingUnit(null);
      }}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    />
  );
};
