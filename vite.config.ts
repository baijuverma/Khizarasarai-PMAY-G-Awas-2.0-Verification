import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import Pages from "vite-plugin-pages";
import solidPlugin from "vite-plugin-solid";

export default defineConfig({
  base: process.env.VITE_BASE_PATH || "/",
  resolve: {
    alias: {
      "@app": fileURLToPath(new URL("./src/app", import.meta.url)),
      "@pages": fileURLToPath(new URL("./src/pages", import.meta.url)),
      "@features": fileURLToPath(new URL("./src/features", import.meta.url)),
      "@shared": fileURLToPath(new URL("./src/shared", import.meta.url)),
    },
  },
  plugins: [
    Pages({
      dirs: "src/pages",
      extensions: ["tsx"],
      exclude: ["**/_*/**", "**/_*", "**/*.test.*", "**/*.spec.*", "**/__tests__/**"],
      resolver: "solid",
    }),
    solidPlugin(),
    tailwindcss(),
  ],
});
