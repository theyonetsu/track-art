import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    /*
     * Ces deux regles viennent du compilateur React 19. Elles signalent un
     * rendu supplementaire, pas un bug : appeler setState au debut d'un effet
     * (barre de navigation, bandeau de retour de paiement, remise a zero d'une
     * erreur avant un rechargement) est ici volontaire et synchronise l'etat
     * React avec une source exterieure (URL, clic sur un lien, reseau).
     * On les garde visibles en avertissement au lieu de les faire taire : le
     * lint reste rouge uniquement pour de vraies erreurs.
     */
    rules: {
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
