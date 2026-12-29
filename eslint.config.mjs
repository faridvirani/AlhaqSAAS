import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  globalIgnores([
    ".next/**",
    ".next-dev/**",
    "out/**",
    "build/**",
    ".sites-stage-*/**",
    "public/pdf.worker.min.mjs",
    "next-env.d.ts",
  ]),
  {
    rules: {
      // Keep the state-reset patterns visible while allowing the intentional
      // subscription and derived-state effects already used across the portal.
      "react-hooks/set-state-in-effect": "warn",
    },
  },
  {
    files: ["functions/**/*.js"],
    rules: {
      // Firebase Functions is CommonJS in its own package (no `type: module`).
      "@typescript-eslint/no-require-imports": "off",
    },
  },
]);
