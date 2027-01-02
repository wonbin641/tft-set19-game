import { describe, expect, it } from "vitest";
import { simulateHeadlessCombat, stepCombat } from "@/game/combat";
import { addShield, burn } from "@/game/combat/damage";
import { addTimed, refresh } from "@/game/combat/stats";
import { NO_LIMIT } from "@/game/combat/types";
import { instantiateMetaCompPreset, META_COMPS } from "@/game/metaComps";
import { makeTarget, onBoard, run, startFight, teamOf } from "./helpers";

const FPS = [20, 30, 60, 120, 144];

describe("심각 1: 결과가 화면 주사율에 좌우되지 않는다", () => {
  it.each(FPS)("불태우기는 초당 %i장면이어도 1초에 최대 체력의 1%%다", (fps) => {
    const rt = startFight({ ally: [onBoard("DA_Taric19", 3, 0)] });
    const [target] = teamOf(rt, "enemy");
    const [ally] = teamOf(rt, "ally");
    makeTarget(target, 100_000);
    ally.noBasicAttack = true;
    ally.noMana = true;
    burn(rt, target, 8, null);
    const before = target.hp;
    run(rt, 5.05, fps);
    expect((before - target.hp) / target.maxHp).toBeCloseTo(0.05, 4);
  });

  it("같은 전투는 장면 수가 달라도 승자, 시간, 남은 체력이 모두 같다", () => {
    const ally = instantiateMetaCompPreset(META_COMPS[0], 2);
    const enemy = instantiateMetaCompPreset(META_COMPS[5], 2);
    const results = FPS.map((fps) => {
      const rt = startFight({ ally, enemy, seed: 11 });
      for (let i = 0; i < 60 * fps && !rt.finished; i++) stepCombat(rt, 1 / fps);
      return [rt.winner, rt.elapsed.toFixed(3), rt.internalUnits.map((u) => Math.round(u.hp)).join()].join("|");
    });
    expect(new Set(results).size).toBe(1);
  });

  it("남은 공격 준비 시간을 버리지 않아 공격 속도만큼 때린다", () => {
    const rt = startFight({ ally: [onBoard("DA_Ashe19", 0, 3)], enemy: [onBoard("DA_Braum19", 0, 3)] });
    const [target] = teamOf(rt, "enemy");
    const [ashe] = teamOf(rt, "ally");
    makeTarget(target);
    ashe.noMana = true;
    ashe.fixedAttackSpeed = 3;
    refresh(ashe);
    run(rt, 2);
    const start = ashe.attackCount;
    run(rt, 20);
    expect(ashe.attackCount - start).toBeGreaterThanOrEqual(59);
    expect(ashe.attackCount - start).toBeLessThanOrEqual(61);
  });
});

describe("심각 2: 시간제 효과는 설명한 만큼만 간다", () => {
  const castLoop = (defId: string, seconds: number, each: (u: ReturnType<typeof teamOf>[number]) => void) => {
    const rt = startFight({ ally: [onBoard(defId, 0, 3)] });
    const [target] = teamOf(rt, "enemy");
    const [u] = teamOf(rt, "ally");
    makeTarget(target);
    run(rt, seconds, 60, () => each(u));
    return { rt, u };
  };

  // 기본 공격 속도에 스킬 한 번분의 증가치까지만 오른다(공식 설명: +125%, +100%, +50%)
  it.each([["DA_Graves19", 125], ["DA_TwistedFate19", 100], ["DA_Ashe19", 50]] as const)(
    "%s의 공격 속도 버프는 여러 번 써도 +%i%%를 넘지 않는다",
    (defId, pct) => {
      let peak = 0;
      const { u } = castLoop(defId, 25, (x) => { peak = Math.max(peak, x.attackSpeed); });
      expect(u.castCount).toBeGreaterThanOrEqual(3);
      // 역할과 특성이 늘 주는 몫(많아야 20%)은 따로 더한다
      expect(u.totals.asPct).toBeLessThanOrEqual(20);
      expect(peak).toBeLessThanOrEqual(u.baseAttackSpeed * (1 + (u.totals.asPct + pct) / 100) + 0.001);
    },
  );

  it.each([["DA_Vayne19", 3], ["DA_Graves19", 2], ["DA_TwistedFate19", 5], ["DA_Ashe19", 6]] as const)(
    "%s의 강화 공격은 스킬 한 번에 %i발이다",
    (defId, shots) => {
      const rt = startFight({ ally: [onBoard(defId, 0, 3)] });
      const [target] = teamOf(rt, "enemy");
      const [u] = teamOf(rt, "ally");
      makeTarget(target);
      let seen = -1;
      let fired = 0;
      run(rt, 25, 60, () => {
        if (u.castCount === 0 || u.castCount > 1) return;
        if (seen < 0) { seen = u.empowered?.left ?? 0; fired = 0; }
        const left = u.empowered?.left ?? 0;
        if (left < seen) { fired += seen - left; seen = left; }
      });
      expect(fired).toBe(shots);
    },
  );

  it.each(["DA_Leona19", "DA_Annie19"])("%s의 보호막은 쌓이지 않고 시간이 지나면 사라진다", (defId) => {
    let peak = 0;
    let firstShield = 0;
    const { rt, u } = castLoop(defId, 20, (x) => {
      if (!firstShield && x.shield > 0) firstShield = x.shield;
      peak = Math.max(peak, x.shield);
    });
    expect(firstShield).toBeGreaterThan(0);
    expect(peak).toBeLessThanOrEqual(firstShield * 2.01);
    u.noMana = true;
    u.mana = 0;
    run(rt, 6);
    expect(u.shield).toBe(0);
  });

  it("초 단위 버프는 시간이 지나면 사라지고, 다시 걸면 쌓이지 않고 새로 시작한다", () => {
    const rt = startFight({ ally: [onBoard("DA_Taric19", 3, 0)], enemy: [onBoard("DA_Braum19", 3, 0)] });
    const [a] = teamOf(rt, "ally");
    for (const u of rt.internalUnits) makeTarget(u);
    const calm = a.attackSpeed;
    addTimed(a, "시험", { asPct: 80 }, 4);
    const fast = a.attackSpeed;
    expect(fast).toBeGreaterThan(calm);
    run(rt, 2);
    addTimed(a, "시험", { asPct: 80 }, 4);
    expect(a.attackSpeed).toBe(fast);
    run(rt, 3.9);
    expect(a.attackSpeed).toBe(fast);
    run(rt, 0.2);
    expect(a.attackSpeed).toBe(calm);
  });

  it("보호막은 정해진 시간이 지나면 남은 양이 있어도 없어지고, 무기한 보호막은 남는다", () => {
    const rt = startFight({ ally: [onBoard("DA_Taric19", 3, 0)], enemy: [onBoard("DA_Braum19", 3, 0)] });
    const [a] = teamOf(rt, "ally");
    const [b] = teamOf(rt, "enemy");
    for (const u of [a, b]) makeTarget(u);
    addShield(rt, a, 500, 4);
    addShield(rt, b, 300, NO_LIMIT);
    run(rt, 3.9);
    expect(a.shield).toBe(500);
    run(rt, 0.2);
    expect(a.shield).toBe(0);
    expect(b.shield).toBe(300);
  });
});

describe("보통 12: 위쪽과 아래쪽의 조건이 같다", () => {
  it("같은 덱끼리 자리를 바꿔 싸워도 이기는 비율이 비슷하다", () => {
    let ally = 0;
    let enemy = 0;
    for (let i = 0; i < 24; i++) {
      const units = instantiateMetaCompPreset(META_COMPS[i % 12], 2);
      for (const seed of [i * 2 + 1, i * 2 + 2]) {
        const r = simulateHeadlessCombat(units, units, 4, [], [], { seed });
        if (r.winner === "ally") ally++;
        if (r.winner === "enemy") enemy++;
      }
    }
    // 48판: 한쪽이 70%를 넘게 이기면 자리 차이가 있다는 뜻이다
    expect(ally + enemy).toBeGreaterThan(20);
    expect(Math.max(ally, enemy) / (ally + enemy)).toBeLessThan(0.7);
  });
});
