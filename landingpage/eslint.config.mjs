import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Die App-Demo läuft auch ohne Next (Artefakt-Fassung), deshalb mit <img>.
    files: ["src/demo/**"],
    rules: { "@next/next/no-img-element": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "artefakt/**",
    "artefakt-demo/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
