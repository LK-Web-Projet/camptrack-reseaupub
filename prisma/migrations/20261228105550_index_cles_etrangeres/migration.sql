-- CreateIndex
CREATE INDEX "prestataire_photos_id_prestataire_idx" ON "prestataire_photos"("id_prestataire");

-- CreateIndex
CREATE INDEX "prestataire_fichiers_id_prestataire_idx" ON "prestataire_fichiers"("id_prestataire");

-- CreateIndex
CREATE INDEX "campagnes_id_client_idx" ON "campagnes"("id_client");

-- CreateIndex
CREATE INDEX "campagnes_id_service_idx" ON "campagnes"("id_service");

-- CreateIndex
CREATE INDEX "campagnes_id_superviseur_idx" ON "campagnes"("id_superviseur");

-- CreateIndex
CREATE INDEX "campagnes_id_campagne_parent_idx" ON "campagnes"("id_campagne_parent");

-- CreateIndex
CREATE INDEX "campagnes_id_proforma_idx" ON "campagnes"("id_proforma");

-- CreateIndex
CREATE INDEX "paiements_prestataire_id_prestataire_idx" ON "paiements_prestataire"("id_prestataire");

-- CreateIndex
CREATE INDEX "materiels_case_id_campagne_id_prestataire_idx" ON "materiels_case"("id_campagne", "id_prestataire");

-- CreateIndex
CREATE INDEX "materiels_case_id_prestataire_idx" ON "materiels_case"("id_prestataire");

-- CreateIndex
CREATE INDEX "fichiers_campagne_id_campagne_idx" ON "fichiers_campagne"("id_campagne");

-- CreateIndex
CREATE INDEX "incidents_id_prestataire_idx" ON "incidents"("id_prestataire");

-- CreateIndex
CREATE INDEX "incident_photos_id_incident_idx" ON "incident_photos"("id_incident");

-- CreateIndex
CREATE INDEX "appels_id_prestataire_idx" ON "appels"("id_prestataire");

-- CreateIndex
CREATE INDEX "appels_date_appel_idx" ON "appels"("date_appel");

