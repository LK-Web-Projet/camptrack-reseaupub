import { defineConfig, devices } from "@playwright/test";

// Suite E2E / audit de sécurité. Par défaut elle démarre `next dev` sur le port 3100
// (pour ne pas entrer en conflit avec un serveur déjà lancé) ; E2E_BASE_URL permet de
// la pointer vers un serveur existant (ex: une préprod).
//
// ⚠️ Le .env local pointe vers la base Supabase partagée : les tests de e2e/ ne doivent
// JAMAIS créer, modifier ou supprimer de données (sondes sans auth, identifiants inexistants).
const PORT = 3100;
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `pnpm exec next dev -p ${PORT}`,
        url: `${baseURL}/api/materiels/inspection`,
        timeout: 180_000,
        reuseExistingServer: true,
      },
});
