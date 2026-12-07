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
    // Client Prisma généré (ex-.eslintignore)
    "app/generated/**",
  ]),
  {
    // Mêmes extensions que eslint-config-next, qui ne charge le plugin react-hooks que pour elles :
    // sans ce filtre, un fichier .cjs (scripts/) fait planter ESLint (« could not find plugin »).
    files: ["**/*.{js,jsx,mjs,ts,tsx,mts,cts}"],
    rules: {
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-unused-vars": "warn",
      "react-hooks/exhaustive-deps": "warn",
      "@next/next/no-img-element": "warn",
      // Chargement de données dans useEffect + setState : ~57 occurrences (schéma historique du
      // projet). Avertissement le temps de migrer écran par écran vers une bibliothèque de
      // chargement (SWR / TanStack Query) ; repasser en "error" quand la liste est vide.
      "react-hooks/set-state-in-effect": "warn"
    }
  }
]);

export default eslintConfig;
