# CampTrack API

**Version : 1.0.0**

> API RESTful pour la gestion des campagnes publicitaires sur tricycles, avec authentification JWT et gestion des rôles.

La version affichée ci-dessus provient de `package.json` (`version`) et est exposée à l'application via
la variable d'environnement `NEXT_PUBLIC_APP_VERSION` (voir `next.config.ts` → `lib/version.ts`),
utilisée notamment pour l'affichage en bas de la sidebar (`components/app-sidebar.tsx`). Pour publier une
nouvelle version : mettre à jour `version` dans `package.json`, rien d'autre à changer côté code.

## Table des matières

- [Description](#description)
- [Technologies](#technologies)
- [Installation](#installation)
- [Configuration](#configuration)
- [Gestion des Campagnes](#gestion-des-campagnes)
- [API Reference](#api-reference)
- [Gestion des paiements prestataires](#gestion-des-paiements-prestataires)
- [Sécurité](#sécurité--gestion-des-accès)
- [Technique](#technique)
- [Documentation](#documentation)
- [Historique des modifications](#historique-des-modifications)

## Description

CampTrack est une API développée avec Next.js (App Router) permettant de gérer les campagnes publicitaires, les utilisateurs et leurs rôles. Elle propose une authentification sécurisée JWT avec refresh tokens, une gestion fine des permissions, et une documentation OpenAPI.

### Fonctionnalités principales

- 🔐 Authentification JWT avec refresh tokens
- 👥 Gestion sécurisée des sessions (stockage hash)
- 🛡️ CRUD Utilisateurs (admin-only)
- 📊 Gestion des rôles (ADMIN, SUPERVISEUR_CAMPAGNE, etc.)
- 🚀 Gestion des campagnes publicitaires
- 📍 Gestion des lieux et prestataires
- ✅ Validation des données (Joi)
- 📖 Documentation OpenAPI

## Technologies

### Backend
- **Next.js 14** (App Router) - Framework React full-stack
- **Prisma** - ORM avec migrations  
- **PostgreSQL** - Base de données relationnelle
- **JWT** - Authentification sécurisée
- **bcryptjs** - Hashage des mots de passe
- **Joi** - Validation des données
- **TypeScript** - Typage statique

### Frontend
- **Next.js** - Framework React 
- **shadcn/ui** - Composants UI
- **TailwindCSS** - Framework CSS

## Structure du Projet

```
.
├── app/                    # Routes et API handlers
│   ├── api/               # API REST endpoints
│   │   ├── auth/          # Authentication
│   │   ├── users/         # Users management 
│   │   └── ...           # Other endpoints
│   └── ...               # Frontend pages
├── lib/                   # Shared libraries
│   ├── auth/             # Auth utilities
│   ├── validation/       # Joi schemas
│   └── business/         # Business logic
└── prisma/               # Database
    ├── schema.prisma     # DB schema
    └── migrations/       # Migration history
```

## Installation

1. **Prérequis**
   - Node.js >= 20 (l'image Docker de production utilise Node 22)
   - pnpm
   - PostgreSQL >= 15

2. **Cloner le projet**
   ```bash
   git clone <repo-url>
   cd camptrack-reseaupub
   ```

3. **Installer les dépendances**
   ```bash
   pnpm install
   ```

## Configuration

1. **Variables d'environnement**

   Créez un fichier `.env` à la racine :

   ```env
   DATABASE_URL="postgresql://user:pass@localhost:5432/camptrack"
   DIRECT_URL="postgresql://user:pass@localhost:5432/camptrack"
   JWT_ACCESS_SECRET=<votre-secret-jwt-access>
   JWT_REFRESH_SECRET=<votre-secret-jwt-refresh>
   NODE_ENV=development
   CRON_SECRET=<votre-secret-cron>
   ```
   `DIRECT_URL` est utilisé par Prisma pour les migrations (utile notamment avec Prisma Accelerate, où `DATABASE_URL` passe par un proxy).

   

   Pour générer des secrets JWT sécurisés :
   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"
   ```

2. **Initialiser la base de données**
   ```bash
   pnpm exec prisma generate    # Génère le client Prisma
   pnpm exec prisma migrate dev # Applique les migrations
   ```

3. **Créer un administrateur**
   ```bash
   pnpm exec prisma db seed
   ```

4. **Lancer le serveur**
   ```bash
   pnpm dev
   ```

   L'API sera disponible sur `http://localhost:3000/api`

## API Reference

### Campagnes (Gestion des campagnes publicitaires)

#### `GET /api/campagnes`
Liste toutes les campagnes (paginée)

Paramètres de requête:
- `page`: numéro de page (défaut: 1)
- `limit`: nombre d'éléments par page (défaut: 50)
- `status`: filtrer par statut
- `clientId`: filtrer par client
- `lieuId`: filtrer par lieu

#### `POST /api/campagnes`
Créer une nouvelle campagne :
```json
{
  "nom_campagne": "string",
  "description": "string",
  "objectif": "string",
  "type_campagne": "MASSE|CIBLEE",
  "date_debut": "2025-01-01T00:00:00Z",
  "date_fin": "2025-01-15T00:00:00Z",
  "id_client": "string",
  "id_lieu": "string",
  "id_service": "string"
}
```

#### `GET /api/campagnes/:id`
Détails d'une campagne avec ses relations (client, lieu, prestataires)

#### `PUT /api/campagnes/:id`
Modifier une campagne

#### `DELETE /api/campagnes/:id`
Supprimer une campagne

#### `PUT /api/campagnes/:id/status`
Changer le statut d'une campagne :
```json
{
  "status": "PLANIFIEE|EN_COURS|TERMINEE|ANNULEE"
}
```

### Prestataires (Gestion des prestataires)

#### `GET /api/prestataires`
Liste tous les prestataires (paginée)

#### `POST /api/prestataires` 
Créer un nouveau prestataire :
```json
{
  "nom": "string",
  "prenom": "string",
  "telephone": "string",
  "email": "string",
  "adresse": "string",
  "zone_intervention": "string"
}
```

#### `GET /api/prestataires/:id`
Détails d'un prestataire

#### `PUT /api/prestataires/:id`
Modifier un prestataire

#### `DELETE /api/prestataires/:id`
Supprimer un prestataire

#### `GET /api/campagnes/:id/prestataires`
Liste les prestataires affectés à une campagne

#### `POST /api/campagnes/:id/prestataires`
Affecter un ou plusieurs prestataires à une campagne :
```json
{
  "id_prestataire": "string"           // ou
  "id_prestataires": ["id1", "id2"]
}
```
Comportement important :
- date_creation de l'affectation = date d'assignation (now).
- date_fin de l'affectation = date d'assignation + durée de la campagne (jours inclusifs). Ex. campagne 15/06 → 15/07 = 31 jours → assignation le 20/06 aura date_fin = 20/06 + 31 jours.
- Si les dates de campagne sont absentes/invalides, la date_fin conserve la valeur existante (comportement antérieur).

### Lieux (Gestion des lieux d'intervention)

#### `GET /api/lieux`
Liste tous les lieux (paginée)

#### `POST /api/lieux`
Créer un nouveau lieu :
```json
{
  "nom": "string",
  "adresse": "string",
  "ville": "string",
  "code_postal": "string",
  "type": "QUARTIER|AVENUE|PLACE",
  "description": "string"
}
```

#### `GET /api/lieux/:id`
Détails d'un lieu

#### `PUT /api/lieux/:id`
Modifier un lieu

#### `DELETE /api/lieux/:id`
Supprimer un lieu

### Authentification

#### `POST /api/auth/login`
```json
{
  "email": "string",
  "password": "string"
}
```
Réponse :
```json
{
  "user": {
    "id_user": "string",
    "email": "string",
    "type_user": "ADMIN|SUPERVISEUR_CAMPAGNE|CONTROLEUR|OPERATIONNEL|EQUIPE|COMPTABLE"
  },
  "accessToken": "string",
  "refreshToken": "string"
}
```
Le `accessToken` et le `refreshToken` sont aussi posés en cookies `HttpOnly` (`accessToken` 15 min, `refreshToken` 7 jours).

#### `POST /api/auth/refresh`
```json
{
  "refreshToken": "string"
}
```

#### `POST /api/auth/logout`
```json
{
  "refreshToken": "string"
}
```

### Gestion des Campagnes

#### `GET /api/campagnes`
Liste toutes les campagnes (paginée)

Paramètres de requête:
- `page`: numéro de page (défaut: 1)
- `limit`: nombre d'éléments par page (défaut: 50)
- `status`: filtrer par statut
- `clientId`: filtrer par client
- `lieuId`: filtrer par lieu

#### `POST /api/campagnes`
Créer une nouvelle campagne :
```json
{
  "nom_campagne": "string",
  "description": "string",
  "objectif": "string",
  "type_campagne": "MASSE|CIBLEE",
  "date_debut": "2025-01-01T00:00:00Z",
  "date_fin": "2025-01-15T00:00:00Z",
  "id_client": "string",
  "id_lieu": "string",
  "id_service": "string"
}
```

#### `GET /api/campagnes/:id`
Détails d'une campagne avec ses relations (client, lieu, prestataires)

#### `PUT /api/campagnes/:id`
Modifier une campagne

#### `DELETE /api/campagnes/:id`
Supprimer une campagne

#### `PUT /api/campagnes/:id/status`
Changer le statut d'une campagne :
```json
{
  "status": "PLANIFIEE|EN_COURS|TERMINEE|ANNULEE"
}
```

### Gestion des Prestataires

#### `GET /api/campagnes/:id/prestataires`
Liste les prestataires affectés à une campagne

#### `POST /api/campagnes/:id/prestataires`
Affecter un prestataire :
```json
{
  "id_prestataire": "string"
}
```

### Gestion des Fichiers

#### `GET /api/campagnes/:id/fichiers`
Liste les fichiers d'une campagne

Paramètres de requête:
- `type`: filtrer par type de fichier

### Utilisateurs (ADMIN only)

#### `POST /api/users`
Créer un utilisateur (ADMIN only) :
```json
{
  "email": "string",
  "password": "string",
  "nom": "string",
  "prenom": "string",
  "type_user": "ADMIN|SUPERVISEUR_CAMPAGNE|CONTROLEUR|OPERATIONNEL|EQUIPE|COMPTABLE",
  "contact": "string (optionnel)"
}
```

#### `GET /api/users`
Liste tous les utilisateurs (paginé)

#### `GET /api/users/:id`
Détails d'un utilisateur

#### `PUT /api/users/:id`
Modifier un utilisateur

#### `DELETE /api/users/:id`
Supprimer un utilisateur

### Documentation API

#### `GET /api/docs`
Documentation OpenAPI complète de l'API

## Gestion des paiements prestataires

Le paiement d'un prestataire sur une campagne (`PaiementPrestataire`) est composé de :
- **paiement_base** : montant de référence pour la campagne/l'affectation (installation) ou pour la
  désinstallation (`type: DESINSTALLATION`).
- **sanction_montant** : somme des pénalités appliquées (matériel en mauvais état, cf. `MaterielsCase`).
- **paiement_final** = `paiement_base - sanction_montant` (jamais négatif).

### Configuration des paiements (`ConfigurationPaiement`)

Le montant de base d'installation, le montant de pénalité et le montant de désinstallation **ne sont
plus codés en dur** dans les routes. Ils sont définis par service (`Service`) et par type de client
(`ClientType` : EXTERNE / INTERNE), dans la table `ConfigurationPaiement` (contrainte d'unicité sur
`id_service` + `type_client`) :
- `montant_base` : paiement d'installation.
- `montant_penalite` : montant déduit par matériel en mauvais état.
- `montant_desinstallation` : paiement forfaitaire généré à la confirmation de désinstallation
  (`type: DESINSTALLATION`).

- Le calcul passe systématiquement par `getConfigurationPaiement(id_service, type_client)`
  (`lib/services/paiementConfig.ts`).
- **Si aucune configuration n'existe** pour le service et le type de client d'une campagne, la
  génération automatique du paiement (lors de l'enregistrement d'un état de matériel, ou de la
  confirmation de désinstallation) est **bloquée avec une erreur explicite** — aucun paiement à 0 ou
  incohérent n'est créé.
- Ce calcul s'applique aux routes `POST/PUT /api/materiels-cases` (génération/mise à jour
  automatique du paiement + pénalité), à `GET /api/paiements/calculer/:id_campagne/:id_prestataire`
  (prévisualisation), et à `confirmUninstallation` (`lib/business/uninstallation.ts`, utilisée par
  `POST /api/campagnes/desinstallation`) pour le paiement de désinstallation.
- Les paiements "tiers" (`type: AUTRE`, créés via la modale *Créer un paiement tiers*) ne passent
  **pas** par cette configuration : leur montant est saisi manuellement par l'utilisateur
  (`POST /api/paiements`).

#### `GET /api/configurations-paiement`
Liste toutes les configurations (avec le service associé). Accès : ADMIN.

#### `POST /api/configurations-paiement`
Créer une configuration :
```json
{
  "id_service": "string",
  "type_client": "EXTERNE|INTERNE",
  "montant_base": 5000,
  "montant_penalite": 2000,
  "montant_desinstallation": 2000
}
```

#### `GET / PUT / DELETE /api/configurations-paiement/:id`
Consulter, modifier (montant_base / montant_penalite) ou supprimer une configuration. Accès : ADMIN.

Interface d'administration : `/dashboard/configurations-paiement` (lien "Config. paiements" dans la
sidebar, visible uniquement par le rôle ADMIN).

## Sécurité & Gestion des accès

### Authentification JWT

- **Access Token**
  - Durée de validité : 15 minutes
  - Renvoyé dans le body + cookie HttpOnly
  - Contient : userId, email, role
  - Algorithme : HS256

- **Refresh Token**
  - Durée de validité : 7 jours
  - Stocké hashé en base
  - Rotation à chaque utilisation
  - Cookie HttpOnly (flag `secure` activé en production)

### Protection des données

- Validation des entrées (Joi)
- Hashage bcrypt (mots de passe)
- Rate limiting sur l'auth : **à ajouter** (non implémenté actuellement)
- Middleware CORS : **à ajouter**
- Headers sécurité (Helmet) : **à ajouter**

### Gestion des rôles

- **ADMIN** : accès total (lecture/écriture sur toutes les ressources)
- **SUPERVISEUR_CAMPAGNE** : gestion des campagnes et prestataires, modification de ses propres campagnes
- **CONTROLEUR** : lecture étendue (campagnes, prestataires, lieux, appels, dysfonctionnements) + validation des dysfonctionnements
- **OPERATIONNEL** : lecture opérationnelle (campagnes, prestataires, appels, dysfonctionnements)
- **EQUIPE** : accès terrain limité (campagnes, lieux, appels, dysfonctionnements)
- **COMPTABLE** : gestion des paiements, lecture des campagnes/prestataires

Détail complet des permissions par ressource : `lib/permissions.ts`.

## Architecture du Projet

```
├── app/                  # Routes et API
│   ├── api/             # Endpoints REST
│   │   ├── auth/        # Authentification
│   │   │   ├── login/   # POST /login
│   │   │   ├── refresh/ # POST /refresh
│   │   │   └── logout/  # POST /logout
│   │   ├── users/      # CRUD utilisateurs
│   │   └── ...        # Autres routes
│   └── ...           # Pages frontend
├── lib/              # Utilitaires
│   ├── auth/        # JWT + bcrypt
│   ├── validation/  # Schémas Joi
│   └── business/    # Logique métier
└── prisma/          # Base de données
    ├── schema.prisma    # Modèles
    └── migrations/      # Migrations
```


🚀 Initialisation du Projet (Équipe)

Prérequis :

pnpm

PostgreSQL

Fichier .env configuré

1️⃣ Cloner et installer les dépendances
git clone <repo-url>
cd camptrack-reseaupub
pnpm install

2️⃣ Configurer les variables d’environnement

Fichier .env :

DATABASE_URL="postgresql://user:pass@localhost:5432/camptrack"
DIRECT_URL="postgresql://user:pass@localhost:5432/camptrack"
JWT_ACCESS_SECRET="<généré-avec-crypto-randomBytes>"
JWT_REFRESH_SECRET="<généré-avec-crypto-randomBytes>"


📄 Copie le fichier .env.exemple en .env et remplis les valeurs.

3️⃣ Appliquer les migrations Prisma
# Première initialisation
npx prisma migrate dev --name init-camptrack-full-schema

# Pour chaque modification du schéma
# Pour chaque modification du schéma (Recommandé en dev)
npx prisma migrate dev --name <nom-changement>

# Pour prototyper rapidement sans historique (Attention aux données)
npx prisma db push

4️⃣ Générer les types Prisma
npx prisma generate

5️⃣ Lancer le projet en mode développement
pnpm dev


API Backend : http://localhost:3000/api/
...

Interface Frontend : http://localhost:3000

🧰 Scripts Utiles

| Script | Commande | Description |
|---|---|---|
| dev | `pnpm dev` | Lance le serveur Next.js |
| build | `pnpm build` | Build de production |
| start | `pnpm start` | Démarre le serveur en prod |
| lint | `pnpm lint` | Vérifie le code (ESLint) |
| test | `pnpm test` | Lance les tests (Vitest) |
| db:seed | `pnpm db:seed` | Crée/rejoue le seed (admin, règles de notif...) |
| prisma:import | `pnpm prisma:import` | Import des prestataires depuis Excel |
| db:backup | `pnpm db:backup` | Sauvegarde de la base |

Pas de scripts `package.json` dédiés pour Prisma Studio/generate/migrate — passer par la CLI directement :
```bash
pnpm exec prisma studio
pnpm exec prisma generate
pnpm exec prisma migrate dev --name <description>
```
💻 Développement Backend (Octavio)
🔀 Branche
git checkout init/backend

🔧 Workflow de développement

Modifier le fichier prisma/schema.prisma

Générer et appliquer la migration :

npx prisma generate
npx prisma migrate dev --name <description>


Coder les routes dans app/api/...

Tester avec Postman ou Thunder Client

Commit clair :

git commit -m "feat(api): ajout /users + rôle ADMIN"

🔒 Sécurité & Bonnes Pratiques

🔑 JWT :

Access Token → durée 15 min

Refresh Token → durée 7 jours

👥 Rôles utilisateurs : ADMIN, SUPERVISEUR_CAMPAGNE, etc.

🧩 Validation : via Joi sur toutes les entrées API

🕵️ Audit : table audit_logs activée

🔐 HTTPS obligatoire en production

⏱️ Rate limiting à ajouter (ex: middleware Next.js dédié ou solution edge type Upstash Ratelimit — `express-rate-limit` ne s'applique pas ici, pas de serveur Express)

📚 Documentation Référente
Thème	Ressource
Framework principal	Next.js Documentation

ORM	Prisma Docs

Migration DB	Prisma Migrations

Authentification	JWT Guide

UI	shadcn/ui Documentation

## Contribution

### Préparer l'environnement

1. **Prérequis**
   - Node.js >= 20 (l'image Docker de production utilise Node 22)
   - pnpm
   - PostgreSQL 15
   - Git

2. **Installation**
   ```bash
   # Cloner le repo
   git clone <repo-url>
   cd camptrack-reseaupub

   # Installer dépendances
   pnpm install

   # Configurer environnement
   cp .env.exemple .env
   # Remplir les variables

   # Setup base de données
   pnpm exec prisma generate
   pnpm exec prisma migrate dev
   pnpm db:seed
   ```

### Développement

1. **Créer une nouvelle branche**
   ```bash
   git checkout -b feat/ma-feature
   ```

2. **Lancer en local**
   ```bash
   # Terminal 1 - API
   pnpm dev

   # Terminal 2 - DB UI (optionnel)
   pnpm prisma:studio
   ```

3. **Tester les changements**
   ```bash
   # Tests unitaires (Vitest)
   pnpm test

   # Watch mode
   pnpm test:watch
   ```

4. **Commit & Push**
   ```bash
   git add .
   git commit -m "feat(scope): description"
   git push origin feat/ma-feature
   ```

### Guide API

1. **Login**
   ```bash
   curl -X POST http://localhost:3000/api/auth/login \
     -H "Content-Type: application/json" \
     -d '{"email":"admin@test.com","password":"test123"}'
   ```

2. **Créer utilisateur (Admin)**
   ```bash
   curl -X POST http://localhost:3000/api/users \
     -H "Content-Type: application/json" \
     -H "Authorization: Bearer <token>" \
     -d '{
       "email": "user@test.com",
       "password": "test123",
       "nom": "Nom",
       "prenom": "Prenom",
       "type_user": "EQUIPE"
     }'
   ```

3. **Refresh token**
   ```bash
   curl -X POST http://localhost:3000/api/auth/refresh \
     -H "Content-Type: application/json" \
     -d '{"refreshToken": "<token>"}'
   ```

4. **Logout**
   ```bash
   curl -X POST http://localhost:3000/api/auth/logout \
     -H "Content-Type: application/json" \
     -d '{"refreshToken": "<token>"}'
   ```

### Bonnes pratiques

1. **Code**
   - TypeScript strict mode
   - ESLint
   - Tests unitaires (Vitest + Testing Library)
   - Tests E2E : non implémentés actuellement

2. **Git**
   - Une feature par branche
   - Commits atomiques
   - PR pour review
   - Squash merge

3. **Sécurité**
   - Tokens JWT en HttpOnly
   - Validation Joi stricte  
   - CORS configuré
   - Rate limiting
   - Audit logs

## 🔑 Sécrets & .env

Créez ou mettez à jour votre fichier `.env` avec ces variables (exemples) — voir `.env.exemple` pour la liste complète :

```text
DATABASE_URL="postgresql://user:password@localhost:5432/camptrack"
DIRECT_URL="postgresql://user:password@localhost:5432/camptrack"
JWT_ACCESS_SECRET=<généré-avec-crypto-randombytes>
JWT_REFRESH_SECRET=<généré-avec-crypto-randombytes>
CRON_SECRET=<généré-avec-crypto-randombytes>
BLOB_READ_WRITE_TOKEN=<token-vercel-blob>
SEED_ADMIN_EMAIL=user@admin.com
SEED_ADMIN_PASSWORD=ChangeMe123!
```

⚠️ Seul `.env` est ignoré par git (voir `.gitignore`) — `.env.local` ne l'est pas dans ce projet, à éviter pour ne pas risquer de committer des secrets.

Générer des secrets robustes (PowerShell) :

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"
```

Ne jamais stocker les secrets de production dans le repo.

## 🧪 Processus pour tester localement (auth)

1) Installer & configurer :

```powershell
pnpm install
# copier .env.exemple -> .env et remplir
```

2) Appliquer les migrations / générer client Prisma (si nécessaire) :

```powershell
pnpm exec prisma generate
pnpm exec prisma migrate dev --name init
```

3) (Optionnel) Seeder admin (si vous voulez créer/mettre à jour l'admin) :

```powershell
# Définit SEED_ADMIN_EMAIL et SEED_ADMIN_PASSWORD dans .env.local si besoin
pnpm exec prisma db seed
```

4) Lancer le serveur :

```powershell
pnpm dev
```

5) Login (obtenir tokens) :

```powershell
curl -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" -d '{"email":"user@admin.com","password":"ChangeMe123!"}'
```

Réponse attendue :
```json
{
	"user": { /* user sans password */ },
	"accessToken": "...",
	"refreshToken": "..."
}
```

6) Créer un nouvel utilisateur (ADMIN only) :

```powershell
curl -X POST http://localhost:3000/api/users \
	-H "Content-Type: application/json" \
	-H "Authorization: Bearer <ACCESS_TOKEN>" \
	-d '{"email":"newuser@local","password":"Password123!","nom":"Nom","prenom":"Prenom","type_user":"EQUIPE"}'
```

7) Rafraîchir le token (rotation) :

```powershell
curl -X POST http://localhost:3000/api/auth/refresh -H "Content-Type: application/json" -d '{"refreshToken":"<REFRESH_TOKEN>"}'
```

La route va vérifier le refreshToken, comparer le hash en DB, révoquer l'ancien et renvoyer un nouvel accessToken + refreshToken.

8) Logout (révoquer refresh token) :

```powershell
curl -X POST http://localhost:3000/api/auth/logout -H "Content-Type: application/json" -d '{"refreshToken":"<REFRESH_TOKEN>"}'
```

## ✅ Bonnes pratiques recommandées

- Stocker les refresh tokens en base hashed (déjà implémenté) — permet la révocation.
- En production, envoyer le refresh token dans un cookie HttpOnly Secure et ne pas le renvoyer dans le body.
- Garder l'access token court (actuellement 15 min) et le refresh token plus long (7 jours) — rotation implémentée.
- Restreindre l'endpoint `register` au rôle ADMIN (déjà fait via `requireAdmin`).
- Ajouter tests E2E pour login/refresh/logout.

## Technique

### Scripts Spécifiques
- **Import Prestataires** : `npx tsx prisma/import-prestataires.ts`
  - Utilise un fichier Excel dans `data/prestataires.xlsx`.
  - Crée les services manquants et génère les IDs.


## Scripts & Commandes

### Scripts NPM
```bash
# Développement
pnpm dev           # Lance le serveur
pnpm build         # Build de production
pnpm start         # Démarre en prod
pnpm lint          # ESLint

# Base de données (Prisma CLI, pas de wrapper pnpm dédié)
pnpm exec prisma studio       # Interface DB
pnpm exec prisma generate     # Génère les types
pnpm exec prisma migrate dev  # Migrations
pnpm db:seed                  # Crée/rejoue le seed
pnpm prisma:import            # Import prestataires (Excel)

# Tests
pnpm test              # Tests unitaires (Vitest)
pnpm test:watch        # Tests en watch
```

### Workflow Git

```bash
# Nouvelle feature
git checkout -b feat/auth-jwt
git add .
git commit -m "feat(auth): implementation JWT"
git push origin feat/auth-jwt

# Review & merge
git checkout main
git pull origin main
git merge feat/auth-jwt
git push origin main
```

## Documentation

### Docs officielles
- [Next.js](https://nextjs.org/docs)
- [Prisma](https://www.prisma.io/docs/)
- [JWT](https://jwt.io/introduction)
- [TailwindCSS](https://tailwindcss.com/docs)

### Outils recommandés
- Thunder Client (VS Code) - Tests API
- Prisma VS Code - Support schema
- Git Graph - Visualisation Git

### API OpenAPI
Spec disponible sur `GET /api/docs`

## Historique des modifications

Voir [HISTORIQUE.md](./HISTORIQUE.md) pour le journal détaillé des modifications apportées au projet
(corrections, nouvelles fonctionnalités, incidents et leur résolution).
