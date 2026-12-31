import { useEffect } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, act, fireEvent } from '@testing-library/react';
import { AuthProvider, useAuth } from './AuthContext';
import ProtectedRoute from '@/components/ProtectedRoute';

const router = { push: vi.fn(), replace: vi.fn() };
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/dashboard',
}));

type Reponse = () => Response | Promise<Response>;
const coupure: Reponse = () => Promise.reject(new TypeError('Failed to fetch'));
const statut = (status: number): Reponse => () => new Response(null, { status });
const json = (donnees: unknown): Reponse => () => Response.json(donnees);

const PROFIL = { id_user: 'u1', type_user: 'ADMIN' };
let serveur: Record<string, Reponse>;
let appels: string[];

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  appels = [];
  serveur = {
    '/api/auth/refresh': json({ accessToken: 'T1' }),
    '/api/auth/me': json({ user: PROFIL }),
    '/api/auth/login': json({ user: PROFIL, accessToken: 'T1' }),
    '/api/auth/logout': json({ success: true }),
    '/api/data': statut(401),
  };
  vi.stubGlobal('fetch', vi.fn(async (url: string) => { appels.push(url); return serveur[url](); }));
});

const auth: { current: ReturnType<typeof useAuth> | null } = { current: null };
function Sonde() {
  const valeur = useAuth();
  useEffect(() => { auth.current = valeur; });
  return null;
}
const ouvrir = () => render(<AuthProvider><Sonde /><ProtectedRoute><p>Page privée</p></ProtectedRoute></AuthProvider>);

describe('session pendant une coupure', () => {
  it.each([['coupure', coupure], ['panne 502', statut(502)]])('%s pendant le renouvellement : toujours connecté', async (_nom, panne) => {
    ouvrir();
    await screen.findByText('Page privée');
    serveur['/api/auth/refresh'] = panne;

    await act(async () => {
      await expect(auth.current!.apiClient('/api/data')).rejects.toThrow(/ne répond pas/);
    });

    expect(auth.current!.user).toEqual(PROFIL);
    expect(screen.getByText('Page privée')).toBeInTheDocument();
    expect(appels).not.toContain('/api/auth/logout');
  });

  it('profil illisible après un renouvellement réussi : garde le profil et ses droits', async () => {
    ouvrir();
    await screen.findByText('Page privée');
    serveur['/api/auth/me'] = coupure;
    await act(async () => { await auth.current!.checkSession(); });
    expect(auth.current!.user).toEqual(PROFIL);
  });

  it('session refusée par le serveur : déconnexion', async () => {
    ouvrir();
    await screen.findByText('Page privée');
    serveur['/api/auth/refresh'] = statut(401);
    await act(async () => {
      await expect(auth.current!.apiClient('/api/data')).rejects.toThrow(/Session expirée/);
    });
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/'));
    expect(auth.current!.user).toBeNull();
  });
});

describe('ouverture sans réseau', () => {
  it("affiche « Connexion impossible » sans renvoyer à la connexion, puis s'ouvre au retour du réseau", async () => {
    serveur['/api/auth/refresh'] = coupure;
    ouvrir();
    await screen.findByText('Connexion impossible');
    await new Promise((r) => setTimeout(r, 600)); // délai de redirection de ProtectedRoute : 500 ms
    expect(router.replace).not.toHaveBeenCalled();

    serveur['/api/auth/refresh'] = json({ accessToken: 'T1' });
    fireEvent(window, new Event('online'));
    expect(await screen.findByText('Page privée')).toBeInTheDocument();
  });

  it('session refusée : renvoie à la connexion', async () => {
    serveur['/api/auth/refresh'] = statut(400);
    ouvrir();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
  });
});

describe('entrée hors ligne avec le dernier profil', () => {
  const JOUR = 24 * 60 * 60 * 1000;
  const garder = (le: number) => localStorage.setItem('session.profil', JSON.stringify({ le, profil: PROFIL }));

  it('un profil confirmé par le serveur est gardé, puis rouvre la page sans réseau', async () => {
    const { unmount } = ouvrir();
    await screen.findByText('Page privée');
    unmount();
    serveur['/api/auth/refresh'] = coupure;
    ouvrir();
    expect(await screen.findByText('Page privée')).toBeInTheDocument();
    expect(auth.current!.serveurInjoignable).toBe(true);
  });

  it('profil de plus de 7 jours : refusé', async () => {
    garder(Date.now() - 8 * JOUR);
    serveur['/api/auth/refresh'] = coupure;
    ouvrir();
    expect(await screen.findByText('Connexion impossible')).toBeInTheDocument();
  });

  it('retour du réseau, session refusée entre-temps : profil effacé et déconnexion', async () => {
    garder(Date.now());
    serveur['/api/auth/refresh'] = coupure;
    ouvrir();
    await screen.findByText('Page privée');
    serveur['/api/auth/refresh'] = statut(401);
    fireEvent(window, new Event('online'));
    await waitFor(() => expect(auth.current!.user).toBeNull());
    expect(localStorage.getItem('session.profil')).toBeNull();
  });

  it("déconnexion sans réseau : ne se rouvre pas, et part au serveur avant toute nouvelle session", async () => {
    const { unmount } = ouvrir();
    await screen.findByText('Page privée');
    serveur['/api/auth/logout'] = coupure;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await act(async () => { await auth.current!.logout(); });
    unmount();

    appels = [];
    const { unmount: fermer } = ouvrir();
    await screen.findByText('Connexion impossible');
    expect(appels).toEqual(['/api/auth/logout']); // pas de renouvellement tant qu'elle n'est pas reçue
    fermer();

    serveur['/api/auth/logout'] = json({ success: true });
    serveur['/api/auth/refresh'] = statut(400);
    appels = [];
    ouvrir();
    await waitFor(() => expect(appels).toEqual(['/api/auth/logout', '/api/auth/refresh']));
    expect(localStorage.getItem('session.deconnexionEnAttente')).toBeNull();
  });
});

describe('connexion', () => {
  const connecter = async () => {
    serveur['/api/auth/refresh'] = statut(400);
    ouvrir();
    await waitFor(() => expect(auth.current!.isLoading).toBe(false));
  };

  it('identifiants refusés : false', async () => {
    await connecter();
    serveur['/api/auth/login'] = statut(401);
    await expect(auth.current!.login('a', 'b')).resolves.toBe(false);
  });

  it.each([['coupure', coupure], ['panne', statut(500)]])('%s : message sur le réseau, pas sur le mot de passe', async (_nom, panne) => {
    await connecter();
    serveur['/api/auth/login'] = panne;
    await expect(auth.current!.login('a', 'b')).rejects.toThrow(/ne répond pas/);
  });

  it('téléphone hors ligne : « Pas de connexion internet »', async () => {
    await connecter();
    serveur['/api/auth/login'] = coupure;
    const enLigne = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await expect(auth.current!.login('a', 'b')).rejects.toThrow('Pas de connexion internet');
    enLigne.mockRestore();
  });

  it('coupure avant la lecture des droits : pas connecté à moitié', async () => {
    await connecter();
    serveur['/api/auth/me'] = coupure;
    await act(async () => {
      await expect(auth.current!.login('a', 'b')).rejects.toThrow(/ne répond pas/);
    });
    expect(auth.current!.user).toBeNull();
    expect(router.push).not.toHaveBeenCalled();
  });
});
