import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";

const PLACEHOLDER = /^const BUILD = .*\/\/ __SW_BUILD__$/m;

export interface SwBuildInfo {
  shellVersion: string;
  mediaVersion: string;
  shellFiles: string[];
}

function listFiles(dir: string, base = dir): string[] {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? listFiles(full, base) : [path.relative(base, full)];
    })
    .map((file) => file.split(path.sep).join("/"))
    .sort();
}

function hashFiles(root: string, files: string[]): string {
  const hash = createHash("sha256");
  for (const file of files) {
    hash.update(file);
    hash.update(fs.readFileSync(path.join(root, file)));
  }
  return hash.digest("hex").slice(0, 12);
}

/** 빌드 결과 폴더를 훑어 미리 받을 파일 목록과, 내용이 바뀌면 달라지는 번호를 만듭니다. */
export function describeBuild(outDir: string): SwBuildInfo {
  const files = listFiles(outDir).filter((f) => f !== "sw.js" && !f.endsWith(".map"));
  const isMedia = (f: string) => /^assets\/[^/]+\//.test(f);
  const shell = files.filter((f) => !isMedia(f));
  return {
    shellVersion: hashFiles(outDir, shell),
    mediaVersion: hashFiles(outDir, files.filter(isMedia)),
    shellFiles: ["./", ...shell.map((f) => `./${f}`)],
  };
}

export function fillServiceWorker(source: string, info: SwBuildInfo): string {
  if (!PLACEHOLDER.test(source)) {
    throw new Error("public/sw.js 에서 __SW_BUILD__ 줄을 찾지 못했습니다.");
  }
  return source.replace(PLACEHOLDER, () => `const BUILD = ${JSON.stringify(info)};`);
}

/** 빌드가 끝나면 dist/sw.js 에 파일 목록과 번호를 적습니다. */
export function swPrecache(): Plugin {
  let outDir = "dist";
  return {
    name: "tft-sw-precache",
    apply: "build",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const file = path.join(outDir, "sw.js");
      fs.writeFileSync(
        file,
        fillServiceWorker(fs.readFileSync(file, "utf-8"), describeBuild(outDir)),
        "utf-8",
      );
    },
  };
}
