// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from './route';
import { prisma } from '@/lib/prisma';

vi.mock('@/lib/integrationAuth', () => ({
  verifyIntegrationKey: vi.fn(() => null),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    video: {
      findUnique: vi.fn(),
    },
  },
}));

vi.mock('@/lib/storage', () => ({
  getPresignedPutUrl: vi.fn(async () => 'https://r2.example.test/upload'),
}));

describe('POST /api/integration/videos/[id]/url-depot', () => {
  const p = prisma as any;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('génère une URL PUT signée pour une analyse active', async () => {
    p.video.findUnique.mockResolvedValue({
      id_video: 'vid-1',
      statut_analyse: 'EN_ATTENTE',
      analyses: [{ id_analyse: 'ana-1' }],
    });

    const req = new Request('http://localhost/api/integration/videos/vid-1/url-depot', {
      method: 'POST',
      headers: {
        authorization: 'Bearer secret',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ type: 'annotee', content_type: 'video/mp4', taille_octets: 123456 }),
    });

    const res = await POST(req as any, { params: Promise.resolve({ id: 'vid-1' }) as any });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      url: 'https://r2.example.test/upload',
      cle: 'analyses/vid-1/ana-1/annotee.mp4',
      expire_dans_s: 3600,
    });
  });

  it('refuse une vidéo sans analyse active', async () => {
    p.video.findUnique.mockResolvedValue({
      id_video: 'vid-1',
      statut_analyse: 'TERMINEE',
      analyses: [{ id_analyse: 'ana-1' }],
    });

    const req = new Request('http://localhost/api/integration/videos/vid-1/url-depot', {
      method: 'POST',
      headers: { authorization: 'Bearer secret', 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'annotee', content_type: 'video/mp4', taille_octets: 123456 }),
    });

    const res = await POST(req as any, { params: Promise.resolve({ id: 'vid-1' }) as any });

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Aucune analyse active pour cette vidéo' });
  });
});
