"use client";

import { useEffect } from "react";
import { toast } from "react-toastify";
import { useAuth } from "@/app/context/AuthContext";
import { envoyerFile, EVENEMENT_FILE_ENVOYER } from "@/lib/business/fileAttente";

const INTERVALLE_MS = 30000;

/** Envoie les saisies gardées dès que possible, quel que soit l'écran ouvert. */
export default function SynchroFile() {
  const { user, apiClient } = useAuth();
  const idUtilisateur = user?.id_user;

  useEffect(() => {
    if (!idUtilisateur) return;
    const envoyer = async () => {
      if (!navigator.onLine || document.visibilityState !== "visible") return;
      const { envoyees, refusees } = await envoyerFile(idUtilisateur, apiClient);
      if (envoyees > 0) {
        toast.success(envoyees === 1 ? "1 saisie faite hors ligne a été envoyée" : `${envoyees} saisies faites hors ligne ont été envoyées`);
      }
      if (refusees > 0) {
        toast.error(refusees === 1 ? "1 saisie faite hors ligne a été refusée" : `${refusees} saisies faites hors ligne ont été refusées`);
      }
    };
    void envoyer();
    // Le navigateur ne signale pas toujours le retour du réseau, ni celui du serveur
    const minuterie = setInterval(envoyer, INTERVALLE_MS);
    window.addEventListener("online", envoyer);
    window.addEventListener(EVENEMENT_FILE_ENVOYER, envoyer);
    document.addEventListener("visibilitychange", envoyer);
    return () => {
      clearInterval(minuterie);
      window.removeEventListener("online", envoyer);
      window.removeEventListener(EVENEMENT_FILE_ENVOYER, envoyer);
      document.removeEventListener("visibilitychange", envoyer);
    };
  }, [idUtilisateur, apiClient]);

  return null;
}
