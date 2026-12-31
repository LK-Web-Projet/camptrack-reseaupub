"use client"

import { createContext, useContext, useState, ReactNode, useEffect, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { pageAccueil } from "@/lib/rbac/pagePermissions"
import {
  deconnexionEnAttente, garderProfil, lireProfil, marquerDeconnexion, oublierDeconnexion, oublierProfil,
} from "@/lib/auth/profilHorsLigne"
import { ErreurReseau } from "@/lib/erreurReseau"

// Session toujours pas vérifiée après ce délai (réseau très lent) : ouvrir avec le profil gardé
const DELAI_OUVERTURE_MS = 5000

export type UserRoleInfo = {
  id_role: string | null
  code: string
  nom: string
  is_active: boolean
  restreindre_campagnes: boolean
}

export type User = {
  id_user: string
  nom: string
  prenom: string
  nom_utilisateur: string
  type_user: string
  email: string
  contact: string
  role_id?: string | null
  role_name?: string
  restreindre_campagnes?: boolean
  permissions?: string[]
  role?: UserRoleInfo
  created_at?: string
  updated_at?: string
  is_active?: boolean
}

export type AuthContextType = {
  user: User | null
  isLoading: boolean
  login: (email: string, password: string) => Promise<boolean>
  logout: () => Promise<void>
  /** Token, ou null si le serveur refuse la session ; lève une Error s'il est injoignable. */
  checkSession: () => Promise<string | null>
  /** Dernier appel sans réponse (coupure, panne). Sans `user`, on ne sait pas s'il est connecté. */
  serveurInjoignable: boolean
  apiClient: (url: string, options?: RequestInit) => Promise<Response>
  hasPermission: (permission: string) => boolean
  can: (module: string, action: string) => boolean
  peutModifierCampagne: (idSuperviseur: string | null | undefined) => boolean
  /** Action d'écriture sur une campagne : la permission, et pour un superviseur seulement sa campagne. */
  peutAgirSurCampagne: (permission: string, idSuperviseur: string | null | undefined) => boolean
  permissions: string[]
  isAdmin: boolean
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

function messageInjoignable(): string {
  return navigator.onLine === false
    ? "Pas de connexion internet. Vérifiez votre réseau puis réessayez."
    : "Le serveur ne répond pas. Vérifiez votre connexion puis réessayez."
}

const memeProfil = (a: User | null, b: User | null) => JSON.stringify(a) === JSON.stringify(b)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [serveurInjoignable, setServeurInjoignable] = useState(false)
  const router = useRouter()

  // Un profil est-il déjà affiché ? En ref : lu par checkSession, qui doit rester stable
  const profilChargeRef = useRef(false)
  useEffect(() => {
    profilChargeRef.current = user !== null
  }, [user])

  // Token courant, en ref et non en state : une closure capturée avant un refresh (ex: dans un
  // useEffect) enverrait sinon l'ancien token, expiré.
  const tokenRef = useRef<string | null>(null)

  // Refresh en cours, partagé : le refresh token est à usage unique (rotation côté serveur). Si
  // plusieurs requêtes en 401 lançaient chacune leur refresh, seule la première réussirait et les
  // autres déconnecteraient l'utilisateur alors que sa session est valide.
  const refreshPromiseRef = useRef<Promise<string | null> | null>(null)

  /** Serveur injoignable : garder le profil affiché, sinon entrer avec le dernier confirmé. */
  const entrerHorsLigne = useCallback(() => {
    setServeurInjoignable(true)
    // Déconnexion pas encore reçue par le serveur : ne pas rouvrir le compte
    if (!deconnexionEnAttente()) setUser(prev => prev ?? lireProfil<User>())
  }, [])

  // Fonction pour vérifier la session (Silent Refresh)
  const checkSession = useCallback((): Promise<string | null> => {
    if (!refreshPromiseRef.current) {
      refreshPromiseRef.current = refreshSession().finally(() => {
        refreshPromiseRef.current = null
      })
    }
    return refreshPromiseRef.current

    async function refreshSession(): Promise<string | null> {
      try {
        // Déconnexion faite sans réseau : la terminer avant tout, sinon la session se rouvrirait
        if (deconnexionEnAttente()) {
          const sortie = await fetch("/api/auth/logout", { method: "POST" });
          if (!sortie.ok) throw new Error(messageInjoignable());
          oublierDeconnexion();
        }

        const res = await fetch("/api/auth/refresh", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          // Le cookie refreshToken est envoyé automatiquement par le navigateur
        });

        // 400 = pas de cookie (normal après logout), 401 = token expiré/révoqué, 403 = accès refusé.
        // Seuls ces refus ferment la session : une panne du serveur ne dit rien sur elle.
        if ([400, 401, 403].includes(res.status)) {
          oublierProfil();
          setUser(null);
          tokenRef.current = null;
          setServeurInjoignable(false);
          return null;
        }
        if (!res.ok) throw new Error(messageInjoignable());

        const data = await res.json();
        tokenRef.current = data.accessToken;

        // Récupérer le profil complet depuis l'API au lieu de décoder le JWT. Coupure à ce moment-là :
        // le profil déjà affiché reste valable ; sans profil, on réessaiera.
        try {
          const profileRes = await fetch("/api/auth/me", {
            headers: { Authorization: `Bearer ${data.accessToken}` }
          });
          if (profileRes.status >= 500) throw new Error(messageInjoignable());

          if (profileRes.ok) {
            const profileData = await profileRes.json();
            garderProfil(profileData.user);
            setUser(prev => memeProfil(prev, profileData.user) ? prev : profileData.user);
          } else {
            // Fallback minimal si /api/auth/me refuse
            const payload = JSON.parse(atob(data.accessToken.split('.')[1]));
            setUser({
              id_user: payload.userId,
              email: payload.email,
              type_user: payload.role,
              nom: "",
              prenom: "",
              nom_utilisateur: "",
              contact: ""
            });
          }
        } catch (e) {
          if (!profilChargeRef.current) throw e;
        }
        setServeurInjoignable(false);
        return data.accessToken;
      } catch {
        // Coupure ou panne : la session et le token restent en place, la prochaine requête réessaiera
        entrerHorsLigne();
        throw new ErreurReseau(messageInjoignable());
      } finally {
        setIsLoading(false);
      }
    }
  }, [entrerHorsLigne]);

  // Initialisation : Tenter de restaurer la session au chargement
  useEffect(() => {
    // Réseau trop lent : ouvrir avec le profil gardé. La vérification continue : l'interrompre
    // pourrait perdre le nouveau refresh token que le serveur vient d'émettre
    const attente = setTimeout(() => {
      if (lireProfil<User>()) {
        entrerHorsLigne();
        setIsLoading(false);
      }
    }, DELAI_OUVERTURE_MS);
    // Serveur injoignable et aucun profil gardé : ProtectedRoute l'affiche et réessaie
    checkSession().catch(() => {}).finally(() => clearTimeout(attente));
    return () => clearTimeout(attente);
  }, [checkSession, entrerHorsLigne]);

  // Retour du réseau : confirmer la session ouverte avec le profil gardé
  useEffect(() => {
    if (!serveurInjoignable) return;
    const verifier = () => void checkSession().catch(() => {});
    window.addEventListener("online", verifier);
    return () => window.removeEventListener("online", verifier);
  }, [serveurInjoignable, checkSession]);

  // Recharge le profil (permissions, rôle) quand l'onglet redevient visible : un changement de
  // droits fait par l'admin s'applique au menu et aux pages sans recharger ni se reconnecter.
  useEffect(() => {
    const rafraichirProfil = async () => {
      if (document.visibilityState !== "visible" || !tokenRef.current) return
      try {
        const res = await fetch("/api/auth/me", {
          headers: { Authorization: `Bearer ${tokenRef.current}` }
        })
        if (res.ok) {
          const data = await res.json()
          // Ne remplacer l'utilisateur que si le profil a vraiment changé : sinon chaque retour sur
          // l'onglet (ex. après la galerie / l'appareil photo sur mobile) re-rendait toute la page
          // et pouvait vider les formulaires ouverts.
          if (data.user) setUser(prev => (memeProfil(prev, data.user) ? prev : data.user))
        }
      } catch {}
    }
    document.addEventListener("visibilitychange", rafraichirProfil)
    window.addEventListener("focus", rafraichirProfil)
    return () => {
      document.removeEventListener("visibilitychange", rafraichirProfil)
      window.removeEventListener("focus", rafraichirProfil)
    }
  }, [])

  // Renvoie false si les identifiants sont refusés ; lève une Error (message affichable) si le
  // serveur bloque temporairement les tentatives (429) ou s'il est injoignable.
  const login = async (email: string, password: string): Promise<boolean> => {
    let res: Response
    try {
      res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      })
    } catch {
      throw new Error(messageInjoignable())
    }

    if (res.status === 429) {
      const data = await res.json().catch(() => ({}))
      throw new Error(data.error || "Trop de tentatives de connexion. Réessayez plus tard.")
    }
    if (res.status >= 500) throw new Error(messageInjoignable())
    if (!res.ok) return false

    const data = await res.json().catch(() => {
      throw new Error(messageInjoignable())
    })

    // Nouvelle session : ni l'ancien profil ni l'ancienne déconnexion ne la concernent
    oublierProfil()
    oublierDeconnexion()

    // L'endpoint login renvoie { success, user, accessToken }
    setUser(data.user)
    tokenRef.current = data.accessToken
    setServeurInjoignable(false)

    // Récupérer les permissions immédiatement (le rôle en base fait foi pour la redirection)
    let userRole = data.user.type_user;
    let aPermission = (_code: string) => true;
    try {
      const meRes = await fetch("/api/auth/me", {
        headers: { Authorization: `Bearer ${data.accessToken}` }
      });
      if (meRes.status >= 500) throw new Error(messageInjoignable());
      if (meRes.ok) {
        const meData = await meRes.json();
        if (meData.user) {
          garderProfil(meData.user);
          setUser(meData.user);
          userRole = meData.user.type_user;
          const perms: string[] = meData.user.permissions || [];
          aPermission = (code) => meData.user.role?.code === "ADMIN" || perms.includes(code);
        }
      }
    } catch {
      // Sans ses permissions, l'utilisateur verrait « Accès refusé » : il recommence la connexion
      setUser(null)
      tokenRef.current = null
      throw new Error(messageInjoignable())
    }

    router.push(pageAccueil(userRole, aPermission))
    return true
  }

  const logout = useCallback(async () => {
    oublierProfil()
    marquerDeconnexion() // retirée dès que le serveur a répondu
    try {
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (tokenRef.current) {
        headers["Authorization"] = `Bearer ${tokenRef.current}`;
      }
      const res = await fetch("/api/auth/logout", { method: "POST", headers })
      if (res.ok) oublierDeconnexion()
    } catch (e) {
      console.error("Logout error", e)
    } finally {
      setUser(null)
      tokenRef.current = null
      setServeurInjoignable(false)
      router.push("/")
    }
  }, [router])

  // Client API qui injecte le token et gère le refresh automatique
  const apiClient = useCallback(async (url: string, options: RequestInit = {}) => {
    const currentToken = tokenRef.current;

    const headers = new Headers(options.headers || {});
    if (currentToken) {
      headers.set("Authorization", `Bearer ${currentToken}`);
    }

    const demander = () => fetch(url, { ...options, headers }).catch((e) => {
      if (!(e instanceof TypeError)) throw e;
      // Coupure : « Failed to fetch » deviendrait le message affiché par les écrans
      setServeurInjoignable(true);
      throw new ErreurReseau(messageInjoignable());
    });
    let response = await demander();
    // Une réponse prouve que le serveur est revenu. 5xx : panne ou nginx seul, on ne conclut rien
    if (response.status < 500) setServeurInjoignable(false);

    // Si 401 Unauthorized, on tente un refresh. Serveur injoignable : checkSession lève une erreur,
    // l'action échoue mais l'utilisateur reste connecté.
    if (response.status === 401) {
      const newToken = tokenRef.current && tokenRef.current !== currentToken
        ? tokenRef.current
        : await checkSession();
      if (newToken) {
        headers.set("Authorization", `Bearer ${newToken}`);
        response = await demander();
      } else {
        logout();
        throw new Error("Session expirée. Reconnectez-vous.");
      }
    }

    return response;
  }, [logout, checkSession]);

  // Le rôle en base (renvoyé par /api/auth/me) prime sur type_user, qui peut rester ADMIN
  // pour un ancien administrateur passé sur un rôle personnalisé.
  const isAdmin = user?.role ? user.role.code === "ADMIN" : user?.type_user === "ADMIN";
  const permissions = user?.permissions || [];

  const hasPermission = useCallback((permission: string): boolean => {
    if (!user) return false;
    if (isAdmin) return true;
    return Boolean(user.permissions && user.permissions.includes(permission));
  }, [user, isAdmin]);

  const can = useCallback((module: string, action: string): boolean => {
    return hasPermission(`${module}.${action}`);
  }, [hasPermission]);

  // Même règle que requireCampagneEcriture côté serveur : la permission, et pour un rôle restreint
  // (superviseur) seulement les campagnes dont il est le superviseur.
  const peutAgirSurCampagne = useCallback((permission: string, idSuperviseur: string | null | undefined): boolean => {
    if (isAdmin) return true;
    if (!hasPermission(permission)) return false;
    return !user?.restreindre_campagnes || (!!idSuperviseur && idSuperviseur === user.id_user);
  }, [isAdmin, hasPermission, user]);

  const peutModifierCampagne = useCallback(
    (idSuperviseur: string | null | undefined): boolean => peutAgirSurCampagne("campagnes.modification", idSuperviseur),
    [peutAgirSurCampagne]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        login,
        logout,
        checkSession,
        serveurInjoignable,
        apiClient,
        hasPermission,
        can,
        peutModifierCampagne,
        peutAgirSurCampagne,
        permissions,
        isAdmin,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error("useAuth must be used within an AuthProvider")
  return context
}
