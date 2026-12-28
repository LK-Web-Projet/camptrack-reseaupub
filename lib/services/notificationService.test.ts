// @vitest-environment node
// Notifications de fin de campagne / d'affectation (audit du 2026-12-22) : journées à l'heure du Bénin
// (et non à minuit UTC = 01:00 au Bénin) et liens vers les vraies pages /dashboard/campagnes/{id}.
// Base simulée ; le résultat ne doit pas dépendre du fuseau de la machine (UTC en CI, UTC+1 en dev).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { NotificationRule } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { NotificationService } from './notificationService';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    campagne: { findMany: vi.fn() },
    prestataireCampagne: { findMany: vi.fn(), updateMany: vi.fn() },
    notification: { findFirst: vi.fn(), create: vi.fn() },
  },
}));

const p = prisma as any;

// 23/12 à 00:10 au Bénin = 22/12 23:10 UTC : en UTC on serait encore « le 22 ».
const MAINTENANT = new Date('2026-12-23T00:10:00+01:00');
// Journée du 23/12 au Bénin, en instants UTC
const DEBUT_23 = new Date('2026-12-22T23:00:00.000Z');
const FIN_23 = new Date('2026-12-23T22:59:59.999Z');
// Fin de campagne le 23/12 à 00:30 au Bénin (22/12 23:30 UTC)
const FIN_CAMPAGNE = new Date('2026-12-23T00:30:00+01:00');

const regle = {
  type: 'CAMPAIGN_EXPIRING',
  priority: 'HIGH',
  days_before: 0,
  title_template: 'Fin de {{nom_campagne}}',
  message_template: 'La campagne {{nom_campagne}} se termine le {{date_fin}}',
} as unknown as NotificationRule;

describe('NotificationService — jours du Bénin et liens', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(MAINTENANT);
    p.notification.findFirst.mockResolvedValue(null);
    p.notification.create.mockResolvedValue({});
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('cherche les campagnes qui finissent dans la journée du Bénin (00:00 → 23:59)', async () => {
    p.campagne.findMany.mockResolvedValue([]);

    await new NotificationService().generateCampaignNotifications(regle);

    const where = p.campagne.findMany.mock.calls[0][0].where;
    expect(where.date_fin.gte.toISOString()).toBe(DEBUT_23.toISOString());
    expect(where.date_fin.lte.toISOString()).toBe(FIN_23.toISOString());
    // La fin à 00:30 (heure du Bénin) est bien dans la fenêtre
    expect(FIN_CAMPAGNE >= where.date_fin.gte && FIN_CAMPAGNE <= where.date_fin.lte).toBe(true);
  });

  it('annonce la date de fin au jour du Bénin et renvoie vers la page de la campagne', async () => {
    p.campagne.findMany.mockResolvedValue([
      { id_campagne: 'c1', nom_campagne: 'Campagne Noël', date_fin: FIN_CAMPAGNE, id_superviseur: 's1', id_gestionnaire: 'g1' },
    ]);

    const n = await new NotificationService().generateCampaignNotifications(regle);

    expect(n).toBe(1);
    const data = p.notification.create.mock.calls[0][0].data;
    expect(data.message).toBe('La campagne Campagne Noël se termine le 23 décembre 2026');
    expect(data.action_url).toBe('/dashboard/campagnes/c1');
    expect(data.user_id).toBe('s1');
  });

  it("renvoie la notification d'affectation vers la page de la campagne", async () => {
    p.prestataireCampagne.findMany.mockResolvedValue([
      {
        id_campagne: 'c1',
        id_prestataire: 'p1',
        date_fin: FIN_CAMPAGNE,
        prestataire: { nom: 'DOSSOU', prenom: 'Koffi' },
        campagne: { nom_campagne: 'Campagne Noël', id_superviseur: 's1', id_gestionnaire: 'g1' },
      },
    ]);

    await new NotificationService().generateAssignmentNotifications({ ...regle, type: 'ASSIGNMENT_WEEK_BEFORE' });

    const where = p.prestataireCampagne.findMany.mock.calls[0][0].where;
    expect(where.date_fin.gte.toISOString()).toBe(DEBUT_23.toISOString());
    expect(where.date_fin.lte.toISOString()).toBe(FIN_23.toISOString());
    const data = p.notification.create.mock.calls[0][0].data;
    expect(data.action_url).toBe('/dashboard/campagnes/c1');
    expect(data.action_url).not.toContain('/prestataires');
  });

  it('clôture les affectations qui finissent dans la journée du Bénin', async () => {
    p.prestataireCampagne.updateMany.mockResolvedValue({ count: 0 });

    await new NotificationService().finalizeAssignmentsDueToday();

    const where = p.prestataireCampagne.updateMany.mock.calls[0][0].where;
    expect(where.date_fin.gte.toISOString()).toBe(DEBUT_23.toISOString());
    expect(where.date_fin.lte.toISOString()).toBe(FIN_23.toISOString());
  });
});
