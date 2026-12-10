import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "server-only": path.resolve(__dirname, "./tests/shims/server-only.ts"),
    },
  },
  test: {
    projects: [
      {
        resolve: {
          alias: {
            "@": path.resolve(__dirname, "./src"),
            "server-only": path.resolve(__dirname, "./tests/shims/server-only.ts"),
          },
        },
        test: {
          environment: "node",
          include: ["tests/**/*.test.ts"],
          setupFiles: ["./tests/setup.ts"],
        },
      },
      {
        resolve: {
          alias: {
            "@": path.resolve(__dirname, "./src"),
            "server-only": path.resolve(__dirname, "./tests/shims/server-only.ts"),
          },
        },
        test: {
          environment: "jsdom",
          include: [
            "tests/certificates/ui/**/*.test.tsx",
            "tests/identity/**/*.test.tsx",
            "tests/knowledge/**/*.test.tsx",
            "tests/admin/**/*.test.tsx",
            "tests/hall-of-fame/**/*.test.tsx",
            "tests/projects/**/*.test.tsx",
            "tests/profile/**/*.test.tsx",
            "tests/socials/**/*.test.tsx",
            "tests/navigation/**/*.test.tsx",
            "tests/visitor-intelligence/**/*.test.tsx",
          ],
          setupFiles: ["./tests/setup.ts", "./tests/setup-ui.ts"],
        },
      },
    ],
  },
});
