import { MODES_PAIEMENT_PROFORMA, type ModePaiementProforma } from "@/lib/integrations/proformaClient";

export interface LigneBudget {
  id: string;
  budgetNumero: string;
  designation: string;
  categorie: string;
  reste: number;
}

export interface InfosBudget {
  proforma: { id: string; numero: string | null } | null;
  aBudget: boolean;
  lignes: LigneBudget[];
}

export interface EtatLigneBudget {
  /** Un choix de ligne de budget doit être fait avant de pouvoir payer. */
  ligneObligatoire: boolean;
  /** Raison pour laquelle le paiement ne peut pas avoir lieu, à afficher à la place du choix de ligne. */
  blocage: string | null;
}

/**
 * État du champ "ligne de budget" pour un paiement (individuel ou groupé), à partir des infos
 * proforma/budget de la campagne. Une campagne sans proforma, ou avec une proforma sans budget
 * géré, n'a pas de champ et n'est jamais bloquée — seul un budget géré sans ligne utilisable
 * (non validé ou clôturé dans Proforma) bloque le paiement.
 */
export function etatLigneBudget(budget: InfosBudget | null): EtatLigneBudget {
  if (!budget || !budget.aBudget) {
    return { ligneObligatoire: false, blocage: null };
  }
  if (budget.lignes.length === 0) {
    return {
      ligneObligatoire: false,
      blocage: "Le budget de cette campagne n'est pas encore validé, ou il est clôturé, dans Proforma : aucun paiement n'est possible pour le moment.",
    };
  }
  return { ligneObligatoire: true, blocage: null };
}

// Le moyen de paiement local ("ESPECE", "MOBILE_MONEY", ...) ne correspond pas exactement aux codes
// Proforma (ex: "ESPECES" au pluriel) — conversion avec repli sur MOBILE_MONEY si absent/inconnu.
export function versModePaiementProforma(moyenPaiement?: string): ModePaiementProforma {
  if (moyenPaiement === "ESPECE") return "ESPECES";
  if ((MODES_PAIEMENT_PROFORMA as readonly string[]).includes(moyenPaiement ?? "")) {
    return moyenPaiement as ModePaiementProforma;
  }
  return "MOBILE_MONEY";
}
