/**
 * 세트 19 (19.2b) 전체 기물(94종) · 아이템/유물/찬란한 템(141종) · 특성(49종) 이미지를
 * 공식 TFT 데이터 소스(snapshot / Riot Data Dragon 16.24.1 tft-champion & tft-item)에서 수집하여
 * public/assets/ 에 오프라인 번들로 저장하고 src/data/asset-manifest.json 매니페스트를 생성합니다.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SNAPSHOT_PATH = path.join(ROOT, "src", "data", "snapshot.json");
const KODICT_PATH = path.join(ROOT, "src", "data", "ko-dict.json");
const PUBLIC_ASSETS = path.join(ROOT, "public", "assets");
const MANIFEST_OUT = path.join(ROOT, "src", "data", "asset-manifest.json");
const DDRAGON_VER = "16.24.1";

const snapshot = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, "utf-8"));
const koDict = JSON.parse(fs.readFileSync(KODICT_PATH, "utf-8"));

for (const sub of ["units", "items", "traits"]) {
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
    .replace(/[^a-z0-9]/g, "");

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

function findExistingRasterFile(dir, baseId) {
  for (const ext of ["jpg", "png", "webp"]) {
    const p = path.join(dir, `${baseId}.${ext}`);
    if (fs.existsSync(p) && fs.statSync(p).size > 64) {
      return `${baseId}.${ext}`;
    }
  }
  return null;
}

function findExistingTraitFile(dir, baseId) {
  for (const ext of ["svg", "png", "webp"]) {
    const p = path.join(dir, `${baseId}.${ext}`);
    if (fs.existsSync(p) && fs.statSync(p).size > 64) {
      return `${baseId}.${ext}`;
    }
  }
  return null;
}

const DDRAGON_CHAMP_MAP = {
  "Kai'Sa": "Kaisa",
  "K'Sante": "KSante",
  "Dr. Mundo": "DrMundo",
  "Lee Sin": "LeeSin",
  "Miss Fortune": "MissFortune",
  "Nunu & Willump": "Nunu",
  "Renata Glasc": "Renata",
  "Twisted Fate": "TwistedFate",
  Wukong: "MonkeyKing",
  Tibbers: "Annie",
};

function buildFallbackItemSvg(nameKo, color1, color2, symbol) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
  <defs>
    <linearGradient id="ig" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${color1}"/>
      <stop offset="100%" stop-color="${color2}"/>
    </linearGradient>
  </defs>
  <rect x="4" y="4" width="88" height="88" rx="16" fill="url(#ig)" stroke="#fde68a" stroke-width="4"/>
  <text x="48" y="60" text-anchor="middle" font-family="Segoe UI Emoji, Pretendard, sans-serif" font-weight="900" font-size="38" fill="#ffffff">${symbol}</text>
</svg>`;
}

function buildFallbackUnitSvg(unit, koName) {
  const costColors = {
    1: ["#475569", "#94a3b8"],
    2: ["#15803d", "#4ade80"],
    3: ["#0369a1", "#38bdf8"],
    4: ["#7e22ce", "#e879f9"],
    5: ["#b45309", "#fde047"],
    7: ["#be185d", "#fef08a"],
  };
  const [c1, c2] = costColors[unit.cost] || costColors[1];
  const label = (koName || unit.name).replace(/\s*\([^)]+\)$/, "").slice(0, 3);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <defs>
    <radialGradient id="bg" cx="35%" cy="30%" r="75%">
      <stop offset="0%" stop-color="${c2}"/>
      <stop offset="55%" stop-color="${c1}"/>
      <stop offset="100%" stop-color="#090e1a"/>
    </radialGradient>
  </defs>
  <rect width="128" height="128" rx="18" fill="url(#bg)"/>
  <circle cx="64" cy="50" r="24" fill="rgba(255,255,255,0.22)" stroke="${c2}" stroke-width="3"/>
  <path d="M26 112 C26 84, 102 84, 102 112 Z" fill="rgba(255,255,255,0.18)" stroke="${c2}" stroke-width="2.5"/>
  <text x="64" y="106" text-anchor="middle" font-family="Pretendard, Malgun Gothic, sans-serif" font-weight="900" font-size="24" fill="#ffffff" stroke="#090e1a" stroke-width="4" paint-order="stroke">${label}</text>
</svg>`;
}

async function runPool(items, concurrency, worker) {
  let index = 0;
  const runners = Array.from({ length: concurrency }, async () => {
    while (index < items.length) {
      const cur = items[index++];
      await worker(cur);
    }
  });
  await Promise.all(runners);
}

async function main() {
  // Riot Data Dragon 16.24.1 공식 TFT 챔피언/아이템 메타 조회
  const [ddChampEn, ddItemEn] = await Promise.all([
    fetchJsonSafe(`https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/data/en_US/tft-champion.json`),
    fetchJsonSafe(`https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/data/en_US/tft-item.json`),
  ]);

  const ddChampImgById = new Map();
  const ddChampImgByName = new Map();
  if (ddChampEn?.data) {
    for (const [k, val] of Object.entries(ddChampEn.data)) {
      const full = val?.image?.full;
      if (!full) continue;
      const url = `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/img/tft-champion/${full}`;
      ddChampImgById.set(norm(k), url);
      ddChampImgById.set(norm(val.id), url);
      if (val.name) {
        const list = ddChampImgByName.get(norm(val.name)) || [];
        list.push({ id: k, url });
        ddChampImgByName.set(norm(val.name), list);
      }
    }
  }

  const ddItemImgById = new Map();
  const ddItemImgByName = new Map();
  if (ddItemEn?.data) {
    for (const [k, val] of Object.entries(ddItemEn.data)) {
      const full = val?.image?.full;
      if (!full) continue;
      const url = `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/img/tft-item/${full}`;
      ddItemImgById.set(norm(k), url);
      ddItemImgById.set(norm(val.id), url);
      if (val.name) ddItemImgByName.set(norm(val.name), url);
    }
  }

  const manifest = {
    generatedAt: new Date().toISOString(),
    units: {},
    items: {},
    traits: {},
  };

  let unitDownloaded = 0;
  let unitFallback = 0;
  let itemDownloaded = 0;
  let itemFallback = 0;
  let traitDownloaded = 0;

  // 1) 94종 기물 초상화
  await runPool(snapshot.units, 10, async (u) => {
    const unitsDir = path.join(PUBLIC_ASSETS, "units");
    const cached = findExistingRasterFile(unitsDir, u.id);
    if (cached) {
      manifest.units[u.id] = `./assets/units/${cached}`;
      unitDownloaded++;
      return;
    }

    // 불필요한 기존 폴백 svg 제거
    const oldSvg = path.join(unitsDir, `${u.id}.svg`);
    if (fs.existsSync(oldSvg)) fs.unlinkSync(oldSvg);

    const candidates = [];
    if (u.icon) candidates.push(u.icon);
    if (ddChampImgById.has(norm(u.id))) candidates.push(ddChampImgById.get(norm(u.id)));

    const cleanBaseName = u.name.replace(/\s*\([^)]+\)$/, "").trim();
    const byName = ddChampImgByName.get(norm(u.name)) || ddChampImgByName.get(norm(cleanBaseName)) || [];
    for (const entry of byName) {
      if (u.id.includes("TrueDamage") && entry.id.toLowerCase().includes("truedamage")) {
        candidates.unshift(entry.url);
      } else if (u.id.includes("KDA") && entry.id.toLowerCase().includes("kda")) {
        candidates.unshift(entry.url);
      } else {
        candidates.push(entry.url);
      }
    }

    // 특별 스킨 타일 폴백 (K/DA 아칼리, True Damage 아칼리 등)
    if (u.id === "DA_AkaliKDA19") {
      candidates.push("https://ddragon.leagueoflegends.com/cdn/img/champion/tiles/Akali_9.jpg");
      candidates.push("https://ddragon.leagueoflegends.com/cdn/16.24.1/img/champion/Akali.png");
    }
    if (u.id === "DA_Akali_TrueDamage19") {
      candidates.push("https://ddragon.leagueoflegends.com/cdn/img/champion/tiles/Akali_15.jpg");
      candidates.push("https://ddragon.leagueoflegends.com/cdn/16.24.1/img/champion/Akali.png");
    }

    const mapped = DDRAGON_CHAMP_MAP[cleanBaseName] || cleanBaseName.replace(/[^A-Za-z]/g, "");
    candidates.push(`https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/img/champion/${mapped}.png`);

    for (const url of candidates) {
      if (!url) continue;
      const res = await fetchBuffer(url);
      if (res) {
        const filename = `${u.id}.${res.ext}`;
        fs.writeFileSync(path.join(unitsDir, filename), res.buf);
        manifest.units[u.id] = `./assets/units/${filename}`;
        unitDownloaded++;
        return;
      }
    }

    const filename = `${u.id}.svg`;
    const ko = koDict.idToKo?.[u.id] || u.name;
    fs.writeFileSync(path.join(unitsDir, filename), buildFallbackUnitSvg(u, ko), "utf-8");
    manifest.units[u.id] = `./assets/units/${filename}`;
    unitFallback++;
  });

  // 2) 아이템 139종 + 소모품 2종
  const allRawItems = [
    ...snapshot.components,
    ...snapshot.items,
    ...snapshot.uncraftables,
    ...snapshot.radiants,
  ];

  await runPool(allRawItems, 10, async (it) => {
    const itemsDir = path.join(PUBLIC_ASSETS, "items");
    const cached = findExistingRasterFile(itemsDir, it.id);
    if (cached) {
      manifest.items[it.id] = `./assets/items/${cached}`;
      itemDownloaded++;
      return;
    }

    const oldSvg = path.join(itemsDir, `${it.id}.svg`);
    if (fs.existsSync(oldSvg)) fs.unlinkSync(oldSvg);

    const candidates = [
      it.icon,
      ddItemImgById.get(norm(it.id)),
      ddItemImgByName.get(norm(it.name)),
      it.base ? `https://ap.tft.tools/img/items_s14/${it.base}_Radiant.png` : null,
      it.base ? ddItemImgById.get(norm(it.base)) : null,
    ].filter(Boolean);

    for (const url of candidates) {
      const res = await fetchBuffer(url);
      if (res) {
        const filename = `${it.id}.${res.ext}`;
        fs.writeFileSync(path.join(itemsDir, filename), res.buf);
        manifest.items[it.id] = `./assets/items/${filename}`;
        itemDownloaded++;
        return;
      }
    }

    const filename = `${it.id}.svg`;
    const ko = koDict.idToKo?.[it.id] || it.name;
    fs.writeFileSync(
      path.join(itemsDir, filename),
      buildFallbackItemSvg(ko, "#1e3a8a", "#0f172a", ko.slice(0, 2)),
      "utf-8",
    );
    manifest.items[it.id] = `./assets/items/${filename}`;
    itemFallback++;
  });

  // 소모품 2종
  fs.writeFileSync(
    path.join(PUBLIC_ASSETS, "items", "Consumable_MagneticRemover.svg"),
    buildFallbackItemSvg("자석 제거기", "#0284c7", "#1e3a8a", "🧲"),
    "utf-8",
  );
  manifest.items["Consumable_MagneticRemover"] = "./assets/items/Consumable_MagneticRemover.svg";

  fs.writeFileSync(
    path.join(PUBLIC_ASSETS, "items", "Consumable_Reforger.svg"),
    buildFallbackItemSvg("재조합기", "#9333ea", "#4c1d95", "🔨"),
    "utf-8",
  );
  manifest.items["Consumable_Reforger"] = "./assets/items/Consumable_Reforger.svg";

  // 3) 49종 시너지 아이콘
  for (const tr of snapshot.traits) {
    const traitsDir = path.join(PUBLIC_ASSETS, "traits");
    const cached = findExistingTraitFile(traitsDir, tr.id);
    if (cached) {
      manifest.traits[tr.id] = `./assets/traits/${cached}`;
      manifest.traits[tr.name] = `./assets/traits/${cached}`;
      traitDownloaded++;
    }
  }

  fs.writeFileSync(MANIFEST_OUT, JSON.stringify(manifest, null, 2), "utf-8");
  console.log(
    JSON.stringify(
      {
        units: { rasterDownloaded: unitDownloaded, fallbackSvg: unitFallback },
        items: { rasterDownloaded: itemDownloaded, fallbackSvg: itemFallback, consumables: 2 },
        traits: { downloaded: traitDownloaded },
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
