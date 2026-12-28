// @vitest-environment node
// Règles de suppression d'une campagne (audit du 2026-12-22, point C1) : les paiements superviseur sont
// supprimés en cascade avec la campagne, donc la suppression est refusée dès qu'un paiement a été
// réglé, enregistré dans Proforma ou facturé. Base simulée : aucun accès à Supabase.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextResponse } from 'next/server';
import { DELETE } from './route';
import { prisma } from '@/lib/prisma';
import { requireCampagneEcriture, requireCampagneLecture } from '@/lib/middleware/authMiddleware';
import { ROLES } from '@/lib/permissions';

vi.mock('@/lib/middleware/authMiddleware', () => ({
  requireCampagneEcriture: vi.fn(),
  requireCampagneLecture: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    campagne: { findUnique: vi.fn(), delete: vi.fn() },
    paiementSuperviseur: { count: vi.fn() },
  },
}));

const p = prisma as any;

type Comptes = {
  affectations?: number;
  fichiers?: number;
  rapports_journaliers?: number;
  renouvellements?: number;
  photos_terrain?: number;
  dommages?: number;
  lots_paiement?: number;
};

/** La route lit la campagne trois fois : existence, données liées (include), liens sans cascade (select). */
function campagneEnBase(comptes: Comptes = {}) {
  p.campagne.findUnique.mockImplementation(async (args: any) => {
    if (args?.include?._count) {
      return {
        id_campagne: 'c1',
        _count: { affectations: comptes.affectations ?? 0, fichiers: comptes.fichiers ?? 0, rapports_journaliers: comptes.rapports_journaliers ?? 0 },
      };
    }
    if (args?.select?._count) {
      return {
        _count: {
          renouvellements: comptes.renouvellements ?? 0,
          photos_terrain: comptes.photos_terrain ?? 0,
          dommages: comptes.dommages ?? 0,
          lots_paiement: comptes.lots_paiement ?? 0,
        },
      };
    }
    return { id_campagne: 'c1' };
  });
}

async function supprimer() {
  const req = new Request('http://localhost/api/campagnes/c1', { method: 'DELETE' }) as any;
  const res = await DELETE(req, { params: Promise.resolve({ id: 'c1' }) });
  if (!res) throw new Error('La route n\'a renvoyé aucune réponse');
  return res;
}

describe('DELETE /api/campagnes/[id]', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireCampagneEcriture).mockResolvedValue({ ok: true, user: { id_user: 'admin', type_user: 'ADMIN' } });
    p.paiementSuperviseur.count.mockResolvedValue(0);
    p.campagne.delete.mockResolvedValue({ id_campagne: 'c1' });
  });

  it('supprime une campagne neuve dont le paiement superviseur est seulement en attente', async () => {
    campagneEnBase();

    const res = await supprimer();

    expect(res.status).toBe(200);
    expect(p.campagne.delete).toHaveBeenCalledWith({ where: { id_campagne: 'c1' } });
  });

  it('ne compte que les paiements superviseur réglés, enregistrés dans Proforma ou facturés', async () => {
    campagneEnBase();

    await supprimer();

    expect(p.paiementSuperviseur.count).toHaveBeenCalledWith({
      where: {
        id_campagne: 'c1',
        OR: [
          { statut: { in: ['PAYE', 'PARTIEL'] } },
          { cash_journal_entry_id: { not: null } },
          { id_facture: { not: null } },
        ],
      },
    });
  });

  it('refuse la suppression si un paiement superviseur a été réglé ou facturé', async () => {
    campagneEnBase();
    p.paiementSuperviseur.count.mockResolvedValue(1);

    const res = await supprimer();
    const corps = await res.json();

    expect(res.status).toBe(400);
    expect(corps.error).toContain('paiement superviseur');
    expect(p.campagne.delete).not.toHaveBeenCalled();
  });

  it('donne un message clair (et non une erreur 500) pour des renouvellements ou des paiements groupés', async () => {
    campagneEnBase({ renouvellements: 2, lots_paiement: 1 });

    const res = await supprimer();
    const corps = await res.json();

    expect(res.status).toBe(400);
    expect(corps.error).toContain('des renouvellements');
    expect(corps.error).toContain('des paiements groupés');
    expect(p.campagne.delete).not.toHaveBeenCalled();
  });

  it('refuse toujours une campagne avec des prestataires affectés', async () => {
    campagneEnBase({ affectations: 3 });

    const res = await supprimer();

    expect(res.status).toBe(400);
    expect(p.campagne.delete).not.toHaveBeenCalled();
  });

  it("passe par le contrôle d'écriture (superviseur limité à ses campagnes actuelles) et s'arrête s'il refuse", async () => {
    vi.mocked(requireCampagneEcriture).mockResolvedValue({
      ok: false,
      response: NextResponse.json({ error: "Accès refusé - Vous n'êtes pas le superviseur de cette campagne" }, { status: 403 }),
    });

    const res = await supprimer();

    expect(res.status).toBe(403);
    expect(requireCampagneEcriture).toHaveBeenCalledWith(expect.anything(), 'c1', ROLES.campagnes.suppression);
    expect(requireCampagneLecture).not.toHaveBeenCalled();
    expect(p.campagne.findUnique).not.toHaveBeenCalled();
    expect(p.campagne.delete).not.toHaveBeenCalled();
  });
});
