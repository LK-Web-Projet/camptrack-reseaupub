import { describe, it, expect, beforeEach } from 'vitest';
import {
  verifierBlocage,
  enregistrerEchec,
  enregistrerSucces,
  reinitialiserCompteurs,
  ipDuClient,
} from './loginRateLimit';

const T0 = 1_000_000;
const QUINZE_MIN = 15 * 60 * 1000;

function echouer(ip: string, email: string, fois: number, maintenant = T0) {
  for (let i = 0; i < fois; i++) enregistrerEchec(ip, email, maintenant);
}

describe('loginRateLimit', () => {
  beforeEach(() => {
    reinitialiserCompteurs();
  });

  it('autorise les 5 premiers échecs puis bloque le compte', () => {
    echouer('1.1.1.1', 'a@x.com', 4);
    expect(verifierBlocage('1.1.1.1', 'a@x.com', T0)).toBeNull();

    enregistrerEchec('1.1.1.1', 'a@x.com', T0);
    expect(verifierBlocage('1.1.1.1', 'a@x.com', T0)).toBe(15 * 60);
  });

  it("ne confond pas les emails (casse et espaces ignorés) et ne bloque pas les autres IP", () => {
    echouer('1.1.1.1', ' A@X.com ', 5);
    expect(verifierBlocage('1.1.1.1', 'a@x.com', T0)).not.toBeNull();
    expect(verifierBlocage('1.1.1.1', 'b@x.com', T0)).toBeNull();
    expect(verifierBlocage('2.2.2.2', 'a@x.com', T0)).toBeNull();
  });

  it('débloque à la fin de la fenêtre de 15 minutes', () => {
    echouer('1.1.1.1', 'a@x.com', 5);
    expect(verifierBlocage('1.1.1.1', 'a@x.com', T0 + QUINZE_MIN - 1000)).toBe(1);
    expect(verifierBlocage('1.1.1.1', 'a@x.com', T0 + QUINZE_MIN + 1)).toBeNull();
  });

  it('une connexion réussie remet le compteur du compte à zéro', () => {
    echouer('1.1.1.1', 'a@x.com', 4);
    enregistrerSucces('1.1.1.1', 'a@x.com');
    echouer('1.1.1.1', 'a@x.com', 4);
    expect(verifierBlocage('1.1.1.1', 'a@x.com', T0)).toBeNull();
  });

  it("bloque une IP qui essaie beaucoup d'emails différents", () => {
    for (let i = 0; i < 20; i++) enregistrerEchec('1.1.1.1', `user${i}@x.com`, T0);
    expect(verifierBlocage('1.1.1.1', 'nouveau@x.com', T0)).not.toBeNull();
    expect(verifierBlocage('2.2.2.2', 'nouveau@x.com', T0)).toBeNull();
  });

  it("lit l'IP posée par nginx : x-real-ip, sinon la dernière adresse de x-forwarded-for", () => {
    expect(ipDuClient(new Request('http://x', { headers: { 'x-real-ip': '8.8.8.8', 'x-forwarded-for': '1.2.3.4, 8.8.8.8' } }))).toBe('8.8.8.8');
    expect(ipDuClient(new Request('http://x', { headers: { 'x-forwarded-for': '9.9.9.9, 10.0.0.1' } }))).toBe('10.0.0.1');
    expect(ipDuClient(new Request('http://x', { headers: { 'x-forwarded-for': '10.0.0.1' } }))).toBe('10.0.0.1');
    expect(ipDuClient(new Request('http://x'))).toBe('inconnue');
  });

  it("une adresse inventée par le client dans x-forwarded-for ne change pas l'IP retenue", () => {
    const avecFausseIp = (fausse: string) =>
      new Request('http://x', { headers: { 'x-forwarded-for': `${fausse}, 41.85.1.1` } });
    expect(ipDuClient(avecFausseIp('1.1.1.1'))).toBe('41.85.1.1');
    expect(ipDuClient(avecFausseIp('2.2.2.2'))).toBe('41.85.1.1');
  });

  it("bloque un compte attaqué depuis des IP toutes différentes (10 échecs)", () => {
    for (let i = 0; i < 9; i++) enregistrerEchec(`10.0.0.${i}`, 'a@x.com', T0);
    expect(verifierBlocage('10.0.0.99', 'a@x.com', T0)).toBeNull();

    enregistrerEchec('10.0.0.9', 'A@X.com ', T0);
    expect(verifierBlocage('10.0.0.99', 'a@x.com', T0)).toBe(15 * 60);
    expect(verifierBlocage('10.0.0.99', 'b@x.com', T0)).toBeNull();
  });

  it("une connexion réussie remet aussi à zéro le compteur par email", () => {
    for (let i = 0; i < 9; i++) enregistrerEchec(`10.0.0.${i}`, 'a@x.com', T0);
    enregistrerSucces('10.0.0.50', 'a@x.com');
    enregistrerEchec('10.0.0.9', 'a@x.com', T0);
    expect(verifierBlocage('10.0.0.99', 'a@x.com', T0)).toBeNull();
  });
});
