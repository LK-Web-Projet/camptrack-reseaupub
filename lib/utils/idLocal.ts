/** Identifiant créé sur l'appareil, donné au serveur (`id_envoi`) pour qu'un second envoi ne crée pas de doublon. */
export function idLocal(): string {
  // randomUUID n'existe pas hors HTTPS
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}
