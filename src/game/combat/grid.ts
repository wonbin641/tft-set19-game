import type { ArenaHex } from "../types";
import {
  ARENA_COLS,
  ARENA_ROWS,
  getHexNeighbors,
  hexDistance,
  hexKey,
  hexToLogical,
} from "../hex";
import type { CombatRuntime, RuntimeUnit, Team } from "./types";

/**
 * 좌우·진영에 따라 결과가 달라지지 않게, 거리가 같은 후보는 "자기 진영에서 본 좌표"로 순서를 정한다.
 * 적군은 180도 돌린 좌표를 쓰므로 양 팀이 완전히 같은 규칙으로 고른다.
 */
export function ownFrameKey(team: Team, hex: ArenaHex): number {
  const row = team === "ally" ? hex.row : ARENA_ROWS - 1 - hex.row;
  const col = team === "ally" ? hex.col : ARENA_COLS - 1 - hex.col;
  return row * 10 + col;
}

/** 적 진영 깊숙한 정도(클수록 상대 후열) */
export function depthInto(team: Team, row: number): number {
  return team === "ally" ? ARENA_ROWS - 1 - row : row;
}

/** 전열(앞 2줄)에서 시작했는지 */
export function startedFront(u: RuntimeUnit): boolean {
  return u.team === "ally" ? u.spawnRow <= 5 : u.spawnRow >= 2;
}

/** 내 진영 기준 줄 번호: 0=맨 앞줄, 3=맨 뒷줄 */
export function ownRow(u: RuntimeUnit): number {
  return u.team === "ally" ? u.spawnRow - 4 : 3 - u.spawnRow;
}

export function isTargetable(u: RuntimeUnit): boolean {
  return u.alive && u.stealthTimer <= 0;
}

export function foesOf(rt: CombatRuntime, team: Team): RuntimeUnit[] {
  return rt.internalUnits.filter((e) => e.alive && e.team !== team);
}

/** 스킬·효과로 맞힐 수 있는 적(대상 지정 불가·은신 제외) */
export function hittableFoes(rt: CombatRuntime, u: RuntimeUnit): RuntimeUnit[] {
  const out: RuntimeUnit[] = [];
  for (const e of rt.internalUnits) {
    if (e.alive && e.team !== u.team && e.stealthTimer <= 0) out.push(e);
  }
  return out;
}

export function alliesOf(rt: CombatRuntime, team: Team): RuntimeUnit[] {
  return rt.internalUnits.filter((e) => e.alive && e.team === team);
}

function euclidSq(a: ArenaHex, b: ArenaHex): number {
  const la = hexToLogical(a.row, a.col);
  const lb = hexToLogical(b.row, b.col);
  return Math.round(((la.x - lb.x) ** 2 + (la.y - lb.y) ** 2) * 1000);
}

/** 기준점에서 가까운 순 정렬(같으면 대칭 규칙) */
export function sortByDistance<T extends ArenaHex>(team: Team, from: ArenaHex, list: T[]): T[] {
  return [...list].sort(
    (a, b) =>
      hexDistance(from, a) - hexDistance(from, b) ||
      euclidSq(from, a) - euclidSq(from, b) ||
      ownFrameKey(team, a) - ownFrameKey(team, b),
  );
}

export function nearestFoes(
  rt: CombatRuntime,
  u: RuntimeUnit,
  count: number,
  from: ArenaHex = u,
  exclude?: RuntimeUnit,
): RuntimeUnit[] {
  const pool = hittableFoes(rt, u).filter((e) => e !== exclude);
  return sortByDistance(u.team, from, pool).slice(0, count);
}

export function farthestFoe(rt: CombatRuntime, u: RuntimeUnit): RuntimeUnit | null {
  const sorted = sortByDistance(u.team, u, hittableFoes(rt, u));
  return sorted[sorted.length - 1] ?? null;
}

export function foesWithin(
  rt: CombatRuntime,
  u: RuntimeUnit,
  center: ArenaHex,
  radius: number,
): RuntimeUnit[] {
  return hittableFoes(rt, u).filter((e) => hexDistance(center, e) <= radius);
}

export function alliesWithin(
  rt: CombatRuntime,
  u: RuntimeUnit,
  center: ArenaHex,
  radius: number,
  includeSelf = true,
): RuntimeUnit[] {
  return alliesOf(rt, u.team).filter(
    (a) => (includeSelf || a !== u) && hexDistance(center, a) <= radius,
  );
}

/** from 에서 to 방향으로 뻗은 직선 위의 적(가까운 순) */
export function foesInLine(
  rt: CombatRuntime,
  u: RuntimeUnit,
  to: ArenaHex,
  lengthHexes = 99,
  halfWidth = 0.62,
): RuntimeUnit[] {
  const a = hexToLogical(u.row, u.col);
  const b = hexToLogical(to.row, to.col);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const hits: { e: RuntimeUnit; along: number }[] = [];
  for (const e of hittableFoes(rt, u)) {
    const p = hexToLogical(e.row, e.col);
    const along = (p.x - a.x) * ux + (p.y - a.y) * uy;
    const off = Math.abs((p.x - a.x) * uy - (p.y - a.y) * ux);
    if (along > 0.05 && along <= lengthHexes + 0.5 && off <= halfWidth) hits.push({ e, along });
  }
  hits.sort(
    (p, q) =>
      Math.round((p.along - q.along) * 1000) || ownFrameKey(u.team, p.e) - ownFrameKey(u.team, q.e),
  );
  return hits.map((h) => h.e);
}

/** to 방향 부채꼴 안의 적 */
export function foesInCone(
  rt: CombatRuntime,
  u: RuntimeUnit,
  to: ArenaHex,
  radius: number,
  halfAngleDeg = 50,
): RuntimeUnit[] {
  const a = hexToLogical(u.row, u.col);
  const b = hexToLogical(to.row, to.col);
  const base = Math.atan2(b.y - a.y, b.x - a.x);
  return hittableFoes(rt, u).filter((e) => {
    if (hexDistance(u, e) > radius) return false;
    const p = hexToLogical(e.row, e.col);
    let diff = Math.abs(Math.atan2(p.y - a.y, p.x - a.x) - base);
    if (diff > Math.PI) diff = 2 * Math.PI - diff;
    return diff <= (halfAngleDeg * Math.PI) / 180 + 1e-6;
  });
}

/** 가장 많은 적을 맞히는 직선의 목표 */
export function bestLineTarget(
  rt: CombatRuntime,
  u: RuntimeUnit,
  lengthHexes = 99,
  halfWidth = 0.62,
): RuntimeUnit | null {
  let best: RuntimeUnit | null = null;
  let bestCount = 0;
  for (const e of sortByDistance(u.team, u, hittableFoes(rt, u))) {
    const n = foesInLine(rt, u, e, lengthHexes, halfWidth).length;
    if (n > bestCount) {
      bestCount = n;
      best = e;
    }
  }
  return best;
}

/** 반경 안에 적이 가장 많은 적 */
export function densestFoe(rt: CombatRuntime, u: RuntimeUnit, radius: number): RuntimeUnit | null {
  let best: RuntimeUnit | null = null;
  let bestCount = 0;
  for (const e of sortByDistance(u.team, u, hittableFoes(rt, u))) {
    const n = foesWithin(rt, u, e, radius).length;
    if (n > bestCount) {
      bestCount = n;
      best = e;
    }
  }
  return best;
}

export function findFreeHex(
  rt: CombatRuntime,
  team: Team,
  center: ArenaHex,
  maxRadius: number,
  prefer: "near" | "behind" = "near",
): ArenaHex | null {
  for (let r = 0; r <= maxRadius; r++) {
    const cands: ArenaHex[] = [];
    for (let row = 0; row < ARENA_ROWS; row++) {
      for (let col = 0; col < ARENA_COLS; col++) {
        if (rt.occupied.has(hexKey(row, col))) continue;
        if (hexDistance(center, { row, col }) === r) cands.push({ row, col });
      }
    }
    if (cands.length === 0) continue;
    cands.sort((a, b) => {
      if (prefer === "behind") {
        const d = depthInto(team, b.row) - depthInto(team, a.row);
        if (d !== 0) return d;
      }
      return euclidSq(center, a) - euclidSq(center, b) || ownFrameKey(team, a) - ownFrameKey(team, b);
    });
    return cands[0];
  }
  return null;
}

/** 기물을 다른 칸으로 즉시(또는 짧게 미끄러지듯) 옮긴다 */
export function relocate(rt: CombatRuntime, u: RuntimeUnit, hex: ArenaHex, slideSec = 0.18): void {
  const oldKey = hexKey(u.row, u.col);
  if (rt.occupied.get(oldKey) === u) rt.occupied.delete(oldKey);
  u.row = hex.row;
  u.col = hex.col;
  rt.occupied.set(hexKey(hex.row, hex.col), u);
  const dest = hexToLogical(hex.row, hex.col);
  u.moveFromX = u.renderX;
  u.moveFromY = u.renderY;
  u.moveToX = dest.x;
  u.moveToY = dest.y;
  u.moveDuration = Math.max(0.01, slideSec);
  u.moveTimer = u.moveDuration;
}

/** 대상 옆 빈칸으로 돌진·도약 */
export function leapTo(
  rt: CombatRuntime,
  u: RuntimeUnit,
  target: ArenaHex,
  prefer: "near" | "behind" = "near",
  maxRadius = 2,
): boolean {
  if (hexDistance(u, target) <= 1 && prefer === "near") return true;
  const hex = findFreeHex(rt, u.team, target, maxRadius, prefer);
  if (!hex) return false;
  relocate(rt, u, hex);
  return true;
}

/** 적을 밀어내거나 끌어당긴다 */
export function shove(rt: CombatRuntime, u: RuntimeUnit, toward: ArenaHex, steps: number): void {
  if (u.isDummy || u.ccImmuneTimer > 0) return;
  for (let i = 0; i < steps; i++) {
    const cur = hexDistance(u, toward);
    const next = getHexNeighbors(u.row, u.col)
      .filter((h) => !rt.occupied.has(hexKey(h.row, h.col)) && hexDistance(h, toward) < cur)
      .sort((a, b) => euclidSq(a, toward) - euclidSq(b, toward) || ownFrameKey(u.team, a) - ownFrameKey(u.team, b))[0];
    if (!next || hexDistance(next, toward) < 1) return;
    relocate(rt, u, next, 0.16);
  }
}

/** 적을 from 반대쪽으로 밀어낸다. 실제로 움직인 칸 수를 돌려준다. */
export function pushAway(rt: CombatRuntime, u: RuntimeUnit, from: ArenaHex, steps: number): number {
  if (u.isDummy || u.ccImmuneTimer > 0) return 0;
  let moved = 0;
  for (let i = 0; i < steps; i++) {
    const cur = hexDistance(u, from);
    const next = getHexNeighbors(u.row, u.col)
      .filter((h) => !rt.occupied.has(hexKey(h.row, h.col)) && hexDistance(h, from) > cur)
      .sort((a, b) => euclidSq(b, from) - euclidSq(a, from) || ownFrameKey(u.team, a) - ownFrameKey(u.team, b))[0];
    if (!next) return moved;
    relocate(rt, u, next, 0.16);
    moved += 1;
  }
  return moved;
}

/** 공격 대상 고르기: 도발 → 기존 대상 유지 → 가장 가까운 적(같으면 탱커 우선) */
export function selectTarget(rt: CombatRuntime, u: RuntimeUnit): RuntimeUnit | null {
  if (u.tauntTimer > 0 && u.tauntBy) {
    const t = rt.internalUnits.find((e) => e.uid === u.tauntBy);
    if (t && isTargetable(t)) return t;
  }
  if (u.targetUid) {
    const cur = rt.internalUnits.find((e) => e.uid === u.targetUid);
    if (cur && cur.team !== u.team && isTargetable(cur) && cur.untargetByAttackTimer <= 0) return cur;
  }
  const pick = (ignoreMist: boolean): RuntimeUnit | null => {
    let best: RuntimeUnit | null = null;
    let bestScore: number[] | null = null;
    for (const e of rt.internalUnits) {
      if (!e.alive || e.team === u.team || e.stealthTimer > 0) continue;
      if (!ignoreMist && e.untargetByAttackTimer > 0) continue;
      const score = [
        hexDistance(u, e),
        e.def.role === "tank" ? 0 : 1,
        euclidSq(u, e),
        ownFrameKey(u.team, e),
      ];
      if (!bestScore) {
        best = e;
        bestScore = score;
        continue;
      }
      for (let i = 0; i < score.length; i++) {
        if (score[i] === bestScore[i]) continue;
        if (score[i] < bestScore[i]) {
          best = e;
          bestScore = score;
        }
        break;
      }
    }
    return best;
  };
  return pick(false);
}

/** 이웃 칸 목록. 적군은 순서를 뒤집어 180도 대칭이 되게 한다. */
function neighborsFor(team: Team, row: number, col: number): ArenaHex[] {
  const list = getHexNeighbors(row, col);
  return team === "ally" ? list : list.reverse();
}

/** 사거리 안에 들기 위한 다음 한 칸(너비 우선 탐색, 진영 대칭) */
export function nextStep(
  rt: CombatRuntime,
  u: RuntimeUnit,
  target: ArenaHex,
  range: number,
): ArenaHex | null {
  if (hexDistance(u, target) <= range) return null;
  const order = (list: ArenaHex[]) =>
    list.sort(
      (a, b) =>
        euclidSq(a, target) - euclidSq(b, target) || ownFrameKey(u.team, a) - ownFrameKey(u.team, b),
    );
  const blocked = (h: ArenaHex) => rt.occupied.has(hexKey(h.row, h.col));
  const visited = new Set<number>([u.row * 10 + u.col]);
  const first = new Map<number, ArenaHex>();
  const queue: ArenaHex[] = [];
  const starts = order(getHexNeighbors(u.row, u.col).filter((h) => !blocked(h)));
  for (const n of starts) {
    if (hexDistance(n, target) <= range) return n;
    const k = n.row * 10 + n.col;
    visited.add(k);
    first.set(k, n);
    queue.push(n);
  }
  let fallback: ArenaHex | null = null;
  let fallbackDist = hexDistance(u, target);
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const step = first.get(cur.row * 10 + cur.col)!;
    const d = hexDistance(cur, target);
    if (d < fallbackDist) {
      fallbackDist = d;
      fallback = step;
    }
    for (const nx of neighborsFor(u.team, cur.row, cur.col)) {
      const k = nx.row * 10 + nx.col;
      if (visited.has(k) || blocked(nx)) continue;
      if (hexDistance(nx, target) <= range) return step;
      visited.add(k);
      first.set(k, step);
      queue.push(nx);
    }
  }
  return fallback;
}
