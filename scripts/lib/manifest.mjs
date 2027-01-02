/**
 * src/data/asset-manifest.json 읽기와 쓰기.
 * 세 수집 스크립트가 같은 파일을 나눠 쓰므로, 한 스크립트가 맡지 않은 목록은 그대로 둡니다.
 */
import path from "node:path";
import { ROOT, readJson, writeJson } from "./paths.mjs";

export const MANIFEST_PATH = path.join(ROOT, "src", "data", "asset-manifest.json");
export const MANIFEST_SECTIONS = ["units", "items", "traits", "splashes", "augments", "monsters"];

export function readManifest(file = MANIFEST_PATH) {
  const manifest = readJson(file, {});
  for (const section of MANIFEST_SECTIONS) manifest[section] ??= {};
  return manifest;
}

/** 저장 직전에 파일을 다시 읽어, 이번에 만든 항목만 덮어씁니다. */
export function mergeManifest(updates, file = MANIFEST_PATH) {
  const current = readManifest(file);
  for (const [section, entries] of Object.entries(updates)) {
    if (section === "generatedAt") continue;
    current[section] = { ...current[section], ...entries };
  }
  current.generatedAt = new Date().toISOString();
  writeJson(file, current);
  return current;
}
