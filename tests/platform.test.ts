import { createRequire } from "node:module";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { encodeQrMatrix } from "@/utils/qrSvg";
import { describeBuild, fillServiceWorker } from "../build-tools/swPrecache";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(__dirname, "..");

describe("가벼움 1: 막힌 포트를 만나면 다음 포트로 넘어간다", () => {
  afterEach(() => vi.restoreAllMocks());
  const { startStaticServer } = require("../electron/static-server.cjs") as {
    startStaticServer: (dir: string, ports?: number[]) => Promise<{ port: number; url: string; close: () => Promise<void> }>;
  };
  /** 정한 포트를 열려고 하면 code 오류를 낸다 */
  const block = (code: string, ports: number[]) => {
    const listen = http.Server.prototype.listen;
    vi.spyOn(http.Server.prototype, "listen").mockImplementation(function (this: http.Server, ...args: unknown[]) {
      if (!ports.includes(args[0] as number)) return Reflect.apply(listen, this, args) as http.Server;
      process.nextTick(() => this.emit("error", Object.assign(new Error(`listen ${code}`), { code })));
      return this;
    });
  };

  it.each(["EACCES", "EADDRINUSE"])("%s", async (code) => {
    block(code, [51800, 51801]);
    const s = await startStaticServer(path.join(ROOT, "public"), [51800, 51801, 0]);
    expect(s.port).toBeGreaterThan(0);
    expect([51800, 51801]).not.toContain(s.port);
    await s.close();
  });

  it("다른 오류는 그대로 알린다", async () => {
    block("EPERM", [51800]);
    await expect(startStaticServer(path.join(ROOT, "public"), [51800, 0])).rejects.toThrow("EPERM");
  });
});

describe("가벼움 2: QR 코드의 형식 정보 두 벌이 표준 위치에서 같다", () => {
  /** ISO/IEC 18004의 자리 순서대로 15비트를 읽는다 */
  const readFormat = (m: boolean[][]): [number, number] => {
    const n = m.length;
    const first: [number, number][] = [
      [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8], [7, 8], [8, 8], [8, 7], [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
    ];
    const second: [number, number][] = Array.from({ length: 15 }, (_, i) => (i < 8 ? [8, n - 1 - i] : [n - 15 + i, 8]));
    const read = (spots: [number, number][]) => spots.reduce((v, [r, c], i) => v | (Number(m[r][c]) << i), 0);
    return [read(first), read(second)];
  };

  it.each(["http://192.168.0.7:51880/", "https://wonbin641.github.io/tft-set19-game/?mode=ai_spectate", "a"])("%s", (text) => {
    const [a, b] = readFormat(encodeQrMatrix(text));
    expect(a).toBe(b);
    // 오류 수정 단계 L, 마스크 0의 정해진 값
    expect(a).toBe(0b111011111000100);
  });
});

describe("가벼움 8: 오프라인 저장소", () => {
  const make = (js: string) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sw-"));
    for (const [f, text] of Object.entries({
      "index.html": "<html>", "assets/index-abc.js": js, "assets/training.worker-abc.js": "w", "assets/units/a.png": "img", "sw.js": "",
    })) {
      fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
      fs.writeFileSync(path.join(dir, f), text);
    }
    const info = describeBuild(dir);
    fs.rmSync(dir, { recursive: true });
    return info;
  };

  it("첫 화면에 필요한 파일을 모두 미리 받고, 그림은 넣지 않는다", () => {
    expect(make("1").shellFiles).toEqual(["./", "./assets/index-abc.js", "./assets/training.worker-abc.js", "./index.html"]);
  });

  it("내용이 바뀌면 번호가 저절로 바뀐다", () => {
    expect(make("1").shellVersion).toBe(make("1").shellVersion);
    expect(make("1").shellVersion).not.toBe(make("2").shellVersion);
    expect(make("1").mediaVersion).toBe(make("2").mediaVersion);
  });

  it("public/sw.js 에 값을 채울 수 있고, 손으로 적은 번호가 없다", () => {
    const src = fs.readFileSync(path.join(ROOT, "public", "sw.js"), "utf-8");
    const out = fillServiceWorker(src, { shellVersion: "x1", mediaVersion: "y1", shellFiles: ["./"] });
    expect(out).toContain('"shellVersion":"x1"');
    expect(src).not.toMatch(/v1\.\d+\.\d+/);
  });
});

describe("가벼움 7과 8: 저장소 관리", () => {
  it("스크립트에 특정 컴퓨터의 경로가 없다", () => {
    for (const f of fs.readdirSync(path.join(ROOT, "scripts"))) {
      if (!f.endsWith(".mjs")) continue;
      expect(fs.readFileSync(path.join(ROOT, "scripts", f), "utf-8"), f).not.toMatch(/[A-Z]:[\\/]+Users/);
    }
  });

  it("손으로 바로잡은 값(overrides.json)이 지금 데이터와 같다", () => {
    const read = (f: string) => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf-8"));
    const now = read("src/data/exact-192b-stats.json");
    const fix = read("scripts/data/overrides.json");
    for (const [id, v] of Object.entries<Record<string, number>>(fix.champions)) expect(now.champions[id]).toMatchObject(v);
    for (const [id, v] of Object.entries(fix.abilityScalings)) expect(now.champions[id].abilityScalings).toEqual(v);
  });

  it("src/data 의 자료는 모두 코드가 읽고, 버전 번호가 서로 같다", () => {
    const sources: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.tsx?$/.test(e.name)) sources.push(fs.readFileSync(p, "utf-8"));
      }
    };
    walk(path.join(ROOT, "src"));
    const code = sources.join("\n");
    const unused = fs.readdirSync(path.join(ROOT, "src", "data")).filter((f) => !code.includes(f));
    expect(unused).toEqual([]);
    const lock = JSON.parse(fs.readFileSync(path.join(ROOT, "package-lock.json"), "utf-8"));
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf-8"));
    expect([lock.version, lock.packages[""].version]).toEqual([pkg.version, pkg.version]);
  });
});
