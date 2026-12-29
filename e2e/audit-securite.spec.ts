import { test, expect } from "@playwright/test";
import { randomUUID } from "crypto";

// Tests de non-régression issus de l'audit du 2026-10-20.
// Chaque test décrit le comportement ATTENDU (sécurisé) : un test rouge = faille encore présente.
// Aucun test n'écrit en base : identifiants inexistants, requêtes sans authentification.

test.describe("Contrôle d'accès — pages", () => {
  test("une page du dashboard sans session redirige vers la connexion", async ({ page }) => {
    await page.goto("/dashboard/admin");
    await expect(page).toHaveURL(/authError=true/);
  });
});

test.describe("Contrôle d'accès — API sans token", () => {
  for (const url of ["/api/campagnes", "/api/prestataires", "/api/paiements", "/api/users", "/api/clients", "/api/notifications", "/api/notifications/count"]) {
    test(`GET ${url} refuse l'accès sans token (401)`, async ({ request }) => {
      const res = await request.get(url);
      expect(res.status()).toBe(401);
    });
  }

  test("PATCH /api/campagnes/[id]/superviseur exige une authentification", async ({ request }) => {
    // Ids inexistants : même si la route n'est pas protégée, rien n'est modifié.
    const res = await request.patch(`/api/campagnes/${randomUUID()}/superviseur`, {
      data: { user_id: randomUUID() },
    });
    expect(res.status(), "la route répond sans vérifier le token").toBe(401);
  });

  test("DELETE /api/notifications/[id] exige une authentification", async ({ request }) => {
    // Id inexistant : rien n'est supprimé même si la route n'était pas protégée.
    const res = await request.delete(`/api/notifications/${randomUUID()}`);
    expect(res.status()).toBe(401);
  });

  test("POST /api/auth/change-password existe et exige une authentification", async ({ request }) => {
    // 404 = route absente (la page Profil appelait une route inexistante).
    const res = await request.post("/api/auth/change-password", {
      data: { currentPassword: "x", newPassword: "nouveau-mdp", confirmPassword: "nouveau-mdp" },
    });
    expect(res.status()).toBe(401);
  });

  test("POST /api/paiements/detail/[id]/transactions exige une authentification", async ({ request }) => {
    // Id inexistant : aucun appel à l'app Finance n'est possible même si la route n'était pas protégée.
    const res = await request.post(`/api/paiements/detail/${randomUUID()}/transactions`, {
      data: { montant: 1, cashRegisterId: 1 },
    });
    expect(res.status()).toBe(401);
  });

  // Le secret est vérifié avant tout traitement : ces appels n'exécutent rien.
  for (const url of ["/api/cron/cleanup", "/api/prestataires/cron", "/api/campagnes/cron", "/api/notifications/generate"]) {
    test(`GET ${url} exige le CRON_SECRET`, async ({ request }) => {
      const res = await request.get(url, { headers: { authorization: "Bearer mauvais-secret" } });
      expect(res.status()).toBe(401);
    });
  }

  test("GET /api/campagnes/finished exige une authentification", async ({ request }) => {
    const res = await request.get("/api/campagnes/finished");
    expect(res.status(), "la liste des campagnes à désinstaller est publique").toBe(401);
  });

  test("GET /api/image-proxy n'est pas un proxy ouvert (SSRF)", async ({ request, baseURL }) => {
    // On demande au serveur d'aller chercher une URL interne : il ne doit pas le faire.
    const cible = encodeURIComponent(`${baseURL}/api/auth/me`);
    const res = await request.get(`/api/image-proxy?url=${cible}`);
    expect([400, 401, 403], `statut reçu ${res.status()} : le serveur a relayé une URL interne`).toContain(res.status());
  });

  test("GET /api/image-proxy ne relaie pas les images d'un autre compte Cloudinary", async ({ request }) => {
    // Compte de démo public de Cloudinary : ce n'est pas celui de l'app (CLOUDINARY_CLOUD_NAME), la
    // route ne doit pas servir de relais gratuit. Les images de l'app restent relayées (PDF).
    const cible = encodeURIComponent("https://res.cloudinary.com/demo/image/upload/sample.jpg");
    const res = await request.get(`/api/image-proxy?url=${cible}`);
    expect(res.status()).toBe(400);
  });
});

test.describe("Robustesse de l'authentification", () => {
  test("la connexion est limitée après des échecs répétés (anti brute-force)", async ({ request }) => {
    // Email inexistant : aucune écriture en base (pas d'audit log sur utilisateur inconnu).
    const email = `audit-${randomUUID()}@example.com`;
    const statuts: number[] = [];
    for (let i = 0; i < 15; i++) {
      const res = await request.post("/api/auth/login", { data: { email, password: "mauvais-mdp" } });
      statuts.push(res.status());
    }
    expect(statuts, `statuts reçus : ${statuts.join(",")}`).toContain(429);
  });

  test("un refresh token invalide est refusé", async ({ request }) => {
    const res = await request.post("/api/auth/refresh", { data: { refreshToken: "pas.un.jwt" } });
    expect(res.status()).toBe(401);
  });

  test("un payload de connexion invalide renvoie 400 et pas 500", async ({ request }) => {
    const res = await request.post("/api/auth/login", { data: { email: "pas-un-email" } });
    expect(res.status()).toBe(400);
  });
});

test.describe("En-têtes de sécurité HTTP", () => {
  test("la page de connexion envoie les en-têtes anti-clickjacking et nosniff", async ({ request }) => {
    const res = await request.get("/");
    const h = res.headers();
    const antiFrame = h["x-frame-options"] || /frame-ancestors/.test(h["content-security-policy"] ?? "");
    expect(antiFrame, "ni X-Frame-Options ni CSP frame-ancestors").toBeTruthy();
    expect(h["x-content-type-options"]).toBe("nosniff");
  });

  test("le header X-Powered-By ne révèle pas la stack", async ({ request }) => {
    const res = await request.get("/");
    expect(res.headers()["x-powered-by"]).toBeUndefined();
  });
});

test.describe("Interface de connexion", () => {
  test("des identifiants invalides affichent une erreur sans quitter la page", async ({ page }) => {
    await page.goto("/");
    await page.locator('input[type="email"]').fill(`audit-${randomUUID()}@example.com`);
    await page.locator('input[type="password"]').fill("mauvais-mdp");
    await page.locator('button[type="submit"]').click();
    // "Trop de tentatives" si l'anti brute-force a déjà bloqué l'IP locale (lancements répétés en 15 min).
    await expect(page.getByText(/invalide|incorrect|trop de tentatives/i).first()).toBeVisible();
    await expect(page).not.toHaveURL(/dashboard/);
  });
});

// Parcours authentifié (lecture seule) : activé seulement si E2E_EMAIL / E2E_PASSWORD sont définis.
test.describe("Parcours authentifié (lecture seule)", () => {
  test.skip(!process.env.E2E_EMAIL || !process.env.E2E_PASSWORD, "E2E_EMAIL / E2E_PASSWORD non définis");

  test("les pages principales s'affichent sans erreur 5xx ni erreur console", async ({ page }) => {
    const erreurs: string[] = [];
    page.on("console", (m) => m.type() === "error" && erreurs.push(m.text()));
    page.on("response", (r) => r.status() >= 500 && erreurs.push(`${r.status()} ${r.url()}`));

    await page.goto("/");
    await page.locator('input[type="email"]').fill(process.env.E2E_EMAIL!);
    await page.locator('input[type="password"]').fill(process.env.E2E_PASSWORD!);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL(/dashboard|paiements|dysfonctionnements/);

    for (const url of ["/dashboard/campagnes", "/prestataires", "/dashboard/clients", "/notifications"]) {
      await page.goto(url);
      await page.waitForLoadState("networkidle");
    }
    expect(erreurs).toEqual([]);
  });
});
