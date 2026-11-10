// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from './route';
import { prisma } from '@/lib/prisma';

vi.mock('@/lib/integrationAuth', () => ({
  verifyIntegrationKey: vi.fn(() => null),
  verifyIntegrationKeyAsync: vi.fn(async () => null),
}));

vi.mock('@/lib/storage', () => ({
  objectExists: vi.fn(async () => true),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    video: { findUnique: vi.fn() },
    $transaction: vi.fn(async (cb) => cb({
      analyseVideo: {
        findFirst: vi.fn().mockResolvedValue({ id_analyse: 'a1' }),
        update: vi.fn(async (_args) => ({ id_analyse: 'a1' })),
        create: vi.fn(async (_args) => ({ id_analyse: 'a1' })),
      },
      statistiqueVideo: { createMany: vi.fn() },
      video: { update: vi.fn() },
    })),
  },
}));

describe('POST /api/integration/videos/[id]/analyse', () => {
  const p = prisma as any;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('accepte une clé annotée conforme et la stocke', async () => {
    p.video.findUnique.mockResolvedValue({ id_video: 'vid-1', statut_analyse: 'EN_ATTENTE' });

    const req = new Request('http://localhost/api/integration/videos/vid-1/analyse', {
      method: 'POST',
      headers: { authorization: 'Bearer secret', 'content-type': 'application/json' },
      body: JSON.stringify({
        statut: 'TERMINEE',
        resume: { personnes: 2, vehicules: 3 },
        cle_video_annotee: 'analyses/vid-1/a1/annotee.mp4',
        statistiques: [],
      }),
    });

    const res = await POST(req as any, { params: Promise.resolve({ id: 'vid-1' }) as any });
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ data: { id_analyse: 'a1' } });
  });

  it('refuse une clé hors préfixe', async () => {
    p.video.findUnique.mockResolvedValue({ id_video: 'vid-1', statut_analyse: 'EN_ATTENTE' });

    const req = new Request('http://localhost/api/integration/videos/vid-1/analyse', {
      method: 'POST',
      headers: { authorization: 'Bearer secret', 'content-type': 'application/json' },
      body: JSON.stringify({
        statut: 'TERMINEE',
        cle_video_annotee: 'autre/vid-1/a1.mp4',
        statistiques: [],
      }),
    });

    const res = await POST(req as any, { params: Promise.resolve({ id: 'vid-1' }) as any });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: expect.stringContaining('analyses/') });
  });
});
