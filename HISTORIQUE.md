# Historique des modifications — CampTrack

Journal des modifications apportées au projet : corrections, nouvelles fonctionnalités, incidents et
leur résolution. Classé du plus récent au plus ancien. Chaque entrée doit garder trace du **pourquoi**,
pas seulement du quoi (le code/git donne déjà le quoi).

---
## 2026-12-30 — File d'attente hors ligne, et premier écran branché : les appels

**Pourquoi :** sans réseau, une saisie échouait et il fallait tout retaper. Cette file est la base commune des
prochaines saisies hors ligne (rapport journalier, incidents, dysfonctionnements).

- `lib/business/fileAttente.ts` : saisie gardée sur l'appareil (IndexedDB) si le serveur est injoignable ou trop lent
  (15 s), puis envoyée dans l'ordre. Une saisie refusée est conservée avec le motif du refus.
- `components/common/SynchroFile.tsx` : envoi au retour du réseau, puis toutes les 30 s, sur n'importe quel écran.
- Bandeau : nombre de saisies en attente ou refusées ; le bouton « Saisies » permet de réessayer ou de supprimer.
- Pas de doublon : l'identifiant créé sur l'appareil (`id_envoi`) devient `id_appel`. `POST /api/appels` confirme un
  appel déjà reçu au lieu de le recréer. Aucune migration.
- Une saisie n'est envoyée que par le compte qui l'a faite, vérifié avec `/api/auth/me` avant chaque envoi.
- Nouvel appel : la liste des prestataires (nom et prénom) est gardée pour pouvoir choisir sans réseau.

**Pour brancher un autre écran :** ajouter sa route à `ROUTES_DIFFERABLES`, faire reconnaître `id_envoi` par la route,
puis appeler `envoyerOuGarder`. Jamais pour les paiements, lots, affectations, désinstallations, annulations et rôles.

**Limites :** l'application doit être ouverte pour que les saisies partent. Le formulaire d'appel doit avoir été ouvert
une fois avec du réseau. Modifier ou supprimer un appel demande toujours le réseau.

## 2026-12-30 — Bandeau « Hors ligne » et photos en attente

**Pourquoi :** l'application s'ouvre maintenant sans réseau, mais rien ne disait que les listes pouvaient être
incomplètes, ni que des photos attendaient encore leur envoi.

- `components/common/BandeauHorsLigne.tsx`, en haut de chaque écran : « Hors ligne » (pas de réseau) ou « Serveur
  injoignable » (réseau présent, dernier appel sans réponse).
- Nombre de photos de Capture gardées sur l'appareil, affiché aussi avec du réseau : elles ne partent que si l'écran
  Capture est ouvert, d'où le lien « Envoyer ».

**Limite :** les vérifications du matériel à terminer ne sont pas comptées, elles ne partent jamais seules.

## 2026-12-30 — Ouvrir l'application sans connexion (service worker)

**Pourquoi :** sans réseau, l'application ne s'ouvrait pas du tout. Les photos gardées par Capture ne servaient que si
l'écran était déjà ouvert. Première étape du mode hors ligne.

- `public/sw.js` : garde les écrans visités, l'accueil et leur code. Rien de `/api` n'y passe (ni données, ni envois).
  Une page jamais ouverte affiche `public/hors-ligne.html`. Réseau trop lent (4 s) ou serveur en panne : page gardée.
- `components/providers/ServiceWorker.tsx` : l'installe, en production seulement (en dev, il est retiré).
- `lib/auth/profilHorsLigne.ts` : dernier profil confirmé par le serveur, valable 7 jours comme la session. Il ouvre
  les écrans, pas les données : le serveur contrôle toujours chaque appel.
- Déconnexion faite sans réseau : mémorisée, puis envoyée au serveur avant toute réouverture de session.

**Limites :** il faut avoir ouvert l'application une fois avec du réseau après la mise à jour. Les fiches (campagne,
prestataire…) ne s'ouvrent pas hors ligne, et les listes restent vides, sauf dans Capture.

**Pour le désactiver :** remplacer `public/sw.js` par un script qui appelle `self.registration.unregister()`. Supprimer
le fichier ne suffit pas.

## 2026-12-30 — Connexion et session pendant une coupure de réseau

**Pourquoi :** une coupure pendant le renouvellement de session (toutes les 15 min) déconnectait l'utilisateur, et la
page de connexion sans réseau affichait « Email ou mot de passe incorrect ».

- `AuthContext.tsx` : seul un refus du serveur (400, 401, 403) ferme la session. Coupure ou panne : l'action échoue
  avec un message, l'utilisateur reste connecté et garde ses droits.
- `ProtectedRoute.tsx` : page rechargée alors que le serveur est injoignable, écran « Connexion impossible » avec
  « Réessayer » et nouvel essai toutes les 5 s, au lieu d'un renvoi à la connexion.
- Connexion : « Pas de connexion internet » ou « Le serveur ne répond pas ».

**Limite :** si la coupure tombe pile entre le renouvellement et sa réponse et dure plus de 30 s, le serveur croit à
un vol de jeton et ferme la session (protection de `/api/auth/refresh`, non modifiée).

## 2026-12-30 — EquiTrack : délai maximum sur les appels

**Pourquoi :** sans délai, un EquiTrack qui ne répond pas bloquait l'ouverture des campagnes ayant du matériel en prêt.

- Statut d'un prêt : 5 s, puis la campagne s'ouvre avec le dernier statut connu.
- Liste des équipements et création d'un prêt : 15 s, puis un message. Pour la création, il demande de vérifier dans
  EquiTrack avant de réessayer : le prêt a pu y être enregistré sans que la réponse arrive.

**Limite :** tant qu'EquiTrack est en panne, chaque ouverture d'une campagne concernée attend ces 5 s.

## 2026-12-30 — Pages détail allégées : PDF, Excel et ZIP chargés au clic

**Pourquoi :** ouvrir une campagne, un prestataire ou un service téléchargeait environ 5 Mo de JavaScript, surtout
les images de couverture des PDF, même sans rien exporter. Très lent sur un téléphone.

| Page (compressé) | Avant | Après |
|---|---|---|
| Détail campagne | 5 262 Ko | 228 Ko |
| Détail prestataire | 5 048 Ko | 144 Ko |
| Détail service | 4 542 Ko | 117 Ko |
| Liste des campagnes | 643 Ko | 167 Ko |

- Boutons d'export : le code PDF, Excel ou ZIP est chargé au clic. Le contenu des fichiers ne change pas.
- `lib/service-cover.ts` : couverture par défaut affichée à l'écran depuis `public/images/covers/`, réduite par Next.js.
  `pdf-service-map.ts` est réservé aux PDF : l'importer dans un écran ramènerait les 4 Mo.

**Limite :** le premier export d'une visite attend le chargement de ce code, et demande du réseau.

## 2026-12-29 — Capture : retirer une photo terrain ratée avant « Terminer »

**Pourquoi :** une photo floue partait au bureau avec la série, qui devait la retirer à la main.

- Croix sur chaque miniature, avec confirmation ; toucher la photo l'ouvre en grand.
- `DELETE /api/captures/[id]` : seulement sa propre photo terrain, pas encore validée. Elle n'est pas supprimée :
  elle passe dans « Rejetées » au bureau, motif « Retirée par l'auteur ».

**Limites :** il faut du réseau ; pas de bouton pour remettre à traiter une photo rejetée.

## 2026-12-29 — Capture : vérification du matériel gardée jusqu'à son enregistrement

**Pourquoi :** photos, constats et description n'existaient que dans l'écran ouvert. Fermer l'écran, ou une coupure
suivie d'un rechargement, faisait tout perdre.

- `verificationGardee.ts` : vérification gardée sur le téléphone, par compte, campagne et prestataire. Elle apparaît
  dans « Vérifications à terminer » (Reprendre / Supprimer) à toutes les étapes.
- Jamais d'envoi automatique : « Valider » peut entraîner une pénalité, la personne le touche toujours elle-même.
- Refus 409 : effacée seulement si une vérification est bien enregistrée. Avant, un refus dû à un paiement déjà
  engagé faisait aussi perdre la photo.

**Limite :** la date enregistrée est celle de « Valider », pas celle de la photo.

## 2026-12-29 — Capture : listes gardées hors réseau et bouton « Réessayer »

**Pourquoi :** sans réseau, l'écran affichait « Aucun prestataire affecté à cette campagne », ce qui était faux, et
le superviseur ne pouvait plus photographier personne.

- `listesCapture.ts` : dernière liste des campagnes et des prestataires gardée sur le téléphone, par compte. Elle
  s'affiche avec sa date si le réseau ou le serveur ne répond pas, et se recharge au retour du réseau.
- Refus du serveur (droit retiré, campagne plus à soi) : liste effacée, jamais affichée.
- Sans liste gardée : message d'erreur et « Réessayer ».

**Limites :** l'application doit déjà être ouverte, et la liste avoir été affichée une fois avec du réseau.

## 2026-12-29 — Capture : plus de position GPS sur les photos de la galerie

**Pourquoi :** une photo choisie dans la galerie recevait la position du téléphone au moment du choix, pas celle
de la prise de vue. Le lieu proposé pouvait être faux, et cette position pouvait être retenue pour un nouveau lieu.

- `CapturePage.tsx` : position jointe seulement aux photos prises avec l'appareil photo. Une série venant
  uniquement de la galerie demande le lieu ; dans une série mixte, seules les photos prises sur place servent.
- Les photos déjà envoyées et les positions de lieux déjà enregistrées ne sont pas corrigées.

## 2026-12-28 — Superviseur aussi prestataire : un seul paiement (supervision + prestation)

**Pourquoi :** certains superviseurs participent aussi à la campagne comme prestataires. Ils ont un compte
utilisateur et une fiche prestataire, sans lien entre les deux : l'application créait deux paiements pour la
même personne. Il faut une seule facture et un seul règlement, sans rien lui retirer.

**Règle :** paiement unique = jours terminés × tarif journalier + (prestation du service − pénalités de matériel).
- Supervision seule : ses jours. Prestation seule : sa prestation. Rien ne change pour eux.
- Seulement pour les services « sans véhicule ».
- La prestation entre une seule fois, à la vérification du matériel, dans son paiement superviseur en attente
  (`montant_prestation`, `sanction_montant`). Payé en cours de campagne : la suite ne la reprend pas.
- Remplacé en cours de campagne : ses jours faits + sa prestation, dans le même paiement ; si ses jours sont
  déjà réglés, prestation payée à part.
- Un paiement réglé, facturé, dans un lot ou en cours de vérification n'est jamais modifié.

**Lien entre les deux fiches :** réglé une fois, à la main, et retirable. Il se règle dans la fiche prestataire
(« Cette personne est aussi le superviseur ») ou dans Utilisateurs (« … aussi le prestataire »). C'est le même
lien : `prestataires.id_utilisateur`, unique. Pas de rapprochement automatique par téléphone (choix de
l'utilisateur). Le lien ajouté ou retiré regroupe ou sépare les paiements en attente des campagnes non
terminées ; chaque changement est gardé dans l'audit. Il est retiré si le compte n'est plus superviseur, et
conservé lors d'une fusion de doublons.

**Code :** `prestationGroupee.ts` (où va la prestation), `cumulRoles.ts` (regrouper ou séparer), `lienSuperviseur.ts`
et `ficheSuperviseur.ts` (le lien), `montantSuperviseur` dans `paiementSuperviseur.ts` (le calcul).

**Écrans :** détail supervision / prestation / pénalités dans les paiements superviseur et leur règlement ; badge
« Superviseur » et mention « Prestation payée avec la supervision » dans la campagne ; « Aussi prestataire »
dans Utilisateurs.

**Migrations :** `20261228120000_cumul_superviseur_prestataire`, puis `20261228170000_prestation_groupee_superviseur`,
qui ajoute `montant_prestation` et retire la colonne `regime_paiement` créée par la première (idée abandonnée le
jour même : choisir un seul des deux montants).

**Bouton « Regrouper avec la supervision »** (onglet Paiements) : pour les paiements créés avant le lien, surtout
sur les campagnes terminées, que rien ne regroupe automatiquement. Visible seulement si les deux paiements sont en
attente et libres. Droit `paiements.ecriture`, gardé dans l'audit.

**Détail de la campagne (2026-12-29) :** après la vérification du matériel, la ligne de cette personne restait à
« — ». Elle affiche maintenant son paiement unique (supervision + prestation, pénalités, payé, date, reste), aussi
sur téléphone et dans les totaux (`resumerPaiementGroupe`). Payé en cours de campagne : les jours suivants
apparaissent dans le reste. Bouton « Désassigner » masqué, comme pour les autres.

**« Tout regrouper » (2026-12-29) :** pour les campagnes terminées, sans cliquer ligne par ligne. La fenêtre
s'ouvre seule après avoir relié une personne (Prestataires ou Utilisateurs) s'il y a quelque chose à montrer, et
par un bouton dans la fiche d'un prestataire relié. Elle liste les campagnes et montants, et celles qu'on ne peut
pas regrouper avec la raison ; rien ne change sans confirmation. `regroupementPrestataire.ts` (la liste),
`ToutRegrouperModal.tsx` (un appel par campagne : un échec n'arrête pas les autres).

**Limites :** campagnes déjà terminées regroupées seulement avec ces boutons.

## 2026-12-28 — Création d'un prestataire : erreur P2028 avec une base lente

**Pourquoi :** toutes les vérifications (services, doublons, plaque) se faisaient dans une transaction limitée à
5 secondes. Avec une connexion lente à Supabase, elle expirait et rien n'était enregistré (« Erreur interne »).

- Vérifications faites avant la transaction, qui ne contient plus que le numéro suivant et la création (30 s au plus).

## 2026-12-28 — Notification au superviseur quand sa campagne est terminée

**Pourquoi :** le superviseur était prévenu avant la fin d'une campagne, jamais quand elle passait à « Terminée ».

- Nouveau type `CAMPAGNE_TERMINEE` ; `lib/business/notificationFinCampagne.ts` prévient le superviseur, sinon
  le gestionnaire, sinon les responsables des campagnes, avec un lien vers la campagne.
- Envoyée par les trois chemins de clôture : automatique, changement de statut, fenêtre « Modifier ».
- Clôture automatique : seules les campagnes réellement clôturées par l'exécution en cours sont notifiées
  (pas de doublon si deux exécutions se croisent).
- Un échec d'envoi est journalisé et ne bloque jamais la clôture.
- Pas de notification pour les campagnes déjà terminées, ni pour une campagne saisie après coup dans
  « Désinstallation » (créée directement terminée).
- Migration `20261228110000_notification_campagne_terminee` (ajout d'une valeur, aucune donnée modifiée).

## 2026-12-28 — Optimisations : listes complètes, photos gardées hors réseau, pagination, index

**Listes incomplètes (O-5).** Les écrans demandaient jusqu'à 500 clients, lieux, services ou campagnes, mais
les API plafonnent à 200 (et certains écrans à 100 services) : les suivants manquaient sans message.
- `lib/utils/toutesLesPages.ts` lit toutes les pages ; branché sur les listes de choix concernées. Une page
  refusée donne une liste vide, jamais une liste incomplète.
- Tri des quatre API complété par l'identifiant : ordre stable d'une page à l'autre.
- `GET /api/clients/[id]/campagnes/statistiques` : le total des affectations respecte maintenant le
  périmètre du superviseur (il comptait toutes les campagnes du client).

**Photos perdues sans réseau (O-4), écran Capture.** Une photo non envoyée était perdue en quittant l'écran.
- `lib/business/envoiCapture.ts` : photo gardée sur le téléphone (IndexedDB) avant l'envoi, puis renvoyée
  seule au retour du réseau, au retour sur l'écran, ou toutes les 30 s, écran Capture ouvert. Seul le compte
  qui l'a prise la renvoie.
- Le téléphone donne un identifiant à la photo (`id_envoi`, repris comme `id_capture`) : si la réponse
  s'est perdue, le renvoi est reconnu, sans doublon ni nouvel envoi Cloudinary. Pas de migration.
- Position GPS figée à la prise (avant : position au moment de l'envoi).
- Refus définitif (400, 403, 404, 413) : pas de nouvel essai seul ; « Réessayer » ou « Supprimer ».
- **Limites :** l'application ne s'ouvre pas sans réseau (pas de service worker) ; la vérification du
  matériel et les autres formulaires ne sont pas couverts.

**Pagination (O-6).** Appels et incidents : une page à la fois, recherche faite par le serveur sur tous les
enregistrements, mot par mot. Sans `page`, les API renvoient toujours le tableau complet. Arbre des
campagnes inchangé : son tri dépend de tous les renouvellements, et il ne renvoie déjà qu'une page.

**Index (O-7).** Migration `20261228105550_index_cles_etrangeres` : 15 index, aucune donnée modifiée.

**Reste :** montants en `Decimal` (O-2, sauvegarde de la base d'abord), découpage de DetailCampagne (O-8),
sauvegarde avant déploiement (O-1, mise de côté).

## 2026-12-28 — Statistiques des campagnes : plus de cache partagé

**Pourquoi :** `GET /api/campagnes/statistiques` et `GET /api/clients/[id]/campagnes/statistiques`
renvoient des chiffres propres à l'utilisateur connecté (un superviseur ne voit que ses campagnes), mais
leur en-tête autorisait un cache public de 5 minutes. Un cache placé devant l'application aurait pu
servir les chiffres d'une personne à une autre. Aucune fuite constatée : correction préventive.

- En-tête `Cache-Control: private, no-store` sur les deux routes ; droits et calculs inchangés.
- Documentation de l'API mise en accord ; un test par route.
- Pas de migration, aucun changement visible à l'écran.

## 2026-12-24 — Nouvelle campagne : service, durée, quantité et prestataires repris de la proforma

**Pourquoi :** choisir la proforma doit pré-remplir tout ce qui peut l'être, comme la fenêtre de validation de Proforma. Quand la proforma prévoit plusieurs campagnes (un service avec deux durées, ou plusieurs services), l'utilisateur choisit laquelle créer.

**Quoi :**
- Proforma envoie, avec chaque proforma de la liste, ses `campagnesProposees` : une par service et par durée, avec nom, quantité, prestataires, type, durée, dates et la clé de son envoi automatique.
- `lib/business/propositionsProforma.ts` (nouveau) :
  - `marquerPropositionsExistantes` marque celles déjà créées (avec leur numéro) ou déjà « À planifier » ;
  - `cleCoherente` vérifie qu'une clé correspond bien à la proforma et au service.
- `GET /api/proformas` : renvoie ces marques.
- Fenêtre « Nouvelle campagne » (`components/campagnes/AddCampagne.tsx`) :
  - la proforma est maintenant en tête du formulaire (à choisir en premier) ;
  - une seule campagne proposée : service, nom, type, quantité, prestataires, durée et dates se remplissent ;
  - plusieurs : liste « Cette proforma prévoit N campagnes : laquelle créer ? ». Celles qui existent déjà sont grisées (« déjà créée (numéro) » ou « déjà dans « À planifier » »). S'il n'en reste qu'une libre, elle est prise d'office ;
  - un champ changé à la main n'est jamais écrasé ;
  - le client reste repris comme avant.
- `POST /api/campagnes` + `campagneCreateSchema` : `cle_integration` facultative.
  - La clé est gardée si elle correspond à la proforma et au service choisis : un envoi automatique de Proforma pour cette campagne la met à jour au lieu d'en créer une seconde.
  - Campagne déjà créée ou en attente « À planifier » : refus 409 avec un message clair.
- Tests : `lib/business/propositionsProforma.test.ts` (3 tests), `lib/validation/campagneSchemas.test.ts` (+1 test).
- Pas de migration.

**Remarques :**
- Proforma doit être mis à jour pour que les campagnes proposées arrivent. Sinon, l'ancien comportement reste : nom et service seul repris.
- Le lieu et le superviseur restent à choisir dans CampTrack.

---
## 2026-12-24 — Nouvelle campagne : champ « Durée prévue » (jours, semaines, mois)

**Pourquoi :** la durée prévue existait sur les campagnes envoyées par Proforma et dans « Modifier », mais pas à l'ajout d'une campagne dans CampTrack.

**Quoi :**
- Fenêtre « Nouvelle campagne » (`components/campagnes/AddCampagne.tsx`) : champ « Durée prévue » (nombre + « Sans durée » / jours / semaines / mois).
  - Semaines et mois : la fin se calcule depuis le début (même règle que « Planifier » : `finSelonDuree`) tant qu'on ne l'a pas changée à la main.
  - Jours : nombre de jours de déploiement, pas forcément à la suite ; la fin se saisit à la main.
- `POST /api/campagnes` et `campagneCreateSchema` : `duree_prevue` (1 à 1000) et `unite_duree`, gardés seulement si les deux sont donnés. La liste (`GET /api/campagnes`) les renvoie aussi.
- Tests : `lib/validation/campagneSchemas.test.ts` (3 tests).
- Pas de migration : les colonnes existent depuis `20261224100757_campagnes_depuis_proforma`.

**Remarques :**
- Après la fusion de `develop` (champ `tarif_journalier`), il faut relancer `pnpm exec prisma generate` en local, sinon la vérification des types échoue.
- `components/paiements/TransactionModal.test.tsx` échoue parfois sur son temps limite de 5 secondes ; relancé, il passe.

---
## 2026-12-24 — Nouvelle campagne : le client se remplit depuis la proforma choisie

**Pourquoi :** Proforma est la source des clients. À la création d'une campagne, choisir la proforma doit suffire : le client vient d'elle, sans le chercher ni le ressaisir dans CampTrack. On évite ainsi les doublons de fiches.

**Quoi :**
- Fenêtre « Nouvelle campagne » (`components/campagnes/AddCampagne.tsx`) : en choisissant la proforma, le client est cherché.
  - Fiche déjà reliée à ce client Proforma : elle est sélectionnée.
  - Fiches non reliées qui lui ressemblent (même e-mail, ou nom d'entreprise proche) : « Est-ce l'une de ces fiches CampTrack ? ». « Oui » relie la fiche choisie, son nom d'entreprise suit Proforma. « Non, aucune » crée la fiche depuis Proforma et l'associe.
  - Aucune fiche ressemblante : la fiche est créée depuis Proforma (type externe, e-mail repris s'il est libre) et associée.
  - Le client reste modifiable à la main. Les fiches sans nom ni prénom s'affichent par leur nom d'entreprise.
- Entrée `POST /api/clients/depuis-proforma` (actions `CHERCHER`, `RELIER`, `CREER`), avec le droit « Créer une campagne ».
- Logique dans `lib/business/clientsProforma.ts`. La création y est partagée avec la réception des campagnes envoyées par Proforma (`trouverOuCreerClientProforma`). Tests : `lib/business/clientsProforma.test.ts` (8 tests).
- Branche `feature/campagnes-depuis-proforma` supprimée (sur le poste et sur GitHub) : son contenu était déjà dans `fix/review_code`.

**À tester :**
- Nouvelle campagne avec une proforma dont le client est déjà relié, avec un client ressemblant (oui / non), puis avec un client inconnu.
- Pas de migration.

---
## 2026-12-24 — Recherche de campagnes pour « Joindre » depuis Proforma (même branche)

**Pourquoi :** depuis une proforma déjà validée, on peut joindre une campagne CampTrack existante. Proforma ne trouvait que les campagnes d’un client déjà relié ; or la plupart des anciennes fiches clients ne le sont pas encore.

**Quoi :** `GET /api/integration/campagnes?recherche=texte` renvoie les campagnes non annulées dont le numéro ou le nom contient le texte (2 caractères au moins, 20 résultats au plus). Deux tests ajoutés ; contrat mis à jour dans `docs/INTEGRATION_CAMPAGNES_PROFORMA.md`. Pas de migration.

---
## 2026-12-24 — Campagnes envoyées par Proforma (branche `feature/campagnes-depuis-proforma`)

**Pourquoi :** une proforma validée doit créer ses campagnes dans CampTrack sans ressaisie : une par service et par durée. Les clients viennent désormais de Proforma. Plan d'ensemble côté Proforma : `docs/plan-campagnes-camptrack.md`.

**Décisions (23/12/2026) :**
- Sans date, la campagne attend « à planifier ».
- Lieu « À définir » et gestionnaire choisis dans CampTrack après l'arrivée.
- Durée :
  - en jours = nombre de jours de déploiement, pas forcément à la suite : aucune fin calculée ;
  - en semaines et en mois : la fin se déduit du début.
- Type (masse ou proximité) obligatoire.

**Base (migration `20261224100757_campagnes_depuis_proforma`, rien de supprimé) :**
- `clients.id_client_proforma` (unique) ;
- `campagnes` : `id_gestionnaire` devient facultatif (suppression d'un compte toujours bloquée), `duree_prevue` + `unite_duree`, `cle_integration` (unique, anti-doublon) ;
- table `campagnes_a_planifier` ;
- enum `UniteDureeCampagne` ;
- notifications `CAMPAGNE_A_PLANIFIER`, `CAMPAGNE_PROFORMA_MODIFIEE` ;
- lieu fixe `lieu_a_definir` (« À définir »).

**Code :**
- `lib/business/campagnesProformaRegles.ts` (sans base) : fin selon la durée (heure du Bénin, 31/01 + 1 mois = fin février), schéma de l'envoi, ce qui peut encore changer.
- `lib/business/campagnesProforma.ts` :
  - réception (crée, met à planifier, ou met à jour selon la même clé ; jamais les dates, le lieu ni le gestionnaire) ;
  - annulation (seulement une campagne « Planifiée » sans prestataire, sinon notification) ;
  - « Planifier » ;
  - « Joindre » ;
  - recherche ou création du client relié à Proforma.
- `lib/business/responsablesCampagnes.ts` : administrateurs et rôles qui ont « Créer une campagne ».
- `lib/services/notificationService.ts` : les rappels d'une campagne sans superviseur ni gestionnaire vont aux responsables (avant : `user_id` vide).
- **Entrées pour Proforma** (`docs/INTEGRATION_CAMPAGNES_PROFORMA.md`) :
  - `POST` / `DELETE` / `GET` `/api/integration/campagnes` (le GET garde ses champs et en ajoute) ;
  - `POST /api/integration/campagnes/[id]/proforma`.
- **Routes des écrans** :
  - `GET /api/campagnes/a-planifier`, `POST …/[id]/planifier`, `DELETE …/[id]` ;
  - `GET /api/campagnes/gestionnaires` ;
  - `GET /api/proformas/clients` ; `PUT /api/clients/[id]/proforma` ;
  - `PUT /api/campagnes/[id]` accepte gestionnaire et durée (droit « informations de base »).
- **Écrans** :
  - encadré « À planifier » et fenêtre « Planifier » (page Campagnes) ;
  - badges « Lieu / Gestionnaire à définir » (liste, fiche) ;
  - champs Gestionnaire et Durée prévue dans « Modifier » ;
  - durée sur la fiche ;
  - badge « Proforma » et « Relier à Proforma » (page Clients).
- Renouvellement : la durée prévue est reprise (jamais la clé d'envoi).

**Tests :** `campagnesProformaRegles.test.ts` (17), `campagnesProforma.test.ts` (19), `app/api/integration/campagnes/route.test.ts` (6).

**À faire / points d'attention :**
- Appliquer la migration sur la base de test (`pnpm exec prisma migrate deploy`).
- Côté DevOps, donner à la clé de Proforma les droits `campagnes.ecriture` et `campagnes.modification` si elle est créée dans l'admin.
- Mise en ligne : CampTrack avant Proforma.
- Tant que Proforma n'envoie rien, rien ne change pour les utilisateurs, sauf : le gestionnaire est modifiable dans « Modifier », et les fiches clients montrent « Relier à Proforma ».

---
## 2026-12-22 — Résumé de l'activité affiché en entier dans les rapports PDF

**Pourquoi :** le client doit voir tout le commentaire saisi dans le rapport journalier (campagnes
sans véhicule), mais la page « Résumé de l'activité — Jour N » le coupait à 600 caractères
(`truncateResume`) avec la mention « Résumé tronqué… ». Cette limite existait parce que la page centre
le texte sur les deux axes, et un bloc centré plus haut qu'une page produit des pages blanches en série
avec react-pdf (voir les entrées du 2026-08-05).

**Ce qui a changé** (`components/rapports-journaliers/RapportFinalPDF.tsx`, `JourResumePage`, utilisé
par le rapport global et le rapport d'un seul jour) :
- Commentaire de 600 caractères ou moins (`RESUME_MAX_CENTRE`) : page centrée, inchangée.
- Commentaire plus long : même en-tête de section (icône + titre), mais texte aligné en haut, justifié,
  police 11 au lieu de 13, qui continue sur autant de pages que nécessaire. En-tête et pied de page se
  répètent ; `paddingBottom` sur la page réserve la place du pied de page (absolu), et un espace `fixed`
  sous l'en-tête évite que le texte le colle sur les pages de suite.
- `truncateResume` et la mention « tronqué » supprimées : plus aucune coupure.
- Vérifié en générant un PDF avec un commentaire de 8 590 caractères : affiché en entier sur 3 pages,
  aucune page blanche.

## 2026-12-21 — Tarif journalier personnel des superviseurs

**Pourquoi :** tous les superviseurs d'un même service étaient payés au même tarif journalier (celui du
service). L'utilisateur veut pouvoir fixer un tarif propre à une personne. Décisions de l'utilisateur :
réservé aux superviseurs, un seul tarif par personne quel que soit le service, 0 permis, et **quand le
champ est vide on applique le tarif du service** (comme avant).

- **Migration `20261221150211_ajout_tarif_journalier_utilisateur`** : `users.tarif_journalier`, facultatif
  (aucune donnée touchée, tout le monde reste au tarif du service).
- **Règle unique** `tarifJournalierEffectif` (`lib/business/paiementSuperviseur.ts`) : tarif personnel s'il
  existe (0 compris), sinon tarif du service. Utilisée à la création de campagne, au renouvellement et au
  changement de superviseur.
- **Changement de superviseur** : chacun est payé à son tarif (avant, le même tarif pour les deux). Après la
  fin de campagne, le nouveau reprend la période de l'ancien à **son** tarif (avant : celui de l'ancien).
- **Modification du tarif d'un utilisateur** (choix (a) de l'utilisateur) : ses paiements EN_ATTENTE
  passent au nouveau tarif, ou au tarif du service de chaque campagne si le champ est vidé
  (`appliquerTarifUtilisateurAuxPaiementsEnAttente`). Payés, partiels, annulés, facturés : jamais touchés.
- **Tarif d'un service modifié** : ne touche plus les paiements des superviseurs qui ont leur propre tarif.
- **Formulaires utilisateur** : champ « Tarif journalier (FCFA) » visible seulement pour un rôle de profil
  superviseur (système ou personnalisé) ; le serveur l'efface pour tout autre rôle. Après modification, un
  message indique combien de paiements en attente ont été recalculés.
- Les paiements déjà créés gardent le tarif enregistré dessus.
- Vérifié : types, ESLint, 211 tests `lib/business` (nouveaux cas : règle, changement de superviseur à
  deux tarifs, report sur les paiements en attente). **Pas encore testé dans le navigateur.**

---
## 2026-12-21 — « Rapport du jour » remplacé par le décompte à payer

**Pourquoi :** chaque soir, la Régie fait signer au comptable, à la contrôleuse et à la directrice un
« Point des opérations terrain et décompte à payer » (conducteurs du jour, payés le lendemain). Il était
rédigé à la main hors de CampTrack ; l'ancien rapport du jour (couverture, chiffres clés, photos) ne
servait pas à ça. L'utilisateur a demandé de le remplacer entièrement par ce document.

- **PDF** (`components/reports/RapportJournalierCampagnesPDF.tsx`), une page : en-tête (passage terrain,
  paiement prévu le lendemain, responsable Régie = la personne connectée), 1. bilan par campagne et
  modalité de règlement, 2. liste nominative (N°, nom, campagne, statut/échéance, montant) avec ligne
  TOTAL, somme arrêtée en lettres, 3. cases de signature (nom de la directrice écrit en dur :
  `NOM_DIRECTRICE`).
- **Avancement = cumul** (avant + jour) : sur le papier signé du 15/12, la ligne TOTAL portait « 04/40 »
  corrigé à la main en « 06/40 ».
- **Montant** (`GET /api/rapports/journalier-campagnes`, réécrite) : conducteurs affectés le jour choisi
  (affectations annulées et campagnes annulées exclues), paiement d'installation ou de renouvellement
  non annulé, montant final moins ce qui est déjà versé. Paiement soldé → « Déjà payé », pas de paiement
  (vérification du matériel pas faite) → « Paiement non généré » ; aucun des deux n'entre dans le total,
  la fenêtre prévient.
- **Montant en lettres** : `lib/utils/montantEnLettres.ts` + tests (orthographe traditionnelle,
  « quatre-vingts », « deux cents millions », « un million de francs CFA »).
- **Fenêtre** (`RapportJournalierModal.tsx`) : aperçu des conducteurs et du total, téléchargement direct
  `decompte-a-payer-AAAA-MM-JJ.pdf` (plus d'étape de personnalisation couverture/couleur). La fonction
  de préchargement des photos de l'ancien rapport est supprimée.
- Vérifié : types, ESLint, tests, PDF d'essai rendu avec les données du papier du 15/12. **Pas encore
  testé dans le navigateur sur de vraies données.**

---
## 2026-12-21 — Catégorie « Prestation » envoyée avec chaque paiement à Proforma

**Pourquoi :** les sorties de caisse créées dans Proforma par CampTrack arrivaient sans catégorie et
n'apparaissaient donc pas dans les états de dépenses par catégorie. CampTrack paie des prestataires :
la catégorie est toujours « Prestation / sous-traitance ».

- **`lib/integrations/proformaClient.ts`** : liste des catégories de Proforma et
  `CATEGORIE_PAIEMENTS_CAMPTRACK = "PRESTATION"` ; champ `categorie` ajouté aux deux appels
  (paiement individuel et lot).
- **Envoyée par les trois chemins de paiement** : lot Mobile Money (`construireLotProforma`,
  `lib/business/lotPaiement.ts`), superviseur (`lib/business/paiementSuperviseurProforma.ts`), paiement
  individuel d'un prestataire (`lib/business/tentativePaiement.ts`).
- **Sans risque pour les paiements en cours** : Proforma met « Prestation » si la catégorie manque et ne
  refuse jamais pour ce motif ; elle ne fait pas partie de son contrôle anti-doublon, donc une tentative
  créée avant ce changement puis reprise reste reconnue « déjà payée ». Une ligne de budget qui a sa
  propre catégorie la garde.
- **Tests** : catégorie vérifiée dans les trois tests de paiement ; `docs/INTEGRATION_FINANCE_PAIEMENTS_GROUPES.md`
  complété.
- **Incident** : une coupure a rempli de zéros des fichiers en cours d'écriture (ce fichier, `package.json`,
  le document d'intégration, deux tests ; côté Proforma son historique). Le code était intact ; fichiers
  remis depuis git et ajouts refaits. `package.json` n'apparaissait pas comme modifié dans git (même
  taille, même date) : seul un contrôle du contenu l'a révélé.

## 2026-12-17 — Paiements tiers pour les superviseurs

**Pourquoi :** les prestataires avaient déjà des paiements tiers (frais, prime… à montant libre), pas
les superviseurs : seuls existaient les forfaits journaliers générés automatiquement. Ajouter un tel
paiement tel quel dans `paiements_superviseur` l'aurait fait écraser par les automatismes (le cumul jour
par jour l'aurait remis à 0 F, le changement de superviseur ou de dates l'aurait raccourci ou annulé).

- **Migration `20261217085923_ajout_type_paiement_superviseur`** : colonne `type` (`JOURNALIER` par
  défaut, ou `TIERS`). Les paiements existants passent tous en `JOURNALIER` sans autre changement
  (vérifié sur Supabase : 16 paiements). Appliquée sur Supabase ; sur le VPS, au démarrage du conteneur.
- **Un paiement `TIERS` est ignoré par tous les automatismes** (`lib/business/paiementSuperviseur.ts`) :
  cumul jour par jour, recalcul après changement des dates de la campagne, changement ou retrait du
  superviseur, report d'un nouveau tarif journalier. **Seule exception, validée par l'utilisateur : une
  campagne annulée annule aussi ses paiements tiers encore en attente.**
- **Règlement** : payé pour son montant fixe, à tout moment (même avant le premier jour), sans paiement
  « suite ». Libellé Proforma : « Paiement tiers superviseur NOM Prénom — campagne X : motif ».
- **Création** : `POST /api/paiements-superviseur` (montant > 0, motif obligatoire, campagne non annulée,
  superviseur actuel ou ancien de la campagne ; trace `PAIEMENT_SUPERVISEUR_TIERS_CREE` dans le journal
  d'audit). `GET /api/campagnes/[id]/superviseurs-payables` donne le superviseur actuel puis les anciens
  (ceux qui ont un paiement non annulé sur la campagne). Droit `paiements.creation`, le même que pour le
  paiement tiers prestataire.
- **Écran Paiements › Superviseurs** : bouton « Créer un paiement tiers » ; la fenêtre préremplit le
  superviseur actuel de la campagne choisie (les anciens restent sélectionnables). Période du paiement =
  celle de la campagne (choix de l'utilisateur). Dans le tableau : badge « Tiers » avec le motif, « — »
  pour le tarif et les jours ; le bouton de paiement n'est plus bloqué à 0 jour pour un tiers.
- **Bouton « Payer » remplacé par l'icône dollar**, comme sur la page des paiements prestataires
  (demande de l'utilisateur).
- Vérifié : tests `paiementSuperviseur` et `paiementSuperviseurProforma` (nouveaux cas pour les tiers), 199 tests des
  paiements au vert, ESLint, types. **Pas encore testé dans le navigateur.**

---
## 2026-12-15 — Audit général : corrections de sécurité

**Pourquoi :** vérification générale demandée par l'utilisateur avant d'avoir des problèmes en production.
Constat global sain (typage, ESLint sans erreur, tests verts, les 171 routes API protégées) ; les points
ci-dessous ont été corrigés.

- **Anti brute-force contournable** (`lib/auth/loginRateLimit.ts`) : l'IP était lue dans la première
  adresse de `X-Forwarded-For`, que le client écrit lui-même. En la changeant à chaque essai, il n'était
  jamais bloqué. L'IP est maintenant `X-Real-IP` (posé par nginx), sinon la **dernière** adresse de
  `X-Forwarded-For`. Ajout d'un troisième compteur **par email seul** (10 échecs / 15 min, quelle que soit
  l'IP) : un compte attaqué depuis des adresses toutes différentes est quand même bloqué. Contrepartie
  acceptée : 10 mauvais mots de passe bloquent ce compte 15 minutes, même pour son propriétaire. Une
  connexion réussie remet ce compteur à zéro. 3 tests ajoutés.
- **`proxy.ts`** : `/capture` et `/photos-a-traiter` manquaient dans la liste des pages privées (pas de
  renvoi vers la connexion sans session).
- **`POST /api/captures`** : campagne inexistante → 404 avant l'envoi sur Cloudinary (avant : image
  orpheline puis erreur 500).
- **`lib/auth/jwt.ts`** : la vérification des jetons impose l'algorithme HS256 et l'émetteur
  `campagne-app`, comme à la signature.
- **`POST /api/documentation`** : le contenu d'un PDF, .doc ou .docx doit correspondre à son extension
  (signature du fichier) ; un fichier renommé est refusé.

**Revus sans changement :** alertes `pnpm audit` (xlsx ne sert qu'à écrire des exports, les failles
concernent la lecture ; deepmerge-ts et effect sont dans le CLI Prisma). Envoi de vidéos : Cloudinary en
mode vidéo refuse déjà les autres fichiers.

**À vérifier sur le VPS :** que nginx envoie `proxy_set_header X-Real-IP $remote_addr;` à l'app, et
`client_max_body_size` au moins 12M (photos Capture jusqu'à 10 Mo).

**Reste à faire :** contrôle du contenu des fichiers de campagne (types attendus à préciser) ; purge de
l'historique git + rotation des secrets JWT ; `Float` → `Decimal` ; CSP ; pagination des API
appels/incidents/arbre des campagnes.

---
## 2026-12-15 — Détail campagne sur téléphone : paiement replié dans les cartes prestataires

**Pourquoi :** chaque carte affichait cinq lignes de paiement en plus des autres informations, trop chargé
sur un petit écran (demande de l'utilisateur).
- Sur téléphone, À payer / Pénalité / Payé / Date paiement / Reste sont regroupés dans une ligne « Paiement »
  repliée (élément `details`), avec un résumé : « Reste … » en rouge, « Soldé » en vert, ou « — ».
- Sur ordinateur, le tableau garde ses colonnes : les cinq cellules portent `data-masque-mobile` et la cellule
  repliée est masquée au-delà de 768 px.
- **À retenir :** `data-masque-mobile` ne masquait pas une cellule qui a aussi `data-label` (la règle
  `display: flex` des lignes de carte, plus bas dans `globals.css`, l'emportait). Règle passée en `!important`.

---
## 2026-12-15 — Détail campagne : photo de l'affiche et vérification enchaînées après « Assigner »

**Pourquoi :** après l'assignation, la photo de l'affiche et la vérification du matériel étaient souvent
oubliées ; il fallait retrouver le prestataire dans le tableau et ouvrir deux fenêtres (demande de l'utilisateur).
- Nouvelle fenêtre `InstallationApresAffectation`, en deux sections encadrées et titrées : « Vérification du
  matériel » (constats, état calculé, description, photos facultatives) puis « Photo de l'affiche » (caméra
  automatique sur téléphone). « Enregistrer » fait tout d'un coup par les
  routes habituelles (PUT `image_affiche`, POST `/api/materiels-cases`) ; la photo de l'affiche sert aussi de
  preuve à la vérification.
- Plusieurs prestataires assignés : la fenêtre passe de l'un à l'autre (« 2 sur 3 »). « Plus tard » passe au
  suivant sans rien enregistrer, la croix arrête tout ; les boutons du tableau restent pour le faire ensuite.
- Seulement pour les campagnes avec véhicule. Photo de l'affiche obligatoire pour « Enregistrer ». Une partie
  n'apparaît pas si l'utilisateur n'a pas le droit correspondant (`prestataires.ecriture`,
  `materiels_cases.ecriture`).
- Après un échec partiel (photo enregistrée, vérification refusée), « Enregistrer » ne renvoie pas la photo.

---
## 2026-12-14 — Sur téléphone, la caméra démarre seule (plus de choix caméra / galerie)

**Pourquoi :** sur le terrain, choisir à chaque fois entre caméra et galerie fait perdre du temps (demande
de l'utilisateur). La galerie reste en petit lien ; rien ne change sur ordinateur.
- `PhotoZone` : sur téléphone ou tablette, la caméra démarre dès que la zone photo arrive à l'écran, s'éteint
  quand on la quitte, et revient si on retire la photo pour la refaire. Elle ne redémarre pas si la personne
  l'a fermée. Une seule caméra à la fois quand un formulaire a plusieurs zones. `cameraAuto={false}` pour
  l'image de couverture d'un rapport ; pas de démarrage seul non plus quand des photos existent déjà
  (fiche prestataire, arrêt d'un rapport journalier).
- Six fenêtres avaient chacune leur copie de la caméra : incident, vérification du matériel, ajout et
  modification d'un prestataire, photos d'un prestataire, affiche de campagne. Elles utilisent maintenant
  `PhotoZone` + `hooks/usePhotosFormulaire.ts`.
- La caméra demande du 1920 × 1440 : sans taille demandée, beaucoup de téléphones donnent 640 × 480.
- Écran Capture : toucher « Photo terrain » ouvre directement l'appareil photo du téléphone.
- **À retenir :** un navigateur n'autorise la caméra qu'en HTTPS (ou localhost) ; sinon la zone garde son
  bouton « Ouvrir la caméra ». La première fois, le téléphone demande l'autorisation.

---
## 2026-12-14 — Capture, campagnes avec véhicule : affiche et vérification directes, photo terrain relue

**Pourquoi :** accélérer l'ajout des photos sans perdre le contrôle du bureau là où il est utile
(décisions de l'utilisateur). L'affiche et la vérification ne demandent aucune relecture ; la photo
terrain, si (lieu, date, photos à écarter). Les campagnes sans véhicule ne changent pas. Aucune migration.
- Type « Autre » retiré de l'écran Capture pour toutes les campagnes (les anciennes photos « Autre »
  restent traitables).
- **Affiche d'un prestataire** : enregistrée sur l'affectation dès l'envoi (POST /api/captures), photo
  marquée TRAITEE. Sans le droit `prestataires.ecriture`, elle attend dans « Photos à traiter ».
- **Vérification du matériel** : après la photo, écran `ValidationVerification.tsx` (constats, état
  calculé, description) ; « Valider » crée directement la vérification par la route classique, donc avec
  pénalité et paiement. Constats partagés avec le formulaire classique (`constatsMateriel.ts`).
- **Photo terrain** (remplace le choix du 2026-12-11 d'enregistrer depuis le téléphone) : « Valider » sur
  le téléphone range le lieu, la ville et l'objet dans `photos_capturees.proposition` avec un `id_serie`.
  Rien n'est créé (ni photo terrain, ni lieu) avant la validation du bureau.
- **Photos à traiter** : une carte par série, préremplie. Le bureau corrige lieu, ville, typologie, objet,
  date et heure, retire une photo (elle reste à traiter) ou en ajoute (ordinateur, ou autre photo terrain
  en attente de la même campagne). La saisie garde pour auteur la personne qui a pris la série.
- Le rangement (lieu retrouvé ou créé, position apprise, saisie du jour complétée) est dans
  `lib/business/rangementPhotoTerrain.ts`, commun aux deux routes, avec tests. Une ville corrigée par le
  bureau est respectée : un lieu du même nom dans une autre ville n'est plus repris à sa place.

---
## 2026-12-11 — Capture « Photo terrain » : position GPS des lieux (étape 1, migration)

**Pourquoi :** sur l'écran Capture, la personne prend d'abord ses photos, puis valide un petit écran
déjà rempli (lieu trouvé par le GPS, objet facultatif, date et heure automatiques). « Valider » crée
tout de suite la Photo terrain, sans passer par « Photos à traiter » (choix de l'utilisateur). Aucun
service de carte extérieur (choix de l'utilisateur) : l'app apprend la position d'un lieu à la
première photo prise dessus, puis le reconnaît seule ; un lieu inconnu se choisit ou s'écrit à la main.
- Migration `20261211092156_lieux_gps_photo_terrain` (appliquée sur Supabase) : `lieux.latitude/longitude`,
  `photos_terrain.id_lieu/latitude/longitude` (+ clé étrangère, SET NULL). Colonnes facultatives : le
  formulaire Photos terrain classique ne change pas.
- Étape 2 (API) : `lib/business/capturePhotoTerrain.ts` (distance GPS, position d'une série = moyenne
  des photos précises à 200 m près, tri des lieux : à moins de 150 m, puis ceux de la campagne, puis
  les autres ; comparaison des noms sans casse ni accents) + tests.
  `GET /api/captures/lieux` (lieux classés pour l'écran de validation, calcul sur le serveur).
  `POST /api/captures/photo-terrain` (« Valider » : lieu connu, retrouvé par son nom ou créé ; le lieu
  apprend la position de la série s'il n'en a pas — on ne déplace jamais un lieu déjà placé ; même
  campagne + auteur + lieu + jour → les photos rejoignent la saisie existante ; photos marquées
  TRAITEE, garde 409 contre le double envoi). Droit `captures.ecriture` suffisant : on ne range que
  ses propres photos. Photos envoyées mais pas validées : déjà listables via
  `GET /api/captures?type=PHOTO_TERRAIN&statut=EN_ATTENTE&auteur=moi`.
- Étape 3 (écran) : sur Capture, type « Photo terrain » → boutons appareil photo / galerie, chaque photo
  part aussitôt ; carte « Photos prises » (photos en attente de lieu) avec « Terminer (n photos) » →
  `components/capture/ValidationPhotoTerrain.tsx` : lieu le plus proche choisi d'office, « Changer »
  (recherche, distance, « déjà sur cette campagne »), « Écrire un nouveau lieu » (ville Cotonou par
  défaut), objet facultatif, date et heure de la première photo, « Valider ». Bandeau si des photos
  d'une visite précédente attendent leur lieu. En bas, « Photos terrain enregistrées » avec le nom du
  lieu sur la miniature (`resultat.lieu_nom`, ajouté par la route). 20 photos au plus par validation.
- Page « Photos à traiter » : photos rangées par catégorie (ordre de l'écran Capture) puis par campagne,
  chaque section repliable ; dans chaque bloc campagne, « Tout sélectionner » et « Traiter n photos »
  (les cochées du bloc, sinon tout le bloc : une seule campagne, donc plus d'erreur « même campagne »).
  Paquet de chargement passé de 48 à 100 photos (maximum de l'API). Demande de l'utilisateur.
- Types de l'écran Capture (décision de l'utilisateur) : « Incident / problème » retiré pour toutes les
  campagnes ; « Arrêt du rapport journalier » seulement pour les campagnes sans véhicule (les campagnes
  avec véhicule n'ont pas d'arrêts). Règle unique `typeCaptureAutorise` / `typesCaptureProposes`
  (captureRegles.ts), appliquée à l'étape 2 de Capture ET au serveur (POST /api/captures refuse un type
  non proposé). INCIDENT reste dans TYPES_CAPTURE : les anciennes photos gardent leur libellé.

---
## 2026-12-11 — Droits Capture visibles dans Rôles & Droits

**Pourquoi :** l'utilisateur ne trouvait pas les droits Capture dans la matrice des rôles, donc ne
pouvait pas les cocher (pas de bouton Capture dans le menu du superviseur). Deux causes :
- `page.capture` et `page.photos_a_traiter` étaient rangées par leur nom (`capture`) alors que le
  module s'appelle `captures` : elles tombaient dans une section « Navigation & Pages » presque vide.
  Corrigé dans `RoleMatrixEditor.tsx` (SECTION_DES_PAGES) : elles sont dans « Capture photo ».
- `captures.traitement` et `page.photos_a_traiter` n'étaient pas en base malgré le redémarrage de
  `pnpm dev` (la synchro du démarrage a échoué sans bruit, elle avale ses erreurs). Créées en lançant
  `pnpm sync-rbac` à la main. **À retenir :** si un droit nouveau n'apparaît pas, lancer
  `pnpm sync-rbac`.

---
## 2026-12-10 — Capture : prestataire touché par le superviseur + page « Photos à traiter »

**Pourquoi :** la campagne est déjà connue par le choix du superviseur sur l'écran Capture ; ce qui
manque pour ranger une photo, c'est surtout le prestataire. Décisions de l'utilisateur : les
prestataires sont affectés avant le début de la campagne, le superviseur **peut** toucher le
prestataire photographié (option B, facultatif), sinon le bureau le choisit. Reconnaissance faciale
écartée (biométrie, Claude n'identifie pas les visages) : les photos de profil servent seulement d'aide
visuelle. Affiches de référence par campagne abandonnées (inutiles pour trouver la campagne).

- **Écran Capture** : après le choix de la campagne, cartes des prestataires affectés (photo de profil la
  plus récente, nom, plaque) ; un toucher rattache les photos suivantes à ce prestataire, un second le
  retire, changer de campagne le retire. Refusé côté serveur si le prestataire n'est pas affecté à la
  campagne (affectation annulée comprise).
- **Écran Capture en étapes** (demande de l'utilisateur, pour la lisibilité) : 1. campagne (cartes),
  2. type, 3. photographier ; une seule étape visible, « Retour » pour revenir. Pour l'affiche, la
  vérification et l'incident, l'étape 3 montre les prestataires affectés : **toucher un prestataire ouvre
  l'appareil photo**. Affiche et vérification (une fois par campagne) : le prestataire passe de « Reste à
  faire » (avec compteur « 2 / 5 ») à **« Déjà faits », section à part en bas**, avec la miniature et
  « Reprendre ». Compte comme fait : photo capturée non rejetée (tous superviseurs) ou saisie déjà faite
  par l'écran habituel (affiche posée, vérification enregistrée) ; une photo rejetée remet le prestataire
  dans « Reste à faire ». Incident : liste toujours complète. Photo terrain, arrêt, autre : appareil
  photo directement. Option « Prendre dans la galerie » et bouton « Photo sans prestataire ».
  **Aucune photo sur l'accueil de Capture** (demande de l'utilisateur) : les photos envoyées
  s'affichent seulement à l'étape 3, pour la campagne et le type choisis (« Déjà faits » ou « Photos
  envoyées »), en vignettes avec **le nom du prestataire écrit sur l'image** et le statut de traitement.
- **Page `/photos-a-traiter`** (`components/captures/PhotosATraiterPage.tsx`) : onglets À traiter /
  Traitées / Rejetées, filtres campagne et type, sélection multiple. Actions : **Photo terrain** (une
  saisie regroupant les photos choisies, même campagne ; auteur = le superviseur qui les a prises),
  **Affiche du prestataire** (une photo, cartes avec photo de profil, avertit si une affiche existe déjà
  et sera remplacée ; renouvellement = début de l'affectation remis à aujourd'hui, comme la saisie
  directe), **Déjà saisie ailleurs**, **Rejeter** (motif obligatoire). Les autres types (vérification,
  arrêt, incident) se saisissent encore depuis leur écran habituel.
- **API** : `POST /api/captures/traitement` (route que l'agent IA réutilisera), `GET /api/captures/prestataires`,
  filtre `statut=A_TRAITER`. Le traitement exige `captures.traitement` **et** le droit du processus visé
  (`photos_terrain.ecriture`, `prestataires.ecriture`), pour ne pas permettre plus que la saisie directe.
  Garde contre le double traitement (deux personnes, ou une personne et l'agent) : 409.
- **Migration** `20261210125141_capture_prestataire_traitement` (ajout seul) : `id_prestataire`,
  `resultat` (où la photo a été rangée), `motif_rejet`. Appliquée sur Supabase.
- **Droits à cocher** dans Rôles & Droits pour le bureau : « Accès à la page Photos à traiter » et
  « Traiter les photos capturées », plus les droits des processus visés.
- Vérifié : `tsc`, ESLint (aucun nouvel avertissement), 363 tests, `next build`, requêtes en lecture sur
  Supabase. **Pas testé à la main dans le navigateur ni sur téléphone.**

---
## 2026-12-09 — Écran « Capture » (étape 1 de l'agent IA photos) + faille des photos terrain

**Pourquoi :** la direction veut qu'un agent IA fasse le travail de saisie après les photos. Le
superviseur ne doit plus que photographier : il choisit la campagne et le type, prend les photos, et
le reste (ranger la photo dans le bon processus, affectation, vérification) sera fait plus tard par le
bureau puis par l'agent. Cette étape pose la boîte de réception ; rien n'est encore traité
automatiquement.

- **Faille corrigée (photos terrain)** : `POST /api/photos-terrain` ne vérifiait que la permission, pas
  la campagne. Un superviseur pouvait enregistrer des photos sur la campagne d'un autre, et
  `PATCH /api/photos-terrain/[id]` permettait d'y déplacer une saisie. Les deux appliquent maintenant la
  règle des autres saisies de terrain (rôle restreint = seulement la campagne qu'il supervise
  actuellement), via le nouveau `refusEcritureCampagne()` de `lib/rbac/perimetreCampagnes.ts`, pour les
  routes dont l'id de campagne est dans le corps de la requête.
- **Table `photos_capturees`** (migration `20261209130042_ajout_photos_capturees`, ajout seul) : une
  ligne par photo, avec campagne, auteur, type (`TypeCapture` : photo terrain, affiche d'un prestataire,
  vérification du matériel, arrêt du rapport, incident, autre), URL, date de prise de vue, GPS,
  statut (`StatutCapture` : EN_ATTENTE, A_VERIFIER, TRAITEE, REJETEE). Les champs `proposition`,
  `confiance`, `id_traiteur` et `traitee_le` sont prévus pour les étapes suivantes (traitement par le
  bureau puis par l'agent) et restent vides pour l'instant.
- **API** : `POST /api/captures` (UNE photo par appel, pour qu'une coupure de réseau ne fasse perdre que
  la photo en cours ; contenu réel vérifié, HEIC converti en JPEG, campagne annulée refusée),
  `GET /api/captures` (superviseur = ses campagnes, `auteur=moi` = ses envois) et
  `GET /api/captures/campagnes`. Campagnes proposées : non annulées, commencées au plus tard aujourd'hui
  (heure du Bénin) et terminées depuis 7 jours au plus, pour les photos de fin de mission. Une date de
  prise de vue future ou de plus de 30 jours est remplacée par l'heure du serveur
  (`lib/business/captureRegles.ts`).
- **Écran `/capture`** (`components/capture/CapturePage.tsx`) : campagne (liste native du téléphone),
  type (6 gros boutons), puis « Prendre une photo » ou « Depuis la galerie ». Chaque photo est
  compressée (1600 px) puis envoyée aussitôt, avec un état par photo (en cours, envoyée, échec +
  « Réessayer »). La dernière campagne et le dernier type sont retenus sur le téléphone. Le GPS est
  joint quand le téléphone le donne. Le fil « Mes derniers envois » montre le statut de traitement.
- **Page d'accueil du superviseur** : `/capture` quand il a le droit de l'ouvrir
  (`ACCUEIL_PRIORITAIRE` dans `lib/rbac/pagePermissions.ts`), sinon les campagnes comme avant. Lien
  « Capture » dans le menu et en premier raccourci de la barre mobile.
- **Droits** : `page.capture`, `captures.lecture`, `captures.ecriture` (module « Capture photo »).
  La synchro du démarrage crée ces permissions mais n'en donne à aucun rôle existant : sans réglage, le
  superviseur arrive encore sur Campagnes. Choix de l'utilisateur : **l'admin les coche lui-même** dans
  Rôles & Droits (sur Supabase et sur la prod), pas de migration de données. Sans `page.capture`, le
  superviseur garde les campagnes comme page d'accueil.
- **Pas fait** : le hors-ligne. Une photo non envoyée est perdue si on quitte l'écran ; un message le
  dit à l'utilisateur.
- Vérifié : `tsc`, ESLint sur les fichiers touchés (aucun nouvel avertissement), 357 tests,
  `next build`. **Pas testé sur un vrai téléphone ni contre une base** : migration pas encore appliquée.

---
## 2026-12-08 — Mobile first, chantier 7a : compression des photos avant envoi

**Pourquoi :** sur 10 écrans d'envoi de photos, 8 envoyaient la photo d'origine (3 à 6 Mo depuis un
téléphone) : lent en 3G, et le nginx du VPS refuse les envois de plus de 1 Mo (erreur 413). Les photos
iPhone (HEIC) n'y étaient pas non plus converties (aperçu vide dans Chrome).

- **`components/shared/PhotoZone.tsx`** : `compresserPhotos()` + réglages `COMPRESSION_PHOTO`
  (1600 px, qualité 0.7) et `COMPRESSION_COUVERTURE` (1920 px, 0.8). Une photo HEIC inconvertible est
  signalée par un message et écartée, les autres passent.
- **Plafond de 800 px sur mobile retiré** dans `compressImage` : il s'appliquait même quand l'écran
  demandait 1600 px, et ces photos finissent dans les rapports clients (floues). Choix de l'utilisateur :
  1600 px partout. Une image déjà à la bonne taille mais de plus de 900 Ko (capture PNG) est réencodée en
  JPEG au lieu de partir telle quelle.
- **Branché sur les 8 écrans** (galerie et caméra) : nouveau / modification de prestataire, ajout rapide
  de photo, incident, dommages (y compris la photo de chaque ligne de la checklist), photo d'affiche
  d'une affectation, page de garde du rapport, image de couverture.
- « Compression… » affiché pendant le traitement (aussi dans `PhotoZone`, donc photos terrain et rapports
  journaliers) ; bouton d'enregistrement désactivé jusqu'à la fin, y compris « Générer » du rapport
  pendant la compression de la page de garde, et message aussi sous la checklist des dommages.
- Mesuré (vraie fonction dans Chromium, images de bruit = pire cas) : 4000×3000 8,1 Mo → 273 Ko
  (1600 px) ; couverture → 559 Ko (1920 px) ; PNG 1500×1000 3,3 Mo → 543 Ko.
- **Pas fait (7b) : le hors-ligne** (cache, envois en attente), gardé pour plus tard si le terrain en a
  besoin.
- Vérifié : `next build`, ESLint, tests `EditPrestataire`. **Pas testé sur un vrai téléphone.**

---
## 2026-12-08 — Mobile first, chantier 6 : écrans de détail raccourcis sur mobile

**Pourquoi :** sur téléphone, le détail d'une campagne commençait par 2 à 3 lignes de boutons puis une
image de couverture d'un écran entier ; le détail d'un prestataire empilait 9 blocs sans repli.

- **Volet repliable commun** `components/common/SectionRepliable.tsx` : mode « toujours » (l'ancien
  `CollapsibleSection` local de `DetailCampagne`, même comportement, contenu monté seulement à
  l'ouverture) et mode « mobile » (repliable sous 768 px, toujours ouvert sur ordinateur). Titre sur 2
  lignes au lieu d'être coupé sur mobile.
- **Détail d'une campagne (mobile)** : en-tête sur une ligne (« Rapport client », « Renouveler », « ⋯ ») ;
  « ⋯ » déroule Photos, Excel et Rapport global en pleine largeur. Bouton retour 44 px. **Image de
  couverture repliée** (option `repliableSurMobile` de `CoverImageManager`, activée seulement ici : la
  fiche Service ne change pas).
- **Détail d'un prestataire (mobile)** : l'en-tête et « Informations » restent ouverts ; Photos, Champs
  additionnels, MoMo, Documents, Affectations, Incidents, Dommages sont fermés, avec un compteur ; l'alerte
  « N expiré(s) » des documents reste visible section fermée. Boutons d'action réduits à leur icône
  (libellé lu par les lecteurs d'écran) pour que les titres tiennent. Ordinateur : tout reste ouvert
  (choix de l'utilisateur).
- Vérifié : `next build`, ESLint, captures à 390 et 1100 px. **Pas testé sur un vrai téléphone.**

---
## 2026-12-08 — Mobile first, chantier 4 : barre de navigation en bas de l'écran

**Pourquoi :** sur téléphone, changer de page demandait d'ouvrir le tiroir du menu en haut à gauche,
loin du pouce.

- **Barre fixe en bas, mobile uniquement** (< 768 px, `components/common/BarreNavigationMobile.tsx`) :
  4 raccourcis + « Menu » (ouvre le tiroir). Raccourcis choisis parmi les pages **autorisées** dans cet
  ordre : Accueil → Campagnes → Prestataires → Paiements → Photos terrain → Appels → Dysfonctionnements
  → … (superviseur : Campagnes, Prestataires, Photos, Appels ; comptable et admin : Accueil, Campagnes,
  Prestataires, Paiements). Pas de notifications : la cloche est déjà dans l'en-tête.
- **Mêmes droits que le menu latéral** : `useNavigationAutorisee()` exporté par `app-sidebar.tsx` (liste
  + filtrage par permission ou rôle, tableau de bord résolu selon le profil) ; libellés courts (`court`).
- Bouton actif en rose, aussi sur les pages de détail (adresse la plus précise ; « Accueil » seulement
  sur sa propre page). **Cachée pendant la saisie** (sinon, sur Android, elle remonte au-dessus du
  clavier).
- Placée **dans le flux** de la mise en page (pas en `fixed`) : la fin des pages n'est jamais cachée et
  toutes les modales passent par-dessus. Elle porte la marge de la barre d'accueil iPhone ; marge haute
  safe-area sur la mise en page.
- Barres de sélection flottantes de Paiements et Superviseurs remontées au-dessus de la barre.
- **Tiroir du menu** : se referme dès qu'on choisit une page (il restait ouvert, défaut existant).
- Vérifié : `next build`, ESLint, captures à 390 px (2 profils). **Pas testé sur un vrai téléphone.**

---
## 2026-12-08 — Mobile first, chantier 3 : tableaux en cartes

**Pourquoi :** sur téléphone, les tableaux de 6 à 12 colonnes défilaient de côté et on perdait le nom de
la ligne. Aucun n'avait de version mobile (les `md:hidden` existants ne masquaient que des libellés de
boutons — une première analyse disait le contraire, corrigée).

- **Classe `tableau-cartes`** (`app/globals.css`, sous 768 px) : l'en-tête disparaît, chaque ligne devient
  une carte. Attributs sur les cellules : `data-titre` (en tête de carte), `data-label="…"` (libellé à
  gauche, valeur à droite), `data-actions` (boutons ~44 px en pied de carte), `data-selection` (case à
  cocher en haut à droite), `data-masque-mobile` ; sur les lignes : `data-intertitre`, `data-total`,
  `data-renouvellement` (liseré rose + badge « Renouvellement »).
- Règles **hors `@layer`** (sinon les utilitaires Tailwind gagnent), sauf le **fond blanc des cartes**,
  mis dans `@layer components` pour que les fonds de ligne (sélectionnée, bloquée, inactive) restent
  visibles.
- **24 tableaux, 23 fichiers** : clients, appels, utilisateurs, lieux, services, dysfonctionnements,
  configurations de paiement, paiements, superviseurs, lots, factures, rapport de paiements, prestataires,
  campagnes (arbre), détails campagne / prestataire / client / lot, préparation de lot, détail de
  paiement et de facture, accès API, agents IA. Le cadre autour des cartes est gardé (demande de
  l'utilisateur). Laissés exprès : `VideoResultats` (3 colonnes) et `DocumentViewer` (défile déjà).
- **« Tout sélectionner »** sur mobile (Paiements, Superviseurs, préparation de lot) : la case de
  l'en-tête disparaît avec l'en-tête, il fallait la remplacer.
- Piège : une cellule qui contient plusieurs blocs frères doit les envelopper dans un `<div>`, sinon ils
  se placent côte à côte dans la carte.
- Vérifié : `next build`, ESLint, captures à 390 px. **Pas testé sur un vrai téléphone.**

---
## 2026-12-08 — Mobile first, chantier 2 : modales en volet sur mobile

**Pourquoi :** sur un téléphone, une modale centrée est étroite, ses bords sont perdus, et ses boutons
finissent sous le clavier ou hors de l'écran sur les longs formulaires.

- **Sous 640 px, chaque modale devient un volet** collé en bas, pleine largeur, coins hauts arrondis,
  92 % de la hauteur au maximum, qui défile et glisse depuis le bas. Sur ordinateur, rien ne change.
  Composant `components/ui/dialog.tsx` (variantes `max-sm:`) + ~75 modales écrites à la main.
- **Barre d'accueil iPhone** : marge par une **bordure transparente**
  (`max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent`). Un
  padding bas en `env(safe-area-inset-bottom)` remplaçait le padding du panneau et collait le contenu au bord.
- **Pied collant** (boutons toujours visibles en bas du volet) sur les 9 longues modales : envoi de
  document, paiement superviseur, validation de lot, ajout/modification de prestataire, personnalisation
  du rapport, 3 formulaires de service.
- **Croix de fermeture et boutons à ~44 px** sur mobile ; boutons du pied en pleine largeur.
- Vérifié : `next build`, ESLint, captures à 390 px. **Pas testé sur un vrai téléphone.**

---
## 2026-12-08 — Mobile first, chantier 5 : application installable (PWA)

**Pourquoi :** un utilisateur qui travaille depuis son téléphone doit pouvoir ouvrir CampTrack comme une
application (icône sur l'écran d'accueil, plein écran, sans barre d'adresse), sans passer par un store.

- **Manifeste** (`app/manifest.ts` → `/manifest.webmanifest`) : nom CampTrack, `start_url` /dashboard,
  `display: standalone`, couleur #d61353. Icônes 192/512 + 512 « maskable » et icône Apple
  (`public/icons/`), générées depuis `app/favicon.ico` : mégaphone blanc sur fond rose (choix de
  l'utilisateur).
- **`app/layout.tsx`** : `metadata` (`appleWebApp`, icône Apple) ; `viewportFit: "cover"` (repoussé au
  chantier 1 faute de marges safe-area, fait ici) ; `interactiveWidget: "resizes-content"` (Android : le
  clavier réduit la page au lieu de la recouvrir, le pied des modales reste visible).
- **Marges safe-area** (encoche, barre d'accueil iPhone, 0 ailleurs) : gauche/droite sur le `body`
  (`globals.css`), bas du tiroir du menu (`sidebar.tsx`). Haut et bas de la mise en page : avec la barre
  de navigation (chantier 4).
- **Bouton « Installer l'application »** dans le menu de l'avatar (`hooks/useInstallApp.ts`) : Chrome /
  Android → fenêtre d'installation native (`beforeinstallprompt`) ; Safari iPhone/iPad (pas d'installation
  automatique) → aide en 3 étapes (Partager → « Sur l'écran d'accueil ») ; caché si l'application est
  déjà installée. Détection iOS via `useSyncExternalStore` (pas d'écart d'hydratation, pas de setState
  dans un effet).
- **Pas de service worker** : pas de hors-ligne (chantier 7), et Chrome n'en exige plus pour installer.
  L'installation ne marche qu'en **HTTPS** (production ; pas en http://IP-locale).
- Vérifié : `next build`, ESLint, manifeste servi. **Pas testé sur un vrai téléphone.**

---
## 2026-12-08 — Mobile first, chantier 1 : corrections générales

**Pourquoi :** n'importe quel utilisateur (pas seulement le terrain) peut ouvrir CampTrack depuis son
téléphone. Un audit mobile a listé 7 chantiers (corrections générales, modales en volet, tableaux en
cartes, barre de navigation basse, application installable, détails découpés, hors ligne) ; ordre
retenu : 1 → 5 → 2 → 3 → 4. Ce chantier 1 corrige ce qui gêne partout, sans refonte d'écran.

- **Zoom iOS** (`app/globals.css`) : sous 768 px, `input`/`select`/`textarea` passent à 16 px (iOS zoome
  sur un champ < 16 px). Règle **hors `@layer`** exprès : dans une couche, les `text-xs`/`text-sm` des
  utilitaires Tailwind l'emporteraient. `touch-action: manipulation` sur liens et boutons (plus d'attente
  du double-tap ; le pincement pour zoomer reste possible).
- **Hauteur d'écran** (`app/(dashboard)/layout.tsx`) : `h-screen w-screen` → `h-dvh w-full` (la barre
  d'adresse mobile ne coupe plus le bas ; `w-screen` débordait).
- **Viewport** (`app/layout.tsx`) : `export const viewport` (largeur écran, `themeColor` #d61353). Zoom
  manuel non bloqué (accessibilité). `viewportFit: "cover"` volontairement **pas** mis : sans marges
  `safe-area`, le contenu passerait sous l'encoche en paysage → à faire avec l'application installable.
- **Claviers** : `type="tel" inputMode="tel"` sur le contact client, prestataire et utilisateur
  (6 formulaires ; contact client = téléphone uniquement, confirmé). Pas d'`autoComplete="tel"` : on
  saisit le numéro de quelqu'un d'autre, le téléphone proposerait celui de l'utilisateur.
  `inputMode="numeric"` sur 24 champs entiers (FCFA, jours, quantités, ordre). Les 4 champs Nombre
  dynamiques (paramétrés par service) n'ont rien : ils peuvent être décimaux, et la virgule du clavier
  français est parfois refusée par un `type="number"` sur iOS.
- **Boutons visibles seulement au survol** (6) : un bouton `opacity-0` reste cliquable, donc sur mobile on
  pouvait toucher « supprimer » sans le voir. Variante `pointer-coarse:` (écrans tactiles) : toujours
  visibles et plus grands ; au survol sur ordinateur, inchangé. Photos terrain, photos prestataire,
  galerie et checklist du matériel (rond rouge « × » sur la vignette de 40 px), `RapportJournalierForm`,
  `PhotoZone` (ces deux derniers n'étaient visibles qu'à partir de 640 px). La loupe de
  `DetailCampagne` est laissée (décorative).
- **Zones à toucher ~44 px sur mobile** : bouton menu de l'en-tête, bouton thème, lignes du menu du
  tiroir (`sidebar.tsx`, taille `default` : `h-11 md:h-8`), pagination (`max-md:min-h-11 min-w-11`).
  Laissés aux chantiers suivants : croix de fermeture des modales (69 fichiers, chantier 2), icônes
  d'action des tableaux (remplacées par les cartes, chantier 3).
- Vérifié : `next build` OK, ESLint sans erreur, règles `@media (pointer:coarse)` et `max-width:767px`
  présentes dans le CSS compilé. **Pas encore testé sur un vrai téléphone.**

---
## 2026-12-07 — Nouvelle campagne : nom de campagne repris de la proforma

**Pourquoi :** Proforma demande désormais un nom de campagne (et un ou plusieurs services) à la
validation d'une proforma, et l'envoie dans son intégration (`nomCampagne`, `servicesCampagne`,
`campagne` = libellé « Nom (Services) »). En créant une campagne ici, on retapait ce nom à la main.

- `components/campagnes/AddCampagne.tsx` : la liste des proformas affiche le nom de campagne et se
  cherche aussi par ce nom ; choisir une proforma remplit « Nom de la campagne » avec son nom, seulement
  si le champ est vide ou contient le nom repris d'une autre proforma (une saisie à la main n'est jamais
  écrasée).
- Rien à changer dans `lib/integrations/proformaClient.ts` ni dans `/api/proformas` : ils transmettent la
  réponse de Proforma telle quelle. Les « services » de Proforma (liste de ses Paramètres) ne sont pas
  reliés aux services de CampTrack.
- À tester : avec un Proforma à jour, nouvelle campagne → choisir une proforma qui a un nom de campagne.
  Avec un Proforma pas encore à jour, rien ne change (les champs sont simplement absents).

**Suite — services de la proforma = services de CampTrack.** Proforma ne tient plus sa propre liste :
il lit la nôtre (`GET /api/integration/services`, désormais avec `description`) et garde nos
`id_service`. Une campagne n'ayant qu'un service, une proforma à plusieurs services (cas exceptionnel)
donne une campagne par service, toutes liées à la même proforma.

- `AddCampagne.tsx` : choisir une proforma à un seul service le présélectionne (sans écraser un choix fait
  à la main) ; ses services passent en tête de la liste, marqués « (proforma) » ; message si la proforma
  en combine plusieurs (« une campagne par service ») ou si le service choisi n'est pas le sien
  (avertissement seulement, rien n'est bloqué).
- À tester : nouvelle campagne → proforma à 1 service (présélection), à 2 services (message), puis un
  autre service (avertissement).

---
## 2026-12-07 — Désinstallation par série, fin de mission groupée, mot de passe visible

**Pourquoi :** depuis le 2026-12-04, les renouvellements apparaissent dans l'écran Désinstallation à
côté de leur campagne d'origine : la même campagne revenait plusieurs fois, sans lien visible, et il
fallait désinstaller un prestataire campagne par campagne.

- **Écran Désinstallation** (`app/(dashboard)/desinstallation/page.tsx`) : une carte par série
  (origine + renouvellements), sous-parties dans l'ordre des dates, menu déroulant « Campagne » pour
  n'afficher qu'une série. Pas de numéro de renouvellement calculé : le nom de la campagne porte déjà le
  sien (« (Renouvellement 2) »), qui peut différer du rang si un renouvellement a été supprimé.
- **`lib/business/seriesCampagnes.ts`** (nouveau) : origine + rang de chaque campagne, renvoyés par
  `/api/campagnes/finished` (champ `serie`). Gère les renouvellements de renouvellements.
- **Fin de mission sur toute la série** : bouton « Toute la série (N) » quand le prestataire est en
  attente sur au moins 2 campagnes de la série ; route `POST /api/campagnes/desinstallation/serie`,
  `confirmUninstallationSerie` (règles pures dans `desinstallationSerieRegles.ts`).
  - Seules les campagnes affichées et confirmées sont traitées ; en cours, annulées et déjà
    désinstallées sont écartées (et signalées).
  - Tout ou rien (une transaction) ; 409 si une désinstallation a été enregistrée entre-temps.
  - **Paiement : un seul par prestataire et par série** (règle du 2026-12-04), rattaché à la
    **dernière** campagne traitée (choix de l'utilisateur) ; aucun en réassignation ou s'il existe déjà.
  - Superviseur : chaque campagne concernée doit être une des siennes.
- **Création d'utilisateur** (`components/user/AddUser.tsx`) : bouton œil pour afficher/masquer le mot de
  passe ; il repart masqué à chaque fermeture de la fenêtre.
- Tests : `seriesCampagnes.test.ts`, `desinstallationSerieRegles.test.ts`, `uninstallationSerie.test.ts`
  (un seul paiement, sur la dernière campagne ; rien si déjà payé ou en réassignation ; 409).

---
## 2026-12-07 — Déploiement bloqué : ESLint plantait sur un script `.cjs`

**Pourquoi :** depuis le commit `d7baeb0` (2026-12-04), le déploiement s'arrêtait à l'étape ESLint de la
CI (`check`) : ni build Docker ni mise en ligne. ESLint ne signalait pas une faute, il plantait au
démarrage (« could not find plugin "react-hooks" »).

- Cause : `scripts/rattrapage-desinstallation-renouvellements.cjs` est le premier fichier `.cjs` du
  dépôt. `eslint-config-next` ne charge le plugin `react-hooks` que pour `js, jsx, mjs, ts, tsx, mts,
  cts`, alors que le bloc `rules` du projet (qui règle `react-hooks/*`) n'avait pas de filtre `files` et
  s'appliquait à tous les fichiers.
- **`eslint.config.mjs`** : bloc `rules` limité aux mêmes extensions (`files`).
- **Script `.cjs`** : le plantage masquait une vraie erreur (`no-require-imports`) ; `require` y est
  voulu (CommonJS lancé par `node`, y compris via stdin dans le conteneur), d'où un
  `eslint-disable-next-line`, comme dans `lister-campagnes-a-corriger.js`.
- À retenir : lancer `pnpm lint` avant de pousser vers `main` ; un nouveau type de fichier peut faire
  planter ESLint sans toucher au code de l'application.

---
## 2026-12-04 — Agents IA, étape C : journal des actions et page « Activité des agents IA »

**Pourquoi :** pouvoir relire ce qu'un agent IA a fait sur la plateforme, pas seulement ce qui lui a
été refusé.

- **`lib/middleware/authMiddleware.ts`** : chaque modification autorisée (POST/PUT/PATCH) d'un compte
  agent est notée dans `audit_logs` (`action = AGENT_IA_ACTION`, chemin, méthode, paramètres d'URL,
  corps). Le corps est lu sur une **copie** de la requête (`req.clone()`), la route lit l'originale.
  Un envoi non JSON (fichier) n'est pas lu : seuls son type et sa taille sont notés. Les lectures ne
  sont pas notées (volume).
- **`lib/auth/agentIaGarde.ts`** : `corpsPourJournal` masque les champs sensibles (`pass`,
  `mot_de_passe`, `token`, `secret`…, à toute profondeur) et tronque à 4 000 caractères.
- **`app/api/admin/agents-ia/activite`** (nouveau, `requireAdmin`) : actions et refus des comptes
  agents, filtres agent / type / période (dates à l'heure du Bénin), pagination.
- **`app/(dashboard)/dashboard/agents-ia`** (nouveau, admin seulement) : tableau avec détail dépliable ;
  lien dans le menu (admin) et carte dans Paramètres (admin).
- Limite connue : on sait **ce que l'agent a demandé**, pas l'état de la donnée avant/après ni le
  résultat final de la route. Un vrai avant/après demanderait d'équiper chaque route utilisée.
  `audit_logs` n'a pas d'index sur `user_id`/`action` : à ajouter si le journal grossit beaucoup.
- Tests : 3 sur le masquage/troncature, 2 dans `authMiddleware.test.ts` (écriture notée sans gêner la
  lecture du corps par la route, lecture non notée).

---
## 2026-12-04 — Agents IA, étape B : verrou serveur des comptes agents

**Pourquoi :** un rôle peut être mal configuré (un droit sensible coché par erreur). Pour un compte
marqué `est_agent_ia`, des règles fixes s'appliquent en plus du rôle, au seul endroit par lequel
passent toutes les routes protégées : `requireAuth`.

- **`lib/auth/agentIaGarde.ts`** (nouveau) : pour un compte agent IA,
  - DELETE refusé partout (403) ;
  - écriture (POST/PUT/PATCH) refusée dans `paiements`, `paiements-superviseur`, `factures`,
    `proformas`, `configurations-paiement`, `users`, `roles`, `permissions`, `api-keys`, `admin`,
    `auth/change-password` (lecture permise si le rôle l'autorise) ;
  - toute URL contenant un segment `export` refusée, même en lecture (pas d'aspiration de la base) ;
  - rôle ADMIN refusé sur toute requête (double sécurité avec la règle de l'étape A) ;
  - 30 requêtes/minute et 200 modifications/24 h par agent (429 + `Retry-After`), compteurs en mémoire
    comme `loginRateLimit` (remis à zéro au redémarrage du conteneur).
- **`lib/middleware/authMiddleware.ts`** : appel du verrou dans `requireAuth`. Décision mémorisée par
  requête (`WeakMap`) car certaines routes appellent `requireAuth` plusieurs fois pour une même requête.
  Chaque refus est noté dans `audit_logs` (`action = AGENT_IA_REFUS`, chemin, méthode, motif) ; pour
  les dépassements de limite, seul le premier refus de la fenêtre est noté (un agent qui boucle ne
  remplit pas le journal).
- Non concernées : les routes appelées par clé API (`/api/integration/*`), qui ont leurs propres
  permissions, et login/refresh/logout.
- Tests : `lib/auth/agentIaGarde.test.ts` (9) et 7 cas « compte agent IA » dans
  `authMiddleware.test.ts`.

---
## 2026-12-04 — Agents IA, étape A : marquer un compte comme « agent IA »

**Pourquoi :** la direction veut confier des tâches à des agents IA qui se connectent **comme des
utilisateurs** (identifiant + mot de passe), pas par clé API. Une IA a déjà supprimé des données de
production par le passé : il faut que le serveur reconnaisse ces comptes pour leur appliquer des
restrictions en plus de leur rôle (étape B : verrou central dans `requireAuth`, puis journal et
validation humaine).

- **`prisma/schema.prisma`** + migration `20261204150751_ajout_compte_agent_ia` : colonne
  `users.est_agent_ia` (booléen, `false` par défaut, `ADD COLUMN IF NOT EXISTS`, aucune suppression).
- **`app/api/users`** (création, modification, lecture) : champ accepté et renvoyé. **Un compte agent
  ne peut pas avoir le rôle Administrateur** : un admin passe toutes les vérifications de permissions,
  le verrou de l'étape B serait inutile. Le contrôle porte sur la situation finale (rôle + marquage).
- **`components/user`** : case « 🤖 Compte agent IA » dans les formulaires d'ajout et de modification,
  badge « Agent IA » dans la liste des utilisateurs.

---
## 2026-12-03 — Rapport d'état des paiements : respect de la période et corrections de calcul

**Pourquoi :** vérification demandée de l'onglet Rapport de l'écran Paiements, en particulier le
respect des dates sélectionnées. Plusieurs écarts trouvés :
- les paiements superviseur n'étaient pas filtrés par la période (tous ceux de la campagne étaient
  additionnés, alors que les montants prestataires l'étaient déjà par date de transaction) : « À payer
  sup. », « Payé sup. » et « Total » étaient faux dès que la période ne couvrait pas toute la campagne ;
- en changeant vite les dates, une réponse ancienne arrivée en retard pouvait écraser le tableau, qui
  affichait alors les chiffres d'une autre période ;
- la date de début pouvait être après la date de fin (erreur serveur brute) ; la période par défaut
  était calculée en UTC (date de fin = la veille entre 0h et 1h au Bénin) ;
- les campagnes annulées apparaissaient ; un paiement prestataire ANNULE empêchait de compter le
  prestataire comme payé (contrairement à la règle prévue) ; une campagne sans rien à payer sortait
  « Payé » ;
- l'export Excel écrivait les montants en texte (« 150 000 ») : impossible de les additionner.

Règle validée avec l'utilisateur pour le superviseur : **à payer** = paiements non annulés dont la
période de travail croise la période du rapport ; **payé** = réglés (PAYE) avec une `date_paiement`
dans la période (repli sur `updated_at` pour l'historique sans date). Le **badge** (Payé / Partiel /
En attente) reste basé sur la situation réelle à ce jour, sinon un superviseur réglé juste avant la
période apparaîtrait « Partiel ».

- **`lib/business/rapportPaiements.ts`** : filtres de période sur les paiements superviseur (drapeaux
  `dans_periode` / `paye_dans_periode` calculés au chargement), exclusion des campagnes `ANNULEE`,
  paiements prestataire annulés ignorés pour le statut payé, campagne vide → « En attente », « Partiel »
  dès qu'un prestataire est payé. 4 tests ajoutés dans `rapportPaiements.test.ts` (15 au total).
- **`components/paiements/RapportPaiementsTable.tsx`** : réponses tardives ignorées (numéro de requête),
  contrôle de la période côté écran (date de début bornée par la date de fin, message clair, aucun appel
  ni export si la période est invalide), tableau vidé en cas d'erreur, période par défaut (30 derniers
  jours) à l'heure du Bénin via `jourBenin`.
- **`app/api/paiements/rapport/export/route.ts`** : montants en nombres avec format `#,##0`, dates du
  titre en JJ/MM/AAAA.

---
## 2026-12-02 (suite) — Associer une facture : sélection de paiements sur plusieurs pages

**Pourquoi :** impossible de sélectionner des paiements répartis sur plusieurs pages pour leur associer
une même facture. Trois causes cumulées :
- `Paginate` utilisait de simples liens `<a href>` : changer de page rechargeait toute l'application et
  effaçait la sélection.
- `PaiementTable` reconstruisait la liste envoyée à `AssocierFactureModal` à partir des paiements de la
  page affichée seulement : les paiements cochés ailleurs n'étaient ni comptés dans le total ni associés.
- La barre flottante « Associer une facture » recouvrait la pagination en bas de l'écran.

- **`components/Paginate.tsx`** : navigation côté client (`router.push`), le `href` reste en place
  (Ctrl/clic molette ouvrent toujours un onglet). Profite à toutes les listes paginées.
- **`PaiementTable`** : la sélection garde chaque paiement complet (montant, libellé) dans une `Map`,
  conservée au changement de page ou de filtre. La case d'en-tête ne coche / décoche que la page
  affichée (avant, la décocher vidait toute la sélection). Marge basse ajoutée quand la barre est visible.

---
## 2026-12-02 — Vidéos : mise à jour automatique sans reload, décompte fictif, archivage/annulation

**Pourquoi :** la page Vidéos avait trois défauts UX signalés par l'utilisateur : (1) l'animation de
progression pendant l'analyse était un simple compteur linéaire de 0 à 96% calé sur le temps de la
requête de mise en file (quelques centaines de ms), donc souvent invisible ou figée longtemps à la
même valeur ; (2) une fois la vraie analyse terminée côté worker IA externe (asynchrone, délai non
garanti), rien ne rafraîchissait la page : il fallait recharger manuellement pour voir le résultat ;
(3) aucun moyen d'archiver ou de supprimer une vidéo, ni d'annuler une analyse lancée par erreur.

Diagnostic : `AnalyseVideo.progression` existe en base pour un futur worker avec heartbeat, mais rien
ne l'écrit aujourd'hui (le worker ne pousse qu'un résultat final via
`POST /api/integration/videos/[id]/analyse`) — donc pas de vraie progression disponible côté serveur,
le décompte ne peut être que fictif, comme demandé.

- **`hooks/useAnalyseProgress.ts`** (nouveau) : décompte fictif asymptotique (`1 - e^-t/τ`), plafonné à
  96% tant que le statut est EN_ATTENTE/EN_COURS — monte vite puis ralentit au lieu d'un rythme linéaire
  qui atteint son plafond en quelques secondes puis reste figé. Expose aussi `revelation` (impulsion de
  ~650ms quand l'analyse se termine) pour la transition d'affichage vers la vidéo, sans recharger la page.
- **`hooks/usePollWhileActive.ts`** (nouveau) : interroge le serveur à intervalles croissants (4s → 30s)
  tant qu'au moins une vidéo est EN_ATTENTE/EN_COURS, aucune requête sinon — c'est ce qui fait apparaître
  le résultat automatiquement, sans reload, que l'analyse prenne quelques secondes ou plusieurs minutes.
- **Statuts manuels, réversibles** : `Video.archivee` (+ `archivee_le`) pour l'archivage, orthogonal au
  statut d'analyse (migration `20261201232801_ajout_archivage_annulation_video`, additive) ; nouvel enum
  `ANNULEE` sur `StatutAnalyseVideo` pour l'annulation d'une analyse encore EN_ATTENTE/EN_COURS.
  `lib/business/videoAnalyse.ts` (nouveau) : `annulerAnalyse`, `archiverVideo`, `supprimerVideo` (nettoyage
  best-effort des objets R2 avant suppression en base, cascade déjà en place pour l'historique d'analyses).
- Fenêtre de risque assumée et documentée dans le code : annuler n'interrompt pas un worker déjà en train
  de traiter la vidéo (pas de mécanisme d'interruption) — mais `POST /api/integration/videos/[id]/analyse`
  ignore désormais tout résultat reçu pour une vidéo déjà ANNULEE, pour que ce statut ne soit jamais
  ressuscité silencieusement par une réponse tardive.
- `PATCH`/`DELETE /api/videos/[id]` (archiver/désarchiver, supprimer) et `DELETE /api/videos/[id]/analyser`
  (annuler) ; `GET /api/videos` filtre désormais par `archivee` (galerie par défaut = non archivées,
  nouvel onglet "Archivées"). `VideosPage`/`VideoResultats` branchés sur les deux hooks + boutons
  Annuler/Archiver/Supprimer ; mise à jour optimiste du statut au clic sur "Analyser" (plus d'attente
  avant que l'animation démarre).

---
## 2026-12-01 — Paiement superviseur enregistré dans Proforma (caisse + budget)

**Pourquoi :** des trois flux de paiement (prestataire individuel, lot, superviseur), seul le paiement
superviseur ne touchait jamais Proforma : « Marquer payé » se contentait de changer le statut en
base, sans choix de caisse, sans écriture dans la caisse Finance. Demande explicite : le même
processus que les campagnes (caisse choisie, proforma de la campagne mère, ligne de budget si gérée).

Décisions prises avec l'utilisateur avant de coder :
- la proforma utilisée est toujours celle de la **campagne mère** (racine des renouvellements,
  `id_campagne_parent`), jamais celle de la fille, qui n'est qu'une copie faite au renouvellement et
  pourrait diverger ;
- si la proforma a un budget géré, le paiement superviseur choisit une ligne de budget, exactement
  comme un paiement prestataire (même écran, même règle de plafond côté Proforma) ;
- pas de verrou/blocage supplémentaire ailleurs dans l'app pendant l'envoi : rien d'autre ne dépend
  d'un paiement superviseur aujourd'hui.

Protection anti-double-paiement choisie : pas de table de tentatives séparée (contrairement au
paiement prestataire individuel, dont le formulaire est réouvrable sur plusieurs sessions) — le
règlement d'un paiement superviseur est une action unique en un clic, donc le même principe que la
validation d'un lot suffit : référence stable `CT-SUP-{id_paiement_superviseur}` (dérivée d'un id qui
existe déjà avant tout appel, jamais régénérée), appel à Proforma AVANT l'écriture locale. Limite
assumée et documentée dans le code : le montant (jours acquis × tarif) est calculé une seule fois
avant l'appel Proforma et jamais recalculé pour l'écriture locale ; si cette écriture échoue après un
appel Proforma réussi et qu'un nouvel essai arrive bien plus tard (jours acquis supplémentaires entre
temps), Proforma refusera la reprise (données différentes) — échec sûr, sans double paiement, mais
nécessitant une régularisation manuelle dans ce cas rare.

- **Migration `20261201110936_ajout_proforma_paiement_superviseur`** (additive) : `PaiementSuperviseur`
  gagne `moyen_paiement`, `reference` (code opérateur MoMo), `cash_register_id`, `cash_journal_entry_id`.
- **`lib/business/paiementSuperviseur.ts`** : `payerPaiementSuperviseur` éclaté en
  `chargerEtCalculerJoursAPayer` (calcule sans écrire) + `commiterPaiementSuperviseur` (écrit, montant
  déjà figé, infos caisse optionnelles) — comportement local inchangé, 35 tests existants toujours
  verts. Nouveau `resoudreProformaRacine` (remonte `id_campagne_parent` jusqu'à la racine).
- **`lib/business/paiementSuperviseurProforma.ts`** (nouveau) : `payerPaiementSuperviseurViaProforma`
  orchestre résolution de la proforma racine, construction du libellé (seul moyen de distinguer un
  paiement superviseur d'un paiement prestataire : le contrat Proforma n'a pas de champ « type »),
  appel Proforma, puis interprétation du résultat (enregistre / refuse / annule / données différentes
  / inconnu) — 8 tests (`paiementSuperviseurProforma.test.ts`).
- **`GET /api/paiements-superviseur/[id]/budget`** (nouveau, même logique que
  `/api/paiements/lots/[id]/budget`) ; **`PATCH /api/paiements-superviseur/[id]`** : `cashRegisterId`
  désormais obligatoire pour passer à PAYE, `ligneBudgetId`/`moyenPaiement`/`reference` optionnels.
- **`components/paiements/PayerSuperviseurModal.tsx`** (nouveau) : remplace le simple clic "Payer" +
  confirmation texte par une modale (choix de caisse, ligne de budget si applicable, moyen de
  paiement, référence opérateur) — même esprit que `TransactionModal.tsx` / `ValiderLotModal.tsx`.

---
## 2026-12-01 — Rapport d'état des paiements (toutes campagnes, par période)

**Pourquoi :** le suivi des paiements MoMo (prestataires + superviseurs) de toutes les campagnes était
tenu à la main dans un Excel externe (une ligne par jour/vague, sous-totaux par campagne). L'app ne
proposait aucun équivalent : besoin d'un rapport généré depuis les vraies données, par période.

Décisions prises avec l'utilisateur avant de coder (pas de table de présence journalière dans la
base — seule l'affectation `PrestataireCampagne` atteste qu'un prestataire a travaillé) :
- une **campagne fille** (renouvellement "Jour N" / "Vague N", `id_campagne_parent`) = un jour/vague
  de travail réel ; le rapport est construit à ce niveau, pas en dessous ;
- « a travaillé » = **assigné** à cette campagne (affectation non ANNULE) ; « payé » = tous ses
  paiements non annulés sont au statut PAYE ;
- regroupement par **campagne mère** (toutes ses filles rattachées), avec sous-total par groupe et
  total général sur la période choisie.

- **`lib/business/rapportPaiements.ts`** (nouveau) : `chargerDonneesRapportPaiements` (requête
  Prisma : campagnes actives sur la période + affectations/paiements/transactions de la période +
  paiements superviseur) et `construireRapportPaiements` (fonction pure, regroupement par racine,
  sous-totaux, filtre la mère si elle n'a elle-même aucune activité propre — seuls ses
  renouvellements s'affichent alors). 11 tests (`rapportPaiements.test.ts`), dont la non-régression
  vérifiée avec des montants repris du suivi Excel existant (ex. groupe "Journée verte – Moving
  board" : 37 prestataires, 103 000 F — chiffres identiques).
- **`GET /api/paiements/rapport`** et **`GET /api/paiements/rapport/export`** (nouveau, permissions
  `paiements.lecture` / `paiements.export`) : même rapport en JSON pour l'écran, et en Excel (.xlsx,
  une feuille, groupes + sous-totaux + total général).
- **`components/paiements/RapportPaiementsTable.tsx`** + page **`/paiements/rapport`** (nouveau) :
  tableau groupé par campagne mère avec sous-totaux, sélecteur de période (par défaut les 30 derniers
  jours), bouton d'export Excel. Nouvel onglet "Rapport" ajouté à `OngletsPaiements`
  (`components/paiements/lots/outils.tsx`).

---
## 2026-11-30 (suite) — Une information commune à plusieurs services n'est saisie qu'une fois

**Pourquoi :** les champs additionnels n'étaient réunis que si leur clé technique était identique. Un
prestataire affecté à deux services demandant la même information sous deux clés (« Niveaux d'étude » /
« Niveau d'études ») devait la saisir deux fois.

- **Règle** (`fusionnerChamps`, `reglesServicesPrestataire.ts`) : même clé, ou même libellé (accents, casse,
  ponctuation et pluriel ignorés) **et** même type, entre deux services différents = un seul champ. Pour un
  nombre, deux unités différentes empêchent le regroupement. Obligatoire si l'un l'est ; listes : options
  des différentes clés réunies. Deux champs d'un même service ne sont jamais réunis.
- **Enregistrement** (`regrouperDonnees` / `repartirDonnees`, routes POST et PUT prestataires et
  services-secondaires) : l'API accepte n'importe laquelle des clés et écrit la réponse sous chacune (une
  liste n'accepte que ses propres options). Ainsi, retirer un service ou changer le principal ne la perd
  pas. Un champ non envoyé ne remplace jamais une réponse existante.
- **Affectation** : une réponse déjà donnée pour un autre service n'est plus redemandée.
- **Formulaires** (`useDonneesPrestataire`, Add/Edit/QuickAdd) : la réponse suit quand les services changent
  (avant, changer de service principal vidait la saisie). « Modifier » signale une réponse différente déjà
  enregistrée sous une autre clé, car enregistrer la remplace par celle affichée.
- **Fiche** : une réponse identique n'est affichée qu'une fois.
- `useServiceChampsPrestataire` : une réponse réseau en retard n'affiche plus les champs du choix précédent.
- Limite : deux types différents (Texte / Liste) ou deux libellés différents (« Âge » / « Année de
  naissance ») restent deux champs. Pas de migration.

---
## 2026-11-30 — Paiements groupés autorisés sans proforma liée

**Pourquoi :** la validation d'un lot de paiement refusait tout net si la campagne n'était liée à
aucune proforma (« Cette campagne n'est liée à aucune proforma : liez-la depuis la fiche de la
campagne avant de valider le lot. »), alors que les paiements individuels acceptaient déjà ce cas
(`proformaId` optionnel côté Proforma — le paiement défalque directement la caisse). En attendant que
toutes les campagnes aient une proforma liée, ce blocage empêchait de payer des lots pourtant valides.

- **`lib/business/lotPaiementService.ts`** (`validerLot`) : suppression du refus `400` quand
  `campagne.id_proforma` est absent. Le lot est toujours envoyé à Proforma (`enregistrerLotPaiement`),
  mais sans `proformaId` ni `ligneBudgetId` : Proforma défalque la caisse sans l'attacher à une
  proforma ni à un budget (contrat déjà géré côté Proforma : `proformaId` optionnel dans le schéma Zod
  de `/api/integration/cash-journal/lots-paiement`).
- **`lib/business/lotPaiement.ts`** (`construireLotProforma`) et
  **`lib/integrations/proformaClient.ts`** (`LotPaiementProformaPayload`) : `proformaId` devient
  optionnel, omis du payload comme `ligneBudgetId` quand absent.
- **`components/paiements/lots/ValiderLotModal.tsx`** : suppression du blocage spécifique « sans
  proforma » — on réutilise `etatLigneBudget` seul (même logique que `TransactionModal.tsx` pour les
  paiements individuels : une campagne sans proforma, ou sans budget géré, n'a pas de champ ligne de
  budget et n'est jamais bloquée). Messages de confirmation/résumé adaptés selon la présence ou non
  d'une proforma.

---
## 2026-11-30 — Protection anti-double-paiement des paiements individuels

**Pourquoi :** un paiement individuel pouvait être payé deux fois lors d'une coupure réseau, d'un
double-clic, d'une page rechargée en plein envoi, ou d'une erreur locale après l'enregistrement
réussi côté Proforma (aucune trace locale, mais la dépense existait déjà en caisse). Les paiements
groupés avaient déjà ce risque limité par le lot ; les paiements individuels n'avaient aucune protection.

- **`TentativePaiement`** (migration `20261130141458_ajout_tentative_paiement`, additive) : une
  tentative est enregistrée EN_ATTENTE avant tout appel à Proforma, avec le JSON exact envoyé
  (`donnees_proforma`, `referencePaiement = "CT-" + id_tentative`). Une seule tentative EN_ATTENTE par
  paiement (index unique partiel ajouté à la main dans la migration).
- **`lib/business/tentativePaiement.ts`** : `creerTentative` (verrouille le paiement en base — `FOR
  UPDATE` —, revalide, crée la tentative, commit avant tout appel réseau) → `executerTentative` (envoie
  `donnees_proforma` tel quel, jamais recalculé, délai 45 s, interprète la réponse : enregistré → finalise,
  refusé/annulé → statut définitif, données différentes → reste EN_ATTENTE + alerte, tout le reste →
  résultat non sûr, reste EN_ATTENTE) → `finaliser` (crée la Transaction locale une seule fois, même
  après une reprise).
- **`lib/integrations/proformaClient.ts`** : `createCashJournalDepense` ajoute `referencePaiement`,
  délai 45 s, renvoie un résultat typé (`enregistre`/`refuse`/`annule`/`donnees_differentes`/`inconnu`)
  au lieu de lancer la même erreur pour tous les cas.
- **Routes** : `POST /api/paiements/detail/[id]/transactions` accepte `cleFormulaire` (UUID créé par le
  navigateur), retrouve/reprend une tentative existante par cette clé, renvoie `etatTentative` sur toute
  erreur ; nouvelle route `POST .../tentatives/[id]/reprendre`. Les routes de liste et de détail
  renvoient la tentative EN_ATTENTE.
- **Blocage tant qu'une tentative est EN_ATTENTE** (même règle que pour un lot) : création d'un lot
  (`creerLot`, verrous `FOR UPDATE` triés par id croissant), suppression du paiement (`DELETE
  .../detail/[id]`), et modification/suppression par la vérification matérielle
  (`exigerPaiementModifiable`).
- **`TransactionModal.tsx`** : `cleFormulaire` créée à l'ouverture, conservée pour tous les essais
  (changée seulement après succès, refus ou annulation) ; après une réponse non sûre, champs verrouillés
  et bouton « Reprendre ce paiement ». Badge « Paiement à vérifier » + bouton de reprise dans
  `PaiementTable` et `PaiementDetailModal`.

---
## 2026-11-30 — Affectation bloquée par des champs prestataire manquants

**Pourquoi :** affecter un prestataire d'un autre service compatible (services sans véhicule) était refusé
quand des champs additionnels manquaient, et modifier sa fiche ne débloquait pas la situation :
la fiche n'affiche que les champs des services déjà attribués, alors que l'affectation exige ceux du
service de la campagne. De plus, les valeurs sont rangées par clé technique : un même libellé créé avec
deux clés selon le service compte comme deux informations distinctes. Enfin, « Modifier » affichait vides
les champs déjà remplis. Une première version faite le même jour avait été annulée avant tout commit.

- **Saisie pendant l'affectation** (`CompleterChampsPrestataireModal.tsx`, `DetailCampagne.tsx`) : les champs
  manquants sont demandés sur place, puis l'affectation reprend. Une valeur déjà saisie sous une autre clé
  (même type, même libellé, singulier/pluriel ignoré) est proposée, jamais enregistrée sans validation
  (`champsACompleter`, `champsDynamiquesSchemas.ts`).
- **`POST /api/prestataires/[id]/services-secondaires`** : renvoie les champs à compléter
  (`details.code = "CHAMPS_A_COMPLETER"`) et accepte `donnees`, limité à ces champs : une valeur déjà valide
  ne peut pas être modifiée par cette route. Fiche et service enregistrés dans une même transaction. Les
  champs obligatoires le restent.
- **Formulaire « Modifier »** (`PrestataireTable.tsx`) : il recevait le résumé de la liste, sans champs
  additionnels, photos ni documents. La fiche complète est maintenant chargée à l'ouverture.
- **`buildDonneesPayload`** : vider un champ facultatif dans « Modifier » l'efface vraiment, et une valeur
  `null` n'est plus convertie en `0` pour un champ nombre.
- **Fiche prestataire** (`DetailPrestataire.tsx`) : les champs des services secondaires s'affichent avec leur
  libellé (et non leur clé technique) ; les valeurs effacées ne s'affichent plus.
- **Fenêtre d'affectation** : si le service est ajouté mais que l'affectation échoue ensuite (campagne
  complète, mission active), les listes sont rechargées au lieu de rester vides ou sur « Chargement… ».
- Pas de migration ni de changement en base. Les champs additionnels sont des réglages par service
  (`champs_prestataire`) : ils diffèrent entre la production et Supabase.

---
## 2026-11-29 — Proforma obligatoire à la création d'une campagne

**Pourquoi :** des campagnes sans proforma liée existent déjà en base (créées avant cette règle) et doivent
rester payables normalement (paiement direct en caisse via l'API Proforma, sans ligne de budget) — on ne
bloque donc pas les paiements. En revanche, pour toute **nouvelle** campagne, l'utilisateur veut que la
proforma soit obligatoire dès la création plutôt que de laisser la situation se reproduire.

- `campagneCreateSchema.id_proforma` (`lib/validation/campagneSchemas.ts`) : passé de
  `optional().allow(null, '')` à `required()`. `campagneUpdateSchema` inchangé (une campagne existante
  reste modifiable sans forcer l'ajout d'une proforma a posteriori).
- `AddCampagne.tsx` : champ « Proforma liée » (label « optionnel » retiré) rendu obligatoire côté formulaire
  (`Yup.string().required(...)`), même pattern que les champs client/lieu/service.
- Paiement individuel (`POST /api/paiements/detail/[id]/transactions`) : pas de blocage ajouté ici — une
  campagne existante sans proforma continue de fonctionner comme avant ce changement.

---
## 2026-11-29 (suite) — Ligne de budget sur les paiements individuels, alerte « Sans proforma »

**Pourquoi :** le choix d'une ligne de budget n'existait que pour les paiements groupés (lots). Pour un
paiement individuel sur une campagne au budget géré, il fallait la même traçabilité (ligne de budget,
email du comptable) sans pour autant bloquer les campagnes existantes qui n'ont pas de proforma.

- **Paiement individuel** (`app/api/paiements/detail/[id]/transactions/route.ts`,
  `lib/validation/paiementSchemas.ts`, `lib/integrations/proformaClient.ts`,
  `components/paiements/TransactionModal.tsx`) : `ligneBudgetId` optionnel, obligatoire seulement si la
  campagne a un budget géré avec des lignes utilisables ; email du compte requis dans ce cas (même règle
  que `lots/[id]/valider`). Aucun blocage ajouté sur l'absence de proforma — comportement inchangé pour
  les campagnes existantes sans proforma.
- **Logique partagée** (`lib/business/budgetPaiement.ts`, testée) : `etatLigneBudget` (obligatoire/bloqué
  selon budget et lignes dispo) et `versModePaiementProforma` (conversion du code local vers le code
  Proforma), extraites de la duplication entre `TransactionModal` et `ValiderLotModal`.
- **Alerte « Sans proforma »** (`components/campagnes/AlerteSansProforma.tsx`, badge clignotant via
  `animate-pulse`) : affichée dans `CampagneTreeTable`, `CampagneLotPicker`, et en bannière sur
  `DetailCampagne` (bouton « Lier une proforma »). Compteur cliquable sur le dashboard
  (`app/api/statistiques/route.ts` → `campagnes.sansProforma`, `CampagnesStatus.tsx`), filtre
  `?sansProforma=1` sur `GET /api/campagnes/tree`.
- **Nouvelle campagne** (`lib/validation/campagneSchemas.ts`, `AddCampagne.tsx`) : proforma désormais
  obligatoire à la création (pas pour les campagnes existantes, ni à la modification).

---
## 2026-11-27 — Date d'expiration des documents prestataire, recherche des paiements groupés, prévention des doublons

**Pourquoi :** l'utilisateur veut suivre l'expiration de chaque document d'un prestataire (permis,
assurance…), retrouver vite un paiement groupé, et ne plus pouvoir enregistrer deux fois le même
prestataire. Constat : la création ne vérifiait que la plaque, donc deux fiches identiques (même téléphone,
même nom) pouvaient être créées ; la page Doublons ne détectait que le même téléphone.

**Documents — date d'expiration**
- Colonne `prestataire_fichiers.date_expiration` (DATE, nullable), migration
  `20261127083418_date_expiration_documents_prestataire` (`ADD COLUMN IF NOT EXISTS`).
- Validation commune `fichierPrestataireSchema` / `versDateExpiration` (`lib/validation/prestataireSchemas.ts`).
  La route PUT `/api/prestataires/[id]` valide désormais `addedFiles` (avant : `body.addedFiles` brut) et
  accepte `updatedFiles` (date modifiée sur un document existant, limité aux fichiers du prestataire).
- `POST /api/prestataires/[id]/files` accepte `date_expiration` ; nouveau `PATCH /api/prestataires/[id]/files/[fileId]`.
- Écrans : date par document dans `QuickAddFileModal` (nouveaux + existants, enregistrée à la sortie du champ)
  et `EditPrestataire` ; badge Expiré / Expire dans N j (≤ 30 j) / Valide (`BadgeExpiration.tsx`) et compteur
  des documents expirés sur `DetailPrestataire`.

**Paiements groupés — recherche**
- `GET /api/paiements/lots?search=` : référence du lot, référence opérateur, campagne, bénéficiaire, numéro
  ou nom du compte MoMo d'une ligne. Barre de recherche dans `LotsTable` (délai 350 ms, gardée dans l'URL,
  combinée au filtre de statut et à la pagination).

**Doublons de prestataires**
- Règle pure `normaliserNomComplet` (casse, accents, ponctuation et ordre nom/prénom ignorés) + tests.
- `verifierAbsenceDoublon` (`lib/business/doublonsPrestataires.ts`), appelée à la création et à la modification
  (seulement sur les critères qui changent) dans la même famille de services :
  même téléphone → refus 409 (utiliser la fiche existante, lui ajouter le service en secondaire) ;
  même nom seul → refus 409 sauf `confirmer_doublon: true` (homonyme confirmé).
  Réponse `details.code = "DOUBLON_PRESTATAIRE"`, lue par `AlerteDoublonPrestataire` dans `AddPrestataire`,
  `EditPrestataire` et `QuickAddPrestataireModal` (lien vers la fiche existante, bouton « autre personne »).
- Page Doublons : groupes par téléphone **et** par nom ; bouton « Supprimer » pour une fiche sans campagne,
  appel, incident ni dommage (sinon la fusion, qui réunit les informations des deux fiches, reste le chemin).

---
## 2026-11-24 — Paiements superviseur cumulés jour par jour + nom du compte MoMo dans le fichier MTN

**Pourquoi :** le montant superviseur était calculé pour toute la campagne dès sa création (tarif × tous
les jours), alors que le superviseur peut changer à tout moment. Décision de l'utilisateur : le montant
dû augmente **après chaque jour**. Seuls les superviseurs sont concernés ; les prestataires gardent leur
montant fixe par campagne.

**Règle** (`lib/business/paiementSuperviseur.ts`, section « Cumul jour par jour ») :
- Un jour est acquis une fois terminé, à minuit heure du Bénin. Le dernier jour de la campagne est acquis à
  l'heure de fin de la campagne. Pour passer à « dû dès le début du jour », modifier `limiteJoursAcquis`.
- La période `date_debut → date_fin` d'un paiement reste la période **prévue**. Changement de superviseur,
  prolongation, trop-perçu et annulation fonctionnent comme avant. Seuls `nb_jours` et `montant_total` des
  paiements EN_ATTENTE suivent les jours acquis (`actualiserCumulSuperviseur`). Les paiements PAYE, PARTIEL
  et ANNULE ne sont jamais touchés.
- Mise à jour du cumul : après création, renouvellement, changement de superviseur, modification de dates
  ou de statut ; à chaque lecture de la liste et du détail des paiements superviseur ; toutes les heures
  par une minuterie lancée dans `instrumentation.ts`.
- Paiement en cours de campagne (`payerPaiementSuperviseur`, appelé par `PATCH /api/paiements-superviseur/[id]`) :
  le paiement réglé couvre les jours acquis, et sa période est arrêtée au dernier jour acquis. Un nouveau
  paiement EN_ATTENTE est créé pour la suite (« Suite de la campagne après le paiement du … »). Le paiement
  est refusé tant qu'aucun jour n'est acquis.
- Écran : colonne Jours « acquis / prévus » (ex. « 3 / 10 j »). Bouton « Payer » désactivé à 0 jour. La
  confirmation annonce le nouveau paiement pour les jours restants.

**Effet sur les données :** les paiements EN_ATTENTE existants passent au montant des jours acquis dès le
premier appel. Simulation sur Supabase : 6 paiements sur 8 changent, total en attente 625 000 F → 325 000 F
(les campagnes à venir passent à 0 F). Les montants remontent ensuite jour après jour. À savoir : un
paiement en attente rattaché à une facture voit aussi son montant évoluer.

**Export des lots, format MTN MoMo :** 6e colonne avec le nom du compte MoMo (case vide s'il n'est pas
renseigné). À retirer dans `lignesMtn` (`lib/business/lotPaiement.ts`) si la plateforme MTN refuse le
fichier. Les formats Excel et CSV génériques avaient déjà cette colonne.

Tests : `paiementSuperviseur.test.ts` (jours acquis, cumul, paiement en cours de campagne avec suite, refus
à 0 jour) et `lotPaiement.test.ts` (6e colonne MTN).

---
## 2026-11-24 — Confirmation avant chaque paiement

**Pourquoi :** demande de l'utilisateur, une boîte de confirmation pour tous les types de paiement. Seule
l'annulation d'un paiement en demandait une.

Confirmation (`useConfirm`) avec récapitulatif avant l'envoi :
- Paiement prestataire, quel que soit son type : installation, désinstallation, renouvellement, tiers
  (`TransactionModal`). Affiche le bénéficiaire, le montant, le moyen, la caisse et la référence, et prévient
  si le paiement est partiel.
- Paiement superviseur, bouton « Payer » (`PaiementSuperviseurTable`) : superviseur, campagne, jours × tarif.
- Paiement groupé, « Marquer le lot payé » (`ValiderLotModal`) : lot, nombre de bénéficiaires, total.
- Création d'un paiement tiers (`AddPaiementTiersModal`) : bénéficiaire, campagne, type, montant, motif.
- Inchangé : la fin de mission (`EndAssignmentModal`) est déjà une étape de confirmation. Elle crée un
  paiement en attente, payé ensuite via `TransactionModal`.

La boîte de confirmation passe en `z-[300]` (option `overlayClassName` ajoutée à `DialogContent`) : en
`z-50`, elle s'ouvrait derrière les modals de paiement (`z-[60]`). Le message accepte les retours à la ligne.
Test : `components/paiements/TransactionModal.test.tsx`. Si on revient en arrière, aucun appel ; après
confirmation, un seul paiement est envoyé avec les bonnes valeurs.

---
## 2026-11-24 — Factures : justificatifs PDF illisibles (HTTP 401)

**Pourquoi :** « impossible d'uploader le fichier de facture ». L'envoi vers Cloudinary fonctionnait, mais le
PDF ne s'ouvrait plus : Cloudinary répond **401 à toute URL qui se termine par `.pdf`** (diffusion des PDF
bloquée sur ce compte). `/api/factures/upload` nomme toujours le fichier `<uuid>.pdf`. Vérifié sur la base :
la facture PDF → 401, la facture image → 200 ; documents prestataires sans extension → 200, celui en `.pdf`
→ 401.

- `urlLectureCloudinary` (`lib/cloudinary.ts`) : pour un fichier "raw", lien de téléchargement signé par
  l'API Cloudinary (`private_download_url`, 10 min), qui passe outre ce blocage. Images et URL externes
  inchangées.
- `GET /api/factures/[id]/fichier` (droit `factures.lecture`) renvoie ce lien. Les boutons « Ouvrir le
  justificatif » (liste et détail des factures, tableau des paiements superviseur) l'utilisent via
  `components/paiements/factures/ouvrirJustificatif.ts`. L'onglet est ouvert avant l'appel réseau pour ne
  pas être bloqué comme fenêtre surgissante.
- `AssocierFactureModal` : affiche la vraie cause d'un échec d'envoi (les refus de droits renvoient `error`,
  seul `message` était lu) et refuse dès le choix un fichier de plus de 10 Mo.

- Documents prestataires, même correction : `GET /api/prestataires/[id]/files/[fileId]` (droit lecture
  prestataires, le document doit appartenir au prestataire) renvoie le lien signé. Les liens de la fiche, de la
  modification et de l'ajout rapide de documents passent par `components/shared/ouvrirFichierSigne.ts`
  (fonction commune, aussi utilisée par `ouvrirJustificatif`). Vérifié sur la base : 5 documents Cloudinary,
  4 lisibles avant, 5 après.

Correction globale possible aussi sans code : Cloudinary → Settings → Security → « Allow delivery of PDF and
ZIP files ». Les fichiers de campagne et la documentation des services n'ont aucun PDF "raw" en base pour
l'instant, mais seraient touchés de la même façon.

---
## 2026-11-24 — Nettoyage : fichiers et dépendances inutilisés

**Pourquoi :** alléger le projet et le dépôt. Analyse du graphe d'imports depuis les points d'entrée Next.js
(pages, routes, layouts, proxy, instrumentation, tests, scripts), puis vérification par recherche texte.

- Fichiers jamais importés, supprimés : `components/common/Can.tsx`, `hooks/usePermissions.ts`,
  `components/ui/card.tsx`, `components/ui/dropdown-menu.tsx`, `components/ui/table.tsx`,
  `lib/utils/image-compression.ts` (la compression passe par `components/shared/PhotoZone.tsx`).
- Scripts ponctuels déjà exécutés, supprimés : `tmp-verif-rapport-global.ts`, `fix-provider-availability.ts`,
  `migrate-affectations-status.ts`, `backfill-appel-utilisateur.ts` (récupérables dans l'historique git).
- `playwright-out/` (14 Mo de captures d'un test manuel) retiré du suivi git et ajouté au `.gitignore`.
- Dépendances retirées : `@fontsource/inter`, `@prisma/adapter-pg`, `@radix-ui/react-dropdown-menu`,
  `browser-image-compression`.

Vérifié : `tsc`, ESLint (0 erreur), 205 tests, `next build`, lockfile cohérent (`--frozen-lockfile`).

**Erreur « Can't reach database server » au démarrage en local :** coupure passagère de la base Supabase
(réseau ou projet en veille), pas un bug. Les tâches de démarrage (`instrumentation.ts`) sont non bloquantes,
la base a de nouveau répondu ensuite. Le `unhandledRejection` affiché vient de Prisma et est intercepté par Next.

---
## 2026-11-24 — Revue avant mise en production : paiements superviseur et journées à l'heure du Bénin

**Pourquoi :** revue des risques en production après le passage des campagnes à l'heure près.

- `PUT /api/campagnes/[id]` : un simple changement de statut (ex. → TERMINEE depuis « Modifier ») relançait
  `recalculerPaiementsSuperviseur`. Pour une ancienne campagne renouvelée (enregistrée à 00:00), le paiement
  EN_ATTENTE perdait alors un jour sans que personne ait touché aux dates. Le recalcul ne se fait plus que si
  les dates changent ou si la campagne passe en ANNULEE, comme `PATCH /status`.
- Le serveur tourne en UTC : `setHours(0…)` coupait les journées à 01:00 heure du Bénin. Nouvelles fonctions
  `jourBenin` et `bornesJourBenin` (`lib/utils/dateHeureBenin.ts`), utilisées par le rapport journalier des
  campagnes (bornes, date et libellé du jour) et par le filtre par dates des photos terrain.
- Valeur par défaut « aujourd'hui » prise au Bénin, et non en UTC, dans le rapport journalier, la déclaration de
  dysfonctionnement et l'association de facture (entre 00:00 et 01:00, la veille était proposée).
- Calendrier annuel : il oubliait les campagnes commencées avant l'année et finies après. Il prend maintenant
  toutes les campagnes qui chevauchent l'année.

Vérifié sans changement : toutes les routes API ont un contrôle d'accès, les erreurs 500 ne renvoient pas de
détail au client, les colonnes de dates de campagne sont des `timestamp` (les heures sont conservées), la CI
bloque sur les types, ESLint et les tests. `pnpm audit --prod` : 4 alertes « high », toutes dans le CLI
`prisma` (`deepmerge-ts`, `effect`), qui n'est utilisé qu'au démarrage du conteneur.

**Reste à faire (inchangé) :** purge de l'historique git + rotation des secrets JWT ; `Float` → `Decimal` ;
CSP ; pagination des API appels/incidents ; montée de version de Prisma (alertes du CLI).

---
## 2026-11-24 — Campagnes datées à l'heure près (début et fin = date + heure)

**Pourquoi :** une campagne d'une journée devait être saisie « jour → lendemain », car le formulaire
n'acceptait que des dates et le serveur exige une fin strictement après le début. Le paiement superviseur
comptait alors **2 jours** (bornes incluses) au lieu d'un. Décision de l'utilisateur : saisir la date **et
l'heure**, sans heure préremplie. Chaque jour du calendrier touché par la campagne compte, même pour une heure
(pas de seuil).

- `lib/utils/dateHeureBenin.ts` (sans dépendance serveur) : saisie et affichage en heure du Bénin, quel que
  soit le fuseau du navigateur (envoi avec un décalage explicite +01:00), et `joursTravailles`, la règle des
  jours payés. Une fin à 00:00 pile ne compte pas le jour qui commence. `SEUIL_MINUTES_JOUR = 0` :
  pour exclure plus tard un premier ou dernier jour trop court, il suffit de changer cette valeur.
- Paiement superviseur : les dates à l'heure près sont converties en « premier → dernier jour » au point
  d'entrée (`periodeCampagne`, `genererPaiementSuperviseurCampagne`, début de `reassignerSuperviseur` et de
  `recalculerPaiementsSuperviseur`). Les périodes des paiements restent en jours, bornes incluses, donc le
  reste du calcul est inchangé.
- Formulaires : création et modification passent en `datetime-local`. La modification n'envoie les dates que
  si elles ont changé, pour ne pas relancer le recalcul des paiements par un simple arrondi. Le
  renouvellement ajoute une heure obligatoire à côté de chaque date. Les trois affichent « Durée payée au
  superviseur : N jour(s) ».
- Serveur : `PUT /api/campagnes/[id]` vérifie maintenant que la fin reste après le début, même si un seul des
  deux change. Ce contrôle n'existait pas.
- Affichage avec l'heure : fiche campagne (Période) et liste des campagnes.
- La clôture automatique, la désinstallation et la vérification matériel comparaient déjà `date_fin` à
  l'instant présent. Elles se déclenchent donc à l'heure exacte de fin, sans modification.

**Données existantes :** elles ne sont pas recalculées automatiquement. Les campagnes créées par formulaire
sont enregistrées à 01:00 (heure du Bénin) : leur comptage ne change pas. Celles créées par renouvellement
sont à 00:00 : si leurs dates ou leur superviseur changent, elles compteront un jour de moins (c'est le
cas « jour → lendemain » qu'on corrige). Les paiements déjà payés ne sont jamais modifiés.

---
## 2026-11-23 — Paiements superviseur : appliquer le tarif du service aux paiements déjà générés

**Pourquoi :** les paiements superviseur ont été générés à 0 F, car les services n'avaient pas encore de tarif
journalier. Le tarif n'était lu qu'à la génération (création ou renouvellement de campagne, changement de
superviseur), donc le renseigner ensuite ne changeait rien aux paiements existants.

- `appliquerTarifAuxPaiementsEnAttente` (`lib/business/paiementSuperviseur.ts`) : pour les paiements
  **EN_ATTENTE** des campagnes du service, `tarif_journalier = tarif` et `montant_total = tarif × nb_jours`
  (le nombre de jours ne change pas). Ne sont jamais touchés : PAYE / PARTIEL, ANNULE, et les paiements
  rattachés à une facture. Ces derniers sont comptés et signalés, à régulariser à la main. L'écriture est
  conditionnelle sur le statut.
- Automatique : `PUT /api/services/[id]` l'appelle quand le tarif superviseur change. La réponse contient
  `paiementsSuperviseur`.
- Rattrapage : bouton « Appliquer ce tarif aux paiements en attente » sur la fiche service, qui appelle
  `POST /api/services/[id]/appliquer-tarif-superviseur` (droit `services.modification`, audit
  `TARIF_SUPERVISEUR_APPLIQUE`). Il sert pour les tarifs déjà saisis, qui ne redéclenchent pas le PUT. Il
  fonctionne en production sans script à lancer sur le VPS.

---
## 2026-11-23 — Fix : échec du déploiement (ERR_PNPM_LOCKFILE_CONFIG_MISMATCH)

**Pourquoi :** le déploiement du commit `8a64559` a échoué à l'étape « Build & Push », sur
`pnpm install --frozen-lockfile` dans l'image Docker : « The current "overrides" configuration doesn't match
the value found in the lockfile ».

**Cause :** depuis `9f6fada` (mises à jour de sécurité des dépendances), les `overrides` (`@xmldom/xmldom`,
`browserslist`) sont déclarés dans `pnpm-workspace.yaml` et enregistrés dans `pnpm-lock.yaml`. Le Dockerfile
ne copiait que `package.json` et `pnpm-lock.yaml` avant l'installation, et utilisait pnpm 9, qui ne lit pas
ce fichier. pnpm voyait donc des overrides vides, différents de ceux du lockfile. La CI ne l'a pas détecté :
elle a tout le dépôt et utilise pnpm 10.

- `infra/Dockerfile` : `pnpm-workspace.yaml` est copié avec le lockfile, et l'image passe à pnpm 10, la même
  version que la CI et le poste de dev. Erreur reproduite sans le fichier et résolue avec lui
  (`pnpm install --frozen-lockfile --lockfile-only`).

---
## 2026-11-23 — Paiements : fermeture des chemins qui contournaient les contrôles + rapport terrain client

**Pourquoi :** une revue du circuit des paiements a trouvé des routes qui changeaient un statut de paiement
sans versement, sans caisse Finance et sans tenir compte des lots. Côté rapport terrain, l'utilisateur ne veut
plus montrer au client le nombre de saisies (c'est une donnée interne).

- `PUT /api/paiements/[id_campagne]/[id_prestataire]` **supprimé** (route et doc API). Réservé à l'Admin, il
  passait `statut_paiement` à vrai pour toute une affectation, sans transaction ni dépense de caisse, en
  ignorant le verrou des lots. Aucun écran ne l'appelait.
- `POST /api/paiements` (paiement tiers) : le paiement est toujours créé `EN_ATTENTE`. `date_paiement` est
  retiré du schéma : avant, il créait un paiement déjà PAYE avec une transaction « SYSTEM » sans dépense de
  caisse. Les pénalités matériel ne s'appliquent plus qu'à INSTALLATION / RENOUVELLEMENT (même règle que la
  vérification matériel), et non plus à un paiement AUTRE ou DESINSTALLATION. Il n'y a qu'un seul paiement
  INSTALLATION / DESINSTALLATION / RENOUVELLEMENT par affectation, garanti par le serveur (409).
- `PATCH /api/paiements-superviseur/[id]` : les transitions de statut sont encadrées. EN_ATTENTE peut passer à
  PAYE ou ANNULE, PARTIEL à PAYE ; PAYE et ANNULE sont définitifs, il n'y a plus de retour en arrière possible
  et donc plus de double paiement. L'écriture est conditionnelle sur l'ancien statut (409 si un collègue l'a
  changé entre-temps). La date de paiement ne se pose qu'en marquant payé. Audit `PAIEMENT_SUPERVISEUR_STATUT`.
- Factures (`POST /api/factures`, `PATCH /api/factures/[id]`) : un paiement déjà rattaché à une **autre**
  facture est refusé (409, avec la liste des paiements concernés). Avant, il était déplacé sans prévenir.
  Les ids inconnus sont refusés (400). Contrôle commun : `lib/business/factureAssociation.ts`.
- Rapport photos terrain : le nombre de saisies est retiré du PDF client (carte « Saisies » de la synthèse) et
  de l'aperçu à l'écran. Restent les photos, les lieux couverts et les campagnes.

**Non traité (décision à prendre) :** le paiement superviseur n'enregistre toujours pas de dépense dans la
caisse Finance. Le versement prestataire à l'unité passe toujours par `cash-journal/depenses`, et non par
`lots-paiement`. Les verrous anti double-clic restent en mémoire, ce qui suffit tant que l'app tourne en un
seul conteneur.

---
## 2026-11-23 — Fix : photos de la vérification matérielle qui disparaissent

**Pourquoi :** signalé par l'utilisateur. La photo choisie s'affichait puis disparaissait aussitôt, ou après un
moment, et la vue caméra « clignotait ».

**Cause :** au retour de la galerie ou de l'appareil photo, l'onglet redevient visible et `AuthContext`
recharge le profil (`/api/auth/me`). Il appelait `setUser` avec un nouvel objet, même identique, donc toute la
page se re-rendait. La fiche campagne passe `affectations={[...]}`, un tableau recréé à chaque rendu. L'effet
de remise à zéro de `AddMaterielCaseModal` se relançait alors, vidait les photos et coupait la caméra.

- `AddMaterielCaseModal` : remise à zéro seulement au passage fermé → ouvert (ref `etaitOuvert`). La caméra
  n'est coupée qu'à la fermeture ou au démontage.
- `AuthContext` : l'utilisateur n'est remplacé que si le profil a réellement changé. Cela évite le même effet
  sur les autres formulaires ouverts.

---
## 2026-11-23 — Retour à l'ancien formulaire de vérification matérielle

**Pourquoi :** demande de l'utilisateur, qui veut toujours le même formulaire. Depuis le 2026-08-16, la
checklist par matériel configuré remplaçait l'ancien formulaire (cas cochés + photos) dès qu'un service avait
des matériels à vérifier.

- `AddMaterielCaseModal` : constante `CHECKLIST_MATERIELS_ACTIVE = false`. La checklist n'est plus chargée et
  l'ancien formulaire est utilisé partout (fiche campagne et fiche prestataire). Le code de la checklist est
  gardé : repasser la constante à `true` la réactive.
- Conséquence : la pénalité d'un état MAUVAIS est celle de la configuration de paiement (service + type de
  client), pas celle de chaque matériel configuré. Les vérifications déjà enregistrées ne changent pas.

---
## 2026-11-23 — Suppression d'une vérification matérielle + corrections du lien vérification ↔ paiement

**Pourquoi :** demande de l'utilisateur : il n'existait aucun moyen de supprimer une vérification matérielle
depuis l'interface. L'API `DELETE /api/materiels-cases/[id]` supprimait la ligne sans recalculer le paiement
(la pénalité restait déduite). Une revue de tout le flux a aussi trouvé les bugs corrigés ci-dessous.

- Nouveau `lib/business/verificationMateriel.ts` : règles communes (pénalité selon l'état, total des pénalités
  MAUVAIS + `penalite_appliquer`, paiement figé, recalcul/création/suppression du paiement). Tests :
  `verificationMateriel.test.ts`.
- **Paiement figé** : si le paiement d'installation/renouvellement a un versement, est PAYE/PARTIEL, est dans
  un lot non annulé ou sur une facture, création / modification / suppression de vérification → 409.
- `DELETE /api/campagnes/[id]/prestataires/[prestataireId]/verification-materiel` (permission
  `materiels_cases.suppression`, périmètre superviseur) : supprime toutes les lignes ; le paiement en
  attente est supprimé s'il ne reste aucune ligne (le bouton « Vérification matériel » réapparaît).
  `DELETE /api/materiels-cases/[id]` recalcule désormais le paiement. Le statut de l'affectation n'est pas
  remis à ACTIF (prestataire possiblement déjà réaffecté).
- Interface : dans « Voir vérifications matérielles » de la fiche campagne, liste limitée à la campagne,
  bouton « Supprimer la vérification » + suppression par ligne.
- Bug : POST/PUT mettaient à jour le **premier paiement trouvé** de l'affectation, y compris celui de
  DÉSINSTALLATION. Seuls INSTALLATION/RENOUVELLEMENT sont maintenant concernés ; idem pour l'affichage du
  bouton « Vérification matériel » (un paiement de désinstallation ne le masque plus).
- Bug : `GET /api/paiements/calculer/[campagne]/[prestataire]` additionnait les pénalités de **tous** les
  prestataires de la campagne.
- Bug : PUT ne recalculait pas la pénalité quand l'état changeait (MAUVAIS → BON gardait la pénalité), ne
  filtrait pas sur MAUVAIS, et ne recalculait pas l'ancien paiement si la ligne changeait de prestataire/campagne.
- POST et PUT : écriture de la ligne + libération + paiement dans une transaction (avant, une erreur de
  paiement était seulement loguée et laissait une vérification sans paiement).

---
## 2026-11-20 — Rapport client global (campagne + renouvellements), services sans véhicule

**Pourquoi :** certaines campagnes sans véhicule sont renouvelées plusieurs fois ; le client recevait un rapport
par période. Demande de l'utilisateur : un seul rapport pour toute la campagne, bouton **sur la campagne
d'origine uniquement**.

**Choix validés :** fiche de suivi globale enregistrée à part (ne remplace pas celle de chaque période) ; une
ligne par prestataire (montants additionnés + nombre de périodes) ; services sans véhicule seulement.

- Bouton « Rapport global » (DetailCampagne) : campagne d'origine (`id_campagne_parent` null) qui a au moins un
  renouvellement, service `necessite_vehicule = false`. GET campagne renvoie `_count.renouvellements` et
  `service.necessite_vehicule`.
- `GET /api/rapports/campagne/[id]/global` : parcourt tout l'arbre (un renouvellement peut être renouvelé),
  exclut les renouvellements annulés, applique le périmètre superviseur (`filtreCampagnesVisibles`), même
  permission que le rapport d'une période (`statistiques.lecture`).
- Construction d'une période extraite dans `lib/business/rapportCampagne.ts` (route existante inchangée dans son
  résultat, + `idPrestataire` sur chaque prestataire) ; fusion pure et testée dans
  `lib/business/fusionRapportGlobal.ts` (période complète, heures min/max, lieux/matériel/itinéraires sans
  doublon, quantités et montants additionnés, superviseur de la dernière période).
- Fiche globale : table `fiches_suivi_globales` (migration `20261120150300_fiche_suivi_globale`),
  `PUT /api/campagnes/[id]/fiche-suivi-globale`.
- PDF : couverture « Rapport global », nouvelle page « Récapitulatif des périodes », preuves regroupées par
  période, colonne « Périodes » dans le récapitulatif des montants.

**À faire :** appliquer la migration sur Supabase (le VPS l'applique au redémarrage) ; sans elle le bouton
renvoie une erreur 500.

---
## 2026-11-20 — Audit complet : droits, session, dépendances, front

**Pourquoi :** audit de toute l'application à la demande de l'utilisateur ; corrections des points
prioritaires dans la foulée.

**Sécurité :**
- Routes qui ne vérifiaient que la connexion (n'importe quel compte pouvait supprimer) : DELETE
  `documentation/[id]` → `documentation.ecriture` ; GET documentation → `documentation.lecture` ; PUT/DELETE
  `dysfonctionnements/[id]` → `dysfonctionnements.validation` (boutons masqués côté front pour les autres) ;
  `types-incidents` : GET exige une connexion (était public), POST → `incidents.ecriture` (le formulaire de
  déclaration propose « Nouveau type »), PUT/DELETE → `incidents.modification` ; uploads Cloudinary alignés
  sur la route appelée ensuite (campagnes → `prestataires.ecriture`, prestataires → `prestataires.lecture`,
  incidents → `incidents.ecriture`).
- Le refresh token n'est plus renvoyé dans le JSON de login/refresh (il reste dans le cookie httpOnly ; le
  renvoyer le rendait lisible par un script injecté). Le front ne l'utilisait pas.
- `/api/docs` et `/api/docs/ui` : 404 en production sauf `ENABLE_API_DOCS=true` (carte complète de l'API).
- `proxy.ts` couvre toutes les pages privées (avant : seulement `/dashboard/*`). Bloc de redirection « / »
  retiré (jamais exécuté, le matcher ne couvrait pas « / »).
- Supprimés : `api/rapports/route.ts` et `api/materiels/inspection/route.ts` (renvoyaient `{status:"ok"}`),
  page orpheline `app/dashboard/dashboard/admin/types-incident` (hors layout protégé, liée nulle part) et
  son `AddTypeIncidentForm`. `videotest.mp4` retiré du suivi git (`*.mp4` ignoré).
- Dépendances : next 16.1.4 → 16.4.6 (la branche 16.1 n'a pas les correctifs), zod 4.6.7, joi 18.3.2,
  mammoth 1.13, overrides pnpm pour `@xmldom/xmldom` et `browserslist`. Audit : 78 → 4 vulnérabilités, 0
  critique. Restent `xlsx` (pas de correctif publié ; ne lire que des fichiers de confiance) et
  `effect`/`deepmerge-ts` (CLI Prisma seulement, partiront avec Prisma 7).

**Front :**
- `ConfirmProvider` + `useConfirm()` remplacent les 5 `confirm()` natifs (thème sombre, clavier) ; les 3
  `alert()` du rapport PDF passent en toast.
- `app/(dashboard)/error.tsx`, `app/global-error.tsx`, `app/not-found.tsx` : plus d'écran d'erreur brut.
- 34 boutons à `title` seul reçoivent un `aria-label` ; utilisateurs : 20 par page au lieu de 7.

**Qualité :** ESLint à 0 erreur et bloquant en CI. `react-hooks/set-state-in-effect` (57 cas, chargement
de données dans useEffect) passé en avertissement le temps de migrer vers SWR/TanStack Query ; corrigés :
`prefer-const`, fonctions utilisées avant déclaration (stopCamera, fetchOptions), `Date.now()` au rendu.

**Reste à faire :** purge de l'historique git (dump SQL) + rotation des secrets JWT ; montants `Float` →
`Decimal` ; CSP ; migration du chargement de données ; découpage des gros composants ; pagination des API
appels/incidents.

---
## 2026-11-19 — Paiements superviseur : corrections de calcul

**Règle confirmée par l'utilisateur :** montant = tarif journalier du service × tous les jours calendaires de
la période (bornes incluses, week-ends compris). Un paiement par superviseur et par période.

**Corrigé (`lib/business/paiementSuperviseur.ts`) :**
- Jours comptés à l'heure du Bénin (UTC+1) : le serveur tourne en UTC et les dates de campagne sont à minuit
  local (23:00Z la veille), un changement fait le soir pouvait tomber sur le mauvais jour.
- Changement de superviseur en cours de campagne : l'ancien était compté depuis le début de la CAMPAGNE, faux
  dès le deuxième changement. Il est maintenant compté depuis le début de SA période.
- Changement après la fin de campagne : l'ancien était payé au-delà de la fin et le nouveau recevait 1 jour.
  C'est maintenant une correction (le nouveau reprend la période de l'ancien), refusée si elle est déjà payée.
- Retrait du superviseur : annulait tout. Il est maintenant payé pour les jours faits (jusqu'à la veille),
  annulé seulement avant le début, inchangé après la fin.
- Un paiement PAYÉ ou PARTIEL n'est plus jamais modifié : note « Trop-perçu à régulariser » pour les jours
  en moins, paiement complémentaire pour les jours en plus.
- Nouveau `recalculerPaiementsSuperviseur` appelé quand les dates ou le statut d'une campagne changent (PUT
  campagne, changement de statut) : le premier paiement suit le nouveau début, le dernier la nouvelle fin,
  montants recalculés ; campagne annulée → paiements en attente annulés.
- Le superviseur de la campagne n'est enregistré qu'après la mise à jour des paiements (un refus laisse la
  campagne inchangée).

**Reste à faire côté données :** les tarifs superviseur des services sont à 0 F (sauf SERVICEJOUR) : tout
paiement superviseur créé vaut 0 F tant qu'ils ne sont pas renseignés dans la fiche de chaque service.

---
## 2026-11-19 — Données de démonstration (base Supabase de test)

**Pourquoi :** les données de la base de test étaient presque toutes passées (34 campagnes terminées sur 35),
impossible de tester les campagnes en cours, les paiements en attente ou le périmètre des superviseurs.

`scripts/seed-demo.ts` ajoute un jeu réaliste centré sur le 19/11/2026 (Cotonou, FCFA) : 8 comptes de test
(un par rôle, 4 superviseurs, mot de passe `Demo@2026`), 8 clients, 8 lieux, 151 prestataires, 15 campagnes
(en cours, planifiées, terminées, annulée, un renouvellement, une campagne sans superviseur, un changement de
superviseur le 14/11), affectations, paiements (en attente, partiels, payés, annulés), vérifications
matérielles, rapports journaliers, une fiche de suivi, appels et incidents. Ajoute aussi les configurations
de paiement manquantes (sans écraser les existantes). Repérage : e-mails `@demo.camptrack.bj`, prestataires
`DEMO-…`. `scripts/seed-demo-nettoyage.ts` supprime tout ce jeu. Migrations du 17 et du 18/11 appliquées sur
Supabase le même jour. **Ne pas lancer sur la base de production.**

---
## 2026-11-19 — Permissions campagnes : périmètre du superviseur, modification, superviseur, vérification matériel

**Pourquoi :** plusieurs droits cochés dans l'écran Rôles n'avaient aucun effet, et un superviseur voyait
toutes les campagnes.

**Causes trouvées :**
- Liste et détail des campagnes : aucun filtre pour les rôles « restreints à leurs campagnes ». Seule
  l'écriture l'appliquait.
- Liste des campagnes : bouton « Modifier » réservé à l'admin (`canEdit = isAdmin`), quel que soit le droit.
- PUT campagne : nom, client, service, lieu, dates et quantités réservés à `type_user === ADMIN` en dur.
- Vérification matériel (POST / PUT `/api/materiels-cases`) : tout non-admin devait être le superviseur
  de la campagne, même un contrôleur à qui l'admin avait donné `materiels_cases.ecriture`.
- Fiche campagne : les boutons (assigner, statut, photo, EquiTrack, vérification matériel, désinstallation,
  renouvellement) dépendaient tous de `campagnes.modification` alors que l'API demande `prestataires.ecriture`,
  `materiels_cases.ecriture`, `desinstallation.ecriture` ou `campagnes.renouvellement`.
- Aucun champ superviseur dans le formulaire de modification ; la route qui le change (et répartit le
  paiement) n'était appelée nulle part. Le formulaire de création chargeait les superviseurs via
  `/api/users`, réservé à l'admin.

**Règles retenues (validées par l'utilisateur) :**
- Rôle restreint (profil superviseur, réglage « restreindre aux campagnes ») : voit les campagnes dont il est
  le superviseur actuel, **et en lecture seule** celles qu'il a supervisées avant un changement (paiement
  superviseur non annulé = jours effectués). N'écrit que sur sa campagne actuelle.
- `campagnes.modification` : description, objectif, statut, image, fichiers.
- Nouveau `campagnes.modification_infos` : nom, client, service, lieu, dates, quantités, type, proforma.
- Nouveau `campagnes.superviseur` : changer le superviseur (formulaire de modification ou PATCH dédié).
- Les deux nouveaux droits ne sont donnés à aucun rôle existant (admin seul par défaut), attribuables dans
  l'écran Rôles.

**Mise en œuvre :** `lib/rbac/perimetreCampagnes.ts` (`estRestreintASesCampagnes`, `filtreCampagnesVisibles`,
`peutVoirCampagne`) + `requireCampagneLecture` dans le middleware. Appliqué à toutes les routes
`/api/campagnes/[id]/…`, au rapport client, aux listes (campagnes, arbre, calendrier, statistiques, client,
lieu, désinstallation, rapports journaliers multi-campagnes), aux photos terrain, vidéos et vérifications
matérielles. Changement de superviseur factorisé dans `lib/business/changementSuperviseur.ts` (paiement de
l'ancien jusqu'à la veille, du nouveau à partir du jour). Nouvelle route `GET /api/campagnes/superviseurs`.
Front : `peutAgirSurCampagne(permission, idSuperviseur)` dans AuthContext ; chaque bouton demande le même
droit que sa route. Upload des photos de vérification matériel : `materiels_cases.ecriture` (avant : tout
utilisateur connecté). Désinstallation : un superviseur ne peut désinstaller que sur sa campagne.

**Non modifié volontairement :** rapports journaliers, arrêts, photos terrain et envois vidéo restent
modifiables par leur auteur ou l'admin (règle de propriété, pas de permission). Statistiques globales du
tableau de bord non filtrées.

---
## 2026-11-19 — Fiche de suivi terrain : saisie avant génération + enregistrement en base

**Pourquoi :** ne plus compléter la fiche à la main après impression. La personne qui génère le rapport client
(services sans véhicule) remplit les champs dans la fenêtre de génération ; ils sont imprimés dans la fiche et
gardés sur la campagne pour être retrouvés plus tard.

**Base :** table `fiches_suivi_campagne` (modèle `FicheSuiviCampagne`, une ligne par campagne, suppression en
cascade avec la campagne), migration `20261119143935_fiche_suivi_campagne` (création de table uniquement,
appliquée au démarrage du conteneur). Champs texte : heures de début/fin, itinéraire, matériel, état avant,
état après, visibilité, réaction du public, incidents, recommandations, retards, commentaire ; `flux`
(FAIBLE / MOYEN / ELEVE) ; `id_utilisateur` = dernière personne à l'avoir modifiée.

**API :** `GET` / `PUT /api/campagnes/[id]/fiche-suivi`, même droit que le rapport client
(`statistiques.lecture`) : c'est la personne qui génère le rapport qui remplit la fiche. `PUT` nettoie la
saisie (`lib/fiche-suivi.ts` : champs connus, 2 000 caractères max, vide → null). `GET /api/rapports/campagne/[id]`
renvoie aussi `fiche.saisie`.

**Interface :** le bouton « Rapport client » charge d'abord les données (« Préparation… »). Pour un service sans
véhicule, la fenêtre « Personnaliser le rapport » s'élargit avec le formulaire (`FicheSuiviForm`), pré-rempli
avec la dernière saisie, sinon avec les valeurs calculées (heures des rapports journaliers, matériel Equitrack,
itinéraires). Bouton « Enregistrer et générer » : si l'enregistrement échoue, rien n'est généré et le
formulaire reste ouvert. Le format avec véhicule ne change pas.

**PDF :** saisie prioritaire sur les valeurs calculées ; un champ vide reste une ligne pointillée, et la
mention « à compléter à la main » n'apparaît que s'il en reste. Section 4 en pleine largeur et sécable : un
long texte continue sur une page de suite au lieu de déborder. Les caractères absents d'Helvetica (flèches,
guillemets typographiques, emojis) sont convertis ou retirés. Cadres « Visa » retirés.

---
## 2026-11-18 — Paiements : un droit par action

**Pourquoi :** `paiements.ecriture` couvrait à lui seul la création d'un paiement tiers, l'enregistrement
d'un versement, le « Payer » des superviseurs, la création ou modification d'une facture et le téléversement
de son justificatif. Impossible de donner la saisie des factures sans donner aussi le droit de marquer des
paiements payés. Avec `paiements.lecture`, on avait aussi l'export Excel complet et les factures. Côté
interface, « Paiement tiers », « Exporter » et « Associer une facture » s'affichaient sans vérifier aucun droit.

**Quoi :**
- Nouvelles permissions (module Paiements) : `paiements.export`, `paiements.creation`, `factures.lecture`,
  `factures.ecriture`, `factures.suppression`. Libellés précisés pour `paiements.ecriture` (versement / marquer
  payé), `paiements.suppression` (annuler un paiement en attente) et `paiements.lots_validation`.
- Routes : export → `paiements.export` ; `POST /api/paiements` (paiement tiers) → `paiements.creation` ;
  `GET /api/factures[/id]` → `factures.lecture` ; `POST`/`PATCH /api/factures`, `POST /api/factures/upload`
  → `factures.ecriture` ; `DELETE /api/factures/[id]` → `factures.suppression`.
- Interface : chaque bouton suit son droit. Cases à cocher et « Associer une facture » (paiements et
  superviseurs) → `factures.ecriture`. Onglet et page Factures → `factures.lecture`.
- Migration `20261118090000_permissions_paiements_factures` (données seulement) : chaque nouveau droit est
  donné aux rôles (personnalisés compris) et aux clés API qui avaient le droit qui le couvrait. **Personne ne
  perd ni ne gagne d'accès au déploiement.** Les nouveaux droits ne servent qu'à restreindre ensuite depuis
  l'écran Rôles.
- Inchangé : `PUT /api/paiements/[id_campagne]/[id_prestataire]` (mise à jour en masse du statut, sans
  versement) reste admin seul. Aucun écran ne l'appelle.

---
## 2026-11-18 — Utilisateurs « existe déjà », page Factures, filtre campagne des paiements

**Pourquoi (utilisateurs) :** à la création, l'interface affichait « ajouté » puis « Erreur lors de l'ajout », et
l'utilisateur n'apparaissait pas dans la liste. Au nouvel essai : « existe déjà ». Cause : `AddUserModal` faisait
le `POST`, puis `UserTable.handleAddUser` refaisait un second `POST` (sans mot de passe → 400). Deuxième cause :
`nom_utilisateur` (`@unique`) était dérivé du préfixe de l'email, donc `jean@gmail.com` et `jean@reseaupub.com`
entraient en collision (P2002 → message générique).

**Quoi :**
- Second `POST` supprimé ; l'utilisateur créé est ajouté en tête de liste.
- `nom_utilisateur` suffixé (`jean2`, `jean3`…) s'il est pris, avec nouvelle tentative en cas de création simultanée.
- Emails normalisés en minuscules (schémas Joi). Unicité et login **insensibles à la casse**. Vérifié avant sur
  Supabase : aucun doublon de casse ni email avec majuscules (le VPS n'a pas été vérifié).
- « Supprimer » = désactivation : l'email reste pris. Les comptes désactivés sont maintenant marqués dans la liste
  avec une action **Réactiver**, et la création renvoie un message explicite si l'email appartient à un compte désactivé.
- `PUT /api/users/[id]` : unicité de l'email (hors soi-même) et de `nom_utilisateur` contrôlées avant écriture.
- `handleApiError` P2002 : le message nomme le champ en conflit quand Prisma le fournit.

**Paiements :**
- Nouvel onglet **Factures** (`/paiements/factures`) : liste avec recherche (n° facture, fournisseur, prestataire,
  plaque, campagne, superviseur), bénéficiaires et montant lié. Le détail (`FactureDetailModal`) liste chaque
  paiement avec son prestataire, sa campagne, son service, son montant et son statut, et signale l'écart avec le
  montant de la facture. Le badge facture du tableau Paiements ouvre ce même détail.
- Le filtre campagne de la page Paiements reprend `CampagneLotPicker` (badge service, renouvellements repliés,
  recherche), avec la nouvelle option `allowClear` (« Toutes les campagnes »). Il charge toutes les pages :
  l'ancien `limit=500` était plafonné à 200 par l'API, les campagnes suivantes manquaient.
- Recherche libre partagée liste/export (`lib/business/paiementRecherche.ts`), mot par mot : ajoute plaque,
  n° de campagne, service, entreprise du client, n° de facture et description.
- L'export Excel applique aussi le filtre « avec / sans facture » (ignoré jusqu'ici).

---
## 2026-11-18 — Rapport client sans véhicule : fiche de suivi terrain + preuves par prestataire

**Pourquoi :** le client veut, pour les services sans véhicule (vélos, flyers, moving board, hôtesses…), une
« Fiche de suivi & rapport — Campagne terrain » imprimable, complétée à la main sur le terrain, suivie des
preuves de déploiement (prestataires, montants, photos).

**Nouvel ordre des pages (sans véhicule) :** page de garde → fiche de suivi (2 pages) → preuves de
déploiement (une carte par prestataire : photo finale, nom, prénom, montant ; 4 par page ; total en bas) →
récapitulatif des montants (tableau) → conclusion. La page « Indicateurs clés » est retirée de ce format,
puisque la fiche la remplace. Le format avec véhicule ne change pas.

**Fiche (`components/reports/FicheSuiviTerrain.tsx`)** : cinq sections (informations générales, équipe
terrain, détail du déploiement, observations terrain, preuves). Ce que la plateforme connaît est pré-rempli,
le reste donne des lignes pointillées ou des cases à cocher :
- client, nom, période, superviseur et son téléphone, nombre d'agents (affectations non annulées), quantité
  (`quantite_service`), type de support (`getServiceSupport` : Flyers, Vélos, Moving board…) ;
- zone / lieux : lieu de la campagne, plus les lieux des itinéraires et des arrêts des rapports journaliers ;
- heures de début et de fin : la plus tôt et la plus tardive des rapports journaliers, sinon à remplir ;
- itinéraire : itinéraires des rapports journaliers, sinon à remplir ;
- matériel utilisé et état après déploiement : équipements Equitrack de l'affectation (`equitrack_equipment_nom`,
  `return_condition`) s'il y en a, sinon à remplir ;
- photo Oui/Non (photo d'affichage, photo terrain ou photo d'arrêt) et vidéo Oui/Non (vidéo envoyée en entier),
  cochés automatiquement ;
- flux observé (Faible / Moyen / Élevé), visibilité, incidents, recommandations, retards : à la main.
  Réaction du public et commentaire : à la main pour l'instant. Le PDF affiche déjà `reactionPublic` et
  `commentaire` s'ils sont fournis, prévus pour une future saisie sur la plateforme.
- Ajout non demandé : deux cadres « Visa du superviseur » et « Visa du client » sous la section 5 (retirés le
  2026-11-19).

**API** : `GET /api/rapports/campagne/[id]` renvoie `fiche` (calculée seulement sans véhicule : 3 requêtes de
plus) et, pour chaque prestataire, `photo` (photo finale en URL absolue). Le bouton précharge ces photos.
**react-pdf** : `Font.registerHyphenationCallback` désactive la coupure des mots avec tiret (« DÉ-PLOIEMENT »).
Le réglage est global à tous les PDF générés après le chargement du module.

## 2026-11-18 — Rapport client (format tableau) : annulés, montants, hôtesses, page de garde

**Pourquoi :** points relevés à la relecture du format tableau (services sans véhicule) livré le 2026-11-17.

**Quoi :**
- **Affectations annulées exclues** du tableau, du total et du compteur « déployés » des indicateurs clés,
  pour que les deux pages donnent le même chiffre. Le format avec véhicule ne change pas.
- **Montant à payer** : somme de **tous** les paiements non annulés de l'affectation (`montantAPayer`, calculé
  par `GET /api/rapports/campagne/[id]`). Avant, seul le premier paiement était lu (`paiement[0]`) : un bonus
  ou un second paiement manquait au total.
- **Hôtesses** : un service dont le nom contient « hôtesse » a maintenant ses propres libellés (« Hôtesses »,
  accordés au féminin : prévues, déployées), au lieu du générique « Prestataires ».
- **Page de garde** : la description ne parle plus de « preuves visuelles », puisque ce format n'a pas de photos.
  Sans image choisie, sans image de campagne ni de service, et sans image propre au service (hôtesses ou
  service inconnu), l'image par défaut du tricycle n'est plus affichée : la page reste sur son fond de couleur.
  Pour avoir une image, on peut en téléverser une sur la campagne ou sur le service.
- Pas de dédoublonnage : un prestataire ne peut être affecté qu'une fois par campagne (clé
  `id_campagne + id_prestataire`).

## 2026-11-17 — Rôles : routes encore verrouillées « admin » malgré les permissions

**Pourquoi :** un superviseur à qui on avait donné « Modifier un prestataire » recevait « Accès refusé - Admin
requis ». `PUT` et `DELETE /api/prestataires/[id]` appelaient `requireAdmin`, qui ne regarde que le rôle ADMIN
et ignore la matrice de permissions. Le rôle Superviseur par défaut avait pourtant déjà
`prestataires.modification` dans le catalogue. Côté interface, les boutons Modifier et Supprimer suivaient
`prestataires.ecriture` (« Créer / Assigner »), ce qui n'est pas la bonne permission.

**Quoi :** chaque route `requireAdmin` passée en revue (17 au total).
- Passées sur la permission du catalogue (`requirePermission`) :
  - prestataire : `PUT` → `prestataires.modification`, `DELETE` → `prestataires.suppression` ;
  - `POST /api/campagnes/manual` → `campagnes.ecriture` ;
  - configurations de paiement (`POST`, `PUT`, `DELETE`) → `configurations_paiement.ecriture` ;
  - `DELETE /api/factures/[id]` et `DELETE /api/paiements/detail/[id]` → nouvelle permission `paiements.suppression`.
- Nouvelles permissions `paiements.suppression` et `prestataires.modification_momo`, attribuées à **aucun**
  rôle par défaut : l'admin seul les a, et on peut les donner depuis l'écran Rôles. Aucun rôle existant ne
  gagne de droit sans le vouloir.
- **Compte MoMo protégé** : ouvrir la modification de fiche aux superviseurs aurait permis de rediriger les
  paiements d'un prestataire. Changer `numero_momo` ou `nom_compte_momo` demande donc
  `prestataires.modification_momo`. La règle est contrôlée par l'API (seul un vrai changement de valeur est
  bloqué) et les champs sont grisés dans le formulaire.
- Interface alignée sur les mêmes permissions que les routes : boutons Modifier et Supprimer d'un
  prestataire, annulation d'un paiement en attente, « + Campagne manuelle » (visible jusqu'ici pour tous),
  remplacement de la photo d'affichage depuis l'agrandissement (réservé à l'admin, alors que « Ajouter
  photo » appelle la même route).
- **Volontairement réservés à l'admin**, sans changement : gestion des utilisateurs (`/api/users/*`), export
  d'administration, réaffectation du superviseur d'une campagne (un superviseur ne doit pas se réaffecter une
  campagne), vidéo originale, et `PUT /api/paiements/[id_campagne]/[id_prestataire]` (ancienne route que
  l'interface n'appelle plus).

## 2026-11-17 — Rapport client : format tableau pour les services sans véhicule

**Pourquoi :** pour les vélos, les moving boards, les hôtesses, etc., la page « Numéros matricules » n'a pas de
sens (pas de plaque), et l'album d'une photo par page n'est pas ce que le client attend. Il faut plutôt la
liste des prestataires avec le montant à payer.

**Quoi :**
- Le format est choisi par le réglage du service **`necessite_vehicule`**, pas par son nom. Avec véhicule
  (Tricycle, Mini bus, VTC), le rapport ne change pas : immatriculations, puis une photo par page. Sans
  véhicule : couverture, indicateurs clés, **tableau des prestataires** (N°, nom, prénom, montant à payer,
  14 lignes par page, total sur la dernière page), conclusion. Pas de page matricules, pas de photos.
  Un nouveau service suit automatiquement son réglage.
- Le montant affiché est le montant final du paiement (`paiement_final`, après sanctions).
- `GET /api/rapports/campagne/[id]` renvoie `necessiteVehicule`. Le bouton ne précharge plus les photos
  dans le format tableau.
- Montants formatés avec une espace simple comme séparateur de milliers : `toLocaleString("fr-FR")` produit
  une espace fine que la police du PDF n'affiche pas.
- **Pas d'âge** : aucun champ âge ni date de naissance n'existe sur les prestataires. Décidé de s'en passer
  pour l'instant. Pour l'ajouter plus tard : champ personnalisé `age` par service, ou colonne `date_naissance`.

## 2026-11-17 — Paiement groupé : sélecteur de campagnes (service, renouvellements, recherche) + recherche prestataires

**Pourquoi :** dans « Nouveau paiement groupé », la liste des campagnes ne montrait que les noms. Deux campagnes
de même nom mais de services différents se confondaient, les renouvellements étaient mélangés aux campagnes
d'origine, et il n'y avait pas de recherche. La liste des prestataires n'était pas non plus filtrable.
Autre problème : le modal demandait `limit=500` alors que `GET /api/campagnes` plafonne à 200. Au-delà des
200 campagnes les plus récentes, les autres n'apparaissaient jamais.

**Quoi :**
- Nouveau `components/paiements/lots/CampagneLotPicker.tsx` : le service est affiché en badge devant chaque
  campagne. Les renouvellements sont regroupés, repliables, sous leur campagne d'origine : la chaîne est
  remontée jusqu'à la racine, donc un renouvellement de renouvellement est rangé lui aussi sous l'origine.
  La recherche porte sur le nom, le service, le client et le numéro, sans tenir compte des accents. Un
  renouvellement qui correspond déplie automatiquement son groupe.
- `LotPreparationModal` charge toutes les pages de campagnes, 200 par 200.
- Recherche de prestataires (nom, contact, numéro MoMo, nom du compte). Elle sert **seulement à naviguer** :
  un paiement coché mais masqué par la recherche reste dans le lot, et le pied du modal l'indique. Le
  filtre par type, lui, délimite toujours le lot, comme avant.

## 2026-11-17 — Rapport client : photos du dossier prestataire retirées ; auto-release ; logs de jetons

**Rapport client — photos.** Pour un prestataire, le rapport affichait sa photo de profil ou de véhicule
au lieu de (ou en plus de) la photo finale après affichage. `GET /api/rapports/campagne/[id]` ajoutait aux
« preuves photos » les 4 dernières photos de la fiche du prestataire (`prestataire_photos`), et le commentaire
les présentait à tort comme des « photos terrain ». Seule `image_affiche` (photo finale de l'affectation) est
désormais utilisée. Un prestataire sans photo finale n'a donc plus de page photo, mais il reste dans le
récapitulatif des plaques.

**Auto-release.** `autoReleaseProviders` cherchait les affectations expirées en `ACTIF` **ou** `INACTIF`, puis
les clôturait… en `INACTIF`. Les mêmes affectations (environ 1300 en prod) étaient retraitées à chaque passage,
avec des chiffres identiques dans les logs à chaque fois. La recherche ne prend plus que `ACTIF`.
`INACTIF` reste le statut de clôture, comme dans le reste du code (désinstallation, vérification matériel).

**Logs.** `requireAuth` n'écrit plus `❌ Token invalide` avec la pile d'appels pour un jeton simplement expiré,
qui est un cas normal (le front le renouvelle). Les jetons réellement invalides restent journalisés.
Non corrigé, car ça ne vient pas du code : les `Failed to find Server Action "x"` sont des scanners
automatiques (l'app n'a aucune Server Action).

## 2026-11-17 — Rapports PDF : image de garde de la campagne partout + personnalisation du rapport d'activité

**Pourquoi :** l'image de garde téléversée sur la page d'une campagne (« Image de couverture du rapport »)
devait servir à tous ses rapports. En réalité, seul le rapport client la lisait. Le rapport global, le rapport
d'un jour et le rapport photos terrain passaient directement de l'image choisie dans le modal à l'image
par défaut du service. Le rapport d'activité de la journée (multi-campagnes) n'avait pas de modal de
personnalisation du tout.

**Quoi :**
- Ordre de priorité de l'image de garde, le même pour tous les rapports : image choisie dans le modal →
  image de la campagne → image du service → image par défaut.
- `prechargerImageCouverture` (`lib/pdf-image-loader.ts`) précharge cette image via le proxy, en 1600 px
  (au lieu de 800 pour les photos). Sans ce préchargement, elle sort noire ou absente dans le PDF.
  `prechargerImagesTerrainRapport` précharge aussi `imageCouverture`.
- Rapport global et rapport d'un jour : `CampagneRapportsJournaliers` reçoit `imageCouverture` depuis
  `DetailCampagne`, et `Cover` (`RapportFinalPDF.tsx`) accepte `customCoverImage`.
- Photos terrain : `GET /api/photos-terrain/rapport` renvoie `imageCouverture` quand une campagne est
  sélectionnée. La campagne est maintenant lue une seule fois au lieu d'une fois par type de rapport.
  Sans campagne sélectionnée, c'est l'image par défaut du service qui s'applique, faute de campagne unique.
- Rapport d'activité de la journée : le bouton « Télécharger » ouvre le modal de personnalisation. La
  couleur d'accent remplace le rouge codé en dur. Une page de garde n'est ajoutée que si une image est
  choisie : le rapport couvre plusieurs campagnes, il n'y a donc pas d'image de campagne à réutiliser.

## 2026-11-16 — Lots de paiement : passage au contrat Proforma `lots-paiement` (ligne de budget)

**Pourquoi :** Proforma impute désormais toute sortie d'argent d'une campagne qui a un budget à une ligne
de ce budget (plafond, solde de caisse, séparation des tâches). CampTrack appelait une route
`depenses-groupees` que Proforma n'a jamais exposée : la validation d'un lot ne pouvait pas aboutir.

**Quoi :**
- `enregistrerLotPaiement` (`lib/integrations/proformaClient.ts`) appelle
  `POST /api/integration/cash-journal/lots-paiement`. Le corps est construit par `construireLotProforma` :
  `reference` du lot (clé anti-doublon), `proformaId`, `cashRegisterId`, `ligneBudgetId` si budget,
  `comptableEmail` (email de la personne qui valide), `modePaiement: MOBILE_MONEY`, `datePaiement`,
  `montantTotal`, puis `lignes[{reference, beneficiaire, numero (n° MoMo), montant, libelle}]`.
  Les réponses 201 et 200 (`deja: true`) sont traitées comme un succès. Les messages 400/404 sont affichés
  tels quels. Un 401 devient une 502 : il ne doit pas déconnecter l'utilisateur. Délai d'attente de 30 s.
- `listLignesBudget` appelle `GET /api/integration/budgets/lignes`. Elle est exposée à l'écran par la
  nouvelle route `GET /api/paiements/lots/[id]/budget`.
- Écran « Marquer le lot comme payé » : résumé (campagne, proforma, bénéficiaires, total, moyen, date),
  ligne de budget obligatoire si la campagne a un budget, lignes au reste insuffisant désactivées, envoi
  bloqué (avec un message) si la campagne n'a pas de proforma ou si le budget n'est pas validé ou clôturé.
- Une proforma liée est maintenant obligatoire pour valider un lot.
- Un lot enregistré dans Proforma mais pas dans CampTrack (erreur locale après l'envoi) peut être revalidé :
  la même référence est renvoyée et Proforma répond « déjà enregistré » sans payer une seconde fois.
  Avant ce changement, un tel lot restait bloqué jusqu'à l'intervention d'un administrateur.

**Pas changé :** le paiement à l'unité passe toujours par `cash-journal/depenses`. Proforma l'accepte encore,
mais le marque « à rattacher » quand la campagne a un budget.

## 2026-11-10 — Lots de paiement : fichier au format MTN MoMo (paiement en masse)

**Pourquoi :** l'opérateur retenu pour les paiements groupés est MTN MoMo, qui attend un modèle précis
(fourni par l'utilisateur) ; le fichier Excel générique ne pouvait pas être importé tel quel.

**Quoi :** nouveau format `MTN_MOMO_XLSX`, devenu le format par défaut des nouveaux lots (les formats
génériques restent disponibles, les anciens lots se retéléchargent dans leur format d'origine). Une feuille
`Feuil1`, sans ligne de titres :
- ligne 1 : `HDR | Saraly | <nombre de transactions> | <montant total> | (vide)` ;
- puis une ligne par transaction : `<n° d'ordre 1, 2, 3…> | MSISDN | 229XXXXXXXXXX | <montant> | <motif>`.
Numéro : 229 + numéro béninois à 10 chiffres commençant par 01 (`numeroMtn` : indicatif +229/00229 accepté,
anciens numéros à 8 chiffres préfixés de 01). Motif : « Paiement prestation <service en minuscules>
campagne <nom de la campagne> ». À la création d'un lot MTN, un numéro non convertible bloque le lot (400,
avec les noms) au lieu de produire un fichier rejeté par l'opérateur. Test : le fichier généré est relu et
comparé cellule par cellule à l'exemple fourni.

**Hypothèse à confirmer :** dans le modèle, les colonnes C et D de la ligne HDR valent toutes deux 3 pour
3 lignes de 1 FCFA ; interprétées comme nombre de transactions (C) et montant total (D).

## 2026-11-09 — Prestataires polyvalents : code et famille des services, services secondaires, fusion des doublons

**Pourquoi :** un prestataire n'appartenait qu'à un seul service ; pour l'affecter à une campagne d'un
autre service, il fallait recréer sa fiche (doublons). Les prestataires des services « à pied » (Vélos,
Moving Board, Sac holographique, Flyers, Affichage indoor) sont interchangeables, mais pas ceux de
Tricycle, Minibus et VTC (champs véhicule différents). Les services avaient aussi besoin d'un code lisible.

**Quoi :** migration `20261109102447_prestataires_polyvalents` (additive) :
- `services.code` unique et immuable (`SRV-001`…), attribué aux services existants par date de création ;
  les nouveaux reçoivent le plus grand numéro existant + 1 (`lib/business/serviceCode.ts`, nouvelle
  tentative en cas de création simultanée).
- `services.famille` (défaut `POLYVALENT`), pré-remplie d'après le nom : `TRICYCLE`, `MINIBUS`, `VTC`
  isolés. Règle unique : un service secondaire doit être de la même famille que le service principal
  (`lib/business/familleService.ts`). Changement de famille refusé (409) tant que des services secondaires
  en dépendent.
- `necessite_vehicule = false` pour les services polyvalents à pied (défaut `true` hérité à la création) ;
  les valeurs véhicule déjà saisies restent en base. Décision : les champs véhicule ne dépendent que du
  service principal.
- Table `prestataire_services_secondaires` (vide), le service principal reste `prestataires.id_service`.

Écran Services : code et famille affichés, famille saisissable à l'ajout/modification. Suppression d'un
service bloquée s'il est service secondaire d'un prestataire. Testé : SQL de la migration rejoué sur un
Postgres embarqué (PGlite) après `0_init` avec les 8 services de prod, tests unitaires du code/famille.

**Services secondaires (étapes 3-4) :** règles centralisées dans `lib/business/servicesPrestataire.ts`
(accès base) et `reglesServicesPrestataire.ts` (pures, partagées avec les formulaires) : même famille que
le principal, champs personnalisés obligatoires de tous les services du prestataire validés ensemble
(même clé sur deux services = une seule valeur), retrait d'un service ou changement de principal refusé
(409) s'il reste une affectation ACTIF/INACTIF sur une campagne de ce service. `POST/PUT /api/prestataires`
acceptent `services_secondaires` (liste complète) ; `POST /api/prestataires/[id]/services-secondaires`
ajoute un service depuis l'affectation. Listes `?serviceId=`, `/api/services/[id]/prestataires`, export
Excel, campagne manuelle et validation d'affectation : « principal ou secondaire ». Modal d'affectation
d'une campagne : section « prestataires compatibles d'autres services » (même famille, ne couvrant pas
encore le service) — à l'assignation, le service leur est ajouté puis ils sont affectés. Fiche, liste,
historique PDF : services secondaires et service de chaque campagne affichés.

**Constat :** `id_verification` n'identifie pas une personne, c'est un numéro d'ordre **par service**
(`generateNextIdOp`). Il ne sert donc pas à détecter les doublons (critère retenu : téléphone normalisé)
et l'idée de le rendre unique globalement est abandonnée.

Testé : règles sur les données Supabase dans des transactions annulées (Vélo→Moving Board accepté,
Vélo→Tricycle et Tricycle→VTC refusés, visibilité par service, proposition « compatible », garde
d'affectation en cours), tests unitaires, `next build`.

Supabase : migrations jusqu'à `20261109102447_prestataires_polyvalents` appliquées le 2026-11-09 après
`migrate resolve --applied 0_init` (la base n'avait pas encore reçu la baseline).

**Fusion des doublons (2026-11-10) :** écran `/prestataires/doublons` (bouton « Doublons » de la liste),
permission `prestataires.fusion` (ADMIN par défaut, attribuable depuis l'écran Rôles). Détection
(`lib/business/doublonsPrestataires.ts`) : même téléphone normalisé (chiffres seuls, indicatif 229 retiré,
anciens numéros à 8 chiffres préfixés « 01 ») dans la même famille — y compris deux fiches du même
service. L'admin choisit la fiche gardée, voit la simulation, confirme. Fusion en une transaction :
affectations déplacées (paiements, transactions, lignes de lot et équipements suivent par
`ON UPDATE CASCADE` de la clé composite), appels/incidents/dommages/photos/fichiers déplacés (les appels,
incidents, photos et fichiers auraient sinon été supprimés en cascade), services du doublon ajoutés en
secondaires, champs vides de la fiche gardée complétés sans rien écraser, fiche indisponible si l'une des
deux l'était, doublon supprimé, copie complète dans `audit_logs` (`FUSION_PRESTATAIRES`). Refus si les deux
fiches sont sur la même campagne ou de familles différentes. Testé sur Supabase en transactions annulées
(12 groupes détectés ; paiement + transaction suivis correctement). « Pas la même personne » masque un
groupe pour la session seulement (pas mémorisé).

## 2026-11-03 — Paiements groupés (lots de paiement)

Avant, chaque prestataire se payait un par un (une transaction, une dépense de caisse Finance). Le paiement
réel se fait désormais en masse dans une app de paiement tierce (pas encore choisie) : CampTrack exporte un
fichier et garde un **lot** (`lots_paiement` + `lots_paiement_lignes`, migration `20261103083155_lots_paiement`).

- **Préparation** (`GET /api/paiements/lots/preparation`) : paiements EN_ATTENTE ou PARTIEL d'une campagne,
  montant = reste à payer. Exclus avec motif : numéro MoMo manquant ou invalide, rien à payer, déjà dans un lot
  en attente. Le serveur revérifie tout à la création et refuse le lot entier si l'aperçu a vieilli, pour que
  le fichier corresponde à l'écran.
- **Lignes figées** : montant, bénéficiaire, numéro et nom du compte MoMo sont copiés à l'export ; le fichier
  est régénéré à l'identique depuis ces lignes (`/fichier`), sans stockage.
- **Verrouillage** : un paiement dans un lot EN_ATTENTE ne peut ni entrer dans un autre lot, ni être payé à
  l'unité, ni être supprimé (sinon double paiement). Verrous mémoire par campagne et par lot contre les
  doubles clics, comme `verrouillerPaiement`.
- **Validation** : un seul appel à Finance (`POST /api/integration/cash-journal/depenses-groupees`)
  avec le total et une ligne nominative par prestataire (bénéficiaire, numéro MoMo, type, montant,
  référence `LOT-…-001`). Finance boucle sur ces lignes, ce qui permet de savoir qui a été payé depuis
  la caisse elle-même. Le contrat est décrit dans `docs/INTEGRATION_FINANCE_PAIEMENTS_GROUPES.md`, et
  la route reste **à créer côté Finance**. Ensuite, une
  transaction par ligne et le statut de chaque paiement, en une transaction base. Si la dépense passe mais
  pas l'écriture locale, le numéro d'écriture est posé sur le lot, ce qui bloque une seconde validation et
  l'annulation (audit `LOT_PAIEMENT_ORPHELIN`).
- **Annulation** : libère les paiements, le lot reste dans l'historique avec son motif.
- **Formats** : `FORMATS_EXPORT` dans `lib/business/lotPaiement.ts` (Excel et CSV génériques). Le format de
  l'opérateur retenu s'y ajoutera sans toucher au reste.
- **Permissions** : `paiements.lots_export` (préparer, exporter, retélécharger : le fichier contient les
  numéros MoMo) et `paiements.lots_validation` (valider, annuler). La migration les donne au
  Comptable, car la synchronisation au démarrage n'ajoute pas de permission aux rôles existants.
- Écrans : onglets Paiements / Paiements groupés, aperçu avec cases à cocher, fiche du lot, badge du lot sur
  les paiements verrouillés.

---
## 2026-11-02 — Rôles dynamiques : revue et corrections de sécurité

**Pourquoi :** la revue du commit `a1714e0` a montré que la matrice éditable n'avait presque aucun effet
côté serveur (88 routes vérifiaient encore la matrice statique `ROLES` : retirer un droit dans l'UI ne
changeait rien, un rôle personnalisé recevait 403 partout), que les clés API créées dans l'UI n'étaient
lues par aucune route `/api/integration/*`, que les permissions sensibles (rôles, clés API, utilisateurs,
paramètres) pouvaient être données à d'autres rôles (ex. en dupliquant ADMIN), et que le repli sur la clé
d'environnement générale aurait ouvert les routes vidéo à la clé proforma.

**Quoi :** `requireRoles(req, ROLES.x.y)` applique désormais la permission `x.y` du rôle en base
(`permissionDuGroupe`, repli statique si l'utilisateur n'a pas de rôle en base ou pour un tableau
littéral) ; test d'égalité catalogue/matrice dans `lib/rbac/catalog.test.ts`. Permissions sensibles
refusées (400) pour tout rôle autre qu'ADMIN et pour les clés API, et ignorées à la lecture si une ligne
en base les donne quand même ; rôle ADMIN non modifiable ; la duplication ne recopie pas les sensibles.
Routes d'intégration branchées sur `verifyIntegrationKeyAsync` (permission requise : `campagnes.lecture`,
`services.lecture`, `videos.lecture`, `videos.analyse`), clé d'environnement acceptée seulement pour sa
propre route. Utilisateurs : rôle inconnu/désactivé refusé, un admin ne peut ni changer son propre rôle
ni se désactiver, désactivation par PUT révoque les sessions, un ancien ADMIN passé sur un rôle
personnalisé perd `type_user=ADMIN`. Garde de page par route (`lib/rbac/pagePermissions.ts`).
Régression corrigée : le superviseur avait perdu `clients.lecture` (catalogue + migration de données
`20261102120000_superviseur_clients_lecture`).

Suite (même jour) : **boutons** passés de `type_user === …` à `hasPermission(...)`, en vérifiant la
même permission que la route appelée ; les écritures clients/lieux/services/campagnes passent de
`requireAdmin` à `requireRoles(ROLES.x.{ecriture,modification,suppression})` (groupes ADMIN seul, donc
inchangé pour les rôles système). `PATCH`/`DELETE`/`GET /api/appels/[id]` n'exigeaient qu'une connexion :
maintenant `appels.ecriture`/`appels.lecture`. **Profil métier** `roles.profil` (migration
`20261102082733_role_profil`) recopié dans `users.type_user` : un rôle personnalisé de profil
Superviseur peut superviser une campagne. Écarts assumés (alignés sur ce que l'API autorisait déjà) : le
contrôleur voit Modifier/Supprimer sur un appel, contrôleur et opérationnel voient « Déclarer un incident »
sur une fiche prestataire. Menu : « Tableau de bord » masqué s'il mène à une page déjà listée ; page
d'accueil = première page accessible si celle du profil ne l'est pas. Éditeur de rôle : sans `key`, changer
de rôle gardait l'état du précédent (risque d'écrire les permissions de A sur B).

Retour de test (même jour) : retirer puis remettre l'accès à une page ne s'appliquait pas. Deux causes :
le cache des permissions (`lib/rbac/service.ts`) pouvait exister en plusieurs exemplaires (un par route
compilée), donc l'invalidation faite par `/api/roles` ne vidait pas celui de `/api/auth/me` → cache mis
sur `globalThis` ; et le front ne relisait les permissions qu'au chargement → `AuthContext` relit
`/api/auth/me` quand l'onglet redevient actif. Vidéos : une URL R2 impossible à signer (`S3_BUCKET`
absent du `.env` local) faisait échouer toute la liste en 500 ; la vidéo sort maintenant sans URL de lecture.

Écran Rôles (même jour) : `RoleMatrixEditor` refait en sections repliables par domaine. Les pages
(`page.*`, ex-section « Navigation » en tête de liste) sont rangées avec les actions de leur domaine
(`page.clients` dans Clients ; tableau de bord dans Statistiques ; pages admin dans Administration), avec
une pastille « Dans le menu / Hors menu ». Barre collante (retour, compteur de modifications non
enregistrées, annuler, enregistrer), paramètres du rôle repliés avec résumé, filtre Toutes / Accordées /
Non accordées, tout déplier/replier, alerte si une page est accordée sans sa permission de lecture (page
vide) ou des actions sans la page (hors menu), confirmation avant de quitter avec des changements.

## 2026-10-29 — Vidéos annotées, lecture sécurisée et finalisation UX

**Pourquoi :** le flux de vidéos annotées devait être fonctionnel du dépôt du worker au rendu côté utilisateur, sans faille de sécurité, avec un état de traitement explicite pour l'utilisateur et sans ambiguïté sur la synthèse de résultats.

**Quoi :** ajout du flux complet de dépôt d'une vidéo annotée : `POST /api/integration/videos/[id]/url-depot` avec validation stricte (`type: "annotee"`, `content_type: "video/mp4"`, taille ≤ 2 Gio), clé R2 calculée sur `analyses/{id_video}/{id_analyse}/annotee.mp4`, et URL PUT signée de 1 heure. Le worker peut maintenant envoyer `cle_video_annotee` sur `POST /api/integration/videos/[id]/analyse` avec validation du préfixe `analyses/{id_video}/`, contrôle d'existence du fichier dans R2, et stockage dans `AnalyseVideo.cle_video_annotee` sans casser les analyses existantes. `GET /api/videos/[id]/lecture` choisit la version annotée pour les utilisateurs standards, la version originale uniquement pour les admins, et renvoie `403` si `?version=originale` est demandé sans droit. L'interface `VideoResultats` affiche le lecteur approprié, le badge « Vidéo analysée — visages et plaques floutés », la légende des classes et le bouton d'affichage de l'originale réservé aux admins.

En parallèle, la galerie de vidéos a été stabilisée pour refléter l'état réel du traitement : si une vidéo est en `EN_ATTENTE` ou `EN_COURS`, le bouton « Analyser » est masqué ou désactivé, et la vidéo est remplacée par un loader circulaire qui démarre à 0 % puis monte jusqu'à 100 % pendant la confirmation de retour de l'API. La fiche détail suit la même logique : le bouton affiche « Analyse en cours » pendant le traitement et ne relance pas l'analyse tant que le worker n'a pas terminé. Les libellés de synthèse sont maintenant affichés en français, avec traduction d'une règle métier définie par défaut si la clé n'existe pas (`pedestrian`, `rider`, `bicycle`, `motorcycle`, `tricycle`, `car`, `van`, `bus`, `truck`, `ad_panel`). La section « Synthèse des résultats » a été séparée de la vue détaillée des comptages pour que l'utilisateur comprenne clairement qu'il regarde un résumé du résultat final.

Le travail a été validé par des tests ciblés sur les routes API concernées et par une vérification TypeScript (`pnpm exec tsc --noEmit --pretty false`), avec les scénarios passés sur : génération de l'URL de dépôt, traitement d'analyse, et lecture sécurisée de la vidéo. Le schéma Prisma existait déjà sur ce point, et le vrai travail était sur le contrat API, la sécurité et l'expérience utilisateur.

## 2026-10-29 — Synthèse globale + détails de classes sur la fiche détail vidéo

**Pourquoi :** l'utilisateur demandait une lecture plus claire du résultat d'analyse : la fiche détail devait garder une synthèse globale lisible tout en exposant aussi le détail complet des classes détectées, sans confondre les agrégats globaux (`Personnes`, `Véhicules`) avec des catégories métier à part entière.

**Quoi :** ajout d'un bloc "Synthèse globale" sur `VideoResultats` regroupant `Personnes`, `Véhicules` et `Panneaux publicitaires`, calculé à partir du payload IA (`personnes`, `vehicules`, `panneaux_publicitaires`, ou fallback sur les sous-catégories `pedestrian`/`rider` et les catégories de véhicules). La vue détaillée conserve ensuite la liste des classes spécifiques détectées (`Piéton`, `Passager 2R`, `Vélo`, `Moto`, `Tricycle`, `Voiture`, `Minibus`, `Bus`, `Camion`, `Panneau publicitaire`), sans réafficher les agrégats globaux dans cette liste. Le bouton de relance de la fiche détail reste cohérent avec l'état réel de la vidéo : masqué ou désactivé pendant `EN_ATTENTE`/`EN_COURS`, avec libellé "Analyse en cours" jusqu'à validation du worker.

**Impact :** meilleure lisibilité pour les utilisateurs métier, séparation nette entre le résumé global et le détail de comptage par classe, sans ambiguïté sur la signification des sommes `Personnes` et `Véhicules`.

## 2026-10-26 — Export Excel des prestataires : droits et traçabilité

**Pourquoi :** l'export donnait à tous les rôles qui lisent les prestataires (EQUIPE, OPERATIONNEL compris)
un fichier de tous les comptes MoMo, qui une fois téléchargé peut circuler hors de l'appli.

**Quoi :** `ROLES.prestataires.export` (ADMIN, SUPERVISEUR, CONTROLEUR, COMPTABLE) pour exporter,
`ROLES.prestataires.export_momo` (ADMIN, COMPTABLE) pour les colonnes MoMo ; bouton masqué pour les autres
rôles ; chaque export écrit `EXPORT_PRESTATAIRES` dans `audit_logs` (utilisateur, nombre de lignes, filtres,
MoMo ou non). Les fiches prestataire affichent toujours le MoMo comme avant. Carte « Utilisateurs » du
tableau de bord non cliquable pour les non-admins (page réservée à l'admin). Liens « Disponibles /
Indisponibles » du tableau de bord : la liste lit maintenant `disponible` dans l'URL.

## 2026-10-26 — Migrations suivies et appliquées automatiquement (audit E9)

**Pourquoi :** les changements de schéma étaient des `.sql` ad hoc appliqués à la main sur Supabase puis
sur le VPS (`docker exec … db execute`). Un oubli cassait la prod (incident du 2026-10-07) et
`image_couverture` allait refaire la même chose. `migrate deploy` tournait déjà au démarrage mais ne
voyait aucun de ces fichiers.

**Quoi :** baseline `prisma/migrations/0_init` (schéma de `main`, généré sans connexion à une base),
puis `20261026000000_add_image_couverture` (`IF NOT EXISTS`, Supabase avait déjà les colonnes).
`infra/start.sh` marque `0_init` appliquée sur une base qui a déjà les tables (sans exécuter son SQL),
lance `migrate deploy`, et écrit dans les logs tout écart restant entre la base et le schéma. Anciens
`.sql` archivés dans `prisma/migrations_archive/sql_ad_hoc_avant_baseline/`. Nouveau script
`pnpm migration:new <nom>` (aucune connexion base) et étape CI qui échoue si le schéma change sans
migration. Procédure : `docs/MIGRATIONS.md`. Supabase vérifiée identique au schéma avant la baseline.
Prod VPS vérifiée (`migrate diff` en lecture seule) : aucune table ni colonne manquante, seulement 12 index
et 3 clés étrangères aux noms donnés par les anciens `.sql` ; `20261026000001_aligner_noms_index` les
renomme aux noms Prisma (seulement si l'ancien nom existe, donc sans effet sur Supabase).

## 2026-10-26 — Corrections avant mise en prod (prestataires, couvertures)

**Pourquoi / quoi :**
- Documents prestataire jamais supprimés de Cloudinary : en `raw` l'extension fait partie du public_id
  et `deleteFromCloudinary` la retirait ; les images envoyées comme documents étaient supprimées en `raw`.
- L'extension des documents venait du nom de fichier envoyé (un PDF renommé `.html` restait `.html`) :
  elle n'est gardée que si elle correspond au format détecté.
- Actif/Passif calculé de trois façons (filtre, liste, détail) qui pouvaient se contredire : une seule
  règle dans `lib/business/statutActivite.ts`.
- Affichage : `&gt;` littéral, `hover:bg-violet-750` inexistant, HEIC refusé côté navigateur sous Windows.

## 2026-10-20 — Nettoyage des fichiers inutilisés

**Pourquoi :** fichiers jamais importés (ni localement ni sur la branche distante au moment du nettoyage),
qui alourdissaient le projet et dont certains écrivaient en base partagée.

**Supprimés :** `test-json.ts` ; composants `campagnes/CampagneTable.tsx` (remplacé par `CampagneTreeTable`),
`campagnes/VerificationMaterielleModal.tsx`, `photos-terrain/PhotoRapportPDF.tsx`, `Layouts/DashboardLayout.tsx`,
`search-form.tsx`, `version-switcher.tsx`, `ui/avatar|collapsible|radio-group|sonner|switch.tsx` ;
`lib/middleware/tokenBlacklist.ts`, `lib/swagger/config.ts` ; scripts `test-export`, `test-etat-vehicule`,
`verify-incident-crud`, `check-notifications` (ce dernier créait des utilisateurs en base). Dépendances retirées
avec eux : `@radix-ui/react-avatar|collapsible|radio-group|switch`, `sonner`, `next-themes`, `swagger-jsdoc`,
`@types/swagger-jsdoc`. `discord.txt` déplacé en `docs/idee-integration-discord.md`.

**Conservés volontairement :** `ui/badge` (fonctionnalité vidéos), `prisma/seeds/notificationRules.ts` (règles
de notification pour une base neuve), `scripts/export-all.ts`, `scripts/gen-pdf-assets.js` (génère
`lib/pdf-assets.ts`), scripts de backfill/correction de données (à rejouer éventuellement sur le VPS).
Tout fichier supprimé reste récupérable dans l'historique git.

## 2026-10-20 — Uploads, refresh token multi-onglets, dépendances (audit M3, M6)

**Pourquoi :**
- Les routes d'upload se fiaient au type MIME déclaré par le navigateur ; `prestataires/upload` et
  `photos-terrain/upload` acceptaient tout `image/*`, SVG avec script compris, et `prestataires/upload`,
  `incidents/upload`, `materiels-cases/upload` n'avaient pas de limite de taille.
- Refresh token : aucune détection de vol. Et avec deux onglets ouverts, si les deux renouvelaient la session
  en même temps, l'un échouait, se déconnectait, et sa déconnexion révoquait le nouveau token de l'autre onglet
  (cookie partagé) → les deux onglets déconnectés.

**Ce qui a changé :**
- `lib/utils/uploadValidation.ts` : format reconnu sur les premiers octets du fichier (JPEG, PNG, GIF, WebP,
  HEIC, PDF, Office). Appliqué aux 6 routes d'upload d'images/fichiers, avec 10 Mo max. HEIC converti en JPEG
  par Cloudinary aussi dans `prestataires/upload` et `photos-terrain/upload` (comme les rapports journaliers).
- `api/auth/refresh` : un token déjà utilisé est accepté s'il a été remplacé il y a moins de 30 s (onglet
  simultané) ; au-delà, réutilisation = vol présumé → toutes les sessions de l'utilisateur fermées et
  `AuditLog` `REFRESH_TOKEN_REUTILISE`. Un token fermé par une déconnexion (présent dans `RevokedToken`) reçoit
  un simple 401. Tests : `app/api/auth/refresh/route.test.ts`.
- Dépendances inutilisées retirées : `swagger-ui-express`, `swagger-ui-react`, `node-fetch`, `jwt-decode`,
  `cookie`, `@types/cookie`, `@vercel/blob`.

**À savoir :** pas de colonne `revoked_at` sur `refresh_tokens` (migration reportée) : la fenêtre de 30 s est
calculée sur la date de création du token le plus récent de l'utilisateur. Une perte réseau pendant un refresh
(réponse perdue, ancien cookie conservé) au-delà de 30 s ferme toutes les sessions de l'utilisateur : c'est le
prix de la détection de vol.

## 2026-10-20 — Email réservé à l'ADMIN, XSS documents Word, CI avant déploiement, routes cron (audit E4, E8, M1, M2)

**Pourquoi :**
- Règle validée : l'email d'un utilisateur ne se change que par l'ADMIN ; le mot de passe par l'utilisateur
  lui-même (page Profil) ou par l'ADMIN (gestion des utilisateurs). Le formulaire email du Profil échouait
  pour les non-admins.
- Le HTML produit par mammoth (.docx) était injecté tel quel : un lien `javascript:` dans un document
  s'exécutait chez chaque lecteur.
- Le déploiement partait en prod à chaque push sur `main` sans aucun test.
- `/api/cron/cleanup` sans protection ; `/api/prestataires/cron` et `/api/notifications/generate`
  comparaient le secret avec `!==` (comparaison non timing-safe).

**Ce qui a changé :**
- `components/profil/profil.tsx` : email en lecture seule (« contactez un administrateur ») sauf pour l'ADMIN.
- `lib/utils/sanitizeDocumentHtml.ts` (dépendance `sanitize-html`) appliqué dans
  `api/documentation/[id]/contenu` : liste blanche de balises, liens http/https/mailto/ancres seulement,
  images en data URI conservées.
- `.github/workflows/ci.yml` (pull requests + appelé par `deploy.yml` avant le build) : `prisma generate`,
  `tsc --noEmit` et `pnpm test` bloquants, ESLint non bloquant. La notification Discord signale aussi un
  échec des vérifications.
- Les trois routes cron utilisent `verifyIntegrationKey(request, "CRON_SECRET")`.

**À savoir :** ESLint deviendra bloquant en retirant `continue-on-error` dans `ci.yml` une fois ses erreurs
existantes corrigées. Les tests Playwright ne tournent pas en CI (base de données nécessaire). Tout appelant
externe de `/api/cron/cleanup` doit maintenant envoyer `Authorization: Bearer <CRON_SECRET>`.

## 2026-10-20 — Paiements, mots de passe, déconnexion (audit E3, E6)

**Pourquoi :**
- Paiements : un double-clic (ou deux comptables en même temps) créait deux dépenses non annulables dans la
  caisse de l'app Finance, rien n'empêchait de payer plus que le dû, et le statut était calculé sur une
  lecture faite avant l'écriture.
- Mots de passe : changer un mot de passe ne fermait pas les sessions ouvertes (refresh token valide 7 j).
  La page Profil appelait `/api/auth/change-password`, route qui n'existait pas : changer son propre mot
  de passe échouait toujours.
- Le bouton de déconnexion du header n'envoyait pas le token d'accès : il n'était pas révoqué.

**Ce qui a changé :**
- `lib/business/paiement.ts` (fichier vide jusque-là) : `calculerStatut`, `verifierMontantTransaction`,
  verrou en mémoire par paiement. `POST /api/paiements/detail/[id]/transactions` : 409 si une transaction est
  déjà en cours sur ce paiement, 400 si le montant dépasse le reste à payer ou si le paiement est soldé (vérifié
  avant l'appel Finance), transaction + statut écrits dans un `$transaction` avec total recalculé en base.
  Si l'écriture locale échoue après l'acceptation par Finance : `AuditLog` `TRANSACTION_ORPHELINE` avec le
  n° d'écriture de caisse, et message demandant de ne pas ressaisir. `TransactionModal` : garde `useRef`
  contre le double-clic.
- `PUT /api/users/[id]/password` (admin) révoque tous les refresh tokens de l'utilisateur.
- Nouvelle route `POST /api/auth/change-password` (page Profil) : mot de passe actuel vérifié, nouveau
  différent de l'actuel, autres sessions fermées (la session en cours est conservée).
- `DashboardHeader` utilise `logout()` d'AuthContext.

**À savoir :** le verrou des paiements est en mémoire (une seule instance, comme l'anti brute-force). Pour
retrouver les dépenses Finance sans transaction CampTrack : `audit_logs` où `action = 'TRANSACTION_ORPHELINE'`.
La page Profil permet aussi de changer son email via `PUT /api/users/[id]`, réservé à l'ADMIN : cela échoue
toujours pour les autres rôles (non corrigé, décision métier en attente).

## 2026-10-20 — Anti brute-force, notifications, en-têtes de sécurité, bouton Renouveler (audit E1, E2, E5)

**Pourquoi :** connexions illimitées (15 échecs d'affilée sans blocage) ; n'importe quel utilisateur
pouvait supprimer / marquer lue la notification d'un autre ; aucun en-tête de sécurité HTTP. Le bouton
« Renouveler » était affiché aux superviseurs alors que l'API le réserve à l'ADMIN.

**Ce qui a changé :**
- `lib/auth/loginRateLimit.ts` + `api/auth/login` : 5 échecs par IP + email ou 20 par IP sur 15 min →
  429 avec `Retry-After`. Une connexion réussie remet le compteur du compte à zéro. `login()`
  (AuthContext) lève alors une erreur dont le message est affiché par les deux pages de connexion.
- Notifications : les 5 routes passent par `requireAuth` (révocation et compte désactivé vérifiés,
  401 au lieu de 500 sur token expiré, plus de message d'erreur interne renvoyé) ; lecture et
  suppression filtrées par `user_id` (404 sinon). `useNotifications` et la page Notifications utilisent
  `apiClient` : le hook faisait son propre `/api/auth/refresh`, qui pouvait entrer en concurrence avec
  celui d'AuthContext et déconnecter l'utilisateur (même cause que l'audit C5).
- `next.config.ts` : `poweredByHeader: false`, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options`,
  `Referrer-Policy`, HSTS en production.
- `DetailCampagne` : bouton « Renouveler » réservé à l'ADMIN.

**À savoir :** les compteurs anti brute-force sont en mémoire : ils repartent à zéro au redémarrage et ne
fonctionnent correctement qu'avec une seule instance de l'app. Derrière le reverse proxy du VPS, l'IP lue
est la première de `x-forwarded-for` : vérifier que le proxy écrase cet en-tête (sinon un attaquant peut le
falsifier pour contourner le blocage par IP ; le blocage par compte reste efficace). Pas encore de CSP.
Tout appel API côté navigateur doit passer par `apiClient`, jamais par un `fetch` qui gère lui-même le refresh.

## 2026-10-20 — Un superviseur ne modifie plus que ses propres campagnes (audit C6)

**Pourquoi :** tout `SUPERVISEUR_CAMPAGNE` pouvait modifier n'importe quelle campagne (infos, statut,
fichiers, affectations de prestataires) et même changer son superviseur, alors que la règle voulue
(`lib/permissions.ts`) est « le superviseur peut modifier la sienne ». Décision validée : seulement les
campagnes où il est le superviseur assigné ; les campagnes sans superviseur sont réservées à l'ADMIN.

**Ce qui a changé :**
- Nouveau `requireCampagneEcriture(req, campagneId, roles)` dans `lib/middleware/authMiddleware.ts`
  (et non dans `lib/permissions.ts`, importé côté navigateur) : ADMIN → tout ; superviseur → 403 si
  `campagne.id_superviseur` n'est pas lui ; 404 si la campagne n'existe pas.
- Appliqué aux écritures de `campagnes/[id]` : PUT, `status` PUT, `fichiers` POST/DELETE,
  `prestataires` POST/PUT/DELETE, `prestataires/[prestataireId]/equipements` POST et `.../photo` DELETE.
- `PUT /api/campagnes/[id]` : seul l'ADMIN peut changer `id_superviseur` (403 sinon).
- `id_superviseur` renvoyé par la liste, l'arbre et le détail des campagnes ; `CampagneTable`,
  `CampagneTreeTable` et `DetailCampagne` n'affichent les actions de modification qu'à l'ADMIN et au
  superviseur assigné.
- Tests : 6 cas `requireCampagneEcriture` dans `lib/middleware/authMiddleware.test.ts`.

**À savoir :** une campagne créée sans superviseur n'est modifiable par aucun superviseur tant que
l'ADMIN ne lui en assigne pas un. Toute nouvelle route d'écriture sous `campagnes/[id]` doit utiliser
`requireCampagneEcriture` plutôt que `requireRoles`. Les rapports journaliers ne sont pas concernés
(le superviseur n'y a pas de droit d'écriture).

## 2026-10-20 — Sauvegarde SQL et export prestataires retirés de git (audit C1, étape 1)

**Pourquoi :** `backups/backup-2026-06-17T10-50-21-731Z.sql` (dump complet : hashes de mots de passe,
refresh tokens, clients, prestataires) et `data/prestataires.xlsx` étaient versionnés.

**Ce qui a changé :** fichiers retirés du suivi (`git rm --cached`, toujours présents sur le disque),
`/backups/` et `/data/` ajoutés à `.gitignore` et `.dockerignore`. Les futures sauvegardes de
`pnpm db:backup` ne seront donc plus commitées.

**Reste à faire :** les fichiers sont toujours dans l'historique git. Il faut purger l'historique
(`git filter-repo --path backups --path data/prestataires.xlsx --invert-paths`), faire un force-push
coordonné avec l'équipe (re-clone ensuite), puis changer `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET`
et faire changer les mots de passe.

## 2026-10-20 — Déconnexions intempestives à l'expiration du token (audit C5)

**Pourquoi :** quand le token d'accès (15 min) expirait sur une page qui lance plusieurs requêtes à la
fois (ou au chargement, avant la fin du refresh initial), chaque requête en 401 lançait son propre
`/api/auth/refresh` avec le même refresh token. Le serveur le fait tourner (usage unique) : le premier
refresh réussissait, les suivants recevaient 401 et `apiClient` appelait `logout()` → retour à la page de
connexion avec « Session expirée » alors que la session était valide.

**Ce qui a changé** (`app/context/AuthContext.tsx`) :
- `checkSession` mutualise le refresh : un seul appel réseau en cours, partagé par tous les appelants.
- Le token est gardé dans une ref (`tokenRef`) et non plus en state : `apiClient` lit toujours le token
  courant, et une requête partie avec un ancien token réessaie avec le nouveau sans relancer de refresh.
- `apiClient` et `logout` ont maintenant une identité stable (ils ne changent plus à chaque refresh) :
  les `useEffect` qui en dépendent ne se relancent plus à chaque renouvellement du token.
- Test : `app/context/AuthContext.test.tsx` (échoue sur l'ancien code, passe sur le nouveau).
- `vitest.config.ts` : `pool: 'threads'` (le pool `forks` plantait sous Windows) et exclusion de `e2e/`.

## 2026-10-20 — Fermeture de 3 routes exposées (audit C2, C3, C4)

**Pourquoi :** failles reproduites par la suite Playwright : n'importe qui pouvait réaffecter le
superviseur d'une campagne, lire la liste des campagnes à désinstaller, et utiliser `/api/image-proxy`
pour faire lire au serveur des URL internes (SSRF).

**Ce qui a changé :**
- `PATCH /api/campagnes/[id]/superviseur` : `requireAdmin` (non utilisée par le front).
- `GET /api/campagnes/finished` : `requireRoles(ROLES.desinstallation.lecture)` (la page passe déjà par `apiClient`).
- `GET /api/image-proxy` : uniquement `https://res.cloudinary.com` et `*.public.blob.vercel-storage.com`,
  réponse `image/*` obligatoire, 15 Mo max, redirections refusées. Volontairement sans auth : les 5 composants
  PDF l'appellent par `fetch` sans token.

**À savoir :** une image hébergée ailleurs ne passe plus par le proxy ; `pdf-image-loader` retombe alors sur
l'URL d'origine (comportement déjà existant en cas d'échec). Pour un nouvel hébergeur d'images, l'ajouter
dans `isHoteAutorise` ET dans `images.remotePatterns` de `next.config.ts`.

## 2026-10-20 — Audit complet + suite Playwright de sécurité

**Pourquoi :** audit demandé (failles, insuffisances, améliorations). Rapport complet et plan d'action
dans `docs/AUDIT_2026-10-20.md`.

**Ce qui a changé :** ajout de Playwright (`playwright.config.ts`, `e2e/audit-securite.spec.ts`) et du
skill projet `.claude/skills/audit-playwright`. Les tests décrivent le comportement sécurisé attendu :
6 sont rouges à date (routes `campagnes/[id]/superviseur` et `campagnes/finished` sans auth, SSRF
`image-proxy`, pas d'anti brute-force, pas d'en-têtes de sécurité, `X-Powered-By`). Aucun code applicatif modifié.

**À savoir :** la suite tourne contre la base du `.env` (Supabase partagée) : elle ne doit jamais écrire
en base. `vitest` doit être lancé avec `--pool=threads` sous Windows (le pool `forks` plante).

## 2026-10-12 — Pages vides dans les PDF rapport journalier / rapport global

**Pourquoi :** des pages ne contenant que l'en-tête et le pied de page apparaissaient à certains
endroits des PDF. Cause reproduite : sur la page « Jour N », la carte des stats est indivisible
(`wrap={false}`) et n'a qu'environ 478pt de haut. Dès que la grille passait sur 2 rangées avec un
libellé de champ personnalisé sur 2 lignes (ex. « Flyers distribués »), la carte dépassait et react-pdf
envoyait le reliquat du bloc (le padding bas, donc du vide) sur une page suivante. Cause secondaire :
sur les pages photos, un itinéraire très long (≈ 20 lieux) faisait passer l'en-tête `JOUR N -
<itinéraire>` sur plusieurs lignes, le bloc photos ne tenait plus et était repoussé de page en page.

**Ce qui a changé** (`components/rapports-journaliers/RapportFinalPDF.tsx`, partagé par les deux PDF) :
- Carte du jour : densité choisie selon le nombre de stats (`JOUR_DENSITES` : normal ≤ 4, compact ≤ 12,
  mini jusqu'à 28) pour qu'elle tienne toujours sur la page ; itinéraire, valeurs et libellés bornés en
  nombre de lignes (`maxLines` + ellipse).
- En-tête de page limité à 1 ligne, nom du lieu à 2 lignes, description de couverture à 4 lignes.
- Page Synthèse du rapport global : cartes plus petites au-delà de 10 indicateurs, valeurs et libellés
  bornés à 2 lignes (une 3ᵉ rangée débordait sur une page de plus).

**À savoir :** tout texte ajouté dans un bloc `wrap={false}` doit rester borné en hauteur, sinon les
pages vides reviennent. Un itinéraire ou une valeur très longs sont désormais tronqués (…) dans le PDF.

## 2026-10-09 — Rapports journaliers : photos iPhone (HEIC) et arrêts ignorés

**Pourquoi :** impossible d'ajouter un arrêt à un rapport avec des photos prises à l'iPhone. L'iPhone
enregistre en HEIC, que Chrome/Edge/Firefox ne savent pas lire : la compression échouait en silence et
renvoyait l'original (3-5 Mo), et sous Windows le fichier arrive souvent sans type MIME, donc la route
d'upload le refusait (« doit être une image »). Même avec une photo JPEG (renvoyée par WhatsApp), le
problème persistait : un arrêt sans nom de lieu était retiré en silence avant l'enregistrement, avec
quand même le message « succès ».

**Ce qui a changé :**
- `components/shared/PhotoZone.tsx` : `compressImage` convertit les HEIC/HEIF en JPEG avec `heic2any`
  (nouvelle dépendance, chargée seulement quand une photo HEIC est ajoutée). Si la conversion échoue, une
  erreur explicite est levée au lieu d'envoyer l'original. `PhotoZone` affiche ces erreurs en toast.
- `RapportJournalierForm.tsx` : une photo inconvertible est ignorée sans faire perdre les autres ; les
  photos sont envoyées une par une (requêtes petites, sous la limite du proxy) ; un arrêt qui a des
  photos mais pas de lieu bloque l'enregistrement avec « Indiquez le lieu de l'arrêt N ».
- `app/api/rapports-journaliers/upload/route.ts` + `lib/cloudinary.ts` : un HEIC est reconnu aussi par
  son extension et stocké par Cloudinary en `jpg` (filet de sécurité si la conversion navigateur n'a pas eu lieu).
- **À vérifier sur le VPS :** aucune limite de taille de requête n'est configurée dans le dépôt. Si un
  Nginx est devant l'app, sa limite par défaut est de 1 Mo (`client_max_body_size`).

---
## 2026-10-08 — Rapports journaliers PDF : heures réelles de début et de fin

**Pourquoi :** le PDF n'affichait que la durée calculée (ex. « 5h »), sans les heures saisies. Demande :
afficher la plage réelle, au format « 10h00 - 15h00 (5 heures) ».

Seuls les rapports journaliers ont des heures de début/fin en base : les rapports qui en affichent
sont donc le rapport d'un jour, le rapport global, et la liste des rapports de la page campagne.

**Ce qui a changé :**
- `lib/utils/plageHoraire.ts` (nouveau) : `fmtPlageHoraire` lit l'heure UTC, comme le formulaire. Fichier
  séparé pour que la liste puisse l'importer sans embarquer `@react-pdf/renderer`. Si une des deux
  heures manque, on affiche la durée seule comme avant.
- `RapportFinalPDF.tsx` : les horaires sont ajoutés sur la ligne de la date, dans le bandeau de la page
  du jour (rapport journalier et chaque jour du rapport global). Volontairement pas sur une ligne à part :
  la carte est en `wrap={false}` et dépasse déjà la hauteur de page quand le service a beaucoup de
  champs personnalisés (react-pdf l'avertit, ce n'est pas nouveau).
- `RapportJournalierPDF.tsx` : sur la couverture, « DURÉE » devient « HORAIRES » avec la plage complète.
- `CampagneRapportsJournaliers.tsx` : la liste affiche la plage au lieu de « 5h ».
- **Génération qui tourne sans fin** : ni `lib/pdf-image-loader.ts` (navigateur → proxy) ni
  `app/api/image-proxy/route.ts` (proxy → Cloudinary) n'avaient de délai max, donc une seule photo qui
  ne répond pas bloquait tout. Ajout de `AbortSignal.timeout` (20 s et 15 s) : en cas d'échec, le
  chargeur retombe sur l'URL d'origine comme pour les autres erreurs. Cause probable, non reproduite en local.

---
## 2026-10-07 — Section Fichiers du détail campagne : upload réparé + nouveaux types

**Pourquoi :** l'ajout de fichier depuis le détail campagne échouait systématiquement — la page envoyait
le fichier en `multipart/form-data` alors que `POST /api/campagnes/[id]/fichiers` n'acceptait que du JSON
avec un lien déjà hébergé (`lien_canva_drive`). Demande en plus : des types Rapport / Facture / Brief
campagne, et un type « Autre » avec libellé saisi librement.

**Ce qui a changé :**
- `app/api/campagnes/[id]/fichiers/route.ts` : le POST accepte maintenant un fichier téléversé (Cloudinary,
  dossier `campagnes/fichiers`, 10 Mo max) ; le format JSON avec lien reste accepté. Les fichiers non-image
  sont envoyés en `raw` avec l'extension dans le `public_id`, sinon l'URL n'a pas d'extension.
- Enum `TypeFichier` : ajout de `RAPPORT`, `FACTURE`, `BRIEF_CAMPAGNE`, `AUTRE`. Les anciennes valeurs
  (`RAPPORT_JOURNALIER`, `RAPPORT_FINAL`, `PIGE`) restent pour les fichiers existants mais ne sont plus
  proposées à l'ajout. Nouvelle colonne nullable `fichiers_campagne.type_autre` (obligatoire côté API
  uniquement quand le type est `AUTRE`, 60 caractères max).
- `DetailCampagne.tsx` : champ « Préciser le type » quand « Autre » est choisi, bouton de suppression d'un
  fichier (l'API DELETE existait mais n'était pas branchée), compteur mis à jour après ajout/suppression.
- `fichiers/[fichierId]/route.ts` : la suppression retire aussi le fichier de Cloudinary (erreurs de
  stockage ignorées ; les liens externes ne sont pas touchés).
- **Migration** : `prisma/migrations/add_type_autre_fichiers_campagne.sql` (additive, idempotente), à
  appliquer via `prisma db execute --file ... --schema prisma/schema.prisma` — pas de `db push`.
  Attention : un code déployé avec l'ancien client Prisma plante en lisant un fichier dont le type est une
  des nouvelles valeurs d'enum — déployer cette version avant d'ajouter des fichiers avec les nouveaux types.

---
## 2026-10-07 — Personnalisation des rapports PDF étendue à tous les rapports

**Pourquoi :** la modale « Personnaliser le rapport » (image de couverture + couleur d'accent, non
persistées) n'existait que pour le rapport client et les rapports journaliers/global de la page détail
campagne. Demande : la proposer partout où un rapport PDF est généré, pour ne plus avoir de rapports
« plats » limités au style par défaut.

**Ce qui a changé :**
- `PhotoTerrainRapportPDF.tsx` : accepte `coverImageOverride` / `accentColor` (couverture, indicateurs,
  intercalaire, fiches indoor, conclusion). Branché aux deux points de génération :
  `PhotoTerrainRapport.tsx` (page Photos terrain) et `CampagnePhotosTerrain.tsx` (détail campagne).
- `ProviderHistoryReport.tsx` + `DownloadHistoryButton.tsx` (historique prestataire) : mêmes props. Seuls
  les éléments décoratifs suivent la couleur d'accent — les couleurs sémantiques (pénalités en rouge, payé
  en vert, badges de statut) restent fixes pour ne pas fausser la lecture. Ce rapport n'a pas d'image de
  couverture par défaut : elle n'apparaît que si l'utilisateur en téléverse une.
- `ReportCustomizationModal.tsx` : textes rendus génériques (plus de mention « campagne »), et une couleur
  saisie à la main invalide retombe sur la couleur par défaut au lieu de produire une palette cassée.
- Non concernés : les exports Excel (pas de mise en page à personnaliser) et `PhotoRapportPDF.tsx`
  (composant qui n'est importé nulle part).
- Aucune migration de schéma, aucun changement d'API.

---
## 2026-10-06 — Page dédiée Vidéos : upload indépendant du rapport journalier + déclenchement manuel de l'analyse

**Pourquoi :** demande d'une page autonome où téléverser une vidéo en choisissant juste une campagne et
un lieu (ou un arrêt précis), consulter toutes les vidéos au même endroit (consolidation — retiré de
l'écran rapport journalier), lancer l'analyse IA via un bouton dédié, et consulter les résultats sur une
page séparée. Décisions actées en amont (AskUserQuestion) : vidéos indépendantes du rapport journalier,
déclenchement d'analyse manuel (pas automatique à la fin de l'upload), circuit R2 multipart, page
résultats construite dès maintenant (coquille branchée sur le vrai schéma, affichera "en attente" tant
que le worker IA n'existe pas).

**Ce qui a changé :**
- **Schéma** (`add_video_independante_rapport.sql`) : `Video.id_rapport_journalier` devient optionnel
  (`ON DELETE SET NULL` au lieu de `CASCADE` — une vidéo ne doit plus disparaître si le rapport associé
  est supprimé, elle est maintenant un objet de premier niveau de la campagne).
- **Nouveau flux d'upload** (`POST /api/videos/upload/init` réécrit) : ne demande plus qu'une campagne et,
  soit un arrêt existant (lieu/rapport dérivés automatiquement de l'arrêt), soit un lieu choisi
  directement (contexte JOURNEE, aucun rapport associé).
- **Déclenchement manuel de l'analyse** (`POST /api/videos/[id]/analyser`, nouveau) : `upload/complete`
  ne crée plus automatiquement l'`AnalyseVideo` — la vidéo reste "non analysée" jusqu'au clic utilisateur.
- Nouvelles routes de lecture : `GET /api/videos` (galerie, filtrable), `GET /api/videos/[id]` (détail +
  historique des analyses/comptages), `GET /api/campagnes/[id]/arrets` (arrêts toutes dates confondues,
  pour le sélecteur). `lib/business/videoLecture.ts` résout l'URL de lecture quel que soit le circuit de
  stockage (Cloudinary direct ou R2 présigné).
- **Uppy abandonné** : la version installée de `@uppy/aws-s3` (v6) utilise une architecture différente
  (client S3mini + callback `signRequest`, le navigateur parle direct à R2) incompatible avec les 5 routes
  déjà construites et testées (le serveur exécute chaque opération S3, conforme au schéma de séquence du
  document de cadrage). Plutôt que de réécrire ce qui marchait déjà, upload multipart piloté directement
  par un hook maison (`hooks/useVideoUpload.ts`, découpage 16 Mio, 3 morceaux en parallèle, XHR pour la
  progression).
- **Consolidation UI** : `AjouterVideoRapportModal.tsx` et toute référence aux vidéos supprimées de
  `CampagneRapportsJournaliers.tsx` — tout passe désormais par la nouvelle page `/dashboard/videos`
  (+ page détail `/dashboard/videos/[id]`), ajoutée au menu latéral.
- **Vérifié par un test de bout en bout** (script jetable, contre la vraie base + le vrai bucket R2) :
  création Video indépendante (`id_rapport_journalier: null`) → upload multipart → finalisation →
  déclenchement d'analyse → relecture façon API → lecture du fichier via URL présignée → nettoyage.
  Les 8 étapes passent sans erreur. `tsc`/`next build` propres.
- **Dette de lint pré-existante, non introduite par ce changement** : la règle
  `react-hooks/set-state-in-effect` (nouvellement stricte dans ce projet) signale déjà
  `components/lieux/LieuTable.tsx` (fichier existant, non touché) pour le même motif "fetch au montage" —
  les nouveaux fichiers de cette page suivent la même convention que le reste du code pour rester
  cohérents, plutôt que d'inventer un correctif isolé qui ne s'appliquerait qu'à eux.
- Aucune action VPS nécessaire au-delà du déploiement normal (migration + redéploiement standard).

---
## 2026-10-02 — Module de stockage S3/R2 (`lib/storage.ts`)

**Pourquoi :** étape 2 du plan de réalisation de `CAMPRACK_ANALYSE_VIDEO.md` (§13) — brique de base dont
dépendront les futures routes d'upload multipart et d'intégration worker. Bucket Cloudflare R2, CORS
(avec `ExposeHeaders: ETag`, indispensable à l'upload multipart) et règle de cycle de vie déjà configurés
côté Cloudflare par l'utilisateur ; variables d'environnement (`S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`,
`S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`) déjà en place en local, noms conformes à ce qui était prévu.

**Ce qui a changé :**
- Ajout des dépendances `@aws-sdk/client-s3` et `@aws-sdk/s3-request-presigner`.
- `lib/storage.ts` (nouveau) : client S3 configuré pour R2 (même API que Cloudinary pour les photos,
  mais pour les vidéos — voir `lib/cloudinary.ts`, convention de style reprise à l'identique). Fonctions
  exportées : `createMultipartUpload`, `getPresignedPartUrl`/`getPresignedPartUrls`, `listUploadedParts`
  (reprise d'un envoi interrompu), `completeMultipartUpload`, `abortMultipartUpload`,
  `getPresignedReadUrl` (1h par défaut), `deleteObject`.
- **Vérifié par un test de bout en bout contre le vrai bucket R2** (script jetable, supprimé après) :
  ouverture d'un upload multipart, PUT d'une part de 5 Mio via l'URL présignée (ETag bien exposé par le
  CORS), finalisation, relecture via URL présignée (contenu identique), suppression — les 6 étapes
  passent sans erreur.
- Aucun changement de schéma, aucune route encore branchée sur ce module (prochaine étape).

---
## 2026-10-02 — Schéma préparatoire au worker IA vidéo (upload R2/S3, file de travaux, comptages, score lieu)

**Pourquoi :** `CAMPRACK_ANALYSE_VIDEO.md` (document de cadrage du volet mesure d'audience par IA)
identifie que Cloudinary ne convient pas aux vidéos longues (plafond 100 Mo/2 Go, coût par crédits) et
propose une architecture worker Python externe + stockage objet compatible S3 (Cloudflare R2 retenu,
MinIO en local) avec upload multipart résumable. Cette entrée couvre uniquement l'étape 1 du plan de
réalisation (§9 du document) : les évolutions de schéma, additives et sans impact sur les circuits
existants — aucune route, aucun worker, aucun stockage encore branché.

**Ce qui a changé (`prisma/migrations/add_video_worker_pipeline.sql`, appliqué en local) :**
- `Video.url_cloudinary` devient optionnelle — coexistence assumée avec l'ancien circuit Cloudinary,
  aucune migration rétroactive des vidéos existantes (décidé en discussion, §14.5 du document).
- `Video` gagne `cle_stockage`, `statut_upload` (enum `StatutUpload`, **défaut `TERMINE`** — pas
  `EN_COURS` comme suggéré littéralement dans le document : le circuit Cloudinary existant crée déjà des
  vidéos entièrement transférées, donc déjà "terminé" ; seul le futur circuit d'upload multipart R2
  devra explicitement passer `EN_COURS` à la création), `upload_id`, `source_supprimee`.
- `AnalyseVideo` gagne les champs de file de travaux (`progression`, `etape`, `heartbeat_at`,
  `tentatives`, `id_worker`, `fps_analyse`, `parametres`) et les clés de fichiers produits
  (`cle_video_floutee`, `cle_video_annotee`, `cle_detections`, `cle_vignette`), + index `[statut, created_at]`.
- Nouvelles tables `ComptageVideo` (comptage normalisé par classe/fenêtre temporelle, nomenclature
  canonique du modèle — `pedestrian`, `rider`, `car`... — pas les libellés français utilisés à l'affichage)
  et `ScoreLieu` (score d'audience agrégé par lieu, référence simple à `Lieu.id_lieu` sans relation Prisma,
  même convention que `Video.id_uploader`).
- Vérifié : migration appliquée en local, `tsc`/`eslint`/`next build` propres, requête de confirmation
  post-migration (vidéos existantes correctement `statut_upload = TERMINE`, `source_supprimee = false`).

**Reste à faire** (suite du plan, pas commencé) : bucket R2 (en cours de configuration par l'utilisateur),
module de stockage S3 partagé, routes d'upload multipart + intégration worker, worker Python lui-même.

---
## 2026-10-01 — Format des itinéraires (📍 → 🚩, Casse de Titre) + correctif rendu PDF

**Pourquoi :** l'itinéraire texte libre (`rapports_journaliers.itineraire`) mélangeait virgules et
apostrophes typographiques comme séparateurs et une casse incohérente entre les lieux. Demande : un format
uniforme `📍 Lieu1 → Lieu2 → ... → LieuN 🚩` partout, une casse uniforme (Casse de Titre) appliquée dès
l'enregistrement des lieux, et un rattrapage automatique des données existantes (y compris les anciens
itinéraires texte libre) — même mécanisme auto-run-once-au-boot déjà établi pour les backfills précédents.

**Ce qui a changé :**
- `lib/utils/itineraireFormat.ts` (nouveau) : `toTitleCase()` (conscient des accents français),
  `formatItineraire()` (📍 ... → ... 🚩), `reformaterItineraireLibre()` (découpage best-effort des anciens
  itinéraires texte libre sur `,`/`’`/`‘`/`'`).
- `app/api/lieux/route.ts` + `[id]/route.ts` : `nom`/`ville` normalisés en Casse de Titre à l'écriture.
- `RapportJournalierForm.tsx` : les deux points de construction de l'itinéraire utilisent `formatItineraire()`.
- `lib/business/normaliserCasseLieuxEtItineraires.ts` (nouveau backfill idempotent, branché dans
  `instrumentation.ts` entre `backfillLieuxDepuisArrets` et `backfillVideoCampagneLieu`) : normalise les
  `Lieu.nom`/`ville` et `rapport_journalier_arrets.lieu_nom` existants, reformate les anciens itinéraires.
  Testé en local (redémarrage x2) : premier boot → 6 lieux/6 arrêts normalisés, 5 itinéraires reformatés ;
  second boot → aucun changement (confirmant l'idempotence).
- **Correctif découvert en relisant le rapport final (PDF)** : `RapportFinalPDF.tsx`/`RapportJournalierPDF.tsx`
  (`@react-pdf/renderer`) n'utilisent que la police standard `Helvetica`/`WinAnsiEncoding`, qui ne supporte
  pas les caractères hors Latin-1 — en particulier, la flèche `→` (U+2192) y est silencieusement corrompue
  en `’` (confirmé en inspectant le flux PDF généré en octets), et les émojis 📍/🚩 produisent des codes de
  glyphe invalides. Ajout de `toItinerairePdfSafe()` (retire 📍/🚩, remplace `→` par `-`) appliqué uniquement
  côté PDF (`jour.itineraire` dans les deux fichiers) ; l'affichage web (HTML) garde `formatItineraire()`
  intact puisque le navigateur affiche les émojis correctement. Vérifié en générant un PDF de test et en
  décodant son flux de contenu : rendu correct avant/après le correctif.
- Aucune migration de schéma, aucune action VPS nécessaire au-delà du déploiement normal.

---
## 2026-10-01 — Extension des types de lieu (texte libre, aucune migration nécessaire)

**Pourquoi :** demande d'ajouter de nouveaux types de lieu (École, Hôpital, Quartier, Restaurant, Hôtel,
Marché), avec la possibilité de préciser librement un type pour "Autre" sans bloquer la saisie. Première
implémentation testée : un champ séparé `Lieu.type_autre` — **abandonnée en cours de route** sur remarque
de l'utilisateur : `Lieu.type` n'a jamais eu de contrainte en base (ni enum Postgres, ni CHECK, validé
uniquement côté code) — un second champ était donc inutile. `type` accepte déjà n'importe quelle chaîne ;
seule l'UI doit permettre de taper un type personnalisé.

**Ce qui a changé :**
- `lib/constants/lieuTypes.ts` : `LIEU_TYPES` étendu (École, Hôpital, Quartier, Restaurant, Hôtel,
  Marché, en plus de Carrefour) — liste purement indicative pour le `<select>`, toujours sans contrainte
  DB. `lieuTypeLabel()` gère déjà nativement l'affichage d'une valeur hors liste (type personnalisé) en
  la retournant telle quelle.
- `lib/validation/lieuSchemas.ts` : `type` redevient un simple texte libre (`Joi.string().trim().max(50)`),
  plus de restriction `.valid(...)` — cohérent avec l'absence de contrainte en base.
- `components/lieux/AddLieu.tsx`/`EditLieu.tsx` : le `<select>` type gagne une option "Autre (préciser)"
  qui bascule vers un champ texte libre ; la valeur tapée devient directement `type` (pas de champ séparé).
  En édition, le mode "texte libre" est détecté automatiquement si le type déjà enregistré ne correspond
  à aucun des presets (lieu avec un type personnalisé déjà existant).
- **Aucune migration de schéma, aucune action sur le VPS nécessaire** pour ce changement — contrairement
  à toutes les passes précédentes sur `Lieu`/`rapports_journaliers`.

---
## 2026-09-27 — Dénormalisation Video.id_campagne/id_lieu (préparation stats par campagne/lieu)

**Pourquoi :** en vue des futurs dashboards de statistiques vidéo (comptage IA agrégé par campagne et
par lieu), la chaîne `StatistiqueVideo → AnalyseVideo → Video → rapport_journalier/arrêt → Campagne/Lieu`
demandait 2-3 jointures à chaque requête d'agrégation, et rendait les vidéos de contexte
JOURNEE/ITINERAIRE totalement invisibles pour toute stat par lieu (pas d'arrêt = pas de lieu). Décision :
dénormaliser `id_campagne`/`id_lieu` directement sur `Video`, comme déjà fait ailleurs dans ce schéma
(ex. `campagne_nom` sur les tables EquiTrack) — chaque requête de stats devient un simple `GROUP BY`.

**Ce qui a changé :**
- `Video` gagne `id_campagne` (toujours renseigné en pratique) et `id_lieu` (renseigné seulement pour les
  vidéos de contexte ARRET dont l'arrêt a un lieu — reste `null` sinon, choix assumé). Migration additive
  `prisma/migrations/add_video_campagne_lieu.sql` (`prisma db execute`, comme toujours sur ce projet).
- `app/api/campagnes/[id]/rapports-journaliers/[rapportId]/videos/route.ts` : remplit les deux champs à
  la création (le rapport connaît déjà sa campagne ; l'arrêt, si fourni, connaît son lieu).
- `lib/business/backfillVideoCampagneLieu.ts` (nouveau) + `instrumentation.ts` : rétro-remplissage
  automatique des vidéos déjà existantes au démarrage, même principe idempotent que
  `backfillLieuxDepuisArrets` (doit s'exécuter après lui, car il dépend de `rapport_journalier_arrets.id_lieu`
  déjà rempli).
- Document `camptrack-schema-video-lieu.md` produit (scratchpad, pas commité) résumant le schéma
  vidéo/lieu/campagne et le contrat d'intégration IA, pour partage avec l'outil externe qui développe le
  service d'analyse vidéo.

**Rappel déploiement :** `add_video_campagne_lieu.sql` à rejouer manuellement sur le VPS après
déploiement, comme pour toutes les migrations additives de ce projet.

---
## 2026-09-27 — v2.0.0 — Itinéraires/arrêts reliés à la table Lieu (+ type de lieu)

**Pourquoi :** l'itinéraire d'un rapport journalier et le nom de chaque arrêt étaient du texte libre
retapé à chaque fois, sans lien avec la table `Lieu` (qui ne servait qu'au lieu principal d'une
campagne). L'utilisateur veut désormais construire l'itinéraire d'une tournée comme une liste ordonnée
de lieux choisis à l'avance, puis que chaque arrêt se contente de piocher dedans (avec présélection
automatique du prochain lieu non utilisé à chaque clic sur "Nouvel arrêt"), plutôt que de retaper un nom.
Bump de version **majeur (1.0.0 → 2.0.0)**, décision explicite de l'utilisateur vu l'ampleur du
changement.

**Ce qui a changé :**
- `Lieu` gagne un `type` (texte validé côté code via `lib/constants/lieuTypes.ts` — ex. "CARREFOUR" —
  pas un enum Postgres, pour pouvoir en ajouter un plus tard sans migration). `rapport_journalier_arrets`
  gagne un `id_lieu` nullable (FK → `Lieu`, `SetNull`) ; `lieu_nom` reste inchangé (toujours la valeur lue
  par les PDF/agrégations existants), désormais auto-rempli depuis le lieu choisi. Nouveau modèle
  `RapportJournalierItineraireLieu` (liste ordonnée de lieux par rapport journalier — le "plan" de la
  tournée, distinct des arrêts qui sont ce qui a été réellement enregistré). Migration additive
  `prisma/migrations/add_lieu_type_itineraire.sql` (`prisma db execute`, comme d'habitude sur ce projet).
- **Backfill automatique au démarrage** plutôt qu'un script manuel : nouveau `instrumentation.ts` +
  `lib/business/backfillLieuxDepuisArrets.ts` — crée un `Lieu` (type CARREFOUR, ville Cotonou par défaut)
  pour chaque nom d'arrêt existant sans lieu correspondant, puis relie tous les arrêts existants à leur
  lieu. Idempotent (ne fait plus rien dès que tout est déjà relié) — testé en local : 8 lieux créés / 11
  arrêts reliés au premier démarrage, puis confirmé no-op au redémarrage suivant. Ne nécessite aucun accès
  shell au VPS ; s'exécute aussi bien en local qu'en prod au prochain déploiement.
- `components/lieux/AddLieu.tsx`/`EditLieu.tsx`/`LieuTable.tsx` : ajout du champ `type`.
- `components/rapports-journaliers/RapportJournalierForm.tsx` : le champ "Itinéraire" texte libre devient
  un picker de lieux ordonné (ajout/retrait/réordonnancement) ; chaque arrêt propose un `<select>` sur les
  lieux de l'itinéraire (avec repli "Autre (saisie libre)" si besoin), présélectionné automatiquement sur
  le prochain lieu non utilisé à l'ajout d'un nouvel arrêt.
- `package.json` (`2.0.0`) et `app/api/docs/route.ts` (version OpenAPI, à bumper manuellement, non liée
  automatiquement à `package.json`).

**Rappel déploiement (comme pour l'incident P2021 déjà rencontré) :** `add_lieu_type_itineraire.sql` doit
être rejoué manuellement sur le VPS après déploiement :
`docker exec rp-camptrack node node_modules/prisma/build/index.js db execute --file prisma/migrations/add_lieu_type_itineraire.sql --schema prisma/schema.prisma`.
Le backfill de données, lui, n'a besoin d'aucune action manuelle (auto-exécuté par `instrumentation.ts`).

---
## 2026-08-31 — Ajout : UI d'upload de vidéos terrain (bouton "+ Vidéo" sur les rapports journaliers)

**Pourquoi :** les fondations backend (schéma, upload, routes d'intégration) étaient en place mais rien
ne permettait encore de collecter réellement des vidéos terrain. Objectif : débloquer la collecte de
données dès maintenant, sans attendre une refonte du formulaire de création de rapport. Approche
délibérément découplée du formulaire `RapportJournalierForm.tsx` (photos par arrêt obligatoires, flux
stable) — proposée et validée avec l'utilisateur plutôt que d'intégrer la vidéo dans ce même formulaire,
qui aurait nécessité de restructurer la séquence de soumission (le rapport et ses arrêts doivent exister
côté serveur, avec de vrais ids, avant de pouvoir y rattacher une vidéo).

**Ce qui a changé :**
- `components/rapports-journaliers/AjouterVideoRapportModal.tsx` (nouveau) : modale de sélection du
  contexte (Arrêt précis / Journée générale / Itinéraire — l'option "Arrêt précis" est proposée par
  défaut et présélectionnée dès que le rapport a au moins un arrêt), sélection du fichier vidéo (caméra
  ou galerie, `accept="video/*"`, 100 Mo max côté client — même plafond que la route d'upload), aperçu
  `<video>` avant envoi. Soumission en deux temps : upload vers `/api/rapports-journaliers/upload-video`
  puis création de la ligne via `POST .../rapports-journaliers/[rapportId]/videos`.
- `components/campagnes/CampagneRapportsJournaliers.tsx` : nouveau bouton "+ Vidéo" sur chaque carte de
  rapport (à côté du bouton PDF), compteur "X vidéo(s)" dans la ligne de résumé, et badges par vidéo
  (nom + statut d'analyse : en attente / en cours / analysée / échec) sous la bande de photos d'arrêts.

**Comportement à noter :** si le rapport n'a encore aucun arrêt enregistré, l'option "Arrêt précis"
n'apparaît pas dans la modale (rien à sélectionner) — la vidéo part alors en "Journée générale" par
défaut. Ce n'est pas un choix silencieux du système une fois des arrêts présents : dès qu'il y en a au
moins un, "Arrêt précis" reste l'option par défaut et il faut un choix explicite de l'utilisateur pour
en sortir.

---
## 2026-08-31 — Ajout : fondations vidéos terrain + analyse IA (comptage personnes/véhicules)

**Pourquoi :** pour les services à déploiement multi-jours (ex. "Vélo publicitaire"), pouvoir attacher des
vidéos terrain à un rapport journalier (et optionnellement à un arrêt précis), puis les faire analyser par
un service IA externe (YOLO, comptage par catégorie) qui écrit ses résultats dans CampTrack. Décisions
actées avec l'utilisateur : s'ancrer sur `rapports_journaliers`/`rapport_journalier_arrets` existants
plutôt que dupliquer (`rapport_journalier_arrets.urls` n'est qu'un tableau de photos non typé,
insuffisant pour porter durée/statut d'analyse) ; comptages en `Json` flexible par catégorie (même
principe que `champs_rapport`/`donnees`) plutôt que des colonnes fixes ; le service IA est externe et
rappelle CampTrack (même famille de pattern que Proforma/EquiTrack) ; `PhotoTerrain` reste un mécanisme
séparé, inchangé. Portée de cette passe : schéma + migration + chemin d'upload minimal + contrat entrant
pour le service IA — pas de dashboard ni d'appel sortant CampTrack → service IA (contrat pas encore
spécifié côté service IA).

**Ce qui a changé :**
- 2 nouveaux enums (`VideoContexte`, `StatutAnalyseVideo`) et 3 nouveaux modèles (`Video`,
  `AnalyseVideo`, `StatistiqueVideo`) dans `prisma/schema.prisma`, ajoutés en base via SQL ciblé
  (`prisma/migrations/add_video_analyse.sql`, `prisma db execute`) plutôt qu'un `db push`/`migrate dev`.
  `Video` est rattaché obligatoirement à un `rapport_journalier` (cascade) et optionnellement à un
  `rapport_journalier_arret` (`SetNull` si l'arrêt est supprimé, pour ne jamais perdre une vidéo déjà
  analysée). `AnalyseVideo` historise chaque analyse (ré-analyse possible) ; `StatistiqueVideo` porte le
  découpage temporel. `id_uploader` est une simple chaîne (comme `Transaction.created_by`), pas de
  relation Prisma vers `User`.
- `lib/validation/videoSchemas.ts` (Joi) : validation de la création d'une vidéo (`id_arret` requis
  uniquement si `contexte = ARRET`) et du résultat poussé par le service IA (`erreur` requis si
  `statut = ECHEC`).
- `POST /api/rapports-journaliers/upload-video` (nouveau) : upload vidéo vers Cloudinary
  (`resource_type: 'video'`, plafond 100 Mo), mirroring `.../upload` (photos).
- `POST /api/campagnes/[id]/rapports-journaliers/[rapportId]/videos` (nouveau) : crée la ligne `Video`,
  même garde d'autorisation (auteur du rapport ou admin) que `.../arrets`.
- `GET /api/campagnes/[id]/rapports-journaliers` et `.../[rapportId]` (modifiés) : incluent désormais
  `videos` dans la réponse.
- `lib/integrationAuth.ts` : `verifyIntegrationKey` généralisée pour accepter un nom de variable d'env
  optionnel (défaut inchangé pour les appelants existants), afin que le service IA utilise sa propre clé
  dédiée `CAMPTRACK_VIDEO_INTEGRATION_API_KEY` (révocable indépendamment des autres intégrations).
- `GET /api/integration/videos?statut=EN_ATTENTE` (nouveau) : le service IA (pas encore construit)
  découvre les vidéos à traiter — pas d'appel sortant CampTrack → service IA dans cette passe.
- `POST /api/integration/videos/[id]/analyse` (nouveau) : le service IA pousse son résultat
  (`AnalyseVideo` + `StatistiqueVideo[]` créés en transaction, `Video.statut_analyse` mis à jour).

**Hors scope (à traiter plus tard) :** UI d'upload/affichage des vidéos et dashboard des statistiques ;
appel sortant CampTrack → service IA pour déclencher l'analyse (dépend du contrat du service IA, pas
encore spécifié) ; normalisation `id_lieu` sur `rapport_journalier_arrets` (décision explicite : reportée).

---
## 2026-08-31 — Fix : schema.prisma corrompu (merge `feature/apiEquitrack`) — projet ne buildait plus

**Pourquoi :** suite au merge de la branche `feature/apiEquitrack` (implémentation indépendante du prêt
de matériel EquiTrack, en parallèle de ce qui avait été construit dans cette session), `prisma/schema.prisma`
s'est retrouvé corrompu : `prisma validate` remontait 24 erreurs. Trois corruptions distinctes : (1)
modèle `Service` — champ `necessite_vehicule` tronqué en plein milieu (`@default(tru`) fusionné avec un
commentaire, `mot_renouvellement`/`necessite_vehicule` déclarés deux fois ; (2) modèle
`rapports_journaliers` — caractère `k` parasite dans une relation (`[id_campagne]k`), et le modèle ne se
refermait jamais (un fragment d'enum `NotificationPriority` collé au milieu sans son mot-clé `enum` ni
accolade fermante) ; (3) un bloc entier de 9 enums disparu (`UserType`, `ClientType`, `TypeCampagne`,
`CampagneStatus`, `TypePanneau`, `EtatMateriel`, `TypeFichier`, `NotificationType`, `TypePaiement`),
utilisés partout dans le schéma mais plus déclarés nulle part — bloquant `prisma generate`/`prisma db
execute`/`next build` pour quiconque sur cette branche.

**Ce qui a changé :** `prisma/schema.prisma` réparé (contenu restauré à l'identique de la version connue
avant corruption, aucune logique métier modifiée) — seul fichier touché. Vérifié : `prisma validate`,
`prisma generate`, `tsc --noEmit`, `next build` complet, tous OK.

---
## 2026-08-27 — Retrait de la saisie de retour EquiTrack côté CampTrack (synchronisation automatique)

**Pourquoi :** EquiTrack a depuis mis en place sa propre checklist d'inspection par catégorie (état par
pièce avec priorité, impact automatique sur `equipment.condition`) au moment du retour d'un prêt — donc
faire ressaisir un retour côté CampTrack en plus dupliquait cette vérification pour rien. EquiTrack reste
la source de vérité unique sur le statut réel du matériel ; CampTrack se contente maintenant de le lire.

**Ce qui a changé :**
- Retiré : bouton "Enregistrer le retour de matériel" et `EquitrackEquipementRetourModal.tsx` dans
  `DetailCampagne.tsx`, la route `POST /api/campagnes/[id]/prestataires/[prestataireId]/equipements/retour`,
  `returnEquitrackLoan` (`lib/integrations/equitrackClient.ts`) et `equitrackEquipementRetourSchema`
  (`lib/validation/equitrackSchemas.ts`). Seule l'attribution de matériel reste une action manuelle
  côté CampTrack.
- Nouveau `getEquitrackLoanStatus(loanId)` (`lib/integrations/equitrackClient.ts`) — appelle le nouvel
  endpoint `GET /api/integration/loans/[id]` côté EquiTrack.
- Nouveau `lib/business/equitrackSync.ts` (`syncEquitrackEquipementStatus`) : pour chaque équipement
  EquiTrack pas encore marqué retourné localement, interroge EquiTrack et, s'il indique un retour, met à
  jour `PrestataireCampagneEquipement.returned_at`/`return_condition` en base. Best-effort : une erreur
  réseau n'empêche jamais l'affichage de la campagne.
- Branché dans `GET /api/campagnes/[id]/route.ts` : la synchronisation se fait à chaque consultation de
  la fiche campagne, avant de renvoyer les affectations.
- Aucun changement d'UI par ailleurs : le point coloré par équipement (vert = non retourné, gris =
  retourné, déjà présent dans `DetailCampagne.tsx`) reflète maintenant l'état réel synchronisé
  automatiquement, au lieu de dépendre d'une saisie manuelle.

---
## 2026-08-25 — Ajout : intégration EquiTrack (Phase 2) — prêt de matériel aux prestataires

**Pourquoi :** pour certains services (ex. "Vélo publicitaire"), une campagne nécessite de remettre à un
prestataire un équipement physique précis (un vélo donné) appartenant à une autre application,
**EquiTrack**, qui reste la source de vérité sur cet équipement (statut, état, historique de prêt). Il
fallait pouvoir savoir, depuis la fiche détail d'une campagne, exactement quel équipement EquiTrack a été
remis à quel prestataire, sans dupliquer la logique de disponibilité côté CampTrack. Phase 1 (schéma +
endpoints `/api/integration/equipment|loans` côté EquiTrack) déjà en place et joignable ; cette passe
couvre uniquement le côté CampTrack (Phase 2), en suivant exactement le pattern déjà utilisé pour
l'intégration Proforma (`lib/integrations/proformaClient.ts`) et la règle **remote-first** déjà en place
dans `app/api/paiements/detail/[id]/transactions/route.ts` (l'appel externe non-annulable se fait avant
toute écriture locale).

**Ce qui a changé :**
- Nouvelle table `PrestataireCampagneEquipement` (une ligne par unité remise : `equitrack_equipment_id`,
  `equitrack_equipment_nom`, `equitrack_loan_id`, `returned_at`, `return_condition`), liée à
  `PrestataireCampagne` par sa clé composite. Ajoutée en base via SQL ciblé
  (`prisma/migrations/add_prestataire_campagne_equipement.sql`, `CREATE TABLE` neuf, `prisma db execute`)
  plutôt qu'un `db push`/`migrate dev` — même précaution que pour tous les ajouts précédents sur cette
  base partagée (voir incidents du 2026-07-08/07-15 plus bas dans ce fichier).
- Nouveau client serveur `lib/integrations/equitrackClient.ts` (calqué sur `proformaClient.ts`) :
  `listAvailableEquipment(service)`, `createEquitrackLoan(payload)`, `returnEquitrackLoan(loanId, payload)`.
  Env : `EQUITRACK_API_URL`/`EQUITRACK_API_KEY` (jamais exposées au navigateur).
- Validation Joi `lib/validation/equitrackSchemas.ts`, convention du projet (pas Zod).
- Nouvelles routes, auth session `requireRoles(ROLES.prestataires.ecriture)` (CampTrack est l'appelant,
  pas de clé Bearer côté entrant ici) : `GET /api/campagnes/[id]/equitrack-equipements` (proxy liste
  dispo, filtré par service de la campagne), `POST
  /api/campagnes/[id]/prestataires/[prestataireId]/equipements` (attribution, remote-first) et `POST
  .../equipements/retour` (retour, remote-first, regroupé par prêt EquiTrack).
- `app/api/campagnes/[id]/route.ts` : le `GET` inclut désormais `equipements` dans le `select` de chaque
  affectation, pour alimenter l'UI sans route supplémentaire.
- `components/campagnes/DetailCampagne.tsx` : nouvelle colonne "Matériel EquiTrack" (badges par
  équipement assigné + bouton "+ Matériel" et bouton "Retour", visibles pour `canWrite`), et deux
  nouvelles modales `AssignEquitrackEquipementModal.tsx` (checklist, calquée sur la sélection de
  prestataires existante) et `EquitrackEquipementRetourModal.tsx` (sélecteur d'état par pièce, calqué sur
  le sélecteur BON/MOYEN/MAUVAIS de `AddMaterielCaseModal.tsx`).

**Hors scope (pas traité ici) :** blocage de la désassignation d'un prestataire s'il a des équipements
EquiTrack non retournés — garde-fou à ajouter plus tard sur le même modèle que ceux déjà en place pour
`image_affiche`/`paiement` dans `DELETE /api/campagnes/[id]/prestataires/[prestataireId]`.

**Correctif (même jour) — désynchronisation avec le contrat EquiTrack :** côté EquiTrack, la restriction
de service sur les catégories est passée d'un champ texte libre (`camptrack_service_name`, un seul, saisi
à la main) à une liste d'ids (`camptrack_service_ids[]`, cases à cocher peuplées en direct depuis
CampTrack) — voir `/api/integration/equipment` et `/api/integration/loans` côté EquiTrack. `lib/integrations/equitrackClient.ts`
appelait encore l'ancien contrat (`service=<nom>`, `service: string` dans le payload de création de prêt) :
corrigé pour envoyer `service_id` (le `Service.id_service` de la campagne) à la place. Deuxième bug trouvé
à cette occasion, indépendant : `app/api/campagnes/[id]/prestataires/[prestataireId]/equipements/route.ts`
lisait `item.equipment_nom` sur la réponse d'EquiTrack pour construire `equitrack_equipment_nom` — ce champ
n'existe pas dans la forme réelle de `shapeLoan` côté EquiTrack (le nom est imbriqué dans
`item.equipment.display_number` / `item.equipment.category.code`), donc le nom stocké tombait toujours en
repli sur l'UUID brut de l'équipement. Corrigé pour construire `"<code>-<display_number>"` (ex.
`VEL-003`) à partir de la forme imbriquée réelle.

---
## 2026-08-20 — Ajout : modification directe du statut d'affectation depuis le tableau des prestataires

**Pourquoi :** demande utilisateur — dans le tableau des prestataires d'une campagne
(`DetailCampagne.tsx`), le statut d'affectation (colonne "Statut") était un badge en lecture seule ; pour
le changer il fallait passer par des actions indirectes (désinstallation, etc.). L'utilisateur veut pouvoir
le modifier directement via un select, **y compris quand la ligne est grisée** (statut `INACTIF` — la
ligne entière passe en `opacity-50`), pour pouvoir corriger une désactivation faite par erreur.

**Ce qui a changé :**
- `components/campagnes/DetailCampagne.tsx` : la colonne "Statut" affiche un `<select>` (ACTIF / INACTIF /
  TERMINE / ANNULE) pour les utilisateurs `canWrite` (ADMIN/SUPERVISEUR_CAMPAGNE) — inchangé (badge en
  lecture seule) pour les autres rôles. Le `<select>` reste pleinement interactif même sur une ligne
  `INACTIF` : le grisé de la ligne n'est qu'un `opacity-50` CSS, aucun `disabled`/`pointer-events-none`
  n'est appliqué à l'élément. Un nouveau `handleStatusChange` appelle le `PUT
  /api/campagnes/{id}/prestataires/{prestataireId}` existant (déjà capable d'accepter `status`, sans
  changement backend nécessaire) puis rafraîchit la campagne. Le rôle `canWrite` correspond exactement à
  `ROLES.prestataires.ecriture` (ADMIN + SUPERVISEUR_CAMPAGNE) côté API, donc pas de 403 silencieux.

---
## 2026-08-20 — Fix : proforma liée non reportée lors du renouvellement d'une campagne

**Pourquoi :** signalement utilisateur — au renouvellement d'une campagne, `id_proforma` de la campagne
mère doit être repris tel quel par la campagne renouvelée (même logique de continuité que les autres
champs copiés : client, lieu, service, gestionnaire...). Or `lib/business/renewal.ts` lisait bien
`campagneOriginale.id_proforma` (champ scalaire renvoyé par défaut par Prisma) mais ne le passait jamais
dans le `data` du `tx.campagne.create` de la nouvelle campagne — la campagne renouvelée se retrouvait donc
systématiquement sans proforma liée, même si la mère en avait une.

**Ce qui a changé :**
- `lib/business/renewal.ts` : ajout de `id_proforma: campagneOriginale.id_proforma` dans les données de
  création de la nouvelle campagne (`renewCampaign`), aux côtés des autres champs déjà repris de la
  campagne mère.

---
## 2026-08-20 — Ajout : remplacement de la photo affiche depuis l'aperçu (correction d'erreur d'assignation)

**Pourquoi :** demande utilisateur — dans la liste des prestataires d'une campagne
(`DetailCampagne.tsx`), le bouton "Ajouter photo" ne s'affichait que tant qu'aucune photo n'était encore
enregistrée (`!a.image_affiche`). Une fois une photo affiche présente, il n'y avait aucun moyen de la
corriger depuis l'interface si elle avait été mal assignée (mauvaise photo au mauvais prestataire) — il
fallait repasser par la désinstallation/réassignation. L'utilisateur veut pouvoir revoir la photo en grand
et, si son rôle est ADMIN, la remplacer directement depuis cet aperçu.

**Ce qui a changé :**
- `components/campagnes/DetailCampagne.tsx` : la lightbox de prévisualisation (`lightboxUrl`) retient
  désormais aussi l'id du prestataire concerné (`lightboxPrestataireId`). Un bouton "Remplacer la photo",
  visible uniquement si `isAdmin`, apparaît en haut à gauche de l'aperçu ; il ouvre la modale existante
  `UpdateCampaignPhotoModal` (déjà utilisée pour l'ajout initial) pré-remplie avec la photo actuelle,
  réutilisant le flux d'upload (`POST /api/campagnes/upload`) et de mise à jour (`PUT
  /api/campagnes/{id}/prestataires/{prestataireId}`) déjà en place. Aucune nouvelle route ni modale créée.

---
## 2026-08-18 — Fix : proforma liée invisible à la modification d'une campagne + carte de détachement explicite

**Pourquoi :** signalement utilisateur — sur le formulaire de modification d'une campagne, le champ
"Proforma liée" paraissait toujours vide, comme si aucune proforma n'était associée, alors qu'une l'était
réellement (visible dans `DetailCampagne.tsx`). **Deux causes distinctes, cumulées** :
1. La modification s'ouvre depuis les listes (`CampagneTreeTable.tsx`/`CampagneTable.tsx`), pas depuis
   `DetailCampagne.tsx` — et `GET /api/campagnes/tree` (utilisé par `CampagneTreeTable`, le tableau
   actuellement affiché) ne sélectionnait pas `id_proforma` du tout. La campagne passée à
   `EditCampagneModal` n'avait donc jamais cette info, quel que soit l'état du formulaire — même bug de
   fond que le `lieu` non pré-rempli corrigé le 2026-08-13 sur cette même route. `GET /api/campagnes`
   (utilisé par `CampagneTable`) sélectionnait déjà `id_proforma` correctement, donc seul le chemin
   "tree" était affecté.
2. Même quand `id_proforma` est bien reçu, le `<select>` n'était peuplé qu'avec les proformas
   "disponibles" côté app Finance (statuts `Valider`/`Payer`/`Solde`) — si la proforma déjà liée était
   passée à un autre statut depuis (`Archiver`, `Annuler`...), elle disparaissait de la liste et le champ
   semblait vide quand même.

L'utilisateur a explicitement demandé une UX plus sûre qu'un simple ré-affichage dans le select : la
proforma liée doit être visible dans une carte dédiée, avec un détachement explicite (❌) obligatoire
avant de pouvoir en choisir une nouvelle — pour ne jamais remplacer par mégarde le lien vers une facture
existante (ce lien conditionne aussi l'intégration caisse du 2026-08-18 ci-dessous, via `proformaId`).

**Ce qui a changé :**
- `app/api/campagnes/tree/route.ts` : `id_proforma: true` ajouté au `select` — cause racine du "toujours
  vide" côté tableau tree.
- `components/campagnes/EditCampagne.tsx` : à l'ouverture, la proforma réellement liée à la campagne est
  en plus récupérée par id (`GET /api/proformas/{id}`, sans filtre de statut), indépendamment de la liste
  des proformas "disponibles" utilisée par le select — couvre le cas où son statut a changé depuis.
- Tant que le champ pointe vers cette proforma, une carte horizontale s'affiche (numéro, client, montant
  TTC) à la place du `<select>`, avec un bouton ❌ pour la détacher — le `<select>` de recherche ne
  réapparaît qu'après ce geste explicite (ou s'il n'y avait aucune proforma liée au départ).
- Si la proforma liée est introuvable (supprimée côté app Finance), message d'avertissement explicite au
  lieu d'un champ silencieusement vide.

---
## 2026-08-18 — Chaque transaction de paiement prestataire enregistrée dans le journal de caisse (app Finance/Proforma)

**Pourquoi :** demande utilisateur — faciliter le suivi côté finance en poussant automatiquement chaque
paiement prestataire enregistré dans camptrack vers le journal de caisse de l'app Finance/Proforma
(nouvelle route d'intégration serveur-à-serveur `POST /api/integration/cash-journal/depenses`), avec un
libellé construit à partir du nom du prestataire et de la campagne. Point d'accroche unique et
volontaire : `POST /api/paiements/detail/[id]/transactions` (flux réellement utilisé aujourd'hui pour
saisir un paiement, partiel ou total) — pas la bascule `statut_paiement` en masse (legacy), ni la
création d'un paiement déjà payé à la volée, tous deux non branchés sur ce chantier.

**Ce qui a changé :**
- `lib/integrations/proformaClient.ts` : deux nouvelles fonctions (`listCashRegisters`,
  `createCashJournalDepense`), même convention que le reste du fichier (`fetch` natif, `AppError`,
  `PROFORMA_API_URL`/`PROFORMA_API_KEY`).
- `prisma/schema.prisma` (`Transaction`) : `cash_register_id`, `cash_journal_entry_id` (nullables,
  purement informatifs) pour tracer l'écriture de caisse correspondant à chaque transaction. Migration
  préparée dans `prisma/migrations/add_transaction_cash_journal.sql`, pas exécutée.
- `app/api/paiements/detail/[id]/transactions/route.ts` : appelle désormais l'app Finance **avant**
  toute écriture locale (dépense non annulable une fois acceptée côté externe) — en cas d'échec (solde
  de caisse insuffisant, caisse invalide, app indisponible), la requête échoue entièrement et **aucune**
  `Transaction`/mise à jour de statut n'a lieu en local, pour ne jamais désynchroniser les deux systèmes.
  `proformaId` envoyé quand la campagne a un `id_proforma` (rattachement automatique à la facture côté
  app Finance), omis sinon (simple dépense de caisse).
- Nouvelle route `GET /api/paiements/cash-registers` (proxy vers `listCashRegisters`) — la clé
  `PROFORMA_API_KEY` reste strictement côté serveur, jamais exposée au navigateur.
- `components/paiements/TransactionModal.tsx` : nouveau champ obligatoire "Caisse" (chargé en direct
  depuis l'app Finance, jamais codé en dur) ; le message d'erreur affiché à l'échec est désormais celui
  renvoyé par le serveur (`err.error`, ex. "solde de caisse insuffisant") au lieu d'un message générique.
- `.env.exemple` : ajout de `PROFORMA_API_URL`/`PROFORMA_API_KEY` (déjà utilisées en prod pour les
  proformas, mais absentes de ce fichier par oubli — corrigé au passage puisque ce chantier en dépend).

---
## 2026-08-16 — Caméra directe par ligne, suppression de la carte "Preuves Photo" partagée en mode checklist

**Pourquoi :** demande utilisateur, suite de l'entrée précédente — la grande carte "Preuves Photo"
partagée n'a plus de sens en mode checklist puisque chaque ligne gère déjà sa propre photo ; par
ailleurs chaque ligne doit pouvoir soit prendre une photo directement (caméra), soit en importer une,
pas uniquement importer.

**Ce qui a changé :**
- `AddMaterielCaseModal.tsx` :
  - La colonne "Preuves Photo" (dropzone + grille multi-photos) n'est plus rendue du tout en mode
    checklist (`{!modeChecklist && (...)}`) — la grille passe de 2 colonnes à 1 seule dans ce cas.
    Comportement du flux générique (service sans matériels configurés) inchangé.
  - Chaque ligne sans photo affiche désormais deux boutons (caméra + import) au lieu d'un seul ; la
    vue caméra (auparavant intégrée uniquement dans la carte "Preuves Photo") devient un overlay
    partagé, réutilisé par les deux flux — `pendingPhotoTarget` (déjà utilisé pour l'import) indique
    si la capture en cours vise une ligne précise de la checklist (une seule photo, la caméra se ferme
    après la prise) ou le flux générique (caméra reste ouverte pour plusieurs photos, comportement
    inchangé).
  - `capturePhoto()` et `stopCamera()` mis à jour pour aiguiller/nettoyer `pendingPhotoTarget` selon
    le cas.

---
## 2026-08-16 — Une photo indépendante et optionnelle par matériel dans la checklist

**Pourquoi :** demande utilisateur — chaque ligne de la checklist de vérification matérielle
(`components/prestataires/AddMaterielCaseModal.tsx`) devient sa propre vérification enregistrée
(`MaterielsCase`) ; la photo partagée entre toutes les lignes n'avait donc pas de sens. Chaque matériel
doit pouvoir avoir sa propre photo, indépendante des autres, et facultative.

**Ce qui a changé :**
- `AddMaterielCaseModal.tsx` : nouvel état `checklistPhotos` (une photo optionnelle par
  `id_materiel_service`, gérée via un unique input fichier caché réutilisé pour toutes les lignes —
  `pendingPhotoTarget` retient la ligne ciblée par le prochain choix de fichier). Chaque ligne de la
  checklist affiche une vignette (avec bouton retirer) ou un bouton "ajouter une photo" si vide.
- Soumission (mode checklist) : l'upload partagé unique est retiré et remplacé par un upload
  individuel par matériel juste avant sa création — chaque `POST /api/materiels-cases` reçoit son
  propre `photo_url`/`preuve_media` (ou `null` si aucune photo choisie pour cette ligne). Un échec
  d'upload sur une ligne n'empêche pas les autres (toast d'erreur, enregistrement sans photo pour
  cette ligne uniquement).
- Flux générique (service sans matériels configurés) : comportement inchangé, l'upload partagé
  multi-photos reste dans sa branche dédiée telle quelle.

---
## 2026-08-16 — Fix : `POST /api/materiels-cases` rejetait `id_campagne` après l'ajout de `materiel_service`

**Pourquoi :** demande utilisateur — après application de la migration `materiels_service`, la création
d'une vérification échouait systématiquement en base réelle avec
`PrismaClientValidationError: Unknown argument id_campagne. Did you mean campagne?`, alors que le schéma
généré (vérifié directement dans le client Prisma régénéré) déclare bien `id_campagne` comme champ
scalaire normal, identique à avant.

**Cause :** `MaterielsCase` a maintenant 3 relations optionnelles (`campagne`, `prestataire`,
`materiel_service`). Prisma génère deux formes d'input pour `.create()` — une "Checked"
(`MaterielsCaseCreateInput`, relations uniquement via `connect`/`create` imbriqué, sans les scalaires
FK bruts) et une "Unchecked" (`MaterielsCaseUncheckedCreateInput`, avec `id_campagne`/`id_prestataire`
en scalaires directs). Le code passait les scalaires bruts (forme "Unchecked", comme avant l'ajout du
3ᵉ relation) mais le client (via l'extension `withAccelerate()` dans `lib/prisma.ts`) validait
apparemment contre la forme "Checked" une fois la 3ᵉ relation ajoutée — rejetant `id_campagne` qui n'y
figure pas.

**Ce qui a changé :**
- `app/api/materiels-cases/route.ts` (POST) : `id_campagne`/`id_prestataire`/`id_materiel_service`
  passés via `connect` imbriqué (`campagne: { connect: { id_campagne } }`, etc.) au lieu des scalaires
  bruts — syntaxe valide et sans ambiguïté dans les deux formes, contourne le problème quelle qu'en soit
  la cause exacte côté client Accelerate.
- Réflexe écarté en cours de diagnostic : ce n'était **pas** un problème de client Prisma périmé (déjà
  suspecté et vérifié faux — le `schema.prisma` embarqué dans le client régénéré, horodaté après la
  régénération, contient bien la définition à jour du modèle).

---
## 2026-08-13 — Matériels à vérifier configurables par service (pénalités par matériel)

**Pourquoi :** demande utilisateur — la vérification matérielle d'un prestataire ne connaissait qu'un
seul matériel générique codé en dur (`"Matériel Publicitaire"`), avec un montant de pénalité unique par
service (`ConfigurationPaiement.montant_penalite`). L'utilisateur veut que chaque service définisse sa
propre liste de matériels à vérifier, chacun avec son propre montant de pénalité si son état est
constaté dégradé, et que plusieurs matériels dégradés lors d'une même vérification additionnent leurs
pénalités.

**Découverte utile en explorant le code existant :** la sommation multi-matériels et l'affichage
historique fonctionnaient déjà sans changement — `app/api/materiels-cases/route.ts` agrège déjà tous les
`MaterielsCase` d'une paire campagne/prestataire (sans filtrer sur `nom_materiel`), et
`PrestataireMaterielsModal.tsx` boucle déjà sur une liste. Le seul vrai changement à faire était en
amont : remplacer le matériel unique par une liste configurable, et créer une ligne `MaterielsCase` par
matériel coché au lieu d'une seule ligne fourre-tout.

**⚠️ Action requise avant utilisation :** nouvelle table + colonne, pas encore appliquées sur la base à
la demande de l'utilisateur (même précaution que pour les précédentes migrations additives de ce
projet) : `prisma/migrations/add_materiels_service.sql` — à exécuter avec
`npx prisma db execute --file prisma/migrations/add_materiels_service.sql --schema prisma/schema.prisma`
puis `npx prisma generate`.

**Ce qui a changé :**
- `prisma/schema.prisma` : nouveau modèle `materiels_service` (`id_service`, `nom_materiel`,
  `montant_penalite`, `ordre`, `actif`, `@@unique([id_service, nom_materiel])`) — mirroring de
  `champs_rapport`/`champs_prestataire`, en plus simple (pas de système de types). `MaterielsCase` gagne
  un `id_materiel_service String?` nullable (lignes existantes et vérifications sur un service non
  configuré n'en ont pas — rétrocompatible à 100%).
- `lib/validation/materielServiceSchemas.ts` (nouveau) : schémas Joi create/update.
- `lib/validation/materielsCaseSchemas.ts` : `id_materiel_service` optionnel ajouté au schéma de
  création et à l'interface `MaterielsCase`.
- `app/api/services/[id]/materiels-service/route.ts` (`GET`/`POST`) et `[materielId]/route.ts`
  (`PATCH` seul, pas de suppression physique — soft-delete via `actif:false`, même philosophie que
  `champs_rapport`) : CRUD de configuration, rôles `prestataires.lecture` / `services.ecriture`.
- `app/api/materiels-cases/route.ts` (POST) : accepte un `id_materiel_service` optionnel. S'il est
  fourni, le `nom_materiel` et le montant de pénalité (si état `MAUVAIS`) viennent du matériel configuré
  au lieu du nom libre envoyé et de `ConfigurationPaiement.montant_penalite`. S'il est absent,
  comportement strictement inchangé (repli pour tout service pas encore configuré). Le contrôle
  anti-doublon existant (`{id_campagne, id_prestataire, nom_materiel}` → 409) fonctionne tel quel avec
  plusieurs matériels distincts.
- `components/services/MaterielsServiceManager.tsx` + `MaterielServiceFormModal.tsx` (nouveaux) : UI
  d'admin (liste, ajout, modification, activer/désactiver), mirroring de
  `ServiceChampsRapportManager`/`FormModal`. Montés dans `components/services/DetailService.tsx`
  (nouvelle section "Matériels à vérifier"), qui expose désormais aussi `materiels_service` dans le
  `select` de `GET /api/services/[id]`.
- `components/prestataires/AddMaterielCaseModal.tsx` : nouvelle prop `idService`. Si le service a des
  matériels actifs configurés, l'ancien constat unique (`INCIDENT_CASES`) est remplacé par une
  **checklist** — un sélecteur BON/MOYEN/MAUVAIS par matériel, avec un total "Pénalité prévue" calculé
  en direct côté client. À la soumission, une requête `POST /api/materiels-cases` par matériel (photos
  et description communes, traitement séquentiel, erreurs individuelles signalées sans bloquer les
  autres). Si le service n'a aucun matériel configuré, l'ancien flux reste strictement inchangé — zéro
  régression. `idService` propagé depuis `components/prestataires/DetailPrestataire.tsx`
  (`prestataire.service?.id_service`) et `components/campagnes/DetailCampagne.tsx`
  (`campagne?.service?.id_service`).
- Aucun changement nécessaire dans `PrestataireMaterielsModal.tsx` (historique affiché) : boucle déjà
  sur une liste et affiche chaque `nom_materiel`/`montant_penalite` indépendamment.

---
## 2026-08-13 — Champs prestataire dynamiques, configurables par service

**Pourquoi :** demande utilisateur — tous les prestataires affichaient les mêmes champs figés
(identité + véhicule + MoMo) quel que soit leur service, alors que certains services (ex. "vélos
publicitaires") n'ont pas de véhicule au sens propriétaire du terme : le prestataire y est une
personne, avec des informations différentes (âge, sexe, niveau d'études, zone/lieu de résidence).
Besoin : par service, pouvoir masquer/afficher des champs, choisir lesquels sont obligatoires à la
création, et ajouter de nouveaux champs entièrement personnalisés, sans toucher au code.

**Approche :** réplication du système déjà en place et qui fonctionne pour un besoin structurellement
identique — `champs_rapport` (personnalisation des rapports journaliers par service). Même principe
appliqué au prestataire : une table de définition de champs par service (`champs_prestataire` : cle,
label, type, obligatoire, ordre, options, actif) + une colonne `Json?` sur `Prestataire` (`donnees`)
qui stocke les valeurs saisies, keyed par `cle`. En complément, un booléen `necessite_vehicule` sur
`Service` (défaut `true`, comportement historique préservé pour tous les services existants) gate
l'affichage/obligation des champs véhicule fixes (type_panneau, couleur, marque, modele, plaque,
equipe_gps, etat_vehicule) — les champs personnalisés, eux, restent disponibles pour n'importe quel
service, indépendamment de ce booléen.

**⚠️ Action requise avant utilisation :** migration additive pas encore appliquée (même précaution que
pour `gravite`/`mot_renouvellement` précédemment) :
`prisma/migrations/add_champs_prestataire_dynamiques.sql` (`ALTER TABLE "services" ADD COLUMN
"necessite_vehicule"...`, `ALTER TABLE "prestataires" ADD COLUMN "donnees"...`, `CREATE TABLE
"champs_prestataire"...`) — à exécuter avec `npx prisma db execute --file
prisma/migrations/add_champs_prestataire_dynamiques.sql --schema prisma/schema.prisma` puis
`npx prisma generate`.

**Ce qui a changé :**
- `prisma/schema.prisma` : `Service.necessite_vehicule` (Boolean, défaut `true`),
  `Prestataire.donnees` (Json?), nouveau modèle `champs_prestataire` (jumeau de `champs_rapport`, sans
  `agregation` — non pertinent pour une fiche statique, pas une série temporelle).
- `lib/validation/champsDynamiquesSchemas.ts` (nouveau) : `buildDonneesSchema`/`validateDonnees`
  extraites de `rapportJournalierSchemas.ts` (qui les re-exporte désormais, zéro changement pour les
  appelants existants) — la logique de validation dynamique "cle → valeur" est générique, partagée
  entre rapports journaliers et prestataires.
- `lib/validation/serviceChampPrestataireSchemas.ts` (nouveau) : schémas Joi create/update pour
  `champs_prestataire`, jumeaux de `serviceChampRapportSchemas.ts`.
- `lib/validation/prestataireSchemas.ts`, `lib/validation/serviceSchemas.ts` : acceptent respectivement
  `donnees` (objet libre, validation fine déléguée à `validateDonnees()` côté route) et
  `necessite_vehicule`.
- `app/api/services/[id]/champs-prestataire/route.ts` + `[champId]/route.ts` (nouveaux) : CRUD
  identique au pattern `champs-rapport` — GET liste triée, POST création (ADMIN), PATCH seul (pas de
  DELETE, soft-delete via `actif:false`, `cle`/`type_champ` immuables après création pour ne jamais
  invalider un historique déjà saisi).
- `app/api/prestataires/route.ts` (POST) et `[id]/route.ts` (PUT) : chargent la config du service
  (`necessite_vehicule` + champs actifs), valident `donnees` avec `validateDonnees()`, ignorent
  silencieusement (sans rejeter) les champs véhicule envoyés si le service n'en a pas besoin. Sur PUT :
  fusion superficielle de `donnees` si le service ne change pas (une modification partielle ne doit pas
  effacer les autres valeurs) ; **réinitialisation de `donnees` si le service change** (décision
  utilisateur — les anciennes valeurs ne correspondent plus forcément aux champs du nouveau service).
- `components/services/ServiceChampsPrestataireManager.tsx` + `ServiceChampPrestataireFormModal.tsx`
  (nouveaux) : copie structurelle des équivalents `champs-rapport` (pas d'abstraction partagée — les
  deux ne diffèrent que par un champ et leur route API, cohérent avec le niveau de duplication déjà
  toléré dans ce projet, ex. Add/EditPrestataire).
- `components/services/DetailService.tsx` : nouveau bloc "Type de prestataire" (Avec/Sans véhicule,
  même pattern de sauvegarde instantanée que `mode_rapport`) + montage du nouveau manager (toujours
  visible, indépendant du toggle véhicule).
- `hooks/useServiceChampsPrestataire.ts` + `lib/prestataires/donneesPayload.ts` (nouveaux) : logique
  partagée par les 3 formulaires prestataire (fetch de la config du service sélectionné + coercition
  des valeurs par type avant envoi) — évite que `AddPrestataire.tsx`, `EditPrestataire.tsx` et
  `QuickAddPrestataireModal.tsx` divergent silencieusement.
- `AddPrestataire.tsx`, `EditPrestataire.tsx`, `QuickAddPrestataireModal.tsx` : section "Informations
  véhicule" masquée si `necessite_vehicule` est faux pour le service sélectionné ; nouvelle section
  "Champs additionnels" (mêmes types d'input que `RapportJournalierForm.tsx` : NOMBRE/TEXTE/HEURE/
  BOOLEEN/LISTE_CHOIX) ; validation obligatoire manuelle au submit. `QuickAddPrestataireModal.tsx` ne
  fabrique plus de valeurs vides (`couleur:""`, `marque:""`...) pour les champs non affichés — corrigé
  au passage l'incohérence UI/Yup sur `type_panneau` (marqué requis dans l'UI, optionnel dans Yup).
- `components/prestataires/DetailPrestataire.tsx` : les informations véhicule (InfoRows + carte "État
  véhicule") sont masquées si `necessite_vehicule` est faux. Nouvelle carte "Champs additionnels" —
  résolution du label **y compris pour les champs depuis désactivés**, pour qu'une donnée déjà saisie
  ne disparaisse jamais silencieusement de l'affichage.

## 2026-08-13 — Répartition des prestataires par service sur le tableau de bord

**Pourquoi :** demande utilisateur — la carte "Prestataires" du tableau de bord montrait le total et
la disponibilité globale, mais pas la répartition par service, pourtant utile pour voir en un coup
d'œil où sont concentrés les prestataires.

**Ce qui a changé :**
- `app/api/statistiques/route.ts` : nouvelle requête `prisma.service.findMany` (avec
  `_count: { prestataires: true }`) ajoutée au `$transaction` existant — coût négligeable, une requête
  de plus dans un batch qui en avait déjà 9. Résultat exposé sous `prestataires.parService` (services
  triés par nombre de prestataires décroissant, services à 0 prestataire filtrés).
- `components/dashboard/PrestatairesStats.tsx` : nouvelle section "Par service" dans la même carte
  (sous le donut disponibilité existant) — une ligne par service (pastille de couleur cyclique + nom +
  total) avec une barre de progression proportionnelle au total global, même style que les barres
  Disponibles/Indisponibles déjà présentes dans la carte.
- `app/(dashboard)/dashboard/page.tsx` : `DashboardStats.prestataires` étendu avec `parService`.

## 2026-08-13 — Fix : libération des prestataires en fin de campagne sans vérification matérielle

**Pourquoi :** demande utilisateur — à la fin d'une campagne, TOUS les prestataires assignés passaient
à INACTIF (grisés), y compris ceux dont la vérification matérielle n'avait pas encore été faite. Seuls
les prestataires ayant une vérification matérielle enregistrée pour cette campagne doivent basculer
INACTIF ; les autres doivent rester ACTIF jusqu'à ce que leur vérification soit faite.

**Deux mécanismes de libération trouvés, tous deux corrigés :**
1. `lib/business/uninstallation.ts` (`libererPrestataires`) — appelée quand une campagne passe
   manuellement au statut TERMINEE (`PUT /api/campagnes/[id]/status`). Marquait toutes les affectations
   ACTIF/INACTIF de la campagne en INACTIF, sans regarder si une vérification matérielle
   (`MaterielsCase`) existait. Corrigé : ne cible désormais que les prestataires pour lesquels au moins
   un `MaterielsCase` existe pour cette campagne (`distinct` sur `id_prestataire`) — les autres restent
   inchangés (donc ACTIF).
2. `lib/utils/providerAutoRelease.ts` (`autoReleaseProviders`, appelée par le cron
   `/api/prestataires/cron`) — libère automatiquement les affectations dont `date_fin` est dépassée,
   indépendamment du statut de la campagne. Même bug : toutes les affectations expirées étaient
   clôturées sans vérifier l'existence d'une vérification matérielle. Corrigé de la même façon (filtrage
   par paires exactes `id_campagne`+`id_prestataire` ayant un `MaterielsCase`, via `OR` sur les paires
   plutôt que deux listes `in` séparées — évite un croisement incorrect entre campagnes/prestataires
   non liés).
- **Libération différée** : `app/api/materiels-cases/route.ts` (POST, création d'une vérification) —
  si la campagne est déjà terminée (statut `TERMINEE` ou `date_fin` dépassée) et que l'affectation est
  encore ACTIF au moment où la vérification matérielle est enfin créée, elle est immédiatement basculée
  INACTIF et le prestataire rendu disponible à ce moment-là — c'est le "jusqu'au moment où vérification
  matériel fait" demandé, pas une libération qui n'arriverait jamais.

## 2026-08-13 — Fix : décalage d'index appliqué à tort au mot par défaut "Renouvellement"

**Pourquoi :** demande utilisateur, correction de l'entrée précédente sur ce sujet — le décalage de +1
("la campagne d'origine compte comme 1") ne doit s'appliquer QUE quand le mot configuré est différent
de "Renouvellement" (ex. "Jours"). Avec le mot par défaut "Renouvellement", la campagne d'origine n'est
justement pas un "renouvellement" — seuls les renouvellements portent ce mot, donc le premier doit
s'appeler "Renouvellement 1", pas "Renouvellement 2".

**Ce qui a changé :**
- `lib/business/renewal.ts` et `app/api/campagnes/[id]/route.ts` (calcul de
  `prochain_renouvellement_label`) : le décalage devient conditionnel —
  `const decalage = motRenouvellement === "Renouvellement" ? 0 : 1`. Avec le mot par défaut : premier
  renouvellement = "Renouvellement 1" (comportement historique, inchangé). Avec un mot personnalisé
  (ex. "Jours") : la campagne d'origine compte comme "1", donc premier renouvellement = "Jours 2",
  comme demandé dans l'entrée précédente.

## 2026-08-13 — Masquer les sections "campagne mère uniquement" sur les renouvellements

**Pourquoi :** demande utilisateur — les campagnes renouvelées affichaient encore des sections censées
n'exister que sur la campagne d'origine (Fichiers, Rapports journaliers), redondantes puisqu'une
campagne renouvelée reprend les mêmes fichiers/rapports que l'originale. Un précédent (`Photos
terrain`, masquée via `!campagne.id_campagne_parent`) existait déjà pour ce même principe.

**Ce qui a changé :**
- `components/campagnes/DetailCampagne.tsx` : nouvelle variable `estRenouvellement =
  !!campagne.id_campagne_parent`, réutilisée pour masquer :
  - la section **Fichiers** (tout le bloc `CollapsibleSection`, plus affiché du tout sur un
    renouvellement) ;
  - la section **Rapports journaliers** (`showRapportsJournaliers` inclut désormais
    `!estRenouvellement`) ;
  - la section **Photos terrain**, déjà masquée avant cette entrée — simplement rebasée sur la même
    variable nommée pour rester cohérente avec les deux nouvelles.
- Non touché volontairement : la section **Album photos** (photos d'affichage par prestataire) —
  chaque renouvellement a ses propres affectations/photos, pas une donnée dupliquée de la mère.

## 2026-08-13 — Fix : modification du service/lieu d'une campagne ignorée + lieu non pré-rempli

**Pourquoi :** demande utilisateur — dans le formulaire de modification d'une campagne, changer le
service n'était jamais pris en compte après enregistrement, et le champ Lieu ne se pré-remplissait pas
avec la valeur actuelle à l'ouverture du formulaire.

**Deux causes distinctes trouvées :**
1. `lib/validation/campagneSchemas.ts` (`campagneUpdateSchema`) ne déclarait pas `id_client`,
   `id_lieu`, ni `id_service`. `validateData()` valide avec `stripUnknown: true` — ces trois champs
   étaient donc silencieusement retirés du payload avant d'atteindre `prisma.campagne.update()`, quel
   que soit ce que l'utilisateur avait choisi dans le formulaire. Le service (et le lieu, et le client)
   ne pouvaient donc **jamais** être modifiés via ce formulaire, même si le formulaire les envoyait
   correctement.
2. `app/api/campagnes/tree/route.ts` (utilisé par `CampagneTreeTable.tsx`, la liste de campagnes
   actuellement en service) ne sélectionnait pas du tout la relation `lieu` — seulement `client` et
   `service`. `EditCampagne.tsx` préremplit `id_lieu` depuis `campagne.lieu?.id_lieu`, qui était donc
   toujours `undefined` quand le formulaire s'ouvrait depuis cette liste, d'où un champ Lieu vide au
   lieu du lieu actuel.

**Ce qui a changé :**
- `campagneUpdateSchema` : `id_client`, `id_lieu`, `id_service` ajoutés (optionnels — la mise à jour
  reste partielle comme avant). Aucune vérification d'existence de la FK ajoutée côté route (comme
  c'était déjà le cas pour les autres champs de ce formulaire) — une contrainte de clé étrangère
  invalide remonterait une erreur Prisma générique, pas un cas attendu en usage normal.
- `app/api/campagnes/tree/route.ts` : `lieu: { select: { id_lieu, nom, ville } }` ajouté au `select` —
  `CampagneNode` (frontend) déclarait déjà ce champ optionnel, seule l'API ne le renvoyait pas.
- En cours de route, un caractère `*` orphelin (erreur de syntaxe bloquant la compilation) trouvé et
  retiré dans `lib/validation/serviceSchemas.ts`.

## 2026-08-13 — La campagne d'origine compte comme "1" + aperçu du prochain renouvellement

**Pourquoi :** demande utilisateur, suite à l'entrée précédente — la campagne d'origine (jamais
renommée) devait être considérée comme le "1" de la série (ex. "Jours 1"), le premier renouvellement
devenant alors "2" et non "1". Par ailleurs, avant même de créer un renouvellement, l'utilisateur veut
voir directement quel numéro/mot il est en train de créer (ex. "Renouvellement 1" ou "Jours 4").

**Ce qui a changé :**
- `lib/business/renewal.ts` : l'index affiché dans `nom_campagne` est désormais `index_numero + 1`
  (ou `renouvellementsDeja.length + 2` en repli legacy) — la campagne d'origine occupe implicitement
  la place "1" (elle n'est pas renommée), donc le premier renouvellement réel devient "2". Le
  `numero_campagne` (`-R{n}`) lui-même n'est **pas** décalé — seul le libellé affiché change, portée
  volontairement limitée au nom comme précédemment.
- `app/api/campagnes/[id]/route.ts` : `mot_renouvellement` ajouté au `select` imbriqué de `service` ;
  nouveau champ calculé `prochain_renouvellement_label` (même règle d'indexation que `renewal.ts`,
  recalculé en lecture seule via `genererNumeroRenouvellement`) — donne un aperçu de ce que serait le
  nom du prochain renouvellement, sans en créer un.
- `components/campagnes/RenewCampaignModal.tsx` : affiche ce libellé dans le titre (badge) et la
  description du dialogue de renouvellement — l'utilisateur voit "Jours 4" (par ex.) avant même de
  valider, au lieu de le découvrir après coup sur la nouvelle campagne créée.
- `components/campagnes/DetailCampagne.tsx` : relaie `prochain_renouvellement_label` depuis la
  campagne chargée vers `RenewCampaignModal`.

## 2026-08-13 — Mot de renouvellement configurable par service + numérotation incrémentée

**Pourquoi :** demande utilisateur — le nom d'une campagne renouvelée était toujours suffixé du mot fixe
"(Renouvellement)", sans numéro (un 2ᵉ renouvellement affichait encore juste "(Renouvellement)", jamais
"(Renouvellement 2)"), et le mot lui-même était figé alors que certains services utilisent un vocabulaire
différent (ex. "Jours" au lieu de "Renouvellement" pour le service Mini Bus).

**⚠️ Action requise avant utilisation :** nouvelle colonne nullable sur `Service`, pas encore appliquée
sur la base à la demande de l'utilisateur (même précaution que pour `gravite` sur `Incident`) :
`prisma/migrations/add_mot_renouvellement_to_service.sql` (`ALTER TABLE "services" ADD COLUMN
"mot_renouvellement" TEXT;`, additif, sans backfill) — à exécuter avec
`npx prisma db execute --file prisma/migrations/add_mot_renouvellement_to_service.sql --schema
prisma/schema.prisma` puis `npx prisma generate`.

**Ce qui a changé :**
- `prisma/schema.prisma` : `Service.mot_renouvellement String?` — repli sur `"Renouvellement"` côté code
  si vide/non configuré, donc aucun changement de comportement pour les services existants tant que la
  migration n'a pas été appliquée et le champ configuré.
- `lib/validation/serviceSchemas.ts` (`serviceUpdateSchema`) : `mot_renouvellement` accepté (optionnel,
  1-30 caractères).
- `app/api/services/[id]/route.ts` : `mot_renouvellement` ajouté aux `select` du `GET` et de la réponse
  du `PUT` (la route ne nécessitait aucune autre logique — elle passait déjà `validation.data`
  directement à `prisma.service.update()`).
- `lib/business/numeroCampagne.ts` (`genererNumeroRenouvellement`) : retourne désormais `{ numero,
  index }` au lieu du seul numéro formaté — l'index de renouvellement (déjà calculé correctement pour
  le suffixe `-R{n}` de `numero_campagne`) est réutilisé tel quel pour numéroter le nom, plutôt que de
  dupliquer la logique de comptage.
- `lib/business/renewal.ts` (`renewCampaign`) : le nom de la campagne renouvelée utilise maintenant le
  mot configuré du service + l'index de renouvellement (`"NomCampagne (Jours 2)"` par ex.). Repli sur le
  nombre de renouvellements directs déjà créés (`renouvellementsDeja`, déjà chargé pour l'éligibilité
  des prestataires) si la campagne d'origine n'a pas de `numero_campagne` (cas legacy). Un éventuel
  suffixe `(Mot N)` déjà présent dans le nom (renouvellement d'un renouvellement) est retiré avant
  d'ajouter le nouveau, pour éviter un empilement du type `"Campagne (Jours 1) (Jours 1)"`.
- `components/services/DetailService.tsx` : nouveau bloc de configuration "Mot de renouvellement"
  (même page que le réglage `mode_rapport` existant), avec suggestions rapides ("Renouvellement" /
  "Jours"), champ texte libre pour un mot personnalisé, bouton "Enregistrer" (PUT scopé à ce seul champ,
  même pattern que `handleModeChange`) et aperçu du résultat.
- Portée volontairement limitée au nom enregistré de la campagne — `TypeCampagne` et
  `TypePaiement.RENOUVELLEMENT` (classification de paiement, sans rapport avec le nommage) ne changent
  pas.

## 2026-08-07 — REDEPLOY

## 2026-08-06 — Niveau de gravité des incidents + avertissement à l'affectation

**Pourquoi :** demande utilisateur — pouvoir classer les incidents du moins au plus grave (bas/moyen/
grave), déclencher automatiquement une pénalité de score quand un incident grave est signalé, et
avertir explicitement avant d'assigner à une nouvelle campagne un prestataire ayant un incident grave
non résolu en cours — pour ne plus le découvrir après coup.

**⚠️ Action requise avant utilisation :** cette fonctionnalité dépend d'une colonne qui n'existe pas
encore en base. Le fichier `prisma/migrations/add_gravite_to_incident.sql` est prêt (additif, valeur par
défaut `MOYEN` pour les incidents existants, aucune perte de données) mais n'a **pas** été exécuté sur la
base à la demande de l'utilisateur — à appliquer manuellement avant tout déploiement, avec :
`npx prisma db execute --file prisma/migrations/add_gravite_to_incident.sql --schema prisma/schema.prisma`,
puis `npx prisma generate`.

**Ce qui a changé :**
- `prisma/schema.prisma` : nouvel enum `GraviteIncident` (`BAS` / `MOYEN` / `GRAVE`) et champ
  `Incident.gravite` (défaut `MOYEN`).
- `lib/validation/incidentSchemas.ts` : `gravite` requis à la création, optionnel à la modification
  (même contrainte `BAS`/`MOYEN`/`GRAVE`).
- `app/api/incidents/route.ts` (POST) et `[id]/route.ts` (PUT) : sauvegardent `gravite` ; si
  `gravite === "GRAVE"`, le `score` du prestataire est mis à `2` dans la même transaction. **Pas de
  restauration automatique** si l'incident est ensuite modifié ou supprimé — hors périmètre demandé, à
  garder en tête si un score semble "bloqué" à 2 après correction d'un incident déclaré par erreur.
- `app/api/prestataires/route.ts` (GET) : inclut désormais le dernier incident `GRAVE` de chaque
  prestataire (type, date, commentaire) — `take: 1`, coût négligeable, utilisé par l'écran d'affectation.
- `components/prestataires/GraviteBadge.tsx` (nouveau) : badge coloré partagé (gris/ambre/rouge) —
  réutilisé par le registre, la fiche prestataire et le dialogue d'avertissement.
- `AddIncidentModal.tsx` : sélecteur de gravité (3 boutons, avec note explicite quand "Grave" est
  choisi) ; `prestataireId` devient optionnel — quand absent (déclaration depuis le registre global),
  un sélecteur de prestataire (`SearchableSelect`, déjà utilisé par `AddAppelModal`) apparaît en tête de
  formulaire.
- `IncidentsRegistre.tsx` : bouton "Déclarer un incident" en en-tête (ouvre `AddIncidentModal` sans
  `prestataireId` fixé) ; badge de gravité sur chaque carte et dans le dialogue de détail.
- `DetailPrestataire.tsx` : badge de gravité ajouté sur chaque carte incident existante.
- `DetailCampagne.tsx` : dans la liste "Assigner un prestataire", une icône d'avertissement rouge
  apparaît à côté du nom d'un prestataire ayant un incident grave en cours. Cliquer sur "Assigner"
  avec un tel prestataire sélectionné ouvre d'abord un dialogue d'avertissement récapitulant le(s)
  prestataire(s) concerné(s) (type d'incident, date, aperçu du commentaire) — l'affectation ne se fait
  qu'après confirmation explicite ("Assigner quand même"). `handleAssign` renommée `performAssign`
  (l'ancien appel direct), nouvelle fonction `handleAssignClick` fait le contrôle avant.

## 2026-08-06 — Breadcrumb + registre global des incidents (section Prestataires)

**Pourquoi :** demande utilisateur — la section "Prestataires" n'avait aucune navigation contextuelle en
haut de page, et il n'existait aucun moyen de voir tous les incidents déclarés en un seul endroit (les
incidents n'étaient visibles que fiche par fiche, dans `DetailPrestataire.tsx`) — pas pratique pour
suivre les incidents dans leur ensemble.

**Ce qui a changé :**
- `components/ui/breadcrumb.tsx` : déjà scaffoldé par shadcn (`npx shadcn add breadcrumb`) mais jamais
  utilisé nulle part dans le projet — aucune réinstallation nécessaire.
- `components/prestataires/PrestatairesBreadcrumb.tsx` (nouveau) : petit composant générique — prend une
  liste `{ label, href? }[]`, le dernier élément est toujours affiché comme page courante (non cliquable).
  Partagé entre les 3 pages de la section pour rester cohérent.
  - `/prestataires` (liste) : `Prestataires`
  - `/prestataires/[id]` (fiche) : `Prestataires > {nom} {prénom}`
  - `/prestataires/incidents` (nouveau) : `Prestataires > Incidents déclarés`
- `app/(dashboard)/prestataires/incidents/page.tsx` + `components/prestataires/IncidentsRegistre.tsx`
  (nouveaux) : registre global de tous les incidents, tous prestataires confondus (route statique — passe
  devant `[id]/page.tsx` sans conflit, Next.js priorise les segments statiques sur les segments
  dynamiques du même niveau). Recherche client (nom du prestataire ou type d'incident), carte compacte
  par incident (prestataire concerné avec lien vers sa fiche, type, date, aperçu du commentaire, nombre
  de photos) + bouton "Voir plus" ouvrant un `Dialog` (détail complet : commentaire entier, galerie photo
  avec lightbox plein écran au clic — même pattern que `DetailPrestataire.tsx`).
- `app/api/incidents/route.ts` (GET) : ajoute `prestataire: { select: { id_prestataire, nom, prenom } }`
  à l'`include` — nécessaire pour afficher "quel prestataire" dans un registre qui liste tous les
  incidents sans filtre (`DetailPrestataire.tsx` n'en avait pas besoin, toujours filtré sur un seul
  prestataire via `?prestataireId=`).
- `PrestataireTable.tsx` (liste) et `DetailPrestataire.tsx` (fiche) : ajout du breadcrumb en haut de page,
  + bouton "Incidents déclarés" dans l'en-tête de la liste pour accéder au nouveau registre.

## 2026-08-06 — Support des déploiements de nuit traversant minuit

**Pourquoi :** demande utilisateur — le message d'erreur exposé par le fix précédent a révélé la vraie
cause d'un blocage : les campagnes de nuit (ex. 22h00 → 01h00) étaient rejetées avec "L'heure de fin
doit être après l'heure de début (scindez en 2 rapports si le déploiement traverse minuit)". Scinder
artificiellement en 2 rapports pour une seule vraie tournée de nuit n'est pas une solution acceptable.

**Ce qui a changé :**
- `combinerDateHeure()` (dupliquée dans `route.ts` et `[rapportId]/route.ts`, mêmes fichiers qui
  géraient déjà `date_rapport` + heure) accepte un paramètre `lendemain` : quand vrai, l'heure est
  combinée avec le jour calendaire **suivant** `date_rapport` au lieu du même jour.
- Dans les deux routes, avant de combiner les heures : si `heure_fin < heure_debut` (comparaison de
  chaînes "HH:mm", ex. "01:00" < "22:00"), c'est désormais interprété comme un déploiement de nuit —
  `heure_fin` est combinée avec le jour suivant plutôt que rejetée. Le contrôle de cohérence devient
  "l'heure de fin doit être différente de l'heure de début" (seul cas encore rejeté : durée nulle).
- Aucun autre fichier à toucher : `duree_heures` (agrégation, PDF, liste des rapports) est déjà calculée
  comme une différence de `Date` absolues (`fin.getTime() - debut.getTime()`) — une fois que `heure_fin`
  pointe vers le bon jour calendaire côté base de données, la durée d'une tournée de nuit se calcule
  juste, sans aucun changement d'affichage ou d'agrégation nécessaire.
- `RapportJournalierForm.tsx` : petite note explicative sous les champs heure ("Déploiement de nuit
  détecté (fin avant début) — l'heure de fin sera comptée le lendemain") pour que le comportement ne
  surprenne pas silencieusement à la saisie.

## 2026-08-06 — Fix : `lireErreurReponse` ratait le message sur les erreurs `AppError`

**Pourquoi :** demande utilisateur — malgré le fix précédent (messages d'erreur exploitables), une
erreur 400 à la création d'un rapport journalier s'affichait toujours comme "Enregistrement du rapport :
Erreur HTTP 400." sans aucun détail.

**Cause :** l'API ne renvoie pas le détail d'erreur sous une clé JSON unique — `validateStrict` (validation
Joi précoce, ex. `rapportJournalierCreateSchema`) renvoie `{ message: "..." }`, mais tout ce qui passe par
`AppError`/`handleApiError` (`lib/utils/errorHandler.ts`) — notamment `validateDonnees()` qui valide les
champs personnalisés du service (`donnees`) — renvoie `{ error: "..." }`. `lireErreurReponse` (ajouté la
veille) ne lisait que `.message`, donc pour toute erreur passée par `AppError` (typiquement : un champ
personnalisé obligatoire non rempli, ou une valeur numérique invalide) le vrai message était perdu et
remplacé par le générique "Erreur HTTP 400".

**Ce qui a changé :**
- `RapportJournalierForm.tsx` (`lireErreurReponse`) : vérifie désormais `corps.message` **puis**
  `corps.error` avant de retomber sur les messages génériques par code HTTP. Un champ personnalisé mal
  rempli affiche maintenant le vrai message Joi (ex. "Le champ X est requis") au lieu de "Erreur HTTP 400".
- Pas de changement d'API touché — c'est uniquement la lecture côté client qui était incomplète, pas la
  réponse serveur elle-même (déjà correcte, juste sous une clé différente selon le chemin de code).

## 2026-08-06 — Messages d'erreur exploitables sur le formulaire rapport journalier

**Pourquoi :** demande utilisateur — en cas d'échec à l'enregistrement (création ou édition), le
message affiché était systématiquement générique ("Erreur lors de l'enregistrement du rapport",
parfois juste "Failed to fetch"), impossible de savoir si la cause était des photos trop lourdes, un
champ mal rempli, ou autre chose.

**Cause identifiée :** `err.message || "Erreur lors de l'enregistrement du rapport"` — quand le serveur
répond avec un statut d'erreur mais un corps non-JSON ou sans `message` (page d'erreur HTML d'un proxy/
hébergeur qui rejette une requête trop volumineuse, timeout, etc.), `err.message` est `undefined` et le
message générique codé en dur s'affiche à la place — sans aucune indication de la cause réelle. Par
ailleurs, si `fetch` lui-même échoue avant d'obtenir une réponse (upload interrompu par une connexion
lente avec beaucoup de photos), le message brut du navigateur ("Failed to fetch") remontait tel quel.

**Ce qui a changé :**
- `RapportJournalierForm.tsx` :
  - `lireErreurReponse(res)` (nouveau) : lit le `message` JSON s'il existe, sinon retombe sur un message
    explicite selon le code HTTP — 413 → "photos trop volumineuses pour le serveur", 401/403 → "session
    expirée", 408/504 → "délai dépassé, probablement une connexion lente avec plusieurs photos",
    5xx → "erreur serveur", sinon le code HTTP brut. Toujours mieux qu'un message vide.
  - `appelApi(...)` (nouveau) : enveloppe chaque appel `apiClient` pour transformer un échec réseau brut
    (fetch qui rejette) en message compréhensible plutôt que de laisser remonter "Failed to fetch" tel
    quel, tout en loggant l'erreur complète dans la console pour le diagnostic technique.
  - Chaque étape (upload photos d'un arrêt, création/modification du rapport, ajout/modification/
    suppression d'un arrêt) a désormais son propre message contextualisé, ex. `Envoi des photos de
    l'arrêt "Akwa" : Photos trop volumineuses pour le serveur (HTTP 413)...` — permet de savoir
    précisément quelle étape a échoué et pourquoi, sans avoir à deviner entre "champ mal rempli" et
    "photo trop lourde".

## 2026-08-06 — Édition des rapports journaliers + compression photos manquante

**Pourquoi :** demande utilisateur — deux problèmes bloquants sur les rapports journaliers :
1. impossible de modifier un rapport déjà enregistré (seuls la création et la suppression existaient
   côté frontend, alors que l'API backend supportait déjà tout : `PATCH` sur le rapport,
   `POST`/`PATCH`/`DELETE` par arrêt) ;
2. l'envoi de plusieurs photos à la fois échouait souvent — cause : `RapportJournalierForm.tsx`
   n'appliquait aucune compression avant l'upload, contrairement à `PhotoTerrainForm.tsx` qui utilise
   déjà `compressImage` (export de `PhotoZone.tsx`) pour ce même problème.

**Ce qui a changé :**
- `RapportJournalierForm.tsx` :
  - `addArretPhotos` compresse maintenant chaque photo (`compressImage(f, 1600, 0.7)`, séquentiel pour
    limiter le pic mémoire sur mobile) avant de l'ajouter aux aperçus — même traitement que
    `PhotoTerrainForm.tsx`.
  - Nouveau mode édition via un prop optionnel `rapportExistant` (type `RapportJournalierExistant`,
    exporté) : préremplit tous les champs (date, heures — relues directement depuis l'heure UTC du
    DateTime stocké, itinéraire, commentaire, champs personnalisés, arrêts). `ArretDraft` distingue
    désormais `existingUrls` (photos déjà en ligne, affichées avec un bouton de suppression individuel)
    de `previews` (nouvelles photos locales à uploader) — évite de re-uploader les photos déjà stockées
    à chaque modification.
  - À la soumission en mode édition : `PATCH` sur le rapport pour les champs fixes, puis réconciliation
    des arrêts par diff avec l'état d'origine — arrêts retirés du formulaire → `DELETE`, arrêts
    existants modifiés (lieu et/ou photos) → `PATCH` par arrêt, nouveaux arrêts → `POST`. Aucune
    nouvelle route API n'a été nécessaire, tout existait déjà côté backend
    (`app/api/campagnes/[id]/rapports-journaliers/[rapportId]/...`), seul le frontend ne l'exploitait
    pas.
- `CampagneRapportsJournaliers.tsx` : bouton "Modifier" (icône crayon) par ligne de rapport, visible aux
  mêmes conditions que le bouton supprimer (auteur ou admin). Le state `showForm` (booléen) devient
  `formMode` (`null | "create" | RapportJournalier`) pour partager la même zone de formulaire entre
  création et édition sans dupliquer le markup. `Arret` gagne le champ `id_arret` (déjà renvoyé par
  l'API, juste absent du type frontend) — nécessaire pour cibler les routes `.../arrets/[arretId]`.

## 2026-08-05 — Fix pages blanches en série sur commentaire très long (rapport global)

**Pourquoi :** demande utilisateur — après le passage en carte dédiée (entrée précédente), le bug de
page(s) blanche(s) réapparaissait sur la page "Jour N" du **rapport global**, sur un jour dont le
commentaire est particulièrement long.

**Ce qui a changé :**
- `RapportFinalPDF.tsx` (`JourStatsPage`) : `wrap={false}` retiré de la carte `commentCard`. Un
  commentaire est un champ libre sans limite de longueur (`RapportJournalierForm.tsx`, `<textarea>` sans
  `maxLength`) ; un bloc marqué `wrap={false}` plus haut que la hauteur d'une page entière ne peut par
  définition jamais être placé — react-pdf le renvoie alors à la page suivante en boucle, ce qui produit
  une **série** de pages presque blanches (le bug était plus visible sur le rapport global car c'est là
  qu'un commentaire anormalement long a été testé, mais le composant `JourStatsPage` est strictement le
  même pour les deux rapports — pas de duplication de code entre global et journalier). En repassant en
  wrap normal (déjà en alignement haut depuis le fix précédent, pas centré), un commentaire qui déborde
  continue simplement en haut de la page suivante, sans jamais produire de page vide, quelle que soit sa
  longueur. Seule concession : le titre "Commentaire du jour" ne se répète pas sur une éventuelle page de
  continuation (cas rare en pratique).

## 2026-08-05 — Commentaire du jour en carte dédiée (au lieu du top-align seul)

**Pourquoi :** demande utilisateur — suite au fix "page blanche" (entrée précédente), le choix retenu
entre les deux options proposées (top-align simple vs. bloc dédié avec titre) est le **bloc dédié** :
un commentaire long qui bascule sur une page suivante doit avoir l'air voulu (titre + carte), pas
juste un paragraphe qui traîne en haut d'une page par ailleurs vide.

**Ce qui a changé :**
- `RapportFinalPDF.tsx` (`JourStatsPage`) : le commentaire n'est plus un simple `<Text>` en bas de la
  carte "Jour N" — c'est désormais sa propre carte (`commentCard`, fond gris clair, bordure arrondie)
  avec un titre "Commentaire du jour" (coloré selon `accentColor`), placée sous la carte stats. Les deux
  cartes ont chacune `wrap={false}` : la carte stats (bandeau + itinéraire + grille) ne se coupe jamais,
  et si la carte commentaire ne tient pas dans l'espace restant de la page, elle bascule **entière** en
  haut de la page suivante plutôt que de couper le texte au milieu d'une phrase — dans les deux cas elle
  se présente comme une section à part entière, jamais comme un fragment orphelin.
- Styles simplifiés en conséquence : `jourCardBodyTop` retrouve un `paddingBottom` fixe (la logique
  conditionnelle liée à la présence du commentaire disparaît, plus nécessaire puisqu'il n'est plus
  imbriqué dans la carte stats) ; anciens `jourCardBodyComment`/`jourCardComment` remplacés par
  `commentCard`/`commentCardLabel`/`commentCardText`.

## 2026-08-05 — Page de garde + personnalisation sur le rapport journalier individuel

**Pourquoi :** demande utilisateur (complément de l'entrée précédente) — le rapport journalier
individuel doit avoir sa propre page de garde (image + couleur d'accent personnalisables), exactement
comme le rapport global, pas juste les pages "Jour N".

**Ce qui a changé :**
- `RapportFinalPDF.tsx` : `Cover` découplé de `RapportFinalData` et exporté — accepte désormais des
  props explicites (`titleLines`, `nomCampagne`, `nomService`, `descText`, `periodText`, `activityLabel`,
  `activityValue`, en plus de `coverImageOverride`/`accentColor` déjà existants) au lieu de dépendre de
  la structure du rapport global. Le composant `RapportFinalPDF` (export par défaut) calcule maintenant
  ces valeurs lui-même avant de les passer à `Cover` — rendu visuel inchangé pour le rapport global.
- `RapportJournalierPDF.tsx` : ajoute la page de garde en tête de document, avec titre "RAPPORT
  JOURNALIER / JOUR N", période = date du jour, et "DURÉE" à la place de "JOURS D'ACTIVITÉ" (n'aurait
  pas de sens sur un seul jour). Nouveaux props `nomService` (pour le libellé + l'image de couverture par
  défaut du service, via `getServiceCoverImage`) et `coverImageOverride`.
- `CampagneRapportsJournaliers.tsx` : le bouton PDF par ligne de rapport ouvre désormais la même
  modale `ReportCustomizationModal` que le rapport global (upload d'image de couverture + choix de
  couleur d'accent, réglages non persistés) avant de générer le PDF du jour. Nouveau prop `nomService`
  (transmis depuis `DetailCampagne.tsx`, `campagne.service.nom`, déjà chargé — aucun appel réseau
  supplémentaire).

## 2026-08-05 — Rapport journalier individuel (PDF) + fix page blanche sur commentaire long

**Pourquoi :** demande utilisateur — deux problèmes distincts mélangés dans `RapportFinalPDF` :
1. sur la page "Jour N" (stats du jour), un commentaire un peu long qui passait à la ligne créait une
   page quasi vide dans le PDF généré, même bug de fond que celui déjà corrigé pour la grille photo
   (voir entrée du 2026-07-28) mais jamais traité pour le texte du commentaire.
2. il n'existait aucun moyen de générer le rapport d'**un seul jour** de campagne : seul le bouton
   "Rapport global" (toute la campagne, avec page "Indicateurs clés" agégée sur tous les jours) était
   disponible. Le besoin métier est de pouvoir éditer le rapport d'un jour précis indépendamment.

**Ce qui a changé :**
- `RapportFinalPDF.tsx` :
  - Cause du bug page blanche : `jourStatsBody` centrait tout verticalement (`justifyContent: "center"`)
    dans une page de hauteur fixe ; quand le commentaire faisait déborder la carte, react-pdf coupait le
    bloc et le reliquat (souvent une seule ligne de texte) atterrissait seul, toujours centré, sur une
    page suivante — visuellement une page presque vide. Corrigé en (a) passant `jourStatsBody` en
    alignement haut (`flex-start`) au lieu de centré, et (b) isolant le bandeau+itinéraire+grille de stats
    dans un bloc `wrap={false}` indivisible, avec le commentaire (seule partie à longueur variable) rendu
    séparément juste en dessous, libre de s'étendre normalement sur une page suivante si besoin — un
    éventuel débordement se voit alors comme du texte qui continue en haut de la page, pas comme une page
    vide.
  - `Footer` accepte désormais un prop `label` (défaut `"Rapport Global"`) et `JourPage`/`JourStatsPage`/
    `JourPhotosPages` un prop `footerLabel` transmis en cascade, pour permettre au rapport journalier
    individuel d'afficher "Rapport Journalier" en pied de page au lieu de "Rapport Global".
  - `JourPage` est désormais exporté (était un composant interne) pour être réutilisé par le nouveau
    rapport journalier individuel sans dupliquer le style/les icônes SVG du fichier.
- `RapportJournalierPDF.tsx` (nouveau, `components/rapports-journaliers/`) : document PDF ne contenant
  QUE la page stats d'un jour + ses pages photos (réutilise `JourPage`) — volontairement **sans**
  couverture, **sans** page "Indicateurs clés" (qui agrège plusieurs jours, n'a de sens que pour le
  rapport global) et sans conclusion.
- `CampagneRapportsJournaliers.tsx` : nouveau bouton (icône `FileText`) sur chaque ligne de rapport
  journalier de la liste, à côté du bouton de suppression, pour générer immédiatement le PDF de ce
  jour-là. Le numéro "Jour N" affiché reflète la position chronologique réelle du jour dans la campagne
  (tri par `date_rapport` croissant sur l'ensemble des rapports chargés), pas sa position dans la liste
  affichée (celle-ci est triée décroissant côté API). Réutilise `prechargerImagesRapportFinal` (déjà
  utilisé pour le rapport global) en lui passant un objet `{ rapports: [jour] }` à un seul élément — la
  fonction est générique et ne nécessite aucune adaptation.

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
