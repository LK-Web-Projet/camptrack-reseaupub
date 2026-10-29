// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET } from './route';
import { prisma } from '@/lib/prisma';

vi.mock('@/lib/middleware/authMiddleware', () => ({
  requireAuth: vi.fn(async (_req: Request) => {
    const isAdmin = new URL(_req.url).searchParams.get('user') === 'admin';
    return { ok: true, user: { id_user: 'u1', type_user: isAdmin ? 'ADMIN' : 'EQUIPE' } };
  }),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    video: {
      findUnique: vi.fn(),
    },
  },
}));

vi.mock('@/lib/storage', () => ({
  getPresignedReadUrl: vi.fn(async (key: string) => `https://r2.example.test/${key}`),
}));

describe('GET /api/videos/[id]/lecture', () => {
  const p = prisma as any;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renvoie la vidéo annotée pour un utilisateur standard quand elle existe', async () => {
    const req = new Request('http://localhost/api/videos/vid-1/lecture?user=standard');
    p.video.findUnique.mockResolvedValue({
      id_video: 'vid-1',
      url_cloudinary: null,
      cle_stockage: null,
      analyses: [
        { id_analyse: 'a1', statut: 'TERMINEE', cle_video_annotee: 'analyses/vid-1/a1/annotee.mp4', created_at: '2026-01-01T00:00:00Z' },
      ],
    });

    const res = await GET(req as any, { params: Promise.resolve({ id: 'vid-1' }) as any });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      url: 'https://r2.example.test/analyses/vid-1/a1/annotee.mp4',
      type: 'annotee',
    });
  });

  it('refuse l’originale à un utilisateur standard', async () => {
    const req = new Request('http://localhost/api/videos/vid-1/lecture?version=originale&user=standard');
    p.video.findUnique.mockResolvedValue({
      id_video: 'vid-1',
      url_cloudinary: 'https://cdn.example.test/original.mp4',
      analyses: [],
    });

    const res = await GET(req as any, { params: Promise.resolve({ id: 'vid-1' }) as any });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'Accès refusé' });
  });
});
