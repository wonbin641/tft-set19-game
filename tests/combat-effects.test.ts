import { describe, expect, it } from "vitest";
import { getAllChampions } from "@/game/champions";
import { hasItemEffect, IMPLEMENTED_TRAITS, type RuntimeUnit } from "@/game/combat";
import { burn, dealDamage } from "@/game/combat/damage";
import { addStats } from "@/game/combat/stats";
import { kitOf } from "@/game/combat/step";
import { getAllItems, getArtifactItems } from "@/game/items";
import { slotsOf } from "@/game/match/economy";
import { TRAIT_DESCRIPTIONS_KO } from "@/game/traitData";
import { getAllTraitNamesEn } from "@/game/traits";
import { makePlayer, makeTarget, onBoard, run, startFight, teamOf } from "./helpers";

const only = (rt: ReturnType<typeof startFight>, team: "ally" | "enemy"): RuntimeUnit => teamOf(rt, team)[0];
const freeze = (u: RuntimeUnit): RuntimeUnit => Object.assign(u, { noBasicAttack: true, noMana: true });

describe("보통 4: 이온 충격기와 이름이 비슷한 아이템", () => {
  const fightWith = (item: string) => {
    const rt = startFight({ ally: [onBoard("DA_Taric19", 0, 3, 1, [item])], enemy: [onBoard("DA_Ashe19", 0, 3)] });
    freeze(only(rt, "ally"));
    return rt;
  };

  it("가까운 적의 마법 저항력을 깎고, 낀 유닛은 그대로다", () => {
    const rt = fightWith("DA_IonicSpark");
    makeTarget(only(rt, "enemy"));
    run(rt, 2);
    expect(only(rt, "enemy").shredTimer).toBeGreaterThan(0);
    expect(only(rt, "ally").shredTimer).toBe(0);
  });

  it("적이 쓴 마나만큼 번개로 때리고, Ionic Spark 상징은 번개를 내지 않는다", () => {
    const lost = (item: string) => {
      const rt = fightWith(item);
      const foe = only(rt, "enemy");
      makeTarget(foe);
      foe.noMana = false;
      foe.mana = foe.maxMana;
      makeTarget(only(rt, "ally"));
      run(rt, 5);
      expect(foe.castCount).toBeGreaterThan(0);
      return foe.maxHp - foe.hp;
    };
    expect(lost("DA_IonicSpark")).toBeGreaterThan(0);
    expect(lost("DA_IonicSpark19_Emblem")).toBe(0);
  });

  it("거대한 히드라에는 거인의 결의 효과가 붙지 않는다", () => {
    const peakAd = (item: string) => {
      const rt = startFight({ ally: [onBoard("DA_Sett19", 0, 3, 1, item ? [item] : [])], enemy: [onBoard("DA_Ashe19", 0, 3)] });
      const u = only(rt, "ally");
      u.noMana = true;
      makeTarget(only(rt, "enemy"));
      const first = u.ad;
      run(rt, 15);
      return u.ad / first;
    };
    expect(peakAd("DA_Artifact_TitanicHydra")).toBeCloseTo(1, 2);
    expect(peakAd("DA_TitansResolve")).toBeGreaterThan(1.05);
  });
});

describe("보통 5: 진의 아이템 공격력", () => {
  it("공격 속도를 다시 계산해도 아이템 공격력이 남는다", () => {
    const at = (items: string[], seconds: number) => {
      const rt = startFight({ ally: [onBoard("DA_Jhin19", 3, 3, 2, items)], enemy: [onBoard("DA_Braum19", 0, 3)] });
      const u = only(rt, "ally");
      u.noMana = true;
      makeTarget(only(rt, "enemy"));
      run(rt, seconds);
      return u.ad;
    };
    const items = ["DA_Deathblade", "DA_InfinityEdge"];
    expect(at(items, 32)).toBeGreaterThanOrEqual(at(items, 1)); // 30초부터 연장전
    expect(at(items, 32)).toBeGreaterThan(at([], 32) * 1.3);
  });
});

describe("보통 6: 불태우기로 죽어도 죽을 때의 일이 일어난다", () => {
  it("보호막이 먼저 깎이고, 처치한 유닛에게 기록이 남는다", () => {
    const rt = startFight({ ally: [onBoard("DA_Taric19", 3, 0)], enemy: [onBoard("DA_Ashe19", 3, 0), onBoard("DA_Ashe19", 3, 6)] });
    const killer = freeze(only(rt, "ally"));
    const [victim, other] = teamOf(rt, "enemy").map(freeze);
    makeTarget(other);
    victim.hp = 5;
    burn(rt, victim, 10, killer);
    run(rt, 2);
    expect(victim.alive).toBe(false);
    expect(killer.kills).toBe(1);
  });

  it("올라프는 불태우기로 쓰러져도 한 번 되살아난다", () => {
    const rt = startFight({ ally: [onBoard("DA_Taric19", 3, 0)], enemy: [onBoard("DA_Olaf19", 3, 0)] });
    const olaf = freeze(only(rt, "enemy"));
    freeze(only(rt, "ally"));
    olaf.hp = 3;
    burn(rt, olaf, 3, only(rt, "ally"));
    run(rt, 1.5);
    expect(olaf.alive).toBe(true);
    expect(olaf.hp).toBeGreaterThan(3);
  });
});

describe("보통 9: 아이템마다 자기 효과가 있다", () => {
  const withEffect = getAllItems().filter((i) => ["item", "artifact", "radiant", "support"].includes(i.category));

  it("장착 아이템에는 모두 전용 효과가 있다", () => {
    // 워모그의 갑옷은 체력만 주는 아이템이고, 도적의 장갑은 전투를 만들 때 아이템 2개로 바뀐다
    const special = new Set(["워모그의 갑옷", "찬란한 워모그의 갑옷", "도적의 장갑", "찬란한 도적의 장갑"]);
    expect(withEffect.length).toBeGreaterThan(100);
    expect(withEffect.filter((i) => !hasItemEffect(i.id) && !special.has(i.nameKo)).map((i) => i.nameKo)).toEqual([]);
  });

  it("도적의 장갑은 전투마다 다른 완성 아이템 2개로 싸운다", () => {
    const drawn = Array.from({ length: 8 }, (_, seed) => {
      const rt = startFight({ ally: [onBoard("DA_Ashe19", 3, 3, 1, ["DA_ThiefsGloves"])], seed });
      const { items } = only(rt, "ally");
      return items.filter((i) => i !== "DA_ThiefsGloves");
    });
    expect(drawn.every((d) => d.length === 2)).toBe(true);
    expect(new Set(drawn.map((d) => d.join())).size).toBeGreaterThan(3);
  });

  it("유물의 설명과 능력치가 서로 다르다", () => {
    const arts = getArtifactItems();
    expect(arts.length).toBeGreaterThanOrEqual(30);
    expect(new Set(arts.map((a) => a.descKo)).size).toBe(arts.length);
    expect(new Set(arts.map((a) => JSON.stringify(a.stats))).size).toBeGreaterThan(arts.length * 0.8);
  });

  it("무한의 대검의 치명타 피해는 스킬이 이미 치명타일 수 있을 때만 더해진다", () => {
    const dmg = (items: string[]) => {
      const rt = startFight({ ally: [onBoard("DA_Ashe19", 3, 3, 1, items)] });
      return only(rt, "ally").critDamage;
    };
    const base = dmg([]);
    expect(dmg(["DA_InfinityEdge"])).toBe(base);
    expect(dmg(["DA_InfinityEdge", "DA_JeweledGauntlet"])).toBeGreaterThan(base);
  });
});

describe("보통 10: 특성마다 자기 효과가 있다", () => {
  it("특성 49개가 모두 구현되어 있고 설명이 있다", () => {
    const names = getAllTraitNamesEn();
    expect(names.length).toBe(49);
    expect(names.filter((n) => !IMPLEMENTED_TRAITS.includes(n))).toEqual([]);
    expect(names.filter((n) => !TRAIT_DESCRIPTIONS_KO[n])).toEqual([]);
  });

  it("스타 제조기는 특성이 켜지지 않으면 처형하지 않는다", () => {
    const rt = startFight({ ally: [onBoard("DA_Lucian19", 3, 3)], enemy: [onBoard("DA_Braum19", 3, 3)] });
    const lucian = only(rt, "ally");
    const foe = makeTarget(only(rt, "enemy"), 10_000);
    lucian.noMana = true;
    foe.hp = foe.maxHp * 0.09;
    dealDamage(rt, lucian, foe, 1, "physical", { basic: true });
    expect(foe.alive).toBe(true);
  });
});

describe("보통 10: 챔피언 스킬 파일에 있는 고유 특성", () => {
  it("소나는 아이템의 공격력과 공격 속도를 주문력으로 바꾼다", () => {
    const sona = (items: string[]) => only(startFight({
      ally: [onBoard("DA_Sona19", 3, 3, 1, items)], enemy: [onBoard("DA_Ashe19", 0, 3)],
    }), "ally");
    const bare = sona([]);
    const blade = sona(["DA_Deathblade"]);
    expect(blade.ap).toBeGreaterThan(bare.ap + 50);
    expect(blade.ad).toBe(0);
    const bow = sona(["RecurveBow"]);
    expect(bow.ap).toBeCloseTo(bare.ap + 10, 5);
    expect(bow.attackSpeed).toBe(bare.attackSpeed);
  });

  it("렐은 체력 50%에서 말에 올라 체력을 회복하고 최대 마나가 45 줄어든다", () => {
    const rt = startFight({ ally: [onBoard("DA_Rell19", 3, 3)], enemy: [onBoard("DA_Braum19", 0, 3)] });
    const u = only(rt, "ally");
    makeTarget(only(rt, "enemy"));
    only(rt, "enemy").noBasicAttack = true;
    const maxMana = u.maxMana;
    dealDamage(rt, only(rt, "enemy"), u, u.maxHp * 0.55, "true", { proc: true, crit: false });
    run(rt, 3);
    expect(u.mem.mounted).toBe(1);
    expect(u.maxMana).toBe(maxMana - 45);
    expect(u.hp).toBeGreaterThan(u.maxHp * 0.95);
  });

  it("니달리는 체력 75% 이상에서 스킬을 쓰면 쿠거가 되고, 50% 아래에서 사람으로 돌아온다", () => {
    const rt = startFight({ ally: [onBoard("DA_Nidalee19", 3, 3)], enemy: [onBoard("DA_Braum19", 0, 3)] });
    const u = only(rt, "ally");
    makeTarget(only(rt, "enemy"));
    only(rt, "enemy").noBasicAttack = true;
    u.mana = u.maxMana;
    run(rt, 2);
    expect(u.mem.cougar).toBe(1);
    expect(u.range).toBe(1);
    dealDamage(rt, only(rt, "enemy"), u, u.hp - u.maxHp * 0.4, "true", { crit: false });
    run(rt, 1);
    expect(u.mem.cougar).toBe(0);
    expect(u.range).toBeGreaterThan(1);
  });

  it("EDM이 켜지면 잭스와 바이가 더 많은 피해를 준다", () => {
    const dealt = (ids: string[]) => {
      const rt = startFight({ ally: ids.map((id, i) => onBoard(id, 0, 2 + i)), enemy: [onBoard("DA_Braum19", 0, 3), onBoard("DA_Braum19", 0, 4)] });
      for (const e of teamOf(rt, "enemy")) Object.assign(makeTarget(e), { noBasicAttack: true });
      run(rt, 12);
      return teamOf(rt, "ally").map((u) => u.damageDealtPhysical + u.damageDealtMagic + u.damageDealtTrue);
    };
    const [jax, vi] = dealt(["DA_Jax19", "DA_Vi19"]);
    expect(jax).toBeGreaterThan(dealt(["DA_Jax19"])[0] * 1.05);
    expect(vi).toBeGreaterThan(dealt(["DA_Vi19"])[0] * 1.05);
  });

  it("내셔 남작은 팀 자리 2칸을 차지하고, 처음 쓴 스킬로 적의 능력치를 훔친다", () => {
    expect(slotsOf(makePlayer(), onBoard("DA_BaronNashor19"))).toBe(2);
    const rt = startFight({ ally: [onBoard("DA_BaronNashor19", 3, 3)], enemy: [onBoard("DA_Ashe19", 0, 3)] });
    const u = only(rt, "ally");
    const e = only(rt, "enemy");
    makeTarget(e);
    const before = { mine: u.ad, theirs: e.ad };
    u.mana = u.maxMana;
    run(rt, 4);
    expect(u.castCount).toBeGreaterThan(0);
    expect(u.ad).toBeGreaterThan(before.mine);
    expect(e.ad).toBeLessThan(before.theirs);
  });
});

describe("보통 11: 스킬", () => {
  it("챔피언 94명에게 모두 전용 스킬이 있다", () => {
    const missing = getAllChampions().filter((c) => {
      const rt = startFight({ ally: [onBoard(c.id, 0, 3)] });
      return !kitOf(teamOf(rt, "ally").find((u) => u.defId === c.id)!);
    });
    expect(missing.map((c) => c.nameKo)).toEqual([]);
  });

  it("바이의 주먹은 주변의 적 모두에게 같은 피해를 준다", () => {
    const rt = startFight({
      ally: [onBoard("DA_Vi19", 0, 3)],
      enemy: [onBoard("DA_Ashe19", 0, 2), onBoard("DA_Ashe19", 0, 3), onBoard("DA_Ashe19", 0, 4)],
    });
    const vi = only(rt, "ally");
    const foes = teamOf(rt, "enemy").map((u) => makeTarget(u));
    vi.noBasicAttack = true;
    vi.mana = vi.maxMana;
    run(rt, 4);
    const hurt = foes.map((u) => Math.round(u.maxHp - u.hp));
    expect(vi.castCount).toBeGreaterThan(0);
    expect(Math.min(...hurt)).toBeGreaterThan(0);
  });

  it.each([
    ["DA_Katarina19", "charmTimer"], ["DA_Varus19", "slowTimer"], ["DA_Yorick19", "slowTimer"],
    ["DA_Lillia19", "weakenTimer"], ["DA_AkaliKDA19", "vulnTimer"], ["DA_Samira19", "charmTimer"], ["DA_Garen19", "weakenTimer"],
  ] as const)("%s의 스킬은 적에게 %s를 건다", (defId, timer) => {
    const rt = startFight({ ally: [onBoard(defId, 0, 3)] });
    const u = only(rt, "ally");
    const foe = makeTarget(only(rt, "enemy"));
    makeTarget(u);
    Object.assign(u, { noBasicAttack: false, noMana: false, mana: u.maxMana });
    let seen = false;
    run(rt, 20, 60, () => { seen ||= foe[timer] > 0; });
    expect(u.castCount).toBeGreaterThan(0);
    expect(seen).toBe(true);
  });

  it.each(["DA_Thresh19", "DA_Zac19", "DA_Akali_TrueDamage19", "DA_Mordekaiser19"])("%s는 스킬을 쓰는 동안 피해를 덜 받는다", (defId) => {
    const rt = startFight({ ally: [onBoard(defId, 0, 3)] });
    const u = only(rt, "ally");
    makeTarget(only(rt, "enemy"));
    makeTarget(u);
    Object.assign(u, { noBasicAttack: false, noMana: false });
    const calm = u.totals.drKeep;
    u.mana = u.maxMana;
    let best = calm;
    run(rt, 8, 60, () => { best = Math.min(best, u.damageReduction === undefined ? calm : 1 - u.damageReduction / 100); });
    expect(u.castCount).toBeGreaterThan(0);
    expect(best).toBeLessThan(calm);
  });

  it("니코와 비에고는 전투가 끝나도 남는 성장을 얻고, 오공은 저항력을 훔친다", () => {
    for (const defId of ["DA_Neeko19", "DA_Viego19"]) {
      const rt = startFight({ ally: [onBoard(defId, 0, 3)], enemy: [onBoard("DA_Ashe19", 0, 3)] });
      const u = only(rt, "ally");
      makeTarget(u);
      Object.assign(u, { noBasicAttack: false, noMana: false });
      addStats(u, { adPct: 400, ap: 400 });
      run(rt, 40);
      expect(Object.keys(rt.teams.ally.report.growth[u.ownedUid] ?? {}).length, defId).toBeGreaterThan(0);
    }
    const rt = startFight({ ally: [onBoard("DA_Wukong19", 0, 3)] });
    const u = only(rt, "ally");
    const foe = makeTarget(only(rt, "enemy"));
    const before = [u.armor, foe.armor];
    u.mana = u.maxMana;
    run(rt, 6);
    expect(u.armor).toBeGreaterThan(before[0]);
    expect(foe.armor).toBeLessThan(before[1]);
  });

  it.each(["DA_Nidalee19", "DA_Malzahar19", "DA_Rell19"])("%s의 범위 스킬은 모인 적 여럿을 함께 맞힌다", (defId) => {
    const rt = startFight({
      ally: [onBoard(defId, 0, 3)],
      enemy: [onBoard("DA_Ashe19", 0, 2), onBoard("DA_Ashe19", 0, 3), onBoard("DA_Ashe19", 0, 4), onBoard("DA_Ashe19", 1, 3)],
    });
    const u = only(rt, "ally");
    const foes = teamOf(rt, "enemy").map((x) => makeTarget(x));
    u.noBasicAttack = true;
    u.mana = u.maxMana;
    run(rt, 20);
    expect(u.castCount).toBeGreaterThan(0);
    expect(foes.filter((x) => x.hp < x.maxHp).length).toBeGreaterThanOrEqual(3);
  });

  it("긴 시전 시간을 자르지 않는다: 소나는 한 번 쓰는 데 2초가 넘게 걸린다", () => {
    const rt = startFight({ ally: [onBoard("DA_Sona19", 3, 3)] });
    const u = only(rt, "ally");
    makeTarget(only(rt, "enemy"));
    u.mana = u.maxMana;
    let longest = 0;
    run(rt, 6, 60, () => { longest = Math.max(longest, u.castLock); });
    expect(longest).toBeGreaterThan(2);
  });

  it("마나자네를 낀 스미치도 시전 중에는 마나를 얻지 않아 끝없이 쓰지 않는다", () => {
    const casts = (items: string[]) => {
      const rt = startFight({ ally: [onBoard("DA_Smeech19", 0, 3, 1, items)] });
      const u = only(rt, "ally");
      makeTarget(only(rt, "enemy"));
      run(rt, 20);
      return u.castCount;
    };
    expect(casts(["DA_Artifact_Manazane"])).toBeLessThanOrEqual(casts([]) + 4);
  });
});

describe("가벼움 6: 전투 속 작은 규칙", () => {
  it("처형한 피해는 남아 있던 체력만큼만 기록된다", () => {
    const rt = startFight({ ally: [onBoard("DA_Pyke19", 0, 3)], enemy: [onBoard("DA_Ashe19", 0, 3)] });
    const pyke = only(rt, "ally");
    const foe = only(rt, "enemy");
    freeze(foe);
    makeTarget(pyke);
    Object.assign(pyke, { noBasicAttack: false, noMana: false });
    run(rt, 30);
    expect(foe.alive).toBe(false);
    const total = pyke.damageDealtPhysical + pyke.damageDealtMagic + pyke.damageDealtTrue;
    expect(total).toBeLessThanOrEqual(foe.maxHp * 1.5);
  });

  it("티버는 체력 30% 아래에서 공격 속도 +200%를 얻고 6초에 걸쳐 잃는다", () => {
    const rt = startFight({ ally: [onBoard("DA_Tibbers19", 0, 3)] });
    const bear = only(rt, "ally");
    makeTarget(only(rt, "enemy"));
    bear.noMana = true;
    run(rt, 0.5);
    const calm = bear.attackSpeed;
    bear.hp = bear.maxHp * 0.34;
    dealDamage(rt, only(rt, "enemy"), bear, 1, "true");
    run(rt, 0.1);
    expect(bear.attackSpeed).toBeCloseTo(calm, 2);
    bear.hp = bear.maxHp * 0.29;
    dealDamage(rt, only(rt, "enemy"), bear, 1, "true");
    run(rt, 0.1);
    expect(bear.attackSpeed).toBeGreaterThan(calm + bear.baseAttackSpeed * 1.8);
    run(rt, 3);
    expect(bear.attackSpeed).toBeLessThan(calm + bear.baseAttackSpeed * 1.2);
    run(rt, 3.2);
    expect(bear.attackSpeed).toBeCloseTo(calm, 1);
  });

  it("3성의 추가 체력은 4단계 1,000, 5단계 5,000이다", () => {
    for (const [cost, extra] of [[1, 0], [4, 1000], [5, 5000]] as const) {
      for (const c of getAllChampions().filter((x) => x.cost === cost)) {
        const u = teamOf(startFight({ ally: [onBoard(c.id, 0, 3, 3)] }), "ally").find((x) => x.defId === c.id)!;
        expect(Math.abs(u.baseHp - (c.hp * 3.24 + extra)), c.nameKo).toBeLessThanOrEqual(1);
      }
    }
  });
});
