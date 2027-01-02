import path from "node:path";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { swPrecache } from "./build-tools/swPrecache";

export default defineConfig({
  base: "./",
  plugins: [react(), swPrecache()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 5180,
    strictPort: true,
  },
  build: {
    target: "es2022",
    outDir: "dist",
    sourcemap: false,
  },
  test: {
    // AI 경기를 끝까지 돌리는 테스트는 느린 컴퓨터에서 기본 제한(5초)을 넘길 수 있다
    testTimeout: 60_000,
  },
});
