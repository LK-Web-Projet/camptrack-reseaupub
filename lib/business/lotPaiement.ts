/**
 * Règles métier des paiements groupés (lots de paiement).
 *
 * Un lot = les paiements d'une campagne exportés dans un fichier pour l'app de paiement tierce. Il reste
 * EN_ATTENTE jusqu'à ce que le paiement soit fait côté opérateur, puis il est validé ou annulé. Tant
 * qu'il est EN_ATTENTE, ses paiements sont verrouillés : pas d'autre lot, pas de paiement à l'unité
 * (sinon un prestataire peut être payé deux fois).
 */
import * as XLSX from "xlsx";
import { CATEGORIE_PAIEMENTS_CAMPTRACK, type LotPaiementProformaPayload } from "@/lib/integrations/proformaClient";

// Tolérance d'arrondi : les montants sont stockés en Float (même valeur que lib/business/paiement.ts).
const TOLERANCE = 0.01;

/** Reste à payer arrondi au centime, jamais négatif. */
export function resteAPayer(paiementFinal: number, dejaPaye: number): number {
  return Math.max(0, Math.round((paiementFinal - dejaPaye) * 100) / 100);
}

/**
 * Numéro Mobile Money en chiffres seulement : espaces, points, tirets et "+" retirés, préfixe
 * international "00" ramené au format sans préfixe. null si le numéro est absent ou n'a pas une
 * longueur plausible (8 à 15 chiffres). Le format exact attendu par l'opérateur (avec ou sans
 * indicatif 229) sera appliqué par son format d'export.
 */
export function normaliserNumeroMomo(numero: string | null | undefined): string | null {
  if (!numero) return null;
  let chiffres = numero.trim().replace(/[\s.\-()]/g, "");
  if (chiffres.startsWith("+")) chiffres = chiffres.slice(1);
  else if (chiffres.startsWith("00")) chiffres = chiffres.slice(2);
  if (!/^\d{8,15}$/.test(chiffres)) return null;
  return chiffres;
}

export type AnomalieLot =
  | "NUMERO_MANQUANT"
  | "NUMERO_INVALIDE"
  | "MONTANT_NUL"
  | "DEJA_DANS_UN_LOT"
  | "STATUT_INCOMPATIBLE"
  | "TENTATIVE_A_VERIFIER";

export const LIBELLES_ANOMALIES: Record<AnomalieLot, string> = {
  NUMERO_MANQUANT: "Numéro MoMo manquant",
  NUMERO_INVALIDE: "Numéro MoMo invalide",
  MONTANT_NUL: "Rien à payer",
  DEJA_DANS_UN_LOT: "Déjà dans un lot en attente",
  STATUT_INCOMPATIBLE: "Paiement payé ou annulé",
  TENTATIVE_A_VERIFIER: "Paiement individuel à vérifier",
};

export interface CandidatLot {
  statut: string;
  paiement_final: number;
  deja_paye: number;
  numero_momo: string | null;
  lot_ouvert: string | null; // référence du lot EN_ATTENTE qui contient déjà ce paiement
  tentative_en_attente: boolean; // paiement individuel avec une tentative anti-double-paiement EN_ATTENTE
}

/**
 * Raisons pour lesquelles un paiement ne peut pas entrer dans un lot (liste vide = exportable). Le nom
 * du compte MoMo n'est pas bloquant : il aide à vérifier le bénéficiaire mais l'opérateur paie au numéro.
 */
export function anomaliesCandidat(c: CandidatLot): AnomalieLot[] {
  const anomalies: AnomalieLot[] = [];
  if (c.statut !== "EN_ATTENTE" && c.statut !== "PARTIEL") anomalies.push("STATUT_INCOMPATIBLE");
  if (resteAPayer(c.paiement_final, c.deja_paye) <= TOLERANCE) anomalies.push("MONTANT_NUL");
  if (!c.numero_momo || !c.numero_momo.trim()) anomalies.push("NUMERO_MANQUANT");
  else if (!normaliserNumeroMomo(c.numero_momo)) anomalies.push("NUMERO_INVALIDE");
  if (c.lot_ouvert) anomalies.push("DEJA_DANS_UN_LOT");
  if (c.tentative_en_attente) anomalies.push("TENTATIVE_A_VERIFIER");
  return anomalies;
}

/** Référence lisible et unique en pratique : LOT-AAAAMMJJ-XXXX (la base garantit l'unicité). */
export function genererReferenceLot(date: Date = new Date(), aleatoire: () => number = Math.random): string {
  const jour = date.toISOString().slice(0, 10).replace(/-/g, "");
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sans 0/O ni 1/I, pour la saisie et la lecture
  let suffixe = "";
  for (let i = 0; i < 4; i++) suffixe += alphabet[Math.floor(aleatoire() * alphabet.length)];
  return `LOT-${jour}-${suffixe}`;
}

// --- Formats d'export -------------------------------------------------------------------------------

export interface LigneExport {
  numero: number;
  beneficiaire: string;
  numero_momo: string;
  nom_compte_momo: string | null;
  montant: number;
  type_paiement: string;
}

export interface LotExport {
  reference: string;
  nom_campagne: string;
  /** Service de la campagne (motif du format MTN : « Paiement prestation tricycle campagne MTN »). */
  nom_service?: string | null;
  lignes: LigneExport[];
}

interface FormatExport {
  libelle: string;
  extension: string;
  contentType: string;
  generer: (lot: LotExport) => Buffer;
}

const LIBELLES_TYPES: Record<string, string> = {
  INSTALLATION: "Installation",
  DESINSTALLATION: "Désinstallation",
  RENOUVELLEMENT: "Renouvellement",
  AUTRE: "Autre",
};

export function referenceLigne(referenceLot: string, numero: number): string {
  return `${referenceLot}-${String(numero).padStart(3, "0")}`;
}

// Colonnes communes aux formats génériques. La référence de ligne (LOT-…-001) permet de rapprocher
// chaque virement du relevé de l'opérateur.
function lignesGeneriques(lot: LotExport) {
  return lot.lignes.map((l) => ({
    "N°": l.numero,
    "Bénéficiaire": l.beneficiaire,
    "Numéro MoMo": l.numero_momo,
    "Nom du compte MoMo": l.nom_compte_momo ?? "",
    "Montant (FCFA)": l.montant,
    "Motif": `${LIBELLES_TYPES[l.type_paiement] ?? l.type_paiement} - ${lot.nom_campagne}`,
    "Référence": referenceLigne(lot.reference, l.numero),
  }));
}

// --- Format MTN MoMo (paiement en masse) ---------------------------------------------------------

/** Libellé de l'en-tête attendu par le modèle MTN (colonne B de la ligne HDR), repris tel quel. */
export const LIBELLE_ENTETE_MTN = "Saraly";
export const TYPE_IDENTIFIANT_MTN = "MSISDN";

/**
 * Numéro au format MTN : 229 + numéro béninois à 10 chiffres commençant par 01 (ex. 2290157454634).
 * Accepte l'indicatif (+229, 00229, 229) et les anciens numéros à 8 chiffres (préfixés de 01).
 * null si le numéro ne peut pas être converti : le lot est alors refusé à la création.
 */
export function numeroMtn(numero: string | null | undefined): string | null {
  let chiffres = (numero ?? "").replace(/\D/g, "");
  if (chiffres.startsWith("00229")) chiffres = chiffres.slice(5);
  else if (chiffres.startsWith("229") && chiffres.length > 10) chiffres = chiffres.slice(3);
  if (chiffres.length === 8) chiffres = `01${chiffres}`;
  return /^01\d{8}$/.test(chiffres) ? `229${chiffres}` : null;
}

/** Longueur maximale du motif accepté par la plateforme MTN. */
export const LONGUEUR_MAX_MOTIF_MTN = 150;

/**
 * Texte accepté par la plateforme MTN : accents retirés (é → e, ç → c, œ → oe), tout autre caractère
 * que lettre, chiffre ou espace remplacé par un espace (apostrophe, tiret, point…), espaces réduits.
 * La plateforme refuse le fichier dès qu'une case contient un accent ou un caractère spécial.
 */
export function texteMtn(texte: string | null | undefined): string {
  return (texte ?? "")
    .replace(/œ/g, "oe").replace(/Œ/g, "OE").replace(/æ/g, "ae").replace(/Æ/g, "AE")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Motif d'une ligne : « Paiement prestation <service> campagne <nom de la campagne> », 150 caractères au plus. */
export function motifMtn(lot: LotExport): string {
  const service = lot.nom_service?.trim().toLowerCase();
  const motif = texteMtn(`Paiement prestation${service ? ` ${service}` : ""} campagne ${lot.nom_campagne}`);
  return motif.slice(0, LONGUEUR_MAX_MOTIF_MTN).trim();
}

/**
 * Lignes du fichier MTN (tableau de tableaux) : en-tête puis une ligne par transaction. Colonnes
 * (format demandé le 2026-12-18) :
 *   A : HDR, puis le n° de ligne
 *   B : libellé d'en-tête, puis MSISDN
 *   C : « Nom Prestataires », puis le nom du prestataire
 *   D : nombre de lignes, puis le numéro MoMo (229…)
 *   E : total du lot, puis le montant
 *   F : « Nom Ben », puis le nom du titulaire du compte MoMo (vide s'il n'est pas renseigné)
 *   G : sans en-tête, puis le motif (150 caractères au plus)
 * Aucun accent ni caractère spécial dans le fichier (voir texteMtn).
 */
export function lignesMtn(lot: LotExport): (string | number)[][] {
  const total = Math.round(lot.lignes.reduce((acc, l) => acc + l.montant, 0) * 100) / 100;
  const motif = motifMtn(lot);
  return [
    ["HDR", LIBELLE_ENTETE_MTN, "Nom Prestataires", lot.lignes.length, total, "Nom Ben", ""],
    ...lot.lignes.map((l, i) => {
      const numero = numeroMtn(l.numero_momo);
      if (!numero) throw new Error(`Numéro MoMo non convertible au format MTN : ${l.beneficiaire} (${l.numero_momo})`);
      return [i + 1, TYPE_IDENTIFIANT_MTN, texteMtn(l.beneficiaire), Number(numero), l.montant, texteMtn(l.nom_compte_momo), motif];
    }),
  ];
}

// --- Envoi à Proforma -------------------------------------------------------------------------------

/**
 * Corps du lot envoyé à Proforma (POST /api/integration/cash-journal/lots-paiement) : le résumé du lot
 * en un seul appel, avec une ligne nominative par prestataire et la ligne de budget choisie.
 */
export function construireLotProforma(params: {
  lot: { reference: string; nom_campagne: string };
  /** Absent si la campagne n'est liée à aucune proforma : le lot défalque directement la caisse */
  proformaId?: string | null;
  cashRegisterId: number;
  ligneBudgetId?: string | null;
  comptableEmail: string;
  referenceOperateur?: string | null;
  datePaiement: Date;
  lignes: Pick<LigneExport, "numero" | "beneficiaire" | "numero_momo" | "montant" | "type_paiement">[];
}): LotPaiementProformaPayload {
  const { lot, proformaId, cashRegisterId, ligneBudgetId, comptableEmail, referenceOperateur, datePaiement, lignes } = params;
  const montantTotal = Math.round(lignes.reduce((acc, l) => acc + l.montant, 0) * 100) / 100;
  return {
    reference: lot.reference,
    ...(referenceOperateur?.trim() ? { referenceOperateur: referenceOperateur.trim() } : {}),
    ...(proformaId ? { proformaId } : {}),
    cashRegisterId,
    ...(ligneBudgetId ? { ligneBudgetId } : {}),
    comptableEmail,
    // Les lots sont exportés vers l'app Mobile Money (voir FORMATS_EXPORT)
    modePaiement: "MOBILE_MONEY",
    datePaiement: datePaiement.toISOString(),
    montantTotal,
    // Paiement de prestataires : « Prestation / sous-traitance » dans le journal de caisse Proforma
    categorie: CATEGORIE_PAIEMENTS_CAMPTRACK,
    lignes: lignes.map((l) => {
      const type = LIBELLES_TYPES[l.type_paiement] ?? l.type_paiement;
      return {
        reference: referenceLigne(lot.reference, l.numero),
        beneficiaire: l.beneficiaire,
        numero: l.numero_momo,
        montant: l.montant,
        libelle: `${type} — campagne ${lot.nom_campagne}`,
      };
    }),
  };
}

// Ajouter ici le format exact de l'app de paiement retenue (colonnes, séparateur, indicatif pays) :
// le reste du circuit (lot, verrouillage, validation) n'a pas à changer.
export const FORMATS_EXPORT: Record<string, FormatExport> = {
  MTN_MOMO_XLSX: {
    libelle: "MTN MoMo — paiement en masse (.xlsx)",
    extension: "xlsx",
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    generer: (lot) => {
      const ws = XLSX.utils.aoa_to_sheet(lignesMtn(lot));
      ws["!cols"] = [{ wch: 6 }, { wch: 10 }, { wch: 30 }, { wch: 16 }, { wch: 10 }, { wch: 28 }, { wch: 60 }];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Feuil1");
      return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
    },
  },
  GENERIQUE_XLSX: {
    libelle: "Excel générique (.xlsx)",
    extension: "xlsx",
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    generer: (lot) => {
      const ws = XLSX.utils.json_to_sheet(lignesGeneriques(lot));
      // Numéros en texte : Excel enlèverait sinon un éventuel zéro initial
      lot.lignes.forEach((_, i) => {
        const cellule = ws[XLSX.utils.encode_cell({ r: i + 1, c: 2 })];
        if (cellule) cellule.t = "s";
      });
      ws["!cols"] = [{ wch: 6 }, { wch: 28 }, { wch: 16 }, { wch: 26 }, { wch: 16 }, { wch: 40 }, { wch: 22 }];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Paiements");
      return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
    },
  },
  GENERIQUE_CSV: {
    libelle: "CSV générique (;)",
    extension: "csv",
    contentType: "text/csv; charset=utf-8",
    generer: (lot) => {
      const ws = XLSX.utils.json_to_sheet(lignesGeneriques(lot));
      // BOM pour qu'Excel ouvre les accents correctement
      return Buffer.from("﻿" + XLSX.utils.sheet_to_csv(ws, { FS: ";" }), "utf8");
    },
  },
};

export const FORMAT_PAR_DEFAUT = "MTN_MOMO_XLSX";

export function estFormatExport(format: unknown): format is keyof typeof FORMATS_EXPORT {
  return typeof format === "string" && Object.prototype.hasOwnProperty.call(FORMATS_EXPORT, format);
}

// --- Verrous en mémoire (comme verrouillerPaiement : suffisant en une seule instance) ---------------

const verrous = new Set<string>();

/** Prend le verrou ; false s'il est déjà pris (double-clic, deux utilisateurs en même temps). */
export function prendreVerrouLot(cle: string): boolean {
  if (verrous.has(cle)) return false;
  verrous.add(cle);
  return true;
}

export function libererVerrouLot(cle: string) {
  verrous.delete(cle);
}
