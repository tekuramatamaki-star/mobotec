import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Local agent-tooling worktrees (not part of this repo's source):
    ".kilo/**",
    ".kilocode/**",
  ]),
  {
    rules: {
      // Mobotech serves dynamic Telegram-proxied images through
      // `/api/media/[fileId]` (no static asset pipeline to optimize at build
      // time) and brand logos that intentionally use `mix-blend-lighten`,
      // so plain `<img>` is the correct, deliberate choice here.
      "@next/next/no-img-element": "off",
    },
  },
]);

export default eslintConfig;
