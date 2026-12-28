// @vitest-environment node
// Proxy d'images des rapports PDF (audit du 2026-12-22, point F3) : seulement les images de l'app
// (compte Cloudinary CLOUDINARY_CLOUD_NAME, anciennes photos Vercel Blob), jamais une adresse interne
// ni un autre compte Cloudinary. Connexion simulée : aucun accès à Internet.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from './route';

const fetchSimule = vi.fn();

function demander(cible: string) {
  return GET(new NextRequest(`http://localhost/api/image-proxy?url=${encodeURIComponent(cible)}`));
}

function imageRenvoyee(type = 'image/jpeg') {
  fetchSimule.mockResolvedValue(new Response(new Uint8Array([0xff, 0xd8, 0xff]), { status: 200, headers: { 'content-type': type } }));
}

describe('GET /api/image-proxy', () => {
  beforeEach(() => {
    fetchSimule.mockReset();
    vi.stubGlobal('fetch', fetchSimule);
    vi.stubEnv('CLOUDINARY_CLOUD_NAME', 'moncompte');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("relaie une image du compte Cloudinary de l'app", async () => {
    imageRenvoyee();

    const res = await demander('https://res.cloudinary.com/moncompte/image/upload/photo.jpg');

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/jpeg');
    expect(fetchSimule).toHaveBeenCalledTimes(1);
  });

  it("relaie une ancienne photo Vercel Blob", async () => {
    imageRenvoyee();

    const res = await demander('https://abc123.public.blob.vercel-storage.com/photo.jpg');

    expect(res.status).toBe(200);
  });

  it("refuse une image d'un autre compte Cloudinary, sans rien télécharger", async () => {
    const res = await demander('https://res.cloudinary.com/demo/image/upload/sample.jpg');

    expect(res.status).toBe(400);
    expect(fetchSimule).not.toHaveBeenCalled();
  });

  it('refuse un détour par « .. » vers un autre compte', async () => {
    const res = await demander('https://res.cloudinary.com/moncompte/../demo/image/upload/sample.jpg');

    expect(res.status).toBe(400);
    expect(fetchSimule).not.toHaveBeenCalled();
  });

  it("refuse un compte dont le nom commence comme celui de l'app", async () => {
    const res = await demander('https://res.cloudinary.com/moncompte-pirate/image/upload/x.jpg');

    expect(res.status).toBe(400);
    expect(fetchSimule).not.toHaveBeenCalled();
  });

  it('refuse une adresse interne (SSRF) et le http non chiffré', async () => {
    for (const cible of ['http://localhost:3000/api/auth/me', 'http://169.254.169.254/latest/meta-data', 'http://res.cloudinary.com/moncompte/x.jpg']) {
      const res = await demander(cible);
      expect(res.status, cible).toBe(400);
    }
    expect(fetchSimule).not.toHaveBeenCalled();
  });

  it("refuse une ressource qui n'est pas une image", async () => {
    imageRenvoyee('text/html');

    const res = await demander('https://res.cloudinary.com/moncompte/raw/upload/page.html');

    expect(res.status).toBe(415);
  });

  it('sans CLOUDINARY_CLOUD_NAME, garde le comportement d’avant (tout Cloudinary) pour ne pas casser les PDF', async () => {
    vi.stubEnv('CLOUDINARY_CLOUD_NAME', '');
    imageRenvoyee();

    const res = await demander('https://res.cloudinary.com/demo/image/upload/sample.jpg');

    expect(res.status).toBe(200);
  });
});
