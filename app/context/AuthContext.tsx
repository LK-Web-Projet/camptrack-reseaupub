"use client"

import { createContext, useContext, useState, ReactNode, useEffect, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { pageAccueil } from "@/lib/rbac/pagePermissions"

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
  checkSession: () => Promise<string | null>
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const router = useRouter()

  // Token courant, en ref et non en state : une closure capturée avant un refresh (ex: dans un
  // useEffect) enverrait sinon l'ancien token, expiré.
  const tokenRef = useRef<string | null>(null)

  // Refresh en cours, partagé : le refresh token est à usage unique (rotation côté serveur). Si
  // plusieurs requêtes en 401 lançaient chacune leur refresh, seule la première réussirait et les
  // autres déconnecteraient l'utilisateur alors que sa session est valide.
  const refreshPromiseRef = useRef<Promise<string | null> | null>(null)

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
        const res = await fetch("/api/auth/refresh", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          // Le cookie refreshToken est envoyé automatiquement par le navigateur
        });

        if (res.ok) {
          const data = await res.json();
          tokenRef.current = data.accessToken;

          // Récupérer le profil complet depuis l'API au lieu de décoder le JWT
          const profileRes = await fetch("/api/auth/me", {
            headers: { Authorization: `Bearer ${data.accessToken}` }
          });

          if (profileRes.ok) {
            const profileData = await profileRes.json();
            setUser(profileData.user);
          } else {
            // Fallback minimal si /api/auth/me n'est pas disponible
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
          return data.accessToken;
        } else {
          // 400 = pas de cookie (normal après logout), 401 = token expiré/révoqué
          // Ces cas sont attendus et ne doivent pas générer d'erreur
          setUser(null);
          tokenRef.current = null;
          return null;
        }
      } catch {
        // Erreur réseau uniquement
        setUser(null);
        tokenRef.current = null;
        return null;
      } finally {
        setIsLoading(false);
      }
    }
  }, []);

  // Initialisation : Tenter de restaurer la session au chargement
  useEffect(() => {
    checkSession();
  }, [checkSession]);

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
          if (data.user) setUser(prev => (JSON.stringify(prev) === JSON.stringify(data.user) ? prev : data.user))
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
  // serveur bloque temporairement les tentatives (429).
  const login = async (email: string, password: string): Promise<boolean> => {
    let res: Response
    try {
      res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      })
    } catch {
      return false
    }

    if (res.status === 429) {
      const data = await res.json().catch(() => ({}))
      throw new Error(data.error || "Trop de tentatives de connexion. Réessayez plus tard.")
    }

    try {
      if (!res.ok) {
        return false
      }

      const data = await res.json()
      // L'endpoint login renvoie { success, user, accessToken, refreshToken }
      setUser(data.user)
      tokenRef.current = data.accessToken

      // Récupérer les permissions immédiatement (le rôle en base fait foi pour la redirection)
      let userRole = data.user.type_user;
      let aPermission = (_code: string) => true;
      try {
        const meRes = await fetch("/api/auth/me", {
          headers: { Authorization: `Bearer ${data.accessToken}` }
        });
        if (meRes.ok) {
          const meData = await meRes.json();
          if (meData.user) {
            setUser(meData.user);
            userRole = meData.user.type_user;
            const perms: string[] = meData.user.permissions || [];
            aPermission = (code) => meData.user.role?.code === "ADMIN" || perms.includes(code);
          }
        }
      } catch {}

      const destination = pageAccueil(userRole, aPermission)
      router.push(destination)
      return true
    } catch {
      return false
    }
  }

  const logout = useCallback(async () => {
    try {
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (tokenRef.current) {
        headers["Authorization"] = `Bearer ${tokenRef.current}`;
      }
      await fetch("/api/auth/logout", { method: "POST", headers })
    } catch (e) {
      console.error("Logout error", e)
    } finally {
      setUser(null)
      tokenRef.current = null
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

    let response = await fetch(url, { ...options, headers });

    // Si 401 Unauthorized, on tente un refresh
    if (response.status === 401) {
      const newToken = tokenRef.current && tokenRef.current !== currentToken
        ? tokenRef.current
        : await checkSession();
      if (newToken) {
        headers.set("Authorization", `Bearer ${newToken}`);
        response = await fetch(url, { ...options, headers });
      } else {
        logout();
        throw new Error("Session expirée ou rafraîchissement impossible.");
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
