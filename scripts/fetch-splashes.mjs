/**
 * Riot 공식 TFT Data Dragon 16.24.1의 세트 19 와이드 상점 스플래시 아트(94종 전체)를
 * public/assets/splashes/ 에 다운로드하고 asset-manifest.json 에 등록합니다.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const RESEARCH_DIR =
  "C:/Users/user/.gemini/antigravity/scratch/tft-ai-overlay/data/community-research/github/set19-data";

const snapshot = JSON.parse(
  fs.readFileSync(path.join(ROOT, "src", "data", "snapshot.json"), "utf-8"),
);
const cd = JSON.parse(
  fs.readFileSync(
    path.join(RESEARCH_DIR, "EchoKong24__hadestft__public_data_champion-details.json"),
    "utf-8",
  ),
);
const manifestPath = path.join(ROOT, "src", "data", "asset-manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
manifest.splashes = manifest.splashes || {};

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
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), "utf-8");
  console.log(JSON.stringify({ splashesDownloaded: ok, fallbackToPortrait: fallback }));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
