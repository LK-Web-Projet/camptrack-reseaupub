/**
 * Données de démonstration réalistes (Cotonou / Bénin, FCFA) pour tester la plateforme autour
 * d'aujourd'hui : campagnes en cours, planifiées, terminées, renouvellement, changement de
 * superviseur, paiements en attente / payés, vérifications matérielles, rapports journaliers,
 * appels, incidents, comptes de test pour chaque rôle.
 *
 *   npx tsx scripts/seed-demo.ts          → ajoute les données (refuse si elles existent déjà)
 *   npx tsx scripts/seed-demo-nettoyage.ts → les supprime toutes
 *
 * Tout ce qui est créé est repérable : e-mails en @demo.camptrack.bj (utilisateurs, clients),
 * id_verification « DEMO-… » (prestataires). Les données existantes ne sont pas modifiées, sauf
 * l'ajout des configurations de paiement manquantes (jamais d'écrasement).
 */
import {
  PrismaClient,
  type AffectationStatus,
  type CampagneStatus,
  type ClientType,
  type EtatMateriel,
  type StatutPaiement,
  type UserType,
} from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
export const DOMAINE_DEMO = "demo.camptrack.bj";
export const PREFIXE_VERIF = "DEMO-";
const MOT_DE_PASSE = "Demo@2026";

// ── Hasard reproductible ────────────────────────────────────────────────────────────────────
let graine = 20261119;
const alea = () => {
  graine = (graine * 1664525 + 1013904223) % 4294967296;
  return graine / 4294967296;
};
const entre = (min: number, max: number) => Math.floor(alea() * (max - min + 1)) + min;
const choisir = <T,>(t: readonly T[]): T => t[Math.floor(alea() * t.length)];
const melanger = <T,>(t: T[]): T[] => {
  const c = [...t];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(alea() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
};

// Dates à minuit heure du Bénin (UTC+1)
const jour = (iso: string) => new Date(`${iso}T00:00:00+01:00`);
const plusJours = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);
const AUJOURDHUI = jour("2026-11-19");
// Heures des rapports journaliers : l'heure UTC porte l'heure saisie (lib/utils/plageHoraire)
const heure = (d: Date, h: number, m = 0) => {
  const x = new Date(d);
  x.setUTCHours(h, m, 0, 0);
  return x;
};

// ── Référentiels ────────────────────────────────────────────────────────────────────────────
const NOMS = [
  "AHOUANSOU", "HOUNKPATIN", "DOSSOU", "AGBOSSOU", "KPADONOU", "ZINSOU", "GBAGUIDI", "HOUNSOU", "ADJOVI",
  "TOSSOU", "AKPLOGAN", "DEGBEY", "AMOUSSOU", "FADONOUGBO", "KOUTON", "ADANDE", "BOCOVO", "HOUESSOU",
  "VODOUNON", "SOSSOU", "AGOSSOU", "HOUNNOU", "LOKOSSOU", "DJOSSOU", "AZONHIHO", "SALAMI", "BIO",
  "OROU", "TCHOBO", "ASSOGBA", "AVOCE", "GANDONOU", "HOUNGBEDJI", "KIKI", "MEDEGAN", "QUENUM",
  "SODJINOU", "TOKPANOU", "YEHOUENOU", "ZOUNON", "ADEKAMBI", "BADA", "CODJIA", "DANSOU", "EDAH",
];
const PRENOMS_H = [
  "Koffi", "Comlan", "Kossi", "Rodrigue", "Fiacre", "Gildas", "Armel", "Romuald", "Sylvain", "Aurel",
  "Brice", "Ghislain", "Sèna", "Mawulé", "Arnaud", "Hervé", "Patrice", "Ulrich", "Wilfried", "Eric",
  "Jonas", "Landry", "Médard", "Nestor", "Olivier", "Prosper", "Rachidi", "Serge", "Thierry", "Yannick",
];
const PRENOMS_F = ["Prudence", "Inès", "Nadège", "Fifamè", "Sêdo", "Mahougnon", "Bénédicte", "Carine", "Grâce", "Pélagie", "Rosine", "Sandrine"];
const MARQUES_TRICYCLE = ["Haojue", "TVS King", "Bajaj RE", "Lifan", "Dayun"];
const COULEURS = ["Jaune", "Rouge", "Bleu", "Vert", "Blanc", "Noir"];
const MOTIFS_APPEL = [
  "Rappel horaire de passage", "Vérification présence sur l'itinéraire", "Signalement affiche décollée",
  "Confirmation paiement MoMo", "Retard au point de départ", "Remplacement du panneau", "Désinstallation programmée",
];

const telephone = () => `01${choisir(["90", "91", "94", "95", "96", "97", "61", "62", "66", "67"])}${String(entre(0, 999999)).padStart(6, "0")}`;
const plaque = () => `${choisir(["AB", "AC", "AD", "BA", "BB"])} ${entre(1000, 9999)} RB`;

async function main() {
  const deja = await prisma.user.count({ where: { email: { endsWith: `@${DOMAINE_DEMO}` } } });
  if (deja > 0) {
    console.error("Les données de démonstration existent déjà. Lancer d'abord : npx tsx scripts/seed-demo-nettoyage.ts");
    process.exit(1);
  }

  // ── Services existants ────────────────────────────────────────────────────────────────────
  const services = await prisma.service.findMany({ select: { id_service: true, nom: true } });
  const svc = (motif: RegExp) => {
    const s = services.find((x) => motif.test(x.nom));
    if (!s) throw new Error(`Service introuvable : ${motif}`);
    return s.id_service;
  };
  const S = {
    tricycle: svc(/tricycle/i),
    velo: svc(/^velos publicitaires$/i),
    flyers: svc(/flyers/i),
    moving: svc(/moving/i),
    minibus: svc(/mini bus/i),
    vtc: svc(/vtc/i),
    sac: svc(/sac holo/i),
  };

  // Configurations de paiement manquantes (aucune écrasée)
  const CONFIGS: [string, ClientType, number, number, number][] = [
    [S.tricycle, "EXTERNE", 5000, 2000, 2000], [S.tricycle, "INTERNE", 2000, 1000, 1000],
    [S.velo, "EXTERNE", 2500, 1000, 0], [S.velo, "INTERNE", 1500, 500, 0],
    [S.flyers, "EXTERNE", 3000, 0, 0], [S.flyers, "INTERNE", 2000, 0, 0],
    [S.moving, "EXTERNE", 4000, 1500, 0], [S.moving, "INTERNE", 2500, 1000, 0],
    [S.minibus, "EXTERNE", 15000, 5000, 5000], [S.minibus, "INTERNE", 10000, 3000, 3000],
    [S.vtc, "EXTERNE", 10000, 3000, 3000], [S.vtc, "INTERNE", 7000, 2000, 2000],
    [S.sac, "EXTERNE", 3500, 1000, 0], [S.sac, "INTERNE", 2000, 500, 0],
  ];
  let configsAjoutees = 0;
  for (const [id_service, type_client, montant_base, montant_penalite, montant_desinstallation] of CONFIGS) {
    const existe = await prisma.configurationPaiement.findUnique({ where: { id_service_type_client: { id_service, type_client } } });
    if (!existe) {
      await prisma.configurationPaiement.create({ data: { id_service, type_client, montant_base, montant_penalite, montant_desinstallation } });
      configsAjoutees++;
    }
  }
  const configs = await prisma.configurationPaiement.findMany();
  const tarif = (id_service: string, type: ClientType) =>
    configs.find((c) => c.id_service === id_service && c.type_client === type) ?? { montant_base: 3000, montant_penalite: 1000 };

  // ── Utilisateurs de test (un par rôle) ────────────────────────────────────────────────────
  const roles = await prisma.role.findMany({ select: { id_role: true, code: true } });
  const roleId = (code: string) => roles.find((r) => r.code === code)?.id_role ?? null;
  const hash = await bcrypt.hash(MOT_DE_PASSE, 10);
  const USERS: [string, string, string, UserType][] = [
    ["DOSSOU", "Awa", "sup.awa", "SUPERVISEUR_CAMPAGNE"],
    ["HOUNKPATIN", "Koffi", "sup.koffi", "SUPERVISEUR_CAMPAGNE"],
    ["AGBOSSOU", "Nadège", "sup.nadege", "SUPERVISEUR_CAMPAGNE"],
    ["ZINSOU", "Patrice", "sup.patrice", "SUPERVISEUR_CAMPAGNE"],
    ["GBAGUIDI", "Sylvain", "controleur", "CONTROLEUR"],
    ["TOSSOU", "Carine", "operationnel", "OPERATIONNEL"],
    ["KPADONOU", "Brice", "equipe", "EQUIPE"],
    ["ADJOVI", "Rosine", "comptable", "COMPTABLE"],
  ];
  const u: Record<string, string> = {};
  for (const [nom, prenom, login, type] of USERS) {
    const cree = await prisma.user.create({
      data: {
        nom, prenom, type_user: type, email: `${login}@${DOMAINE_DEMO}`, nom_utilisateur: `demo.${login}`,
        password: hash, contact: telephone(), role_id: roleId(type),
      },
    });
    u[login] = cree.id_user;
  }
  const admin = await prisma.user.findFirst({ where: { type_user: "ADMIN", is_active: true }, orderBy: { created_at: "asc" } });
  if (!admin) throw new Error("Aucun administrateur actif pour servir de gestionnaire");

  // ── Clients & lieux ───────────────────────────────────────────────────────────────────────
  const CLIENTS: [string, string, string, string, ClientType][] = [
    ["Atlantique Télécom Services", "Télécommunications", "HOUNSOU", "Directrice marketing", "EXTERNE"],
    ["Brasserie du Littoral", "Boissons", "AMOUSSOU", "Chef de produit", "EXTERNE"],
    ["Banque Populaire du Golfe", "Banque", "LOKOSSOU", "Responsable communication", "EXTERNE"],
    ["Pharmacie Les Cocotiers", "Santé", "MEDEGAN", "Pharmacienne titulaire", "EXTERNE"],
    ["Université Les Palmiers", "Enseignement supérieur", "QUENUM", "Chargé des admissions", "EXTERNE"],
    ["Supermarché Le Bon Choix", "Grande distribution", "BADA", "Gérant", "EXTERNE"],
    ["Assurances Soleil Bénin", "Assurance", "CODJIA", "Responsable agences", "EXTERNE"],
    ["RESEAUPUB Événementiel", "Communication", "EDAH", "Chef de projet", "INTERNE"],
  ];
  const cl: Record<string, { id: string; type: ClientType }> = {};
  for (const [entreprise, domaine, nom, fonction, type] of CLIENTS) {
    const slug = entreprise.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "").slice(0, 18);
    const c = await prisma.client.create({
      data: {
        entreprise, domaine_entreprise: domaine, nom, prenom: choisir([...PRENOMS_H, ...PRENOMS_F]),
        fonction_contact: fonction, contact: telephone(), mail: `contact.${slug}@${DOMAINE_DEMO}`,
        adresse: `${choisir(["Ganhi", "Haie Vive", "Cadjèhoun", "Akpakpa", "Fidjrossè"])}, Cotonou`, type_client: type,
      },
    });
    cl[entreprise] = { id: c.id_client, type };
  }
  const LIEUX: [string, string, string][] = [
    ["Carrefour Étoile Rouge", "Cotonou", "Carrefour"], ["Marché Dantokpa", "Cotonou", "Marché"],
    ["Ganhi", "Cotonou", "Quartier d'affaires"], ["Haie Vive", "Cotonou", "Quartier"],
    ["Carrefour Godomey", "Abomey-Calavi", "Carrefour"], ["Campus d'Abomey-Calavi", "Abomey-Calavi", "Université"],
    ["Place Jean Bayol", "Porto-Novo", "Place"], ["Route des Pêches", "Ouidah", "Axe"],
  ];
  const li: Record<string, string> = {};
  for (const [nom, ville, type] of LIEUX) {
    li[nom] = (await prisma.lieu.create({ data: { nom, ville, type } })).id_lieu;
  }

  // ── Prestataires ──────────────────────────────────────────────────────────────────────────
  let nVerif = 0;
  const nomsUtilises = new Set<string>();
  const nouveauNom = (feminin = false) => {
    for (;;) {
      const n = choisir(NOMS);
      const p = choisir(feminin ? PRENOMS_F : PRENOMS_H);
      if (!nomsUtilises.has(`${n} ${p}`)) {
        nomsUtilises.add(`${n} ${p}`);
        return { nom: n, prenom: p };
      }
    }
  };
  const creerPrestataires = async (id_service: string, nombre: number, vehicule: "tricycle" | "bus" | "vtc" | null, femmes = 0.15) => {
    const ids: string[] = [];
    for (let i = 0; i < nombre; i++) {
      const { nom, prenom } = nouveauNom(alea() < femmes);
      const tel = telephone();
      const p = await prisma.prestataire.create({
        data: {
          id_service, nom, prenom, contact: tel,
          id_verification: `${PREFIXE_VERIF}${String(++nVerif).padStart(4, "0")}`,
          nom_compte_momo: `${prenom} ${nom}`, numero_momo: alea() < 0.85 ? tel : telephone(),
          contrat_valide: alea() < 0.9, score: Math.round((3 + alea() * 2) * 10) / 10,
          ...(vehicule
            ? {
                plaque: plaque(), couleur: choisir(COULEURS), etat_vehicule: entre(2, 5),
                marque: vehicule === "tricycle" ? choisir(MARQUES_TRICYCLE) : vehicule === "bus" ? choisir(["Toyota", "Nissan", "Mercedes"]) : choisir(["Toyota", "Hyundai", "Kia"]),
                modele: vehicule === "tricycle" ? "Cargo" : vehicule === "bus" ? choisir(["Hiace", "Urvan", "Sprinter"]) : choisir(["Corolla", "Accent", "Rio"]),
                type_panneau: vehicule === "tricycle" ? choisir(["PETIT", "GRAND"] as const) : "GRAND",
                equipe_gps: alea() < 0.6,
              }
            : {}),
        },
      });
      ids.push(p.id_prestataire);
    }
    return ids;
  };
  const P = {
    tricycle: await creerPrestataires(S.tricycle, 75, "tricycle", 0.03),
    velo: await creerPrestataires(S.velo, 26, null, 0.1),
    flyers: await creerPrestataires(S.flyers, 18, null, 0.5),
    moving: await creerPrestataires(S.moving, 10, null, 0.2),
    minibus: await creerPrestataires(S.minibus, 6, "bus", 0),
    vtc: await creerPrestataires(S.vtc, 6, "vtc", 0.1),
    sac: await creerPrestataires(S.sac, 10, null, 0.4),
  };

  // ── Campagnes ─────────────────────────────────────────────────────────────────────────────
  const derniere = await prisma.campagne.findMany({
    where: { numero_campagne: { startsWith: "RP-CAMP-2026-" }, id_campagne_parent: null },
    select: { numero_campagne: true },
  });
  let indexNumero = derniere.reduce((m, c) => Math.max(m, parseInt(c.numero_campagne!.slice(13, 17), 10) || 0), 0);
  const photos = [
    "fc25c321-4402-45f0-b6d4-4620137ccd64.jpeg", "48cd1d44-f4ed-4b0a-83b0-44226e7809ce.jpeg", "80ef775a-e5d3-4395-bb51-51da59e34bd3.jpeg",
    "0b2d77ca-12ed-4168-add5-035a2c57e6c5.jpeg", "1b5526d2-0336-4879-9390-7d81b259c047.jpeg", "1d65589e-599f-4cf4-a322-d9afb5bf2033.jpeg",
    "2e12030e-0ae2-4b81-8962-4e224d45f02b.jpeg", "37d32aec-bc00-4db4-870a-1cbeff7301e6.jpeg", "75ae565a-e4c5-4913-b88f-23e1028431cd.jpeg",
    "762e8620-40a9-4a3d-93dd-bba0ac8a77d6.jpeg", "7938892f-62e4-47d2-ac49-6011ab0b20b9.jpeg", "86841ce2-c720-4df2-92cb-43bc3f5cd7aa.jpeg",
  ].map((f) => `/uploads/campagnes/${f}`);

  interface DefCampagne {
    cle: string; nom: string; client: string; lieu: string; service: string; debut: string; fin: string;
    statut: CampagneStatus; superviseur?: string | null; prestataires: string[]; quantite?: number;
    parent?: string; description: string; objectif: string; changementSup?: { ancien: string; le: string };
  }
  const tri = melanger(P.tricycle);
  const DEFS: DefCampagne[] = [
    { cle: "5g", nom: "Lancement Pack Internet 5G", client: "Atlantique Télécom Services", lieu: "Ganhi", service: S.tricycle, debut: "2026-11-10", fin: "2026-12-10", statut: "EN_COURS", superviseur: u["sup.awa"], prestataires: tri.slice(0, 22), description: "Tricycles brandés 5G sur les grands axes de Cotonou.", objectif: "Faire connaître l'offre 5G avant les fêtes." },
    { cle: "noel", nom: "Promo Fin d'année", client: "Supermarché Le Bon Choix", lieu: "Marché Dantokpa", service: S.tricycle, debut: "2026-11-01", fin: "2026-11-30", statut: "EN_COURS", superviseur: u["sup.koffi"], prestataires: tri.slice(22, 36), changementSup: { ancien: u["sup.nadege"], le: "2026-11-14" }, description: "Circuit marchés et carrefours. Superviseur changé le 14/11.", objectif: "Augmenter la fréquentation en novembre." },
    { cle: "rentree", nom: "Inscriptions Rentrée 2027", client: "Université Les Palmiers", lieu: "Campus d'Abomey-Calavi", service: S.tricycle, debut: "2026-12-01", fin: "2026-12-31", statut: "PLANIFIEE", superviseur: u["sup.awa"], prestataires: tri.slice(36, 46), description: "Campagne d'inscriptions autour des campus.", objectif: "500 pré-inscriptions." },
    { cle: "tabaski", nom: "Campagne Épargne Tabaski", client: "Banque Populaire du Golfe", lieu: "Carrefour Étoile Rouge", service: S.tricycle, debut: "2026-10-01", fin: "2026-10-31", statut: "TERMINEE", superviseur: u["sup.patrice"], prestataires: tri.slice(46, 66), description: "Promotion du compte épargne.", objectif: "Ouverture de comptes." },
    { cle: "tabaski-r1", parent: "tabaski", nom: "Campagne Épargne Tabaski (Renouvellement 1)", client: "Banque Populaire du Golfe", lieu: "Carrefour Étoile Rouge", service: S.tricycle, debut: "2026-11-01", fin: "2026-11-30", statut: "EN_COURS", superviseur: u["sup.patrice"], prestataires: tri.slice(46, 58), description: "Prolongation d'un mois avec 12 tricycles.", objectif: "Ouverture de comptes." },
    { cle: "sans-sup", nom: "Opération Assurance Moto", client: "Assurances Soleil Bénin", lieu: "Carrefour Godomey", service: S.tricycle, debut: "2026-11-17", fin: "2026-12-17", statut: "EN_COURS", superviseur: null, prestataires: tri.slice(66, 75), description: "Pas encore de superviseur affecté.", objectif: "Souscriptions assurance moto." },
    { cle: "velo", nom: "Bière Fraîche Tour", client: "Brasserie du Littoral", lieu: "Haie Vive", service: S.velo, debut: "2026-11-15", fin: "2026-11-24", statut: "EN_COURS", superviseur: u["sup.awa"], prestataires: P.velo.slice(0, 12), quantite: 12, description: "Vélos publicitaires dans les zones de maquis.", objectif: "Notoriété du nouveau format 33 cl." },
    { cle: "flyers", nom: "Distribution Semaine du Diabète", client: "Pharmacie Les Cocotiers", lieu: "Ganhi", service: S.flyers, debut: "2026-11-18", fin: "2026-11-20", statut: "EN_COURS", superviseur: u["sup.patrice"], prestataires: P.flyers.slice(0, 8), quantite: 5000, description: "Distribution de flyers de dépistage gratuit.", objectif: "5 000 flyers distribués." },
    { cle: "moving", nom: "Moving board Haie Vive", client: "Atlantique Télécom Services", lieu: "Haie Vive", service: S.moving, debut: "2026-11-25", fin: "2026-11-27", statut: "PLANIFIEE", superviseur: u["sup.koffi"], prestataires: P.moving.slice(0, 6), quantite: 6, description: "Hommes-sandwichs aux abords des boutiques.", objectif: "Trafic en boutique." },
    { cle: "velo-1aout", nom: "Vélos Fête de l'Indépendance", client: "Brasserie du Littoral", lieu: "Route des Pêches", service: S.velo, debut: "2026-07-28", fin: "2026-08-02", statut: "TERMINEE", superviseur: u["sup.nadege"], prestataires: P.velo.slice(12, 22), quantite: 10, description: "Animation du 1er août.", objectif: "Présence sur les festivités." },
    { cle: "bus", nom: "Caravane Bancaire", client: "Banque Populaire du Golfe", lieu: "Place Jean Bayol", service: S.minibus, debut: "2026-11-05", fin: "2026-12-05", statut: "EN_COURS", superviseur: u["sup.koffi"], prestataires: P.minibus.slice(0, 5), description: "Minibus habillés entre Cotonou et Porto-Novo.", objectif: "Ouverture d'agences." },
    { cle: "vtc", nom: "VTC Assurance Auto", client: "Assurances Soleil Bénin", lieu: "Ganhi", service: S.vtc, debut: "2026-12-01", fin: "2026-12-31", statut: "PLANIFIEE", superviseur: u["sup.nadege"], prestataires: P.vtc.slice(0, 4), description: "Affichage arrière sur VTC.", objectif: "Leads assurance auto." },
    { cle: "sac", nom: "Sacs holographiques Salon", client: "RESEAUPUB Événementiel", lieu: "Ganhi", service: S.sac, debut: "2026-10-15", fin: "2026-10-20", statut: "TERMINEE", superviseur: u["sup.awa"], prestataires: P.sac.slice(0, 8), quantite: 8, description: "Salon de l'entrepreneuriat.", objectif: "Visibilité interne." },
    { cle: "salon", nom: "Flyers Salon de l'Auto", client: "Assurances Soleil Bénin", lieu: "Ganhi", service: S.flyers, debut: "2026-12-05", fin: "2026-12-07", statut: "PLANIFIEE", superviseur: u["sup.patrice"], prestataires: [], quantite: 10000, description: "Prestataires à affecter.", objectif: "10 000 flyers." },
    { cle: "annulee", nom: "Lancement Jus Ananas (annulée)", client: "Brasserie du Littoral", lieu: "Marché Dantokpa", service: S.velo, debut: "2026-11-08", fin: "2026-11-12", statut: "ANNULEE", superviseur: u["sup.nadege"], prestataires: [], quantite: 8, description: "Annulée par le client.", objectif: "—" },
  ];

  const camp: Record<string, string> = {};
  const numeros: Record<string, string> = {};
  let nbAffectations = 0, nbPaiements = 0, nbTransactions = 0;
  for (const d of DEFS) {
    const parentNumero = d.parent ? numeros[d.parent] : null;
    const numero = parentNumero ? `${parentNumero}-R1` : `RP-CAMP-2026-${String(++indexNumero).padStart(4, "0")}`;
    const debut = jour(d.debut), fin = jour(d.fin);
    const c = await prisma.campagne.create({
      data: {
        nom_campagne: d.nom, description: d.description, objectif: d.objectif, numero_campagne: numero,
        id_client: cl[d.client].id, id_lieu: li[d.lieu], id_service: d.service, id_gestionnaire: admin.id_user,
        id_superviseur: d.superviseur ?? null, id_campagne_parent: d.parent ? camp[d.parent] : null,
        date_debut: debut, date_fin: fin, status: d.statut, type_campagne: alea() < 0.7 ? "MASSE" : "PROXIMITE",
        quantite_service: d.quantite ?? d.prestataires.length, nbr_prestataire: Math.max(d.prestataires.length, d.quantite && d.quantite < 50 ? d.quantite : 0),
        date_creation: plusJours(debut, -entre(5, 15)),
      },
    });
    camp[d.cle] = c.id_campagne;
    numeros[d.cle] = numero;

    // Paiement superviseur (avec historique si changement de superviseur)
    const tarifSup = 5000;
    const nbJours = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 86400000) + 1;
    if (d.changementSup) {
      const bascule = jour(d.changementSup.le);
      await prisma.paiementSuperviseur.create({ data: { id_campagne: c.id_campagne, id_superviseur: d.changementSup.ancien, tarif_journalier: tarifSup, nb_jours: nbJours(debut, plusJours(bascule, -1)), montant_total: tarifSup * nbJours(debut, plusJours(bascule, -1)), date_debut: debut, date_fin: plusJours(bascule, -1), statut: "PAYE", statut_paiement: true, date_paiement: plusJours(bascule, 1), description: "Réaffectation : jours effectués avant le changement" } });
      await prisma.paiementSuperviseur.create({ data: { id_campagne: c.id_campagne, id_superviseur: d.superviseur!, tarif_journalier: tarifSup, nb_jours: nbJours(bascule, fin), montant_total: tarifSup * nbJours(bascule, fin), date_debut: bascule, date_fin: fin } });
    } else if (d.superviseur && d.statut !== "ANNULEE") {
      const paye = d.statut === "TERMINEE";
      await prisma.paiementSuperviseur.create({ data: { id_campagne: c.id_campagne, id_superviseur: d.superviseur, tarif_journalier: tarifSup, nb_jours: nbJours(debut, fin), montant_total: tarifSup * nbJours(debut, fin), date_debut: debut, date_fin: fin, statut: paye ? "PAYE" : "EN_ATTENTE", statut_paiement: paye, date_paiement: paye ? plusJours(fin, 3) : null } });
    }

    // Affectations + paiements
    const conf = tarif(d.service, cl[d.client].type);
    for (const [i, id_prestataire] of d.prestataires.entries()) {
      const debutAff = plusJours(debut, d.statut === "PLANIFIEE" ? 0 : entre(0, 1));
      let statut: AffectationStatus = d.statut === "TERMINEE" ? "TERMINE" : "ACTIF";
      if (d.statut === "EN_COURS" && i === d.prestataires.length - 1 && d.prestataires.length > 6) statut = "ANNULE"; // un désistement
      if (d.statut === "EN_COURS" && i === 1 && d.prestataires.length > 10) statut = "INACTIF"; // un remplacement
      const avecPhoto = d.statut !== "PLANIFIEE" && statut !== "ANNULE" && alea() < (d.statut === "TERMINEE" ? 0.95 : 0.75);
      await prisma.prestataireCampagne.create({
        data: {
          id_campagne: c.id_campagne, id_prestataire, status: statut, date_creation: debutAff,
          date_fin: statut === "TERMINE" ? fin : statut === "INACTIF" ? plusJours(debutAff, 3) : null,
          image_affiche: avecPhoto ? choisir(photos) : null,
          date_desinstallation: d.statut === "TERMINEE" && !d.parent && alea() < 0.8 ? plusJours(fin, entre(1, 4)) : null,
        },
      });
      nbAffectations++;
      if (d.statut === "PLANIFIEE") continue;

      // Paiement d'installation (ou de renouvellement)
      const sanction = alea() < 0.12 ? conf.montant_penalite : 0;
      let statutP: StatutPaiement = "EN_ATTENTE";
      if (statut === "ANNULE") statutP = "ANNULE";
      else if (d.statut === "TERMINEE") statutP = alea() < 0.85 ? "PAYE" : "EN_ATTENTE";
      else if (d.statut === "EN_COURS") statutP = alea() < 0.15 ? "PARTIEL" : "EN_ATTENTE";
      const final = conf.montant_base - sanction;
      const pay = await prisma.paiementPrestataire.create({
        data: {
          id_campagne: c.id_campagne, id_prestataire, type: d.parent ? "RENOUVELLEMENT" : "INSTALLATION",
          paiement_base: conf.montant_base, sanction_montant: sanction, paiement_final: final, statut: statutP,
          statut_paiement: statutP === "PAYE", date_paiement: statutP === "PAYE" ? plusJours(fin, entre(2, 8)) : null,
          description: sanction ? "Pénalité : affiche abîmée constatée au contrôle" : null,
        },
      });
      nbPaiements++;
      if (statutP === "PAYE" || statutP === "PARTIEL") {
        await prisma.transaction.create({
          data: {
            id_paiement: pay.id_paiement, montant: statutP === "PAYE" ? final : Math.round(final / 2),
            moyen_paiement: choisir(["MOMO", "MOMO", "ESPECE"]), reference: `MP${entre(100000000, 999999999)}`,
            date_transaction: statutP === "PAYE" ? plusJours(fin, entre(2, 8)) : plusJours(AUJOURDHUI, -entre(1, 3)),
            created_by: u["comptable"],
          },
        });
        nbTransactions++;
      }
    }
  }

  // ── Vérifications matérielles (campagnes tricycle / vélo) ─────────────────────────────────
  const matos = await prisma.materiels_service.findMany({ where: { id_service: { in: [S.tricycle, S.velo] } } });
  let nbMateriels = 0;
  for (const cle of ["5g", "noel", "tabaski", "tabaski-r1", "velo", "velo-1aout"]) {
    const def = DEFS.find((x) => x.cle === cle)!;
    const options = matos.filter((m) => m.id_service === def.service);
    for (const id_prestataire of def.prestataires.slice(0, Math.ceil(def.prestataires.length * 0.6))) {
      const m = options.length ? choisir(options) : null;
      const etat: EtatMateriel = choisir(["BON", "BON", "BON", "MOYEN", "MAUVAIS"] as const);
      const penalite = etat === "MAUVAIS" ? (m?.montant_penalite || tarif(def.service, "EXTERNE").montant_penalite) : 0;
      await prisma.materielsCase.create({
        data: {
          id_campagne: camp[cle], id_prestataire, id_materiel_service: m?.id_materiel_service ?? null,
          nom_materiel: m?.nom_materiel ?? "Panneau", etat, montant_penalite: penalite, penalite_appliquer: penalite > 0,
          description: etat === "BON" ? "RAS au contrôle" : etat === "MOYEN" ? "Usure visible, à surveiller" : "Matériel endommagé, pénalité appliquée",
          date_creation: plusJours(jour(def.debut), entre(1, 6)),
        },
      });
      nbMateriels++;
    }
  }

  // ── Rapports journaliers (vélos, flyers, minibus) ─────────────────────────────────────────
  const ITINERAIRES = ["Haie Vive → Cadjèhoun → Fidjrossè", "Ganhi → Carrefour Étoile Rouge → Akpakpa", "Dantokpa → Zongo → Ganhi", "Godomey → Calavi Kpota → Campus"];
  let nbRapports = 0;
  const rapports: [string, string, string, number][] = [
    ["velo", "2026-11-15", "sup.awa", 4], ["flyers", "2026-11-18", "sup.patrice", 2], ["bus", "2026-11-10", "sup.koffi", 3], ["5g", "2026-11-12", "sup.awa", 3],
  ];
  for (const [cle, debut, auteur, n] of rapports) {
    for (let k = 0; k < n; k++) {
      const date = plusJours(jour(debut), k);
      if (date > AUJOURDHUI) break;
      const r = await prisma.rapports_journaliers.create({
        data: {
          id_campagne: camp[cle], id_auteur: u[auteur], date_rapport: date,
          heure_debut: heure(date, choisir([7, 8, 8, 9]), choisir([0, 30])), heure_fin: heure(date, choisir([16, 17, 18]), choisir([0, 30])),
          itineraire: choisir(ITINERAIRES),
          commentaire: choisir(["Bonne affluence en fin de journée.", "Pluie vers 15h, reprise à 16h.", "Équipe complète, aucun incident.", "Forte curiosité du public, beaucoup de questions."]),
        },
      });
      await prisma.rapport_journalier_arrets.create({ data: { id_rapport_journalier: r.id_rapport_journalier, ordre: 0, lieu_nom: choisir(LIEUX).at(0)!, urls: [choisir(photos)] } });
      nbRapports++;
    }
  }

  // Fiche de suivi terrain déjà remplie pour la campagne vélos (formulaire de génération)
  await prisma.ficheSuiviCampagne.create({
    data: {
      id_campagne: camp["velo"], heure_debut: "08h00", heure_fin: "18h00", materiel: "12 vélos, 12 panneaux recto-verso, 2 pompes",
      etat_avant: "Tous les vélos révisés, panneaux neufs.", flux: "ELEVE",
      visibilite: "Très bonne sur Haie Vive et Cadjèhoun, message lisible à distance.",
      reaction_public: "Accueil positif, beaucoup de photos prises par les passants.",
      incidents: "Une crevaison le 16/11, réparée sur place.", id_utilisateur: u["sup.awa"],
    },
  });

  // ── Appels & incidents ────────────────────────────────────────────────────────────────────
  const tousPresta = [...tri.slice(0, 66), ...P.velo.slice(0, 22), ...P.flyers.slice(0, 8), ...P.minibus.slice(0, 5)];
  const appelants = [u["operationnel"], u["sup.awa"], u["sup.koffi"], u["controleur"]];
  for (let i = 0; i < 60; i++) {
    await prisma.appel.create({
      data: {
        id_prestataire: choisir(tousPresta), id_utilisateur: choisir(appelants),
        date_appel: new Date(AUJOURDHUI.getTime() - entre(0, 20) * 86400000 + entre(8, 18) * 3600000),
        duree_minutes: entre(1, 12), direction: alea() < 0.7 ? "SORTANT" : "ENTRANT",
        motif: choisir(MOTIFS_APPEL), commentaire: alea() < 0.4 ? "Rappeler demain matin." : null,
      },
    });
  }
  const types = await prisma.typeIncident.findMany();
  for (let i = 0; i < 12 && types.length; i++) {
    await prisma.incident.create({
      data: {
        id_prestataire: choisir(tousPresta), id_type_incident: choisir(types).id_type_incident,
        date_incident: plusJours(AUJOURDHUI, -entre(0, 25)), gravite: choisir(["BAS", "MOYEN", "MOYEN", "GRAVE"] as const),
        commentaire: choisir(["Panneau retrouvé décroché au contrôle.", "Prestataire absent de l'itinéraire 2 h.", "Lumière LED en panne.", "Accrochage léger, panneau rayé."]),
      },
    });
  }

  // Disponibilité : occupé si affecté ACTIF sur une campagne en cours ou planifiée
  const occupes = await prisma.prestataireCampagne.findMany({
    where: { status: "ACTIF", campagne: { status: { in: ["EN_COURS", "PLANIFIEE"] } }, prestataire: { id_verification: { startsWith: PREFIXE_VERIF } } },
    select: { id_prestataire: true },
  });
  await prisma.prestataire.updateMany({ where: { id_prestataire: { in: occupes.map((o) => o.id_prestataire) } }, data: { disponible: false } });

  console.log("Données de démonstration ajoutées :");
  console.table({
    utilisateurs: USERS.length, clients: CLIENTS.length, lieux: LIEUX.length, configsPaiementAjoutees: configsAjoutees,
    prestataires: Object.values(P).reduce((s, l) => s + l.length, 0), campagnes: DEFS.length, affectations: nbAffectations,
    paiements: nbPaiements, transactions: nbTransactions, verificationsMateriel: nbMateriels, rapportsJournaliers: nbRapports,
    appels: 60, incidents: types.length ? 12 : 0,
  });
  console.log(`Mot de passe de tous les comptes de démonstration : ${MOT_DE_PASSE}`);
  for (const [, , login, type] of USERS) console.log(`  ${type.padEnd(22)} ${login}@${DOMAINE_DEMO}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
