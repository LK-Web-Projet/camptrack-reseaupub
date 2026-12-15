import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Premier filtre, sans vérification de signature : on redirige vers la connexion quand aucun
 * jeton n'est présent, pour éviter d'afficher une page privée vide. Les vrais contrôles restent
 * côté API (requireAuth / requirePermission) et dans ProtectedRoute.
 *
 * Pas de redirection automatique de « / » vers le tableau de bord : avec un refresh token
 * expiré encore présent en cookie, cela pourrait créer une boucle « / » ↔ page privée.
 */
export function proxy(req: NextRequest) {
  const refreshToken = req.cookies.get("refreshToken")?.value;
  const accessToken = req.cookies.get("accessToken")?.value;

  if (!refreshToken && !accessToken) {
    const loginUrl = new URL("/", req.url);
    loginUrl.searchParams.set("authError", "true");
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

// Pages privées (groupe app/(dashboard)) : à compléter si une section est ajoutée à la racine
// de ce groupe. Le matcher doit rester une liste littérale (analysée au build).
export const config = {
  matcher: [
    "/dashboard/:path*",
    "/aucun-acces",
    "/capture/:path*",
    "/desinstallation/:path*",
    "/documentation/:path*",
    "/dysfonctionnements/:path*",
    "/notifications/:path*",
    "/paiements/:path*",
    "/parametres/:path*",
    "/photos-a-traiter/:path*",
    "/photos-terrain/:path*",
    "/prestataires/:path*",
  ],
};

