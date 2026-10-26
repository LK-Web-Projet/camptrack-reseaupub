import { describe, it, expect } from 'vitest';
import { enrichirStatutActivite } from './statutActivite';

const ilYa = (jours: number) => new Date(Date.now() - jours * 24 * 60 * 60 * 1000);

describe('enrichirStatutActivite', () => {
  it("compte l'inactivité depuis la fin de la dernière affectation", () => {
    const p = enrichirStatutActivite(
      { created_at: ilYa(400), affectations: [{ date_creation: ilYa(200), date_fin: ilYa(120) }] },
      false
    );
    expect(p.statut_activite).toBe('PASSIF');
    expect(p.jours_inactivite).toBe(120);
  });

  it('suit le statut calculé en base, même si la dernière affectation est ancienne', () => {
    // Actif grâce à une affectation plus ancienne encore en cours : pas de « Il y a 150j » sur un badge Actif.
    const p = enrichirStatutActivite(
      { created_at: ilYa(400), affectations: [{ date_creation: ilYa(200), date_fin: ilYa(150) }] },
      true
    );
    expect(p.statut_activite).toBe('ACTIF');
    expect(p.jours_inactivite).toBe(0);
  });

  it('sans affectation, part de la date de création', () => {
    const p = enrichirStatutActivite({ created_at: ilYa(10), affectations: [] }, true);
    expect(p.jours_inactivite).toBe(10);
    expect(p.derniere_campagne_nom).toBeNull();
  });
});
