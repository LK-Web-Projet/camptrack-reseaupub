# Intégration Proforma : paiement d'un lot de prestataires

Quand un lot est marqué « payé » dans CampTrack, CampTrack envoie **un seul appel** à Proforma avec le
résumé du lot, une ligne par prestataire et la ligne de budget choisie. Le contrat est défini par Proforma
(document « Camptrack → Proforma : paiement des prestataires par lots », 2026-11-16).

Côté CampTrack :
- client HTTP : `listLignesBudget` et `enregistrerLotPaiement` dans `lib/integrations/proformaClient.ts` ;
- corps du lot : `construireLotProforma` dans `lib/business/lotPaiement.ts` ;
- validation : `validerLot` dans `lib/business/lotPaiementService.ts`, appelée par `POST /api/paiements/lots/[id]/valider` ;
- lignes de budget pour l'écran : `GET /api/paiements/lots/[id]/budget`.

Les deux appels utilisent `Authorization: Bearer <PROFORMA_API_KEY>`.

## 1. Lignes de budget

`GET /api/integration/budgets/lignes?proformaId=<Campagne.id_proforma>` renvoie
`{ proformaId, aBudget, budgets[], lignes[{ id, budgetId, budgetNumero, designation, categorie, modePaiement, plafond, consomme, reste }] }`.

- `aBudget = false` : aucune ligne à choisir, `ligneBudgetId` n'est pas envoyé.
- `aBudget = true` et `lignes` vide : budget non validé ou clôturé. L'écran bloque l'envoi.
- Les lignes dont le `reste` est inférieur au total du lot sont désactivées.

## 2. Enregistrer le lot

`POST /api/integration/cash-journal/lots-paiement`

```json
{
  "reference": "LOT-20261116-K7QM",
  "referenceOperateur": "MTN-BULK-883421",
  "proformaId": "<id_proforma>",
  "cashRegisterId": 3,
  "ligneBudgetId": "<si aBudget>",
  "comptableEmail": "<email de l'utilisateur qui valide>",
  "modePaiement": "MOBILE_MONEY",
  "datePaiement": "2026-11-16T17:30:00.000Z",
  "montantTotal": 22500.5,
  "categorie": "PRESTATION",
  "lignes": [
    { "reference": "LOT-20261116-K7QM-001", "beneficiaire": "KOFFI Jean", "numero": "0197123456", "montant": 15000, "libelle": "Installation — campagne Orange Novembre" },
    { "reference": "LOT-20261116-K7QM-002", "beneficiaire": "ADJO Ama", "numero": "0166554433", "montant": 7500.5, "libelle": "Autre — campagne Orange Novembre" }
  ]
}
```

`categorie` : catégorie de la sortie dans le journal de caisse Proforma. CampTrack envoie toujours
`PRESTATION` (« Prestation / sous-traitance », `CATEGORIE_PAIEMENTS_CAMPTRACK`), pour les lots comme
pour les paiements individuels (`createCashJournalDepense`). Proforma met `PRESTATION` si elle manque ou
n'est pas connue (jamais de refus pour ce motif) ; une ligne de budget qui a sa propre catégorie la garde.

| Réponse | Traitement dans CampTrack |
|---|---|
| `201` `{ lot, cashJournalEntryId, budgetDepenseId, paiementId }` | Lot marqué payé, `cashJournalEntryId` conservé sur le lot et sur chaque transaction |
| `200` `{ deja: true, lot }` | Même traitement que 201 : aucun second paiement |
| `400` / `404` | Message de Proforma affiché tel quel, rien n'est enregistré dans CampTrack |
| `401` | Convertie en 502 « clé d'intégration invalide » : l'utilisateur n'est pas déconnecté |
| Délai dépassé (30 s) / réseau | Rien n'est enregistré. L'utilisateur peut relancer : la même `reference` est renvoyée |

La `reference` est générée à la création du lot (`LOT-AAAAMMJJ-XXXX`) et ne change jamais. Un lot = une
campagne = une proforma. Une campagne sans proforma liée ne peut pas valider de lot.
