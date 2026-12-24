/**
 * Matrice centralisée des permissions par rôle.
 * C'est ici et uniquement ici que les règles d'accès sont définies.
 * Modifier ce fichier suffit à changer les droits sur toute l'application.
 */

export const UserRole = {
  ADMIN: "ADMIN",
  SUPERVISEUR: "SUPERVISEUR_CAMPAGNE",
  CONTROLEUR: "CONTROLEUR",
  OPERATIONNEL: "OPERATIONNEL",
  EQUIPE: "EQUIPE",
  COMPTABLE: "COMPTABLE",
} as const;

export type UserRoleType = (typeof UserRole)[keyof typeof UserRole];

/**
 * Groupes de rôles réutilisables dans les routes API et les pages frontend.
 *
 * Utilisation dans une route :
 *   const auth = await requireRoles(req, ROLES.paiements.ecriture);
 *
 * Utilisation dans le sidebar / ProtectedRoute :
 *   allowedRoles={ROLES.clients.lecture}
 */
export const ROLES = {
  // Seul l'admin peut créer/modifier/supprimer des clients
  clients: {
    lecture: [UserRole.ADMIN, UserRole.SUPERVISEUR, UserRole.CONTROLEUR],
    ecriture: [UserRole.ADMIN],
    modification: [UserRole.ADMIN],
    suppression: [UserRole.ADMIN],
  },

  // Seul l'admin peut créer/modifier/supprimer des services
  // (ecriture couvre aussi les sous-éléments : matériels, champs prestataire et champs de rapport)
  services: {
    lecture: [UserRole.ADMIN, UserRole.SUPERVISEUR, UserRole.CONTROLEUR, UserRole.OPERATIONNEL],
    ecriture: [UserRole.ADMIN],
    modification: [UserRole.ADMIN],
    suppression: [UserRole.ADMIN],
  },

  // Campagnes : lecture large, écriture restreinte
  campagnes: {
    lecture: [UserRole.ADMIN, UserRole.SUPERVISEUR, UserRole.CONTROLEUR, UserRole.OPERATIONNEL, UserRole.EQUIPE, UserRole.COMPTABLE],
    ecriture: [UserRole.ADMIN],
    modification: [UserRole.ADMIN, UserRole.SUPERVISEUR], // le superviseur peut modifier la sienne
    renouvellement: [UserRole.ADMIN, UserRole.SUPERVISEUR],
    suppression: [UserRole.ADMIN],
  },

  // Vérifications matérielles et constats d'anomalies sur les campagnes
  materiels_cases: {
    lecture: [UserRole.ADMIN, UserRole.SUPERVISEUR, UserRole.CONTROLEUR, UserRole.OPERATIONNEL, UserRole.EQUIPE, UserRole.COMPTABLE],
    ecriture: [UserRole.ADMIN, UserRole.SUPERVISEUR],
    suppression: [UserRole.ADMIN],
  },

  // Prestataires : admin + superviseur peuvent créer/assigner. EQUIPE : lecture seule
  // (accès à la fiche prestataire depuis le terrain + déclaration d'incidents, cf. ROLES.incidents)
  prestataires: {
    lecture: [UserRole.ADMIN, UserRole.SUPERVISEUR, UserRole.CONTROLEUR, UserRole.OPERATIONNEL, UserRole.EQUIPE, UserRole.COMPTABLE],
    ecriture: [UserRole.ADMIN, UserRole.SUPERVISEUR],
    // Export Excel de la liste complète : pas pour le terrain (EQUIPE, OPERATIONNEL), qui consulte les fiches.
    export: [UserRole.ADMIN, UserRole.SUPERVISEUR, UserRole.CONTROLEUR, UserRole.COMPTABLE],
    // Colonnes de paiement (numéro et nom du compte MoMo) dans l'export : seulement ceux qui paient.
    // Une liste de comptes qui circule hors de l'appli expose les prestataires à des arnaques.
    export_momo: [UserRole.ADMIN, UserRole.COMPTABLE],
    // Fusion de deux fiches en doublon (supprime l'une d'elles) : admin par défaut, attribuable depuis
    // l'écran Rôles.
    fusion: [UserRole.ADMIN],
  },

  // Incidents liés à un prestataire : EQUIPE peut consulter et déclarer un incident
  // depuis le terrain, mais ne peut ni modifier ni supprimer (cf. app/api/incidents/[id]/route.ts)
  incidents: {
    lecture: [UserRole.ADMIN, UserRole.SUPERVISEUR, UserRole.CONTROLEUR, UserRole.OPERATIONNEL, UserRole.EQUIPE, UserRole.COMPTABLE],
    ecriture: [UserRole.ADMIN, UserRole.SUPERVISEUR, UserRole.CONTROLEUR, UserRole.OPERATIONNEL, UserRole.EQUIPE],
    modification: [UserRole.ADMIN, UserRole.SUPERVISEUR],
  },

  // Lieux : admin gère, les autres consultent (EQUIPE peut lire pour le formulaire photo)
  lieux: {
    lecture: [UserRole.ADMIN, UserRole.SUPERVISEUR, UserRole.CONTROLEUR, UserRole.OPERATIONNEL, UserRole.EQUIPE],
    ecriture: [UserRole.ADMIN],
    modification: [UserRole.ADMIN],
    suppression: [UserRole.ADMIN],
  },

  // Paiements : admin + comptable consultent, l'admin et le comptable gèrent
  paiements: {
    lecture: [UserRole.ADMIN, UserRole.COMPTABLE],
    ecriture: [UserRole.ADMIN, UserRole.COMPTABLE],
  },

  // Appels : equipe incluse en lecture pour accéder à la page et créer
  appels: {
    lecture: [UserRole.ADMIN, UserRole.SUPERVISEUR, UserRole.CONTROLEUR, UserRole.OPERATIONNEL, UserRole.EQUIPE],
    ecriture: [UserRole.ADMIN, UserRole.SUPERVISEUR, UserRole.CONTROLEUR, UserRole.OPERATIONNEL, UserRole.EQUIPE],
  },

  // Dysfonctionnements : equipe incluse en lecture pour accéder à la page et signaler
  dysfonctionnements: {
    lecture: [UserRole.ADMIN, UserRole.SUPERVISEUR, UserRole.CONTROLEUR, UserRole.OPERATIONNEL, UserRole.EQUIPE],
    ecriture: [UserRole.ADMIN, UserRole.SUPERVISEUR, UserRole.CONTROLEUR, UserRole.OPERATIONNEL, UserRole.EQUIPE],
    validation: [UserRole.ADMIN, UserRole.SUPERVISEUR, UserRole.CONTROLEUR],
  },

  // Documentation
  documentation: {
    lecture: [UserRole.ADMIN, UserRole.SUPERVISEUR, UserRole.CONTROLEUR, UserRole.OPERATIONNEL, UserRole.EQUIPE],
    ecriture: [UserRole.ADMIN, UserRole.SUPERVISEUR],
  },

  // Désinstallation
  desinstallation: {
    lecture: [UserRole.ADMIN, UserRole.SUPERVISEUR, UserRole.CONTROLEUR, UserRole.OPERATIONNEL],
    ecriture: [UserRole.ADMIN, UserRole.SUPERVISEUR, UserRole.CONTROLEUR, UserRole.OPERATIONNEL],
  },

  // Gestion des utilisateurs : admin uniquement
  utilisateurs: {
    lecture: [UserRole.ADMIN],
    ecriture: [UserRole.ADMIN],
  },

  // Statistiques et exports
  statistiques: {
    lecture: [UserRole.ADMIN, UserRole.SUPERVISEUR, UserRole.CONTROLEUR],
  },

  // Paramètres système
  parametres: {
    acces: [UserRole.ADMIN],
  },

  // Configuration des paiements (montants de base et pénalités par service + type de client)
  configurations_paiement: {
    lecture: [UserRole.ADMIN],
    ecriture: [UserRole.ADMIN],
  },

  // Photos terrain : saisie réservée à l'équipe terrain/ADMIN, consultation pour ADMIN/SUPERVISEUR/CONTROLEUR/EQUIPE
  photos_terrain: {
    lecture:      [UserRole.ADMIN, UserRole.SUPERVISEUR, UserRole.CONTROLEUR, UserRole.EQUIPE],
    ecriture:     [UserRole.ADMIN, UserRole.EQUIPE],                   // création (formulaire saisie)
    modification: [UserRole.ADMIN, UserRole.EQUIPE],   // modifier / supprimer
    rapports:     [UserRole.ADMIN, UserRole.SUPERVISEUR, UserRole.CONTROLEUR, UserRole.EQUIPE],
  },

  // Rapports journaliers (déploiement multi-jours) : même logique que photos_terrain.
  // La lecture de la CONFIG des champs (ServiceChampRapport) utilise aussi ce groupe
  // (et non `services.lecture`, trop restrictif) pour que l'équipe terrain puisse
  // charger la liste des champs à remplir dans le formulaire de saisie.
  rapports_journaliers: {
    lecture:      [UserRole.ADMIN, UserRole.SUPERVISEUR, UserRole.CONTROLEUR, UserRole.EQUIPE],
    ecriture:     [UserRole.ADMIN, UserRole.EQUIPE],                   // création (saisie journalière)
    modification: [UserRole.ADMIN, UserRole.EQUIPE],   // modifier / supprimer
    rapports:     [UserRole.ADMIN, UserRole.SUPERVISEUR, UserRole.CONTROLEUR, UserRole.EQUIPE],
  },

  // Écran « Capture » : le superviseur photographie sur sa campagne, les photos attendent leur
  // traitement dans la boîte de réception (photos_capturees).
  captures: {
    lecture:  [UserRole.ADMIN, UserRole.SUPERVISEUR],
    ecriture: [UserRole.ADMIN, UserRole.SUPERVISEUR],
    // Page « Photos à traiter » (bureau) : ranger une photo dans le bon processus ou la rejeter.
    // Le droit du processus visé est exigé en plus (ex. photos_terrain.ecriture pour une photo terrain).
    traitement: [UserRole.ADMIN],
  },
} as const;

// Chaque groupe de ROLES correspond à une permission dynamique "module.action" (catalogue lib/rbac).
// Retrouvé par identité du tableau : requireRoles(req, ROLES.x.y) applique alors les droits en base,
// un tableau littéral ou recopié ([...ROLES.x.y], TOUS) garde le contrôle statique par rôle.
const PERMISSION_PAR_GROUPE = new Map<readonly string[], string>(
  Object.entries(ROLES).flatMap(([module, actions]) =>
    Object.entries(actions).map(([action, roles]) => [roles as readonly string[], `${module}.${action}`] as const)
  )
);

export function permissionDuGroupe(roles: readonly string[]): string | undefined {
  return PERMISSION_PAR_GROUPE.get(roles);
}

/**
 * Page d'accueil après connexion selon le rôle.
 * Utilisée dans AuthContext (redirection) et AppSidebar (lien "Tableau de bord").
 */
export const DASHBOARD_BY_ROLE: Record<string, string> = {
  [UserRole.ADMIN]: "/dashboard/admin",
  [UserRole.SUPERVISEUR]: "/dashboard/campagnes",
  [UserRole.CONTROLEUR]: "/dysfonctionnements",
  [UserRole.OPERATIONNEL]: "/dashboard/appels",
  [UserRole.EQUIPE]: "/dashboard/appels",
  [UserRole.COMPTABLE]: "/paiements",
};

/** Tous les rôles sauf EQUIPE (pour les consultations générales) */
export const TOUS_SAUF_EQUIPE: UserRoleType[] = [
  UserRole.ADMIN,
  UserRole.SUPERVISEUR,
  UserRole.CONTROLEUR,
  UserRole.OPERATIONNEL,
];

/** Uniquement admin et superviseur (gestion de campagne) */
export const MANAGEMENT: UserRoleType[] = [UserRole.ADMIN, UserRole.SUPERVISEUR];

/** Tous les rôles authentifiés */
export const TOUS: UserRoleType[] = [
  UserRole.ADMIN,
  UserRole.SUPERVISEUR,
  UserRole.CONTROLEUR,
  UserRole.OPERATIONNEL,
  UserRole.EQUIPE,
  UserRole.COMPTABLE,
];
