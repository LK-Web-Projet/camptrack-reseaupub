import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, waitFor, act } from '@testing-library/react';
import { AuthProvider, useAuth } from './AuthContext';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  usePathname: () => '/',
}));

// Simule le serveur : le refresh token est à usage unique (rotation), comme /api/auth/refresh.
// Le 1er refresh (montage) donne T1, le 2e donne T2, tout refresh suivant échoue en 401.
// /api/data n'accepte que T2 (T1 est considéré expiré).
function installerFauxServeur() {
  let refreshs = 0;
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/auth/refresh') {
      refreshs++;
      if (refreshs > 2) return new Response(null, { status: 401 });
      return Response.json({ accessToken: `T${refreshs}` });
    }
    if (url === '/api/auth/me') {
      return Response.json({ user: { id_user: 'u1', type_user: 'ADMIN' } });
    }
    if (url === '/api/auth/logout') return Response.json({ success: true });
    const auth = new Headers(init?.headers).get('Authorization');
    return new Response(null, { status: auth === 'Bearer T2' ? 200 : 401 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock, nbRefresh: () => refreshs };
}

function capturerAuth() {
  const ref: { current: ReturnType<typeof useAuth> | null } = { current: null };
  function Sonde() {
    ref.current = useAuth();
    return null;
  }
  render(<AuthProvider><Sonde /></AuthProvider>);
  return ref;
}

describe('AuthContext.apiClient', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("des requêtes simultanées en 401 partagent un seul refresh et ne déconnectent pas l'utilisateur", async () => {
    const serveur = installerFauxServeur();
    const auth = capturerAuth();
    await waitFor(() => expect(auth.current?.user).not.toBeNull());
    expect(serveur.nbRefresh()).toBe(1);

    let statuts: number[] = [];
    await act(async () => {
      const reponses = await Promise.all([
        auth.current!.apiClient('/api/data'),
        auth.current!.apiClient('/api/data'),
        auth.current!.apiClient('/api/data'),
      ]);
      statuts = reponses.map((r) => r.status);
    });

    expect(statuts).toEqual([200, 200, 200]);
    expect(serveur.nbRefresh()).toBe(2);
    expect(push).not.toHaveBeenCalledWith('/');
  });

  it('une requête lancée après un refresh utilise directement le nouveau token', async () => {
    const serveur = installerFauxServeur();
    const auth = capturerAuth();
    await waitFor(() => expect(auth.current?.user).not.toBeNull());

    await act(async () => {
      await auth.current!.apiClient('/api/data');
    });
    const appelsAvant = serveur.fetchMock.mock.calls.length;

    let statut = 0;
    await act(async () => {
      statut = (await auth.current!.apiClient('/api/data')).status;
    });

    expect(statut).toBe(200);
    expect(serveur.fetchMock.mock.calls.length - appelsAvant).toBe(1);
  });
});
