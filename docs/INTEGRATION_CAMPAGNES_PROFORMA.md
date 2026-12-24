# Campagnes envoyées par Proforma — contrat d'intégration

Une proforma validée dans Proforma crée ses campagnes dans CampTrack : **une campagne par service et par
durée**. Le plan d'ensemble est côté Proforma : `docs/plan-campagnes-camptrack.md`. Ce document décrit
les entrées de CampTrack (branche `feature/campagnes-depuis-proforma`, 24/12/2026).

## Accès

- Clé Bearer de Proforma : clé d'API créée dans l'admin CampTrack, ou `CAMPTRACK_INTEGRATION_API_KEY`
  pendant la transition. Une clé de l'admin doit avoir ces droits :

| Entrée | Droit |
|---|---|
| `GET /api/integration/campagnes` | `campagnes.lecture` (déjà donné) |
| `POST` / `DELETE /api/integration/campagnes` | `campagnes.ecriture` (**nouveau pour Proforma**) |
| `POST /api/integration/campagnes/[id]/proforma` | `campagnes.modification` (**nouveau pour Proforma**) |

- Les réponses sont en JSON. Une erreur a la forme `{ "error": "message en français" }`.
- CampTrack interroge aussi Proforma : `GET /api/integration/clients?search=` (recherche de clients, pour
  « Relier à Proforma »), avec sa clé `PROFORMA_API_KEY`. Cette entrée existe déjà dans Proforma.

## Envoyer une campagne — `POST /api/integration/campagnes`

```json
{
  "cle": "<proformaId>:<serviceId>:<durée>",
  "proforma": { "id": "uuid-proforma", "numero": "PRO-2027-001" },
  "client": { "id": "uuid-client-proforma", "nom": "SOBEBRA", "email": "contact@…", "telephone": "+229…", "adresse": "…" },
  "id_service": "id_service CampTrack (le même que dans la copie des services de Proforma)",
  "nom_campagne": "Campagne Rentrée 2027 SOBEBRA (Tricycle publicitaire)",
  "quantite_service": 10,
  "nbr_prestataire": 10,
  "type_campagne": "MASSE",
  "duree": { "valeur": 1, "unite": "MOIS" },
  "date_debut": "2027-01-10T08:00:00+01:00",
  "date_fin": null
}
```

**Les champs :**
- `cle` (10 à 200 caractères) : fixée par Proforma, **la même à chaque reprise**. CampTrack ne crée jamais
  deux campagnes pour une même clé.
- `type_campagne` : obligatoire, `MASSE` ou `PROXIMITE`.
- `nom_campagne` : composé par Proforma. Si un même service revient avec deux durées, la durée est ajoutée
  au nom.
- `quantite_service`, `nbr_prestataire` : facultatifs (null = à définir).
- `duree` :
  - `unite` : `JOUR` (nombre de jours de déploiement, pas forcément à la suite), `SEMAINE` ou `MOIS` ;
  - facultative.
- `date_debut`, `date_fin` : ISO avec décalage, facultatives.

**Ce que fait CampTrack :**

| Cas | Effet | `resultat` | Code |
|---|---|---|---|
| Clé nouvelle, pas datable | Ligne « à planifier » + notification aux responsables | `A_PLANIFIER` | 201 |
| Clé nouvelle, datable | Campagne créée : numéro, statut selon les dates, lieu « À définir », sans gestionnaire, notification | `CREEE` | 201 |
| Clé déjà « à planifier », pas datable | Ligne mise à jour | `A_PLANIFIER` | 201 |
| Clé déjà « à planifier », datable | Ligne remplacée par la vraie campagne | `CREEE` | 201 |
| Clé d'une campagne « Planifiée », données changées | Nom, quantité, prestataires, type, durée, client mis à jour | `MISE_A_JOUR` | 200 |
| Clé d'une campagne, rien de changé | Rien | `INCHANGEE` | 200 |
| Clé d'une campagne en cours, terminée ou annulée, données changées | Rien ; superviseur (sinon gestionnaire, sinon responsables) prévenu | `NON_APPLIQUEE` | 200 |

**Quand la campagne est-elle datable ?**
- Il faut une `date_debut`.
- La fin est la `date_fin` donnée, sinon celle déduite de la durée :
  - `SEMAINE` : début + 7 × N jours ;
  - `MOIS` : même jour N mois plus tard, à l'heure du Bénin (31 janvier + 1 mois = 28 ou 29 février).
- Une durée en `JOUR` sans `date_fin` n'est pas datable : la campagne reste « à planifier ».

**Ce que Proforma ne change jamais sur une campagne créée** : les dates, le lieu, le gestionnaire et le
superviseur. Ils se gèrent dans CampTrack.

**Les réponses :**

```json
{ "resultat": "A_PLANIFIER", "a_planifier": { "id": "…" } }
{ "resultat": "CREEE", "campagne": { "id": "…", "numero": "RP-CAMP-2027-0012", "nom": "…", "statut": "PLANIFIEE", "date_debut": "…", "date_fin": "…" } }
```

Sur 400 (données invalides, service inconnu), le message dit le champ en cause. Sur 5xx ou en cas de
coupure réseau, Proforma renvoie plus tard **avec la même clé**.

**Le client :**
- CampTrack cherche sa fiche par l'identifiant Proforma.
- Sinon, il cherche une fiche non reliée qui a le même e-mail, puis le même nom d'entreprise (sans accents
  ni majuscules, et seulement s'il n'y en a qu'une). Il la relie.
- Sinon, il crée une fiche : nom = nom Proforma, type externe. Un e-mail déjà pris par une autre fiche
  n'est pas repris.
- Le nom suit Proforma à chaque envoi.

## Annuler — `DELETE /api/integration/campagnes?cle=…&motif=…`

Cas d'usage : proforma annulée, ou service retiré de la proforma.

| Cas | Effet | `resultat` |
|---|---|---|
| Encore « à planifier » | Ligne retirée | `RETIREE` |
| Campagne « Planifiée » sans prestataire affecté | Annulée (mêmes effets qu'une annulation dans CampTrack) | `ANNULEE` |
| Campagne commencée, ou avec des prestataires | Rien ; responsables prévenus (`message`) | `NON_APPLIQUEE` |
| Déjà annulée / clé inconnue | Rien | `DEJA_ANNULEE` / `INTROUVABLE` |

Toujours 200, sauf si `cle` manque (400).

## Lister — `GET /api/integration/campagnes`

**Les paramètres :**
- `?id_proforma=…` : les campagnes de la proforma. Avec `&avec_a_planifier=1`, on reçoit aussi les lignes
  « à planifier » (`statut: "A_PLANIFIER"`, `a_planifier: true`, dates nulles).
- `?id_client_proforma=…` : les campagnes du client (100 au plus), pour « Joindre à une campagne
  existante ».
- `?recherche=…` (2 caractères au moins) : les campagnes non annulées dont le numéro ou le nom contient
  le texte (20 au plus). Sert à joindre une campagne dont la fiche client n’est pas encore reliée.

**Chaque élément contient** :
- `id`, `nom`, `numero`, `statut`, `dateDebut`, `dateFin` (champs historiques, inchangés) ;
- `idProforma`, `cle`, `service {id, nom}`, `quantite`, `nbPrestataires`, `type` ;
- `duree {valeur, unite}` ;
- `a_planifier`.

## Joindre une campagne existante — `POST /api/integration/campagnes/[id]/proforma`

```json
{ "id_proforma": "uuid-proforma", "client": { "id": "…", "nom": "…" } }
```

- Relie la campagne à la proforma.
- Relie aussi sa fiche client au client Proforma, si elle ne l'est pas encore et que ce client Proforma
  n'est pas déjà relié ailleurs.
- Une campagne annulée est refusée.
- Réponse : `{ "campagne": { …, "id_proforma_precedente": null } }`.

## Dans CampTrack

- **Page Campagnes** :
  - encadré « À planifier » (droit « Créer une campagne ») ;
  - bouton « Planifier » : date de début, fin calculée pour les semaines et les mois (saisie pour les
    jours), lieu, gestionnaire ;
  - bouton « Retirer » (droit « Supprimer une campagne »).
- **Badges « Lieu à définir » / « Gestionnaire à définir »** : dans la liste et sur la fiche de la campagne.
  On corrige dans « Modifier », qui a les nouveaux champs « Gestionnaire » et « Durée prévue ».
- **Le gestionnaire est désormais facultatif.** Les rappels d'une campagne sans superviseur ni
  gestionnaire vont aux responsables des campagnes : administrateurs, et rôles qui ont « Créer une
  campagne ».
- **Page Clients** : badge « Proforma » sur une fiche reliée, et « Relier à Proforma » sur les autres
  (recherche dans les clients de Proforma).
