import { AppError } from "@/lib/utils/errorHandler";

function baseHeaders() {
  return {
    Authorization: `Bearer ${process.env.PROFORMA_API_KEY}`,
    "Content-Type": "application/json",
  };
}

function baseUrl() {
  const url = process.env.PROFORMA_API_URL;
  if (!url) {
    throw new AppError("PROFORMA_API_URL n'est pas configurée", 500);
  }
  return url.replace(/\/+$/, ""); // tolère une URL de prod copiée avec un "/" final
}

/** Message d'erreur renvoyé par Proforma (français, à afficher tel quel). */
async function messageProforma(res: Response, defaut: string): Promise<string> {
  const data = (await res.json().catch(() => ({}))) as { error?: unknown; message?: unknown };
  if (typeof data.error === "string" && data.error) return data.error;
  if (typeof data.message === "string" && data.message) return data.message;
  return defaut;
}

// Un 401 de Proforma ne doit pas remonter tel quel au navigateur : le client CampTrack y verrait une
// session expirée. C'est une erreur de configuration côté serveur.
const ERREUR_CLE = "Clé d'intégration Proforma absente ou invalide (PROFORMA_API_KEY) : contactez un administrateur";

// L'API proforma ne filtre que sur un seul statut à la fois (défaut "Valider" si absent/invalide) —
// on interroge donc chaque statut utilisable pour une campagne et on fusionne les résultats.
const STATUTS_DISPONIBLES = ["Valider", "Payer", "Solde"] as const;

export async function listProformasDisponibles() {
  const resultats = await Promise.all(
    STATUTS_DISPONIBLES.map(async (statut) => {
      const res = await fetch(`${baseUrl()}/api/integration/proformas?statut=${statut}`, {
        headers: baseHeaders(),
        cache: "no-store",
      });
      if (!res.ok) {
        throw new AppError("Impossible de récupérer les proformas (app proforma indisponible ou clé invalide)", 502);
      }
      return res.json();
    })
  );
  return resultats.flat();
}

export async function getProforma(id: string) {
  const res = await fetch(`${baseUrl()}/api/integration/proformas/${id}`, {
    headers: baseHeaders(),
    cache: "no-store",
  });
  if (res.status === 404) {
    throw new AppError("Proforma introuvable", 404);
  }
  if (!res.ok) {
    throw new AppError("Impossible de récupérer la proforma", 502);
  }
  return res.json();
}

/** Client de Proforma (source des clients), tel que le renvoie sa recherche d'intégration. */
export interface ClientProformaRecherche {
  id: string;
  nom: string;
  email: string | null;
  telephone: string | null;
  adresse: string | null;
  ville: string | null;
}

/** Recherche de clients dans Proforma (nom ou e-mail), 50 au plus. */
export async function rechercherClientsProforma(recherche: string): Promise<ClientProformaRecherche[]> {
  const res = await fetch(`${baseUrl()}/api/integration/clients?search=${encodeURIComponent(recherche)}`, {
    headers: baseHeaders(),
    cache: "no-store",
  });
  if (res.status === 401) throw new AppError(ERREUR_CLE, 502);
  if (!res.ok) {
    throw new AppError(await messageProforma(res, "Impossible de rechercher les clients dans Proforma"), 502);
  }
  const data = (await res.json()) as unknown;
  if (!Array.isArray(data)) return [];
  return data
    .filter((c): c is Record<string, unknown> => !!c && typeof c.id === "string" && typeof c.nom === "string")
    .map((c) => ({
      id: c.id as string,
      nom: c.nom as string,
      email: typeof c.email === "string" ? c.email : null,
      telephone: typeof c.telephone === "string" ? c.telephone : null,
      adresse: typeof c.adresse === "string" ? c.adresse : null,
      ville: typeof c.ville === "string" ? c.ville : null,
    }));
}

export async function listCashRegisters() {
  const res = await fetch(`${baseUrl()}/api/integration/cash-journal/registers`, {
    headers: baseHeaders(),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new AppError("Impossible de récupérer la liste des caisses (app Finance indisponible ou clé invalide)", 502);
  }
  return res.json() as Promise<{ id: number; name: string }[]>;
}

export interface DepenseEnregistree {
  statut: "enregistre";
  /** true : cette référence était déjà enregistrée (réponse 200), aucun paiement supplémentaire */
  deja: boolean;
  cashJournalEntry: { id: number | string; montant: number; solde: number };
  paiement?: { id: string; invoiceId: string };
  budgetDepenseId?: string | null;
  aRattacher?: boolean;
}

export type ResultatDepenseProforma =
  | DepenseEnregistree
  /** Refusée pour toujours avec cette référence (400/404, enregistre:false) — rejouer avec une référence différente */
  | { statut: "refuse"; motif: string }
  /** 409 PAIEMENT_ANNULE : le paiement a été annulé côté Proforma, aucune transaction ne doit être créée */
  | { statut: "annule"; motif: string }
  /** 409 DONNEES_DIFFERENTES : une reprise a renvoyé des données qui ne correspondent plus à l'original */
  | { statut: "donnees_differentes"; motif: string }
  /** Résultat non sûr (réseau, délai, 401, 5xx, JSON illisible, 200/201 sans cashJournalEntry.id…) :
   * Proforma a pu enregistrer la dépense ou non — ne jamais rejouer avec une référence différente. */
  | { statut: "inconnu"; motif: string };

/**
 * Catégorie de dépense du journal de caisse Proforma pour les paiements CampTrack : CampTrack paie des
 * prestataires, donc « Prestation / sous-traitance ». Proforma met PRESTATION si la catégorie manque
 * ou est inconnue (jamais de refus pour ce motif) ; une ligne de budget qui a sa propre catégorie la garde.
 */
export const CATEGORIES_DEPENSE_PROFORMA = [
  "CARBURANT", "TRANSPORT", "LOYER_CHARGES", "COMMUNICATION", "ABONNEMENT", "FOURNITURES", "EQUIPEMENT",
  "MAINTENANCE", "IMPRESSION", "PRESTATION", "SALAIRES", "COTISATION_CNSS", "PERSONNEL", "RESTAURATION", "AUTRE",
] as const;
export type CategorieDepenseProforma = (typeof CATEGORIES_DEPENSE_PROFORMA)[number];
export const CATEGORIE_PAIEMENTS_CAMPTRACK: CategorieDepenseProforma = "PRESTATION";

export async function createCashJournalDepense(payload: {
  cashRegisterId: number;
  montant: number;
  libelle: string;
  /** Référence anti-doublon côté Proforma (même valeur à chaque reprise) — 10 à 100 caractères */
  referencePaiement: string;
  proformaId?: string;
  /** Ligne du budget de la campagne — présente seulement si la campagne a un budget géré */
  ligneBudgetId?: string;
  /** Personne qui enregistre le paiement (séparation des tâches côté Proforma) — requis avec ligneBudgetId */
  comptableEmail?: string;
  modePaiement?: ModePaiementProforma;
  /** Catégorie de la sortie dans le journal de caisse (CATEGORIE_PAIEMENTS_CAMPTRACK) */
  categorie?: CategorieDepenseProforma;
}): Promise<ResultatDepenseProforma> {
  // ligneBudgetId/comptableEmail/modePaiement absents du payload si non fournis (JSON.stringify omet
  // déjà les clés undefined) : le comportement actuel, sans ces champs, reste inchangé.
  let res: Response;
  try {
    res = await fetch(`${baseUrl()}/api/integration/cash-journal/depenses`, {
      method: "POST",
      headers: baseHeaders(),
      cache: "no-store",
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(45_000),
    });
  } catch {
    // Coupure réseau ou délai dépassé : Proforma a pu enregistrer la dépense ou non.
    return { statut: "inconnu", motif: "Pas de réponse de l'app Proforma dans le délai." };
  }

  if (res.status === 401) return { statut: "inconnu", motif: ERREUR_CLE };

  if (res.status === 200 || res.status === 201) {
    const data = (await res.json().catch(() => null)) as
      | { deja?: boolean; cashJournalEntry?: { id: number | string; montant: number; solde: number }; paiement?: { id: string; invoiceId: string }; budgetDepenseId?: string | null; aRattacher?: boolean }
      | null;
    if (!data?.cashJournalEntry?.id) {
      // Code HTTP de succès mais contenu inattendu : résultat non sûr malgré le statut 2xx.
      return { statut: "inconnu", motif: "Réponse incomplète de l'app Proforma." };
    }
    return {
      statut: "enregistre",
      deja: res.status === 200 || data.deja === true,
      cashJournalEntry: data.cashJournalEntry,
      paiement: data.paiement,
      budgetDepenseId: data.budgetDepenseId,
      aRattacher: data.aRattacher,
    };
  }

  if (res.status === 400 || res.status === 404) {
    const data = (await res.json().catch(() => null)) as { error?: string; enregistre?: boolean } | null;
    if (data?.enregistre === false) {
      return { statut: "refuse", motif: data.error || "Dépense refusée par l'app Finance" };
    }
    // 404 sans "enregistre: false" (ex: route introuvable) : pas un refus définitif, résultat non sûr.
    return { statut: "inconnu", motif: data?.error || "Réponse inattendue de l'app Proforma." };
  }

  if (res.status === 409) {
    const data = (await res.json().catch(() => null)) as { error?: string; code?: string } | null;
    if (data?.code === "PAIEMENT_ANNULE") {
      return { statut: "annule", motif: data.error || "Paiement annulé dans Proforma" };
    }
    if (data?.code === "DONNEES_DIFFERENTES") {
      return { statut: "donnees_differentes", motif: data.error || "Les données ont changé depuis le premier essai" };
    }
    return { statut: "inconnu", motif: data?.error || "Conflit inattendu avec l'app Proforma." };
  }

  // 5xx ou tout autre code : résultat non sûr.
  return { statut: "inconnu", motif: "Impossible d'enregistrer la dépense dans le journal de caisse." };
}

// --- Paiement des prestataires par lots (contrat Proforma du 2026-11-16) ---------------------------
// Voir docs/INTEGRATION_FINANCE_PAIEMENTS_GROUPES.md

export interface LigneBudget {
  id: string;
  budgetId: string;
  budgetNumero: string;
  designation: string;
  categorie: string;
  modePaiement: string | null;
  plafond: number;
  consomme: number;
  reste: number;
}

export interface LignesBudgetProforma {
  proformaId: string;
  /** false : la campagne n'a pas de budget, aucune ligne à choisir */
  aBudget: boolean;
  budgets: { id: string; numero: string; statut: string }[];
  /** Vide alors que aBudget = true : budget non validé ou clôturé, aucun paiement possible */
  lignes: LigneBudget[];
}

export async function listLignesBudget(proformaId: string): Promise<LignesBudgetProforma> {
  const res = await fetch(
    `${baseUrl()}/api/integration/budgets/lignes?proformaId=${encodeURIComponent(proformaId)}`,
    { headers: baseHeaders(), cache: "no-store", signal: AbortSignal.timeout(15_000) }
  ).catch(() => {
    throw new AppError("App Proforma injoignable : impossible de charger les lignes de budget", 502);
  });
  if (res.status === 401) throw new AppError(ERREUR_CLE, 502);
  if (res.status === 400 || res.status === 404) {
    throw new AppError(await messageProforma(res, "Proforma introuvable"), res.status);
  }
  if (!res.ok) throw new AppError("Impossible de récupérer les lignes de budget de la proforma", 502);
  const data = (await res.json()) as LignesBudgetProforma;
  return { ...data, budgets: data.budgets ?? [], lignes: data.lignes ?? [] };
}

export const MODES_PAIEMENT_PROFORMA = ["MOBILE_MONEY", "VIREMENT", "ESPECES", "CHEQUE", "CARTE", "AUTRE"] as const;
export type ModePaiementProforma = (typeof MODES_PAIEMENT_PROFORMA)[number];

export interface LotPaiementProformaPayload {
  /** Référence du lot, unique et stable : clé anti-doublon côté Proforma (même valeur à chaque essai) */
  reference: string;
  referenceOperateur?: string;
  /** Absent si la campagne n'est liée à aucune proforma : Proforma défalque directement la caisse */
  proformaId?: string;
  cashRegisterId: number;
  /** Obligatoire si la campagne a un budget, absent sinon */
  ligneBudgetId?: string;
  /** Personne qui valide le paiement dans CampTrack (séparation des tâches côté Proforma) */
  comptableEmail: string;
  modePaiement: ModePaiementProforma;
  datePaiement: string;
  /** Somme exacte des lignes[].montant */
  montantTotal: number;
  /** Catégorie de la sortie dans le journal de caisse (CATEGORIE_PAIEMENTS_CAMPTRACK) */
  categorie?: CategorieDepenseProforma;
  lignes: {
    reference: string;
    beneficiaire: string;
    /** Numéro Mobile Money du bénéficiaire */
    numero: string;
    montant: number;
    libelle?: string;
  }[];
}

export interface LotPaiementProformaResultat {
  /** true : cette référence était déjà enregistrée (réponse 200), aucun second paiement */
  deja: boolean;
  cashJournalEntryId: string | null;
  budgetDepenseId: string | null;
  paiementId: string | null;
}

function idOuNull(v: unknown): string | null {
  return typeof v === "string" || typeof v === "number" ? String(v) : null;
}

/**
 * Enregistre un lot dans Proforma : une sortie de caisse pour le total, une dépense de budget (si
 * budget) et une dépense sur la proforma. Rejouable sans risque avec la même `reference`.
 */
export async function enregistrerLotPaiement(payload: LotPaiementProformaPayload): Promise<LotPaiementProformaResultat> {
  const res = await fetch(`${baseUrl()}/api/integration/cash-journal/lots-paiement`, {
    method: "POST",
    headers: baseHeaders(),
    cache: "no-store",
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30_000),
  }).catch(() => {
    // Délai dépassé ou coupure réseau : Proforma a pu enregistrer le lot ou non. Rien n'est marqué
    // payé ici ; un nouvel essai renvoie la même référence et ne paiera pas deux fois.
    throw new AppError(
      "Pas de réponse de l'app Proforma. Le lot n'est pas marqué payé : relancez la validation, Proforma ne paiera pas deux fois.",
      502
    );
  });

  if (res.status === 401) throw new AppError(ERREUR_CLE, 502);
  if (res.status === 400 || res.status === 404) {
    throw new AppError(await messageProforma(res, "Lot refusé par l'app Proforma"), res.status);
  }
  if (res.status !== 200 && res.status !== 201) {
    throw new AppError("Impossible d'enregistrer le lot dans l'app Proforma", 502);
  }

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown> & { lot?: Record<string, unknown> };
  const lot = data.lot ?? {};
  return {
    deja: res.status === 200 || data.deja === true,
    cashJournalEntryId: idOuNull(data.cashJournalEntryId ?? lot.cashJournalEntryId),
    budgetDepenseId: idOuNull(data.budgetDepenseId ?? lot.budgetDepenseId),
    paiementId: idOuNull(data.paiementId ?? lot.paiementId),
  };
}
