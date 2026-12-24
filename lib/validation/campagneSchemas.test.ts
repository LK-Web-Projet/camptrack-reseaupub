import { describe, it, expect } from 'vitest';
import { validateData } from './schemas';
import { campagneCreateSchema } from './campagneSchemas';

// Création d'une campagne dans CampTrack : durée prévue facultative (nombre + JOUR / SEMAINE / MOIS).
describe('campagneCreateSchema — durée prévue', () => {
  const base = {
    id_client: 'c1', id_lieu: 'l1', id_service: 's1', nom_campagne: 'Campagne test', id_proforma: 'pf1',
    date_debut: '2027-01-10T07:00:00.000Z', date_fin: '2027-02-10T07:00:00.000Z',
  };

  it('accepte une campagne sans durée', () => {
    expect(validateData(campagneCreateSchema, base).success).toBe(true);
  });

  it('accepte une durée en jours, semaines ou mois', () => {
    for (const unite_duree of ['JOUR', 'SEMAINE', 'MOIS']) {
      expect(validateData(campagneCreateSchema, { ...base, duree_prevue: 2, unite_duree }).success).toBe(true);
    }
    expect(validateData(campagneCreateSchema, { ...base, duree_prevue: null, unite_duree: null }).success).toBe(true);
  });

  it('refuse une unité inconnue ou une durée nulle', () => {
    expect(validateData(campagneCreateSchema, { ...base, duree_prevue: 2, unite_duree: 'HEURE' }).success).toBe(false);
    expect(validateData(campagneCreateSchema, { ...base, duree_prevue: 0, unite_duree: 'MOIS' }).success).toBe(false);
  });
});

// Campagne proposée par Proforma : sa clé est envoyée avec la création (facultative).
describe('campagneCreateSchema — clé de la campagne proposée', () => {
  const base = {
    id_client: 'c1', id_lieu: 'l1', id_service: 's1', nom_campagne: 'Campagne test', id_proforma: 'pf1',
    date_debut: '2027-01-10T07:00:00.000Z', date_fin: '2027-02-10T07:00:00.000Z',
  };
  it('accepte une clé, une clé vide ou aucune', () => {
    for (const cle_integration of ['pf1:s1:1-MOIS', '', null, undefined]) {
      expect(validateData(campagneCreateSchema, { ...base, cle_integration }).success).toBe(true);
    }
  });
});
