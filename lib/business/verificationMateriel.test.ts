import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/prisma', () => ({ prisma: {} }));

import { calculerPaiementFinal, penaliteSelonEtat, raisonPaiementVerrouille } from './verificationMateriel';

const libre = { statut: 'EN_ATTENTE', statut_paiement: false, id_facture: null, nb_transactions: 0, lots: [], tentative_en_attente: false };

describe('raisonPaiementVerrouille', () => {
  it('laisse modifier un paiement en attente sans versement ni lot', () => {
    expect(raisonPaiementVerrouille(libre)).toBeNull();
  });

  it('bloque un paiement payé, partiel ou avec versement', () => {
    expect(raisonPaiementVerrouille({ ...libre, statut: 'PAYE' })).toMatch(/versement/);
    expect(raisonPaiementVerrouille({ ...libre, statut: 'PARTIEL' })).toMatch(/versement/);
    expect(raisonPaiementVerrouille({ ...libre, statut_paiement: true })).toMatch(/versement/);
    expect(raisonPaiementVerrouille({ ...libre, nb_transactions: 1 })).toMatch(/versement/);
  });

  it("bloque un paiement dans un lot non annulé, pas dans un lot annulé", () => {
    expect(raisonPaiementVerrouille({ ...libre, lots: [{ reference: 'LOT-1', statut: 'EN_ATTENTE' }] })).toMatch(/LOT-1/);
    expect(raisonPaiementVerrouille({ ...libre, lots: [{ reference: 'LOT-2', statut: 'ANNULE' }] })).toBeNull();
  });

  it('bloque un paiement rattaché à une facture', () => {
    expect(raisonPaiementVerrouille({ ...libre, id_facture: 'f1' })).toMatch(/facture/);
  });

  it('bloque un paiement avec une tentative anti-double-paiement à vérifier', () => {
    expect(raisonPaiementVerrouille({ ...libre, tentative_en_attente: true })).toMatch(/vérifier/);
  });
});

describe('penaliteSelonEtat', () => {
  it('pénalise seulement MAUVAIS', () => {
    expect(penaliteSelonEtat('MAUVAIS', 5000)).toEqual({ montant_penalite: 5000, penalite_appliquer: true });
    expect(penaliteSelonEtat('MOYEN', 5000)).toEqual({ montant_penalite: 0, penalite_appliquer: false });
    expect(penaliteSelonEtat('BON', 5000)).toEqual({ montant_penalite: 0, penalite_appliquer: false });
  });

  it("n'applique rien sans montant configuré", () => {
    expect(penaliteSelonEtat('MAUVAIS', null)).toEqual({ montant_penalite: 0, penalite_appliquer: false });
  });
});

describe('calculerPaiementFinal', () => {
  it('soustrait les pénalités sans descendre sous zéro', () => {
    expect(calculerPaiementFinal(10000, 3000)).toBe(7000);
    expect(calculerPaiementFinal(10000, 15000)).toBe(0);
  });
});
