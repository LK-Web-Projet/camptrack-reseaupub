import { describe, it, expect } from 'vitest';
import { changeOwnPasswordSchema, validateData } from './schemas';

describe('changeOwnPasswordSchema', () => {
  const valide = { currentPassword: 'ancien-mdp', newPassword: 'nouveau-mdp', confirmPassword: 'nouveau-mdp' };

  it('accepte un changement valide', () => {
    expect(validateData(changeOwnPasswordSchema, valide).success).toBe(true);
  });

  it('refuse une confirmation différente', () => {
    const r = validateData(changeOwnPasswordSchema, { ...valide, confirmPassword: 'autre-mdp' });
    expect(r).toEqual({ success: false, error: 'Les mots de passe ne correspondent pas' });
  });

  it("refuse un nouveau mot de passe identique à l'actuel", () => {
    const r = validateData(changeOwnPasswordSchema, { currentPassword: 'meme-mdp', newPassword: 'meme-mdp', confirmPassword: 'meme-mdp' });
    expect(r).toEqual({ success: false, error: "Le nouveau mot de passe doit être différent de l'actuel" });
  });

  it('refuse un nouveau mot de passe trop court', () => {
    const r = validateData(changeOwnPasswordSchema, { ...valide, newPassword: '123', confirmPassword: '123' });
    expect(r.success).toBe(false);
  });
});
