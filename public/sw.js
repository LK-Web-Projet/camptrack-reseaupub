/**
 * Service worker : ouvre CampTrack sans réseau, avec les écrans déjà visités.
 *
 * Ces pages ne contiennent aucune donnée (elles les demandent ensuite à /api). Rien de /api ne passe
 * ici : ni réponse gardée, ni envoi différé. Une page ouverte par une adresse inconnue du téléphone
 * affiche /hors-ligne.html.
 *
 * Enregistré par components/providers/ServiceWorker.tsx, en production seulement.
 */
const CACHE_BASE = "camptrack-base-v1";
const CACHE_PAGES = "camptrack-pages-v1";
const CACHE_FICHIERS = "camptrack-fichiers-v1";
const PAGE_SECOURS = "/hors-ligne.html";
const FICHIERS_BASE = [PAGE_SECOURS, "/icons/icon-192.png"];

// Réseau présent mais trop lent : la page gardée s'affiche au bout de ce délai
const DELAI_RESEAU_MS = 4000;
// Au-delà, les fichiers des anciennes versions de l'application sont effacés
const MAX_FICHIERS = 250;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_BASE)
      .then((cache) => cache.addAll(FICHIERS_BASE.map((f) => new Request(f, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  const actuels = [CACHE_BASE, CACHE_PAGES, CACHE_FICHIERS];
  event.waitUntil(
    caches
      .keys()
      .then((noms) => Promise.all(noms.filter((n) => n.startsWith("camptrack-") && !actuels.includes(n)).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type !== "GARDER_PAGES") return;
  event.waitUntil(garderPages(event.data.chemins));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(ouvrirPage(request, url.pathname));
  } else if (url.pathname.startsWith("/_next/static/")) {
    // Nom unique à chaque version : le contenu d'une adresse ne change jamais
    event.respondWith(cacheDAbord(request));
  } else if (estImageDeLApplication(url)) {
    event.respondWith(reseauDAbord(request));
  }
});

/** Logos, icônes et couvertures livrés avec l'application, pas les photos des utilisateurs. */
function estImageDeLApplication(url) {
  const chemin = url.pathname === "/_next/image" ? url.searchParams.get("url") ?? "" : url.pathname;
  return chemin.startsWith("/images/") || chemin.startsWith("/icons/");
}

async function ouvrirPage(request, chemin) {
  const pages = await caches.open(CACHE_PAGES);
  const gardee = await pages.match(chemin, { ignoreVary: true });
  try {
    const reseau = fetch(request);
    if (!gardee) return await reseau;
    const reponse = await Promise.race([
      reseau,
      new Promise((_, reject) => setTimeout(() => reject(new Error("réseau trop lent")), DELAI_RESEAU_MS)),
    ]);
    // Serveur en panne ou en redémarrage : la page gardée vaut mieux qu'une page d'erreur
    return reponse.status >= 500 ? gardee : reponse;
  } catch {
    return gardee ?? (await caches.match(PAGE_SECOURS)) ?? Response.error();
  }
}

async function cacheDAbord(request) {
  const cache = await caches.open(CACHE_FICHIERS);
  const garde = await cache.match(request, { ignoreVary: true });
  if (garde) return garde;
  const reponse = await fetch(request);
  if (reponse.ok) await garderFichier(cache, request, reponse.clone());
  return reponse;
}

async function reseauDAbord(request) {
  const cache = await caches.open(CACHE_FICHIERS);
  try {
    const reponse = await fetch(request);
    if (reponse.ok) await garderFichier(cache, request, reponse.clone());
    return reponse;
  } catch {
    return (await cache.match(request, { ignoreVary: true })) ?? Response.error();
  }
}

/** Mémoire du téléphone pleine : le fichier est quand même rendu à la page, juste pas gardé. */
async function garderFichier(cache, request, reponse) {
  try {
    await cache.put(request, reponse);
  } catch {
    // Pas de place
  }
}

const fichiersDe = (html) => [...new Set(html.match(/\/_next\/static\/[^"'\\\s<>)]+/g) ?? [])];

async function garderPages(chemins) {
  for (const chemin of chemins) {
    try {
      await garderPage(chemin);
    } catch {
      // Coupure ou mémoire pleine : la version déjà gardée reste, nouvel essai à la prochaine visite
    }
  }
  await nettoyer().catch(() => {});
}

async function garderPage(chemin) {
  const reponse = await fetch(chemin, { cache: "no-cache" });
  // Redirigée : session absente, ce serait la page de connexion
  const html = (reponse.headers.get("content-type") ?? "").includes("text/html");
  if (!reponse.ok || reponse.redirected || !html) return;

  // Les fichiers d'abord : une page gardée sans son code s'ouvrirait vide
  const fichiers = await caches.open(CACHE_FICHIERS);
  await Promise.all(
    fichiersDe(await reponse.clone().text()).map(async (f) => {
      if (!(await fichiers.match(f, { ignoreVary: true }))) await fichiers.add(f);
    })
  );
  await (await caches.open(CACHE_PAGES)).put(chemin, reponse);
}

/** Efface les plus anciens fichiers dont aucune page gardée n'a besoin. */
async function nettoyer() {
  const fichiers = await caches.open(CACHE_FICHIERS);
  const cles = await fichiers.keys();
  if (cles.length <= MAX_FICHIERS) return;

  const pages = await caches.open(CACHE_PAGES);
  const utiles = new Set();
  for (const cle of await pages.keys()) {
    const page = await pages.match(cle, { ignoreVary: true });
    for (const f of fichiersDe(await page.text())) utiles.add(new URL(f, self.location.origin).href);
  }
  const enTrop = cles.filter((c) => !utiles.has(c.url)).slice(0, cles.length - MAX_FICHIERS);
  await Promise.all(enTrop.map((c) => fichiers.delete(c)));
}
