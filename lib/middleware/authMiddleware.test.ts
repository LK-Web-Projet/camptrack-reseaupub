import { describe, it, expect, vi, beforeEach } from 'vitest';
import { requireAuth, requireAdmin, requireCampagneEcriture, requireRoles } from './authMiddleware';
import { getUserPermissionContext } from '@/lib/rbac/service';
import { ROLES } from '@/lib/permissions';
import { verifyAccessToken } from '@/lib/auth/jwt';
import { prisma } from '@/lib/prisma';
import { NextResponse } from 'next/server';
import { reinitialiserCompteursAgents, MAX_REQUETES_PAR_MINUTE } from '@/lib/auth/agentIaGarde';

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
    auditLog: {
      create: vi.fn(() => Promise.resolve({})),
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

describe('requireAuth — compte agent IA', () => {
  function connecterAgent(extra: Record<string, unknown> = {}) {
    (verifyAccessToken as any).mockReturnValue({ userId: 'agent-1' });
    (prisma.revokedToken.findFirst as any).mockResolvedValue(null);
    (prisma.user.findFirst as any).mockResolvedValue({
      id_user: 'agent-1',
      type_user: 'EQUIPE',
      is_active: true,
      est_agent_ia: true,
      role: { id_role: 'r1', code: 'AGENT_IA', nom: 'Agent IA', is_active: true, restreindre_campagnes: false },
      ...extra,
    });
  }
  const requete = (methode: string, chemin: string) =>
    new Request(`http://localhost${chemin}`, { method: methode, headers: { authorization: 'Bearer t' } });

  beforeEach(() => {
    vi.clearAllMocks();
    reinitialiserCompteursAgents();
  });

  it('laisse passer une lecture ordinaire', async () => {
    connecterAgent();
    const result = await requireAuth(requete('GET', '/api/campagnes'));
    expect(result.ok).toBe(true);
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('refuse une suppression et la note dans le journal', async () => {
    connecterAgent();
    const result = await requireAuth(requete('DELETE', '/api/campagnes/c1'));
    expect(result.ok).toBe(false);
    expect(result.response?.status).toBe(403);
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ user_id: 'agent-1', action: 'AGENT_IA_REFUS', ressource: '/api/campagnes/c1' }),
      })
    );
  });

  it('refuse une modification de paiement même si le rôle la permettrait', async () => {
    connecterAgent();
    const result = await requireAuth(requete('POST', '/api/paiements'));
    expect(result.response?.status).toBe(403);
  });

  it('refuse tout si le compte agent a le rôle admin', async () => {
    connecterAgent({ type_user: 'ADMIN', role: { id_role: 'a', code: 'ADMIN', nom: 'Admin', is_active: true } });
    const result = await requireAuth(requete('GET', '/api/campagnes'));
    expect(result.response?.status).toBe(403);
  });

  it("ne compte qu'une fois une requête vérifiée plusieurs fois", async () => {
    connecterAgent();
    const req = requete('GET', '/api/campagnes');
    for (let i = 0; i < MAX_REQUETES_PAR_MINUTE + 5; i++) {
      expect((await requireAuth(req)).ok).toBe(true);
    }
  });

  it('renvoie 429 au-delà de la limite par minute', async () => {
    connecterAgent();
    for (let i = 0; i < MAX_REQUETES_PAR_MINUTE; i++) {
      expect((await requireAuth(requete('GET', '/api/campagnes'))).ok).toBe(true);
    }
    const result = await requireAuth(requete('GET', '/api/campagnes'));
    expect(result.response?.status).toBe(429);
  });

  it('note une modification autorisée avec son contenu masqué, sans gêner la lecture par la route', async () => {
    connecterAgent();
    const req = new Request('http://localhost/api/appels', {
      method: 'POST',
      headers: { authorization: 'Bearer t', 'content-type': 'application/json' },
      body: JSON.stringify({ note: 'rappel', password: 'secret' }),
    });
    const result = await requireAuth(req);
    expect(result.ok).toBe(true);
    // la route peut toujours lire le corps
    expect(await req.json()).toEqual({ note: 'rappel', password: 'secret' });
    await vi.waitFor(() => expect(prisma.auditLog.create).toHaveBeenCalled());
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        user_id: 'agent-1',
        action: 'AGENT_IA_ACTION',
        ressource: '/api/appels',
        details: expect.objectContaining({ methode: 'POST', corps: { note: 'rappel', password: '***' } }),
      }),
    });
  });

  it("ne note pas les lectures d'un agent", async () => {
    connecterAgent();
    await requireAuth(requete('GET', '/api/campagnes'));
    await new Promise((r) => setTimeout(r, 10));
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it("n'applique rien à un utilisateur normal", async () => {
    connecterAgent({ est_agent_ia: false });
    const result = await requireAuth(requete('DELETE', '/api/campagnes/c1'));
    expect(result.ok).toBe(true);
  });
});
