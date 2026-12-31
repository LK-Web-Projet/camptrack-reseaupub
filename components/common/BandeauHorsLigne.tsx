"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CloudUpload, WifiOff } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { permissionsPourPage } from "@/lib/rbac/pagePermissions";
import { EVENEMENT_ENVOIS, listerEnvois } from "@/lib/business/envoiCapture";
import { EVENEMENT_FILE, listerActions, type ActionGardee } from "@/lib/business/fileAttente";
import SaisiesEnAttente from "@/components/common/SaisiesEnAttente";

function abonnerReseau(surChangement: () => void) {
  window.addEventListener("online", surChangement);
  window.addEventListener("offline", surChangement);
  return () => {
    window.removeEventListener("online", surChangement);
    window.removeEventListener("offline", surChangement);
  };
}

/** Ce que ce compte garde sur l'appareil, relu à chaque `evenement`. `lister` doit être stable. */
function useGardes<T>(idUtilisateur: string | undefined, lister: (id: string) => Promise<T[]>, evenement: string): T[] {
  const [gardes, setGardes] = useState<T[]>([]);

  useEffect(() => {
    if (!idUtilisateur) return;
    let actif = true;
    const relire = () => {
      void lister(idUtilisateur).then((l) => { if (actif) setGardes(l); });
    };
    relire();
    window.addEventListener(evenement, relire);
    // Envoyés depuis un autre onglet
    document.addEventListener("visibilitychange", relire);
    return () => {
      actif = false;
      window.removeEventListener(evenement, relire);
      document.removeEventListener("visibilitychange", relire);
    };
  }, [idUtilisateur, lister, evenement]);

  return gardes;
}

const compte = (n: number, un: string, plusieurs: string) => (n === 0 ? null : n === 1 ? `1 ${un}` : `${n} ${plusieurs}`);

/** En haut de chaque écran : réseau absent, photos et saisies qui attendent leur envoi. */
export default function BandeauHorsLigne() {
  const { user, serveurInjoignable, hasPermission } = useAuth();
  const enLigne = useSyncExternalStore(abonnerReseau, () => navigator.onLine, () => true);
  const photos = useGardes(user?.id_user, listerEnvois, EVENEMENT_ENVOIS).length;
  const actions = useGardes<ActionGardee>(user?.id_user, listerActions, EVENEMENT_FILE);
  const [listeOuverte, setListeOuverte] = useState(false);
  const surCapture = usePathname() === "/capture";

  const horsLigne = !enLigne || serveurInjoignable;
  const refusees = actions.filter((a) => a.refus).length;
  const resume = [
    // Avec du réseau, Capture montre déjà ses envois un par un
    horsLigne || !surCapture ? compte(photos, "photo en attente d'envoi", "photos en attente d'envoi") : null,
    compte(actions.length - refusees, "saisie en attente d'envoi", "saisies en attente d'envoi"),
    compte(refusees, "saisie refusée", "saisies refusées"),
  ].filter(Boolean).join(" · ");
  // La liste ouverte reste affichée, même si la dernière saisie vient de partir
  if (!horsLigne && !resume && !listeOuverte) return null;

  // Les photos ne partent que si l'écran Capture est ouvert
  const versCapture = photos > 0 && !surCapture && !!permissionsPourPage("/capture")?.some(hasPermission);
  const Icone = horsLigne ? WifiOff : CloudUpload;
  const lienClass = "shrink-0 inline-flex items-center min-h-11 md:min-h-8 px-2 font-semibold underline underline-offset-2";

  return (
    <div
      role="status"
      className="flex items-center gap-2.5 px-4 sm:px-6 py-2 text-sm bg-amber-50 text-amber-900 border-b border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-900"
    >
      <Icone className="w-4 h-4 shrink-0" aria-hidden="true" />
      <p className="flex-1 min-w-0">
        {horsLigne && (
          <>
            <span className="font-semibold">{enLigne ? "Serveur injoignable." : "Hors ligne."}</span>{" "}
            Les données affichées peuvent être incomplètes.{" "}
          </>
        )}
        {resume && <span className="font-semibold">{resume}</span>}
      </p>
      {versCapture && (
        <Link href="/capture" className={lienClass}>
          {actions.length > 0 ? "Photos" : horsLigne ? "Voir" : "Envoyer"}
        </Link>
      )}
      {actions.length > 0 && (
        <button type="button" onClick={() => setListeOuverte(true)} className={lienClass}>
          Saisies
        </button>
      )}
      <SaisiesEnAttente actions={actions} ouvert={listeOuverte} onFermer={() => setListeOuverte(false)} />
    </div>
  );
}
