import { AlertTriangle } from "lucide-react";

interface Props {
  className?: string;
  /** Version compacte (une ligne de tableau, un sélecteur) : icône + texte réduits, sans fond. */
  compact?: boolean;
}

// Badge réutilisé partout où une campagne sans proforma liée doit être signalée (tableau, détail,
// sélecteur de lot, compteur du tableau de bord) — clignote (animate-pulse) pour attirer l'oeil.
export default function AlerteSansProforma({ className = "", compact = false }: Props) {
  return (
    <span
      title="Cette campagne n'est liée à aucune proforma"
      className={`inline-flex items-center gap-1 shrink-0 font-semibold text-red-600 dark:text-red-400 animate-pulse ${
        compact ? "text-[10px]" : "text-xs"
      } ${className}`}
    >
      <AlertTriangle className={compact ? "w-3 h-3" : "w-3.5 h-3.5"} />
      Sans proforma
    </span>
  );
}
