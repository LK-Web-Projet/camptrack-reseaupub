// Convention Next.js — register() s'exécute une seule fois au démarrage du process serveur (une fois
// par démarrage du conteneur en prod), avant que le serveur ne commence à répondre aux requêtes.
// Utilisé ici pour lancer des tâches de démarrage best-effort qui ne doivent jamais bloquer le boot.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { backfillLieuxDepuisArrets } = await import("@/lib/business/backfillLieuxDepuisArrets");
    await backfillLieuxDepuisArrets();

    // Dépend du backfill ci-dessus (a besoin de rapport_journalier_arrets.id_lieu déjà rempli) —
    // toujours après, jamais avant.
    const { backfillVideoCampagneLieu } = await import("@/lib/business/backfillVideoCampagneLieu");
    await backfillVideoCampagneLieu();
  }
}
