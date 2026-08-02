# Historique des modifications — CampTrack

Journal des modifications apportées au projet : corrections, nouvelles fonctionnalités, incidents et
leur résolution. Classé du plus récent au plus ancien. Chaque entrée doit garder trace du **pourquoi**,
pas seulement du quoi (le code/git donne déjà le quoi).

---
## 2026-08-03 — Versionnage du projet : v1.0.0

**Pourquoi :** demande utilisateur — donner au projet un numéro de version officiel (première version
stable) et l'afficher dans l'application (sidebar) à partir d'une source unique, plutôt qu'une valeur
codée en dur, pour que la version affichée reste toujours synchronisée avec `package.json`.

**Ce qui a changé :**
- `package.json` : `version` passe de `0.1.0` à `1.0.0`.
- `next.config.ts` : importe `package.json` et expose `env.NEXT_PUBLIC_APP_VERSION = packageJson.version`
  (variable publique Next.js, disponible côté client).
- `lib/version.ts` (nouveau) : exporte `APP_VERSION` (lit `process.env.NEXT_PUBLIC_APP_VERSION`, avec
  repli `"0.0.0"`) — point d'entrée unique pour accéder à la version dans le code applicatif.
- `components/app-sidebar.tsx` : affiche `CampTrack v{APP_VERSION}` (ou juste `v{APP_VERSION}` en mode
  réduit) en bas de la sidebar, sous le menu.
- `README.md` : ajout de la version en tête de fichier avec explication de son origine (`package.json` →
  `next.config.ts` → `lib/version.ts`).
- **Pour publier une nouvelle version** : changer uniquement `version` dans `package.json`, rien d'autre
  à toucher côté code — la sidebar et le README (si mis à jour manuellement) suivent automatiquement.

## 2026-07-28 — Calendrier des campagnes : survol et dialogue au clic

**Pourquoi :** demande utilisateur — rendre le calendrier annuel plus interactif (retour visuel au survol,
détail au clic) plutôt que la simple info-bulle native du navigateur.

**Ce qui a changé :**
- `CampagnesCalendarYear.tsx` : les jours marqués (début/fin de campagne) réagissent désormais au survol
  (léger agrandissement, fond teinté couleur marque) ; les jours sans campagne restent neutres, non
  cliquables. Un clic sur un jour marqué ouvre une boîte de dialogue (`components/ui/dialog.tsx`, déjà
  présent dans le projet) affichant la date en toutes lettres puis deux groupes de badges cliquables :
  badges verts « Début · Nom » et badges roses (`#d61353`) « Fin · Nom », chacun un `Link` vers la fiche
  détail de la campagne (`/dashboard/campagnes/{id}`). Remplace l'ancienne info-bulle native (`title`).
- Cache de types Next.js (`.next/dev/types`) trouvé corrompu pendant la vérification (fichiers générés
  partiellement écrits) — supprimé pour forcer la régénération ; sans lien avec ce changement (même
  réflexe que le cache CSS Turbopack documenté plus haut).

## 2026-07-28 — Calendrier annuel des campagnes sur le tableau de bord

**Pourquoi :** demande utilisateur — visualiser en un coup d'œil, comme dans un CRM classique, quand
commencent et finissent les campagnes sur l'année (jours de semaine et week-ends compris), en bas du
tableau de bord.

**Ce qui a changé :**
- Nouvelle route `GET /api/campagnes/calendrier?year=YYYY` (`app/api/campagnes/calendrier/route.ts`) :
  retourne les campagnes dont `date_debut` OU `date_fin` tombe dans l'année demandée (champs minimaux :
  id, nom, dates, statut). Protégée par `ROLES.campagnes.lecture` (couvre tous les rôles ayant accès aux
  stats du dashboard).
- Nouveau composant `components/dashboard/CampagnesCalendarYear.tsx` : grille de 12 mini-calendriers
  mensuels (semaine commençant le lundi, week-ends légèrement teintés), navigation année précédente/
  suivante, point vert = début de campagne, point rose (`#d61353`) = fin de campagne sur chaque jour
  concerné (info-bulle native au survol listant les campagnes), jour courant entouré. Basé sur
  `date-fns` (déjà une dépendance du projet, pas de nouvelle librairie de calendrier ajoutée).
- Ajouté en bas de `app/(dashboard)/dashboard/page.tsx`, sous le bloc statistiques existant.

## 2026-07-28 — Colonne plaque prestataire, padding formulaire édition

**Pourquoi :** demande utilisateur — la colonne "Véhicule" de la liste prestataires (modèle) était moins
utile au quotidien que la plaque d'immatriculation ; par ailleurs le formulaire de modification d'un
prestataire n'avait aucun padding, tout le contenu touchait les bords de la modale.

**Ce qui a changé :**
- `PrestataireTable.tsx` : colonne "Véhicule" → "Plaque", affiche directement `p.plaque` (attribut déjà
  présent sur le modèle `Prestataire` dans `prisma/schema.prisma`, aucun changement de schéma requis).
- `EditPrestataire.tsx` : ajout de `p-6` sur le conteneur de la modale (aucun padding n'était défini) ;
  suppression de `overflow-hidden` qui entrait en conflit avec `overflow-y-auto` sur le même élément.

## 2026-07-28 — Filtres campagnes/prestataires, rapport global PDF, fix build Prisma

**Pourquoi :** améliorer l'ergonomie des listes (moins de scroll, filtrage rapide par service) et
refondre l'affichage du rapport global de campagne (`RapportFinalPDF`) pour un document plus lisible et
personnalisable envoyé au client.

**Ce qui a changé :**
- `CampagneTreeTable.tsx` : pagination réduite (6 pour "Récents", 5 pour "Tout") pour limiter le scroll ;
  bandeau de filtre rapide (Récents/Tout/services) avec flèches de défilement et scrollbar masquée
  (classe `.scrollbar-hide` ajoutée dans `app/globals.css`) ; services triés par nombre de campagnes
  décroissant. Le cache de build Turbopack (`.next`) avait gardé l'ancien CSS compilé malgré un
  redémarrage du serveur — supprimé pour forcer la recompilation (à refaire si un changement CSS global
  ne semble jamais pris en compte).
- `PrestataireTable.tsx` : même bandeau de filtre rapide (Récents/Tout/services), repris à l'identique de
  `CampagneTreeTable.tsx` ; services triés par nombre de prestataires décroissant. Le tri alphabétique
  croissant par nom était déjà géré côté API (`orderBy: { nom: "asc" }` dans
  `app/api/prestataires/route.ts`), aucun changement nécessaire côté backend.
- `AddAppelModal.tsx` : remplacement du `<select>` prestataire par `components/ui/searchable-select.tsx`
  (déjà utilisé dans `AddPaiementTiersModal.tsx`) pour rechercher facilement un prestataire.
- `RapportFinalPDF.tsx` (rapport global de campagne, `@react-pdf/renderer`) :
  - Couverture : service affiché en carte dédiée ; période = date de début réelle de la campagne → date
    du **dernier rapport journalier** soumis (et non `campagne.date_fin`, pas toujours représentative).
  - Page "Synthèse" : stat "Rapports" retirée, "Arrêts" renommé "Stationnements" (libellé seulement) ;
    toutes les valeurs colorées selon `accentColor` (plus seulement la première) ; icônes SVG natives
    react-pdf (calendrier/horloge/épingle/appareil photo/tag) ; champs personnalisés du service intégrés
    dans la même grille de cartes, centrée sur la page.
  - Page par jour : une page dédiée par jour ("Jour N") avec carte claire (bandeau supérieur coloré
    dynamique + corps blanc, distincte du style de la page Synthèse), itinéraire en avant, stats en
    cartes avec icônes (Durée/Arrêts/Photos/champs personnalisés — labels résolus via `data.champs`, pas
    les clés brutes). Nouveau helper `hexToRgb` exporté depuis `lib/pdf-color.ts` + `tint()` local pour
    des teintes dynamiques (icônes, fonds) dérivées de la couleur choisie.
  - Pages photos : une page par **lieu de stationnement** (pas de mélange entre lieux), max 4 photos par
    page en grille 2×2 centrée, sans légende sous chaque image (nom du lieu affiché une fois en haut,
    titre de page `JOUR N - <itinéraire>`). Cause des pages vides observées : la grille (2×220pt + gaps)
    dépassait de quelques points la hauteur disponible de la page → react-pdf poussait tout le bloc sur
    la page suivante plutôt que de le couper, laissant une page avec titre mais sans image. Corrigé en
    réduisant les tailles/espacements (marge de sécurité) et en ajoutant `wrap={false}` sur la grille.
- **Build cassé** (`pnpm build`) : erreur TypeScript `'utilisateur' does not exist in type AppelInclude`
  alors que le schéma Prisma définit bien cette relation sur `Appel` — client Prisma généré
  désynchronisé du schéma. Résolu par `npx prisma generate`. **Réflexe à avoir** si une erreur de type
  Prisma apparaît alors que le schéma semble correct : régénérer le client avant de chercher plus loin.

## 2026-07-27 — Identification de l'auteur d'un appel

**Pourquoi :** demande utilisateur — pouvoir identifier qui a passé/reçu chaque appel enregistré dans la
plateforme, pour la traçabilité et le suivi des équipes.

**Ce qui a changé :**
- Nouveau champ `Appel.id_utilisateur` (String, nullable, FK vers `User` avec `onDelete: SetNull`), ajouté
  en base via SQL ciblé (`prisma/migrations/add_id_utilisateur_to_appels.sql`, colonne + contrainte FK,
  `prisma db execute`).
- `POST /api/appels` : l'auteur est désormais capturé automatiquement à partir de l'utilisateur authentifié
  (`authResult.user.id_user`) — pas de saisie manuelle, pas de champ modifiable côté formulaire.
- `GET /api/appels`, `GET /api/appels/[id]`, `PATCH /api/appels/[id]` : relation `utilisateur` (id, nom,
  prenom, type_user) incluse dans les réponses ; la modification d'un appel ne change jamais son auteur
  d'origine.
- Colonne "Passé par" ajoutée dans `AppelTable.tsx` (recherche étendue au nom de l'auteur) et bloc "Passé
  par" dans `DetailAppel.tsx`.
- **Backfill rétroactif** : `scripts/backfill-appel-utilisateur.ts` (dry-run par défaut, `--apply` pour
  écrire). Les 84 appels déjà enregistrés (sans auteur, créés avant cette fonctionnalité) ont été rattachés
  au compte superviseur `superviseur@reseaupub.com` (Ornella AKOTOGNON), seul compte SUPERVISEUR_CAMPAGNE
  non-test au moment de l'exécution. Exécuté le 2026-07-27 sans erreur.

## 2026-07-27 — Redeploy 
redeployement de l'app
## 2026-07-20 — Numéro de campagne auto-généré (style proforma)

**Pourquoi :** comme pour les proformas de l'autre app (`RP-PRO-{année}/{séquence}`), besoin de savoir en
un coup d'œil combien de campagnes ont été créées sur une période, via un numéro de référence unique et
lisible — généré automatiquement, jamais modifiable.

**Ce qui a changé :**
- Nouveau champ `Campagne.numero_campagne` (String, nullable, `@unique`), ajouté en base via SQL ciblé
  (`prisma/migrations/add_numero_campagne_to_campagne.sql`, colonne + index unique, `prisma db execute`).
- Format : campagne mère (`id_campagne_parent` null) → `RP-CAMP-{année 4 chiffres}-{séquence 4 chiffres}`,
  remise à `0001` chaque 1er janvier (ex. `RP-CAMP-2026-0001`). Renouvellement → numéro de la racine +
  `-R{n}` où `n` est la position chronologique du renouvellement pour cette racine (ex.
  `RP-CAMP-2026-0001-R1`, puis `-R2`), peu importe la profondeur de la chaîne de renouvellements.
- Nouveau `lib/business/numeroCampagne.ts` (`genererNumeroMere`, `genererNumeroRenouvellement`) — accepte
  un client Prisma générique pour fonctionner à l'intérieur d'une transaction.
- `app/api/campagnes/route.ts` (POST) : création désormais enveloppée dans un `prisma.$transaction` (elle
  ne l'était pas avant) pour limiter le risque de course sur la séquence annuelle.
- `lib/business/renewal.ts` (`renewCampaign`) : génère le numéro de renouvellement dans la transaction déjà
  existante, à partir du `numero_campagne` de la campagne d'origine ; si celle-ci n'en a pas (campagne pas
  encore backfillée), le renouvellement reste sans numéro plutôt que de planter.
- `numero_campagne` ajouté aux `select` de lecture (`GET`/`PUT` détail, liste, `tree`) et affiché dans
  `CampagneTable.tsx`, `DetailCampagne.tsx`, `CampagneTreeTable.tsx`.
- **Backfill rétroactif** : `scripts/backfill-numero-campagne.ts` (`pnpm backfill:numero-campagne`, dry-run
  par défaut, `--apply` pour écrire). Attribue les numéros aux 26 campagnes existantes (19 mères, 7
  renouvellements) en respectant l'ordre chronologique par racine, sans jamais toucher un numéro déjà
  attribué en live (gère le cas où de nouvelles campagnes auraient été créées via l'app entre le
  déploiement du code et l'exécution du backfill, pour éviter toute collision sur la contrainte `@unique`).
  Exécuté le 2026-07-20 sans erreur.
- `app/api/integration/campagnes/route.ts` (endpoint reverse pour l'app proforma) : `numero_campagne`
  ajouté au `select` et exposé en `numero` dans la réponse, pour que l'app proforma affiche le numéro de
  campagne en plus du nom.

## 2026-07-15 — Intégration app Proforma : lier une campagne à une proforma existante

**Pourquoi :** une app externe ("app proforma") expose désormais une API serveur-à-serveur
(`Authorization: Bearer <clé>`) pour ses factures proforma. Besoin de pouvoir, côté campagnes,
rechercher et lier une proforma existante à une campagne (création et modification).

**Ce qui a changé :**
- Nouveau champ `Campagne.id_proforma` (String, nullable) — simple référence externe, pas de relation
  Prisma possible (la proforma vit dans la base de l'autre app). Ajouté en base via SQL ciblé
  (`prisma/migrations/add_id_proforma_to_campagne.sql`, `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`,
  `prisma db execute`) plutôt qu'un `db push`/`migrate dev` complet — même précaution que pour les
  ajouts précédents sur cette base partagée.
- Nouveau client serveur `lib/integrations/proformaClient.ts` : `PROFORMA_API_URL`/`PROFORMA_API_KEY`
  (jamais exposées au navigateur). L'API de l'autre app ne filtre que sur **un seul statut à la fois**
  (paramètre `statut`, retombe sur `Valider` si absent/invalide) — `listProformasDisponibles()`
  interroge donc en parallèle les 3 statuts utilisables (`Valider`, `Payer`, `Solde`) et fusionne les
  résultats ; `Brouillon`, `Envoyer`, `Archiver`, `Annuler` sont exclus.
- Nouvelles routes proxy `app/api/proformas/route.ts` (liste) et `[id]/route.ts` (détail) — protégées par
  l'auth JWT interne habituelle de camptrack (`requireRoles`, pas Clerk — camptrack a son propre système
  d'auth JWT), pour que le navigateur n'ait jamais besoin de la clé d'intégration.
- `app/api/campagnes/route.ts` (POST) et `[id]/route.ts` (PUT) : vérifient que la proforma référencée
  existe réellement (appel à l'app proforma) avant de créer/modifier la campagne.
- `components/campagnes/AddCampagne.tsx` / `EditCampagne.tsx` : select "Proforma liée (optionnel)" avec
  champ de recherche intégré (filtre numéro + nom client, `stopPropagation` sur le clavier pour ne pas
  perdre la saisie dans le popover Radix Select) ; affiche uniquement `numéro — client`, sans montant.
- `components/campagnes/DetailCampagne.tsx` : affiche le **numéro** de la proforma liée (fetch de
  `/api/proformas/[id]` une fois la campagne chargée, repli sur l'id brut si l'app proforma est
  injoignable) plutôt que l'id technique.
- **Sens inverse (proforma → campagnes) :** l'app proforma a aussi besoin de savoir quelles campagnes
  référencent une proforma donnée (une proforma peut être liée à plusieurs campagnes ; une campagne n'a
  qu'une seule proforma — déjà garanti par le simple champ `id_proforma`, pas de relation many-to-many à
  gérer). Nouveau `lib/integrationAuth.ts` (`verifyIntegrationKey`, même pattern timing-safe que
  `CRON_SECRET` dans `campagnes/cron/route.ts`) + nouvelle route `GET
  /api/integration/campagnes?id_proforma=xxx` (clé dédiée `CAMPTRACK_INTEGRATION_API_KEY`, différente de
  `PROFORMA_API_KEY` pour pouvoir révoquer chaque sens indépendamment). Retourne les campagnes liées
  (id, nom, statut, dates) — l'appel côté app proforma reste à coder dans son propre repo.

## 2026-07-15 — Incident déploiement Docker : migration `baseline_current_schema` en échec (P3009)

**Pourquoi :** un coéquipier (branche `feature/gestion-rapport-campagne`) a introduit un historique de
migrations Prisma tracké (jusque-là le projet fonctionnait uniquement par `db push`), avec une migration
"baseline" de 712 lignes (`CREATE SCHEMA`/`CREATE TYPE`/`CREATE TABLE` pour tout le schéma). Déployée
telle quelle via `prisma migrate deploy` sur le conteneur Docker de prod (`rp-camptrack`), elle a essayé
de recréer des objets qui existaient déjà (base gérée jusque-là par `db push`) → `type "UserType" already
exists` (Postgres `42710`) dès la première instruction → migration marquée `failed` en base
(`_prisma_migrations`) → Prisma bloque tout nouveau déploiement (`P3009`), conteneur en boucle de restart.

**Diagnostic et résolution :**
- Lecture de `_prisma_migrations` via `psql` : `applied_steps_count = 0` pour la migration en échec —
  confirmé qu'aucune instruction n'avait réellement été exécutée, donc aucun risque à la résoudre.
- Résolution standard Prisma pour ce cas : `prisma migrate resolve --applied
  20260714131149_baseline_current_schema` (lancé via un conteneur jetable `docker run --entrypoint sh`
  sur le même réseau Docker, plutôt que d'`exec` dans le conteneur en crash-loop).
- **Leçon retenue :** une migration "baseline" censée représenter un schéma déjà existant ne doit jamais
  être laissée s'exécuter pour de vrai contre une base qui a déjà ce schéma — elle doit être marquée
  `--applied` avant le premier déploiement, jamais après coup en pleine panne.

**Near-miss lié :** en local, `pnpm prisma migrate dev` a été lancé avec un `.env` pointant sur la base de
**prod Supabase/Vercel** (pas de base de dev configurée) — la commande a proposé un `migrate reset`
(suppression complète du schéma) suite à un désaccord détecté entre `_prisma_migrations` et le dossier
local. Aucune donnée perdue (la commande n'a pas été confirmée), mais ça confirme la règle déjà notée le
2026-07-08 : ne jamais utiliser `migrate dev` (ni `db push`) sur ce projet sans une base de dev dédiée —
`migrate dev` est aussi dangereux que `db push` pour la même raison (resynchronisation complète), en pire
puisqu'il peut proposer un reset pur et simple.

## 2026-07-08 — Type de paiement RENOUVELLEMENT + affichage du type

**Pourquoi :** aucun moyen de distinguer visuellement, dans la liste des paiements, un paiement
d'installation classique d'un paiement généré pour une campagne de renouvellement (campagne avec
`id_campagne_parent`) — les deux étaient marqués `INSTALLATION`.

**Ce qui a changé :**
- Nouvelle valeur d'enum `TypePaiement.RENOUVELLEMENT`, ajoutée en base via SQL ciblé
  (`prisma/migrations/add_renouvellement_type_paiement.sql`, `ALTER TYPE ... ADD VALUE`).
- `app/api/materiels-cases/route.ts` (POST) et `[id]/route.ts` (PUT) : le type du paiement généré
  automatiquement est désormais `RENOUVELLEMENT` si `campagne.id_campagne_parent` existe, sinon
  `INSTALLATION`.
- `components/paiements/PaiementTable.tsx` : nouvelle colonne "Type" (badge coloré par type :
  installation/désinstallation/renouvellement/tiers), remplace le badge "TIERS" ponctuel qui n'existait
  que pour le type `AUTRE`.
- `components/paiements/AddPaiementTiersModal.tsx` : nouveau select "Type de paiement" — permet de
  créer manuellement un paiement de n'importe quel type (INSTALLATION/DESINSTALLATION/RENOUVELLEMENT/
  AUTRE), pas seulement "tiers" (AUTRE) comme avant.

## 2026-07-08 — Montant de désinstallation configurable + nettoyage schema.prisma cross-branche

**Pourquoi :** la confirmation de désinstallation (`confirmUninstallation`) générait un paiement
forfaitaire de 2000 FCFA codé en dur, peu importe le service ou le type de client — la même
généralisation que pour le paiement de base/pénalité était nécessaire.

**Ce qui a changé :**
- Nouveau champ `ConfigurationPaiement.montant_desinstallation` (défaut 0), ajouté à la base via SQL
  ciblé (`prisma/migrations/add_montant_desinstallation.sql`, `prisma db execute`) plutôt qu'un
  `db push` complet, pour ne pas resynchroniser tout le schéma.
- `lib/business/uninstallation.ts` (`confirmUninstallation`) : le montant vient désormais de
  `getConfigurationPaiement(id_service, type_client).montant_desinstallation` ; **bloque avec une
  erreur explicite** si aucune configuration n'existe, avant toute mutation (mode STANDARD
  uniquement — REASSIGNATION ne génère pas de paiement).
- Formulaires et table admin (`components/configurations-paiement/`) mis à jour avec le nouveau champ.

**Nettoyage schema.prisma / historique de migrations :** en marge de cette feature, un `prisma db pull`
avait mélangé dans `schema.prisma` le contenu de la branche `feature/gestion-rapport-campagne` (non
mergée). Le fichier a été restauré à son état propre (uniquement les modèles de cette branche +
`ConfigurationPaiement`) et les tables/enums correspondants ont été supprimés de la base partagée
(`prisma/migrations/drop_rapport_campagne_structure.sql`, vides — aucune perte de données réelle).
À cette occasion, un autre point a été découvert : l'historique de migrations trackées
(`prisma/migrations/2026*`) s'arrête au 2026-01-28 alors que ~8 tables et plusieurs enums ont été
ajoutés depuis via `db push` sans jamais être capturés en migration. **Un `prisma migrate deploy` sur
une base fraîche (ex. VPS) ne recréerait donc que l'état de janvier 2026, pas le schéma actuel** —
tant que cette migration de rattrapage n'est pas reconstruite (proprement, via l'outil de diff Prisma
avec une shadow database, pas à la main), il faut utiliser `prisma db push` pour déployer sur une base
neuve, pas `migrate deploy`.

## 2026-07-08 — Configuration des paiements prestataires par service + type de client

**Pourquoi :** le montant de base d'un paiement (5000/3000 FCFA) et le montant de pénalité en cas de
matériel en mauvais état (2000/1000 FCFA) étaient codés en dur et dupliqués dans plusieurs routes,
déterminés uniquement par le type de client — sans tenir compte du service de la campagne (règle
pensée à l'origine pour le service "Publicité Tricycle"). Besoin de généraliser et de rendre ces
montants configurables par service.

**Ce qui a changé :**
- Nouveau modèle Prisma `ConfigurationPaiement` (service + type_client → montant_base, montant_penalite),
  unique par (id_service, type_client).
- Nouveau helper `lib/services/paiementConfig.ts` (`getConfigurationPaiement`) : centralise le calcul,
  **bloque avec une erreur claire** si aucune configuration n'existe pour le service/type de client
  concerné (pas de paiement à 0 généré silencieusement).
- Routes mises à jour pour utiliser cette configuration au lieu des valeurs codées en dur :
  `app/api/materiels-cases/route.ts` (POST), `app/api/materiels-cases/[id]/route.ts` (PUT),
  `app/api/paiements/calculer/[id_campagne]/[id_prestataire]/route.ts` (GET, prévisualisation).
  `POST /api/paiements` (paiements "tiers"/AUTRE à montant manuel) n'a volontairement pas été touché.
- Nouvelles routes CRUD `app/api/configurations-paiement/` (admin uniquement) + nouvelle permission
  `configurations_paiement` dans `lib/permissions.ts`.
- Nouvelle page admin `/dashboard/configurations-paiement` (`components/configurations-paiement/`) +
  entrée sidebar "Config. paiements" (rôle ADMIN).
- Voir la section [Gestion des paiements prestataires](./README.md#gestion-des-paiements-prestataires)
  du README pour le détail du fonctionnement.

**Incident lié — base de données partagée entre branches :**
En ajoutant le modèle ci-dessus, un `npx prisma db push --accept-data-loss=false` a été exécuté par
erreur (le flag `=false` n'existe pas côté Prisma — un `--accept-data-loss` présent, peu importe sa
valeur, est traité comme accepté). La commande a synchronisé la base **partagée** sur le schéma de la
branche `fix/review_code`, ce qui a supprimé silencieusement 3 tables et 1 colonne
(`champs_rapport`, `rapports_journaliers`, `rapport_journalier_arrets`, `services.mode_rapport`)
appartenant à une fonctionnalité développée sur une **autre branche non fusionnée**
(`feature/gestion-rapport-campagne`), qui utilise la même base de données Supabase.
- La **structure** (tables, colonne, enums) a été restaurée via un script SQL ciblé exécuté avec
  `prisma db execute` (`prisma/migrations/restore_rapport_campagne_structure.sql`), sans modifier le
  schéma de la branche `fix/review_code`.
- Les **données** qui existaient dans ces tables avant la suppression (quelques lignes) sont
  définitivement perdues, sauf restauration via une sauvegarde/PITR Supabase (à vérifier séparément
  côté infrastructure).
- **Règle à respecter désormais :** ne jamais lancer `prisma db push`/`migrate` sur ce projet sans
  vérifier au préalable un éventuel drift de schéma entre branches (plusieurs branches de dev pointent
  vers la même base). Préférer une introspection en lecture seule (`prisma db pull --print`) puis, pour
  un ajout, un script SQL ciblé via `prisma db execute` plutôt qu'un `db push` qui resynchronise tout le
  schéma.

## 2026-07-08 — Recherche prestataire/campagne dans la modale de paiement tiers

**Pourquoi :** dans `AddPaiementTiersModal`, les listes déroulantes de campagnes et de prestataires
(jusqu'à ~200 éléments) étaient de simples `<select>` HTML, rendant la recherche d'un élément précis
difficile.

**Ce qui a changé :**
- Nouveau composant réutilisable `components/ui/searchable-select.tsx` : liste déroulante avec champ de
  recherche filtrant en direct sur le libellé.
- Intégré dans `components/paiements/AddPaiementTiersModal.tsx` pour les champs Campagne et Prestataire.
- La liste des prestataires proposés pour une campagne exclut désormais ceux ayant déjà un paiement
  généré (peu importe son statut) pour cette affectation — seuls les prestataires sans paiement encore
  généré apparaissent, pour éviter les doublons de paiement.

## 2026-05-15 — Audit qualité et sécurité (16 corrections)

**Pourquoi :** audit complet commandé pour fiabiliser le calcul des paiements, corriger des race
conditions et durcir la sécurité avant mise en production.

**Corrections appliquées :**
1. Pénalités de paiement filtrées par prestataire (et non plus sur toute la campagne) —
   `app/api/paiements/route.ts`.
2. Doublon du champ `contrat_valide` supprimé dans `EditPrestataire.tsx`.
3. Instance `PrismaClient` dupliquée → import centralisé depuis `lib/prisma` dans
   `notificationService.ts`.
4. `date_fin` d'un prestataire alignée sur `date_fin` de la campagne (et non `now() + durée`) dans
   `renewal.ts` et `campagnes/[id]/prestataires/route.ts`.
5. `autoTermination` rendue atomique (transaction unique) dans `campaignAutoTermination.ts`.
6. Index DB ajoutés : `Campagne(status, date_fin)`, `PrestataireCampagne(status, date_fin)`,
   `PaiementPrestataire(statut)`.
7. Race condition sur l'affectation de prestataires : vérifications déplacées à l'intérieur de la
   transaction — `campagnes/[id]/prestataires/route.ts`.
8. Profil utilisateur vidé après un refresh → nouvelle route `/api/auth/me`, `AuthContext` mis à jour.
9. `parseInt` renvoyant `NaN` sur des query params invalides → helper `parsePagination()` dans
   `errorHandler.ts`, appliqué sur 9+ routes.
10. Contrainte `date_fin > date_debut` (Joi `.greater()` au lieu de `.min()`) —
    `campagneSchemas.ts`.
11. `JSON.parse` déjà protégé (vérifié, inchangé).
12. Fuite mémoire `URL.createObjectURL` → cleanup dans un `useEffect` — `AddPrestataire.tsx`.
13. Whitelist stricte des types MIME (`jpeg`, `png`, `webp`, `gif`) sur 5 routes d'upload.
14. `console.log` de debug supprimés — `prestataires/route.ts`, `uninstallation.ts`.
15. `CRON_SECRET` comparé via `crypto.timingSafeEqual` (au lieu d'une comparaison directe) —
    `campagnes/cron/route.ts`.
16. Dépendances manquantes ajoutées dans le `useEffect` de debounce de `CampagneTable` et
    `PaiementTable`.

---

*Pour ajouter une entrée : date, une ligne "Pourquoi" (le contexte/besoin métier), puis la liste des
changements avec les fichiers clés touchés. Ne pas dupliquer ce que `git log`/`git blame` donnent déjà
(qui a changé quoi, quand) — se concentrer sur le contexte et les décisions qui ne sont pas évidentes à
la seule lecture du code.*
