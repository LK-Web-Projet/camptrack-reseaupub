"use client";

import { chargerToutesLesPages } from "@/lib/utils/toutesLesPages";
import { useState, useEffect } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";
import { X, Save, PlusCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { formatMoney } from "./lots/outils";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

interface Campagne {
  id_campagne: string;
  nom_campagne: string;
  status?: string;
}

interface SuperviseurPayable {
  id_user: string;
  nom: string;
  prenom: string;
  actuel: boolean;
}

/**
 * Paiement tiers superviseur (frais, prime… à montant fixe). Le superviseur actuel de la campagne
 * est prérempli ; ses anciens superviseurs restent sélectionnables.
 */
export default function AddPaiementTiersSuperviseurModal({ isOpen, onClose, onSuccess }: Props) {
  const { apiClient } = useAuth();
  const confirmer = useConfirm();
  const [campagnes, setCampagnes] = useState<Campagne[]>([]);
  const [idCampagne, setIdCampagne] = useState("");
  const [superviseurs, setSuperviseurs] = useState<SuperviseurPayable[]>([]);
  const [idSuperviseur, setIdSuperviseur] = useState("");
  const [montant, setMontant] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingCampagnes, setLoadingCampagnes] = useState(true);
  const [loadingSuperviseurs, setLoadingSuperviseurs] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    (async () => {
      try {
        const toutes = await chargerToutesLesPages<any>(apiClient, "/api/campagnes", "campagnes");
        if (!toutes) throw new Error();
        setCampagnes(toutes.filter((c: Campagne) => c.status !== "ANNULEE"));
      } catch {
        toast.error("Erreur de chargement des campagnes");
      } finally {
        setLoadingCampagnes(false);
      }
    })();
  }, [isOpen, apiClient]);

  // Nouvelle campagne : on repart d'une liste vide, rechargée par l'effet ci-dessous
  const choisirCampagne = (id: string) => {
    setIdCampagne(id);
    setSuperviseurs([]);
    setIdSuperviseur("");
    setLoadingSuperviseurs(!!id);
  };

  useEffect(() => {
    if (!idCampagne) return;
    let annule = false;
    (async () => {
      try {
        const res = await apiClient(`/api/campagnes/${idCampagne}/superviseurs-payables`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        if (annule) return;
        const liste: SuperviseurPayable[] = data.superviseurs || [];
        setSuperviseurs(liste);
        // Préremplissage : le superviseur actuel, sinon le seul proposé
        const defaut = liste.find((s) => s.actuel) ?? (liste.length === 1 ? liste[0] : undefined);
        setIdSuperviseur(defaut?.id_user ?? "");
      } catch (err) {
        if (!annule) toast.error(err instanceof Error && err.message ? err.message : "Erreur lors de la récupération des superviseurs");
      } finally {
        if (!annule) setLoadingSuperviseurs(false);
      }
    })();
    return () => {
      annule = true;
    };
  }, [idCampagne, apiClient]);

  if (!isOpen) return null;

  const montantNombre = parseFloat(montant);
  const complet = !!idCampagne && !!idSuperviseur && montantNombre > 0 && !!description.trim();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complet) {
      toast.warning("Veuillez remplir tous les champs obligatoires");
      return;
    }

    const campagne = campagnes.find((c) => c.id_campagne === idCampagne)?.nom_campagne;
    const sup = superviseurs.find((s) => s.id_user === idSuperviseur);
    const ok = await confirmer({
      titre: "Confirmer le paiement tiers",
      message: [
        sup ? `Superviseur : ${sup.prenom} ${sup.nom}${sup.actuel ? "" : " (ancien superviseur)"}` : null,
        campagne ? `Campagne : ${campagne}` : null,
        `Montant : ${formatMoney(montantNombre)}`,
        `Motif : ${description.trim()}`,
      ].filter((l) => l !== null).join("\n"),
      libelleConfirmer: "Créer le paiement",
      libelleAnnuler: "Retour",
    });
    if (!ok) return;

    setLoading(true);
    try {
      const res = await apiClient("/api/paiements-superviseur", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id_campagne: idCampagne,
          id_superviseur: idSuperviseur,
          montant: montantNombre,
          description: description.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur lors de la création du paiement");
      toast.success("Paiement tiers superviseur créé avec succès");
      onSuccess();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4 max-sm:items-end max-sm:p-0">
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl max-w-md w-full max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:overflow-y-auto max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
        <div className="flex justify-between items-center p-6 border-b border-gray-100 dark:border-gray-800">
          <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <PlusCircle className="w-5 h-5 text-[#d61353]" />
            Créer un paiement tiers superviseur
          </h3>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">Campagne</label>
            <SearchableSelect
              value={idCampagne}
              onChange={choisirCampagne}
              disabled={loadingCampagnes}
              loading={loadingCampagnes}
              placeholder="Sélectionner une campagne..."
              searchPlaceholder="Rechercher une campagne..."
              emptyMessage="Aucune campagne trouvée"
              options={campagnes.map((c) => ({ value: c.id_campagne, label: c.nom_campagne }))}
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">Superviseur</label>
            <SearchableSelect
              value={idSuperviseur}
              onChange={setIdSuperviseur}
              disabled={loadingSuperviseurs || !idCampagne}
              loading={loadingSuperviseurs}
              placeholder={!idCampagne ? "Sélectionnez d'abord une campagne..." : "Sélectionner un superviseur..."}
              searchPlaceholder="Rechercher un superviseur..."
              emptyMessage="Aucun superviseur sur cette campagne"
              options={superviseurs.map((s) => ({
                value: s.id_user,
                label: `${s.nom} ${s.prenom}${s.actuel ? " (actuel)" : " (ancien)"}`,
              }))}
            />
            {idCampagne && !loadingSuperviseurs && superviseurs.length === 0 && (
              <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                Cette campagne n&apos;a jamais eu de superviseur : affectez-en un d&apos;abord.
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">Montant (FCFA)</label>
            <Input
              type="number"
              inputMode="numeric"
              value={montant}
              onChange={(e) => setMontant(e.target.value)}
              placeholder="Montant du paiement"
              min={1}
              required
              className="w-full"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">Description / Motif</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex : Frais de déplacement, prime, carburant..."
              required
              className="w-full px-3 py-2 border rounded-lg bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-700 text-sm focus:ring-[#d61353]"
              rows={3}
            />
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 dark:border-gray-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 transition font-medium max-sm:h-11 max-sm:flex-1"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={loading || !complet}
              className="flex items-center gap-2 px-4 py-2 text-sm rounded-lg bg-[#d61353] hover:bg-[#b01044] text-white disabled:opacity-50 transition font-medium max-sm:h-11 max-sm:flex-1"
            >
              {loading ? "Création..." : (
                <>
                  <Save className="w-4 h-4" /> Enregistrer
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
