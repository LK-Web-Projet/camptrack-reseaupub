import { describe, it, expect } from 'vitest';
import { ROLES, permissionDuGroupe } from '@/lib/permissions';
import { DEFAULT_ROLES, PERMISSIONS_CATALOG, validerPermissionsAttribuables } from './catalog';

const groupes = Object.entries(ROLES).flatMap(([module, actions]) =>
  Object.entries(actions).map(([action, roles]) => ({ code: `${module}.${action}`, roles: roles as readonly string[] }))
);

describe('catalogue RBAC', () => {
  // requireRoles(req, ROLES.x.y) applique la permission "x.y" en base : les rôles par défaut doivent
  // donner exactement les mêmes droits que la matrice statique, sinon la bascule change les accès.
  it.each(groupes)('les rôles par défaut reproduisent ROLES pour $code', ({ code, roles }) => {
    const depuisCatalogue = DEFAULT_ROLES
      .filter((r) => r.code === 'ADMIN' || r.permissions.includes(code))
      .map((r) => r.code)
      .sort();
    expect(depuisCatalogue).toEqual([...roles].sort());
  });

  it('chaque groupe de ROLES a sa permission dans le catalogue', () => {
    const codes = new Set(PERMISSIONS_CATALOG.map((p) => p.code));
    for (const { code, roles } of groupes) {
      expect(permissionDuGroupe(roles)).toBe(code);
      expect(codes.has(code)).toBe(true);
    }
  });

  it("une copie d'un groupe garde le contrôle statique", () => {
    expect(permissionDuGroupe([...ROLES.campagnes.lecture])).toBeUndefined();
  });

  it("aucun rôle par défaut autre qu'ADMIN n'a de permission sensible", () => {
    for (const role of DEFAULT_ROLES.filter((r) => r.code !== 'ADMIN')) {
      expect(validerPermissionsAttribuables(role.permissions)).toMatchObject({ ok: true });
    }
  });

  it('refuse les permissions sensibles, inconnues ou mal formées', () => {
    expect(validerPermissionsAttribuables(['roles.ecriture'])).toMatchObject({ ok: false });
    expect(validerPermissionsAttribuables(['inexistante.lecture'])).toMatchObject({ ok: false });
    expect(validerPermissionsAttribuables('campagnes.lecture')).toMatchObject({ ok: false });
    expect(validerPermissionsAttribuables(['campagnes.lecture', 'campagnes.lecture'])).toEqual({
      ok: true,
      codes: ['campagnes.lecture'],
    });
  });
});
