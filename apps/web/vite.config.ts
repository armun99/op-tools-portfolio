// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

const monorepoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export default defineConfig({
  vite: {
    // Load root `.env` so server functions see DB_* / ADDRESS_ENCRYPTION_KEY in dev
    envDir: monorepoRoot,
    resolve: {
      alias: {
        "@op-tools/shared-crypto": path.resolve(
          monorepoRoot,
          "packages/shared-crypto/src/index.js",
        ),
      },
    },
    ssr: {
      // Keep CJS-only packages out of the SSR bundle (avoids "module is not defined")
      external: ["xlsx", "axios"],
    },
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  // Standalone Node server for Docker / self-hosted production (vite preview is dev-only).
  nitro: {
    preset: "node-server",
  },
});
