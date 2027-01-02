import path from "node:path";
import { defineConfig } from "vite";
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
});
