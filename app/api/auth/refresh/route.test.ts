// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from './route';
import { prisma } from '@/lib/prisma';

vi.mock('@/lib/auth/jwt', () => ({
  verifyRefreshToken: vi.fn((token: string) =>
    token === 'nouveau-refresh' ? { userId: 'u1', jti: 'jti-nouveau' } : { userId: 'u1', jti: 'jti-ancien' }
  ),
  signAccessToken: vi.fn(() => 'nouveau-access'),
  signRefreshToken: vi.fn(() => 'nouveau-refresh'),
}));

vi.mock('@/lib/auth/hash', () => ({
  comparePassword: vi.fn(async () => true),
  hashPassword: vi.fn(async () => 'hash'),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    refreshToken: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      create: vi.fn(),
    },
    revokedToken: { findFirst: vi.fn() },
    user: { findFirst: vi.fn() },
    auditLog: { create: vi.fn() },
  },
}));

const p = prisma as any;
const ENREGISTREMENT = { id: 'rt1', userId: 'u1', token_hash: 'h', expires_at: new Date(Date.now() + 3600_000) };

function requete() {
  return new Request('http://localhost/api/auth/refresh', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ refreshToken: 'ancien-refresh' }),
  });
}

describe('POST /api/auth/refresh', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    p.user.findFirst.mockResolvedValue({ id_user: 'u1', email: 'a@x.com', type_user: 'ADMIN' });
    p.revokedToken.findFirst.mockResolvedValue(null);
  });

  it('fait tourner un token valide : ancien révoqué, nouvelle paire émise', async () => {
    p.refreshToken.findUnique.mockResolvedValue({ ...ENREGISTREMENT, revoked: false });

    const res = await POST(requete());

    expect(res.status).toBe(200);
    expect(p.refreshToken.update).toHaveBeenCalledWith({ where: { id: 'rt1' }, data: { revoked: true } });
    expect(p.refreshToken.create).toHaveBeenCalled();
  });

  it('accepte un token tout juste remplacé (second onglet) sans fermer les sessions', async () => {
    p.refreshToken.findUnique.mockResolvedValue({ ...ENREGISTREMENT, revoked: true });
    p.refreshToken.findFirst.mockResolvedValue({ id: 'rt2' });

    const res = await POST(requete());

    expect(res.status).toBe(200);
    expect(p.refreshToken.updateMany).not.toHaveBeenCalled();
  });

  it('ferme toutes les sessions si un ancien token est réutilisé', async () => {
    p.refreshToken.findUnique.mockResolvedValue({ ...ENREGISTREMENT, revoked: true });
    p.refreshToken.findFirst.mockResolvedValue(null);

    const res = await POST(requete());

    expect(res.status).toBe(401);
    expect(p.refreshToken.updateMany).toHaveBeenCalledWith({ where: { userId: 'u1', revoked: false }, data: { revoked: true } });
    expect(p.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'REFRESH_TOKEN_REUTILISE' }) }));
  });

  it('refuse un token fermé par une déconnexion, sans fermer les autres sessions', async () => {
    p.refreshToken.findUnique.mockResolvedValue({ ...ENREGISTREMENT, revoked: true });
    p.revokedToken.findFirst.mockResolvedValue({ jti: 'jti-ancien' });

    const res = await POST(requete());

    expect(res.status).toBe(401);
    expect(p.refreshToken.findFirst).not.toHaveBeenCalled();
    expect(p.refreshToken.updateMany).not.toHaveBeenCalled();
  });
});
