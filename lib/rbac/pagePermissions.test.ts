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

  it("envoie le superviseur sur l'écran Capture s'il a le droit de l'ouvrir", () => {
    expect(pageAccueil('SUPERVISEUR_CAMPAGNE', () => true)).toBe('/capture');
    expect(pageAccueil('SUPERVISEUR_CAMPAGNE', (c) => c === 'captures.ecriture')).toBe('/capture');
  });

  it('garde les campagnes comme accueil du superviseur sans le droit Capture', () => {
    expect(pageAccueil('SUPERVISEUR_CAMPAGNE', (c) => c === 'page.campagnes')).toBe('/dashboard/campagnes');
  });

  it("n'envoie pas les autres profils sur l'écran Capture", () => {
    expect(pageAccueil('COMPTABLE', () => true)).toBe('/paiements');
  });
});
