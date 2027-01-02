/** 경기 규칙에서 쓰는 난수. 테스트에서는 seed 가 있는 함수로 바꿔 끼울 수 있다 */
let source: () => number = Math.random;

export function setMatchRandom(fn: (() => number) | null): void {
  source = fn ?? Math.random;
}

export const rnd = (): number => source();
export const chance = (p: number): boolean => source() < p;
export const rndInt = (min: number, max: number): number => min + Math.floor(source() * (max - min + 1));

export function pick<T>(arr: readonly T[]): T {
  return arr[Math.min(arr.length - 1, Math.floor(source() * arr.length))];
}

export function shuffle<T>(arr: readonly T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(source() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function sample<T>(arr: readonly T[], n: number): T[] {
  return shuffle(arr).slice(0, n);
}

/** [비중, 값] 표에서 하나를 고른다. 비중의 합이 100이 아니어도 된다 */
export function weighted<T>(table: readonly (readonly [number, T])[]): T {
  const total = table.reduce((s, [w]) => s + w, 0);
  let r = source() * total;
  for (const [w, v] of table) {
    r -= w;
    if (r < 0) return v;
  }
  return table[table.length - 1][1];
}

let uidCounter = 0;
export function makeUid(prefix = "u"): string {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter.toString(36)}_${Math.floor(Math.random() * 46656).toString(36)}`;
}
