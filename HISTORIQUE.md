# Historique des modifications — CampTrack

Journal des modifications apportées au projet : corrections, nouvelles fonctionnalités, incidents et
leur résolution. Classé du plus récent au plus ancien. Chaque entrée doit garder trace du **pourquoi**,
pas seulement du quoi (le code/git donne déjà le quoi).

---

## 2026-07-14 — Rattrapage de l'historique des migrations Prisma

**Pourquoi :** l'historique de migrations trackées s'arrêtait au 28 janvier alors que ~8 tables/enums
avaient été ajoutés depuis via `prisma db push` ou des scripts SQL posés directement dans
`prisma/migrations/` (non reconnus par Prisma, qui n'y voyait que 4 migrations). Un `prisma migrate
deploy` sur une base neuve (nouveau VPS, restauration, staging) n'aurait donc recréé que l'état de
janvier — risque documenté dans l'entrée du 2026-07-08 ci-dessous, non résolu jusqu'ici.

**Ce qui a changé :**
- Vérification préalable (`prisma migrate diff --from-url <DIRECT_URL> --to-schema-datamodel
  schema.prisma`) : diff vide, la base Supabase partagée et `schema.prisma` étaient déjà parfaitement
  synchronisés — seul l'historique de migrations était incomplet, pas la structure réelle.
- Les 4 anciennes migrations datées + les 4 scripts SQL en vrac ont été déplacés (pas supprimés) vers
  `prisma/migrations_archive/`, conservés pour référence mais ignorés par Prisma (qui ne scanne que
  `prisma/migrations/`).
- Nouvelle migration unique `prisma/migrations/20260714131149_baseline_current_schema/migration.sql`,
  générée directement depuis `schema.prisma` (`migrate diff --from-empty`, 29 tables + 19 enums) —
  représente l'état complet actuel du schéma. Marquée comme déjà appliquée sur la base partagée via
  `prisma migrate resolve --applied` (écriture uniquement dans la table interne `_prisma_migrations`,
  aucune donnée ni structure touchée).
- Vérifié après coup : `prisma migrate status` confirme un historique propre à 1 migration "up to
  date" ; `prisma migrate diff` reste vide (aucune dérive introduite) ; `tsc --noEmit` et `vitest run`
  restent au vert.
- **Non traité à cette occasion** (limitation pré-existante) : l'absence de *shadow database*
  utilisable avec le pooler Supabase rend `prisma migrate dev` toujours impraticable pour créer de
  nouvelles migrations — `db push` reste la méthode de travail au quotidien tant que ce point n'est
  pas adressé séparément.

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
