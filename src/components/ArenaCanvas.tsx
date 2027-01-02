import React, { useEffect, useRef, useState } from "react";
import { COST_COLOR } from "@/components/common/theme";
import { useElementSize } from "@/hooks/useElementSize";
import { useGameStore } from "@/store/gameStore";
import { getChampionDef, getStarScaledHpAd, threeStarBonusHp } from "@/game/champions";
import { getItemDef } from "@/game/items";
import {
  getCachedCanvasImage,
  getItemImageUrl,
  getUnitImageUrl,
  subscribeAssetLoads,
} from "@/game/assets";
import { getBoardTraitHexes } from "@/game/traits";
import {
  ARENA_COLS,
  ARENA_ROWS,
  hexDistance,
  hexToLogical,
  playerBoardToAllyArena,
  playerBoardToEnemyArena,
} from "@/game/hex";
import type { ArenaHex, OwnedUnit } from "@/game/types";

interface ScreenPt {
  sx: number;
  sy: number;
  scale: number;
}

function projectLogicalToScreen(
  lx: number,
  ly: number,
  width: number,
  height: number,
): ScreenPt {
  const normY = ly / (7 * 0.8660254);
  const perspectiveScale = 0.84 + normY * 0.25;
  const isCompact = width < 760;
  const usableH = Math.min(height * 0.86, width * (isCompact ? 0.78 : 0.58));
  const baseHexW = Math.min((width * (isCompact ? 0.95 : 0.85)) / 7.05, usableH / 5.2);

  const centerX = width * 0.5;
  const topY = (height - usableH) * 0.5 + 14;

  const dx = (lx - 3.25) * baseHexW * perspectiveScale;
  const perspY = Math.pow(Math.max(0, normY), 1.07) * usableH;

  return {
    sx: centerX + dx,
    sy: topY + perspY,
    scale: (baseHexW / 64) * perspectiveScale,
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
  const [assetVer, setAssetVer] = useState(0);
  const [draggingUnit, setDraggingUnit] = useState<{
    uid: string;
    team: "ally" | "enemy";
    mouseX: number;
    mouseY: number;
    /** 누르기 시작한 칸. 같은 칸에서 떼면 옮기지 않고 선택만 한다 */
    from: ArenaHex;
  } | null>(null);
  // 창 크기를 바꾸거나 휴대폰을 돌리면 다시 그린다
  const size = useElementSize(canvasRef);

  useEffect(() => {
    return subscribeAssetLoads(() => {
      setAssetVer((v) => v + 1);
    });
  }, []);

  const mode = useGameStore((s) => s.mode);
  const phase = useGameStore((s) => s.phase);
  const stage = useGameStore((s) => s.stage);
  const players = useGameStore((s) => s.players);
  const humanPlayerId = useGameStore((s) => s.humanPlayerId);
  const scoutingPlayerId = useGameStore((s) => s.scoutingPlayerId);
  const lootOrbs = useGameStore((s) => s.lootOrbs);
  const combat = useGameStore((s) => s.combat);
  const combatPerspective = useGameStore((s) => s.combatPerspective);
  const combatTickVersion = useGameStore((s) => s.combatTickVersion);
  const selectedUnitUid = useGameStore((s) => s.selectedUnitUid);
  const selectedItemBenchIndex = useGameStore((s) => s.selectedItemBenchIndex);
  const sandboxAllyUnits = useGameStore((s) => s.sandboxAllyUnits);
  const sandboxEnemyUnits = useGameStore((s) => s.sandboxEnemyUnits);

  const moveUnitToBoard = useGameStore((s) => s.moveUnitToBoard);
  const selectUnit = useGameStore((s) => s.selectUnit);
  const equipItemOnUnit = useGameStore((s) => s.equipItemOnUnit);
  const quickToggleUnitBoardBench = useGameStore((s) => s.quickToggleUnitBoardBench);
  const collectLootOrb = useGameStore((s) => s.collectLootOrb);
  const sellUnit = useGameStore((s) => s.sellUnit);
  const sandboxMoveUnit = useGameStore((s) => s.sandboxMoveUnit);
  const sandboxRemoveUnit = useGameStore((s) => s.sandboxRemoveUnit);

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
        const dy = (my - pt.sy) * 1.28;
        const d = Math.hypot(dx, dy);
        if (d < 36 * pt.scale && d < bestDist) {
          bestDist = d;
          best = { row: r, col: c };
        }
      }
    }
    return best;
  };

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
    const viewed =
      players.find((p) => p.id === scoutingPlayerId) ??
      players.find((p) => p.id === humanPlayerId) ??
      players[0];
    const isScoutingOther = Boolean(mode === "ai_spectate" || (viewed && viewed.id !== humanPlayerId));
    const sourceUnits = viewed
      ? viewed.units.length > 0
        ? viewed.units
        : viewed.finalUnitsSnapshot ?? []
      : [];
    return {
      allyUnits: sourceUnits.filter((u) => u.boardPos !== null),
      enemyUnits: [],
      isScoutingOther,
    };
  };

  const findPlanningUnitAtHex = (
    hex: ArenaHex,
  ): { unit: OwnedUnit; team: "ally" | "enemy" } | null => {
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

  /** 준비 시간에 보여 줄 매니저 칸과 악기 칸 */
  const planningTraitHexes = (): ArenaHex[] => {
    const { allyUnits, enemyUnits } = getPlanningDisplayUnits();
    const owner = mode === "sandbox" ? undefined : players.find((p) => p.id === scoutingPlayerId);
    const opts = { traitState: owner?.traitState, augments: owner?.augments };
    return [
      ...getBoardTraitHexes(allyUnits, opts).map(playerBoardToAllyArena),
      ...getBoardTraitHexes(enemyUnits).map(playerBoardToEnemyArena),
    ];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    if (mode === "tournament" && scoutingPlayerId === humanPlayerId && lootOrbs.length > 0) {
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

    if (combat && (mode === "sandbox" || phase === "combat" || phase === "post_combat")) {
      const targetRow = combatPerspective === "enemy" ? 7 - hex.row : hex.row;
      const targetCol = combatPerspective === "enemy" ? 6 - hex.col : hex.col;
      const clickedCombatUnit = combat.units.find(
        (u) => u.alive && u.row === targetRow && u.col === targetCol,
      );
      selectUnit(clickedCombatUnit?.uid ?? null);
      return;
    }

    const found = findPlanningUnitAtHex(hex);
    const { isScoutingOther } = getPlanningDisplayUnits();

    if (e.button === 2 && found && !isScoutingOther) {
      if (mode === "sandbox") {
        sandboxRemoveUnit(found.team, found.unit.uid);
      } else if (phase === "planning") {
        sellUnit(found.unit.uid);
      }
      return;
    }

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

    // 보드의 다른 기물을 누르면 자리를 바꾸지 않고 그 기물을 고른다.
    // 대기석에서 고른 기물은 누른 칸의 기물과 바꾼다
    const { allyUnits, enemyUnits } = getPlanningDisplayUnits();
    const selectedIsPlaced = [...allyUnits, ...enemyUnits].some((u) => u.uid === selectedUnitUid);
    if (selectedUnitUid && !isScoutingOther && !(found && selectedIsPlaced)) {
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
          from: hex,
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
      const moved = dropHex && (dropHex.row !== draggingUnit.from.row || dropHex.col !== draggingUnit.from.col);
      if (dropHex && moved) {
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

  /** 보드 위 기물을 두 번 누르면 대기석으로 내린다 */
  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const hex = pickHexAt(e.clientX - rect.left, e.clientY - rect.top);
    const found = hex && findPlanningUnitAtHex(hex);
    if (!found || mode !== "tournament" || phase !== "planning" || getPlanningDisplayUnits().isScoutingOther) return;
    quickToggleUnitBoardBench(found.unit.uid);
  };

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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { width, height } = size;
    if (width === 0 || height === 0) return;

    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const stageGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.42,
      30,
      width * 0.5,
      height * 0.48,
      Math.max(width, height) * 0.62,
    );
    stageGrad.addColorStop(0, "rgba(34, 54, 98, 0.62)");
    stageGrad.addColorStop(0.55, "rgba(13, 21, 42, 0.78)");
    stageGrad.addColorStop(1, "rgba(5, 8, 16, 0.96)");
    ctx.fillStyle = stageGrad;
    ctx.fillRect(0, 0, width, height);

    // 세트 19: 프리즘 투어 콘서트 무대 상단 스포트라이트 빔 & 라이브 이퀄라이저 연출
    ctx.save();
    const beamAnchors = [0.2, 0.5, 0.8];
    const beamColors = [
      "rgba(56, 189, 248, 0.08)",
      "rgba(192, 132, 252, 0.1)",
      "rgba(250, 204, 21, 0.07)",
    ];
    beamAnchors.forEach((ax, idx) => {
      const bx = width * ax;
      const g = ctx.createLinearGradient(bx, 0, width * 0.5, height * 0.55);
      g.addColorStop(0, beamColors[idx]);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(bx - 28, 0);
      ctx.lineTo(bx + 28, 0);
      ctx.lineTo(bx + 170, height * 0.55);
      ctx.lineTo(bx - 170, height * 0.55);
      ctx.closePath();
      ctx.fill();
    });

    // 상단 미니 오디오 스펙트럼 바 (전투 중 리듬 반응)
    const eqCount = 26;
    const eqTotalW = Math.min(340, width * 0.42);
    const eqStartX = (width - eqTotalW) * 0.5;
    const eqBarW = eqTotalW / eqCount - 3;
    const pulseTime = combat ? combat.elapsed * 7.5 : stage * 1.7;
    for (let i = 0; i < eqCount; i++) {
      const wave =
        combat && !combat.finished
          ? 0.35 + 0.65 * Math.abs(Math.sin(pulseTime + i * 0.55) * Math.cos(pulseTime * 0.6 - i * 0.3))
          : 0.22 + 0.15 * Math.sin(i * 0.5);
      const bh = 4 + wave * 15;
      ctx.fillStyle =
        i % 3 === 0
          ? "rgba(56, 189, 248, 0.38)"
          : i % 3 === 1
            ? "rgba(232, 121, 249, 0.38)"
            : "rgba(250, 204, 21, 0.38)";
      ctx.fillRect(eqStartX + i * (eqBarW + 3), 6 + (19 - bh), eqBarW, bh);
    }
    ctx.restore();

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

    const isMirroredCombat =
      Boolean(combat) &&
      (phase === "combat" || phase === "post_combat") &&
      mode !== "sandbox" &&
      combatPerspective === "enemy";
    const MAX_LX = 6.5;
    const MAX_LY = 7 * 0.8660254;

    const rawSpotlights = combat?.spotlightHexes ?? planningTraitHexes();
    const spotlights = isMirroredCombat
      ? rawSpotlights.map((s) => ({ row: 7 - s.row, col: 6 - s.col }))
      : rawSpotlights;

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

    for (let r = 0; r < ARENA_ROWS; r++) {
      for (let c = 0; c < ARENA_COLS; c++) {
        const isEnemyHalf = r < 4;
        const dimEnemy = mode !== "sandbox" && !combat && isEnemyHalf;
        const log = hexToLogical(r, c);
        const pt = projectLogicalToScreen(log.x, log.y, width, height);
        const rx = 34 * pt.scale;
        const ry = 26 * pt.scale;

        const isHovered = hoverHex?.row === r && hoverHex?.col === c;
        const isSpotlight = spotlights.some((s) => s.row === r && s.col === c);
        const inRange =
          selectedHexForRange &&
          hexDistance(selectedHexForRange.hex, { row: r, col: c }) <= selectedHexForRange.range;

        drawHexPolygon(ctx, pt.sx, pt.sy + 4 * pt.scale, rx, ry);
        ctx.fillStyle = dimEnemy ? "rgba(8, 12, 22, 0.35)" : "rgba(6, 10, 20, 0.85)";
        ctx.fill();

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

    if (mode === "tournament" && scoutingPlayerId === humanPlayerId) {
      for (const orb of lootOrbs) {
        const log = hexToLogical(orb.arenaRow, orb.arenaCol);
        const pt = projectLogicalToScreen(log.x, log.y, width, height);
        const r = 18 * pt.scale;
        const orbColor =
          orb.rarity === "prismatic" ? "#f0abfc"
          : orb.rarity === "gold" ? "#fde047"
          : orb.rarity === "blue" ? "#38bdf8" : "#cbd5e1";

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
    }

    // 실제 캐릭터 초상화 & 아이템 아이콘이 적용된 2.5D 기물 토큰 렌더링
    const drawUnitToken = (params: {
      uid: string;
      defId: string;
      team: "ally" | "enemy";
      star: number;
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
      const starSizeMult = params.star >= 3 ? 1.22 : params.star === 2 ? 1.1 : 1.0;
      const s = pt.scale * starSizeMult;

      const lungeX = (params.attackAnim ?? 0) * (params.facingLeft ? -9 : 9) * s;
      const lungeY = (params.attackAnim ?? 0) * (params.team === "ally" ? -7 : 7) * s;
      const cx = pt.sx + lungeX;
      const cy = pt.sy - 9 * s + lungeY;

      ctx.save();
      if (params.stealthed) ctx.globalAlpha = 0.48;

      // 타원 바닥 그림자
      ctx.beginPath();
      ctx.ellipse(pt.sx, pt.sy + 9 * pt.scale, 24 * s, 11 * s, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0, 0, 0, 0.58)";
      ctx.fill();

      // 선택 링
      if (selectedUnitUid === params.uid) {
        ctx.beginPath();
        ctx.ellipse(pt.sx, pt.sy + 3 * pt.scale, 29 * s, 17 * s, 0, 0, Math.PI * 2);
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2.6;
        ctx.stroke();
      }

      // 3성 황금 오라 / 스킬 시전 파동
      if (params.star >= 3 || (params.castAnim ?? 0) > 0.05) {
        ctx.beginPath();
        ctx.arc(cx, cy, 27 * s + (params.castAnim ?? 0) * 10, 0, Math.PI * 2);
        ctx.strokeStyle =
          (params.castAnim ?? 0) > 0.05 ? def.skill.color : "rgba(250, 204, 21, 0.8)";
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      const borderCol = COST_COLOR[def.cost] ?? "#94a3b8";
      const radius = Math.max(15.5, 24.5 * s);
      const portraitImg = getCachedCanvasImage(getUnitImageUrl(def.id));

      // 원형 클리핑 후 실제 챔피언 초상화 렌더링!
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();

      if (portraitImg) {
        ctx.drawImage(
          portraitImg,
          cx - radius * 1.06,
          cy - radius * 1.06,
          radius * 2.12,
          radius * 2.12,
        );
      } else {
        const bodyGrad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
        bodyGrad.addColorStop(0, def.accentColor);
        bodyGrad.addColorStop(1, "#0f172a");
        ctx.fillStyle = bodyGrad;
        ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
      }
      ctx.restore();

      // 코스트 메탈릭 테두리 링
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.lineWidth = params.star >= 3 ? 3.5 : params.star === 2 ? 2.7 : 2.1;
      ctx.strokeStyle = borderCol;
      ctx.stroke();

      // 아군(에메랄드) / 적군(크림슨) 하단 진영 아크
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 2.4, 0.14 * Math.PI, 0.86 * Math.PI);
      ctx.strokeStyle = params.team === "ally" ? "#4ade80" : "#fb7185";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // 상태 이상 아이콘
      if (params.stunned) {
        ctx.font = `800 ${Math.round(12 * s)}px sans-serif`;
        ctx.fillText("💫", cx + 19 * s, cy - 15 * s);
      } else if (params.burning) {
        ctx.font = `800 ${Math.round(12 * s)}px sans-serif`;
        ctx.fillText("🔥", cx - 19 * s, cy - 15 * s);
      }

      // 상단 별 등급 + 체력바 + 마나바
      const barW = 50 * pt.scale;
      const hpH = 6 * pt.scale;
      const manaH = 3.6 * pt.scale;
      const barX = cx - barW * 0.5;
      const barY = cy - radius - 14 * pt.scale;

      const starsStr = "★".repeat(params.star);
      ctx.font = `900 ${Math.max(9, Math.round(10.5 * pt.scale))}px sans-serif`;
      ctx.textAlign = "center";
      ctx.strokeStyle = "rgba(0,0,0,0.9)";
      ctx.lineWidth = 2.5;
      ctx.strokeText(starsStr, cx, barY - 5 * pt.scale);
      ctx.fillStyle = params.star >= 3 ? "#fde047" : params.star === 2 ? "#e2e8f0" : "#f59e0b";
      ctx.fillText(starsStr, cx, barY - 5 * pt.scale);

      ctx.fillStyle = "rgba(9, 13, 24, 0.92)";
      ctx.fillRect(barX - 1, barY - 1, barW + 2, hpH + manaH + 3);

      const hpFillW = Math.max(0, Math.min(1, params.hpRatio)) * barW;
      ctx.fillStyle = params.team === "ally" ? "#22c55e" : "#ef4444";
      ctx.fillRect(barX, barY, hpFillW, hpH);

      if (params.shieldRatio > 0) {
        const shW = Math.min(barW, params.shieldRatio * barW);
        ctx.fillStyle = "rgba(241, 245, 249, 0.9)";
        ctx.fillRect(barX + Math.max(0, barW - shW), barY, shW, hpH);
      }

      const segments = Math.min(12, Math.max(2, Math.floor(params.maxHp / 300)));
      ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
      for (let seg = 1; seg < segments; seg++) {
        ctx.fillRect(barX + (barW * seg) / segments, barY, 0.8, hpH);
      }

      if (params.maxMana > 0) {
        const manaFillW = Math.max(0, Math.min(1, params.manaRatio)) * barW;
        ctx.fillStyle = "#38bdf8";
        ctx.fillRect(barX, barY + hpH + 1, manaFillW, manaH);
      }

      // 실제 장착 아이템 썸네일 3칸 고시인성 렌더링 (모바일에서도 크게 식별!)
      const badgeSize = Math.max(15.5, 19.5 * pt.scale);
      if (params.items.length > 0) {
        const gap = Math.max(2, 2.5 * pt.scale);
        const totalW = params.items.length * badgeSize + (params.items.length - 1) * gap;
        let ix = cx - totalW * 0.5;
        const iy = cy + radius - badgeSize * 0.36;
        for (const itemId of params.items) {
          const iDef = getItemDef(itemId);
          const itemImg = getCachedCanvasImage(getItemImageUrl(itemId));
          ctx.fillStyle = "#060912";
          ctx.fillRect(ix - 1.4, iy - 1.4, badgeSize + 2.8, badgeSize + 2.8);
          if (itemImg) {
            ctx.drawImage(itemImg, ix, iy, badgeSize, badgeSize);
          } else {
            ctx.fillStyle = iDef?.color ?? "#fbbf24";
            ctx.fillRect(ix, iy, badgeSize, badgeSize);
          }
          ctx.strokeStyle = iDef?.color ?? "#fde047";
          ctx.lineWidth = 1.6;
          ctx.strokeRect(ix - 0.5, iy - 0.5, badgeSize + 1, badgeSize + 1);
          ix += badgeSize + gap;
        }
      }

      // 하단 챔피언 한글 이름 고대비 캡슐 배지
      const fontPx = Math.max(10.5, Math.round(11.5 * pt.scale));
      ctx.font = `900 ${fontPx}px Pretendard, sans-serif`;
      ctx.textAlign = "center";
      const textW = ctx.measureText(def.nameKo).width;
      const nameOffsetY =
        params.items.length > 0
          ? cy + radius + badgeSize * 0.66 + fontPx + 1
          : cy + radius + fontPx + 3;

      ctx.fillStyle = "rgba(4, 8, 18, 0.86)";
      const pillW = textW + 10;
      const pillH = fontPx + 4;
      ctx.fillRect(cx - pillW * 0.5, nameOffsetY - fontPx + 1, pillW, pillH);
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1;
      ctx.strokeRect(cx - pillW * 0.5, nameOffsetY - fontPx + 1, pillW, pillH);

      ctx.fillStyle = "#ffffff";
      ctx.fillText(def.nameKo, cx, nameOffsetY);

      ctx.restore();
    };

    if (combat && (mode === "sandbox" || phase === "combat" || phase === "post_combat")) {
      const aliveUnits = [...combat.units]
        .filter((u) => u.alive)
        .sort((a, b) =>
          isMirroredCombat ? b.renderY - a.renderY : a.renderY - b.renderY,
        );

      for (const u of aliveUnits) {
        const lx = isMirroredCombat ? MAX_LX - u.renderX : u.renderX;
        const ly = isMirroredCombat ? MAX_LY - u.renderY : u.renderY;
        const team = isMirroredCombat ? (u.team === "ally" ? "enemy" : "ally") : u.team;
        const facingLeft = isMirroredCombat ? !u.facingLeft : u.facingLeft;
        drawUnitToken({
          uid: u.uid,
          defId: u.defId,
          team,
          star: u.star,
          items: u.items,
          lx,
          ly,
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
          facingLeft,
        });
      }

      for (const v of combat.vfx) {
        const t = Math.min(1, v.age / Math.max(0.05, v.duration));
        const vx = isMirroredCombat ? MAX_LX - v.x : v.x;
        const vy = isMirroredCombat ? MAX_LY - v.y : v.y;
        const p1 = projectLogicalToScreen(vx, vy, width, height);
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
        } else if (
          (v.kind === "beam" || v.kind === "lightning") &&
          v.toX !== undefined &&
          v.toY !== undefined
        ) {
          const tx = isMirroredCombat ? MAX_LX - v.toX : v.toX;
          const ty = isMirroredCombat ? MAX_LY - v.toY : v.toY;
          const p2 = projectLogicalToScreen(tx, ty, width, height);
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

      for (const p of combat.projectiles) {
        const rawX = p.fromX + (p.toX - p.fromX) * p.progress;
        const rawY = p.fromY + (p.toY - p.fromY) * p.progress;
        const lx = isMirroredCombat ? MAX_LX - rawX : rawX;
        const ly = isMirroredCombat ? MAX_LY - rawY : rawY;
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

      for (const ft of combat.floatingTexts) {
        const fx = isMirroredCombat ? MAX_LX - ft.x : ft.x;
        const fy = isMirroredCombat ? MAX_LY - ft.y : ft.y;
        const pt = projectLogicalToScreen(fx, fy, width, height);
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
          maxHp: getStarScaledHpAd(def, item.u.star).hp + threeStarBonusHp(def, item.u.star),
          manaRatio: def.maxMana > 0 ? def.startMana / def.maxMana : 0,
          maxMana: def.maxMana,
        });
      }

      // 드래그 중인 실제 초상화 고스트 토큰
      if (draggingUnit) {
        const allSource = draggingUnit.team === "ally" ? allyUnits : enemyUnits;
        const du = allSource.find((x) => x.uid === draggingUnit.uid);
        const def = du ? getChampionDef(du.defId) : undefined;
        if (du && def) {
          const ghostImg = getCachedCanvasImage(getUnitImageUrl(def.id));
          ctx.save();
          ctx.globalAlpha = 0.82;
          ctx.beginPath();
          ctx.arc(draggingUnit.mouseX, draggingUnit.mouseY, 24, 0, Math.PI * 2);
          ctx.clip();
          if (ghostImg) {
            ctx.drawImage(ghostImg, draggingUnit.mouseX - 25, draggingUnit.mouseY - 25, 50, 50);
          } else {
            ctx.fillStyle = def.accentColor;
            ctx.fillRect(draggingUnit.mouseX - 25, draggingUnit.mouseY - 25, 50, 50);
          }
          ctx.restore();

          ctx.save();
          ctx.beginPath();
          ctx.arc(draggingUnit.mouseX, draggingUnit.mouseY, 24, 0, Math.PI * 2);
          ctx.strokeStyle = "#fde047";
          ctx.lineWidth = 2.6;
          ctx.stroke();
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
    combatPerspective,
    combatTickVersion,
    selectedUnitUid,
    sandboxAllyUnits,
    sandboxEnemyUnits,
    hoverHex,
    draggingUnit,
    assetVer,
    size,
  ]);

  return (
    <canvas
      ref={canvasRef}
      className="arena-canvas"
      style={{ touchAction: "none" }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onDoubleClick={handleDoubleClick}
      onPointerCancel={() => {
        setHoverHex(null);
        setDraggingUnit(null);
      }}
      onPointerLeave={() => {
        setHoverHex(null);
        setDraggingUnit(null);
      }}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    />
  );
};
