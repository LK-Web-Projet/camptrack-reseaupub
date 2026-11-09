import { describe, it, expect } from "vitest";
import { prochainCodeService } from "./serviceCode";
import { normaliserFamille, famillesCompatibles } from "./familleService";

describe("prochainCodeService", () => {
  it("commence à SRV-001", () => {
    expect(prochainCodeService([])).toBe("SRV-001");
  });

  it("prend le plus grand numéro, même avec un trou", () => {
    expect(prochainCodeService(["SRV-001", "SRV-004", "SRV-002"])).toBe("SRV-005");
  });

  it("ignore les codes mal formés", () => {
    expect(prochainCodeService(["SRV-ABC", null, "XYZ-009", "SRV-003"])).toBe("SRV-004");
  });

  it("dépasse 999 sans tronquer", () => {
    expect(prochainCodeService(["SRV-999"])).toBe("SRV-1000");
  });
});

describe("familles", () => {
  it("normalise la saisie", () => {
    expect(normaliserFamille(" mini bus ")).toBe("MINI_BUS");
    expect(normaliserFamille("Vélo")).toBe("VELO");
    expect(normaliserFamille("")).toBe("POLYVALENT");
  });

  it("n'autorise que la même famille", () => {
    expect(famillesCompatibles("POLYVALENT", "polyvalent")).toBe(true);
    expect(famillesCompatibles("POLYVALENT", "TRICYCLE")).toBe(false);
    expect(famillesCompatibles("VTC", "MINIBUS")).toBe(false);
  });
});
