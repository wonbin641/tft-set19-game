/**
 * 1) Riot Data Dragon 16.24.1 (ko_KR/tft-augments.json) 및 CommunityDragon(ko_kr.json)에서
 *    세트 19 전체 증강(360종)의 공식 한국어 설명문(변수 치환 완료)과 증강 아이콘을 수집해
 *    src/data/augments-ko-full.json 및 public/assets/augments/ 에 번들링합니다.
 * 2) 모든 크립(PvE) 라운드(1-2~1-4 미니언, 바위 게 파티, 2-7 돌거북, 3-7 어스름늑대,
 *    4-7 칼날부리, 5-7 장로 드래곤, 6-7 협곡의 전령) 전용 실제 몬스터 초상화 에셋을
 *    public/assets/monsters/ 에 번들링하고 asset-manifest.json 을 갱신합니다.
 */
import fs from "node:fs";
import path from "node:path";
import { mergeManifest, readManifest } from "./lib/manifest.mjs";
import { ROOT } from "./lib/paths.mjs";

const SNAPSHOT_PATH = path.join(ROOT, "src", "data", "snapshot.json");
const KODICT_PATH = path.join(ROOT, "src", "data", "ko-dict.json");
const AUG_FULL_OUT = path.join(ROOT, "src", "data", "augments-ko-full.json");
const PUBLIC_ASSETS = path.join(ROOT, "public", "assets");
const DDRAGON_VER = "16.24.1";

const snapshot = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, "utf-8"));
const koDict = JSON.parse(fs.readFileSync(KODICT_PATH, "utf-8"));
const manifest = readManifest();

for (const sub of ["augments", "monsters"]) {
  fs.mkdirSync(path.join(PUBLIC_ASSETS, sub), { recursive: true });
}

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
  Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
};

const norm = (s) =>
  String(s || "")
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^a-z0-9+]/g, "");

function detectImageExt(buf) {
  if (!buf || buf.length < 16) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "png";
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45
  ) {
    return "webp";
  }
  const head = buf.subarray(0, 300).toString("utf-8").trim();
  if (head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"))) {
    return "svg";
  }
  return null;
}

async function fetchBuffer(url) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(url, { headers: HEADERS, signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    const ext = detectImageExt(buf);
    if (!ext) return null;
    return { buf, ext };
  } catch {
    return null;
  }
}

async function fetchJsonSafe(url) {
  try {
    const res = await fetch(url, { headers: HEADERS });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/** HTML 태그, TFT 아이콘 토큰(%i:scaleAD% 등), @변수@ 치환 정리 */
function cleanTftDescription(rawDesc, effects = {}) {
  if (!rawDesc) return "";
  const lowerEffects = {};
  for (const [k, v] of Object.entries(effects || {})) {
    lowerEffects[k.toLowerCase()] = v;
  }

  let text = String(rawDesc)
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/%i:[^%]+%/g, "");

  text = text.replace(/@([^@]+)@/g, (_match, expr) => {
    const parts = expr.split("*");
    const varName = parts[0].trim().toLowerCase();
    const mult = parts[1] ? Number(parts[1]) : 1;
    const val = lowerEffects[varName];
    if (typeof val === "number" && !Number.isNaN(val)) {
      const num = val * (Number.isNaN(mult) ? 1 : mult);
      return Number.isInteger(num) ? String(num) : String(Math.round(num * 10) / 10);
    }
    return "";
  });

  return text.replace(/\s+/g, " ").trim();
}

function cdragonAssetToUrl(assetPath) {
  if (!assetPath) return null;
  const clean = String(assetPath)
    .toLowerCase()
    .replace(/\.(tex|dds)$/i, ".png")
    .replace(/^\/+/, "");
  return `https://raw.communitydragon.org/latest/game/${clean}`;
}

function buildAugmentFallbackSvg(nameKo) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
  <defs>
    <linearGradient id="ag" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#c084fc"/>
      <stop offset="50%" stop-color="#38bdf8"/>
      <stop offset="100%" stop-color="#fbbf24"/>
    </linearGradient>
  </defs>
  <rect x="6" y="6" width="84" height="84" rx="18" fill="#0f172a" stroke="url(#ag)" stroke-width="5"/>
  <polygon points="48,20 72,34 72,62 48,76 24,62 24,34" fill="rgba(192,132,252,0.22)" stroke="#fde047" stroke-width="3"/>
  <text x="48" y="55" text-anchor="middle" font-family="Pretendard, Malgun Gothic, sans-serif" font-weight="900" font-size="20" fill="#ffffff">${(nameKo || "증강").slice(0, 2)}</text>
</svg>`;
}

function buildMonsterFallbackSvg(nameKo, c1, c2, emoji) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <defs>
    <radialGradient id="mg" cx="40%" cy="35%" r="70%">
      <stop offset="0%" stop-color="${c2}"/>
      <stop offset="65%" stop-color="${c1}"/>
      <stop offset="100%" stop-color="#080c16"/>
    </radialGradient>
  </defs>
  <rect width="128" height="128" rx="22" fill="url(#mg)" stroke="${c2}" stroke-width="5"/>
  <text x="64" y="68" text-anchor="middle" font-family="Segoe UI Emoji, sans-serif" font-size="52">${emoji}</text>
  <text x="64" y="108" text-anchor="middle" font-family="Pretendard, Malgun Gothic, sans-serif" font-weight="900" font-size="18" fill="#ffffff" stroke="#080c16" stroke-width="4" paint-order="stroke">${nameKo}</text>
</svg>`;
}

const MONSTER_ASSET_SPECS = [
  {
    id: "PVE_MeleeMinion",
    nameKo: "근접 미니언",
    c1: "#7f1d1d",
    c2: "#f87171",
    emoji: "⚔️",
    urls: [
      "https://raw.communitydragon.org/latest/game/assets/characters/sru_chaosminionmelee/hud/sru_chaosminionmelee_square_0.png",
      "https://raw.communitydragon.org/latest/game/assets/characters/ha_ap_chaosminionmelee/hud/sru_chaosminionmelee_square_0.png",
      `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/img/profileicon/23.png`,
    ],
  },
  {
    id: "PVE_CasterMinion",
    nameKo: "원거리 미니언",
    c1: "#1e3a8a",
    c2: "#60a5fa",
    emoji: "🔮",
    urls: [
      "https://raw.communitydragon.org/latest/game/assets/characters/sru_chaosminionranged/hud/sru_chaosminionranged_square_0.png",
      `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/img/profileicon/16.png`,
    ],
  },
  {
    id: "PVE_SiegeMinion",
    nameKo: "대포 미니언",
    c1: "#78350f",
    c2: "#fbbf24",
    emoji: "💣",
    urls: [
      "https://raw.communitydragon.org/latest/game/assets/characters/sru_chaosminionsiege/hud/sru_chaosminionsiege_square_0.png",
      `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/img/profileicon/18.png`,
    ],
  },
  {
    id: "PVE_ScuttleCrab",
    nameKo: "보물 바위 게",
    c1: "#065f46",
    c2: "#34d399",
    emoji: "🦀",
    urls: [
      "https://raw.communitydragon.org/latest/game/tft/plugins/gamefeatures/set_18/content/champions/scuttlecrab/ui/t_18_scuttle_crab_square.png",
      "https://raw.communitydragon.org/latest/game/assets/characters/sru_crab/hud/sru_crab_square.png",
    ],
  },
  {
    id: "PVE_GiantScuttle",
    nameKo: "대왕 황금 바위 게",
    c1: "#854d0e",
    c2: "#fde047",
    emoji: "🦀",
    urls: [
      "https://raw.communitydragon.org/latest/game/tft/plugins/gamefeatures/set_18/content/champions/scuttlecrab/ui/t_18_scuttle_crab_square.png",
      "https://raw.communitydragon.org/latest/game/assets/characters/tft9_slime_crab/hud/icons2d/tft9_slime_crab_spell.png",
    ],
  },
  {
    id: "PVE_AncientKrug",
    nameKo: "고대 돌거북",
    c1: "#57534e",
    c2: "#d6d3d1",
    emoji: "🪨",
    urls: [
      "https://raw.communitydragon.org/latest/game/tft/plugins/gamefeatures/set_18/content/champions/krug/ui/t_18_krug_square.png",
      "https://raw.communitydragon.org/latest/game/assets/characters/sru_krug/hud/sru_krug_square.png",
    ],
  },
  {
    id: "PVE_MiniKrug",
    nameKo: "꼬마 돌거북",
    c1: "#44403c",
    c2: "#a8a29e",
    emoji: "🪨",
    urls: [
      "https://raw.communitydragon.org/latest/game/tft/plugins/gamefeatures/set_18/content/champions/krug/ui/t_18_krug_square.png",
    ],
  },
  {
    id: "PVE_GreaterWolf",
    nameKo: "우두머리 어스름늑대",
    c1: "#312e81",
    c2: "#818cf8",
    emoji: "🐺",
    urls: [
      "https://raw.communitydragon.org/latest/game/tft/plugins/gamefeatures/set_18/content/champions/murkwolf/ui/t_18_murkwolf_square.png",
    ],
  },
  {
    id: "PVE_MurkWolf",
    nameKo: "어스름늑대",
    c1: "#1e1b4b",
    c2: "#6366f1",
    emoji: "🐺",
    urls: [
      "https://raw.communitydragon.org/latest/game/tft/plugins/gamefeatures/set_18/content/champions/murkwolf/ui/t_18_murkwolf_square.png",
    ],
  },
  {
    id: "PVE_CrimsonRaptor",
    nameKo: "우두머리 칼날부리",
    c1: "#9a3412",
    c2: "#fb923c",
    emoji: "🦅",
    urls: [
      "https://raw.communitydragon.org/latest/game/tft/plugins/gamefeatures/set_18/content/champions/crimsonraptor/ui/t_18_raptor_square.png",
    ],
  },
  {
    id: "PVE_MiniRaptor",
    nameKo: "칼날부리",
    c1: "#7c2d12",
    c2: "#fdba74",
    emoji: "🐤",
    urls: [
      "https://raw.communitydragon.org/latest/game/tft/plugins/gamefeatures/set_18/content/champions/crimsonraptor/t_18_crimsonraptor_temp.png",
      "https://raw.communitydragon.org/latest/game/tft/plugins/gamefeatures/set_18/content/champions/crimsonraptor/ui/t_18_raptor_square.png",
    ],
  },
  {
    id: "PVE_ElderDragon",
    nameKo: "장로 드래곤",
    c1: "#991b1b",
    c2: "#fbbf24",
    emoji: "🐉",
    urls: [
      "https://raw.communitydragon.org/latest/game/tft/plugins/gamefeatures/set_18/content/champions/elderdragon/ui/t_18_elderdragon_square.png",
      "https://raw.communitydragon.org/latest/game/assets/characters/tft16_pve_dragon/hud/tft16_pve_dragon_square.png",
    ],
  },
  {
    id: "PVE_RiftHerald",
    nameKo: "협곡의 전령",
    c1: "#581c87",
    c2: "#e879f9",
    emoji: "👾",
    urls: [
      "https://raw.communitydragon.org/latest/game/assets/characters/tft16_riftherald/skins/base/images/tft16_riftherald_splash_tile_0.png",
      "https://raw.communitydragon.org/latest/game/assets/characters/tft16_pve_voidgrublarge/hud/tft16_pve_voidgrublarge_square.png",
    ],
  },
];

async function runPool(items, concurrency, worker) {
  let idx = 0;
  const runners = Array.from({ length: concurrency }, async () => {
    while (idx < items.length) {
      const cur = items[idx++];
      await worker(cur);
    }
  });
  await Promise.all(runners);
}

async function main() {
  console.log("Riot Data Dragon 16.24.1 & CommunityDragon 한국어 증강 데이터 조회 중...");
  const [ddAugKo, ddAugEn, cdKo] = await Promise.all([
    fetchJsonSafe(`https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/data/ko_KR/tft-augments.json`),
    fetchJsonSafe(`https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/data/en_US/tft-augments.json`),
    fetchJsonSafe("https://raw.communitydragon.org/latest/cdragon/tft/ko_kr.json"),
  ]);

  const ddById = new Map();
  const ddByEnName = new Map();
  if (ddAugKo?.data) {
    for (const [k, koVal] of Object.entries(ddAugKo.data)) {
      const enVal = ddAugEn?.data?.[k];
      const entry = {
        id: k,
        nameKo: koVal.name,
        descKo: cleanTftDescription(koVal.description),
        imgUrl: koVal.image?.full
          ? `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/img/tft-augment/${koVal.image.full}`
          : null,
      };
      ddById.set(norm(k), entry);
      if (enVal?.name) ddByEnName.set(norm(enVal.name), entry);
    }
  }

  const cdById = new Map();
  const cdByKoName = new Map();
  if (cdKo?.items) {
    for (const it of cdKo.items) {
      if (!it.apiName) continue;
      const desc = cleanTftDescription(it.desc, it.effects);
      const entry = {
        id: it.apiName,
        nameKo: it.name,
        descKo: desc,
        effects: it.effects || {},
        imgUrl: cdragonAssetToUrl(it.icon),
      };
      cdById.set(norm(it.apiName), entry);
      if (it.name) cdByKoName.set(it.name.trim(), entry);
    }
  }

  const augFullRecord = {};
  // 인터넷에서 설명문을 못 받은 증강은 지금 들어 있는 설명문을 그대로 둡니다.
  const previous = fs.existsSync(AUG_FULL_OUT)
    ? JSON.parse(fs.readFileSync(AUG_FULL_OUT, "utf-8"))
    : {};
  let officialDescCount = 0;
  let keptDescCount = 0;
  let augIconRaster = 0;
  let augIconFallback = 0;

  await runPool(snapshot.augments, 14, async (aug) => {
    const nId = norm(aug.id);
    const nName = norm(aug.name);
    const koFromDict = koDict.idToKo?.[aug.id] || koDict.idToKo?.[aug.id.toLowerCase()];

    const ddMatch = ddById.get(nId) || ddByEnName.get(nName);
    const cdMatch = cdById.get(nId) || (koFromDict ? cdByKoName.get(koFromDict) : null);

    const nameKo = ddMatch?.nameKo || koFromDict || cdMatch?.nameKo || aug.name;
    let descKo = ddMatch?.descKo || cdMatch?.descKo || "";
    if (descKo) officialDescCount++;

    // 아이콘 다운로드
    const augDir = path.join(PUBLIC_ASSETS, "augments");
    const safeFileBase = aug.id.replace(/[^a-zA-Z0-9_-]/g, "_");
    let savedRel = null;

    for (const ext of ["png", "jpg", "webp"]) {
      const existing = path.join(augDir, `${safeFileBase}.${ext}`);
      if (fs.existsSync(existing) && fs.statSync(existing).size > 64) {
        savedRel = `./assets/augments/${safeFileBase}.${ext}`;
        augIconRaster++;
        break;
      }
    }

    if (!savedRel) {
      const candidates = [aug.icon, ddMatch?.imgUrl, cdMatch?.imgUrl].filter(Boolean);
      for (const url of candidates) {
        const res = await fetchBuffer(url);
        if (res) {
          const fn = `${safeFileBase}.${res.ext}`;
          fs.writeFileSync(path.join(augDir, fn), res.buf);
          savedRel = `./assets/augments/${fn}`;
          augIconRaster++;
          break;
        }
      }
    }

    if (!savedRel) {
      const fn = `${safeFileBase}.svg`;
      fs.writeFileSync(path.join(augDir, fn), buildAugmentFallbackSvg(nameKo), "utf-8");
      savedRel = `./assets/augments/${fn}`;
      augIconFallback++;
    }

    manifest.augments[aug.id] = savedRel;
    manifest.augments[aug.id.toLowerCase()] = savedRel;

    const kept = previous[aug.id.toLowerCase()];
    if (!ddMatch && !cdMatch && kept?.descKo) {
      augFullRecord[aug.id.toLowerCase()] = { ...kept, icon: savedRel };
      keptDescCount++;
      return;
    }

    augFullRecord[aug.id.toLowerCase()] = {
      id: aug.id,
      nameEn: aug.name,
      nameKo,
      descKo,
      effects: cdMatch?.effects || {},
      icon: savedRel,
    };
  });

  // 2) PvE 몬스터 13종 공식 초상화 다운로드
  let monsterRaster = 0;
  let monsterSvg = 0;
  /** 전장에서 몬스터도 유닛 초상화 목록으로 찾으므로 같은 그림을 함께 올립니다. */
  const monsterUnits = {};
  const monDir = path.join(PUBLIC_ASSETS, "monsters");

  for (const m of MONSTER_ASSET_SPECS) {
    let savedRel = null;
    // 이미 받아 둔 진짜 그림이 있으면 그대로 씁니다. 인터넷이 막혀도 대체 그림으로 바뀌지 않습니다.
    for (const ext of ["png", "jpg", "webp"]) {
      const existing = path.join(monDir, `${m.id}.${ext}`);
      if (fs.existsSync(existing) && fs.statSync(existing).size > 200) {
        savedRel = `./assets/monsters/${m.id}.${ext}`;
        monsterRaster++;
        break;
      }
    }
    for (const url of savedRel ? [] : m.urls) {
      const res = await fetchBuffer(url);
      if (res) {
        const fn = `${m.id}.${res.ext}`;
        fs.writeFileSync(path.join(monDir, fn), res.buf);
        savedRel = `./assets/monsters/${fn}`;
        monsterRaster++;
        break;
      }
    }
    if (!savedRel) {
      const fn = `${m.id}.svg`;
      fs.writeFileSync(
        path.join(monDir, fn),
        buildMonsterFallbackSvg(m.nameKo, m.c1, m.c2, m.emoji),
        "utf-8",
      );
      savedRel = `./assets/monsters/${fn}`;
      monsterSvg++;
    }
    manifest.monsters[m.id] = savedRel;
    monsterUnits[m.id] = savedRel;
  }

  fs.writeFileSync(AUG_FULL_OUT, JSON.stringify(augFullRecord, null, 2), "utf-8");
  mergeManifest({
    augments: manifest.augments,
    monsters: manifest.monsters,
    units: monsterUnits,
  });

  console.log(
    JSON.stringify(
      {
        augmentsTotal: snapshot.augments.length,
        officialDescMatched: officialDescCount,
        keptPreviousDesc: keptDescCount,
        augIcons: { raster: augIconRaster, fallbackSvg: augIconFallback },
        monsters: { raster: monsterRaster, fallbackSvg: monsterSvg },
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
