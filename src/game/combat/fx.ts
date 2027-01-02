import type { CombatProjectile, CombatVfx } from "../types";
import type { CombatRuntime, RuntimeUnit } from "./types";

/** 화면 연출 전용 난수. 전투 결과를 정하는 rt.rng 를 건드리지 않는다. */
const visualRandom = () => Math.random();

export function nextId(rt: CombatRuntime, prefix: string): string {
  rt.seq += 1;
  return `${prefix}_${rt.seq}`;
}

export function addFloatingText(
  rt: CombatRuntime,
  unit: RuntimeUnit,
  text: string,
  color: string,
  isCrit = false,
): void {
  if (rt.silent) return;
  if (rt.floatingTexts.length > 48) rt.floatingTexts.shift();
  rt.floatingTexts.push({
    id: nextId(rt, "ft"),
    x: unit.renderX + (visualRandom() - 0.5) * 0.35,
    y: unit.renderY - 0.2,
    text,
    color,
    isCrit,
    age: 0,
    duration: isCrit ? 0.95 : 0.72,
  });
}

export function addVfx(
  rt: CombatRuntime,
  kind: CombatVfx["kind"],
  x: number,
  y: number,
  radius: number,
  color: string,
  duration = 0.45,
  toX?: number,
  toY?: number,
): void {
  if (rt.silent) return;
  if (rt.vfx.length > 45) rt.vfx.shift();
  rt.vfx.push({ id: nextId(rt, "vfx"), kind, x, y, toX, toY, radius, color, age: 0, duration });
}

export function vfxOn(
  rt: CombatRuntime,
  kind: CombatVfx["kind"],
  u: RuntimeUnit,
  radius: number,
  color: string,
  duration = 0.45,
): void {
  addVfx(rt, kind, u.renderX, u.renderY, radius, color, duration);
}

export function beam(
  rt: CombatRuntime,
  from: RuntimeUnit,
  to: RuntimeUnit,
  color: string,
  kind: "beam" | "lightning" = "beam",
): void {
  addVfx(rt, kind, from.renderX, from.renderY, 0.5, color, 0.38, to.renderX, to.renderY);
}

export function shootProjectile(
  rt: CombatRuntime,
  from: RuntimeUnit,
  to: RuntimeUnit,
  color: string,
  style: CombatProjectile["style"] = "orb",
  size = 6.5,
  speed = 5.4,
): void {
  if (rt.silent || rt.projectiles.length > 60) return;
  rt.projectiles.push({
    id: nextId(rt, "prj"),
    fromX: from.renderX,
    fromY: from.renderY,
    toX: to.renderX,
    toY: to.renderY,
    progress: 0,
    speed,
    color,
    size,
    style,
  });
}

/** 투사체·이펙트·글자의 나이를 진행한다(전투 결과와 무관) */
export function tickVisuals(rt: CombatRuntime, dt: number): void {
  if (rt.silent) return;
  for (let i = rt.projectiles.length - 1; i >= 0; i--) {
    const p = rt.projectiles[i];
    p.progress += dt * p.speed;
    if (p.progress >= 1) rt.projectiles.splice(i, 1);
  }
  for (let i = rt.vfx.length - 1; i >= 0; i--) {
    const v = rt.vfx[i];
    v.age += dt;
    if (v.age >= v.duration) rt.vfx.splice(i, 1);
  }
  for (let i = rt.floatingTexts.length - 1; i >= 0; i--) {
    const f = rt.floatingTexts[i];
    f.age += dt;
    f.y -= dt * 0.45;
    if (f.age >= f.duration) rt.floatingTexts.splice(i, 1);
  }
}
