import manifestJson from "@/data/asset-manifest.json";

interface AssetManifest {
  units: Record<string, string>;
  splashes?: Record<string, string>;
  items: Record<string, string>;
  traits: Record<string, string>;
  augments?: Record<string, string>;
  monsters?: Record<string, string>;
}

const manifest = manifestJson as unknown as AssetManifest;

export function getUnitImageUrl(unitId: string): string {
  return manifest.units[unitId] ?? manifest.monsters?.[unitId] ?? "";
}

/** 상점 와이드 카드 & 인스펙터용 Riot 공식 16.24.1 와이드 스플래시 이미지 */
export function getUnitSplashUrl(unitId: string): string {
  return manifest.splashes?.[unitId] ?? getUnitImageUrl(unitId);
}

export function getItemImageUrl(itemId: string): string {
  return manifest.items[itemId] ?? "";
}

export function getTraitImageUrl(traitIdOrEn: string): string {
  return manifest.traits[traitIdOrEn] ?? "";
}

export function getAugmentImageUrl(augId: string): string {
  return (
    manifest.augments?.[augId] ??
    manifest.augments?.[augId.toLowerCase()] ??
    ""
  );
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
