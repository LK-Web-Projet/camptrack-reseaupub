"use client";

import { toast } from "react-toastify";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { relancerAction, supprimerAction, type ActionGardee } from "@/lib/business/fileAttente";
import { formaterDateHeureBenin } from "@/lib/utils/dateHeureBenin";

interface SaisiesEnAttenteProps {
  actions: ActionGardee[];
  ouvert: boolean;
  onFermer: () => void;
}

const boutonClass = "inline-flex items-center min-h-11 md:min-h-8 px-3 rounded-lg text-sm font-medium border";

/** Saisies faites hors ligne : celles qui attendent, et celles que le serveur a refusées. */
export default function SaisiesEnAttente({ actions, ouvert, onFermer }: SaisiesEnAttenteProps) {
  const confirmer = useConfirm();

  const supprimer = async (action: ActionGardee) => {
    const accord = await confirmer({
      titre: "Supprimer cette saisie ?",
      message: `« ${action.libelle} » n'a pas été enregistré par le serveur. La saisie sera perdue.`,
      libelleConfirmer: "Supprimer",
      danger: true,
    });
    if (!accord) return;
    await supprimerAction(action.id).catch(() => toast.error("Suppression impossible sur cet appareil"));
  };

  const relancer = (action: ActionGardee) =>
    relancerAction(action).catch(() => toast.error("Nouvel essai impossible sur cet appareil"));

  return (
    <Dialog open={ouvert} onOpenChange={(o) => { if (!o) onFermer(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Saisies faites hors ligne</DialogTitle>
          <DialogDescription>
            Elles partent seules dès que la connexion revient, si l&apos;application est ouverte.
          </DialogDescription>
        </DialogHeader>
        {actions.length === 0 ? (
          <p className="py-4 text-sm text-gray-500 dark:text-gray-400">Tout a été envoyé.</p>
        ) : (
          <ul className="max-h-[60vh] overflow-y-auto divide-y divide-gray-100 dark:divide-gray-700">
            {actions.map((action) => (
              <li key={action.id} className="py-3 space-y-1.5 text-sm">
                <p className="font-semibold text-gray-900 dark:text-white break-words">{action.libelle}</p>
                <p className="text-gray-600 dark:text-gray-300 whitespace-pre-line break-words">{action.detail}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">Saisi le {formaterDateHeureBenin(action.creeeLe)}</p>
                {action.refus ? (
                  <p className="text-red-600 dark:text-red-400 break-words">Refusé : {action.refus}</p>
                ) : (
                  <p className="text-amber-700 dark:text-amber-300">En attente d&apos;envoi</p>
                )}
                <div className="flex gap-2 pt-1">
                  <button type="button" onClick={() => relancer(action)} className={`${boutonClass} border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200`}>
                    Réessayer
                  </button>
                  <button type="button" onClick={() => supprimer(action)} className={`${boutonClass} border-red-200 dark:border-red-900 text-red-600 dark:text-red-400`}>
                    Supprimer
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
