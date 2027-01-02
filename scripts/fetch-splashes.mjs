/**
 * Riot 공식 TFT Data Dragon 16.24.1의 세트 19 와이드 상점 스플래시 아트(94종 전체)를
 * public/assets/splashes/ 에 다운로드하고 asset-manifest.json 에 등록합니다.
 *
 * 쓰는 법: node scripts/fetch-splashes.mjs --research <원본 자료 폴더>
 */
import fs from "node:fs";
import path from "node:path";
import { mergeManifest, readManifest } from "./lib/manifest.mjs";
import { ROOT, readJson, resolveResearchDir } from "./lib/paths.mjs";

const DETAILS = "EchoKong24__hadestft__public_data_champion-details.json";
const RESEARCH_DIR = resolveResearchDir([DETAILS]);

const snapshot = readJson(path.join(ROOT, "src", "data", "snapshot.json"));
const cd = readJson(path.join(RESEARCH_DIR, DETAILS));
const manifest = readManifest();

const splashDir = path.join(ROOT, "public", "assets", "splashes");
fs.mkdirSync(splashDir, { recursive: true });

const cdLower = new Map();
for (const [k, v] of Object.entries(cd.champions)) {
  cdLower.set(k.toLowerCase(), v);
}

async function fetchBuf(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length > 100 ? buf : null;
  } catch {
    return null;
  }
}

async function main() {
  let idx = 0;
  let ok = 0;
  let fallback = 0;

  const workers = Array.from({ length: 14 }, async () => {
    while (idx < snapshot.units.length) {
      const u = snapshot.units[idx++];
      const outPath = path.join(splashDir, `${u.id}.png`);
      if (fs.existsSync(outPath) && fs.statSync(outPath).size > 200) {
        manifest.splashes[u.id] = `./assets/splashes/${u.id}.png`;
        ok++;
        continue;
      }

      const cEntry = cdLower.get(u.id.toLowerCase());
      const rawUrl = cEntry?.splashUrl
        ? cEntry.splashUrl.replace("/16.23.1/", "/16.24.1/")
        : null;
      const candidates = [
        `https://ddragon.leagueoflegends.com/cdn/16.24.1/img/tft-champion/${u.id}_Splash.png`,
        rawUrl,
        cEntry?.splashUrl,
      ].filter(Boolean);

      let saved = false;
      for (const url of candidates) {
        const buf = await fetchBuf(url);
        if (buf) {
          fs.writeFileSync(outPath, buf);
          manifest.splashes[u.id] = `./assets/splashes/${u.id}.png`;
          ok++;
          saved = true;
          break;
        }
      }

      if (!saved) {
        manifest.splashes[u.id] = manifest.units[u.id];
        fallback++;
      }
    }
  });

  await Promise.all(workers);
  mergeManifest({ splashes: manifest.splashes });
  console.log(JSON.stringify({ splashesDownloaded: ok, fallbackToPortrait: fallback }));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
