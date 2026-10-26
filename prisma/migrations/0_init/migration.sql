-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "GraviteIncident" AS ENUM ('BAS', 'MOYEN', 'GRAVE');

-- CreateEnum
CREATE TYPE "VideoContexte" AS ENUM ('ARRET', 'JOURNEE', 'ITINERAIRE');

-- CreateEnum
CREATE TYPE "StatutAnalyseVideo" AS ENUM ('EN_ATTENTE', 'EN_COURS', 'TERMINEE', 'ECHEC');

-- CreateEnum
CREATE TYPE "StatutUpload" AS ENUM ('EN_COURS', 'TERMINE', 'ECHEC');

-- CreateEnum
CREATE TYPE "UserType" AS ENUM ('ADMIN', 'SUPERVISEUR_CAMPAGNE', 'CONTROLEUR', 'OPERATIONNEL', 'EQUIPE', 'COMPTABLE');

-- CreateEnum
CREATE TYPE "ClientType" AS ENUM ('EXTERNE', 'INTERNE');

-- CreateEnum
CREATE TYPE "TypeCampagne" AS ENUM ('MASSE', 'PROXIMITE');

-- CreateEnum
CREATE TYPE "CampagneStatus" AS ENUM ('PLANIFIEE', 'EN_COURS', 'TERMINEE', 'ANNULEE');

-- CreateEnum
CREATE TYPE "TypePanneau" AS ENUM ('PETIT', 'GRAND');

-- CreateEnum
CREATE TYPE "EtatMateriel" AS ENUM ('BON', 'MOYEN', 'MAUVAIS');

-- CreateEnum
CREATE TYPE "TypeFichier" AS ENUM ('RAPPORT_JOURNALIER', 'RAPPORT_FINAL', 'PIGE', 'RAPPORT', 'FACTURE', 'BRIEF_CAMPAGNE', 'AUTRE');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('CAMPAIGN_EXPIRING', 'ASSIGNMENT_WEEK_BEFORE', 'ASSIGNMENT_2DAYS_BEFORE');

-- CreateEnum
CREATE TYPE "TypePaiement" AS ENUM ('INSTALLATION', 'DESINSTALLATION', 'AUTRE', 'RENOUVELLEMENT');

-- CreateEnum
CREATE TYPE "NotificationPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "DirectionAppel" AS ENUM ('ENTRANT', 'SORTANT');

-- CreateEnum
CREATE TYPE "StatutDysfonctionnement" AS ENUM ('OUVERT', 'EN_COURS', 'RESOLU');

-- CreateEnum
CREATE TYPE "TypeDocFichier" AS ENUM ('TXT', 'MD', 'PDF', 'DOCX', 'DOC');

-- CreateEnum
CREATE TYPE "PrioriteDysfonctionnement" AS ENUM ('FAIBLE', 'MOYENNE', 'ELEVEE', 'CRITIQUE');

-- CreateEnum
CREATE TYPE "AffectationStatus" AS ENUM ('ACTIF', 'INACTIF', 'TERMINE', 'ANNULE');

-- CreateEnum
CREATE TYPE "StatutPaiement" AS ENUM ('EN_ATTENTE', 'PARTIEL', 'PAYE', 'ANNULE');

-- CreateEnum
CREATE TYPE "ModeAgregation" AS ENUM ('SOMME', 'MOYENNE', 'MAX', 'DERNIERE_VALEUR', 'LISTE');

-- CreateEnum
CREATE TYPE "ModeRapportService" AS ENUM ('INSTALLATION_SIMPLE', 'DEPLOIEMENT_JOURNALIER', 'VISITE_PONCTUELLE');

-- CreateEnum
CREATE TYPE "TypeChampRapport" AS ENUM ('NOMBRE', 'TEXTE', 'HEURE', 'BOOLEEN', 'LISTE_CHOIX');

-- CreateTable
CREATE TABLE "users" (
    "id_user" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "prenom" TEXT NOT NULL,
    "nom_utilisateur" TEXT,
    "type_user" "UserType" NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "contact" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id_user")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "jti" TEXT,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "revoked_tokens" (
    "id" TEXT NOT NULL,
    "jti" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "revoked_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clients" (
    "id_client" TEXT NOT NULL,
    "nom" TEXT,
    "prenom" TEXT,
    "entreprise" TEXT NOT NULL,
    "domaine_entreprise" TEXT,
    "adresse" TEXT,
    "contact" TEXT,
    "mail" TEXT,
    "type_client" "ClientType" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "commentaire" TEXT,
    "fonction_contact" TEXT,

    CONSTRAINT "clients_pkey" PRIMARY KEY ("id_client")
);

-- CreateTable
CREATE TABLE "lieux" (
    "id_lieu" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "ville" TEXT NOT NULL,
    "type" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lieux_pkey" PRIMARY KEY ("id_lieu")
);

-- CreateTable
CREATE TABLE "services" (
    "id_service" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "mode_rapport" "ModeRapportService" NOT NULL DEFAULT 'INSTALLATION_SIMPLE',
    "mot_renouvellement" TEXT,
    "necessite_vehicule" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "services_pkey" PRIMARY KEY ("id_service")
);

-- CreateTable
CREATE TABLE "configurations_paiement" (
    "id_configuration" TEXT NOT NULL,
    "id_service" TEXT NOT NULL,
    "type_client" "ClientType" NOT NULL,
    "montant_base" DOUBLE PRECISION NOT NULL,
    "montant_penalite" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "montant_desinstallation" DOUBLE PRECISION NOT NULL DEFAULT 0,

    CONSTRAINT "configurations_paiement_pkey" PRIMARY KEY ("id_configuration")
);

-- CreateTable
CREATE TABLE "prestataires" (
    "id_prestataire" TEXT NOT NULL,
    "id_service" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "prenom" TEXT NOT NULL,
    "contact" TEXT NOT NULL,
    "disponible" BOOLEAN NOT NULL DEFAULT true,
    "type_panneau" "TypePanneau",
    "couleur" TEXT,
    "marque" TEXT,
    "modele" TEXT,
    "plaque" TEXT,
    "id_verification" TEXT,
    "contrat_valide" BOOLEAN,
    "equipe_gps" BOOLEAN,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "etat_vehicule" INTEGER,
    "score" DOUBLE PRECISION,
    "nom_compte_momo" TEXT,
    "numero_momo" TEXT,
    "donnees" JSONB,

    CONSTRAINT "prestataires_pkey" PRIMARY KEY ("id_prestataire")
);

-- CreateTable
CREATE TABLE "prestataire_photos" (
    "id_photo" TEXT NOT NULL,
    "id_prestataire" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prestataire_photos_pkey" PRIMARY KEY ("id_photo")
);

-- CreateTable
CREATE TABLE "prestataire_fichiers" (
    "id_fichier" TEXT NOT NULL,
    "id_prestataire" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "type" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prestataire_fichiers_pkey" PRIMARY KEY ("id_fichier")
);

-- CreateTable
CREATE TABLE "campagnes" (
    "id_campagne" TEXT NOT NULL,
    "id_client" TEXT NOT NULL,
    "id_lieu" TEXT NOT NULL,
    "id_gestionnaire" TEXT NOT NULL,
    "id_service" TEXT NOT NULL,
    "nom_campagne" TEXT NOT NULL,
    "description" TEXT,
    "objectif" TEXT,
    "quantite_service" INTEGER,
    "nbr_prestataire" INTEGER,
    "type_campagne" "TypeCampagne",
    "date_debut" TIMESTAMP(3) NOT NULL,
    "date_fin" TIMESTAMP(3) NOT NULL,
    "date_creation" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "CampagneStatus" NOT NULL DEFAULT 'PLANIFIEE',
    "updated_at" TIMESTAMP(3) NOT NULL,
    "id_superviseur" TEXT,
    "id_campagne_parent" TEXT,
    "id_proforma" TEXT,
    "numero_campagne" TEXT,

    CONSTRAINT "campagnes_pkey" PRIMARY KEY ("id_campagne")
);

-- CreateTable
CREATE TABLE "prestataires_campagne" (
    "id_campagne" TEXT NOT NULL,
    "id_prestataire" TEXT NOT NULL,
    "date_creation" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "date_fin" TIMESTAMP(3),
    "image_affiche" TEXT,
    "date_desinstallation" TIMESTAMP(3),
    "status" "AffectationStatus",

    CONSTRAINT "prestataires_campagne_pkey" PRIMARY KEY ("id_campagne","id_prestataire")
);

-- CreateTable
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

-- CreateTable
CREATE TABLE "paiements_prestataire" (
    "id_paiement" TEXT NOT NULL,
    "id_campagne" TEXT NOT NULL,
    "id_prestataire" TEXT NOT NULL,
    "paiement_base" DOUBLE PRECISION NOT NULL,
    "paiement_final" DOUBLE PRECISION NOT NULL,
    "date_paiement" TIMESTAMP(3),
    "statut_paiement" BOOLEAN NOT NULL DEFAULT false,
    "sanction_montant" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "type" "TypePaiement" NOT NULL DEFAULT 'INSTALLATION',
    "statut" "StatutPaiement" NOT NULL DEFAULT 'EN_ATTENTE',
    "description" TEXT,

    CONSTRAINT "paiements_prestataire_pkey" PRIMARY KEY ("id_paiement")
);

-- CreateTable
CREATE TABLE "transactions" (
    "id_transaction" TEXT NOT NULL,
    "id_paiement" TEXT NOT NULL,
    "montant" DOUBLE PRECISION NOT NULL,
    "date_transaction" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "moyen_paiement" TEXT,
    "reference" TEXT,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" TEXT,
    "cash_register_id" INTEGER,
    "cash_journal_entry_id" TEXT,

    CONSTRAINT "transactions_pkey" PRIMARY KEY ("id_transaction")
);

-- CreateTable
CREATE TABLE "materiels_case" (
    "id_materiels_case" TEXT NOT NULL,
    "id_campagne" TEXT,
    "id_prestataire" TEXT,
    "nom_materiel" TEXT NOT NULL,
    "etat" "EtatMateriel" NOT NULL,
    "description" TEXT,
    "montant_penalite" DOUBLE PRECISION NOT NULL,
    "penalite_appliquer" BOOLEAN NOT NULL DEFAULT false,
    "photo_url" TEXT,
    "date_creation" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "preuve_media" TEXT,
    "id_materiel_service" TEXT,

    CONSTRAINT "materiels_case_pkey" PRIMARY KEY ("id_materiels_case")
);

-- CreateTable
CREATE TABLE "materiels_service" (
    "id_materiel_service" TEXT NOT NULL,
    "id_service" TEXT NOT NULL,
    "nom_materiel" TEXT NOT NULL,
    "montant_penalite" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "materiels_service_pkey" PRIMARY KEY ("id_materiel_service")
);

-- CreateTable
CREATE TABLE "fichiers_campagne" (
    "id_fichier" TEXT NOT NULL,
    "id_campagne" TEXT NOT NULL,
    "nom_fichier" TEXT NOT NULL,
    "description" TEXT,
    "lien_canva_drive" TEXT NOT NULL,
    "type_fichier" "TypeFichier" NOT NULL,
    "type_autre" TEXT,
    "date_creation" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fichiers_campagne_pkey" PRIMARY KEY ("id_fichier")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "ressource" TEXT NOT NULL,
    "details" JSONB,
    "ip_address" TEXT,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "types_incident" (
    "id_type_incident" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "types_incident_pkey" PRIMARY KEY ("id_type_incident")
);

-- CreateTable
CREATE TABLE "incidents" (
    "id_incident" TEXT NOT NULL,
    "id_prestataire" TEXT NOT NULL,
    "id_type_incident" TEXT NOT NULL,
    "date_incident" TIMESTAMP(3) NOT NULL,
    "commentaire" TEXT NOT NULL,
    "gravite" "GraviteIncident" NOT NULL DEFAULT 'MOYEN',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "incidents_pkey" PRIMARY KEY ("id_incident")
);

-- CreateTable
CREATE TABLE "incident_photos" (
    "id_photo" TEXT NOT NULL,
    "id_incident" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "incident_photos_pkey" PRIMARY KEY ("id_photo")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id_notification" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "priority" "NotificationPriority" NOT NULL DEFAULT 'MEDIUM',
    "user_id" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "action_url" TEXT,
    "metadata" JSONB,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3),

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id_notification")
);

-- CreateTable
CREATE TABLE "notification_rules" (
    "id_rule" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "days_before" INTEGER NOT NULL,
    "priority" "NotificationPriority" NOT NULL DEFAULT 'MEDIUM',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "title_template" TEXT NOT NULL,
    "message_template" TEXT NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notification_rules_pkey" PRIMARY KEY ("id_rule")
);

-- CreateTable
CREATE TABLE "appels" (
    "id_appel" TEXT NOT NULL,
    "id_prestataire" TEXT NOT NULL,
    "id_utilisateur" TEXT,
    "date_appel" TIMESTAMP(3) NOT NULL,
    "duree_minutes" INTEGER,
    "direction" "DirectionAppel" NOT NULL DEFAULT 'SORTANT',
    "motif" TEXT NOT NULL,
    "commentaire" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "appels_pkey" PRIMARY KEY ("id_appel")
);

-- CreateTable
CREATE TABLE "documents_service" (
    "id_document" TEXT NOT NULL,
    "titre" TEXT NOT NULL,
    "description" TEXT,
    "id_service" TEXT,
    "nom_fichier" TEXT NOT NULL,
    "url_fichier" TEXT NOT NULL,
    "type_fichier" "TypeDocFichier" NOT NULL,
    "taille_octets" INTEGER NOT NULL,
    "id_createur" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "documents_service_pkey" PRIMARY KEY ("id_document")
);

-- CreateTable
CREATE TABLE "photos_terrain" (
    "id_campagne" TEXT NOT NULL,
    "id_auteur" TEXT NOT NULL,
    "lieu_nom" TEXT NOT NULL,
    "lieu_ville" TEXT,
    "objet" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_saisie" TEXT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "urls" JSONB NOT NULL,
    "date_prise" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nombre_panneaux" INTEGER,
    "public_cible" TEXT,
    "typologie" TEXT,
    "url_photo_lieu" TEXT,

    CONSTRAINT "photos_terrain_pkey" PRIMARY KEY ("id_saisie")
);

-- CreateTable
CREATE TABLE "dysfonctionnements" (
    "id_dysfonctionnement" TEXT NOT NULL,
    "titre" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "id_service" TEXT,
    "statut" "StatutDysfonctionnement" NOT NULL DEFAULT 'OUVERT',
    "priorite" "PrioriteDysfonctionnement" NOT NULL DEFAULT 'MOYENNE',
    "solution" TEXT,
    "date_occurrence" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "date_resolution" TIMESTAMP(3),
    "id_createur" TEXT NOT NULL,
    "id_modificateur" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "dysfonctionnements_pkey" PRIMARY KEY ("id_dysfonctionnement")
);

-- CreateTable
CREATE TABLE "champs_rapport" (
    "id_champ_rapport" TEXT NOT NULL,
    "id_service" TEXT NOT NULL,
    "cle" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "type_champ" "TypeChampRapport" NOT NULL,
    "unite" TEXT,
    "obligatoire" BOOLEAN NOT NULL DEFAULT false,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "options" JSONB,
    "agregation" "ModeAgregation",
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "champs_rapport_pkey" PRIMARY KEY ("id_champ_rapport")
);

-- CreateTable
CREATE TABLE "champs_prestataire" (
    "id_champ_prestataire" TEXT NOT NULL,
    "id_service" TEXT NOT NULL,
    "cle" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "type_champ" "TypeChampRapport" NOT NULL,
    "unite" TEXT,
    "obligatoire" BOOLEAN NOT NULL DEFAULT false,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "options" JSONB,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "champs_prestataire_pkey" PRIMARY KEY ("id_champ_prestataire")
);

-- CreateTable
CREATE TABLE "rapport_journalier_arrets" (
    "id_arret" TEXT NOT NULL,
    "id_rapport_journalier" TEXT NOT NULL,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "lieu_nom" TEXT NOT NULL,
    "id_lieu" TEXT,
    "urls" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rapport_journalier_arrets_pkey" PRIMARY KEY ("id_arret")
);

-- CreateTable
CREATE TABLE "rapports_journaliers" (
    "id_rapport_journalier" TEXT NOT NULL,
    "id_campagne" TEXT NOT NULL,
    "id_auteur" TEXT NOT NULL,
    "date_rapport" TIMESTAMP(3) NOT NULL,
    "heure_debut" TIMESTAMP(3),
    "heure_fin" TIMESTAMP(3),
    "itineraire" TEXT,
    "donnees" JSONB,
    "commentaire" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rapports_journaliers_pkey" PRIMARY KEY ("id_rapport_journalier")
);

-- CreateTable
CREATE TABLE "rapport_journalier_itineraire_lieux" (
    "id_itineraire_lieu" TEXT NOT NULL,
    "id_rapport_journalier" TEXT NOT NULL,
    "id_lieu" TEXT NOT NULL,
    "ordre" INTEGER NOT NULL,

    CONSTRAINT "rapport_journalier_itineraire_lieux_pkey" PRIMARY KEY ("id_itineraire_lieu")
);

-- CreateTable
CREATE TABLE "videos" (
    "id_video" TEXT NOT NULL,
    "id_rapport_journalier" TEXT,
    "id_arret" TEXT,
    "id_campagne" TEXT,
    "id_lieu" TEXT,
    "contexte" "VideoContexte" NOT NULL DEFAULT 'ARRET',
    "url_cloudinary" TEXT,
    "cle_stockage" TEXT,
    "statut_upload" "StatutUpload" NOT NULL DEFAULT 'TERMINE',
    "upload_id" TEXT,
    "source_supprimee" BOOLEAN NOT NULL DEFAULT false,
    "nom_fichier" TEXT,
    "duree_secondes" INTEGER,
    "taille_octets" INTEGER,
    "date_capture" TIMESTAMP(3),
    "statut_analyse" "StatutAnalyseVideo" NOT NULL DEFAULT 'EN_ATTENTE',
    "id_uploader" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "videos_pkey" PRIMARY KEY ("id_video")
);

-- CreateTable
CREATE TABLE "analyses_video" (
    "id_analyse" TEXT NOT NULL,
    "id_video" TEXT NOT NULL,
    "statut" "StatutAnalyseVideo" NOT NULL DEFAULT 'EN_ATTENTE',
    "modele" TEXT,
    "version_modele" TEXT,
    "date_debut" TIMESTAMP(3),
    "date_fin" TIMESTAMP(3),
    "resume" JSONB,
    "precision_estimee" DOUBLE PRECISION,
    "erreur" TEXT,
    "progression" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "etape" TEXT,
    "heartbeat_at" TIMESTAMP(3),
    "tentatives" INTEGER NOT NULL DEFAULT 0,
    "id_worker" TEXT,
    "fps_analyse" DOUBLE PRECISION,
    "parametres" JSONB,
    "cle_video_floutee" TEXT,
    "cle_video_annotee" TEXT,
    "cle_detections" TEXT,
    "cle_vignette" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "analyses_video_pkey" PRIMARY KEY ("id_analyse")
);

-- CreateTable
CREATE TABLE "statistiques_video" (
    "id_statistique" TEXT NOT NULL,
    "id_analyse" TEXT NOT NULL,
    "periode_debut" TIMESTAMP(3) NOT NULL,
    "periode_fin" TIMESTAMP(3) NOT NULL,
    "details" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "statistiques_video_pkey" PRIMARY KEY ("id_statistique")
);

-- CreateTable
CREATE TABLE "comptages_video" (
    "id_comptage" TEXT NOT NULL,
    "id_analyse" TEXT NOT NULL,
    "periode_debut" TIMESTAMP(3) NOT NULL,
    "periode_fin" TIMESTAMP(3) NOT NULL,
    "classe" TEXT NOT NULL,
    "nombre" INTEGER NOT NULL,
    "duree_moy_s" DOUBLE PRECISION,

    CONSTRAINT "comptages_video_pkey" PRIMARY KEY ("id_comptage")
);

-- CreateTable
CREATE TABLE "scores_lieu" (
    "id_score" TEXT NOT NULL,
    "id_lieu" TEXT NOT NULL,
    "periode_debut" TIMESTAMP(3) NOT NULL,
    "periode_fin" TIMESTAMP(3) NOT NULL,
    "plage" TEXT NOT NULL,
    "contacts_heure" DOUBLE PRECISION NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "nb_videos" INTEGER NOT NULL,
    "fiabilite" TEXT NOT NULL,
    "version_regles" TEXT NOT NULL,
    "calcule_le" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scores_lieu_pkey" PRIMARY KEY ("id_score")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_nom_utilisateur_key" ON "users"("nom_utilisateur");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_jti_key" ON "refresh_tokens"("jti");

-- CreateIndex
CREATE UNIQUE INDEX "revoked_tokens_jti_key" ON "revoked_tokens"("jti");

-- CreateIndex
CREATE UNIQUE INDEX "clients_mail_key" ON "clients"("mail");

-- CreateIndex
CREATE UNIQUE INDEX "configurations_paiement_id_service_type_client_key" ON "configurations_paiement"("id_service", "type_client");

-- CreateIndex
CREATE UNIQUE INDEX "prestataires_id_service_id_verification_key" ON "prestataires"("id_service", "id_verification");

-- CreateIndex
CREATE UNIQUE INDEX "campagnes_numero_campagne_key" ON "campagnes"("numero_campagne");

-- CreateIndex
CREATE INDEX "campagnes_status_idx" ON "campagnes"("status");

-- CreateIndex
CREATE INDEX "campagnes_date_fin_idx" ON "campagnes"("date_fin");

-- CreateIndex
CREATE INDEX "campagnes_status_date_fin_idx" ON "campagnes"("status", "date_fin");

-- CreateIndex
CREATE INDEX "prestataires_campagne_status_idx" ON "prestataires_campagne"("status");

-- CreateIndex
CREATE INDEX "prestataires_campagne_id_prestataire_status_idx" ON "prestataires_campagne"("id_prestataire", "status");

-- CreateIndex
CREATE INDEX "prestataires_campagne_date_fin_idx" ON "prestataires_campagne"("date_fin");

-- CreateIndex
CREATE INDEX "prestataire_campagne_equipements_id_campagne_id_prestataire_idx" ON "prestataire_campagne_equipements"("id_campagne", "id_prestataire");

-- CreateIndex
CREATE INDEX "paiements_prestataire_id_campagne_id_prestataire_idx" ON "paiements_prestataire"("id_campagne", "id_prestataire");

-- CreateIndex
CREATE INDEX "paiements_prestataire_statut_idx" ON "paiements_prestataire"("statut");

-- CreateIndex
CREATE INDEX "transactions_id_paiement_idx" ON "transactions"("id_paiement");

-- CreateIndex
CREATE UNIQUE INDEX "materiels_service_id_service_nom_materiel_key" ON "materiels_service"("id_service", "nom_materiel");

-- CreateIndex
CREATE UNIQUE INDEX "types_incident_nom_key" ON "types_incident"("nom");

-- CreateIndex
CREATE INDEX "notifications_user_id_is_read_idx" ON "notifications"("user_id", "is_read");

-- CreateIndex
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "notifications_entity_type_entity_id_idx" ON "notifications"("entity_type", "entity_id");

-- CreateIndex
CREATE UNIQUE INDEX "notification_rules_type_key" ON "notification_rules"("type");

-- CreateIndex
CREATE INDEX "documents_service_id_service_idx" ON "documents_service"("id_service");

-- CreateIndex
CREATE INDEX "documents_service_type_fichier_idx" ON "documents_service"("type_fichier");

-- CreateIndex
CREATE INDEX "photos_terrain_id_campagne_idx" ON "photos_terrain"("id_campagne");

-- CreateIndex
CREATE INDEX "photos_terrain_id_auteur_idx" ON "photos_terrain"("id_auteur");

-- CreateIndex
CREATE INDEX "photos_terrain_date_prise_idx" ON "photos_terrain"("date_prise");

-- CreateIndex
CREATE INDEX "photos_terrain_created_at_idx" ON "photos_terrain"("created_at");

-- CreateIndex
CREATE INDEX "dysfonctionnements_statut_idx" ON "dysfonctionnements"("statut");

-- CreateIndex
CREATE INDEX "dysfonctionnements_priorite_idx" ON "dysfonctionnements"("priorite");

-- CreateIndex
CREATE INDEX "dysfonctionnements_id_service_idx" ON "dysfonctionnements"("id_service");

-- CreateIndex
CREATE UNIQUE INDEX "champs_rapport_id_service_cle_key" ON "champs_rapport"("id_service", "cle");

-- CreateIndex
CREATE UNIQUE INDEX "champs_prestataire_id_service_cle_key" ON "champs_prestataire"("id_service", "cle");

-- CreateIndex
CREATE INDEX "rapport_journalier_arrets_id_rapport_journalier_ordre_idx" ON "rapport_journalier_arrets"("id_rapport_journalier", "ordre");

-- CreateIndex
CREATE INDEX "rapport_journalier_arrets_id_lieu_idx" ON "rapport_journalier_arrets"("id_lieu");

-- CreateIndex
CREATE INDEX "rapports_journaliers_id_auteur_idx" ON "rapports_journaliers"("id_auteur");

-- CreateIndex
CREATE INDEX "rapports_journaliers_id_campagne_date_rapport_idx" ON "rapports_journaliers"("id_campagne", "date_rapport");

-- CreateIndex
CREATE INDEX "rapport_journalier_itineraire_lieux_id_rapport_journalier_o_idx" ON "rapport_journalier_itineraire_lieux"("id_rapport_journalier", "ordre");

-- CreateIndex
CREATE INDEX "videos_id_rapport_journalier_idx" ON "videos"("id_rapport_journalier");

-- CreateIndex
CREATE INDEX "videos_id_arret_idx" ON "videos"("id_arret");

-- CreateIndex
CREATE INDEX "videos_id_campagne_idx" ON "videos"("id_campagne");

-- CreateIndex
CREATE INDEX "videos_id_lieu_idx" ON "videos"("id_lieu");

-- CreateIndex
CREATE INDEX "videos_statut_analyse_idx" ON "videos"("statut_analyse");

-- CreateIndex
CREATE INDEX "analyses_video_id_video_idx" ON "analyses_video"("id_video");

-- CreateIndex
CREATE INDEX "analyses_video_statut_created_at_idx" ON "analyses_video"("statut", "created_at");

-- CreateIndex
CREATE INDEX "statistiques_video_id_analyse_periode_debut_idx" ON "statistiques_video"("id_analyse", "periode_debut");

-- CreateIndex
CREATE INDEX "comptages_video_classe_periode_debut_idx" ON "comptages_video"("classe", "periode_debut");

-- CreateIndex
CREATE UNIQUE INDEX "comptages_video_id_analyse_periode_debut_classe_key" ON "comptages_video"("id_analyse", "periode_debut", "classe");

-- CreateIndex
CREATE UNIQUE INDEX "scores_lieu_id_lieu_periode_debut_periode_fin_plage_key" ON "scores_lieu"("id_lieu", "periode_debut", "periode_fin", "plage");

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id_user") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "revoked_tokens" ADD CONSTRAINT "revoked_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id_user") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "configurations_paiement" ADD CONSTRAINT "configurations_paiement_id_service_fkey" FOREIGN KEY ("id_service") REFERENCES "services"("id_service") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prestataires" ADD CONSTRAINT "prestataires_id_service_fkey" FOREIGN KEY ("id_service") REFERENCES "services"("id_service") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prestataire_photos" ADD CONSTRAINT "prestataire_photos_id_prestataire_fkey" FOREIGN KEY ("id_prestataire") REFERENCES "prestataires"("id_prestataire") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prestataire_fichiers" ADD CONSTRAINT "prestataire_fichiers_id_prestataire_fkey" FOREIGN KEY ("id_prestataire") REFERENCES "prestataires"("id_prestataire") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campagnes" ADD CONSTRAINT "campagnes_id_campagne_parent_fkey" FOREIGN KEY ("id_campagne_parent") REFERENCES "campagnes"("id_campagne") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campagnes" ADD CONSTRAINT "campagnes_id_client_fkey" FOREIGN KEY ("id_client") REFERENCES "clients"("id_client") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campagnes" ADD CONSTRAINT "campagnes_id_gestionnaire_fkey" FOREIGN KEY ("id_gestionnaire") REFERENCES "users"("id_user") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campagnes" ADD CONSTRAINT "campagnes_id_lieu_fkey" FOREIGN KEY ("id_lieu") REFERENCES "lieux"("id_lieu") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campagnes" ADD CONSTRAINT "campagnes_id_service_fkey" FOREIGN KEY ("id_service") REFERENCES "services"("id_service") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campagnes" ADD CONSTRAINT "campagnes_id_superviseur_fkey" FOREIGN KEY ("id_superviseur") REFERENCES "users"("id_user") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prestataires_campagne" ADD CONSTRAINT "prestataires_campagne_id_campagne_fkey" FOREIGN KEY ("id_campagne") REFERENCES "campagnes"("id_campagne") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prestataires_campagne" ADD CONSTRAINT "prestataires_campagne_id_prestataire_fkey" FOREIGN KEY ("id_prestataire") REFERENCES "prestataires"("id_prestataire") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prestataire_campagne_equipements" ADD CONSTRAINT "prestataire_campagne_equipements_id_campagne_id_prestatair_fkey" FOREIGN KEY ("id_campagne", "id_prestataire") REFERENCES "prestataires_campagne"("id_campagne", "id_prestataire") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paiements_prestataire" ADD CONSTRAINT "paiements_prestataire_id_campagne_id_prestataire_fkey" FOREIGN KEY ("id_campagne", "id_prestataire") REFERENCES "prestataires_campagne"("id_campagne", "id_prestataire") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_id_paiement_fkey" FOREIGN KEY ("id_paiement") REFERENCES "paiements_prestataire"("id_paiement") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "materiels_case" ADD CONSTRAINT "materiels_case_id_campagne_fkey" FOREIGN KEY ("id_campagne") REFERENCES "campagnes"("id_campagne") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "materiels_case" ADD CONSTRAINT "materiels_case_id_prestataire_fkey" FOREIGN KEY ("id_prestataire") REFERENCES "prestataires"("id_prestataire") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "materiels_case" ADD CONSTRAINT "materiels_case_id_materiel_service_fkey" FOREIGN KEY ("id_materiel_service") REFERENCES "materiels_service"("id_materiel_service") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "materiels_service" ADD CONSTRAINT "materiels_service_id_service_fkey" FOREIGN KEY ("id_service") REFERENCES "services"("id_service") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fichiers_campagne" ADD CONSTRAINT "fichiers_campagne_id_campagne_fkey" FOREIGN KEY ("id_campagne") REFERENCES "campagnes"("id_campagne") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_id_prestataire_fkey" FOREIGN KEY ("id_prestataire") REFERENCES "prestataires"("id_prestataire") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_id_type_incident_fkey" FOREIGN KEY ("id_type_incident") REFERENCES "types_incident"("id_type_incident") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incident_photos" ADD CONSTRAINT "incident_photos_id_incident_fkey" FOREIGN KEY ("id_incident") REFERENCES "incidents"("id_incident") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id_user") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appels" ADD CONSTRAINT "appels_id_prestataire_fkey" FOREIGN KEY ("id_prestataire") REFERENCES "prestataires"("id_prestataire") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appels" ADD CONSTRAINT "appels_id_utilisateur_fkey" FOREIGN KEY ("id_utilisateur") REFERENCES "users"("id_user") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents_service" ADD CONSTRAINT "documents_service_id_createur_fkey" FOREIGN KEY ("id_createur") REFERENCES "users"("id_user") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents_service" ADD CONSTRAINT "documents_service_id_service_fkey" FOREIGN KEY ("id_service") REFERENCES "services"("id_service") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "photos_terrain" ADD CONSTRAINT "photos_terrain_id_auteur_fkey" FOREIGN KEY ("id_auteur") REFERENCES "users"("id_user") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "photos_terrain" ADD CONSTRAINT "photos_terrain_id_campagne_fkey" FOREIGN KEY ("id_campagne") REFERENCES "campagnes"("id_campagne") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dysfonctionnements" ADD CONSTRAINT "dysfonctionnements_id_createur_fkey" FOREIGN KEY ("id_createur") REFERENCES "users"("id_user") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dysfonctionnements" ADD CONSTRAINT "dysfonctionnements_id_modificateur_fkey" FOREIGN KEY ("id_modificateur") REFERENCES "users"("id_user") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dysfonctionnements" ADD CONSTRAINT "dysfonctionnements_id_service_fkey" FOREIGN KEY ("id_service") REFERENCES "services"("id_service") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "champs_rapport" ADD CONSTRAINT "champs_rapport_id_service_fkey" FOREIGN KEY ("id_service") REFERENCES "services"("id_service") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "champs_prestataire" ADD CONSTRAINT "champs_prestataire_id_service_fkey" FOREIGN KEY ("id_service") REFERENCES "services"("id_service") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rapport_journalier_arrets" ADD CONSTRAINT "rapport_journalier_arrets_id_rapport_journalier_fkey" FOREIGN KEY ("id_rapport_journalier") REFERENCES "rapports_journaliers"("id_rapport_journalier") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rapport_journalier_arrets" ADD CONSTRAINT "rapport_journalier_arrets_id_lieu_fkey" FOREIGN KEY ("id_lieu") REFERENCES "lieux"("id_lieu") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rapports_journaliers" ADD CONSTRAINT "rapports_journaliers_id_auteur_fkey" FOREIGN KEY ("id_auteur") REFERENCES "users"("id_user") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rapports_journaliers" ADD CONSTRAINT "rapports_journaliers_id_campagne_fkey" FOREIGN KEY ("id_campagne") REFERENCES "campagnes"("id_campagne") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rapport_journalier_itineraire_lieux" ADD CONSTRAINT "rapport_journalier_itineraire_lieux_id_rapport_journalier_fkey" FOREIGN KEY ("id_rapport_journalier") REFERENCES "rapports_journaliers"("id_rapport_journalier") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rapport_journalier_itineraire_lieux" ADD CONSTRAINT "rapport_journalier_itineraire_lieux_id_lieu_fkey" FOREIGN KEY ("id_lieu") REFERENCES "lieux"("id_lieu") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "videos" ADD CONSTRAINT "videos_id_rapport_journalier_fkey" FOREIGN KEY ("id_rapport_journalier") REFERENCES "rapports_journaliers"("id_rapport_journalier") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "videos" ADD CONSTRAINT "videos_id_arret_fkey" FOREIGN KEY ("id_arret") REFERENCES "rapport_journalier_arrets"("id_arret") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "videos" ADD CONSTRAINT "videos_id_campagne_fkey" FOREIGN KEY ("id_campagne") REFERENCES "campagnes"("id_campagne") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "videos" ADD CONSTRAINT "videos_id_lieu_fkey" FOREIGN KEY ("id_lieu") REFERENCES "lieux"("id_lieu") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analyses_video" ADD CONSTRAINT "analyses_video_id_video_fkey" FOREIGN KEY ("id_video") REFERENCES "videos"("id_video") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "statistiques_video" ADD CONSTRAINT "statistiques_video_id_analyse_fkey" FOREIGN KEY ("id_analyse") REFERENCES "analyses_video"("id_analyse") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comptages_video" ADD CONSTRAINT "comptages_video_id_analyse_fkey" FOREIGN KEY ("id_analyse") REFERENCES "analyses_video"("id_analyse") ON DELETE CASCADE ON UPDATE CASCADE;

