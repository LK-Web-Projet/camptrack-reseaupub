import { describe, it, expect } from 'vitest';
import {
  calculerStatut,
  verifierMontantTransaction,
  verrouillerPaiement,
  deverrouillerPaiement,
} from './paiement';

describe('calculerStatut', () => {
  it('EN_ATTENTE sans versement, PARTIEL en dessous du total, PAYE une fois soldé', () => {
    expect(calculerStatut(0, 10000)).toBe('EN_ATTENTE');
    expect(calculerStatut(4000, 10000)).toBe('PARTIEL');
    expect(calculerStatut(10000, 10000)).toBe('PAYE');
  });

  it("tolère les erreurs d'arrondi des Float", () => {
    expect(calculerStatut(0.1 + 0.2, 0.3)).toBe('PAYE');
  });
});

describe('verifierMontantTransaction', () => {
  it('accepte un montant égal au reste à payer', () => {
    expect(verifierMontantTransaction(6000, 4000, 10000)).toBeNull();
  });

  it('refuse un montant supérieur au reste à payer', () => {
    expect(verifierMontantTransaction(6001, 4000, 10000)).toBe('Le montant dépasse le reste à payer (6000 FCFA)');
  });

  it('refuse toute transaction sur un paiement déjà soldé', () => {
    expect(verifierMontantTransaction(1, 10000, 10000)).toBe('Ce paiement est déjà soldé');
  });
});

describe('verrou de paiement', () => {
  it("refuse une seconde transaction tant que la première n'est pas terminée", () => {
    expect(verrouillerPaiement('p1')).toBe(true);
    expect(verrouillerPaiement('p1')).toBe(false);
    expect(verrouillerPaiement('p2')).toBe(true);

    deverrouillerPaiement('p1');
    expect(verrouillerPaiement('p1')).toBe(true);

    deverrouillerPaiement('p1');
    deverrouillerPaiement('p2');
  });
});
