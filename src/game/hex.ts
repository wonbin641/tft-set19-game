import type { ArenaHex, BoardCoord } from "./types";

export const ARENA_ROWS = 8;
export const ARENA_COLS = 7;
export const PLAYER_ROWS = 4;
export const PLAYER_COLS = 7;
export const BENCH_SLOTS = 9;
export const MAX_ITEM_BENCH = 12;

/** Odd-R 오프셋 좌표 -> 큐브 좌표 (q, r, s) 변환 */
export function offsetToCube(row: number, col: number): { q: number; r: number; s: number } {
  const q = col - ((row - (row & 1)) >> 1);
  const r = row;
  const s = -q - r;
  return { q, r, s };
}

/** 두 육각형 칸 사이의 정확한 육각형 격자 거리 */
export function hexDistance(a: ArenaHex, b: ArenaHex): number {
  const ca = offsetToCube(a.row, a.col);
  const cb = offsetToCube(b.row, b.col);
  return (Math.abs(ca.q - cb.q) + Math.abs(ca.r - cb.r) + Math.abs(ca.s - cb.s)) >> 1;
}

const EVEN_ROW_DIRS: [number, number][] = [
  [-1, -1],
  [-1, 0],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
];

const ODD_ROW_DIRS: [number, number][] = [
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, 0],
  [1, 1],
];

export function getHexNeighbors(row: number, col: number): ArenaHex[] {
  const dirs = (row & 1) === 1 ? ODD_ROW_DIRS : EVEN_ROW_DIRS;
  const out: ArenaHex[] = [];
  for (const [dr, dc] of dirs) {
    const nr = row + dr;
    const nc = col + dc;
    if (nr >= 0 && nr < ARENA_ROWS && nc >= 0 && nc < ARENA_COLS) {
      out.push({ row: nr, col: nc });
    }
  }
  return out;
}

/** 논리 2D 평면 좌표 (x: 0..6.5, y: 0..6.06) */
export function hexToLogical(row: number, col: number): { x: number; y: number } {
  return {
    x: col + ((row & 1) === 1 ? 0.5 : 0),
    y: row * 0.8660254,
  };
}

/** 플레이어 보드(0..3, 0..6) -> 아군 전장(4..7, 0..6) */
export function playerBoardToAllyArena(pos: BoardCoord): ArenaHex {
  return {
    row: 4 + pos.row,
    col: pos.col,
  };
}

/** 상대 플레이어 보드(0..3, 0..6) -> 적군 전장(0..3, 0..6) 180도 점대칭 변환 */
export function playerBoardToEnemyArena(pos: BoardCoord): ArenaHex {
  return {
    row: 3 - pos.row,
    col: 6 - pos.col,
  };
}

export function hexKey(row: number, col: number): string {
  return `${row},${col}`;
}

/**
 * 점유된 육각형 칸들을 우회하여 목표 적을 사거리 내에 둘 수 있는 최단 경로의 다음 1칸 반환
 */
export function findNextHexStep(
  from: ArenaHex,
  target: ArenaHex,
  attackRange: number,
  occupied: ReadonlySet<string>,
): ArenaHex | null {
  if (hexDistance(from, target) <= attackRange) return null;

  const startKey = hexKey(from.row, from.col);
  const visited = new Set<string>([startKey]);
  const firstStepMap = new Map<string, ArenaHex>();
  const queue: ArenaHex[] = [];

  // 인접 빈 칸을 목표와의 유클리드 거리 순으로 정렬해 자연스러운 직선 이동 유도
  const targetLog = hexToLogical(target.row, target.col);
  const startNeighbors = getHexNeighbors(from.row, from.col)
    .filter((n) => !occupied.has(hexKey(n.row, n.col)))
    .sort((a, b) => {
      const la = hexToLogical(a.row, a.col);
      const lb = hexToLogical(b.row, b.col);
      const da = (la.x - targetLog.x) ** 2 + (la.y - targetLog.y) ** 2;
      const db = (lb.x - targetLog.x) ** 2 + (lb.y - targetLog.y) ** 2;
      return da - db;
    });

  for (const n of startNeighbors) {
    const k = hexKey(n.row, n.col);
    if (hexDistance(n, target) <= attackRange) return n;
    visited.add(k);
    firstStepMap.set(k, n);
    queue.push(n);
  }

  let bestFallback: ArenaHex | null = startNeighbors[0] ?? null;
  let bestFallbackDist = bestFallback ? hexDistance(bestFallback, target) : Infinity;

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const curKey = hexKey(cur.row, cur.col);
    const firstStep = firstStepMap.get(curKey)!;

    const d = hexDistance(cur, target);
    if (d < bestFallbackDist) {
      bestFallbackDist = d;
      bestFallback = firstStep;
    }

    for (const nxt of getHexNeighbors(cur.row, cur.col)) {
      const nk = hexKey(nxt.row, nxt.col);
      if (visited.has(nk) || occupied.has(nk)) continue;
      if (hexDistance(nxt, target) <= attackRange) {
        return firstStep;
      }
      visited.add(nk);
      firstStepMap.set(nk, firstStep);
      queue.push(nxt);
    }
  }

  if (bestFallback && bestFallbackDist < hexDistance(from, target)) {
    return bestFallback;
  }
  return startNeighbors[0] ?? null;
}

/** 암살자/도약 스킬용 대상 주변 또는 적 후열 빈 육각형 칸 탐색 */
export function findEmptyHexNear(
  center: ArenaHex,
  occupied: ReadonlySet<string>,
  maxRadius = 2,
): ArenaHex | null {
  for (let r = 1; r <= maxRadius; r++) {
    const candidates: ArenaHex[] = [];
    for (let row = 0; row < ARENA_ROWS; row++) {
      for (let col = 0; col < ARENA_COLS; col++) {
        if (occupied.has(hexKey(row, col))) continue;
        if (hexDistance(center, { row, col }) === r) {
          candidates.push({ row, col });
        }
      }
    }
    if (candidates.length > 0) {
      // 적 후열(또는 가장 가까운) 우선
      return candidates[0];
    }
  }
  return null;
}
