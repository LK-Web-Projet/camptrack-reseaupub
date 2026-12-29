// Convention Next.js — register() s'exécute une seule fois au démarrage du process serveur (une fois
// par démarrage du conteneur en prod), avant que le serveur ne commence à répondre aux requêtes.
// Utilisé ici pour lancer des tâches de démarrage best-effort qui ne doivent jamais bloquer le boot.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // Initialisation et synchronisation idempotente du catalogue des rôles et permissions RBAC
    const { syncRolesAndPermissions } = await import("@/lib/rbac/service");
    await syncRolesAndPermissions();

    const { backfillLieuxDepuisArrets } = await import("@/lib/business/backfillLieuxDepuisArrets");
    await backfillLieuxDepuisArrets();

    // Dépend du backfill ci-dessus (normalise aussi les lieux qu'il vient de créer) — toujours après.
    const { normaliserCasseLieuxEtItineraires } = await import("@/lib/business/normaliserCasseLieuxEtItineraires");
    await normaliserCasseLieuxEtItineraires();

    // Dépend du premier backfill (a besoin de rapport_journalier_arrets.id_lieu déjà rempli) —
    // toujours après, jamais avant.
    const { backfillVideoCampagneLieu } = await import("@/lib/business/backfillVideoCampagneLieu");
    await backfillVideoCampagneLieu();

    // Paiements superviseur : un jour de plus est acquis à chaque minuit (heure du Bénin). Les écrans de
    // paiement mettent aussi le cumul à jour à chaque lecture ; ceci tient à jour les autres lectures
    // (tableaux de bord, rapports). Une seule minuterie par process (le rechargement à chaud en dev
    // rappelle register()).
    const g = globalThis as { __cumulSuperviseur?: ReturnType<typeof setInterval> };
    if (!g.__cumulSuperviseur) {
      const { actualiserCumulSuperviseur } = await import("@/lib/business/paiementSuperviseur");
      const { prisma } = await import("@/lib/prisma");
      const actualiser = () =>
        actualiserCumulSuperviseur(prisma).catch((e) =>
          console.error("[cumulSuperviseur] échec (non bloquant) :", e instanceof Error ? e.message : e)
        );
      await actualiser();
      g.__cumulSuperviseur = setInterval(actualiser, 60 * 60 * 1000);
      g.__cumulSuperviseur.unref?.();
    }

    // Fin automatique des campagnes et libération des prestataires : lancées par le serveur toutes
    // les 15 min, pour ne plus dépendre d'une connexion (avant, seul l'appel du navigateur à
    // /api/auto-release les déclenchait). Mêmes fonctions, mêmes caches de 5 min et mêmes
    // interrupteurs que la route, qui reste en place. Les deux tâches ne font que des updateMany
    // idempotents : une double exécution avec la route est sans danger.
    const gAuto = globalThis as { __autoRelease?: ReturnType<typeof setInterval> };
    if (!gAuto.__autoRelease) {
      if (process.env.DISABLE_AUTO_RELEASE === "true" || process.env.DISABLE_AUTO_TERMINATION === "true") {
        console.warn("[autoRelease] désactivé par DISABLE_AUTO_RELEASE / DISABLE_AUTO_TERMINATION : aucune minuterie serveur");
      } else {
        const { autoTerminateCampaigns, autoTerminationCache } = await import("@/lib/utils/campaignAutoTermination");
        const { autoReleaseProviders, autoReleaseCache } = await import("@/lib/utils/providerAutoRelease");
        const { prisma } = await import("@/lib/prisma");
        const lancer = async () => {
          try {
            // Fin des campagnes d'abord, puis libération (même ordre que la route)
            if (autoTerminationCache.shouldExecute()) {
              autoTerminationCache.markExecuted();
              const res = await autoTerminateCampaigns(prisma);
              if (!res.success) autoTerminationCache.reset();
            }
            if (autoReleaseCache.shouldExecute()) {
              autoReleaseCache.markExecuted();
              const res = await autoReleaseProviders(prisma);
              if (!res.success) autoReleaseCache.reset();
            }
          } catch (e) {
            console.error("[autoRelease] échec (non bloquant) :", e instanceof Error ? e.message : e);
          }
        };
        void lancer();
        gAuto.__autoRelease = setInterval(lancer, 15 * 60 * 1000);
        gAuto.__autoRelease.unref?.();
      }
    }

    // Purge des jetons expirés (refresh et révoqués), une fois par jour : rien d'autre ne
    // l'appelait (la route /api/cron/cleanup n'a pas de planificateur dans le dépôt).
    const gPurge = globalThis as { __purgeJetons?: ReturnType<typeof setInterval> };
    if (!gPurge.__purgeJetons) {
      const { cleanupExpiredTokens } = await import("@/lib/auth/tokenCleanup");
      const purger = () =>
        cleanupExpiredTokens()
          .then((r) => console.log(`[purgeJetons] ${r.refresh} refresh token(s) et ${r.revoked} jeton(s) révoqué(s) supprimés`))
          .catch((e) => console.error("[purgeJetons] échec (non bloquant) :", e instanceof Error ? e.message : e));
      void purger();
      gPurge.__purgeJetons = setInterval(purger, 24 * 60 * 60 * 1000);
      gPurge.__purgeJetons.unref?.();
    }
  }
}
