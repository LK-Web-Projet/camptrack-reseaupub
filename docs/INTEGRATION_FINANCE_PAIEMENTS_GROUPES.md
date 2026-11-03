# Intégration Finance — dépense d'un paiement groupé

Quand un lot de paiement est marqué « payé » dans CampTrack, CampTrack envoie **un seul appel** à l'app Finance (Proforma-reseaupub) avec le lot complet. Le JSON contient une ligne par prestataire payé. Finance enregistre la dépense et garde ce détail, pour qu'un contrôle fait depuis la caisse montre **qui** a été payé, sans passer par CampTrack.

Côté CampTrack, l'appel est fait par `createCashJournalDepenseGroupee` (`lib/integrations/proformaClient.ts`) et le JSON est construit par `construireDepenseGroupee` (`lib/business/lotPaiement.ts`).

## Route à créer dans Finance

```
POST {PROFORMA_API_URL}/api/integration/cash-journal/depenses-groupees
Authorization: Bearer {PROFORMA_API_KEY}
Content-Type: application/json
```

L'authentification est la même que pour `/api/integration/cash-journal/depenses`.

## Corps de la requête

```json
{
  "cashRegisterId": 3,
  "proformaId": "clx9…",
  "reference": "LOT-20261103-K7QM",
  "libelle": "Paiement groupé LOT-20261103-K7QM — campagne Orange Novembre (2 prestataires)",
  "montant": 22500.5,
  "campagne": { "id": "cm1…", "nom": "Orange Novembre" },
  "referenceOperateur": "TX-778899",
  "lignes": [
    {
      "numero": 1,
      "reference": "LOT-20261103-K7QM-001",
      "beneficiaire": "KOFFI Jean",
      "numeroMomo": "0197123456",
      "nomCompteMomo": "Jean Koffi",
      "typePaiement": "INSTALLATION",
      "montant": 15000,
      "libelle": "Paiement prestataire KOFFI Jean — Installation — campagne Orange Novembre — LOT-20261103-K7QM-001",
      "idPaiement": "cp1…",
      "idPrestataire": "pr1…"
    },
    {
      "numero": 2,
      "reference": "LOT-20261103-K7QM-002",
      "beneficiaire": "ADJO Ama",
      "numeroMomo": "0166554433",
      "nomCompteMomo": null,
      "typePaiement": "AUTRE",
      "montant": 7500.5,
      "libelle": "Paiement prestataire ADJO Ama — Autre — campagne Orange Novembre — LOT-20261103-K7QM-002",
      "idPaiement": "cp2…",
      "idPrestataire": "pr2…"
    }
  ]
}
```

| Champ | Obligatoire | Description |
|---|---|---|
| `cashRegisterId` | oui | Caisse débitée |
| `proformaId` | non | Proforma liée à la campagne, absent si la campagne n'en a pas |
| `reference` | oui | Référence unique du lot, à utiliser comme **clé anti-doublon** |
| `libelle` | oui | Libellé général de la dépense |
| `montant` | oui | Total du lot, égal à la somme des `lignes[].montant` (arrondie au centime) |
| `campagne` | oui | Identifiant et nom de la campagne CampTrack |
| `referenceOperateur` | non | Référence du paiement groupé chez l'opérateur Mobile Money |
| `lignes` | oui | Un élément par prestataire payé (1 à 1000) |
| `lignes[].reference` | oui | Référence de la ligne, identique à celle du fichier envoyé à l'opérateur |
| `lignes[].typePaiement` | oui | `INSTALLATION`, `DESINSTALLATION`, `RENOUVELLEMENT` ou `AUTRE` |
| `lignes[].idPrestataire` | oui (peut être `null`) | Identifiant du prestataire dans CampTrack |

## Ce que Finance doit faire

1. **Vérifier** :
   - la caisse existe ;
   - `lignes` n'est pas vide ;
   - chaque montant est supérieur à 0 ;
   - la somme des lignes est égale à `montant`, avec une tolérance de 0,01 ;
   - le solde de la caisse est suffisant.
2. **Refuser les doublons** : si une dépense avec la même `reference` existe déjà, répondre `409`. CampTrack bloque déjà la double validation, et ce contrôle est le second filet de sécurité.
3. **Tout enregistrer dans une seule transaction en base (tout ou rien)** :
   - l'écriture de caisse (`CashJournal`) pour le `montant` total, avec le `libelle` ;
   - puis une boucle sur `lignes` pour enregistrer chaque ligne de détail, rattachée à cette écriture.

   Si une seule ligne échoue, rien n'est enregistré.
4. **Afficher** le détail sur la fiche de l'écriture de caisse. Une boucle sur les lignes affiche, pour chacune : bénéficiaire, numéro MoMo, type, montant et référence.

Modèle Prisma suggéré pour le détail :

```prisma
model CashJournalLigne {
  id             Int        @id @default(autoincrement())
  cashJournalId  Int
  cashJournal    CashJournal @relation(fields: [cashJournalId], references: [id], onDelete: Cascade)
  numero         Int
  reference      String     @unique
  beneficiaire   String
  numeroMomo     String
  nomCompteMomo  String?
  typePaiement   String
  montant        Float
  libelle        String
  idPaiement     String
  idPrestataire  String?
  createdAt      DateTime   @default(now())

  @@index([cashJournalId])
}
```

La `reference` du lot doit aussi être stockée sur l'écriture, par exemple dans un champ `referenceExterne String? @unique` sur `CashJournal`, pour le contrôle anti-doublon.

## Réponses attendues

**Succès : `201` (ou `200`)**

```json
{
  "cashJournalEntry": { "id": 1542, "montant": 22500.5, "solde": 180000 },
  "lignes": [ { "numero": 1, "id": 88 }, { "numero": 2, "id": 89 } ]
}
```

Seul `cashJournalEntry.id` est obligatoire. CampTrack l'enregistre sur le lot et sur la transaction de chaque prestataire.

**Erreurs** : renvoyer `{ "error": "message lisible" }`. CampTrack affiche ce message tel quel.

| Code | Cas |
|---|---|
| `400` | Données invalides, total incohérent, solde insuffisant |
| `404` | Caisse introuvable |
| `409` | Lot déjà enregistré (même `reference`) |
| `401` / `403` | Clé API invalide (CampTrack affiche alors une erreur générique) |
| `5xx` | Erreur interne (CampTrack affiche alors une erreur générique) |

## Tester sans toucher la vraie caisse

Lancer Finance en local sur un autre port que CampTrack, par exemple `pnpm dev -p 3001`. Mettre ensuite `PROFORMA_API_URL=http://localhost:3001` dans le `.env` de CampTrack. **Ne jamais tester contre la caisse de production** : les dépenses enregistrées ne s'annulent pas.
