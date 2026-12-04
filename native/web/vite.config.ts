import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");

// Общий интерфейс лежит в ../../src/client; зависимости (react, lucide-react, jszip, @capacitor/*) — из корневого node_modules.
export default defineConfig({
  base: "./",
  // общая папка public (иконки, манифест, языковые пакеты lang/*.json) — попадает и в APK
  publicDir: path.resolve(root, "public"),
  plugins: [react(), tailwindcss(), viteSingleFile()],
  resolve: {
    alias: { "@": path.resolve(root, "src") },
    dedupe: ["react", "react-dom"],
  },
  server: { fs: { allow: [root] } },
  build: { outDir: "dist", emptyOutDir: true },
});
