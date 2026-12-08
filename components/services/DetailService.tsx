"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";
import { ArrowLeft, Briefcase, Settings2, RefreshCw, Car, Coins } from "lucide-react";
import ServiceChampsRapportManager from "@/components/services/ServiceChampsRapportManager";
import type { ServiceChampRapport } from "@/components/services/ServiceChampRapportFormModal";
import ServiceChampsPrestataireManager from "@/components/services/ServiceChampsPrestataireManager";
import type { ServiceChampPrestataire } from "@/components/services/ServiceChampPrestataireFormModal";
import MaterielsServiceManager from "@/components/services/MaterielsServiceManager";
import type { MaterielService } from "@/components/services/MaterielServiceFormModal";
import CoverImageManager from "@/components/common/CoverImageManager";
import { getServiceCoverImage } from "@/lib/pdf-service-map";

type ModeRapportService = "INSTALLATION_SIMPLE" | "DEPLOIEMENT_JOURNALIER" | "VISITE_PONCTUELLE";

interface ServiceDetail {
  id_service: string;
  code: string;
  famille: string;
  nom: string;
  description: string | null;
  image_couverture?: string | null;
  mode_rapport: ModeRapportService;
  mot_renouvellement: string | null;
  necessite_vehicule: boolean;
  tarif_journalier_superviseur?: number;
  created_at: string;
  champs_rapport: ServiceChampRapport[];
  champs_prestataire: ServiceChampPrestataire[];
  materiels_service: MaterielService[];
  campagnes: Array<{ id_campagne: string }>;
  prestataires: Array<{ id_prestataire: string }>;
}

const MOT_RENOUVELLEMENT_DEFAUT = "Renouvellement";
const MOT_RENOUVELLEMENT_SUGGESTIONS = ["Renouvellement", "Jours"];

const MODE_OPTIONS: Array<{ value: ModeRapportService; label: string; description: string }> = [
  {
    value: "INSTALLATION_SIMPLE",
    label: "Installation simple (par défaut)",
    description: "Rapport standard basé sur les prestataires affectés (plaques, paiements) — ex: tricycles.",
  },
  {
    value: "DEPLOIEMENT_JOURNALIER",
    label: "Déploiement journalier",
    description: "Un rapport par jour de déploiement (heures, arrêts, photos, champs personnalisés), agrégé en rapport global — ex: vélos publicitaires.",
  },
  {
    value: "VISITE_PONCTUELLE",
    label: "Visite ponctuelle",
    description: "Rapport journalier sur un lieu fixe par défaut (ex: distribution de flyers) — peut aussi inclure plusieurs arrêts et un itinéraire si l'équipe se déplace.",
  },
];

export default function DetailService({ id }: { id: string }) {
  const { apiClient, hasPermission } = useAuth();
  const peutModifier = hasPermission("services.modification");

  const [service, setService] = useState<ServiceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingMode, setSavingMode] = useState(false);
  const [motRenouvellementInput, setMotRenouvellementInput] = useState(MOT_RENOUVELLEMENT_DEFAUT);
  const [savingMotRenouvellement, setSavingMotRenouvellement] = useState(false);
  const [savingNecessiteVehicule, setSavingNecessiteVehicule] = useState(false);
  const [tarifSuperviseurInput, setTarifSuperviseurInput] = useState<number>(0);
  const [savingTarifSuperviseur, setSavingTarifSuperviseur] = useState(false);
  const [applyingTarifSuperviseur, setApplyingTarifSuperviseur] = useState(false);

  const fetchService = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient(`/api/services/${id}`);
      if (!res.ok) throw new Error("Service introuvable");
      const data = await res.json();
      setService(data.service);
      setMotRenouvellementInput(data.service.mot_renouvellement || MOT_RENOUVELLEMENT_DEFAUT);
      setTarifSuperviseurInput(data.service.tarif_journalier_superviseur ?? 0);
    } catch {
      toast.error("Impossible de charger le service");
    } finally {
      setLoading(false);
    }
  }, [apiClient, id]);

  useEffect(() => { fetchService(); }, [fetchService]);

  async function handleModeChange(mode: ModeRapportService) {
    if (!service || mode === service.mode_rapport) return;
    setSavingMode(true);
    try {
      const res = await apiClient(`/api/services/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode_rapport: mode }),
      });
      if (!res.ok) throw new Error("Erreur lors de la mise à jour");
      toast.success("Mode de rapport mis à jour");
      fetchService();
    } catch {
      toast.error("Erreur lors de la mise à jour du mode de rapport");
    } finally {
      setSavingMode(false);
    }
  }

  async function handleMotRenouvellementSave() {
    if (!service) return;
    const valeur = motRenouvellementInput.trim();
    if (!valeur) { toast.error("Le mot ne peut pas être vide"); return; }
    if (valeur === (service.mot_renouvellement || MOT_RENOUVELLEMENT_DEFAUT)) return;
    setSavingMotRenouvellement(true);
    try {
      const res = await apiClient(`/api/services/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mot_renouvellement: valeur }),
      });
      if (!res.ok) throw new Error("Erreur lors de la mise à jour");
      toast.success("Mot de renouvellement mis à jour");
      fetchService();
    } catch {
      toast.error("Erreur lors de la mise à jour du mot de renouvellement");
    } finally {
      setSavingMotRenouvellement(false);
    }
  }

  async function handleNecessiteVehiculeChange(value: boolean) {
    if (!service || value === service.necessite_vehicule) return;
    setSavingNecessiteVehicule(true);
    try {
      const res = await apiClient(`/api/services/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ necessite_vehicule: value }),
      });
      if (!res.ok) throw new Error("Erreur lors de la mise à jour");
      toast.success("Type de prestataire mis à jour");
      fetchService();
    } catch {
      toast.error("Erreur lors de la mise à jour du type de prestataire");
    } finally {
      setSavingNecessiteVehicule(false);
    }
  }

  function annoncerPaiementsSuperviseur(r: { mis_a_jour: number; factures_ignores: number }) {
    if (r.mis_a_jour > 0) toast.success(`${r.mis_a_jour} paiement(s) superviseur en attente recalculé(s) avec ce tarif`);
    else toast.info("Aucun paiement superviseur en attente à recalculer");
    if (r.factures_ignores > 0) {
      toast.warning(`${r.factures_ignores} paiement(s) déjà rattaché(s) à une facture n'ont pas été modifiés : à régulariser à la main`);
    }
  }

  async function handleTarifSuperviseurSave() {
    if (!service) return;
    setSavingTarifSuperviseur(true);
    try {
      const res = await apiClient(`/api/services/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tarif_journalier_superviseur: Number(tarifSuperviseurInput) || 0 }),
      });
      if (!res.ok) throw new Error("Erreur lors de la mise à jour");
      const data = await res.json().catch(() => ({}));
      toast.success("Tarif journalier superviseur mis à jour");
      if (data.paiementsSuperviseur) annoncerPaiementsSuperviseur(data.paiementsSuperviseur);
      fetchService();
    } catch {
      toast.error("Erreur lors de la mise à jour du tarif");
    } finally {
      setSavingTarifSuperviseur(false);
    }
  }

  // Paiements déjà générés (ex. à 0 F avant que le tarif soit renseigné) : on leur applique le tarif actuel
  async function handleAppliquerTarifSuperviseur() {
    if (!service) return;
    if (!window.confirm(
      `Appliquer ${(service.tarif_journalier_superviseur ?? 0).toLocaleString("fr-FR")} F / jour à tous les paiements superviseur EN ATTENTE des campagnes de ce service ?

Les paiements déjà payés, annulés ou rattachés à une facture ne changent pas.`
    )) return;
    setApplyingTarifSuperviseur(true);
    try {
      const res = await apiClient(`/api/services/${id}/appliquer-tarif-superviseur`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Erreur lors de l'application du tarif");
      annoncerPaiementsSuperviseur(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de l'application du tarif");
    } finally {
      setApplyingTarifSuperviseur(false);
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
      </div>
    );
  }

  if (!service) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-6 text-center">
        <p className="text-sm text-gray-400">Service introuvable.</p>
        <Link href="/dashboard/services" className="text-[#d61353] text-sm hover:underline mt-2 inline-block">Retour aux services</Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6 space-y-6">
      <div>
        <Link href="/dashboard/services" className="inline-flex items-center gap-1.5 text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition mb-3">
          <ArrowLeft className="w-3.5 h-3.5" /> Retour aux services
        </Link>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
            <Briefcase className="w-5 h-5 text-[#d61353]" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900 dark:text-white">{service.nom}</h1>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-xs font-mono text-gray-500 dark:text-gray-400">{service.code}</span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-violet-50 text-violet-700 dark:bg-violet-900/20 dark:text-violet-400">
                Famille {service.famille}
              </span>
            </div>
            {service.description && <p className="text-xs text-gray-400 dark:text-gray-500">{service.description}</p>}
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 flex items-center justify-center">
              <Coins className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-gray-900 dark:text-white">Tarif journalier superviseur</h2>
              <p className="text-xs text-gray-400">Montant journalier versé au superviseur assigné aux campagnes utilisant ce service</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 max-w-md">
          <div className="relative flex-1">
            <input
              type="number" inputMode="numeric"
              min="0"
              step="500"
              disabled={!peutModifier || savingTarifSuperviseur}
              value={tarifSuperviseurInput}
              onChange={(e) => setTarifSuperviseurInput(Number(e.target.value))}
              className="w-full px-3 h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353] transition"
              placeholder="Ex: 5000"
            />
            <span className="absolute right-3 top-2 text-xs font-semibold text-gray-400">FCFA / jour</span>
          </div>
          {peutModifier && (
            <button
              type="button"
              onClick={handleTarifSuperviseurSave}
              disabled={savingTarifSuperviseur || tarifSuperviseurInput === (service.tarif_journalier_superviseur ?? 0)}
              className="px-4 h-9 bg-[#d61353] hover:bg-[#b01044] disabled:opacity-40 text-white text-xs font-semibold rounded-lg shadow-sm transition flex items-center gap-1.5"
            >
              {savingTarifSuperviseur && <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />}
              {savingTarifSuperviseur ? "Enregistrement..." : "Enregistrer"}
            </button>
          )}
        </div>
        {peutModifier && (service.tarif_journalier_superviseur ?? 0) > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAppliquerTarifSuperviseur}
              disabled={applyingTarifSuperviseur || savingTarifSuperviseur || tarifSuperviseurInput !== (service.tarif_journalier_superviseur ?? 0)}
              className="px-3 h-8 text-xs font-medium rounded-lg border border-[#d61353]/40 text-[#d61353] hover:bg-[#d61353]/5 disabled:opacity-40 transition flex items-center gap-1.5"
            >
              {applyingTarifSuperviseur && <span className="w-3 h-3 border-2 border-[#d61353]/30 border-t-[#d61353] rounded-full animate-spin" />}
              Appliquer ce tarif aux paiements en attente
            </button>
            <p className="text-xs text-gray-400">Pour les paiements déjà générés avec un ancien tarif (ou à 0 F).</p>
          </div>
        )}
      </div>

      <CoverImageManager
        title="Image de couverture par défaut du service"
        description="Cette image sera utilisée en page de garde pour les rapports de campagne liés à ce service lorsqu'aucune image de couverture spécifique à la campagne n'est téléversée."
        currentCoverUrl={service.image_couverture}
        fallbackCoverUrl={getServiceCoverImage(service.nom)}
        fallbackBadgeText="Image par défaut système"
        uploadEndpoint={`/api/services/${id}/cover`}
        deleteEndpoint={`/api/services/${id}/cover`}
        canEdit={peutModifier}
        onCoverUpdated={(newUrl) => setService((prev) => (prev ? { ...prev, image_couverture: newUrl } : null))}
      />

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-8 h-8 rounded-xl bg-[#d61353]/10 flex items-center justify-center">
            <Settings2 className="w-4 h-4 text-[#d61353]" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Mode de rapport</h2>
            <p className="text-xs text-gray-400">Détermine comment les rapports de campagne sont collectés pour ce service</p>
          </div>
        </div>

        <div className="space-y-2">
          {MODE_OPTIONS.map((opt) => (
            <label key={opt.value}
              className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition ${
                service.mode_rapport === opt.value
                  ? "border-[#d61353]/40 bg-[#d61353]/5"
                  : "border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/30"
              } ${!peutModifier ? "cursor-default" : ""}`}
            >
              <input
                type="radio"
                name="mode_rapport"
                className="mt-1 accent-[#d61353]"
                checked={service.mode_rapport === opt.value}
                disabled={!peutModifier || savingMode}
                onChange={() => handleModeChange(opt.value)}
              />
              <div>
                <p className="text-sm font-medium text-gray-900 dark:text-white">{opt.label}</p>
                <p className="text-xs text-gray-400">{opt.description}</p>
              </div>
            </label>
          ))}
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-8 h-8 rounded-xl bg-[#d61353]/10 flex items-center justify-center">
            <RefreshCw className="w-4 h-4 text-[#d61353]" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Mot de renouvellement</h2>
            <p className="text-xs text-gray-400">Mot utilisé dans le nom d&apos;une campagne renouvelée pour ce service (ex. &quot;Renouvellement 2&quot;, &quot;Jours 2&quot;)</p>
          </div>
        </div>

        <div className="flex items-center gap-2 mb-3">
          {MOT_RENOUVELLEMENT_SUGGESTIONS.map((mot) => (
            <button
              key={mot}
              type="button"
              disabled={!peutModifier || savingMotRenouvellement}
              onClick={() => setMotRenouvellementInput(mot)}
              className={`px-3 h-8 rounded-lg text-xs font-medium border transition ${
                motRenouvellementInput === mot
                  ? "border-[#d61353]/40 bg-[#d61353]/5 text-[#d61353]"
                  : "border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/30"
              } disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              {mot}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={motRenouvellementInput}
            disabled={!peutModifier || savingMotRenouvellement}
            onChange={(e) => setMotRenouvellementInput(e.target.value)}
            maxLength={30}
            placeholder="Mot personnalisé"
            className="flex-1 px-3 h-9 text-sm rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 disabled:opacity-50"
          />
          {peutModifier && (
            <button
              type="button"
              onClick={handleMotRenouvellementSave}
              disabled={savingMotRenouvellement || !motRenouvellementInput.trim()}
              className="px-4 h-9 rounded-lg text-xs font-semibold bg-[#d61353] hover:bg-[#b01044] text-white transition disabled:opacity-50"
            >
              Enregistrer
            </button>
          )}
        </div>
        <p className="text-xs text-gray-400 mt-2">
          Aperçu : &laquo; NomDeLaCampagne ({motRenouvellementInput.trim() || MOT_RENOUVELLEMENT_DEFAUT} 2) &raquo;
        </p>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-8 h-8 rounded-xl bg-[#d61353]/10 flex items-center justify-center">
            <Car className="w-4 h-4 text-[#d61353]" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Type de prestataire</h2>
            <p className="text-xs text-gray-400">Détermine si les champs véhicule (plaque, marque, modèle, couleur...) sont demandés pour ce service</p>
          </div>
        </div>

        <div className="space-y-2">
          {[
            { value: true, label: "Avec véhicule (par défaut)", description: "Le prestataire dispose d'un véhicule/support publicitaire — champs véhicule affichés (plaque, marque, modèle, couleur, état, équipe GPS)." },
            { value: false, label: "Sans véhicule", description: "Le prestataire est une personne sans véhicule — les champs véhicule sont masqués. Utilisez les champs personnalisés ci-dessous pour ce dont vous avez besoin (âge, sexe, niveau d'études...)." },
          ].map((opt) => (
            <label key={String(opt.value)}
              className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition ${
                service.necessite_vehicule === opt.value
                  ? "border-[#d61353]/40 bg-[#d61353]/5"
                  : "border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/30"
              } ${!peutModifier ? "cursor-default" : ""}`}
            >
              <input
                type="radio"
                name="necessite_vehicule"
                className="mt-1 accent-[#d61353]"
                checked={service.necessite_vehicule === opt.value}
                disabled={!peutModifier || savingNecessiteVehicule}
                onChange={() => handleNecessiteVehiculeChange(opt.value)}
              />
              <div>
                <p className="text-sm font-medium text-gray-900 dark:text-white">{opt.label}</p>
                <p className="text-xs text-gray-400">{opt.description}</p>
              </div>
            </label>
          ))}
        </div>
        {service.prestataires.length > 0 && (
          <p className="text-xs text-amber-600 dark:text-amber-400 mt-3">
            Ce service a déjà {service.prestataires.length} prestataire(s) — changer ce réglage ne
            supprime aucune donnée déjà saisie, seul l&apos;affichage des champs change.
          </p>
        )}
      </div>

      <ServiceChampsPrestataireManager idService={id} champs={service.champs_prestataire} onChanged={fetchService} />

      <MaterielsServiceManager idService={id} materiels={service.materiels_service} onChanged={fetchService} />

      {service.mode_rapport !== "INSTALLATION_SIMPLE" && (
        <ServiceChampsRapportManager idService={id} champs={service.champs_rapport} onChanged={fetchService} />
      )}
    </div>
  );
}
