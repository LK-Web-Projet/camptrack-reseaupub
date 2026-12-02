import { describe, it, expect, vi, beforeEach } from "vitest";

const deleteObject = vi.fn();
vi.mock("@/lib/storage", () => ({
  deleteObject: (...args: unknown[]) => deleteObject(...args),
}));

const { annulerAnalyse, archiverVideo, supprimerVideo } = await import("./videoAnalyse");

function construirePrisma(video: Record<string, unknown> | null) {
  return {
    video: {
      findUnique: vi.fn().mockResolvedValue(video),
      update: vi.fn().mockImplementation(({ data }: any) => Promise.resolve({ ...video, ...data })),
      delete: vi.fn().mockResolvedValue(undefined),
    },
    analyseVideo: {
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    $transaction: vi.fn().mockImplementation((ops: Promise<unknown>[]) => Promise.all(ops)),
  } as any;
}

beforeEach(() => {
  deleteObject.mockReset();
  deleteObject.mockResolvedValue(undefined);
});

describe("annulerAnalyse", () => {
  it("annule une analyse EN_ATTENTE et marque les AnalyseVideo associées ANNULEE", async () => {
    const prisma = construirePrisma({ id_video: "v1", statut_analyse: "EN_ATTENTE" });
    const video = await annulerAnalyse(prisma, "v1");
    expect(video.statut_analyse).toBe("ANNULEE");
    expect(prisma.analyseVideo.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { statut: "ANNULEE" } })
    );
  });

  it("annule aussi une analyse EN_COURS", async () => {
    const prisma = construirePrisma({ id_video: "v1", statut_analyse: "EN_COURS" });
    const video = await annulerAnalyse(prisma, "v1");
    expect(video.statut_analyse).toBe("ANNULEE");
  });

  it("refuse si l'analyse est déjà terminée", async () => {
    const prisma = construirePrisma({ id_video: "v1", statut_analyse: "TERMINEE" });
    await expect(annulerAnalyse(prisma, "v1")).rejects.toThrow(/plus annulable/);
  });

  it("refuse si la vidéo n'existe pas", async () => {
    const prisma = construirePrisma(null);
    await expect(annulerAnalyse(prisma, "inconnue")).rejects.toThrow(/non trouvée/);
  });
});

describe("archiverVideo", () => {
  it("archive une vidéo et horodate archivee_le", async () => {
    const prisma = construirePrisma({ id_video: "v1", archivee: false, archivee_le: null });
    const video = await archiverVideo(prisma, "v1", true);
    expect(video.archivee).toBe(true);
    expect(video.archivee_le).toBeInstanceOf(Date);
  });

  it("désarchive une vidéo et efface archivee_le", async () => {
    const prisma = construirePrisma({ id_video: "v1", archivee: true, archivee_le: new Date() });
    const video = await archiverVideo(prisma, "v1", false);
    expect(video.archivee).toBe(false);
    expect(video.archivee_le).toBeNull();
  });
});

describe("supprimerVideo", () => {
  it("supprime les objets R2 de la vidéo et de ses analyses puis la ligne en base", async () => {
    const prisma = construirePrisma({
      id_video: "v1",
      cle_stockage: "videos/v1/source.mp4",
      analyses: [{ cle_video_annotee: "analyses/v1/a1.mp4", cle_vignette: "analyses/v1/a1.jpg", cle_detections: null }],
    });
    await supprimerVideo(prisma, "v1");
    expect(deleteObject).toHaveBeenCalledWith("videos/v1/source.mp4");
    expect(deleteObject).toHaveBeenCalledWith("analyses/v1/a1.mp4");
    expect(deleteObject).toHaveBeenCalledWith("analyses/v1/a1.jpg");
    expect(prisma.video.delete).toHaveBeenCalledWith({ where: { id_video: "v1" } });
  });

  it("supprime la ligne en base même si le nettoyage R2 échoue (best-effort)", async () => {
    deleteObject.mockRejectedValue(new Error("bucket indisponible"));
    const prisma = construirePrisma({ id_video: "v1", cle_stockage: "videos/v1/source.mp4", analyses: [] });
    await supprimerVideo(prisma, "v1");
    expect(prisma.video.delete).toHaveBeenCalled();
  });

  it("refuse si la vidéo n'existe pas", async () => {
    const prisma = construirePrisma(null);
    await expect(supprimerVideo(prisma, "inconnue")).rejects.toThrow(/non trouvée/);
  });
});
