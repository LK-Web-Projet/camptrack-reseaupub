// @vitest-environment node
// Ces statistiques dépendent de l'utilisateur connecté (un superviseur ne voit que ses campagnes) :
// la réponse ne doit jamais être gardée par un cache partagé. Base simulée.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from './route';
import { prisma } from '@/lib/prisma';
import { requireRoles } from '@/lib/middleware/authMiddleware';

vi.mock('@/lib/middleware/authMiddleware', () => ({ requireRoles: vi.fn(), requireAdmin: vi.fn() }));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    $transaction: vi.fn(),
    campagne: { groupBy: vi.fn(), count: vi.fn() },
    client: { findUnique: vi.fn() },
    prestataireCampagne: { count: vi.fn() },
  },
}));

const p = prisma as any;

describe('GET /api/clients/[id]/campagnes/statistiques', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireRoles).mockResolvedValue({ ok: true, user: { id_user: 's1', type_user: 'SUPERVISEUR_CAMPAGNE' } } as any);
    p.client.findUnique.mockResolvedValue({ id_client: 'cl1', nom: null, prenom: null, entreprise: 'Test' });
    p.$transaction.mockResolvedValue([[{ status: 'EN_COURS', _count: { id_campagne: 2 } }], [], 2, 2, 5]);
  });

  it("renvoie les chiffres sans autoriser leur mise en cache", async () => {
    const res = await GET(new NextRequest('http://localhost/api/statistiques'), { params: Promise.resolve({ id: 'cl1' }) });

    if (!res) throw new Error("La route n'a renvoyé aucune réponse");
    expect(res.status).toBe(200);
    expect((await res.json()).campagnes.parStatus.EN_COURS).toBe(2);
    const cache = res.headers.get('cache-control') ?? '';
    expect(cache).toContain('no-store');
    expect(cache).not.toContain('public');
    // Le calcul reste limité aux campagnes du superviseur
    expect(JSON.stringify(p.campagne.groupBy.mock.calls[0][0].where)).toContain('"id_superviseur":"s1"');
  });
});
