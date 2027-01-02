import { brainFinder, createLeagueBots, loadLeagueDb, outcomeOf, recordMatchAndImproveAgents } from "@/ai/learningLeague";
import { ALL_GALAXIES, getGalaxyDef } from "@/game/augmentsAndGalaxies";
import { stepCombat } from "@/game/combat";
import { type BrainOf, desiredUnits, runBotTurn } from "@/game/match/bots";
import { alivePlayers, type MatchCtx } from "@/game/match/context";
import {
  advanceRound, botsChooseAugments, chooseAugment, createFights, type Fight, finishMatch, getRoundKind, lockBoards,
  newPlayer, rollAugmentsFor, settleFights, startMatch,
} from "@/game/match/flow";
import { augmentStageOf, rollAugmentTier } from "@/game/match/galaxyRules";
import {
  botCarouselPick, buildCarousel, carouselOrder, closeCarousel, openOrb, takeCarouselEntry,
} from "@/game/match/loot";
import { pick } from "@/game/match/random";
import { createInitialPool } from "@/game/match/roster";
import { rollShop } from "@/game/match/shop";
import { sfx } from "@/game/sound";
import type { CarouselEntry, PlayerState } from "@/game/types";
import { botsOf, commitMatch, humanOf, openMatch, type StoreKit } from "./core";
import { clearSavedMatch, readSavedMatch, saveMatch } from "./persist";
import { createTimer } from "./timer";
import type { ArenaPairingBinding, GameStoreState, MatchSlice } from "./types";

const HUMAN_ID = "human";
const SPECTATOR_ID = "__spectator__";

const PLANNING_SEC = 26;
const PLANNING_SEC_SPECTATE = 6.5;
const AFTER_FIGHT_SEC = 2.2;
const AFTER_FIGHT_SEC_SPECTATE = 1.5;
const CAROUSEL_PICK_SEC = 14;
const CAROUSEL_BOTS_FIRST_SEC = 1.6;
const CAROUSEL_SPECTATE_SEC = 2;
const CAROUSEL_TURN_SPEED = 0.72;
export const NEXT_MATCH_SEC = 3.8;
/** 저장된 경기를 이어서 할 때 다시 살펴볼 시간 */
const RESUME_SEC = 20;

const NO_FIGHTS = {
  fights: [], activeCombats: {}, playerCombats: {}, combat: null, combatPerspective: "ally", currentOpponentId: null,
} satisfies Partial<GameStoreState>;

const galaxyOf = (id?: string): string => (id && id !== "random" ? id : pick(ALL_GALAXIES).id);

/** 전투 목록을 화면이 쓰는 모양(전투별, 사람별)으로 바꾼다 */
function bindFights(m: Pick<MatchCtx, "players">, fights: Fight[]) {
  const nameOf = (id: string) => {
    const p = m.players.find((x) => x.id === id);
    return p ? `${p.avatarEmoji} ${p.name}` : id;
  };
  const activeCombats: GameStoreState["activeCombats"] = {};
  const playerCombats: Record<string, ArenaPairingBinding> = {};
  for (const f of fights) {
    activeCombats[f.id] = f.rt;
    const common = { runtimeId: f.id, isGhost: f.isGhost, isPve: f.isPve };
    playerCombats[f.homeId] = {
      ...common, perspective: "ally", isHome: true, opponentId: f.rt.opponentId, opponentName: f.rt.opponentName,
    };
    if (f.awayId && !f.isGhost) {
      playerCombats[f.awayId] = {
        ...common, perspective: "enemy", isHome: false, opponentId: f.homeId, opponentName: nameOf(f.homeId),
      };
    }
  }
  return { fights, activeCombats, playerCombats };
}

/** 화면에 띄울 전투를 고르고, 그 전투만 소리를 내게 한다 */
function focusOn(
  playerId: string,
  activeCombats: GameStoreState["activeCombats"],
  playerCombats: GameStoreState["playerCombats"],
): Pick<GameStoreState, "combat" | "combatPerspective" | "currentOpponentId"> {
  const mine = playerCombats[playerId];
  for (const [id, rt] of Object.entries(activeCombats)) rt.muteAudio = id !== mine?.runtimeId;
  return {
    combat: mine ? (activeCombats[mine.runtimeId] ?? null) : null,
    combatPerspective: mine?.perspective ?? "ally",
    currentOpponentId: mine?.opponentId ?? null,
  };
}

export function createMatchSlice(kit: StoreKit): MatchSlice {
  const { set, get, toast } = kit;
  const phaseDone = createTimer(kit, "phaseTimer");
  const breakDone = createTimer(kit, "autoNextTimer");

  // 학습 기록에서 읽은 AI 의 판단 근거. 경기를 시작하거나 이어 할 때 새로 읽는다
  let brainOf: BrainOf | null = null;
  const brains = (): BrainOf => (brainOf ??= brainFinder(loadLeagueDb()));
  const planBots = (m: MatchCtx) => {
    for (const p of botsOf(m)) runBotTurn(m, p, brains()(p));
  };

  function begin(galaxyId: string, players: PlayerState[], spectate: boolean): void {
    brainOf = null;
    const m: MatchCtx = { ...openMatch(kit), galaxyId, stage: 1, round: 2, players, pool: createInitialPool(), inCombat: false };
    startMatch(m);
    planBots(m);
    const me = humanOf(m);
    commitMatch(kit, m, {
      ...NO_FIGHTS,
      mode: spectate ? "ai_spectate" : "tournament",
      cameraView: spectate ? "overview3x3" : "single",
      phase: "planning",
      phaseTimer: spectate ? PLANNING_SEC_SPECTATE : PLANNING_SEC,
      galaxyId,
      humanPlayerId: spectate ? SPECTATOR_ID : HUMAN_ID,
      scoutingPlayerId: m.players[0].id,
      lastOpponents: {},
      shop: me ? rollShop(m, me) : [],
      shopLocked: false,
      augmentChoices: [],
      carouselEntries: [],
      lootOrbs: [],
      selectedUnitUid: null,
      selectedItemBenchIndex: null,
      parkedMatch: null,
      aiLabOpen: false,
      loopError: null,
      autoNextTimer: NEXT_MATCH_SEC,
    });
  }

  /** 새 라운드의 준비 시간·증강·공동 선택으로 들어간다. advanceRound 바로 뒤에 부른다 */
  function enterRound(m: MatchCtx, extra: Partial<GameStoreState> = {}): void {
    const s = get();
    const spectate = s.mode === "ai_spectate";
    const augStage = augmentStageOf(m.stage, m.round);
    const tier = augStage ? rollAugmentTier(m.galaxyId, augStage) : null;
    if (augStage && tier) botsChooseAugments(m, augStage, tier, brains());
    planBots(m);

    const me = humanOf(m);
    const shop = me ? (s.shopLocked ? s.shop : rollShop(m, me, s.shop)) : [];
    const common: Partial<GameStoreState> = {
      ...NO_FIGHTS, shop, shopLocked: false, scoutingPlayerId: watchableId(m, s.scoutingPlayerId, spectate), ...extra,
    };

    if (getRoundKind(m.stage, m.round) === "carousel") {
      const entries = buildCarousel(m);
      const order = carouselOrder(m);
      const turn = me ? order.findIndex((p) => p.id === me.id) : -1;
      const bots = turn > 0 ? order.slice(0, turn) : [];
      for (const p of bots) botPick(m, p, entries);
      const waits = turn < 0 || bots.length > 0;
      commitMatch(kit, m, {
        ...common,
        phase: "carousel",
        carouselEntries: entries,
        carouselAngle: 0,
        carouselCanHumanPick: !waits,
        carouselPickTimer: turn < 0 ? CAROUSEL_SPECTATE_SEC : waits ? CAROUSEL_BOTS_FIRST_SEC : CAROUSEL_PICK_SEC,
      });
      toast(`스테이지 ${m.stage}-4 공동 선택이 시작됩니다!`, "gold");
      return;
    }
    if (augStage && tier && me) {
      commitMatch(kit, m, {
        ...common,
        phase: "augment",
        augmentTier: tier,
        augmentChoices: rollAugmentsFor(me, augStage, tier),
        augmentRerolled: [false, false, false],
      });
      return;
    }
    if (augStage) toast(`✦ ${augStage} AI 8명이 증강을 골랐습니다.`, "purple");
    commitMatch(kit, m, {
      ...common, phase: "planning", phaseTimer: spectate ? PLANNING_SEC_SPECTATE : PLANNING_SEC,
    });
  }

  /** 보고 있던 AI 가 탈락했으면 가장 앞선 AI 로 옮긴다 */
  function watchableId(m: MatchCtx, id: string, spectate: boolean): string {
    const now = m.players.find((p) => p.id === id);
    if (now && (!spectate || now.eliminatedRank === null)) return id;
    return [...alivePlayers(m)].sort((a, b) => b.hp - a.hp)[0]?.id ?? m.players[0].id;
  }

  // ------------------------------------------------------------ 공동 선택

  function botPick(m: MatchCtx, p: PlayerState, entries: CarouselEntry[]): void {
    const entry = botCarouselPick(entries, desiredUnits(p, m.stage));
    if (entry) takeCarouselEntry(m, p, entry);
  }

  /** 아직 고르지 않은 봇이 고르고, 남은 챔피언을 돌려놓은 뒤 다음 라운드로 간다 */
  function endCarousel(m: MatchCtx, entries: CarouselEntry[]): void {
    for (const p of carouselOrder(m)) {
      if (!p.isHuman && !entries.some((e) => e.pickedByPlayerId === p.id)) botPick(m, p, entries);
    }
    closeCarousel(m, entries);
    advanceRound(m);
    enterRound(m, { carouselEntries: [], carouselCanHumanPick: false });
  }

  function tickCarousel(dt: number): void {
    const s = get();
    const spectate = s.mode === "ai_spectate";
    const speed = spectate ? Math.min(4, s.combatSpeed) : 1;
    const left = s.carouselPickTimer - dt * speed;
    let canPick = s.carouselCanHumanPick;
    let pickTimer = left;
    if (left <= 0) {
      const m = openMatch(kit);
      const me = humanOf(m);
      const waitsForMe = Boolean(me && carouselOrder(m).some((p) => p.id === me.id));
      if (!waitsForMe) {
        endCarousel(m, structuredClone(s.carouselEntries));
        return;
      }
      if (canPick) {
        // 시간이 다 되면 가진 챔피언을 먼저, 없으면 비싼 챔피언을 대신 고른다
        const best = botCarouselPick(s.carouselEntries, new Set(me?.units.map((u) => u.defId)));
        if (best) s.pickCarouselEntry(best.id);
        else endCarousel(m, structuredClone(s.carouselEntries));
        return;
      }
      canPick = true;
      pickTimer = CAROUSEL_PICK_SEC;
    }
    const angle = (s.carouselAngle + dt * CAROUSEL_TURN_SPEED * Math.min(4, s.combatSpeed)) % (Math.PI * 2);
    set({
      carouselAngle: angle,
      carouselEntries: s.carouselEntries.map((e, i) => ({
        ...e, angleRad: (i / s.carouselEntries.length) * Math.PI * 2 + angle,
      })),
      carouselCanHumanPick: canPick,
      carouselPickTimer: pickTimer,
    });
  }

  // ------------------------------------------------------------ 전투와 정산

  function tickCombat(dt: number): void {
    const s = get();
    for (const f of s.fights) {
      if (f.rt.finished) continue;
      try {
        stepCombat(f.rt, dt * s.combatSpeed);
      } catch (err) {
        // 전투 하나의 오류가 경기 전체를 멈추지 않게 그 전투만 무승부로 끝낸다
        console.error("전투 계산 오류", f.id, err);
        f.rt.finished = true;
        f.rt.winner = "draw";
        toast("전투 하나에서 오류가 나 무승부로 처리했습니다.", "red");
      }
    }
    if (s.fights.every((f) => f.rt.finished)) settle();
    else set({ combatTickVersion: s.combatTickVersion + 1 });
  }

  function settle(): void {
    const s = get();
    const m = { ...openMatch(kit), inCombat: false };
    const result = settleFights(m, s.fights);
    if (result.humanOutcome === "win") sfx.victory();
    else if (result.humanOutcome) sfx.defeat();
    for (const p of result.eliminated) {
      if (!p.isHuman) toast(`${p.avatarEmoji} ${p.name} 탈락! (${p.eliminatedRank}위)`, "cyan");
    }

    const me = humanOf(m);
    const over = alivePlayers(m).length <= 1 || (me !== null && me.eliminatedRank !== null);
    if (!over) {
      commitMatch(kit, m, {
        lootOrbs: result.humanOrbs,
        phase: "post_combat",
        phaseTimer: s.mode === "ai_spectate" ? AFTER_FIGHT_SEC_SPECTATE : AFTER_FIGHT_SEC,
        combatTickVersion: s.combatTickVersion + 1,
      });
      return;
    }

    finishMatch(m);
    clearSavedMatch();
    if (me?.eliminatedRank === 1) sfx.starUp(3);
    const { db, record } = recordMatchAndImproveAgents(
      outcomeOf({
        galaxyId: m.galaxyId, mode: s.mode === "ai_spectate" ? "live_spectate" : "human_tournament", totalStages: m.stage,
      }, m.players),
    );
    for (const p of m.players) p.elo = db.agents.find((a) => a.id === p.agentId)?.elo ?? p.elo;
    toast(`🧠 학습 완료: ${record.lessonSummaryKo}`, "purple");
    commitMatch(kit, m, {
      phase: "gameover",
      lootOrbs: [],
      autoNextTimer: NEXT_MATCH_SEC,
      leagueRevision: s.leagueRevision + 1,
      combatTickVersion: s.combatTickVersion + 1,
    });
  }

  return {
    phase: "lobby",
    galaxyId: "galaxy-prismatic-tour",
    stage: 1,
    round: 2,
    phaseTimer: PLANNING_SEC,
    players: [],
    humanPlayerId: HUMAN_ID,
    scoutingPlayerId: HUMAN_ID,
    lastOpponents: {},
    pool: createInitialPool(),
    shop: [],
    shopLocked: false,
    augmentTier: "gold",
    augmentChoices: [],
    augmentRerolled: [false, false, false],
    carouselEntries: [],
    carouselAngle: 0,
    carouselCanHumanPick: false,
    carouselPickTimer: 0,
    lootOrbs: [],
    combatTickVersion: 0,
    ...NO_FIGHTS,

    startNewTournament: (requested) => {
      const galaxyId = galaxyOf(requested);
      const me = newPlayer({
        id: HUMAN_ID, name: "나 (전략가)", isHuman: true, avatarColor: "#f59e0b", avatarEmoji: "👑",
        decisionLog: ["[1-2] 매치 시작"],
      });
      const bots = createLeagueBots(loadLeagueDb(), galaxyId, 7, (i) => `bot_${i + 1}`);
      begin(galaxyId, [me, ...bots], false);
      toast(`은하계 [${getGalaxyDef(galaxyId).nameKo}] 매치가 시작되었습니다! (학습된 AI 7인 참전)`, "purple");
    },

    startAiSpectateMatch: (requested) => {
      const galaxyId = galaxyOf(requested);
      const db = loadLeagueDb();
      begin(galaxyId, createLeagueBots(db, galaxyId, 8), true);
      toast(`🤖 세대 #${db.generation} 8인 AI 자율 대결 시작! ([${getGalaxyDef(galaxyId).nameKo}])`, "cyan");
    },

    returnToLobby: () => {
      // 나가기 바로 전의 모습까지 저장해 "이어하기"로 돌아올 수 있게 한다
      saveMatch(get());
      set({
        ...NO_FIGHTS, mode: "tournament", cameraView: "single", phase: "lobby", lootOrbs: [], parkedMatch: null,
        selectedUnitUid: null, selectedItemBenchIndex: null, loopError: null,
      });
    },

    resumeSavedMatch: () => {
      const saved = readSavedMatch();
      if (!saved) {
        toast("이어서 할 경기가 없습니다.", "red");
        return;
      }
      brainOf = null;
      const fighting = saved.phase === "combat";
      set({
        ...NO_FIGHTS,
        ...saved,
        mode: "tournament",
        cameraView: "single",
        // 전투 중에 닫은 경기는 그 라운드의 준비 시간부터 다시 한다
        phase: fighting ? "planning" : saved.phase,
        phaseTimer: saved.phase === "planning" || fighting ? RESUME_SEC : saved.phaseTimer,
        scoutingPlayerId: HUMAN_ID,
        humanPlayerId: HUMAN_ID,
        selectedUnitUid: null,
        selectedItemBenchIndex: null,
        parkedMatch: null,
        loopError: null,
      });
      toast(`${saved.stage}-${saved.round}부터 이어서 합니다.`, "green");
    },

    scoutPlayer: (playerId) => {
      const s = get();
      if (!s.players.some((p) => p.id === playerId)) return;
      const live = s.phase === "combat" || s.phase === "post_combat";
      set({
        scoutingPlayerId: playerId,
        selectedUnitUid: null,
        ...(live ? focusOn(playerId, s.activeCombats, s.playerCombats) : {}),
      });
    },

    startCombatNow: () => {
      const s = get();
      if (s.mode === "sandbox" || s.phase !== "planning") return;
      const m = openMatch(kit);
      const me = humanOf(m);
      // 줍지 않은 전리품 구는 대신 연다
      if (me) for (const orb of s.lootOrbs) openOrb(m, me, orb);
      lockBoards(m);
      const watched = watchableId(m, s.scoutingPlayerId, s.mode === "ai_spectate");
      const lastOpponents = { ...s.lastOpponents };
      const bound = bindFights(m, createFights(m, lastOpponents, { audioPlayerId: watched }));
      commitMatch(kit, m, {
        ...bound,
        ...focusOn(watched, bound.activeCombats, bound.playerCombats),
        phase: "combat",
        scoutingPlayerId: watched,
        lastOpponents,
        lootOrbs: [],
        selectedUnitUid: null,
        choicesHidden: true,
      });
    },

    chooseAugment: (index) => {
      const s = get();
      const aug = s.augmentChoices[index];
      if (s.phase !== "augment" || !aug) return;
      const m = openMatch(kit);
      const me = humanOf(m);
      if (!me) return;
      chooseAugment(m, me, aug);
      sfx.craftItem();
      toast(`증강 [${aug.nameKo}] 선택 완료!`, "purple");
      commitMatch(kit, m, { phase: "planning", phaseTimer: PLANNING_SEC, augmentChoices: [] });
    },

    rerollAugmentSlot: (index) => {
      const s = get();
      const stage = augmentStageOf(s.stage, s.round);
      const me = humanOf(s);
      if (s.phase !== "augment" || s.augmentRerolled[index] || !stage || !me) return;
      const [fresh] = rollAugmentsFor(me, stage, s.augmentTier, s.augmentChoices.map((c) => c.id), 1);
      if (!fresh) return;
      sfx.reroll();
      set({
        augmentChoices: s.augmentChoices.map((c, i) => (i === index ? fresh : c)),
        augmentRerolled: s.augmentRerolled.map((v, i) => v || i === index) as [boolean, boolean, boolean],
      });
    },

    pickCarouselEntry: (entryId) => {
      const s = get();
      if (s.phase !== "carousel" || !s.carouselCanHumanPick) return;
      const m = openMatch(kit);
      const me = humanOf(m);
      const entries = structuredClone(s.carouselEntries);
      const entry = entries.find((e) => e.id === entryId && !e.pickedByPlayerId);
      if (!me || !entry) return;
      takeCarouselEntry(m, me, entry);
      sfx.craftItem();
      endCarousel(m, entries);
    },

    skipRound: () => {
      const s = get();
      set({ loopError: null });
      if (s.mode === "sandbox" || s.phase === "lobby" || s.phase === "gameover") return;
      const m = { ...openMatch(kit), inCombat: false };
      advanceRound(m);
      enterRound(m);
      toast("오류가 난 라운드를 건너뛰었습니다.", "cyan");
    },

    tickLoop: (dtSeconds) => {
      const s = get();
      if (s.loopError) return;
      const dt = Math.min(0.1, Math.max(0.001, dtSeconds));

      if (s.mode === "sandbox") {
        if (!s.combat || s.combat.finished) return;
        stepCombat(s.combat, dt * s.combatSpeed);
        set({ combatTickVersion: s.combatTickVersion + 1 });
        return;
      }

      const spectate = s.mode === "ai_spectate";
      switch (s.phase) {
        case "gameover":
          if (spectate && s.autoNextMatch && breakDone(dt)) s.startAiSpectateMatch("random");
          return;
        case "carousel":
          tickCarousel(dt);
          return;
        case "planning":
          if (phaseDone(dt * (spectate ? s.combatSpeed : 1))) s.startCombatNow();
          return;
        case "combat":
          tickCombat(dt);
          return;
        case "post_combat":
          if (phaseDone(dt * (spectate ? Math.min(4, s.combatSpeed) : 1))) {
            const m = openMatch(kit);
            advanceRound(m);
            enterRound(m);
          }
          return;
        default:
      }
    },
  };
}
