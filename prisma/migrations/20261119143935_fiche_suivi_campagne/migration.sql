-- CreateTable
CREATE TABLE "fiches_suivi_campagne" (
    "id_campagne" TEXT NOT NULL,
    "heure_debut" TEXT,
    "heure_fin" TEXT,
    "itineraire" TEXT,
    "materiel" TEXT,
    "etat_avant" TEXT,
    "etat_apres" TEXT,
    "flux" TEXT,
    "visibilite" TEXT,
    "reaction_public" TEXT,
    "incidents" TEXT,
    "recommandations" TEXT,
    "retards" TEXT,
    "commentaire" TEXT,
    "id_utilisateur" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fiches_suivi_campagne_pkey" PRIMARY KEY ("id_campagne")
);

-- AddForeignKey
ALTER TABLE "fiches_suivi_campagne" ADD CONSTRAINT "fiches_suivi_campagne_id_campagne_fkey" FOREIGN KEY ("id_campagne") REFERENCES "campagnes"("id_campagne") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fiches_suivi_campagne" ADD CONSTRAINT "fiches_suivi_campagne_id_utilisateur_fkey" FOREIGN KEY ("id_utilisateur") REFERENCES "users"("id_user") ON DELETE SET NULL ON UPDATE CASCADE;

