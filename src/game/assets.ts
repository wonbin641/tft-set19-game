import manifestJson from "@/data/asset-manifest.json";
import { getChampionDef } from "./champions";
import { getItemDef } from "./items";

interface AssetManifest {
  units: Record<string, string>;
  splashes?: Record<string, string>;
  items: Record<string, string>;
  traits: Record<string, string>;
  augments?: Record<string, string>;
  monsters?: Record<string, string>;
}

const manifest = manifestJson as unknown as AssetManifest;

const DRAWN = new Map<string, string>();
/** 그림 파일이 없는 소환물·훈련 봇·소모품은 색과 짧은 이름으로 그린 그림을 쓴다 */
function drawnIcon(id: string, label: string, color: string): string {
  let url = DRAWN.get(id);
  if (!url) {
    const text = label.replace(/\s+/g, "").slice(0, 4);
    const lines = text.length > 2 ? [text.slice(0, 2), text.slice(2)] : [text];
    const tspans = lines
      .map((t, i) => `<text x="32" y="${lines.length === 1 ? 41 : 29 + i * 22}">${t}</text>`)
      .join("");
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">` +
      `<rect width="64" height="64" rx="10" fill="#0f172a"/><rect x="3" y="3" width="58" height="58" rx="8" fill="${color}" fill-opacity="0.34" stroke="${color}" stroke-width="3"/>` +
      `<g font-family="Pretendard,'Malgun Gothic',sans-serif" font-size="21" font-weight="800" text-anchor="middle" fill="#fff">${tspans}</g></svg>`;
    url = `data:image/svg+xml,${encodeURIComponent(svg)}`;
    DRAWN.set(id, url);
  }
  return url;
}

export function getUnitImageUrl(unitId: string): string {
  const file = manifest.units[unitId] ?? manifest.monsters?.[unitId];
  if (file) return file;
  const def = getChampionDef(unitId);
  return def ? drawnIcon(unitId, def.nameKo, def.accentColor) : "";
}

/** 상점 와이드 카드 & 인스펙터용 Riot 공식 16.24.1 와이드 스플래시 이미지 */
export function getUnitSplashUrl(unitId: string): string {
  return manifest.splashes?.[unitId] ?? getUnitImageUrl(unitId);
}

export function getItemImageUrl(itemId: string): string {
  const file = manifest.items[itemId];
  if (file) return file;
  const def = getItemDef(itemId);
  return def ? drawnIcon(itemId, def.shortTag, def.color) : "";
}

export function getTraitImageUrl(traitIdOrEn: string): string {
  return manifest.traits[traitIdOrEn] ?? "";
}

export function getAugmentImageUrl(augId: string): string {
  return manifest.augments?.[augId.toLowerCase()] ?? "";
}

const IMAGE_CACHE = new Map<string, HTMLImageElement>();
const FAILED_URLS = new Set<string>();
const LOAD_LISTENERS = new Set<() => void>();

export function subscribeAssetLoads(listener: () => void): () => void {
  LOAD_LISTENERS.add(listener);
  return () => {
    LOAD_LISTENERS.delete(listener);
  };
}

function notifyListeners() {
  for (const fn of LOAD_LISTENERS) {
    fn();
  }
}

export function getCachedCanvasImage(url: string): HTMLImageElement | null {
  if (!url || typeof Image === "undefined" || FAILED_URLS.has(url)) return null;
  let img = IMAGE_CACHE.get(url);
  if (!img) {
    img = new Image();
    img.decoding = "async";
    img.onload = () => {
      notifyListeners();
    };
    img.onerror = () => {
      FAILED_URLS.add(url);
    };
    img.src = url;
    IMAGE_CACHE.set(url, img);
  }
  if (img.complete && img.naturalWidth > 0) {
    return img;
  }
  return null;
}
