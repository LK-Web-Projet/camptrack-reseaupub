import { describe, it, expect, beforeEach } from 'vitest';
import {
  verifierRegles,
  verifierAgentIa,
  reinitialiserCompteursAgents,
  MAX_REQUETES_PAR_MINUTE,
  MAX_ECRITURES_PAR_JOUR,
  corpsPourJournal,
  TAILLE_MAX_CORPS_JOURNAL,
} from './agentIaGarde';

const T0 = 1_000_000;
const MINUTE = 60 * 1000;
const JOUR = 24 * 60 * MINUTE;

describe('agentIaGarde — règles fixes', () => {
  it('autorise la lecture et la modification hors zones protégées', () => {
    expect(verifierRegles('GET', '/api/campagnes', false).ok).toBe(true);
    expect(verifierRegles('GET', '/api/paiements', false).ok).toBe(true);
    expect(verifierRegles('POST', '/api/appels', false).ok).toBe(true);
    expect(verifierRegles('PUT', '/api/campagnes/abc', false).ok).toBe(true);
  });

  it('refuse toute suppression, partout', () => {
    const v = verifierRegles('DELETE', '/api/appels/abc', false);
    expect(v).toMatchObject({ ok: false, status: 403, motif: 'SUPPRESSION' });
  });

  it('refuse les modifications dans les zones protégées, sous-chemins compris', () => {
    for (const [m, p] of [
      ['POST', '/api/paiements'],
      ['PUT', '/api/paiements/lots/1/budget'],
      ['PATCH', '/api/paiements-superviseur/1'],
      ['POST', '/api/factures'],
      ['PUT', '/api/users/1'],
      ['POST', '/api/roles'],
      ['POST', '/api/api-keys'],
      ['POST', '/api/auth/change-password'],
    ]) {
      expect(verifierRegles(m, p, false)).toMatchObject({ ok: false, motif: 'ZONE_PROTEGEE' });
    }
  });

  it('ne confond pas une zone avec un chemin qui commence pareil', () => {
    // /api/users est protégé, pas /api/usersXYZ ; /api/admin protégé, pas /api/administratif
    expect(verifierRegles('POST', '/api/usersXYZ', false).ok).toBe(true);
    expect(verifierRegles('POST', '/api/administratif', false).ok).toBe(true);
  });

  it('refuse les exports, même en lecture', () => {
    expect(verifierRegles('GET', '/api/prestataires/export', false)).toMatchObject({ ok: false, motif: 'EXPORT' });
    expect(verifierRegles('GET', '/api/paiements/rapport/export', false)).toMatchObject({ ok: false, motif: 'EXPORT' });
    // "exports" ou "exportation" dans un autre segment ne sont pas visés
    expect(verifierRegles('GET', '/api/campagnes/exportation-test', false).ok).toBe(true);
  });

  it('refuse tout à un agent qui aurait le rôle admin', () => {
    expect(verifierRegles('GET', '/api/campagnes', true)).toMatchObject({ ok: false, motif: 'ROLE_ADMIN' });
  });
});

describe('agentIaGarde — limites de vitesse', () => {
  beforeEach(() => reinitialiserCompteursAgents());

  it(`bloque au-delà de ${MAX_REQUETES_PAR_MINUTE} requêtes par minute, puis débloque`, () => {
    for (let i = 0; i < MAX_REQUETES_PAR_MINUTE; i++) {
      expect(verifierAgentIa('a1', 'GET', '/api/campagnes', false, T0).ok).toBe(true);
    }
    const v = verifierAgentIa('a1', 'GET', '/api/campagnes', false, T0 + 10_000);
    expect(v).toMatchObject({ ok: false, status: 429, motif: 'LIMITE_MINUTE', reessayerDansSecondes: 50 });
    // un autre agent n'est pas touché
    expect(verifierAgentIa('a2', 'GET', '/api/campagnes', false, T0).ok).toBe(true);
    // fenêtre suivante
    expect(verifierAgentIa('a1', 'GET', '/api/campagnes', false, T0 + MINUTE).ok).toBe(true);
  });

  it('ne journalise que le premier dépassement de la fenêtre', () => {
    for (let i = 0; i < MAX_REQUETES_PAR_MINUTE; i++) verifierAgentIa('a1', 'GET', '/api/x', false, T0);
    const premier = verifierAgentIa('a1', 'GET', '/api/x', false, T0);
    const second = verifierAgentIa('a1', 'GET', '/api/x', false, T0);
    expect(premier).toMatchObject({ ok: false, aJournaliser: true });
    expect(second).toMatchObject({ ok: false, aJournaliser: false });
  });

  it(`plafonne à ${MAX_ECRITURES_PAR_JOUR} modifications par jour, sans compter les lectures ni les refus`, () => {
    let t = T0;
    const avancer = () => (t += MINUTE); // une requête par minute : jamais la limite par minute
    for (let i = 0; i < 50; i++) verifierAgentIa('a1', 'GET', '/api/campagnes', false, avancer());
    for (let i = 0; i < 10; i++) verifierAgentIa('a1', 'DELETE', '/api/appels/1', false, avancer());
    for (let i = 0; i < MAX_ECRITURES_PAR_JOUR; i++) {
      expect(verifierAgentIa('a1', 'POST', '/api/appels', false, avancer()).ok).toBe(true);
    }
    expect(verifierAgentIa('a1', 'POST', '/api/appels', false, avancer())).toMatchObject({
      ok: false,
      status: 429,
      motif: 'LIMITE_JOUR',
    });
    // la lecture reste possible
    expect(verifierAgentIa('a1', 'GET', '/api/campagnes', false, avancer()).ok).toBe(true);
    // 24 h après la première écriture, le plafond repart
    expect(verifierAgentIa('a1', 'POST', '/api/appels', false, T0 + 61 * MINUTE + JOUR).ok).toBe(true);
  });
});

describe('agentIaGarde — corps gardé dans le journal', () => {
  it('masque les champs sensibles, y compris imbriqués', () => {
    const r = corpsPourJournal(
      'application/json; charset=utf-8',
      JSON.stringify({ nom: 'Test', password: 'x', infos: { nouveau_mot_de_passe: 'y', token: 'z', ok: 1 } })
    );
    expect(r.format).toBe('application/json');
    expect(r.corps).toEqual({ nom: 'Test', password: '***', infos: { nouveau_mot_de_passe: '***', token: '***', ok: 1 } });
  });

  it('tronque un corps trop long', () => {
    const r = corpsPourJournal('application/json', JSON.stringify({ texte: 'a'.repeat(TAILLE_MAX_CORPS_JOURNAL * 2) }));
    expect(typeof r.corps).toBe('string');
    expect((r.corps as string).endsWith('[tronqué]')).toBe(true);
    expect((r.corps as string).length).toBeLessThan(TAILLE_MAX_CORPS_JOURNAL + 20);
  });

  it("ne garde pas le contenu d'un format non JSON, ni un JSON illisible", () => {
    expect(corpsPourJournal('multipart/form-data; boundary=x', 'contenu')).toEqual({ format: 'multipart/form-data', taille: 7 });
    expect(corpsPourJournal('application/json', '{pas du json').corps).toBe('[JSON illisible]');
  });
});
