/**
 * 자료 스크립트가 함께 쓰는 경로와 파일 도우미.
 *
 * 원본 자료 폴더는 컴퓨터마다 다르므로 코드에 적지 않고 아래 둘 중 하나로 받습니다.
 *   node scripts/build-exact-192b-stats.mjs --research "D:/자료/set19-data"
 *   TFT_RESEARCH_DIR="D:/자료/set19-data" node scripts/build-exact-192b-stats.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** `--이름 값` 또는 `--이름=값` 을 읽습니다. 없으면 undefined. */
export function readArg(name, argv = process.argv.slice(2)) {
  const flag = `--${name}`;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === flag) return argv[i + 1];
    if (argv[i].startsWith(`${flag}=`)) return argv[i].slice(flag.length + 1);
  }
  return undefined;
}

/** 원본 자료 폴더. 없거나 필요한 파일이 빠졌으면 무엇이 없는지 알리고 끝냅니다. */
export function resolveResearchDir(requiredFiles) {
  const given = readArg("research") ?? process.env.TFT_RESEARCH_DIR;
  if (!given) {
    console.error(
      '원본 자료 폴더를 알려 주세요. 예: --research "D:/자료/set19-data" (또는 환경 변수 TFT_RESEARCH_DIR)',
    );
    process.exit(2);
  }
  const dir = path.resolve(given);
  const missing = requiredFiles.filter((f) => !fs.existsSync(path.join(dir, f)));
  if (missing.length > 0) {
    console.error(`원본 자료 폴더에 파일이 없습니다: ${dir}\n - ${missing.join("\n - ")}`);
    process.exit(2);
  }
  return dir;
}

export function readJson(file, fallback) {
  if (fallback !== undefined && !fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, "utf-8"));
}

/** 중간에 끊겨도 반쪽짜리 파일이 남지 않도록 옆에 쓴 뒤 바꿔치기합니다. */
export function writeJson(file, value) {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), "utf-8");
  fs.renameSync(tmp, file);
}
