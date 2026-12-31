"use client";

import { useState } from "react";
import { FileSpreadsheet, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "react-toastify";

interface Affectation {
  prestataire: {
    id_prestataire: string;
    nom?: string;
    prenom?: string;
    contact?: string;
    service?: { nom?: string } | null;
  };
  paiement?: Array<{
    id_paiement?: string;
    paiement_base?: number;
    sanction_montant?: number;
    paiement_final?: number;
    date_paiement?: string | null;
    statut_paiement?: boolean;
    transactions?: Array<{ montant: number; date_transaction?: string; created_at?: string }>;
  }> | null;
  date_creation?: string;
  date_fin?: string;
  status?: string;
}

interface DownloadExcelButtonProps {
  campagneNom: string;
  affectations: Affectation[] | null;
}

export default function DownloadExcelButton({
  campagneNom,
  affectations,
}: DownloadExcelButtonProps) {
  const [isGenerating, setIsGenerating] = useState(false);

  const handleDownload = async () => {
    if (!affectations || affectations.length === 0) {
      toast.info("Aucun prestataire à exporter.");
      return;
    }

    setIsGenerating(true);
    try {
      // Chargé au clic : inutile tant qu'on n'exporte pas
      const XLSX = await import("xlsx");

      // 1. Préparation des données pour Excel
      const titleRow = [`Liste des prestataires assignés à la campagne ${campagneNom}`];
      const headers = [
        "Nom du prestataire",
        "Date d'affectation",
        "Date de fin",
        "Montant dû",
        "Pénalités",
        "Montant payé",
        "Date Paiement Enregistrée",
        "Date Dernier Paiement",
        "Solde restant",
      ];

      const dataRows = affectations.map((a) => {
        const nomComplet = `${a.prestataire?.nom || ""} ${a.prestataire?.prenom || ""}`.trim();
        const dateAffectation = a.date_creation ? new Date(a.date_creation).toLocaleDateString("fr-FR") : "—";
        const dateFin = a.date_fin ? new Date(a.date_fin).toLocaleDateString("fr-FR") : "—";
        
        // Calcul des montants (somme de tous les paiements multiples)
        let paiementBase = 0;
        let paiementFinal = 0;
        let penalite = 0;
        let totalPaye = 0;

        let datePaiementEnregree: string | null = null; // explicit date_paiement from payment records
        let dateDernierTransaction: string | null = null; // latest transaction date across all payments

        if (a.paiement && a.paiement.length > 0) {
          a.paiement.forEach(p => {
            paiementBase += p.paiement_base ?? 0;
            paiementFinal += p.paiement_final ?? 0;
            penalite += p.sanction_montant ?? 0;
            if (p.transactions) {
              totalPaye += p.transactions.reduce((sum, t) => sum + (t.montant ?? 0), 0);

              // find latest transaction date among these transactions
              p.transactions.forEach(t => {
                              const txDate = t.date_transaction || t.created_at;
                              if (txDate) {
                                if (!dateDernierTransaction || new Date(txDate) > new Date(dateDernierTransaction)) {
                                  dateDernierTransaction = txDate;
                                }
                              }
                            });
                          }
                          // prefer the first found explicit date_paiement (assumed recorded payment date)
                          if (!datePaiementEnregree && p.date_paiement) datePaiementEnregree = p.date_paiement;
                        });
                      }

        // Solde restant
        const reste = Math.max(0, (paiementFinal || 0) - totalPaye);

        return [
          nomComplet,
          dateAffectation,
          dateFin,
          paiementBase,
          penalite,
          totalPaye,
          datePaiementEnregree ? new Date(datePaiementEnregree).toLocaleDateString("fr-FR") : "—",
          dateDernierTransaction ? new Date(dateDernierTransaction).toLocaleDateString("fr-FR") : "—",
          reste,
        ];
      });

      // 2. Création de la feuille Excel (Worksheet)
      const wsData = [
        titleRow,
        [], // Ligne vide pour aérer
        headers,
        ...dataRows,
      ];

      const ws = XLSX.utils.aoa_to_sheet(wsData);

      // 3. Mise en forme des cellules et fusions (merge title across all columns)
      ws["!merges"] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: headers.length - 1 } },
      ];

      // Largeurs des colonnes (wch = width in characters)
      ws["!cols"] = [
        { wch: 30 }, // Nom du prestataire
        { wch: 18 }, // Date d'affectation
        { wch: 18 }, // Date de fin
        { wch: 15 }, // Montant dû
        { wch: 12 }, // Pénalités
        { wch: 15 }, // Montant payé
        { wch: 22 }, // Date Paiement Enregistrée
        { wch: 22 }, // Date Dernier Paiement
        { wch: 15 }, // Solde restant
      ];

      // Formater les cellules numériques (Devise XOF ou Standard)
      const range = XLSX.utils.decode_range(ws["!ref"] || "A1:I1");
      for (let R = 3; R <= range.e.r; ++R) {
        // Montants numériques : colonnes D(3), E(4), F(5), I(8)
        const numericCols = [3, 4, 5, 8]; // paiementBase, penalite, totalPaye, reste
        numericCols.forEach((C) => {
          const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
          if (ws[cellRef]) {
            ws[cellRef].t = "n";
            ws[cellRef].z = '#,##0" F CFA"';
          }
        });
      }

      // 4. Création du classeur (Workbook) et téléchargement
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Prestataires");

      const excelBuffer = XLSX.write(wb, { bookType: "xlsx", type: "array" });
      const data = new Blob([excelBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });

      const url = URL.createObjectURL(data);
      const a = document.createElement("a");
      a.href = url;
      const safeCampagneNom = campagneNom.replace(/[^a-z0-9]/gi, "_").toLowerCase();
      a.download = `prestataires-${safeCampagneNom}-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast.success("Fichier Excel généré et téléchargé avec succès !");
    } catch (err) {
      console.error("Erreur lors de la génération Excel :", err);
      toast.error("Erreur lors de la génération du fichier Excel.");
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <Button
      onClick={handleDownload}
      disabled={isGenerating}
      variant="outline"
      className="flex items-center gap-2 border-emerald-600 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/20 hover:text-emerald-700"
    >
      {isGenerating ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin" />
          Génération...
        </>
      ) : (
        <>
          <FileSpreadsheet className="w-4 h-4" />
          Export Excel
        </>
      )}
    </Button>
  );
}
