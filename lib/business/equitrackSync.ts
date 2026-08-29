import { prisma } from "@/lib/prisma";
import { getEquitrackLoanStatus } from "@/lib/integrations/equitrackClient";

interface EquipementRow {
  id_equipement: string;
  equitrack_equipment_id: string;
  equitrack_equipment_nom: string;
  equitrack_loan_id: string;
  returned_at: Date | null;
  return_condition: string | null;
}

// Synchronise le statut de retour du matériel EquiTrack en interrogeant EquiTrack (source de
// vérité — le retour y est désormais géré via sa propre checklist d'inspection par catégorie,
// CampTrack ne duplique plus cette saisie). Best-effort : une erreur réseau / EquiTrack
// indisponible ne doit jamais empêcher l'affichage de la campagne — le statut local (potentiellement
// pas encore à jour) est simplement renvoyé tel quel dans ce cas.
export async function syncEquitrackEquipementStatus<T extends EquipementRow>(equipements: T[]): Promise<T[]> {
  const unreturned = equipements.filter((eq) => !eq.returned_at);
  if (unreturned.length === 0) return equipements;

  const loanIds = [...new Set(unreturned.map((eq) => eq.equitrack_loan_id))];
  const entries = await Promise.all(
    loanIds.map(async (loanId) => {
      try {
        return [loanId, await getEquitrackLoanStatus(loanId)] as const;
      } catch {
        return [loanId, null] as const;
      }
    })
  );
  const statusByLoan = new Map(entries);

  const now = new Date();
  const updates: Array<{ id_equipement: string; return_condition: string | null }> = [];
  const patched = equipements.map((eq) => {
    if (eq.returned_at) return eq;
    const loan = statusByLoan.get(eq.equitrack_loan_id);
    if (!loan || loan.status !== "returned") return eq;
    const item = loan.items.find((i) => i.equipment_id === eq.equitrack_equipment_id);
    const return_condition = item?.return_condition ?? null;
    updates.push({ id_equipement: eq.id_equipement, return_condition });
    return { ...eq, returned_at: now, return_condition };
  });

  if (updates.length > 0) {
    await prisma.$transaction(
      updates.map((u) =>
        prisma.prestataireCampagneEquipement.update({
          where: { id_equipement: u.id_equipement },
          data: { returned_at: now, return_condition: u.return_condition },
        })
      )
    );
  }

  return patched;
}
