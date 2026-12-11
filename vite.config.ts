import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "Retro64 Cartridge Console",
        short_name: "Retro64",
        display: "standalone",
        background_color: "#eae8dc",
        theme_color: "#eae8dc",
        icons: [192, 512].map((n) => ({
          src: "/icon-" + n + ".png",
          sizes: n + "x" + n,
          type: "image/png",
        })),
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,png,woff2,nes,json,wasm,data,mem}"],
        globIgnores: ["emulator/**", "**/node_modules/**"],
        runtimeCaching: [
          {
            urlPattern: /\/emulator\//,
            handler: "CacheFirst",
            options: {
              cacheName: "retro64-emulator-4.2.3",
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: { include: ["tests/**/*.test.ts"] },
});
