import { describe, it, expect, vi, beforeEach } from 'vitest';
import { requireAuth, requireAdmin, requireCampagneEcriture, requireRoles } from './authMiddleware';
import { getUserPermissionContext } from '@/lib/rbac/service';
import { ROLES } from '@/lib/permissions';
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
    campagne: {
      findUnique: vi.fn(),
    },
  },
}));

vi.mock('@/lib/rbac/service', () => ({
  getUserPermissionContext: vi.fn(),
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

describe('requireCampagneEcriture', () => {
  const ROLES_ECRITURE = ['ADMIN', 'SUPERVISEUR_CAMPAGNE'];

  function connecterEnTantQue(id_user: string, type_user: string) {
    (verifyAccessToken as any).mockReturnValue({ userId: id_user });
    (prisma.revokedToken.findFirst as any).mockResolvedValue(null);
    (prisma.user.findFirst as any).mockResolvedValue({ id_user, type_user, is_active: true });
    return new Request('http://localhost/api/campagnes/c1', {
      headers: { authorization: 'Bearer token' },
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("autorise l'ADMIN sur toutes les campagnes sans lire la campagne", async () => {
    const req = connecterEnTantQue('admin-1', 'ADMIN');

    const result = await requireCampagneEcriture(req, 'c1', ROLES_ECRITURE);

    expect(result.ok).toBe(true);
    expect(prisma.campagne.findUnique).not.toHaveBeenCalled();
  });

  it('autorise le superviseur assigné à la campagne', async () => {
    const req = connecterEnTantQue('sup-1', 'SUPERVISEUR_CAMPAGNE');
    (prisma.campagne.findUnique as any).mockResolvedValue({ id_superviseur: 'sup-1' });

    const result = await requireCampagneEcriture(req, 'c1', ROLES_ECRITURE);

    expect(result.ok).toBe(true);
  });

  it("refuse (403) un superviseur sur la campagne d'un autre superviseur", async () => {
    const req = connecterEnTantQue('sup-1', 'SUPERVISEUR_CAMPAGNE');
    (prisma.campagne.findUnique as any).mockResolvedValue({ id_superviseur: 'sup-2' });

    const result = await requireCampagneEcriture(req, 'c1', ROLES_ECRITURE);

    expect(result.ok).toBe(false);
    expect(result.response?.status).toBe(403);
  });

  it('refuse (403) un superviseur sur une campagne sans superviseur assigné', async () => {
    const req = connecterEnTantQue('sup-1', 'SUPERVISEUR_CAMPAGNE');
    (prisma.campagne.findUnique as any).mockResolvedValue({ id_superviseur: null });

    const result = await requireCampagneEcriture(req, 'c1', ROLES_ECRITURE);

    expect(result.ok).toBe(false);
    expect(result.response?.status).toBe(403);
  });

  it('renvoie 404 si la campagne n\'existe pas', async () => {
    const req = connecterEnTantQue('sup-1', 'SUPERVISEUR_CAMPAGNE');
    (prisma.campagne.findUnique as any).mockResolvedValue(null);

    const result = await requireCampagneEcriture(req, 'c1', ROLES_ECRITURE);

    expect(result.response?.status).toBe(404);
  });

  it("refuse (403) un rôle hors liste avant toute lecture de la campagne", async () => {
    const req = connecterEnTantQue('op-1', 'OPERATIONNEL');

    const result = await requireCampagneEcriture(req, 'c1', ROLES_ECRITURE);

    expect(result.response?.status).toBe(403);
    expect(prisma.campagne.findUnique).not.toHaveBeenCalled();
  });
});

describe('requireRoles', () => {
  function connecter(user: Record<string, unknown>, permissions: string[], roleId: string | null = 'r1') {
    (verifyAccessToken as any).mockReturnValue({ userId: user.id_user });
    (prisma.revokedToken.findFirst as any).mockResolvedValue(null);
    (prisma.user.findFirst as any).mockResolvedValue({ is_active: true, ...user });
    (getUserPermissionContext as any).mockResolvedValue({
      roleId,
      roleCode: (user.role as any)?.code ?? user.type_user,
      permissions,
      hasPermission: (code: string) => permissions.includes(code),
    });
    return new Request('http://localhost/api/test', { headers: { authorization: 'Bearer token' } });
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('autorise un rôle personnalisé qui a la permission du groupe ROLES', async () => {
    const req = connecter(
      { id_user: 'u1', type_user: 'EQUIPE', role: { code: 'LOGISTIQUE', is_active: true } },
      ['campagnes.lecture']
    );

    const result = await requireRoles(req, ROLES.campagnes.lecture);

    expect(result.ok).toBe(true);
  });

  it('refuse (403) un rôle système dont la permission a été retirée en base', async () => {
    const req = connecter(
      { id_user: 'u1', type_user: 'COMPTABLE', role: { code: 'COMPTABLE', is_active: true } },
      []
    );

    const result = await requireRoles(req, ROLES.paiements.lecture);

    expect(result.response?.status).toBe(403);
  });

  it("garde le contrôle statique si l'utilisateur n'a pas encore de rôle en base", async () => {
    const req = connecter({ id_user: 'u1', type_user: 'COMPTABLE' }, [], null);

    const result = await requireRoles(req, ROLES.paiements.lecture);

    expect(result.ok).toBe(true);
  });

  it("ne traite plus en admin un ancien ADMIN passé sur un rôle personnalisé", async () => {
    const req = connecter(
      { id_user: 'u1', type_user: 'ADMIN', role: { code: 'LOGISTIQUE', is_active: true } },
      []
    );

    const result = await requireAuth(req);

    expect(result.user.type_user).toBe('EQUIPE');
  });
});
