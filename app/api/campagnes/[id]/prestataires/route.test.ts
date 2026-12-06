import { describe, it, expect } from 'vitest';
import { computeAssignmentEndDate } from '@/lib/business/dateAffectation';

describe('computeAssignmentEndDate', () => {
  it('calcule la bonne date de fin: durée inclusive (15/06 -> 15/07 = 31 jours)', () => {
    const start = '2026-06-15T00:00:00Z';
    const end = '2026-07-15T00:00:00Z';
    const now = new Date('2026-06-20T00:00:00Z');

    const iso = computeAssignmentEndDate(start, end, now);
    expect(typeof iso).toBe('string');
    const res = new Date(iso!);
    const diffDays = Math.round((res.getTime() - now.getTime()) / (24 * 60 * 60 * 1000));
    expect(diffDays).toBe(31);
  });

  it('retourne la date_fin de la campagne si les dates de campagne manquent', () => {
    const end = '2026-07-15T00:00:00Z';
    const iso = computeAssignmentEndDate(null, end, new Date('2026-06-20T00:00:00Z'));
    expect(iso).toBe(new Date(end).toISOString());
  });
});
