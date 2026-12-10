/**
 * Catalogue central des rôles et permissions dynamiques
 */

export interface PermissionDefinition {
  code: string;
  nom: string;
  description?: string;
  module: string;
  type: "PAGE" | "ACTION";
  is_sensitive?: boolean;
}

export interface DefaultRoleDefinition {
  code: string;
  nom: string;
  description: string;
  is_system: boolean;
  restreindre_campagnes: boolean;
  permissions: string[];
}

export const PERMISSION_MODULES = [
  { id: "navigation", label: "Navigation & Pages" },
  { id: "campagnes", label: "Campagnes" },
  { id: "prestataires", label: "Prestataires" },
  { id: "clients", label: "Clients" },
  { id: "services", label: "Services" },
  { id: "lieux", label: "Lieux" },
  { id: "videos", label: "Vidéos" },
  { id: "photos_terrain", label: "Photos terrain & Rapports journaliers" },
  { id: "captures", label: "Capture photo" },
  { id: "paiements", label: "Paiements" },
  { id: "desinstallation", label: "Désinstallation" },
  { id: "appels", label: "Appels" },
  { id: "dysfonctionnements", label: "Dysfonctionnements & Incidents" },
  { id: "documentation", label: "Documentation" },
  { id: "statistiques", label: "Statistiques" },
  { id: "administration", label: "Administration & Sécurité" },
] as const;

export const PERMISSIONS_CATALOG: PermissionDefinition[] = [
  // --- Pages / Navigation ---
  { code: "page.dashboard", nom: "Accès au Tableau de bord", module: "navigation", type: "PAGE" },
  { code: "page.campagnes", nom: "Accès à la page Campagnes", module: "navigation", type: "PAGE" },
  { code: "page.prestataires", nom: "Accès à la page Prestataires", module: "navigation", type: "PAGE" },
  { code: "page.clients", nom: "Accès à la page Clients", module: "navigation", type: "PAGE" },
  { code: "page.services", nom: "Accès à la page Services", module: "navigation", type: "PAGE" },
  { code: "page.lieux", nom: "Accès à la page Lieux", module: "navigation", type: "PAGE" },
  { code: "page.videos", nom: "Accès à la page Vidéos", module: "navigation", type: "PAGE" },
  { code: "page.photos_terrain", nom: "Accès à la page Photos terrain", module: "navigation", type: "PAGE" },
  { code: "page.capture", nom: "Accès à l'écran Capture (page d'accueil du superviseur)", module: "navigation", type: "PAGE" },
  { code: "page.photos_a_traiter", nom: "Accès à la page Photos à traiter", module: "navigation", type: "PAGE" },
  { code: "page.paiements", nom: "Accès à la page Paiements", module: "navigation", type: "PAGE" },
  { code: "page.configurations_paiement", nom: "Accès à la page Config. Paiements", module: "navigation", type: "PAGE", is_sensitive: true },
  { code: "page.desinstallation", nom: "Accès à la page Désinstallation", module: "navigation", type: "PAGE" },
  { code: "page.appels", nom: "Accès à la page Appels", module: "navigation", type: "PAGE" },
  { code: "page.dysfonctionnements", nom: "Accès à la page Dysfonctionnements", module: "navigation", type: "PAGE" },
  { code: "page.documentation", nom: "Accès à la page Documentation", module: "navigation", type: "PAGE" },
  { code: "page.users", nom: "Accès à la gestion des Utilisateurs", module: "navigation", type: "PAGE", is_sensitive: true },
  { code: "page.roles", nom: "Accès à la gestion des Rôles & Permissions", module: "navigation", type: "PAGE", is_sensitive: true },
  { code: "page.api_keys", nom: "Accès à la gestion des Clés API", module: "navigation", type: "PAGE", is_sensitive: true },
  { code: "page.parametres", nom: "Accès à la page Paramètres", module: "navigation", type: "PAGE", is_sensitive: true },

  // --- Campagnes ---
  { code: "campagnes.lecture", nom: "Consulter les campagnes", module: "campagnes", type: "ACTION" },
  { code: "campagnes.ecriture", nom: "Créer une campagne", module: "campagnes", type: "ACTION" },
  { code: "campagnes.modification", nom: "Modifier une campagne", description: "Description, objectif, image de couverture, statut, fichiers", module: "campagnes", type: "ACTION" },
  // Droits séparés, réservés à l'admin par défaut (attribuables depuis l'écran Rôles) : un superviseur
  // qui modifie « sa » campagne ne doit pas pouvoir en changer le client, les dates ni se la réattribuer.
  { code: "campagnes.modification_infos", nom: "Modifier les informations de base d'une campagne", description: "Nom, client, service, lieu, dates, quantités, type, proforma", module: "campagnes", type: "ACTION" },
  { code: "campagnes.superviseur", nom: "Changer le superviseur d'une campagne", module: "campagnes", type: "ACTION" },
  { code: "campagnes.renouvellement", nom: "Renouveler une campagne", module: "campagnes", type: "ACTION" },
  { code: "campagnes.suppression", nom: "Supprimer une campagne", module: "campagnes", type: "ACTION" },
  { code: "materiels_cases.lecture", nom: "Consulter les vérifications matérielles", module: "campagnes", type: "ACTION" },
  { code: "materiels_cases.ecriture", nom: "Enregistrer / modifier une vérification matérielle", module: "campagnes", type: "ACTION" },
  { code: "materiels_cases.suppression", nom: "Supprimer une vérification matérielle", module: "campagnes", type: "ACTION", is_sensitive: true },

  // --- Prestataires ---
  { code: "prestataires.lecture", nom: "Consulter les prestataires", module: "prestataires", type: "ACTION" },
  { code: "prestataires.ecriture", nom: "Créer / Assigner des prestataires", module: "prestataires", type: "ACTION" },
  { code: "prestataires.modification", nom: "Modifier un prestataire", module: "prestataires", type: "ACTION" },
  { code: "prestataires.suppression", nom: "Supprimer un prestataire", module: "prestataires", type: "ACTION" },
  { code: "prestataires.export", nom: "Exporter la liste des prestataires (Excel)", module: "prestataires", type: "ACTION" },
  { code: "prestataires.export_momo", nom: "Exporter les colonnes financières / comptes MoMo", module: "prestataires", type: "ACTION" },
  { code: "prestataires.fusion", nom: "Fusionner des fiches prestataires en doublon", module: "prestataires", type: "ACTION" },
  // Changer le numéro / nom du compte MoMo redirige les paiements du prestataire : droit séparé de la
  // simple modification de fiche (admin seul par défaut, attribuable depuis l'écran Rôles).
  { code: "prestataires.modification_momo", nom: "Modifier le compte MoMo d'un prestataire", module: "prestataires", type: "ACTION" },

  // --- Clients ---
  { code: "clients.lecture", nom: "Consulter les clients", module: "clients", type: "ACTION" },
  { code: "clients.ecriture", nom: "Créer un client", module: "clients", type: "ACTION" },
  { code: "clients.modification", nom: "Modifier un client", module: "clients", type: "ACTION" },
  { code: "clients.suppression", nom: "Supprimer un client", module: "clients", type: "ACTION" },

  // --- Services ---
  { code: "services.lecture", nom: "Consulter les services", module: "services", type: "ACTION" },
  { code: "services.ecriture", nom: "Créer un service", module: "services", type: "ACTION" },
  { code: "services.modification", nom: "Modifier un service", module: "services", type: "ACTION" },
  { code: "services.suppression", nom: "Supprimer un service", module: "services", type: "ACTION" },

  // --- Lieux ---
  { code: "lieux.lecture", nom: "Consulter les lieux", module: "lieux", type: "ACTION" },
  { code: "lieux.ecriture", nom: "Créer un lieu", module: "lieux", type: "ACTION" },
  { code: "lieux.modification", nom: "Modifier un lieu", module: "lieux", type: "ACTION" },
  { code: "lieux.suppression", nom: "Supprimer un lieu", module: "lieux", type: "ACTION" },

  // --- Vidéos ---
  { code: "videos.lecture", nom: "Consulter les vidéos", module: "videos", type: "ACTION" },
  { code: "videos.ecriture", nom: "Téléverser des vidéos", module: "videos", type: "ACTION" },
  { code: "videos.analyse", nom: "Lancer ou consulter l'analyse IA de vidéo", module: "videos", type: "ACTION" },
  { code: "videos.suppression", nom: "Supprimer une vidéo", module: "videos", type: "ACTION" },

  // --- Photos terrain & Rapports journaliers ---
  { code: "photos_terrain.lecture", nom: "Consulter les photos terrain", module: "photos_terrain", type: "ACTION" },
  { code: "photos_terrain.ecriture", nom: "Envoyer des photos terrain", module: "photos_terrain", type: "ACTION" },
  { code: "photos_terrain.modification", nom: "Modifier / supprimer des photos terrain", module: "photos_terrain", type: "ACTION" },
  { code: "photos_terrain.rapports", nom: "Générer / exporter les rapports photos", module: "photos_terrain", type: "ACTION" },
  { code: "rapports_journaliers.lecture", nom: "Consulter les rapports journaliers", module: "photos_terrain", type: "ACTION" },
  { code: "rapports_journaliers.ecriture", nom: "Saisir un rapport journalier", module: "photos_terrain", type: "ACTION" },
  { code: "rapports_journaliers.modification", nom: "Modifier un rapport journalier", module: "photos_terrain", type: "ACTION" },
  { code: "rapports_journaliers.rapports", nom: "Générer les synthèses journalières", module: "photos_terrain", type: "ACTION" },

  // --- Capture photo (boîte de réception traitée ensuite par un humain ou l'agent IA) ---
  { code: "captures.lecture", nom: "Consulter les photos capturées", module: "captures", type: "ACTION" },
  { code: "captures.ecriture", nom: "Prendre des photos depuis l'écran Capture", module: "captures", type: "ACTION" },
  { code: "captures.traitement", nom: "Traiter les photos capturées (ranger ou rejeter)", module: "captures", type: "ACTION" },

  // --- Paiements ---
  // Chaque action qui fait sortir de l'argent ou qui modifie une pièce comptable a son propre droit,
  // pour pouvoir séparer qui prépare, qui paie et qui justifie (ex. un assistant qui saisit les
  // factures sans pouvoir marquer quoi que ce soit comme payé).
  { code: "paiements.lecture", nom: "Consulter les paiements", module: "paiements", type: "ACTION" },
  { code: "paiements.export", nom: "Exporter les paiements (Excel)", module: "paiements", type: "ACTION" },
  { code: "paiements.creation", nom: "Créer un paiement tiers", module: "paiements", type: "ACTION" },
  { code: "paiements.ecriture", nom: "Enregistrer un versement / marquer un paiement comme payé", description: "Paiements prestataires (versement unitaire) et paiements superviseurs", module: "paiements", type: "ACTION" },
  { code: "paiements.suppression", nom: "Annuler un paiement en attente", module: "paiements", type: "ACTION" },
  { code: "paiements.lots_export", nom: "Préparer et exporter un paiement groupé", module: "paiements", type: "ACTION" },
  { code: "paiements.lots_validation", nom: "Marquer payé ou annuler un paiement groupé", module: "paiements", type: "ACTION" },
  { code: "factures.lecture", nom: "Consulter les factures et leurs paiements liés", module: "paiements", type: "ACTION" },
  { code: "factures.ecriture", nom: "Ajouter une facture / l'associer à des paiements", module: "paiements", type: "ACTION" },
  { code: "factures.suppression", nom: "Supprimer une facture", module: "paiements", type: "ACTION" },
  { code: "configurations_paiement.lecture", nom: "Consulter les configurations de paiement", module: "paiements", type: "ACTION" },
  { code: "configurations_paiement.ecriture", nom: "Modifier les configurations de paiement", module: "paiements", type: "ACTION", is_sensitive: true },

  // --- Désinstallation ---
  { code: "desinstallation.lecture", nom: "Consulter les désinstallations", module: "desinstallation", type: "ACTION" },
  { code: "desinstallation.ecriture", nom: "Enregistrer une désinstallation", module: "desinstallation", type: "ACTION" },

  // --- Appels ---
  { code: "appels.lecture", nom: "Consulter le journal d'appels", module: "appels", type: "ACTION" },
  { code: "appels.ecriture", nom: "Enregistrer un appel", module: "appels", type: "ACTION" },

  // --- Dysfonctionnements & Incidents ---
  { code: "dysfonctionnements.lecture", nom: "Consulter les dysfonctionnements", module: "dysfonctionnements", type: "ACTION" },
  { code: "dysfonctionnements.ecriture", nom: "Signaler un dysfonctionnement", module: "dysfonctionnements", type: "ACTION" },
  { code: "dysfonctionnements.validation", nom: "Traiter / Valider un dysfonctionnement", module: "dysfonctionnements", type: "ACTION" },
  { code: "incidents.lecture", nom: "Consulter les incidents prestataire", module: "dysfonctionnements", type: "ACTION" },
  { code: "incidents.ecriture", nom: "Déclarer un incident", module: "dysfonctionnements", type: "ACTION" },
  { code: "incidents.modification", nom: "Modifier / résoudre un incident", module: "dysfonctionnements", type: "ACTION" },

  // --- Documentation ---
  { code: "documentation.lecture", nom: "Consulter la documentation", module: "documentation", type: "ACTION" },
  { code: "documentation.ecriture", nom: "Créer ou modifier la documentation", module: "documentation", type: "ACTION" },

  // --- Statistiques ---
  { code: "statistiques.lecture", nom: "Consulter les statistiques et rapports globaux", module: "statistiques", type: "ACTION" },

  // --- Administration & Sécurité (sensibles) ---
  { code: "utilisateurs.lecture", nom: "Consulter la liste des utilisateurs", module: "administration", type: "ACTION", is_sensitive: true },
  { code: "utilisateurs.ecriture", nom: "Créer / modifier des utilisateurs", module: "administration", type: "ACTION", is_sensitive: true },
  { code: "roles.lecture", nom: "Consulter les rôles et permissions", module: "administration", type: "ACTION", is_sensitive: true },
  { code: "roles.ecriture", nom: "Créer, modifier, désactiver ou dupliquer des rôles", module: "administration", type: "ACTION", is_sensitive: true },
  { code: "api_keys.lecture", nom: "Consulter les clés API des services tiers", module: "administration", type: "ACTION", is_sensitive: true },
  { code: "api_keys.ecriture", nom: "Générer, révoquer ou gérer les clés API", module: "administration", type: "ACTION", is_sensitive: true },
  { code: "parametres.acces", nom: "Accéder aux paramètres généraux du système", module: "administration", type: "ACTION", is_sensitive: true },
];

// Profils métier (valeurs de l'enum UserType) qu'un rôle personnalisé peut porter : jamais ADMIN,
// qui donnerait les pleins droits aux routes qui testent encore type_user === "ADMIN".
export const PROFILS_ATTRIBUABLES = [
  { code: "SUPERVISEUR_CAMPAGNE", nom: "Superviseur de campagne" },
  { code: "CONTROLEUR", nom: "Contrôleur" },
  { code: "OPERATIONNEL", nom: "Opérationnel" },
  { code: "EQUIPE", nom: "Équipe terrain" },
  { code: "COMPTABLE", nom: "Comptable" },
] as const;

export type ProfilAttribuable = (typeof PROFILS_ATTRIBUABLES)[number]["code"];

export function estProfilAttribuable(valeur: unknown): valeur is ProfilAttribuable {
  return PROFILS_ATTRIBUABLES.some((p) => p.code === valeur);
}

export const SENSITIVE_PERMISSION_CODES =PERMISSIONS_CATALOG.filter((p) => p.is_sensitive).map((p) => p.code);

const ALL_PERMISSION_CODES = PERMISSIONS_CATALOG.map((p) => p.code);

/**
 * Valide une liste de permissions à attribuer à un rôle autre qu'ADMIN ou à une clé API :
 * codes connus du catalogue uniquement, jamais de permission sensible (réservées au rôle ADMIN).
 */
export function validerPermissionsAttribuables(
  codes: unknown
): { ok: true; codes: string[] } | { ok: false; error: string } {
  if (!Array.isArray(codes) || codes.some((c) => typeof c !== "string")) {
    return { ok: false, error: "Le champ permissions doit être une liste de codes" };
  }
  const inconnues = codes.filter((c) => !ALL_PERMISSION_CODES.includes(c));
  if (inconnues.length > 0) {
    return { ok: false, error: `Permissions inconnues : ${inconnues.join(", ")}` };
  }
  const sensibles = codes.filter((c) => SENSITIVE_PERMISSION_CODES.includes(c));
  if (sensibles.length > 0) {
    return {
      ok: false,
      error: `Permissions réservées au rôle Administrateur : ${sensibles.join(", ")}`,
    };
  }
  return { ok: true, codes: Array.from(new Set(codes as string[])) };
}

export const DEFAULT_ROLES: DefaultRoleDefinition[] = [
  {
    code: "ADMIN",
    nom: "Administrateur",
    description: "Accès complet et sans restriction à l'ensemble du système, aux utilisateurs, aux rôles et aux clés API.",
    is_system: true,
    restreindre_campagnes: false,
    permissions: ALL_PERMISSION_CODES,
  },
  {
    code: "SUPERVISEUR_CAMPAGNE",
    nom: "Superviseur de campagne",
    description: "Gère ses propres campagnes assignées, supervise les prestataires et le suivi terrain.",
    is_system: true,
    restreindre_campagnes: true, // Profil métier: ne voit que ses propres campagnes
    permissions: [
      "page.dashboard",
      "page.campagnes",
      "page.services",
      "page.lieux",
      "page.videos",
      "page.prestataires",
      "page.desinstallation",
      "page.appels",
      "page.dysfonctionnements",
      "page.documentation",
      "page.photos_terrain",
      "page.capture",
      "captures.lecture",
      "captures.ecriture",
      "clients.lecture",
      "campagnes.lecture",
      "campagnes.modification",
      "campagnes.renouvellement",
      "materiels_cases.lecture",
      "materiels_cases.ecriture",
      "prestataires.lecture",
      "prestataires.ecriture",
      "prestataires.modification",
      "prestataires.export",
      "incidents.lecture",
      "incidents.ecriture",
      "incidents.modification",
      "services.lecture",
      "lieux.lecture",
      "videos.lecture",
      "videos.analyse",
      "desinstallation.lecture",
      "desinstallation.ecriture",
      "appels.lecture",
      "appels.ecriture",
      "dysfonctionnements.lecture",
      "dysfonctionnements.ecriture",
      "dysfonctionnements.validation",
      "documentation.lecture",
      "documentation.ecriture",
      "photos_terrain.lecture",
      "photos_terrain.rapports",
      "rapports_journaliers.lecture",
      "rapports_journaliers.rapports",
      "statistiques.lecture",
    ],
  },
  {
    code: "CONTROLEUR",
    nom: "Contrôleur",
    description: "Contrôle les opérations sur le terrain, valide les anomalies et consulte les campagnes.",
    is_system: true,
    restreindre_campagnes: false,
    permissions: [
      "page.dashboard",
      "page.clients",
      "page.campagnes",
      "page.services",
      "page.lieux",
      "page.videos",
      "page.prestataires",
      "page.desinstallation",
      "page.appels",
      "page.dysfonctionnements",
      "page.documentation",
      "page.photos_terrain",
      "clients.lecture",
      "services.lecture",
      "campagnes.lecture",
      "materiels_cases.lecture",
      "prestataires.lecture",
      "prestataires.export",
      "incidents.lecture",
      "incidents.ecriture",
      "lieux.lecture",
      "videos.lecture",
      "desinstallation.lecture",
      "desinstallation.ecriture",
      "appels.lecture",
      "appels.ecriture",
      "dysfonctionnements.lecture",
      "dysfonctionnements.ecriture",
      "dysfonctionnements.validation",
      "documentation.lecture",
      "photos_terrain.lecture",
      "photos_terrain.rapports",
      "rapports_journaliers.lecture",
      "rapports_journaliers.rapports",
      "statistiques.lecture",
    ],
  },
  {
    code: "OPERATIONNEL",
    nom: "Opérationnel",
    description: "Intervient sur les opérations, les appels, le matériel et les désinstallations.",
    is_system: true,
    restreindre_campagnes: false,
    permissions: [
      "page.dashboard",
      "page.campagnes",
      "page.services",
      "page.lieux",
      "page.prestataires",
      "page.desinstallation",
      "page.appels",
      "page.dysfonctionnements",
      "page.documentation",
      "campagnes.lecture",
      "materiels_cases.lecture",
      "services.lecture",
      "lieux.lecture",
      "prestataires.lecture",
      "incidents.lecture",
      "incidents.ecriture",
      "desinstallation.lecture",
      "desinstallation.ecriture",
      "appels.lecture",
      "appels.ecriture",
      "dysfonctionnements.lecture",
      "dysfonctionnements.ecriture",
      "documentation.lecture",
    ],
  },
  {
    code: "EQUIPE",
    nom: "Équipe terrain",
    description: "Agent sur le terrain : prise de photos, rapports journaliers, consultations ciblées.",
    is_system: true,
    restreindre_campagnes: false,
    permissions: [
      "page.dashboard",
      "page.campagnes",
      "page.prestataires",
      "page.videos",
      "page.appels",
      "page.dysfonctionnements",
      "page.documentation",
      "page.photos_terrain",
      "campagnes.lecture",
      "materiels_cases.lecture",
      "prestataires.lecture",
      "incidents.lecture",
      "incidents.ecriture",
      "lieux.lecture",
      "videos.lecture",
      "videos.ecriture",
      "appels.lecture",
      "appels.ecriture",
      "dysfonctionnements.lecture",
      "dysfonctionnements.ecriture",
      "documentation.lecture",
      "photos_terrain.lecture",
      "photos_terrain.ecriture",
      "photos_terrain.modification",
      "photos_terrain.rapports",
      "rapports_journaliers.lecture",
      "rapports_journaliers.ecriture",
      "rapports_journaliers.modification",
      "rapports_journaliers.rapports",
    ],
  },
  {
    code: "COMPTABLE",
    nom: "Comptable",
    description: "Gestion des finances : paiements des prestataires, export des comptes MoMo.",
    is_system: true,
    restreindre_campagnes: false,
    permissions: [
      "page.dashboard",
      "page.campagnes",
      "page.prestataires",
      "page.paiements",
      "campagnes.lecture",
      "materiels_cases.lecture",
      "prestataires.lecture",
      "prestataires.export",
      "prestataires.export_momo",
      "incidents.lecture",
      "paiements.lecture",
      "paiements.export",
      "paiements.creation",
      "paiements.ecriture",
      "paiements.lots_export",
      "paiements.lots_validation",
      "factures.lecture",
      "factures.ecriture",
    ],
  },
];

