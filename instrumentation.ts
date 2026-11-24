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
  }
}
