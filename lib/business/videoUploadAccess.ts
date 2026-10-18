import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/utils/errorHandler";

interface Utilisateur {
  id_user: string;
  type_user: string;
}

// Charge une Video en vérifiant l'accès (admin, ou utilisateur ayant initié l'envoi) — réutilisée par
// les 4 routes du circuit d'upload multipart R2 (parts, parts GET, complete, abort). Basé sur
// id_uploader plutôt que sur le rapport journalier associé : fonctionne aussi bien pour les vidéos
// indépendantes (page dédiée, pas de rapport_journalier) que pour l'ancien circuit.
export async function getVideoAvecAcces(id_video: string, user: Utilisateur) {
  const video = await prisma.video.findUnique({ where: { id_video } });
  if (!video) throw new AppError("Vidéo non trouvée", 404);

  const isAdmin = user.type_user === "ADMIN";
  if (!isAdmin && video.id_uploader !== user.id_user) {
    throw new AppError("Non autorisé", 403);
  }

  return video;
}
