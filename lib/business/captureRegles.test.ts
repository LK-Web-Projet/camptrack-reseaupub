import { describe, it, expect } from "vitest";
import {
  datePriseRetenue,
  fenetreCapture,
  JOURS_APRES_FIN,
  typeCaptureAutorise,
  typesCaptureProposes,
} from "./captureRegles";

describe("écran Capture : règles", () => {
  it("propose les campagnes commencées aujourd'hui (heure du Bénin) et finies depuis 7 jours au plus", () => {
    // 9 décembre 2026, 23:30 au Bénin = 22:30 UTC
    const maintenant = new Date("2026-12-09T22:30:00Z");
    const { debutAuPlusTard, finAuPlusTot } = fenetreCapture(maintenant);
    expect(debutAuPlusTard.toISOString()).toBe("2026-12-09T22:59:59.999Z");
    // Début du 9 décembre au Bénin (8 décembre 23:00 UTC), moins 7 jours
    expect(JOURS_APRES_FIN).toBe(7);
    expect(finAuPlusTot.toISOString()).toBe("2026-12-01T23:00:00.000Z");
  });

  it("garde la date du téléphone quand elle est plausible", () => {
    const maintenant = new Date("2026-12-09T10:00:00Z");
    expect(datePriseRetenue("2026-12-09T09:55:00Z", maintenant).toISOString()).toBe("2026-12-09T09:55:00.000Z");
  });

  it("remplace une date absente, illisible, dans le futur ou trop ancienne par l'heure du serveur", () => {
    const maintenant = new Date("2026-12-09T10:00:00Z");
    expect(datePriseRetenue(undefined, maintenant)).toBe(maintenant);
    expect(datePriseRetenue("pas une date", maintenant)).toBe(maintenant);
    expect(datePriseRetenue("2026-12-09T11:00:00Z", maintenant)).toBe(maintenant);
    expect(datePriseRetenue("2026-10-01T10:00:00Z", maintenant)).toBe(maintenant);
  });
});

describe("écran Capture : types proposés selon la campagne", () => {
  it("retire l'incident et « Autre » partout, et l'arrêt de rapport des campagnes avec véhicule", () => {
    const avec = typesCaptureProposes(true).map((t) => t.code);
    const sans = typesCaptureProposes(false).map((t) => t.code);
    expect(avec).toEqual(["PHOTO_TERRAIN", "AFFICHE_PRESTATAIRE", "VERIFICATION_MATERIEL"]);
    expect(sans).toEqual(["PHOTO_TERRAIN", "AFFICHE_PRESTATAIRE", "VERIFICATION_MATERIEL", "ARRET_RAPPORT"]);
    expect(typeCaptureAutorise("INCIDENT", false)).toBe(false);
    expect(typeCaptureAutorise("AUTRE", true)).toBe(false);
    expect(typeCaptureAutorise("AUTRE", false)).toBe(false);
    expect(typeCaptureAutorise("ARRET_RAPPORT", true)).toBe(false);
    expect(typeCaptureAutorise("INCONNU", false)).toBe(false);
  });
});
