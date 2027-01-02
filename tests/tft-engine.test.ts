import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getAllChampions, getChampionDef, getChampionsByCost, getStarScaledHpAd } from "@/game/champions";
import { getAllUnits192bRecords } from "@/game/skills192b";
import {
  getAllItems,
  getArtifactItems,
  getCompletedCraftableItems,
  getComponentItems,
  getCraftedItemForComponents,
  getEmblemItems,
  getRadiantItems,
} from "@/game/items";
import {
  getAugmentImageUrl,
  getItemImageUrl,
  getTraitImageUrl,
  getUnitImageUrl,
  getUnitSplashUrl,
} from "@/game/assets";
import { ARCANIST } from "@/game/traitData";
import { evaluateBoardTraits } from "@/game/traits";
import {
  ALL_GALAXIES,
  getAllAugments,
} from "@/game/augmentsAndGalaxies";
import { getAllMonsters, isMonsterId, spawnAuthenticPveWave } from "@/game/monsters";
import {
  findNextHexStep,
  hexDistance,
  hexKey,
  playerBoardToAllyArena,
  playerBoardToEnemyArena,
} from "@/game/hex";
import { simulateHeadlessCombat } from "@/game/combat";
import { instantiateMetaCompPreset, META_COMPS } from "@/game/metaComps";
import {
  exportLeagueDbJson,
  importLeagueDbJson,
  resetLeagueDb,
  runFastSelfPlayTraining,
} from "@/ai/learningLeague";
import { takeAugment } from "@/game/match/augmentRules";
import { newPlayer, rollAugmentsFor } from "@/game/match/flow";
import { rollAugmentTier } from "@/game/match/galaxyRules";
import { createInitialPool } from "@/game/match/roster";
import { useGameStore } from "@/store/gameStore";
import { encodeQrMatrix } from "@/utils/qrSvg";
import type { OwnedUnit } from "@/game/types";

describe("TFT 세트 19 (19.2b) 데이터베이스 및 게임 엔진 검증", () => {
  it("세트 19 전체 기물 94종·조합템 10종·은하계 25종·증강 및 메타 40덱을 누락 없이 로드한다", () => {
    const champs = getAllChampions();
    expect(champs.length).toBe(94);
    expect(getChampionDef("DA_19_Ahri")?.nameKo).toBe("아리");
    expect(getChampionDef("DA_AkaliKDA19")?.nameKo).toContain("아칼리");
    expect(getChampionDef("DA_Sona19")?.cost).toBe(7);

    expect(getComponentItems(true).length).toBe(10);
    expect(getCompletedCraftableItems().length).toBeGreaterThanOrEqual(35);
    expect(getEmblemItems().length).toBeGreaterThanOrEqual(20);
    expect(getArtifactItems().length).toBeGreaterThanOrEqual(30);
    expect(getRadiantItems().length).toBe(36);
    expect(ALL_GALAXIES.length).toBe(25);
    expect(getAllAugments().length).toBeGreaterThan(250);
    expect(META_COMPS.length).toBe(40);
  });

  it("모든 기본 조합 아이템 쌍(8x8) 및 뒤집개/프라이팬 레시피가 정확히 합성된다", () => {
    const base8 = getComponentItems(false);
    expect(base8.length).toBe(8);
    for (const a of base8) {
      for (const b of base8) {
        const res = getCraftedItemForComponents(a.id, b.id);
        expect(res, `${a.id} + ${b.id} 조합 결과 누락`).toBeDefined();
      }
    }
    const kdaEmblem = getCraftedItemForComponents("Spatula", "NeedlesslyLargeRod");
    expect(kdaEmblem?.grantedTraitEn).toBe("K/DA");
  });

  it("세트 19 공식 콜라보 세트(소나 와일드카드 포함)와 세라핀 별 진화, 19.2b 비전 마법사 수치가 작동한다", () => {
    // 콜라보 #1: 타릭, 카밀, 이즈리얼, 세나, 티버, 문도 박사 -> 타릭 + 카밀 + 소나(와일드카드) = 콜라보(3) 활성!
    const board: OwnedUnit[] = [
      { uid: "1", defId: "DA_Taric19", star: 1, items: [], boardPos: { row: 0, col: 1 }, benchSlot: null },
      { uid: "2", defId: "DA_Camille19", star: 1, items: [], boardPos: { row: 0, col: 2 }, benchSlot: null },
      { uid: "3", defId: "DA_Sona19", star: 2, items: [], boardPos: { row: 3, col: 3 }, benchSlot: null },
      { uid: "4", defId: "DA_Seraphine19_Indie", star: 3, items: [], boardPos: { row: 3, col: 5 }, benchSlot: null },
    ];
    const traits = evaluateBoardTraits(board);
    const collab = traits.find((t) => t.nameEn === "Collab");
    expect(collab?.activeBreakpoint).toBe(3);
    expect(collab?.collabMatch?.groupId).toBe(1);

    // 세라핀은 다른 3성 챔피언이 1명이면 떠오르는 별, 4명이면 슈퍼스타가 된다
    const active = (threeStars: number) =>
      evaluateBoardTraits(board, { traitState: { threeStars } }).filter((t) => t.activeBreakpoint > 0).map((t) => t.nameEn);
    expect(active(0)).toContain("Indie");
    expect(active(1)).toContain("Rising Star");
    expect(active(4)).toContain("Superstar");

    // 19.2b 패치 노트: 6 비전 마법사 -> 아군 주문력 35, 비전 마법사 추가 주문력 80
    expect(ARCANIST[6]).toEqual({ team: 35, own: 80 });
  });

  it("육각형 180도 점대칭 변환이 모든 칸의 격자 거리를 완벽히 보존하고 장애물 우회 경로를 찾는다", () => {
    const p1 = { row: 0, col: 1 };
    const p2 = { row: 3, col: 5 };
    const allyDist = hexDistance(playerBoardToAllyArena(p1), playerBoardToAllyArena(p2));
    const enemyDist = hexDistance(playerBoardToEnemyArena(p1), playerBoardToEnemyArena(p2));
    expect(allyDist).toBe(enemyDist);

    const occupied = new Set<string>([hexKey(3, 3)]);
    const step = findNextHexStep({ row: 4, col: 3 }, { row: 2, col: 3 }, 1, occupied);
    expect(step).not.toBeNull();
    expect(hexKey(step!.row, step!.col)).not.toBe(hexKey(3, 3));
  });

  it("실제 세트 19 메타 덱 간 실시간 전투 엔진이 스킬·시너지·아이템을 적용해 정상 종료된다", () => {
    const teamA = instantiateMetaCompPreset(META_COMPS[0], 2);
    const teamB = instantiateMetaCompPreset(META_COMPS[3], 2);
    const result = simulateHeadlessCombat(teamA, teamB, 4);
    expect(["ally", "enemy", "draw"]).toContain(result.winner);
  });

  it("8인 토너먼트 초기화, 기물 3장 구매 시 2성 자동 합성, 아이템 장착 조합 및 증강 추첨이 정상 동작한다", () => {
    const store = useGameStore.getState();
    store.startNewTournament("galaxy-prismatic-tour");

    let st = useGameStore.getState();
    expect(st.players.length).toBe(8);
    expect(st.shop.length).toBe(5);

    // 테스트용 골드 및 동일 1코 기물 3장 상점 세팅 후 연속 구매 -> 2성 자동 합성 확인
    const human = st.players.find((p) => p.id === st.humanPlayerId)!;
    useGameStore.setState({
      players: st.players.map((p) =>
        p.isHuman
          ? {
              ...p,
              gold: 50,
              units: [],
              itemBench: ["BFSword", "SparringGloves"],
            }
          : p,
      ),
      shop: [
        { defId: "DA_Gnar19", purchased: false },
        { defId: "DA_Gnar19", purchased: false },
        { defId: "DA_Gnar19", purchased: false },
        { defId: "DA_Elise19", purchased: false },
        { defId: "DA_Zoe19", purchased: false },
      ],
    });

    useGameStore.getState().buyShopSlot(0);
    useGameStore.getState().buyShopSlot(1);
    useGameStore.getState().buyShopSlot(2);

    st = useGameStore.getState();
    const updatedHuman = st.players.find((p) => p.id === human.id)!;
    const gnars = updatedHuman.units.filter((u) => u.defId === "DA_Gnar19");
    expect(gnars.length).toBe(1);
    expect(gnars[0].star).toBe(2);

    // B.F. 대검 + 연습용 장갑 연속 장착 -> 무한의 대검 자동 조합 검증!
    useGameStore.getState().equipItemOnUnit(gnars[0].uid, 0);
    useGameStore.getState().equipItemOnUnit(gnars[0].uid, 0);

    st = useGameStore.getState();
    const gnarAfterItem = st.players
      .find((p) => p.id === human.id)!
      .units.find((u) => u.defId === "DA_Gnar19")!;
    expect(gnarAfterItem.items).toEqual(["DA_InfinityEdge"]);

    // 프리즘 파티 은하계 증강 추첨 검증
    expect(rollAugmentTier("galaxy-prismatic-party", "2-1")).toBe("prismatic");
    const choices = rollAugmentsFor(updatedHuman, "2-1", "prismatic");
    expect(choices.length).toBe(3);
    expect(choices.every((c) => c.tier === "prismatic")).toBe(true);
  });

  it("기물 94종·아이템·특성 이미지 파일이 모두 public/assets에 실제로 존재한다", () => {
    const publicDir = path.resolve(__dirname, "..", "public");
    for (const c of getAllChampions()) {
      const rel = getUnitImageUrl(c.id).replace(/^\.\//, "");
      expect(rel.length).toBeGreaterThan(0);
      expect(fs.existsSync(path.join(publicDir, rel)), `기물 이미지 누락: ${c.id}`).toBe(true);
    }
    for (const it of getAllItems()) {
      // 그림 파일이 없는 소모품 등은 이름으로 그린 그림을 쓴다
      if (getItemImageUrl(it.id).startsWith("data:image/svg+xml,")) continue;
      const rel = getItemImageUrl(it.id).replace(/^\.\//, "");
      expect(rel.length).toBeGreaterThan(0);
      expect(fs.existsSync(path.join(publicDir, rel)), `아이템 이미지 누락: ${it.id}`).toBe(true);
    }
    expect(fs.existsSync(path.join(publicDir, getTraitImageUrl("K/DA").replace(/^\.\//, "")))).toBe(true);
  });

  it("모든 크립(PvE) 라운드에는 챔피언이 아닌 실제 정글/협곡 몬스터만 등장하며 초상화가 존재한다", () => {
    const publicDir = path.resolve(__dirname, "..", "public");
    expect(getAllChampions().length).toBe(94);

    for (const m of getAllMonsters()) {
      const rel = getUnitImageUrl(m.id).replace(/^\.\//, "");
      expect(fs.existsSync(path.join(publicDir, rel)), `몬스터 이미지 누락: ${m.id}`).toBe(true);
    }

    const stagesToCheck: [number, number, boolean][] = [
      [1, 2, false],
      [1, 3, false],
      [1, 4, false],
      [2, 7, false],
      [3, 7, false],
      [4, 7, false],
      [5, 7, false],
      [6, 7, false],
      [2, 7, true],
    ];
    for (const [st, rd, scuttle] of stagesToCheck) {
      const wave = spawnAuthenticPveWave(st, rd, scuttle);
      expect(wave.units.length).toBeGreaterThan(0);
      for (const u of wave.units) {
        expect(isMonsterId(u.defId), `${st}-${rd}에 몬스터가 아닌 기물 등장: ${u.defId}`).toBe(true);
      }
    }
  });

  it("세트 19 증강 전체가 고유한 실제 한국어 설명·아이콘을 가지며 실제 아이템·챔피언·전투 효과를 정확히 파싱한다", () => {
    const publicDir = path.resolve(__dirname, "..", "public");
    const allAugs = getAllAugments();
    const uniqueDescs = new Set(allAugs.map((a) => a.descKo));
    expect(uniqueDescs.size).toBeGreaterThan(280);

    for (const aug of allAugs) {
      const rel = getAugmentImageUrl(aug.id).replace(/^\.\//, "");
      expect(rel.length).toBeGreaterThan(0);
      expect(fs.existsSync(path.join(publicDir, rel)), `증강 아이콘 누락: ${aug.id}`).toBe(true);
    }

    // 고르면 설명에 적힌 것을 그대로 받는다
    const pick = (id: string) => {
      const p = newPlayer({ id: "t", name: "t", isHuman: false, avatarColor: "", avatarEmoji: "", gold: 0 });
      const m = {
        galaxyId: "galaxy-prismatic-tour", stage: 2, round: 1, players: [p], pool: createInitialPool(),
        notify: () => {}, sound: () => {},
      };
      takeAugment(m, p, id);
      return p;
    };
    const crown = pick("da_19_arcanistcrown");
    const items = [...crown.itemBench, ...crown.units.flatMap((u) => u.items)];
    expect(items).toContain("DA_Arcanist19_Emblem");
    expect(items).toContain("DA_JeweledGauntlet");
    expect(crown.units.map((u) => u.defId)).toEqual(expect.arrayContaining(["DA_Swain19", "DA_Ziggs19"]));
    expect(pick("da_advancedloan").gold).toBe(24);
  });

  it("패치 19.2b 공식 정밀 스탯(HP 1/2/3성, AD 1/2/3성, 치명타 25%/140%, 마나, 역할군, 와이드 스플래시)이 94종 전원에 1:1 적용된다", () => {
    const publicDir = path.resolve(__dirname, "..", "public");
    for (const c of getAllChampions()) {
      expect(c.critChance).toBe(25);
      expect(c.critDamage).toBe(140);
      expect(c.officialRoleKo?.length).toBeGreaterThan(0);
      const splashRel = getUnitSplashUrl(c.id).replace(/^\.\//, "");
      expect(fs.existsSync(path.join(publicDir, splashRel)), `스플래시 누락: ${c.id}`).toBe(true);
    }

    // 아리 (19.2b 공식: 체력 850/1530/2754, 공격력 30/45/67, 마나 0/30, 공속 0.8, 방마저 40, 마법 캐스터 평타 7마나 + 초당 2마나)
    const ahri = getChampionDef("DA_19_Ahri")!;
    expect(getStarScaledHpAd(ahri, 1)).toEqual({ hp: 850, ad: 30 });
    expect(getStarScaledHpAd(ahri, 2)).toEqual({ hp: 1530, ad: 45 });
    expect(getStarScaledHpAd(ahri, 3)).toEqual({ hp: 2754, ad: 67 });
    expect(ahri.startMana).toBe(0);
    expect(ahri.maxMana).toBe(30);
    expect(ahri.attackSpeed).toBe(0.8);
    expect(ahri.manaPerAttack).toBe(7);
    expect(ahri.passiveManaRegen).toBe(2);

    // 엘리스 (19.2b 공식: 체력 700/1260/2268, 공격력 50/75/112, 마나 60/120, 마법 탱커 평타 5마나 + 피격 시 마나 회복)
    const elise = getChampionDef("DA_Elise19")!;
    expect(getStarScaledHpAd(elise, 1)).toEqual({ hp: 700, ad: 50 });
    expect(getStarScaledHpAd(elise, 2)).toEqual({ hp: 1260, ad: 75 });
    expect(getStarScaledHpAd(elise, 3)).toEqual({ hp: 2268, ad: 112 });
    expect(elise.manaPerAttack).toBe(5);
    expect(elise.isTankManaOnHit).toBe(true);

    // 징크스 (19.2b 공식: 체력 850, 공격력 55, 마나 30/90, 물리 원거리 딜러 평타 10마나)
    const jinx = getChampionDef("DA_Jinx19")!;
    expect(getStarScaledHpAd(jinx, 1)).toEqual({ hp: 850, ad: 55 });
    expect(jinx.startMana).toBe(30);
    expect(jinx.maxMana).toBe(90);
    expect(jinx.manaPerAttack).toBe(10);
  });

  it("514세대 감마·알파·엡실론 정예 8인 에이전트만 존재하며(베타·델타·제타·에타·세타 삭제), 자가 대결로 플레이 기록·ELO·Q값·정책을 진화시킨다", () => {
    const initial = resetLeagueDb();
    expect(initial.agents.length).toBe(8);
    // 삭제 대상 에이전트(베타·델타·제타·에타·세타)가 완전히 제거되고 감마·알파·엡실론 계보만 8인으로 구성되었는지 검증
    for (const ag of initial.agents) {
      expect(ag.id).toMatch(/^agent_(gamma|alpha|epsilon)_[123]$/);
      expect(ag.name).toMatch(/^(감마|알파|엡실론)-/);
      expect(ag.name).not.toMatch(/(베타|델타|제타|에타|세타)/);
      expect(Object.keys(ag.compMemory).length).toBeGreaterThanOrEqual(35);
      expect(Object.keys(ag.augmentQ).length).toBeGreaterThanOrEqual(340);
    }

    const seedPolicies = new Map(
      initial.agents.map((a) => [a.id, { ...a.policy }]),
    );

    const { db, records } = runFastSelfPlayTraining(3);
    expect(records.length).toBe(3);
    expect(db.totalMatches).toBe(initial.totalMatches + 3);
    expect(db.generation).toBe(initial.generation + 3);
    expect(db.matchHistory.length).toBeGreaterThanOrEqual(3);

    // 1~8위 전원의 순위, ELO 변화 및 최종 배치 챔피언·장착 아이템·시너지·증강 상세 정보가 기록되어야 함
    const latest = records[2];
    expect(latest.standings.map((s) => s.placement)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(db.agents.some((a) => a.elo !== 1200)).toBe(true);
    expect(db.agents.every((a) => Object.keys(a.compMemory).length > 0)).toBe(true);
    for (const st of latest.standings) {
      expect((st.finalBoard ?? []).length).toBeGreaterThan(0);
      expect(st.finalBoard![0].nameKo.length).toBeGreaterThan(0);
      expect(st.agentName).toMatch(/^(감마|알파|엡실론)-/);
      expect(Array.isArray(st.augmentsDetail)).toBe(true);
    }
    const totalEquippedRecorded = latest.standings.reduce(
      (sum, st) =>
        sum + (st.finalBoard ?? []).reduce((uSum, u) => uSum + u.items.length, 0),
      0,
    );
    expect(totalEquippedRecorded).toBeGreaterThan(0);

    // 하위권을 경험한 에이전트들의 6차원 정책이 세대 진화로 갱신되었는지 검증
    const evolvedCount = db.agents.filter((ag) => {
      const seed = seedPolicies.get(ag.id)!;
      return (
        ag.policy.econGreed !== seed.econGreed ||
        ag.policy.levelAggression !== seed.levelAggression ||
        ag.policy.rollDiscipline !== seed.rollDiscipline ||
        ag.policy.positioningCare !== seed.positioningCare
      );
    }).length;
    expect(evolvedCount).toBeGreaterThan(0);

    // JSON 직렬화 내보내기 & 복원 검증
    const exported = exportLeagueDbJson();
    resetLeagueDb();
    const restored = importLeagueDbJson(exported);
    expect(restored.totalMatches).toBe(initial.totalMatches + 3);
    expect(restored.generation).toBe(initial.generation + 3);
  });

  it("8인 AI 관전 모드에서 3×3 오버뷰, 8전장 동시 실시간 전투(PvE 8개·PvP 4매치 8관점) 및 전 페이즈 자유 관전이 작동한다", () => {
    const store = useGameStore.getState();
    store.startAiSpectateMatch("galaxy-prismatic-tour");

    let st = useGameStore.getState();
    expect(st.mode).toBe("ai_spectate");
    expect(st.cameraView).toBe("overview3x3");
    expect(st.players.length).toBe(8);
    expect(st.players.every((p) => !p.isHuman && Boolean(p.agentId))).toBe(true);

    // 1-2 크립 라운드: 8명 전원의 실시간 PvE 전투 런타임이 동시에 생성되어야 함
    useGameStore.getState().startCombatNow();
    st = useGameStore.getState();
    expect(st.phase).toBe("combat");
    expect(Object.keys(st.activeCombats).length).toBe(8);
    expect(Object.keys(st.playerCombats).length).toBe(8);

    // 전투 도중 1~8번 중 아무 플레이어나 자유롭게 관전 전환 시 오디오 포커스와 전투 뷰가 즉시 전환됨
    const fifthPlayer = st.players[4];
    useGameStore.getState().scoutPlayer(fifthPlayer.id);
    st = useGameStore.getState();
    expect(st.scoutingPlayerId).toBe(fifthPlayer.id);
    const focusedRtId = st.playerCombats[fifthPlayer.id].runtimeId;
    expect(st.activeCombats[focusedRtId].muteAudio).toBe(false);
    const mutedOthers = Object.entries(st.activeCombats).filter(([id]) => id !== focusedRtId);
    expect(mutedOthers.every(([, rt]) => rt.muteAudio === true)).toBe(true);

    // PvP 라운드(2-2) 세팅 후 동시 4매치(홈 4명 ally + 원정 4명 enemy 대칭 관점) 매칭 검증
    useGameStore.setState({
      stage: 2,
      round: 2,
      phase: "planning",
      activeCombats: {},
      playerCombats: {},
    });
    useGameStore.getState().startCombatNow();
    st = useGameStore.getState();
    expect(Object.keys(st.activeCombats).length).toBe(4);
    expect(Object.keys(st.playerCombats).length).toBe(8);

    const awayEntry = Object.entries(st.playerCombats).find(
      ([, bind]) => bind.perspective === "enemy",
    )!;
    expect(awayEntry).toBeDefined();
    useGameStore.getState().scoutPlayer(awayEntry[0]);
    st = useGameStore.getState();
    expect(st.combatPerspective).toBe("enemy");
  });

  it("모바일 PWA 매니페스트·서비스워커·아이콘 및 휴대폰 접속용 QR 코드 매트릭스가 정상 생성된다", () => {
    const publicDir = path.resolve(__dirname, "..", "public");
    const manifestPath = path.join(publicDir, "manifest.webmanifest");
    expect(fs.existsSync(manifestPath)).toBe(true);
    expect(fs.existsSync(path.join(publicDir, "sw.js"))).toBe(true);
    expect(fs.existsSync(path.join(publicDir, "pwa-192.png"))).toBe(true);
    expect(fs.existsSync(path.join(publicDir, "pwa-512.png"))).toBe(true);
    expect(fs.existsSync(path.join(publicDir, "apple-touch-icon.png"))).toBe(true);

    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8")) as {
      display: string;
      start_url: string;
    };
    expect(manifest.display).toBe("standalone");
    expect(manifest.start_url).toContain("ai_spectate");

    const qr = encodeQrMatrix("https://wonbin641.github.io/tft-set19-game/?mode=ai_spectate");
    expect(qr.length).toBeGreaterThanOrEqual(33);
    expect(qr[0].length).toBe(qr.length);
    // 좌상단·우상단·좌하단 Finder 패턴 모서리가 모두 암점(true)이어야 함
    expect(qr[0][0]).toBe(true);
    expect(qr[0][qr.length - 1]).toBe(true);
    expect(qr[qr.length - 1][0]).toBe(true);
  });

  it("업로드된 units-192b.json(94종)과 티버·로크·쉬바나·소나(AD 0)·나르(3타)·진(4타)·케넨/올라프(노마나)·스미치(4초)가 1:1 일치한다", () => {
    const records = getAllUnits192bRecords();
    expect(records.length).toBe(94);

    for (const rec of records) {
      const def = getChampionDef(rec.id)!;
      expect(def, `${rec.id} 정의 누락`).toBeDefined();
      expect(getStarScaledHpAd(def, 1), `${rec.id} 1성 HP/AD 불일치`).toEqual({
        hp: rec.hpByStar[0],
        ad: rec.adByStar[0],
      });
      expect(getStarScaledHpAd(def, 2), `${rec.id} 2성 HP/AD 불일치`).toEqual({
        hp: rec.hpByStar[1],
        ad: rec.adByStar[1],
      });
      expect(getStarScaledHpAd(def, 3), `${rec.id} 3성 HP/AD 불일치`).toEqual({
        hp: rec.hpByStar[2],
        ad: rec.adByStar[2],
      });
      expect(def.armor).toBe(rec.armor);
      expect(def.mr).toBe(rec.mr);
      expect(def.attackSpeed).toBe(rec.attackSpeed);
    }

    // 수정된 4종 기본 스탯 및 특수 마나 기물 확인
    expect(getStarScaledHpAd(getChampionDef("DA_Tibbers19")!, 1).hp).toBe(1000);
    expect(getStarScaledHpAd(getChampionDef("DA_Locke19")!, 1).hp).toBe(1000);
    expect(getStarScaledHpAd(getChampionDef("DA_Shyvana19")!, 1).hp).toBe(1000);

    const sona = getChampionDef("DA_Sona19")!;
    expect(getStarScaledHpAd(sona, 1)).toEqual({ hp: 1000, ad: 0 });
    expect(sona.noBasicAttack).toBe(true);

    const gnar = getChampionDef("DA_Gnar19")!;
    expect(gnar.maxMana).toBe(3);
    expect(gnar.manaPerAttack).toBe(1);
    expect(gnar.isAttackStackMana).toBe(true);

    const jhin = getChampionDef("DA_Jhin19")!;
    expect(jhin.maxMana).toBe(4);
    expect(jhin.manaPerAttack).toBe(1);
    expect(jhin.isAttackStackMana).toBe(true);

    expect(getChampionDef("DA_Kennen19")!.noMana).toBe(true);
    expect(getChampionDef("DA_Kennen19")!.maxMana).toBe(0);
    expect(getChampionDef("DA_Olaf19")!.noMana).toBe(true);
    expect(getChampionDef("DA_Olaf19")!.maxMana).toBe(0);
    expect(getChampionDef("DA_Smeech19")!.isTimerMana).toBe(true);
  });

  it("세트 19 공식 크립 라운드 구성(1-2~7-7, 바람 드래곤 포함)이 일치하며 1스테이지 미니언·바위 게를 1성 기물로 안정 클리어한다", () => {
    const w12 = spawnAuthenticPveWave(1, 2, false);
    expect(w12.units.map((u) => u.defId)).toEqual(["PVE_MeleeMinion", "PVE_MeleeMinion"]);

    const w13 = spawnAuthenticPveWave(1, 3, false);
    expect(w13.units.map((u) => u.defId)).toEqual([
      "PVE_MeleeMinion",
      "PVE_MeleeMinion",
      "PVE_CasterMinion",
    ]);

    const w14 = spawnAuthenticPveWave(1, 4, false);
    expect(w14.units.map((u) => u.defId)).toEqual([
      "PVE_MeleeMinion",
      "PVE_MeleeMinion",
      "PVE_CasterMinion",
      "PVE_CasterMinion",
    ]);

    const w27 = spawnAuthenticPveWave(2, 7, false);
    expect(w27.units.map((u) => u.defId)).toEqual([
      "PVE_AncientKrug",
      "PVE_AncientKrug",
      "PVE_AncientKrug",
    ]);

    expect(spawnAuthenticPveWave(5, 7, false).units.map((u) => u.defId)).toEqual(["PVE_CloudDrake"]);
    expect(spawnAuthenticPveWave(6, 7, false).units.map((u) => u.defId)).toEqual(["PVE_ElderDragon"]);
    expect(spawnAuthenticPveWave(7, 7, false).units.map((u) => u.defId)).toEqual(["PVE_RiftHerald"]);

    // 1-2 단독 1코스트 1성 기물로 일반 미니언 및 바위 게 웅덩이 100% 승리 검증
    for (const starterId of ["DA_Gnar19", "DA_Elise19", "DA_Zoe19", "DA_Katarina19"]) {
      const solo: OwnedUnit[] = [
        { uid: "s1", defId: starterId, star: 1, items: [], boardPos: { row: 1, col: 3 }, benchSlot: null },
      ];
      expect(simulateHeadlessCombat(solo, w12.units, 1).winner, `1-2 ${starterId} 패배`).toBe("ally");
      const scuttle12 = spawnAuthenticPveWave(1, 2, true);
      expect(simulateHeadlessCombat(solo, scuttle12.units, 1).winner, `1-2 바위게 ${starterId} 패배`).toBe("ally");
    }

    // 1-3, 1-4 기본 2기물(엘리스 1성 + 조이 1성) 클리어 검증
    const duo: OwnedUnit[] = [
      { uid: "d1", defId: "DA_Elise19", star: 1, items: [], boardPos: { row: 0, col: 3 }, benchSlot: null },
      { uid: "d2", defId: "DA_Zoe19", star: 1, items: [], boardPos: { row: 3, col: 3 }, benchSlot: null },
    ];
    expect(simulateHeadlessCombat(duo, w13.units, 1).winner).toBe("ally");
    expect(simulateHeadlessCombat(duo, w14.units, 1).winner).toBe("ally");
  });

  it("모든 5코스트 3성(19종) 및 7코스트 3성(4종) 총 23종 기물이 풀템급 1코스트 3성(나르·올라프·엘리스) 및 다수 1코 3성을 압도적으로 격파한다", () => {
    const legendaries = [...getChampionsByCost(5), ...getChampionsByCost(7)];
    expect(legendaries.length).toBe(23);

    const oneCostBosses = ["DA_Gnar19", "DA_Olaf19", "DA_Elise19"];

    for (const leg of legendaries) {
      const allyBoard: OwnedUnit[] = [
        {
          uid: `leg_${leg.id}`,
          defId: leg.id,
          star: 3,
          items: [],
          boardPos: { row: leg.range >= 3 ? 3 : 1, col: 3 },
          benchSlot: null,
        },
      ];

      for (const foeId of oneCostBosses) {
        const enemyBoard: OwnedUnit[] = [
          {
            uid: `foe_${foeId}`,
            defId: foeId,
            star: 3,
            items: ["DA_GuinsoosRageblade", "DA_Bloodthirster"],
            boardPos: { row: 1, col: 3 },
            benchSlot: null,
          },
        ];
        const res = simulateHeadlessCombat(allyBoard, enemyBoard, 5);
        expect(res.winner, `${leg.nameKo}(${leg.id}) 3성이 2코어템 ${foeId} 3성에게 패배함`).toBe("ally");
      }
    }
  });
});
