"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

// Événement non standard (Chrome / Edge) : pas encore dans les types du DOM.
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export type ModeInstallation =
  | "aucun"   // déjà installée, ou navigateur qui ne sait pas installer : on n'affiche rien
  | "invite"  // Chrome / Edge : la fenêtre d'installation du système peut être ouverte
  | "ios";    // Safari sur iPhone / iPad : installation manuelle (Partager → Sur l'écran d'accueil)

function estInstallee(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function estSafariIos(): boolean {
  const ua = navigator.userAgent;
  // iPadOS se présente comme un Mac : on le reconnaît à l'écran tactile.
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  // Chrome, Firefox, Edge… sur iOS n'offrent pas tous « Sur l'écran d'accueil » : Safari seulement.
  return ios && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
}

const sansAbonnement = () => () => {};

/** Dit si l'on peut proposer « Installer l'application », et comment. */
export function useInstallApp() {
  // Détection côté navigateur seulement (false au rendu serveur, sans écart d'hydratation).
  const safariIos = useSyncExternalStore(sansAbonnement, () => !estInstallee() && estSafariIos(), () => false);
  const [invite, setInvite] = useState<BeforeInstallPromptEvent | null>(null);
  const [installee, setInstallee] = useState(false);

  useEffect(() => {
    const surInvite = (e: Event) => {
      e.preventDefault(); // garde l'invite pour notre bouton au lieu de la bannière du navigateur
      setInvite(e as BeforeInstallPromptEvent);
    };
    const surInstallee = () => { setInvite(null); setInstallee(true); };

    window.addEventListener("beforeinstallprompt", surInvite);
    window.addEventListener("appinstalled", surInstallee);
    return () => {
      window.removeEventListener("beforeinstallprompt", surInvite);
      window.removeEventListener("appinstalled", surInstallee);
    };
  }, []);

  /** Ouvre la fenêtre d'installation du système (mode « invite » seulement). */
  const installer = useCallback(async () => {
    if (!invite) return;
    await invite.prompt();
    await invite.userChoice;
    // Une invite ne sert qu'une fois ; si refusée, le navigateur en renverra une plus tard.
    setInvite(null);
  }, [invite]);

  const mode: ModeInstallation = installee ? "aucun" : invite ? "invite" : safariIos ? "ios" : "aucun";
  return { mode, installer };
}
