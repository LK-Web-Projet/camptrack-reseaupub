import { describe, it, expect, vi } from 'vitest';
import {
  calculerNbJours,
  genererPaiementSuperviseur,
  reassignerSuperviseur,
  annulerPaiementSuperviseur,
  retirerSuperviseur,
  recalculerPaiementsSuperviseur,
  appliquerTarifAuxPaiementsEnAttente,
  genererPaiementSuperviseurCampagne,
  joursAcquis,
  joursPrevus,
  actualiserCumulSuperviseur,
  payerPaiementSuperviseur,
  resoudreProformaRacine,
  superviseursPayables,
  creerPaiementTiersSuperviseur,
  signalerTropPercuSuperviseur,
  noteTropPercuManuel,
  tarifJournalierEffectif,
  appliquerTarifUtilisateurAuxPaiementsEnAttente,
} from './paiementSuperviseur';
import { StatutPaiement, TypePaiementSuperviseur } from '@prisma/client';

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

// Dates à minuit heure du Bénin, comme en base (ex. 2026-06-01 → 2026-05-31T23:00Z)
const j = (iso: string) => new Date(`${iso}T00:00:00+01:00`);
// Campagne datée à l'heure près : début 08:00, fin 18:00 du dernier jour travaillé (heure du Bénin)
const debutC = (iso: string) => new Date(`${iso}T08:00:00+01:00`);
const finC = (iso: string) => new Date(`${iso}T18:00:00+01:00`);

/** Faux client Prisma : un paiement actif (ou aucun) pour l'ancien superviseur. */
function prismaAvec(paiement: Record<string, unknown> | null) {
  return {
    paiementSuperviseur: {
      findFirst: vi.fn().mockResolvedValue(paiement),
      update: vi.fn().mockImplementation(({ data }) => Promise.resolve({ ...paiement, ...data })),
      create: vi.fn().mockImplementation(({ data }) => Promise.resolve({ id_paiement_superviseur: 'ps-new', ...data })),
    },
  } as any;
}
const paiementAncien = (statut: StatutPaiement, debut = '2026-06-01', fin = '2026-06-10') => ({
  id_paiement_superviseur: 'ps-old', id_campagne: 'camp-1', id_superviseur: 'sup-old', tarif_journalier: 10000,
  date_debut: j(debut), date_fin: j(fin), nb_jours: 10, montant_total: 100000, statut, description: null,
});

describe('reassignerSuperviseur', () => {
  it("annule l'ancien et crée le nouveau pour la période complète si réassigné avant début", async () => {
    const prisma = prismaAvec(paiementAncien(StatutPaiement.EN_ATTENTE, '2026-05-10', '2026-05-20'));
    const { ancien, nouveau } = await reassignerSuperviseur(prisma, 'camp-1', 'sup-old', 'sup-new', debutC('2026-05-10'), finC('2026-05-20'), 5000, j('2026-05-05'));
    expect(ancien?.statut).toBe(StatutPaiement.ANNULE);
    expect(ancien?.montant_total).toBe(0);
    expect(nouveau.nb_jours).toBe(11);
    expect(nouveau.montant_total).toBe(55000);
  });

  it('scinde le paiement si réassigné en cours de campagne (ancien jusqu\'à la veille)', async () => {
    const prisma = prismaAvec(paiementAncien(StatutPaiement.EN_ATTENTE));
    const { ancien, nouveau } = await reassignerSuperviseur(prisma, 'camp-1', 'sup-old', 'sup-new', debutC('2026-06-01'), finC('2026-06-10'), 10000, new Date('2026-06-06T10:00:00Z'));
    expect(ancien?.nb_jours).toBe(5); // 01 → 05/06
    expect(ancien?.montant_total).toBe(50000);
    expect(nouveau.nb_jours).toBe(5); // 06 → 10/06
    expect(nouveau.montant_total).toBe(50000);
  });

  it("compte le jour à l'heure du Bénin (changement à 23h30 le 05/06 = le 06/06 au Bénin)", async () => {
    const prisma = prismaAvec(paiementAncien(StatutPaiement.EN_ATTENTE));
    const { ancien } = await reassignerSuperviseur(prisma, 'camp-1', 'sup-old', 'sup-new', debutC('2026-06-01'), finC('2026-06-10'), 10000, new Date('2026-06-05T23:30:00Z'));
    expect(ancien?.nb_jours).toBe(5);
  });

  it('second changement : l\'ancien est compté depuis le début de SA période, pas de la campagne', async () => {
    const prisma = prismaAvec(paiementAncien(StatutPaiement.EN_ATTENTE, '2026-06-04', '2026-06-10'));
    const { ancien, nouveau } = await reassignerSuperviseur(prisma, 'camp-1', 'sup-old', 'sup-new', debutC('2026-06-01'), finC('2026-06-10'), 10000, j('2026-06-08'));
    expect(ancien?.nb_jours).toBe(4); // 04 → 07/06
    expect(nouveau.nb_jours).toBe(3); // 08 → 10/06
  });

  it("ne modifie jamais un paiement déjà payé : note de trop-perçu à la place", async () => {
    const prisma = prismaAvec(paiementAncien(StatutPaiement.PAYE));
    const { ancien, nouveau } = await reassignerSuperviseur(prisma, 'camp-1', 'sup-old', 'sup-new', debutC('2026-06-01'), finC('2026-06-10'), 10000, j('2026-06-06'));
    const data = prisma.paiementSuperviseur.update.mock.calls[0][0].data;
    expect(Object.keys(data)).toEqual(['description']);
    expect(data.description).toContain('Trop-perçu à régulariser : 5 j (50');
    expect(ancien?.montant_total).toBe(100000);
    expect(nouveau.nb_jours).toBe(5);
  });

  it('après la fin de campagne : correction, le nouveau reprend la période de l\'ancien', async () => {
    const prisma = prismaAvec(paiementAncien(StatutPaiement.EN_ATTENTE));
    const { ancien, nouveau } = await reassignerSuperviseur(prisma, 'camp-1', 'sup-old', 'sup-new', debutC('2026-06-01'), finC('2026-06-10'), 10000, j('2026-06-15'));
    expect(ancien?.statut).toBe(StatutPaiement.ANNULE);
    expect(nouveau.id_superviseur).toBe('sup-new');
    expect(nouveau.nb_jours).toBe(10);
    expect(nouveau.montant_total).toBe(100000);
  });

  it('après la fin de campagne, refus si l\'ancien est déjà payé', async () => {
    const prisma = prismaAvec(paiementAncien(StatutPaiement.PAYE));
    await expect(
      reassignerSuperviseur(prisma, 'camp-1', 'sup-old', 'sup-new', debutC('2026-06-01'), finC('2026-06-10'), 10000, j('2026-06-15'))
    ).rejects.toThrow(/déjà payé/);
    expect(prisma.paiementSuperviseur.create).not.toHaveBeenCalled();
  });
});

describe('retirerSuperviseur', () => {
  it('en cours de campagne : payé pour les jours déjà faits', async () => {
    const prisma = prismaAvec(paiementAncien(StatutPaiement.EN_ATTENTE));
    const res = await retirerSuperviseur(prisma, 'camp-1', 'sup-old', j('2026-06-04'));
    expect(res?.statut).toBe(StatutPaiement.EN_ATTENTE);
    expect(res?.nb_jours).toBe(3); // 01 → 03/06
    expect(res?.montant_total).toBe(30000);
  });

  it('avant le début : paiement annulé', async () => {
    const prisma = prismaAvec(paiementAncien(StatutPaiement.EN_ATTENTE));
    const res = await retirerSuperviseur(prisma, 'camp-1', 'sup-old', j('2026-05-28'));
    expect(res?.statut).toBe(StatutPaiement.ANNULE);
  });

  it('après la fin : paiement inchangé', async () => {
    const prisma = prismaAvec(paiementAncien(StatutPaiement.EN_ATTENTE));
    await retirerSuperviseur(prisma, 'camp-1', 'sup-old', j('2026-06-20'));
    expect(prisma.paiementSuperviseur.update).not.toHaveBeenCalled();
  });
});

describe('recalculerPaiementsSuperviseur', () => {
  const prismaCampagne = (campagne: Record<string, unknown>, paiements: Record<string, unknown>[]) => ({
    campagne: { findUnique: vi.fn().mockResolvedValue(campagne) },
    paiementSuperviseur: {
      findMany: vi.fn().mockResolvedValue(paiements),
      update: vi.fn().mockResolvedValue({}),
      create: vi.fn().mockImplementation(({ data }) => Promise.resolve(data)),
    },
  }) as any;

  it('campagne prolongée : le paiement en attente suit la nouvelle fin', async () => {
    const prisma = prismaCampagne({ date_debut: debutC('2026-06-01'), date_fin: finC('2026-06-15'), status: 'EN_COURS' }, [paiementAncien(StatutPaiement.EN_ATTENTE)]);
    await recalculerPaiementsSuperviseur(prisma, 'camp-1');
    const data = prisma.paiementSuperviseur.update.mock.calls[0][0].data;
    expect(data.nb_jours).toBe(15);
    expect(data.montant_total).toBe(150000);
  });

  it('changement de superviseur puis campagne raccourcie : seul le dernier paiement est réduit', async () => {
    const a = { ...paiementAncien(StatutPaiement.EN_ATTENTE, '2026-06-01', '2026-06-05'), id_paiement_superviseur: 'ps-a' };
    const b = { ...paiementAncien(StatutPaiement.EN_ATTENTE, '2026-06-06', '2026-06-10'), id_paiement_superviseur: 'ps-b' };
    const prisma = prismaCampagne({ date_debut: debutC('2026-06-01'), date_fin: finC('2026-06-08'), status: 'EN_COURS' }, [a, b]);
    await recalculerPaiementsSuperviseur(prisma, 'camp-1');
    expect(prisma.paiementSuperviseur.update).toHaveBeenCalledOnce();
    const appel = prisma.paiementSuperviseur.update.mock.calls[0][0];
    expect(appel.where.id_paiement_superviseur).toBe('ps-b');
    expect(appel.data.nb_jours).toBe(3); // 06 → 08/06
  });

  it('paiement déjà payé et campagne prolongée : complément créé, paiement payé intact', async () => {
    const prisma = prismaCampagne({ date_debut: debutC('2026-06-01'), date_fin: finC('2026-06-12'), status: 'TERMINEE' }, [paiementAncien(StatutPaiement.PAYE)]);
    await recalculerPaiementsSuperviseur(prisma, 'camp-1');
    expect(prisma.paiementSuperviseur.update).not.toHaveBeenCalled();
    const cree = prisma.paiementSuperviseur.create.mock.calls[0][0].data;
    expect(cree.nb_jours).toBe(2); // 11 → 12/06
    expect(cree.montant_total).toBe(20000);
  });

  it('campagne annulée : paiement en attente annulé', async () => {
    const prisma = prismaCampagne({ date_debut: debutC('2026-06-01'), date_fin: finC('2026-06-10'), status: 'ANNULEE' }, [paiementAncien(StatutPaiement.EN_ATTENTE)]);
    await recalculerPaiementsSuperviseur(prisma, 'camp-1');
    expect(prisma.paiementSuperviseur.update.mock.calls[0][0].data.statut).toBe(StatutPaiement.ANNULE);
  });

  it('paiement tiers : ses dates ne suivent pas les nouvelles dates de la campagne', async () => {
    const journalier = { ...paiementAncien(StatutPaiement.EN_ATTENTE), id_paiement_superviseur: 'ps-j', type: TypePaiementSuperviseur.JOURNALIER };
    const tiers = { ...paiementAncien(StatutPaiement.EN_ATTENTE), id_paiement_superviseur: 'ps-t', type: TypePaiementSuperviseur.TIERS, nb_jours: 0, montant_total: 15000 };
    const prisma = prismaCampagne({ date_debut: debutC('2026-06-01'), date_fin: finC('2026-06-15'), status: 'EN_COURS' }, [journalier, tiers]);
    await recalculerPaiementsSuperviseur(prisma, 'camp-1');
    expect(prisma.paiementSuperviseur.update).toHaveBeenCalledOnce();
    expect(prisma.paiementSuperviseur.update.mock.calls[0][0].where.id_paiement_superviseur).toBe('ps-j');
  });

  it('campagne annulée : un paiement tiers en attente est annulé aussi', async () => {
    const tiers = { ...paiementAncien(StatutPaiement.EN_ATTENTE), type: TypePaiementSuperviseur.TIERS };
    const prisma = prismaCampagne({ date_debut: debutC('2026-06-01'), date_fin: finC('2026-06-10'), status: 'ANNULEE' }, [tiers]);
    await recalculerPaiementsSuperviseur(prisma, 'camp-1');
    expect(prisma.paiementSuperviseur.update.mock.calls[0][0].data.statut).toBe(StatutPaiement.ANNULE);
  });
});

describe('paiements tiers ignorés par le changement / retrait de superviseur', () => {
  it('le paiement « actif » cherché ne prend que les paiements journaliers', async () => {
    const prisma = prismaAvec(null);
    await retirerSuperviseur(prisma, 'camp-1', 'sup-old', j('2026-06-04'));
    expect(prisma.paiementSuperviseur.findFirst.mock.calls[0][0].where.type).toBe(TypePaiementSuperviseur.JOURNALIER);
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

describe('appliquerTarifAuxPaiementsEnAttente', () => {
  const db = (paiements: Array<Record<string, unknown>>) => ({
    paiementSuperviseur: {
      findMany: vi.fn().mockResolvedValue(paiements),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  });

  it('recalcule les paiements à 0 F avec le tarif × nb_jours', async () => {
    const d = db([{ id_paiement_superviseur: 'a', nb_jours: 10, tarif_journalier: 0, montant_total: 0, id_facture: null }]);
    const r = await appliquerTarifAuxPaiementsEnAttente(d as never, 'svc', 5000);
    expect(r).toEqual({ mis_a_jour: 1, factures_ignores: 0 });
    expect(d.paiementSuperviseur.updateMany).toHaveBeenCalledWith({
      where: { id_paiement_superviseur: 'a', statut: StatutPaiement.EN_ATTENTE, id_facture: null },
      data: { tarif_journalier: 5000, montant_total: 50000 },
    });
    // Seuls les paiements EN_ATTENTE du service sont chargés, hors superviseurs à tarif personnel
    expect(d.paiementSuperviseur.findMany.mock.calls[0][0].where).toEqual({
      statut: StatutPaiement.EN_ATTENTE,
      campagne: { id_service: 'svc' },
      superviseur: { tarif_journalier: null },
      type: TypePaiementSuperviseur.JOURNALIER,
    });
  });

  it('ne touche ni les paiements déjà au bon tarif ni ceux rattachés à une facture', async () => {
    const d = db([
      { id_paiement_superviseur: 'ok', nb_jours: 3, tarif_journalier: 5000, montant_total: 15000, id_facture: null },
      { id_paiement_superviseur: 'fac', nb_jours: 3, tarif_journalier: 0, montant_total: 0, id_facture: 'f1' },
    ]);
    const r = await appliquerTarifAuxPaiementsEnAttente(d as never, 'svc', 5000);
    expect(r).toEqual({ mis_a_jour: 0, factures_ignores: 1 });
    expect(d.paiementSuperviseur.updateMany).not.toHaveBeenCalled();
  });
});

describe('tarifJournalierEffectif (tarif personnel, sinon celui du service)', () => {
  it('prend le tarif du superviseur quand il en a un', () => {
    expect(tarifJournalierEffectif(7000, 5000)).toBe(7000);
  });
  it('0 est un vrai tarif personnel (superviseur non payé à la journée)', () => {
    expect(tarifJournalierEffectif(0, 5000)).toBe(0);
  });
  it('sans tarif personnel : tarif du service', () => {
    expect(tarifJournalierEffectif(null, 5000)).toBe(5000);
    expect(tarifJournalierEffectif(undefined, 5000)).toBe(5000);
  });
  it('ni l\'un ni l\'autre : 0', () => {
    expect(tarifJournalierEffectif(null, null)).toBe(0);
  });
});

describe('reassignerSuperviseur avec un tarif par superviseur', () => {
  it('en cours de campagne : chacun est payé à son tarif', async () => {
    const prisma = prismaAvec(null); // l'ancien n'avait pas encore de paiement
    const { ancien, nouveau } = await reassignerSuperviseur(
      prisma, 'camp-1', 'sup-old', 'sup-new', debutC('2026-06-01'), finC('2026-06-10'),
      { ancien: 4000, nouveau: 7000 }, j('2026-06-06')
    );
    expect(ancien?.tarif_journalier).toBe(4000);
    expect(ancien?.montant_total).toBe(20000); // 01 → 05/06
    expect(nouveau.tarif_journalier).toBe(7000);
    expect(nouveau.montant_total).toBe(35000); // 06 → 10/06
  });

  it('après la fin : le nouveau reprend la période à SON tarif', async () => {
    const prisma = prismaAvec(paiementAncien(StatutPaiement.EN_ATTENTE)); // ancien à 10 000 F
    const { nouveau } = await reassignerSuperviseur(
      prisma, 'camp-1', 'sup-old', 'sup-new', debutC('2026-06-01'), finC('2026-06-10'),
      { ancien: 10000, nouveau: 6000 }, j('2026-06-15')
    );
    expect(nouveau.tarif_journalier).toBe(6000);
    expect(nouveau.montant_total).toBe(60000);
  });
});

describe('appliquerTarifUtilisateurAuxPaiementsEnAttente', () => {
  const paiement = (id: string, tarifService: number, extra: Record<string, unknown> = {}) => ({
    id_paiement_superviseur: id, nb_jours: 4, tarif_journalier: 5000, montant_total: 20000, id_facture: null,
    campagne: { service: { tarif_journalier_superviseur: tarifService } }, ...extra,
  });
  const db = (paiements: Array<Record<string, unknown>>) => ({
    paiementSuperviseur: {
      findMany: vi.fn().mockResolvedValue(paiements),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  });

  it('nouveau tarif personnel : ses paiements en attente passent à ce tarif', async () => {
    const d = db([paiement('a', 5000)]);
    const r = await appliquerTarifUtilisateurAuxPaiementsEnAttente(d as never, 'sup-1', 8000);
    expect(r).toEqual({ mis_a_jour: 1, factures_ignores: 0 });
    expect(d.paiementSuperviseur.updateMany).toHaveBeenCalledWith({
      where: { id_paiement_superviseur: 'a', statut: StatutPaiement.EN_ATTENTE, id_facture: null },
      data: { tarif_journalier: 8000, montant_total: 32000 },
    });
    expect(d.paiementSuperviseur.findMany.mock.calls[0][0].where).toEqual({
      statut: StatutPaiement.EN_ATTENTE,
      id_superviseur: 'sup-1',
      type: TypePaiementSuperviseur.JOURNALIER,
    });
  });

  it('tarif vidé : chaque paiement revient au tarif du service de sa campagne', async () => {
    const d = db([
      paiement('a', 5000, { tarif_journalier: 8000, montant_total: 32000 }),
      paiement('b', 3000, { tarif_journalier: 8000, montant_total: 32000 }),
    ]);
    await appliquerTarifUtilisateurAuxPaiementsEnAttente(d as never, 'sup-1', null);
    const donnees = d.paiementSuperviseur.updateMany.mock.calls.map((c) => c[0].data);
    expect(donnees).toEqual([
      { tarif_journalier: 5000, montant_total: 20000 },
      { tarif_journalier: 3000, montant_total: 12000 },
    ]);
  });

  it('ne touche pas un paiement rattaché à une facture', async () => {
    const d = db([paiement('fac', 5000, { id_facture: 'f1' })]);
    const r = await appliquerTarifUtilisateurAuxPaiementsEnAttente(d as never, 'sup-1', 8000);
    expect(r).toEqual({ mis_a_jour: 0, factures_ignores: 1 });
    expect(d.paiementSuperviseur.updateMany).not.toHaveBeenCalled();
  });
});

describe('genererPaiementSuperviseurCampagne (campagne à l\'heure près)', () => {
  const prismaCreate = () => ({
    paiementSuperviseur: {
      create: vi.fn().mockImplementation(({ data }) => Promise.resolve({ id_paiement_superviseur: 'ps-1', ...data })),
    },
  }) as unknown as Parameters<typeof genererPaiementSuperviseurCampagne>[0];

  it('campagne d\'une journée (08:00 → 17:00) : 1 jour payé', async () => {
    const p = await genererPaiementSuperviseurCampagne(prismaCreate(), 'c', 's', new Date('2026-11-24T08:00:00+01:00'), new Date('2026-11-24T17:00:00+01:00'), 5000);
    expect(p.nb_jours).toBe(1);
    expect(p.montant_total).toBe(5000);
  });

  it('ancienne saisie « jour → lendemain 00:00 » : le lendemain n\'est plus payé', async () => {
    const p = await genererPaiementSuperviseurCampagne(prismaCreate(), 'c', 's', new Date('2026-11-24T00:00:00+01:00'), new Date('2026-11-25T00:00:00+01:00'), 5000);
    expect(p.nb_jours).toBe(1);
  });
});

// ── Cumul jour par jour ──────────────────────────────────────────────────────────────────────────
// Campagne du 01/12 08:00 au 10/12 18:00 (heure du Bénin) : période prévue du 01/12 au 10/12 (10 jours)
const FIN_CAMPAGNE = new Date('2026-12-10T18:00:00+01:00');
const periode = { date_debut: new Date('2026-12-01T00:00:00+01:00'), date_fin: new Date('2026-12-10T00:00:00+01:00') };
const instant = (iso: string) => new Date(`${iso}+01:00`);

describe('joursAcquis (un jour est dû une fois terminé)', () => {
  it('rien avant la fin du premier jour', () => {
    expect(joursAcquis(periode, FIN_CAMPAGNE, instant('2026-11-30T12:00:00'))).toBe(0);
    expect(joursAcquis(periode, FIN_CAMPAGNE, instant('2026-12-01T23:59:00'))).toBe(0);
  });
  it('un jour de plus à chaque minuit (heure du Bénin)', () => {
    expect(joursAcquis(periode, FIN_CAMPAGNE, instant('2026-12-02T00:00:00'))).toBe(1);
    expect(joursAcquis(periode, FIN_CAMPAGNE, instant('2026-12-05T10:00:00'))).toBe(4);
  });
  it("le dernier jour est dû à l'heure de fin de la campagne, pas à minuit", () => {
    expect(joursAcquis(periode, FIN_CAMPAGNE, instant('2026-12-10T17:59:00'))).toBe(9);
    expect(joursAcquis(periode, FIN_CAMPAGNE, instant('2026-12-10T18:00:00'))).toBe(10);
  });
  it('jamais plus que la période prévue', () => {
    expect(joursAcquis(periode, FIN_CAMPAGNE, instant('2027-01-15T00:00:00'))).toBe(10);
    expect(joursPrevus(periode)).toBe(10);
  });
});

describe('actualiserCumulSuperviseur', () => {
  const prismaCumul = (p: Record<string, unknown>) => ({
    paiementSuperviseur: {
      findMany: vi.fn().mockResolvedValue([p]),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  }) as any;

  it('met le paiement en attente au niveau des jours acquis', async () => {
    const prisma = prismaCumul({ id_paiement_superviseur: 'ps-1', ...periode, tarif_journalier: 5000, nb_jours: 10, montant_total: 50000, campagne: { date_fin: FIN_CAMPAGNE } });
    expect(await actualiserCumulSuperviseur(prisma, {}, instant('2026-12-04T09:00:00'))).toBe(1);
    const appel = prisma.paiementSuperviseur.updateMany.mock.calls[0][0];
    expect(appel.data).toEqual({ nb_jours: 3, montant_total: 15000 });
    // Jamais un paiement réglé entre-temps
    expect(appel.where.statut).toBe(StatutPaiement.EN_ATTENTE);
  });

  it("n'écrit rien si le cumul est déjà à jour", async () => {
    const prisma = prismaCumul({ id_paiement_superviseur: 'ps-1', ...periode, tarif_journalier: 5000, nb_jours: 3, montant_total: 15000, campagne: { date_fin: FIN_CAMPAGNE } });
    expect(await actualiserCumulSuperviseur(prisma, {}, instant('2026-12-04T09:00:00'))).toBe(0);
    expect(prisma.paiementSuperviseur.updateMany).not.toHaveBeenCalled();
  });

  it('ne charge que les paiements journaliers (le montant d\'un tiers ne bouge jamais)', async () => {
    const prisma = prismaCumul({ id_paiement_superviseur: 'ps-1', ...periode, tarif_journalier: 5000, nb_jours: 3, montant_total: 15000, campagne: { date_fin: FIN_CAMPAGNE } });
    await actualiserCumulSuperviseur(prisma, {}, instant('2026-12-04T09:00:00'));
    expect(prisma.paiementSuperviseur.findMany.mock.calls[0][0].where.type).toBe(TypePaiementSuperviseur.JOURNALIER);
  });
});

describe('payerPaiementSuperviseur', () => {
  function prismaPaiement(p: Record<string, unknown>) {
    const tx = {
      paiementSuperviseur: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        create: vi.fn().mockImplementation(({ data }) => Promise.resolve({ id_paiement_superviseur: 'ps-suite', ...data })),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ id_paiement_superviseur: 'ps-1' }),
      },
    };
    return {
      tx,
      paiementSuperviseur: {
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn().mockResolvedValue(p),
      },
      $transaction: vi.fn().mockImplementation((fn: (t: typeof tx) => unknown) => fn(tx)),
    } as any;
  }
  const enAttente = { id_paiement_superviseur: 'ps-1', id_campagne: 'c', id_superviseur: 's', ...periode, tarif_journalier: 5000, statut: StatutPaiement.EN_ATTENTE, campagne: { date_fin: FIN_CAMPAGNE } };

  it('en cours de campagne : paie les jours acquis et crée la suite en attente', async () => {
    const prisma = prismaPaiement(enAttente);
    const { suite } = await payerPaiementSuperviseur(prisma, 'ps-1', new Date(), instant('2026-12-06T10:00:00'));
    const paye = prisma.tx.paiementSuperviseur.updateMany.mock.calls[0][0].data;
    expect(paye).toMatchObject({ statut: StatutPaiement.PAYE, nb_jours: 5, montant_total: 25000 });
    expect(paye.date_fin.toISOString()).toBe(instant('2026-12-05T00:00:00').toISOString());
    expect(suite).toMatchObject({ nb_jours: 0, montant_total: 0, statut: StatutPaiement.EN_ATTENTE, tarif_journalier: 5000 });
    expect(suite!.date_debut.toISOString()).toBe(instant('2026-12-06T00:00:00').toISOString());
    expect(suite!.date_fin).toEqual(periode.date_fin);
  });

  it('campagne finie : paie toute la période, sans suite', async () => {
    const prisma = prismaPaiement(enAttente);
    const { suite } = await payerPaiementSuperviseur(prisma, 'ps-1', new Date(), instant('2026-12-11T08:00:00'));
    expect(prisma.tx.paiementSuperviseur.updateMany.mock.calls[0][0].data).toMatchObject({ nb_jours: 10, montant_total: 50000 });
    expect(suite).toBeNull();
    expect(prisma.tx.paiementSuperviseur.create).not.toHaveBeenCalled();
  });

  it('refuse le paiement tant que le premier jour n\'est pas terminé', async () => {
    const prisma = prismaPaiement(enAttente);
    await expect(payerPaiementSuperviseur(prisma, 'ps-1', new Date(), instant('2026-12-01T15:00:00'))).rejects.toThrow(/Aucun jour acquis/);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  const tiers = { ...enAttente, type: TypePaiementSuperviseur.TIERS, tarif_journalier: 0, nb_jours: 0, montant_total: 12000 };

  it('paiement tiers : payé pour son montant fixe, même avant le premier jour, sans suite', async () => {
    const prisma = prismaPaiement(tiers);
    const { suite } = await payerPaiementSuperviseur(prisma, 'ps-1', new Date(), instant('2026-11-28T10:00:00'));
    const paye = prisma.tx.paiementSuperviseur.updateMany.mock.calls[0][0].data;
    expect(paye).toMatchObject({ statut: StatutPaiement.PAYE, nb_jours: 0, montant_total: 12000 });
    expect(paye.date_fin.toISOString()).toBe(periode.date_fin.toISOString());
    expect(suite).toBeNull();
    expect(prisma.tx.paiementSuperviseur.create).not.toHaveBeenCalled();
  });

  it('paiement tiers à 0 F : refusé', async () => {
    const prisma = prismaPaiement({ ...tiers, montant_total: 0 });
    await expect(payerPaiementSuperviseur(prisma, 'ps-1', new Date(), instant('2026-12-04T10:00:00'))).rejects.toThrow(/Montant nul/);
  });
});

describe('paiements tiers : superviseurs proposés et création', () => {
  const sup = (id: string) => ({ id_user: id, nom: `NOM-${id}`, prenom: `P-${id}` });
  function prismaTiers(campagne: Record<string, unknown> | null, anciens: string[] = []) {
    return {
      campagne: { findUnique: vi.fn().mockResolvedValue(campagne) },
      paiementSuperviseur: {
        findMany: vi.fn().mockResolvedValue(anciens.map((id) => ({ superviseur: sup(id) }))),
        create: vi.fn().mockImplementation(({ data }) => Promise.resolve({ id_paiement_superviseur: 'ps-t', ...data })),
      },
    } as any;
  }
  const campagne = { superviseur: sup('actuel'), date_debut: debutC('2026-06-01'), date_fin: finC('2026-06-10'), status: 'EN_COURS' };

  it("propose l'actuel en premier puis les anciens, sans doublon", async () => {
    const liste = await superviseursPayables(prismaTiers(campagne, ['ancien', 'actuel']), 'c1');
    expect(liste.map((s) => [s.id_user, s.actuel])).toEqual([['actuel', true], ['ancien', false]]);
  });

  it('crée un paiement TIERS en attente, montant fixe, période de la campagne', async () => {
    const prisma = prismaTiers(campagne);
    await creerPaiementTiersSuperviseur(prisma, { idCampagne: 'c1', idSuperviseur: 'actuel', montant: 15000, description: '  Frais de déplacement ' });
    const data = prisma.paiementSuperviseur.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ type: TypePaiementSuperviseur.TIERS, statut: StatutPaiement.EN_ATTENTE, montant_total: 15000, tarif_journalier: 0, nb_jours: 0, description: 'Frais de déplacement' });
    expect(data.date_debut.toISOString()).toBe(j('2026-06-01').toISOString());
    expect(data.date_fin.toISOString()).toBe(j('2026-06-10').toISOString());
  });

  it("refuse un superviseur qui n'a jamais supervisé la campagne", async () => {
    const prisma = prismaTiers(campagne, ['ancien']);
    await expect(creerPaiementTiersSuperviseur(prisma, { idCampagne: 'c1', idSuperviseur: 'autre', montant: 1000, description: 'x' })).rejects.toThrow(/jamais supervisé/);
    expect(prisma.paiementSuperviseur.create).not.toHaveBeenCalled();
  });

  it('refuse montant nul, motif vide et campagne annulée', async () => {
    const ok = { idCampagne: 'c1', idSuperviseur: 'actuel', montant: 1000, description: 'x' };
    await expect(creerPaiementTiersSuperviseur(prismaTiers(campagne), { ...ok, montant: 0 })).rejects.toThrow(/supérieur à 0/);
    await expect(creerPaiementTiersSuperviseur(prismaTiers(campagne), { ...ok, description: '   ' })).rejects.toThrow(/motif/);
    await expect(creerPaiementTiersSuperviseur(prismaTiers({ ...campagne, status: 'ANNULEE' }), ok)).rejects.toThrow(/annulée/);
  });
});

describe('resoudreProformaRacine', () => {
  function prismaCampagnes(campagnes: Record<string, { id_campagne_parent: string | null; id_proforma: string | null }>) {
    return {
      campagne: {
        findUnique: vi.fn().mockImplementation(({ where }: { where: { id_campagne: string } }) =>
          Promise.resolve(campagnes[where.id_campagne] ?? null)
        ),
      },
    } as any;
  }

  it("prend la proforma de la campagne elle-même si elle n'a pas de parent", async () => {
    const prisma = prismaCampagnes({ c1: { id_campagne_parent: null, id_proforma: 'proforma-1' } });
    await expect(resoudreProformaRacine(prisma, 'c1')).resolves.toBe('proforma-1');
  });

  it("remonte jusqu'à la campagne racine pour une campagne fille (renouvellement)", async () => {
    const prisma = prismaCampagnes({
      fille: { id_campagne_parent: 'mere', id_proforma: 'proforma-perimee' },
      mere: { id_campagne_parent: null, id_proforma: 'proforma-mere' },
    });
    await expect(resoudreProformaRacine(prisma, 'fille')).resolves.toBe('proforma-mere');
  });

  it('renvoie null si aucune proforma liée, à aucun niveau', async () => {
    const prisma = prismaCampagnes({ c1: { id_campagne_parent: null, id_proforma: null } });
    await expect(resoudreProformaRacine(prisma, 'c1')).resolves.toBeNull();
  });
});

describe('signalerTropPercuSuperviseur', () => {
  const paye = {
    id_paiement_superviseur: 'ps-1',
    statut: StatutPaiement.PAYE,
    montant_total: 3500,
    description: null as string | null,
  };
  const db = (p: Record<string, unknown> | null, count = 1) => ({
    paiementSuperviseur: {
      findUnique: vi.fn().mockResolvedValue(p),
      updateMany: vi.fn().mockResolvedValue({ count }),
      findUniqueOrThrow: vi.fn().mockResolvedValue(p),
    },
  }) as any;

  it('ajoute une note sans toucher au montant payé', async () => {
    const d = db(paye);
    await signalerTropPercuSuperviseur(d, 'ps-1', { montant: 200, motif: ' tarif 3300 au lieu de 3500 ' });
    const appel = d.paiementSuperviseur.updateMany.mock.calls[0][0];
    expect(appel.data).toEqual({ description: noteTropPercuManuel(200, 'tarif 3300 au lieu de 3500') });
    expect(appel.data.description).toMatch(/^Trop-perçu à régulariser : 200 F \(tarif 3300 au lieu de 3500\)$/);
    expect(appel.where).toMatchObject({ id_paiement_superviseur: 'ps-1', statut: StatutPaiement.PAYE, description: null });
  });

  it('garde la description existante et ajoute la note à la suite', async () => {
    const d = db({ ...paye, description: 'Suite de la campagne' });
    await signalerTropPercuSuperviseur(d, 'ps-1', { montant: 200 });
    expect(d.paiementSuperviseur.updateMany.mock.calls[0][0].data.description).toBe(
      'Suite de la campagne — Trop-perçu à régulariser : 200 F'
    );
  });

  it('refuse un paiement en attente, un montant nul ou supérieur au montant payé', async () => {
    await expect(signalerTropPercuSuperviseur(db({ ...paye, statut: StatutPaiement.EN_ATTENTE }), 'ps-1', { montant: 200 })).rejects.toThrow(/déjà payé/);
    await expect(signalerTropPercuSuperviseur(db(paye), 'ps-1', { montant: 0 })).rejects.toThrow(/supérieur à 0/);
    await expect(signalerTropPercuSuperviseur(db(paye), 'ps-1', { montant: 4000 })).rejects.toThrow(/dépasser/);
    await expect(signalerTropPercuSuperviseur(db(null), 'ps-1', { montant: 200 })).rejects.toThrow(/introuvable/);
  });

  it('signale une modification concurrente', async () => {
    await expect(signalerTropPercuSuperviseur(db(paye, 0), 'ps-1', { montant: 200 })).rejects.toThrow(/modifié/);
  });
});
