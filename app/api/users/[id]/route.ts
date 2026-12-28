import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/middleware/authMiddleware"; 
import { userUpdateSchema, validateData } from "@/lib/validation/schemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { invalidatePermissionsCache } from "@/lib/rbac/service";
import { relierFiche, verifierFicheLibre } from "@/lib/business/ficheSuperviseur";
import { appliquerTarifUtilisateurAuxPaiementsEnAttente } from "@/lib/business/paiementSuperviseur";

// GET /api/users/[id] - Récupérer un utilisateur spécifique (ADMIN seulement)
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> } 
) {
  try {
    const authCheck = await requireAdmin(request);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params; 
    const userId = id;

    const user = await prisma.user.findUnique({
      where: { id_user: userId },
      select: {
        id_user: true,
        email: true,
        nom: true,
        prenom: true,
        type_user: true,
        role_id: true,
        role: {
          select: {
            id_role: true,
            code: true,
            nom: true,
            is_active: true,
          },
        },
        contact: true,
        nom_utilisateur: true,
        is_active: true,
        est_agent_ia: true,
        tarif_journalier: true,
        fiche_prestataire: { select: { id_prestataire: true, nom: true, prenom: true } },
        created_at: true,
        updated_at: true
      }
    });

    if (!user) {
      throw new AppError("Utilisateur non trouvé", 404);
    }

    return NextResponse.json({
      user: {
        ...user,
        type_user: user.role?.code || user.type_user,
        role_nom: user.role?.nom,
      },
    });

  } catch (error) {
    return handleApiError(error);
  }
}

// PUT /api/users/[id] - Modifier un utilisateur (ADMIN seulement)
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> } 
) {
  try {
    const authCheck = await requireAdmin(request);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params; 
    const userId = id;

    const body = await request.json();
    
    // Validation des données
    const validation = validateData(userUpdateSchema, body);
    if (!validation.success) {
      throw new AppError(validation.error, 400);
    }

    // Vérifier que l'utilisateur existe
    const existingUser = await prisma.user.findUnique({
      where: { id_user: userId }
    });

    if (!existingUser) {
      throw new AppError("Utilisateur non trouvé", 404);
    }

    // Préparer les données de mise à jour
    const { id_prestataire, ...champs } = validation.data as Record<string, unknown> & { id_prestataire?: string | null };
    const updateData: any = champs;
    
    // Si l'email est modifié, vérifier qu'aucun AUTRE utilisateur ne l'a (sans tenir compte des majuscules)
    if (updateData.email && updateData.email !== existingUser.email) {
      const emailExists = await prisma.user.findFirst({
        where: { email: { equals: updateData.email, mode: "insensitive" }, id_user: { not: userId } },
        select: { nom: true, prenom: true },
      });

      if (emailExists) {
        throw new AppError(`Cet email est déjà utilisé par ${emailExists.prenom} ${emailExists.nom}`.trim(), 409);
      }
    }

    // nom_utilisateur est unique : refuser proprement un nom déjà pris par un autre compte
    if (updateData.nom_utilisateur && updateData.nom_utilisateur !== existingUser.nom_utilisateur) {
      const nomPris = await prisma.user.findFirst({
        where: { nom_utilisateur: updateData.nom_utilisateur, id_user: { not: userId } },
        select: { id_user: true },
      });
      if (nomPris) {
        throw new AppError("Ce nom d'utilisateur est déjà pris", 409);
      }
    }

    // Gestion du rôle dynamique si type_user ou role_id est fourni
    if (updateData.type_user || updateData.role_id) {
      let resolvedRole = null;
      if (updateData.role_id) {
        resolvedRole = await prisma.role.findUnique({ where: { id_role: updateData.role_id } });
      }
      if (!resolvedRole && updateData.type_user) {
        resolvedRole = await prisma.role.findUnique({ where: { code: updateData.type_user } });
      }

      if (!resolvedRole || !resolvedRole.is_active) {
        throw new AppError("Rôle inconnu ou désactivé", 400);
      }

      // Un admin ne peut pas se retirer lui-même le rôle Administrateur (risque de plus aucun admin)
      if (authCheck.user.id_user === userId && resolvedRole.code !== "ADMIN") {
        throw new AppError("Vous ne pouvez pas modifier votre propre rôle", 400);
      }

      updateData.role_id = resolvedRole.id_role;
      updateData.type_user = resolvedRole.profil; // profil métier du rôle
    }

    // Un admin passe toutes les vérifications de droits : un compte agent IA ne doit jamais l'être.
    // On contrôle la situation finale (rôle et marquage après modification).
    const seraAgent = updateData.est_agent_ia ?? existingUser.est_agent_ia;
    if (seraAgent) {
      const idRoleFinal = updateData.role_id ?? existingUser.role_id;
      const roleFinal = idRoleFinal
        ? await prisma.role.findUnique({ where: { id_role: idRoleFinal }, select: { code: true } })
        : null;
      const codeFinal = roleFinal?.code ?? existingUser.type_user;
      if (codeFinal === "ADMIN") {
        throw new AppError("Un compte agent IA ne peut pas avoir le rôle Administrateur", 400);
      }
    }

    if (updateData.is_active === false && authCheck.user.id_user === userId) {
      throw new AppError("Vous ne pouvez pas désactiver votre propre compte", 400);
    }

    // Tarif journalier personnel : réservé aux superviseurs. Un compte qui n'est (plus) superviseur
    // n'en a pas : ses paiements superviseur éventuels repassent au tarif du service.
    const profilFinal = updateData.type_user ?? existingUser.type_user;
    if (profilFinal !== "SUPERVISEUR_CAMPAGNE") {
      updateData.tarif_journalier = null;
    }
    // Lien avec une fiche prestataire : réservé aussi aux superviseurs (undefined = inchangé)
    const nouvelleFiche = profilFinal !== "SUPERVISEUR_CAMPAGNE" ? null : id_prestataire === undefined ? undefined : id_prestataire || null;
    if (nouvelleFiche) await verifierFicheLibre(prisma, nouvelleFiche, userId);

    // Mettre à jour l'utilisateur
    const updatedUser = await prisma.user.update({
      where: { id_user: userId },
      data: updateData,
      select: {
        id_user: true,
        email: true,
        nom: true,
        prenom: true,
        type_user: true,
        role_id: true,
        role: {
          select: {
            id_role: true,
            code: true,
            nom: true,
            is_active: true,
          },
        },
        contact: true,
        nom_utilisateur: true,
        is_active: true,
        est_agent_ia: true,
        tarif_journalier: true,
        fiche_prestataire: { select: { id_prestataire: true, nom: true, prenom: true } },
        updated_at: true
      }
    });

    // Tarif journalier modifié : ses paiements superviseur pas encore payés suivent le nouveau tarif
    // (ou celui du service s'il est vidé). Payés, annulés ou facturés : inchangés.
    let paiementsSuperviseur: { mis_a_jour: number; factures_ignores: number } | null = null;
    if (updatedUser.tarif_journalier !== existingUser.tarif_journalier) {
      paiementsSuperviseur = await appliquerTarifUtilisateurAuxPaiementsEnAttente(
        prisma,
        userId,
        updatedUser.tarif_journalier
      );
    }

    let avertissements: string[] = [];
    let fichePrestataire = updatedUser.fiche_prestataire;
    if (nouvelleFiche !== undefined && nouvelleFiche !== (fichePrestataire?.id_prestataire ?? null)) {
      avertissements = await relierFiche(prisma, userId, nouvelleFiche, authCheck.user.id_user);
      fichePrestataire = await prisma.prestataire.findUnique({
        where: { id_utilisateur: userId },
        select: { id_prestataire: true, nom: true, prenom: true },
      });
    }

    // Compte désactivé : révoquer aussi les sessions, comme DELETE
    if (updateData.is_active === false) {
      await prisma.refreshToken.updateMany({
        where: { userId: userId, revoked: false },
        data: { revoked: true }
      });
    }

    // Invalider immédiatement le cache de permissions pour prise d'effet instantanée
    invalidatePermissionsCache(userId);

    return NextResponse.json({
      message: "Utilisateur modifié avec succès",
      user: {
        ...updatedUser,
        fiche_prestataire: fichePrestataire,
        type_user: updatedUser.role?.code || updatedUser.type_user,
        role_nom: updatedUser.role?.nom,
      },
      paiementsSuperviseur,
      ...(avertissements.length > 0 && { avertissements }),
    });

  } catch (error) {
    return handleApiError(error);
  }
}

// DELETE /api/users/[id] - Désactiver un utilisateur (ADMIN seulement)
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> } 
) {
  try {
    const authCheck = await requireAdmin(request);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params; 
    const userId = id;

    // Empêcher l'auto-désactivation
    if (authCheck.user.id_user === userId) {
      throw new AppError("Vous ne pouvez pas désactiver votre propre compte", 400);
    }

    // Vérifier que l'utilisateur existe
    const existingUser = await prisma.user.findUnique({
      where: { id_user: userId }
    });

    if (!existingUser) {
      throw new AppError("Utilisateur non trouvé", 404);
    }

    // Désactiver l'utilisateur (Soft delete)
    await prisma.user.update({
      where: { id_user: userId },
      data: { is_active: false }
    });

    // Révoquer immédiatement les tokens de session
    await prisma.refreshToken.updateMany({
      where: { userId: userId, revoked: false },
      data: { revoked: true }
    });

    invalidatePermissionsCache(userId);

    return NextResponse.json({
      message: "Utilisateur désactivé avec succès"
    });

  } catch (error) {
    return handleApiError(error);
  }
}
