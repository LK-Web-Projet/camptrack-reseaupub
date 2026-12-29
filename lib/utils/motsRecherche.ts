/** Mots d'une recherche libre : « Dossou Koffi » doit trouver le nom ET le prénom, dans n'importe quel ordre. */
export function motsRecherche(texte: string | null | undefined): string[] {
  return (texte ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 6);
}
