---
name: audit-playwright
description: Lance l'audit de sécurité et de non-régression CampTrack avec Playwright (contrôle d'accès des routes API, SSRF, brute-force, en-têtes HTTP, parcours de connexion) et résume les failles encore présentes. À utiliser quand on demande d'auditer, tester ou vérifier la sécurité de l'application, ou après une correction pour confirmer qu'elle tient.
---

# Audit Playwright — CampTrack

La suite vit dans `e2e/` et la config dans `playwright.config.ts`. Chaque test décrit le comportement
**sécurisé attendu** : un test rouge = une faille encore présente, un test vert = corrigée.

## Règle absolue : aucune écriture en base

Le `.env` local pointe vers la base Supabase **partagée** entre branches (voir mémoire projet).
Tout nouveau test doit rester non destructif :
- sondes sans authentification ou avec des identifiants inexistants (`randomUUID()`) ;
- emails de test `audit-<uuid>@example.com` (un domaine `.invalid` est rejeté par Joi → 400) ;
- jamais de POST/PUT/PATCH/DELETE qui réussirait sur une vraie donnée.
Un parcours qui doit écrire nécessite une base de test dédiée : le signaler au lieu de l'écrire.

## Lancer

1. `npx playwright install chromium` si le navigateur manque.
2. `npx playwright test` — démarre `next dev` sur le port 3100 (ou réutilise un serveur déjà lancé).
   - Contre un serveur existant : `E2E_BASE_URL=https://... npx playwright test`.
   - Parcours authentifié (lecture seule) : définir `E2E_EMAIL` et `E2E_PASSWORD`.
   - Un seul thème : `npx playwright test -g "SSRF"`.
3. Rapport HTML : `npx playwright show-report` ; traces des échecs dans `test-results/`.

## Restituer

Pour chaque test en échec, donner : la faille (en une phrase), le statut HTTP reçu vs attendu,
le fichier à corriger, et l'approche de correction. Les tests verts qui étaient rouges lors de
l'audit précédent sont à signaler comme corrections confirmées. Quand une faille est corrigée,
ne pas modifier le test pour le faire passer : c'est le code qui doit changer.

## Ajouter un test

Ajouter le cas dans `e2e/audit-securite.spec.ts` (ou un nouveau `e2e/*.spec.ts`) dans le
`describe` du thème, avec un message d'assertion qui explique la faille si le test échoue.
