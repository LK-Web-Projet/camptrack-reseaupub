import { prisma } from "@/lib/prisma";
import crypto from "crypto";

export interface CreateApiKeyInput {
  nom: string;
  description?: string;
  permissions: string[];
  expires_at?: Date | null;
}

export interface VerifyApiKeyResult {
  ok: boolean;
  apiKey?: {
    id_api_key: string;
    nom: string;
    permissions: string[];
  };
  isLegacy?: boolean;
  error?: string;
  status?: number;
}

/**
 * Hache une clé brute en SHA-256 pour comparaison sécurisée en base.
 */
export function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey).digest("hex");
}

/**
 * Crée un compte d'application et génère une clé d'API sécurisée.
 * La clé brute n'est renvoyée qu'une seule fois à la création.
 */
export async function createApiKey(input: CreateApiKeyInput) {
  // Générer un token cryptographiquement sécurisé
  const randomBytes = crypto.randomBytes(24).toString("hex");
  const rawKey = `ct_live_${randomBytes}`;
  const prefix = `ct_live_${randomBytes.slice(0, 4)}...${randomBytes.slice(-4)}`;
  const hash = hashApiKey(rawKey);

  const apiKey = await prisma.apiKey.create({
    data: {
      nom: input.nom.trim(),
      description: input.description?.trim() || null,
      cle_prefixe: prefix,
      cle_hash: hash,
      permissions: input.permissions,
      is_active: true,
      expires_at: input.expires_at || null,
    },
  });

  return {
    apiKey,
    rawKey, // À afficher UNIQUEMENT lors de la création
  };
}

/**
 * Vérifie un token Bearer d'intégration :
 * 1. Recherche d'abord dans les clés d'API dynamiques en base
 * 2. Vérifie la validité, l'activation, l'expiration et les permissions requises
 * 3. Enregistre l'appel pour la traçabilité (dernier_appel, compteur, audit log)
 * 4. Fallback vers la clé statique historique (CAMPTRACK_INTEGRATION_API_KEY)
 */
export async function verifyIntegrationOrApiKey(
  authHeader: string | null,
  requiredPermission?: string,
  callerContext?: { path?: string; method?: string; ip?: string }
): Promise<VerifyApiKeyResult> {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return { ok: false, error: "En-tête Authorization Bearer manquant", status: 401 };
  }

  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return { ok: false, error: "Token d'intégration vide", status: 401 };
  }

  const hashedToken = hashApiKey(token);

  // 1. Recherche en base
  const apiKey = await prisma.apiKey.findUnique({
    where: { cle_hash: hashedToken },
  });

  if (apiKey) {
    // Vérifier si la clé est active
    if (!apiKey.is_active) {
      return { ok: false, error: "Clé d'API révoquée ou désactivée", status: 403 };
    }

    // Vérifier l'expiration
    if (apiKey.expires_at && new Date() > apiKey.expires_at) {
      return { ok: false, error: "Clé d'API expirée", status: 401 };
    }

    // Vérifier les permissions
    const permissions = Array.isArray(apiKey.permissions)
      ? (apiKey.permissions as string[])
      : [];

    if (requiredPermission && !permissions.includes(requiredPermission)) {
      return {
        ok: false,
        error: `Accès refusé : la clé d'API ne dispose pas de la permission requise (${requiredPermission})`,
        status: 403,
      };
    }

    // Mettre à jour l'horodatage et le compteur (en tâche de fond pour ne pas bloquer)
    prisma.apiKey.update({
      where: { id_api_key: apiKey.id_api_key },
      data: {
        dernier_appel: new Date(),
        nb_appels: { increment: 1 },
      },
    }).catch((err) => console.error("Erreur mise à jour usage apiKey:", err));

    // Traçabilité dans audit_logs
    prisma.auditLog.create({
      data: {
        user_id: `api_key:${apiKey.id_api_key}`,
        action: "API_CALL",
        ressource: callerContext?.path || "API",
        details: {
          apiKeyId: apiKey.id_api_key,
          nom: apiKey.nom,
          method: callerContext?.method || "GET",
          permission: requiredPermission || "general",
        },
        ip_address: callerContext?.ip || "unknown",
      },
    }).catch(() => {});

    return {
      ok: true,
      apiKey: {
        id_api_key: apiKey.id_api_key,
        nom: apiKey.nom,
        permissions,
      },
    };
  }

  // 2. Fallback pour rétrocompatibilité : clé statique d'environnement
  const legacyKey = process.env.CAMPTRACK_INTEGRATION_API_KEY;
  if (legacyKey) {
    try {
      const isMatch = crypto.timingSafeEqual(Buffer.from(token), Buffer.from(legacyKey));
      if (isMatch) {
        return { ok: true, isLegacy: true };
      }
    } catch {
      // Les buffers de tailles différentes lèvent une exception
    }
  }

  return { ok: false, error: "Clé d'API invalide", status: 401 };
}

