import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import {
  resteAPayer,
  normaliserNumeroMomo,
  anomaliesCandidat,
  genererReferenceLot,
  FORMATS_EXPORT,
  FORMAT_PAR_DEFAUT,
  numeroMtn,
  estFormatExport,
  prendreVerrouLot,
  libererVerrouLot,
  construireDepenseGroupee,
} from './lotPaiement';

describe('resteAPayer', () => {
  it('soustrait le déjà payé, arrondit au centime et ne descend jamais sous zéro', () => {
    expect(resteAPayer(10000, 4000)).toBe(6000);
    expect(resteAPayer(100.005, 0)).toBe(100.01);
    expect(resteAPayer(5000, 6000)).toBe(0);
  });
});

describe('normaliserNumeroMomo', () => {
  it('garde les chiffres et retire séparateurs et préfixe international', () => {
    expect(normaliserNumeroMomo('01 97 12 34 56')).toBe('0197123456');
    expect(normaliserNumeroMomo('+229 01-97-12-34-56')).toBe('2290197123456');
    expect(normaliserNumeroMomo('00229.97.12.34.56')).toBe('22997123456');
  });

  it('refuse un numéro absent, trop court ou avec des lettres', () => {
    expect(normaliserNumeroMomo(null)).toBeNull();
    expect(normaliserNumeroMomo('   ')).toBeNull();
    expect(normaliserNumeroMomo('97 12 3')).toBeNull();
    expect(normaliserNumeroMomo('97A12345')).toBeNull();
  });
});

describe('anomaliesCandidat', () => {
  const base = { statut: 'EN_ATTENTE', paiement_final: 10000, deja_paye: 0, numero_momo: '0197123456', lot_ouvert: null };

  it("n'en trouve aucune pour un paiement en attente avec un numéro valide", () => {
    expect(anomaliesCandidat(base)).toEqual([]);
    expect(anomaliesCandidat({ ...base, statut: 'PARTIEL', deja_paye: 4000 })).toEqual([]);
  });

  it('bloque un paiement déjà dans un lot en attente (double paiement)', () => {
    expect(anomaliesCandidat({ ...base, lot_ouvert: 'LOT-20261103-ABCD' })).toContain('DEJA_DANS_UN_LOT');
  });

  it('signale numéro manquant ou invalide, solde nul et statut payé ou annulé', () => {
    expect(anomaliesCandidat({ ...base, numero_momo: '' })).toEqual(['NUMERO_MANQUANT']);
    expect(anomaliesCandidat({ ...base, numero_momo: '12' })).toEqual(['NUMERO_INVALIDE']);
    expect(anomaliesCandidat({ ...base, deja_paye: 10000 })).toEqual(['MONTANT_NUL']);
    expect(anomaliesCandidat({ ...base, statut: 'ANNULE' })).toContain('STATUT_INCOMPATIBLE');
  });
});

describe('genererReferenceLot', () => {
  it('suit le motif LOT-AAAAMMJJ-XXXX sans caractères ambigus', () => {
    const ref = genererReferenceLot(new Date('2026-11-03T10:00:00Z'));
    expect(ref).toMatch(/^LOT-20261103-[A-HJ-NP-Z2-9]{4}$/);
  });
});

describe('formats d’export', () => {
  const lot = {
    reference: 'LOT-20261103-ABCD',
    nom_campagne: 'Orange Novembre',
    lignes: [
      { numero: 1, beneficiaire: 'KOFFI Jean', numero_momo: '0197123456', nom_compte_momo: 'Jean Koffi', montant: 15000, type_paiement: 'INSTALLATION' },
      { numero: 2, beneficiaire: 'ADJO Awa', numero_momo: '0161000000', nom_compte_momo: null, montant: 7500.5, type_paiement: 'DESINSTALLATION' },
    ],
  };

  it('génère un Excel relisible avec numéros en texte et références de ligne', () => {
    const wb = XLSX.read(FORMATS_EXPORT.GENERIQUE_XLSX.generer(lot));
    const lignes = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]]);
    expect(lignes).toHaveLength(2);
    expect(lignes[0]['Numéro MoMo']).toBe('0197123456');
    expect(lignes[1]['Montant (FCFA)']).toBe(7500.5);
    expect(lignes[1]['Référence']).toBe('LOT-20261103-ABCD-002');
  });

  it('génère un CSV séparé par des points-virgules avec BOM', () => {
    const csv = FORMATS_EXPORT.GENERIQUE_CSV.generer(lot).toString('utf8');
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('KOFFI Jean;0197123456;Jean Koffi;15000');
  });

  it('génère le fichier MTN au format du modèle (HDR, MSISDN, 229…, montant, motif)', () => {
    const lotMtn = {
      reference: 'LOT-20261110-ABCD',
      nom_campagne: 'MTN',
      nom_service: 'Tricycle',
      lignes: [
        { numero: 1, beneficiaire: 'A', numero_momo: '0157454634', nom_compte_momo: null, montant: 1, type_paiement: 'INSTALLATION' },
        { numero: 2, beneficiaire: 'B', numero_momo: '+229 01 90 01 99 80', nom_compte_momo: null, montant: 1, type_paiement: 'INSTALLATION' },
        { numero: 3, beneficiaire: 'C', numero_momo: '96654585', nom_compte_momo: null, montant: 1, type_paiement: 'INSTALLATION' },
      ],
    };
    const wb = XLSX.read(FORMATS_EXPORT.MTN_MOMO_XLSX.generer(lotMtn));
    const lignes = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
    expect(lignes).toEqual([
      ['HDR', 'Saraly', 3, 3, ''],
      [1, 'MSISDN', 2290157454634, 1, 'Paiement prestation tricycle campagne MTN'],
      [2, 'MSISDN', 2290190019980, 1, 'Paiement prestation tricycle campagne MTN'],
      [3, 'MSISDN', 2290196654585, 1, 'Paiement prestation tricycle campagne MTN'],
    ]);
    expect(FORMAT_PAR_DEFAUT).toBe('MTN_MOMO_XLSX');
  });

  it('convertit les numéros au format MTN ou les refuse', () => {
    expect(numeroMtn('01 57 45 46 34')).toBe('2290157454634');
    expect(numeroMtn('2290157454634')).toBe('2290157454634');
    expect(numeroMtn('0022997111249')).toBe('2290197111249');
    expect(numeroMtn('97111249')).toBe('2290197111249');
    expect(numeroMtn('0712345678')).toBeNull();
    expect(numeroMtn('12345')).toBeNull();
    expect(numeroMtn(null)).toBeNull();
  });

  it('ne reconnaît que les formats déclarés', () => {
    expect(estFormatExport('GENERIQUE_XLSX')).toBe(true);
    expect(estFormatExport('toString')).toBe(false);
    expect(estFormatExport(undefined)).toBe(false);
  });
});

describe('verrous de lot', () => {
  it('refuse une deuxième prise du même verrou jusqu’à sa libération', () => {
    expect(prendreVerrouLot('campagne:x')).toBe(true);
    expect(prendreVerrouLot('campagne:x')).toBe(false);
    libererVerrouLot('campagne:x');
    expect(prendreVerrouLot('campagne:x')).toBe(true);
    libererVerrouLot('campagne:x');
  });
});

describe('construireDepenseGroupee', () => {
  const base = {
    lot: { reference: 'LOT-20261103-ABCD', id_campagne: 'camp-1', nom_campagne: 'Orange Novembre', lignes: [] },
    cashRegisterId: 3,
    lignes: [
      { numero: 1, beneficiaire: 'KOFFI Jean', numero_momo: '0197123456', nom_compte_momo: 'Jean Koffi', montant: 15000, type_paiement: 'INSTALLATION', id_paiement: 'p1', id_prestataire: 'pr1' },
      { numero: 2, beneficiaire: 'ADJO Ama', numero_momo: '0166554433', nom_compte_momo: null, montant: 7500.5, type_paiement: 'AUTRE', id_paiement: 'p2', id_prestataire: 'pr2' },
    ],
  };

  it('envoie une ligne nominative par prestataire et un total égal à leur somme', () => {
    const payload = construireDepenseGroupee(base);
    expect(payload.reference).toBe('LOT-20261103-ABCD');
    expect(payload.montant).toBe(22500.5);
    expect(payload.lignes).toHaveLength(2);
    expect(payload.lignes[0]).toMatchObject({
      reference: 'LOT-20261103-ABCD-001',
      beneficiaire: 'KOFFI Jean',
      numeroMomo: '0197123456',
      idPaiement: 'p1',
      idPrestataire: 'pr1',
      libelle: 'Paiement prestataire KOFFI Jean — Installation — campagne Orange Novembre — LOT-20261103-ABCD-001',
    });
    expect(payload.libelle).toBe('Paiement groupé LOT-20261103-ABCD — campagne Orange Novembre (2 prestataires)');
  });

  it("n'envoie la proforma et la référence opérateur que si elles sont renseignées", () => {
    const sans = construireDepenseGroupee({ ...base, proformaId: null, referenceOperateur: '  ' });
    expect(sans).not.toHaveProperty('proformaId');
    expect(sans).not.toHaveProperty('referenceOperateur');
    const avec = construireDepenseGroupee({ ...base, proformaId: 'pf-9', referenceOperateur: ' TX-77 ' });
    expect(avec.proformaId).toBe('pf-9');
    expect(avec.referenceOperateur).toBe('TX-77');
  });
});
