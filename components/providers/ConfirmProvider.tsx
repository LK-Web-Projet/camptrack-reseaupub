"use client";

import { createContext, useCallback, useContext, useRef, useState } from "react";
import { AlertTriangle, HelpCircle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface OptionsConfirmation {
  titre?: string;
  message: React.ReactNode;
  libelleConfirmer?: string;
  libelleAnnuler?: string;
  /** Action irréversible (suppression, annulation de paiement…) : bouton rouge. */
  danger?: boolean;
}

type Confirmer = (options: OptionsConfirmation | string) => Promise<boolean>;

const ConfirmContext = createContext<Confirmer | null>(null);

/**
 * Remplace window.confirm() par une boîte de dialogue au style de l'app (thème sombre,
 * accessible au clavier). Usage : `if (!(await confirmer({ message, danger: true }))) return;`
 */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [options, setOptions] = useState<OptionsConfirmation | null>(null);
  const resolveRef = useRef<((valeur: boolean) => void) | null>(null);

  const confirmer = useCallback<Confirmer>((opts) => {
    // Une demande encore ouverte est considérée comme refusée.
    resolveRef.current?.(false);
    setOptions(typeof opts === "string" ? { message: opts } : opts);
    return new Promise<boolean>((resolve) => {
      resolveRef.current = resolve;
    });
  }, []);

  const repondre = (valeur: boolean) => {
    resolveRef.current?.(valeur);
    resolveRef.current = null;
    setOptions(null);
  };

  const danger = options?.danger ?? false;
  const Icone = danger ? AlertTriangle : HelpCircle;

  return (
    <ConfirmContext.Provider value={confirmer}>
      {children}
      <Dialog open={options !== null} onOpenChange={(ouvert) => { if (!ouvert) repondre(false); }}>
        {/* z-[300] : au-dessus des modals de l'app (paiements z-[60], fin d'affectation z-[100]…),
            sinon la confirmation demandée depuis un modal s'ouvrirait derrière lui */}
        <DialogContent className="sm:max-w-md z-[300]" overlayClassName="z-[300]">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div
                className={`w-9 h-9 shrink-0 rounded-xl flex items-center justify-center ${
                  danger ? "bg-red-50 dark:bg-red-900/20 text-red-500" : "bg-blue-50 dark:bg-blue-900/20 text-blue-500"
                }`}
              >
                <Icone className="w-4 h-4" aria-hidden="true" />
              </div>
              <DialogTitle>{options?.titre ?? (danger ? "Confirmer l'action" : "Confirmation")}</DialogTitle>
            </div>
            <DialogDescription className="pt-2 text-sm leading-relaxed whitespace-pre-line text-gray-600 dark:text-gray-300">
              {options?.message}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <button
              type="button"
              onClick={() => repondre(false)}
              className="px-4 h-9 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition"
            >
              {options?.libelleAnnuler ?? "Annuler"}
            </button>
            <button
              type="button"
              autoFocus
              onClick={() => repondre(true)}
              className={`px-5 h-9 rounded-lg text-sm font-semibold text-white shadow-sm transition ${
                danger ? "bg-red-600 hover:bg-red-700" : "bg-[#d61353] hover:bg-[#b01045]"
              }`}
            >
              {options?.libelleConfirmer ?? (danger ? "Confirmer" : "OK")}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): Confirmer {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error("useConfirm doit être utilisé sous <ConfirmProvider>");
  return ctx;
}
