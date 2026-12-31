/** Le serveur n'a pas répondu (coupure, panne) : à distinguer d'un refus ou d'une session expirée. */
export class ErreurReseau extends Error {}
