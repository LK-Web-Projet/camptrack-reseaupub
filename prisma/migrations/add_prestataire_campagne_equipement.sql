-- Intégration EquiTrack (Phase 2) : trace quel équipement EquiTrack précis (ex. un vélo publicitaire
-- donné) a été remis à quel prestataire, sur quelle campagne. EquiTrack reste la source de vérité sur
-- l'équipement (statut/état/historique) ; cette table ne fait que dénormaliser la référence externe.
-- Additif pur, aucune perte de données : nouvelle table, aucune colonne existante touchée.
CREATE TABLE "prestataire_campagne_equipements" (
    "id_equipement" TEXT NOT NULL,
    "id_campagne" TEXT NOT NULL,
    "id_prestataire" TEXT NOT NULL,
    "equitrack_equipment_id" TEXT NOT NULL,
    "equitrack_equipment_nom" TEXT NOT NULL,
    "equitrack_loan_id" TEXT NOT NULL,
    "returned_at" TIMESTAMP(3),
    "return_condition" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "prestataire_campagne_equipements_pkey" PRIMARY KEY ("id_equipement")
);

CREATE INDEX "idx_pce_campagne_prestataire" ON "prestataire_campagne_equipements"("id_campagne", "id_prestataire");

ALTER TABLE "prestataire_campagne_equipements" ADD CONSTRAINT "prestataire_campagne_equipements_affectation_fkey"
  FOREIGN KEY ("id_campagne", "id_prestataire") REFERENCES "prestataires_campagne"("id_campagne", "id_prestataire") ON DELETE RESTRICT ON UPDATE CASCADE;
