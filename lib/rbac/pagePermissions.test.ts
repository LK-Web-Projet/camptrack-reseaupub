import { describe, it, expect } from 'vitest';
import { pageAccueil, permissionsPourPage } from './pagePermissions';

describe('pages et permissions', () => {
  it('protège aussi les sous-pages (fiche détail)', () => {
    expect(permissionsPourPage('/dashboard/clients/abc')).toEqual(['page.clients', 'clients.lecture']);
    expect(permissionsPourPage('/dashboard/profil')).toBeUndefined();
  });

  it("garde la page d'accueil du profil quand elle est accessible", () => {
    expect(pageAccueil('COMPTABLE', () => true)).toBe('/paiements');
    expect(pageAccueil('EQUIPE', (c) => c === 'page.appels')).toBe('/dashboard/appels');
  });

  it("choisit la première page accessible si celle du profil ne l'est pas", () => {
    expect(pageAccueil('EQUIPE', (c) => c === 'page.lieux')).toBe('/dashboard/lieux');
    expect(pageAccueil('EQUIPE', () => false)).toBe('/aucun-acces');
  });
});
