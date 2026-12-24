import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./apps/web/src"),
    },
  },
  test: {
    projects: [
      {
        test: {
          name: "api",
          include: ["apps/api/**/*.test.ts"],
          environment: "node",
        },
      },
      {
        test: {
          name: "web",
          include: ["apps/web/**/*.test.tsx"],
          environment: "jsdom",
          setupFiles: ["./apps/web/src/test/setup.ts"],
        },
      },
    ],
  },
});
