/**
 * Rapport client GLOBAL (services sans véhicule) : fusion des rapports de chaque période — campagne
 * d'origine + tous ses renouvellements — en un seul jeu de données pour CampaignReport.
 * Fonctions pures (aucun accès base) : le chargement est dans rapportCampagneGlobal.ts.
 */
import type { DonneesRapportCampagne } from "@/lib/business/rapportCampagne";
import type { FicheSaisie } from "@/lib/fiche-suivi";

/** Valeurs sans doublon (insensible à la casse), dans l'ordre de première apparition. */
export const sansDoublon = (valeurs: (string | null | undefined)[]) => {
    const vus = new Map<string, string>();
    for (const v of valeurs) {
        const t = v?.trim();
        if (t && !vus.has(t.toLowerCase())) vus.set(t.toLowerCase(), t);
    }
    return [...vus.values()];
};

type PrestataireRapport = DonneesRapportCampagne["prestataires"][number];

export interface PeriodeRapport {
    id: string;
    nom: string;
    /** « Campagne initiale », puis le nom du renouvellement. */
    libelle: string;
    dateDebut: Date | string | null;
    dateFin: Date | string | null;
    dureeJours: number | null;
    statut: string | null;
    /** Prestataires réellement mobilisés sur la période (affectations annulées exclues). */
    nbAgents: number;
    montant: number;
    /** Toutes les affectations de la période (les cartes « preuves » filtrent les annulées). */
    prestataires: PrestataireRapport[];
}

const montant = (p: PrestataireRapport) => p.montantAPayer ?? p.paiementFinal ?? 0;
const realise = (p: PrestataireRapport) => p.statut !== "ANNULE";
const temps = (d: Date | string | null | undefined) => (d ? new Date(d).getTime() : NaN);

/** Les heures sont au format « 08h30 » (zéros en tête) : l'ordre alphabétique est l'ordre horaire. */
const extreme = (valeurs: (string | null | undefined)[], sens: "min" | "max") => {
    const liste = valeurs.filter((v): v is string => !!v).sort();
    return liste.length ? (sens === "min" ? liste[0] : liste[liste.length - 1]) : null;
};

/**
 * Une ligne par personne sur toute la durée : montants additionnés, nombre de périodes, et la photo
 * de la période la plus récente qui en a une. Les personnes dont toutes les affectations sont
 * annulées sont exclues (elles n'ont rien réalisé).
 */
export function fusionnerPrestataires(periodes: Pick<PeriodeRapport, "prestataires">[]) {
    const parPersonne = new Map<string, PrestataireRapport & { nbPeriodes: number }>();
    for (const periode of periodes) {
        for (const p of periode.prestataires.filter(realise)) {
            const cle = p.idPrestataire;
            const deja = parPersonne.get(cle);
            if (!deja) {
                parPersonne.set(cle, { ...p, montantAPayer: montant(p), nbPeriodes: 1 });
                continue;
            }
            parPersonne.set(cle, {
                ...deja,
                ...p,
                photo: p.photo ?? deja.photo,
                paiementBase: (deja.paiementBase ?? 0) + (p.paiementBase ?? 0),
                paiementFinal: (deja.paiementFinal ?? 0) + (p.paiementFinal ?? 0),
                montantAPayer: (deja.montantAPayer ?? 0) + montant(p),
                sanction: (deja.sanction ?? 0) + (p.sanction ?? 0),
                dateAssignation: deja.dateAssignation,
                nbPeriodes: deja.nbPeriodes + 1,
            });
        }
    }
    return [...parPersonne.values()];
}

/**
 * @param periodes rapports de chaque période, la campagne d'origine en premier puis par date de début.
 * @param saisieGlobale fiche saisie pour le rapport global (table fiches_suivi_globales), ou null.
 */
export function fusionnerRapportGlobal(periodes: DonneesRapportCampagne[], saisieGlobale: FicheSaisie | null) {
    if (periodes.length === 0) throw new Error("Aucune période à fusionner");
    const [origine] = periodes;
    const derniere = periodes[periodes.length - 1];

    const listePeriodes: PeriodeRapport[] = periodes.map((d, i) => {
        const realises = d.prestataires.filter(realise);
        return {
            id: d.campagne.id,
            nom: d.campagne.nom,
            libelle: i === 0 ? "Campagne initiale" : d.campagne.nom,
            dateDebut: d.campagne.dateDebut,
            dateFin: d.campagne.dateFin,
            dureeJours: d.kpis.dureejours,
            statut: d.campagne.status,
            nbAgents: realises.length,
            montant: realises.reduce((s, p) => s + montant(p), 0),
            prestataires: d.prestataires,
        };
    });

    const prestataires = fusionnerPrestataires(listePeriodes);

    const debuts = periodes.map((d) => temps(d.campagne.dateDebut)).filter((t) => !Number.isNaN(t));
    const fins = periodes.map((d) => temps(d.campagne.dateFin)).filter((t) => !Number.isNaN(t));
    const dateDebut = debuts.length ? new Date(Math.min(...debuts)) : origine.campagne.dateDebut;
    const dateFin = fins.length ? new Date(Math.max(...fins)) : derniere.campagne.dateFin;

    const fiches = periodes.map((d) => d.fiche).filter((f): f is NonNullable<typeof f> => !!f);
    const fiche = fiches.length
        ? {
              client: fiches[0].client,
              lieux: sansDoublon(fiches.flatMap((f) => f.lieux)),
              heureDebut: extreme(fiches.map((f) => f.heureDebut), "min"),
              heureFin: extreme(fiches.map((f) => f.heureFin), "max"),
              // Superviseur de la période la plus récente
              superviseur: [...fiches].reverse().find((f) => f.superviseur)?.superviseur ?? null,
              nbAgents: prestataires.length,
              materiel: sansDoublon(fiches.flatMap((f) => f.materiel)),
              etatApres: sansDoublon(fiches.flatMap((f) => f.etatApres)),
              quantite: fiches.some((f) => f.quantite != null)
                  ? fiches.reduce((s, f) => s + (f.quantite ?? 0), 0)
                  : null,
              itineraires: sansDoublon(fiches.flatMap((f) => f.itineraires)),
              photos: fiches.some((f) => f.photos),
              videos: fiches.some((f) => f.videos),
              saisie: saisieGlobale,
          }
        : null;

    const somme = (cle: "budgetTotal" | "totalPaye" | "totalPenalites" | "totalDommages" | "totalFichiers") =>
        periodes.reduce((s, d) => s + (d.kpis[cle] ?? 0), 0);
    const budgetTotal = somme("budgetTotal");
    const totalPaye = somme("totalPaye");
    const durees = periodes.map((d) => d.kpis.dureejours).filter((n): n is number => n != null);

    return {
        ...origine,
        campagne: { ...origine.campagne, dateDebut, dateFin },
        fiche,
        kpis: {
            ...origine.kpis,
            totalPrestataires: prestataires.length,
            tauxCouverture:
                origine.kpis.nbPrestatairesCible && origine.kpis.nbPrestatairesCible > 0
                    ? Math.round((prestataires.length / origine.kpis.nbPrestatairesCible) * 100)
                    : null,
            budgetTotal,
            totalPaye,
            resteAPayer: Math.max(0, budgetTotal - totalPaye),
            totalPenalites: somme("totalPenalites"),
            dureejours: durees.length ? durees.reduce((s, n) => s + n, 0) : null,
            totalDommages: somme("totalDommages"),
            totalFichiers: somme("totalFichiers"),
        },
        prestataires,
        // Sans véhicule : les preuves sont les photos des cartes prestataires, par période
        visualEvidence: [],
        periodes: listePeriodes,
        global: { nbRenouvellements: periodes.length - 1 },
    };
}

export type DonneesRapportGlobal = ReturnType<typeof fusionnerRapportGlobal>;
