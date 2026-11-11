import { describe, it, expect, vi } from 'vitest';
import {
  calculerNbJours,
  genererPaiementSuperviseur,
  reassignerSuperviseur,
  annulerPaiementSuperviseur,
} from './paiementSuperviseur';
import { StatutPaiement } from '@prisma/client';

describe('calculerNbJours', () => {
  it('retourne 1 quand debut == fin', () => {
    const d = new Date('2026-01-15');
    expect(calculerNbJours(d, d)).toBe(1);
  });

  it('retourne le nombre de jours inclusif pour une plage simple', () => {
    const debut = new Date('2026-01-01');
    const fin = new Date('2026-01-10');
    // 1 au 10 janvier = 10 jours
    expect(calculerNbJours(debut, fin)).toBe(10);
  });

  it('retourne 1 minimum même si les dates sont inversées', () => {
    const debut = new Date('2026-01-10');
    const fin = new Date('2026-01-01');
    expect(calculerNbJours(debut, fin)).toBeGreaterThanOrEqual(1);
  });

  it('calcule correctement une plage sur plusieurs mois', () => {
    const debut = new Date('2026-01-01');
    const fin = new Date('2026-01-31');
    expect(calculerNbJours(debut, fin)).toBe(31);
  });

  it('calcule correctement une plage de 30 jours', () => {
    const debut = new Date('2026-03-01');
    const fin = new Date('2026-03-30');
    expect(calculerNbJours(debut, fin)).toBe(30);
  });
});

describe('genererPaiementSuperviseur', () => {
  it('crée un paiement en attente avec le montant calculé (tarif * nb_jours)', async () => {
    const mockPrisma = {
      paiementSuperviseur: {
        create: vi.fn().mockImplementation(({ data }) => Promise.resolve({ id_paiement_superviseur: 'ps-1', ...data })),
      },
    } as any;

    const debut = new Date('2026-04-01');
    const fin = new Date('2026-04-10'); // 10 jours
    const res = await genererPaiementSuperviseur(mockPrisma, 'camp-1', 'sup-1', debut, fin, 5000);

    expect(mockPrisma.paiementSuperviseur.create).toHaveBeenCalledOnce();
    expect(res.nb_jours).toBe(10);
    expect(res.montant_total).toBe(50000);
    expect(res.statut).toBe(StatutPaiement.EN_ATTENTE);
  });
});

describe('reassignerSuperviseur', () => {
  it('annule l\'ancien et crée le nouveau pour la période complète si réassigné avant début', async () => {
    const mockPrisma = {
      paiementSuperviseur: {
        findFirst: vi.fn().mockResolvedValue({
          id_paiement_superviseur: 'ps-old',
          id_campagne: 'camp-1',
          id_superviseur: 'sup-old',
          montant_total: 50000,
          statut: StatutPaiement.EN_ATTENTE,
        }),
        update: vi.fn().mockImplementation(({ data }) => Promise.resolve({ id_paiement_superviseur: 'ps-old', ...data })),
        create: vi.fn().mockImplementation(({ data }) => Promise.resolve({ id_paiement_superviseur: 'ps-new', ...data })),
      },
    } as any;

    const debut = new Date('2026-05-10');
    const fin = new Date('2026-05-20');
    const dateReassign = new Date('2026-05-05'); // Avant le début

    const { ancien, nouveau } = await reassignerSuperviseur(
      mockPrisma,
      'camp-1',
      'sup-old',
      'sup-new',
      debut,
      fin,
      5000,
      dateReassign
    );

    expect(ancien.statut).toBe(StatutPaiement.ANNULE);
    expect(ancien.montant_total).toBe(0);
    expect(nouveau.nb_jours).toBe(11);
    expect(nouveau.montant_total).toBe(55000);
  });

  it('scinde le paiement au prorata des jours si réassigné en cours de campagne', async () => {
    const mockPrisma = {
      paiementSuperviseur: {
        findFirst: vi.fn().mockResolvedValue({
          id_paiement_superviseur: 'ps-old',
          id_campagne: 'camp-1',
          id_superviseur: 'sup-old',
          montant_total: 50000,
          statut: StatutPaiement.EN_ATTENTE,
        }),
        update: vi.fn().mockImplementation(({ data }) => Promise.resolve({ id_paiement_superviseur: 'ps-old', ...data })),
        create: vi.fn().mockImplementation(({ data }) => Promise.resolve({ id_paiement_superviseur: 'ps-new', ...data })),
      },
    } as any;

    const debut = new Date('2026-06-01');
    const fin = new Date('2026-06-10'); // 10 jours au total
    const dateReassign = new Date('2026-06-06'); // Au 6ème jour

    const { ancien, nouveau } = await reassignerSuperviseur(
      mockPrisma,
      'camp-1',
      'sup-old',
      'sup-new',
      debut,
      fin,
      10000,
      dateReassign
    );

    // Ancien : du 01/06 au 05/06 inclus = 5 jours = 50 000 FCFA
    expect(ancien.nb_jours).toBe(5);
    expect(ancien.montant_total).toBe(50000);

    // Nouveau : du 06/06 au 10/06 inclus = 5 jours = 50 000 FCFA
    expect(nouveau.nb_jours).toBe(5);
    expect(nouveau.montant_total).toBe(50000);
  });
});

describe('annulerPaiementSuperviseur', () => {
  it('met le statut du paiement actif à ANNULE', async () => {
    const mockPrisma = {
      paiementSuperviseur: {
        findFirst: vi.fn().mockResolvedValue({
          id_paiement_superviseur: 'ps-1',
          statut: StatutPaiement.EN_ATTENTE,
        }),
        update: vi.fn().mockImplementation(({ data }) => Promise.resolve({ id_paiement_superviseur: 'ps-1', ...data })),
      },
    } as any;

    const res = await annulerPaiementSuperviseur(mockPrisma, 'c1', 's1');
    expect(res?.statut).toBe(StatutPaiement.ANNULE);
  });

  it('retourne null si aucun paiement actif trouvé', async () => {
    const mockPrisma = {
      paiementSuperviseur: {
        findFirst: vi.fn().mockResolvedValue(null),
      },
    } as any;

    const res = await annulerPaiementSuperviseur(mockPrisma, 'c1', 's1');
    expect(res).toBeNull();
  });
});
