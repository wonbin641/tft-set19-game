import manifestJson from "@/data/asset-manifest.json";

interface AssetManifest {
  units: Record<string, string>;
  items: Record<string, string>;
  traits: Record<string, string>;
  augments?: Record<string, string>;
  monsters?: Record<string, string>;
}

const manifest = manifestJson as unknown as AssetManifest;

export function getUnitImageUrl(unitId: string): string {
  return manifest.units[unitId] ?? manifest.monsters?.[unitId] ?? "";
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

/** 캔버스 60FPS 즉시 렌더링용 HTMLImageElement 메모리 캐시 */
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
