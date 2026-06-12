import { describe, it, expect, vi, beforeEach } from 'vitest';
import { requireAuth, requireAdmin } from './authMiddleware';
import { verifyAccessToken } from '@/lib/auth/jwt';
import { prisma } from '@/lib/prisma';
import { NextResponse } from 'next/server';

vi.mock('@/lib/auth/jwt', () => ({
  verifyAccessToken: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    revokedToken: {
      findFirst: vi.fn(),
    },
    user: {
      findFirst: vi.fn(),
    },
  },
}));

vi.mock('next/server', () => ({
  NextResponse: {
    json: vi.fn((body, init) => ({
      json: async () => body,
      status: init?.status || 200,
    })),
  },
}));

describe('authMiddleware', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('should return 401 if Authorization header is missing', async () => {
    const req = new Request('http://localhost/api/test', {
      headers: {},
    });

    const result = await requireAuth(req);

    expect(result.ok).toBe(false);
    expect(NextResponse.json).toHaveBeenCalledWith(
      { error: "Token d'autorisation manquant" },
      { status: 401 }
    );
  });

  it('should return 401 if token is invalid', async () => {
    const req = new Request('http://localhost/api/test', {
      headers: { authorization: 'Bearer invalid-token' },
    });
    (verifyAccessToken as any).mockImplementation(() => {
      throw new Error('Invalid token');
    });

    const result = await requireAuth(req);

    expect(result.ok).toBe(false);
    expect(NextResponse.json).toHaveBeenCalledWith(
      { error: "Token invalide ou expiré" },
      { status: 401 }
    );
  });

  it('should return 401 if token is revoked', async () => {
    const req = new Request('http://localhost/api/test', {
      headers: { authorization: 'Bearer revoked-token' },
    });
    (verifyAccessToken as any).mockReturnValue({ jti: 'test-jti', userId: 'user-1' });
    (prisma.revokedToken.findFirst as any).mockResolvedValue({ id: '1' });

    const result = await requireAuth(req);

    expect(result.ok).toBe(false);
    expect(NextResponse.json).toHaveBeenCalledWith(
      { error: "Session expirée - Veuillez vous reconnecter" },
      { status: 401 }
    );
  });

  it('should return 403 if user is not admin for requireAdmin', async () => {
    const req = new Request('http://localhost/api/test', {
      headers: { authorization: 'Bearer user-token' },
    });
    (verifyAccessToken as any).mockReturnValue({ userId: 'user-1' });
    (prisma.revokedToken.findFirst as any).mockResolvedValue(null);
    (prisma.user.findFirst as any).mockResolvedValue({ id_user: 'user-1', type_user: 'OPERATIONNEL', is_active: true });

    const result = await requireAdmin(req);

    expect(result.ok).toBe(false);
    expect(NextResponse.json).toHaveBeenCalledWith(
      { error: "Accès refusé - Admin requis" },
      { status: 403 }
    );
  });

  it('should return ok: true if user is admin', async () => {
    const req = new Request('http://localhost/api/test', {
      headers: { authorization: 'Bearer admin-token' },
    });
    (verifyAccessToken as any).mockReturnValue({ userId: 'admin-1' });
    (prisma.revokedToken.findFirst as any).mockResolvedValue(null);
    (prisma.user.findFirst as any).mockResolvedValue({ id_user: 'admin-1', type_user: 'ADMIN', is_active: true });

    const result = await requireAdmin(req);

    expect(result.ok).toBe(true);
    expect(result.user.type_user).toBe('ADMIN');
  });
});
