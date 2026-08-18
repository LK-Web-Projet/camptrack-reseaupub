Channel Discord automatique + checklist par campagne
Contexte
À chaque création de campagne dans CampTrack, l'utilisateur veut qu'un channel Discord soit créé automatiquement (nommé d'après la campagne) dans un serveur Discord déjà lié à l'app, avec une checklist de tâches directement cochable dans le channel (boutons Discord), pour que le suivi opérationnel de la campagne "transite" par Discord.

État actuel (vérifié dans le code) : aucune intégration Discord dans l'app aujourd'hui (seule mention : un webhook Discord dans .github/workflows/deploy.yml pour les notifs de déploiement CI, sans rapport). Aucun modèle de checklist/tâche n'existe. app/api/campagnes/route.ts (POST, lignes 132-277) crée la campagne et retourne, sans effet de bord. Le déploiement est un conteneur Docker persistant sur VPS auto-hébergé (infra/Dockerfile, node server.js), pas du serverless — mais le process Next.js n'a pas de serveur custom (server.js est le build standalone généré par Next), donc pas de point d'accroche pour un bot à connexion permanente sans en ajouter un.

Décisions prises avec l'utilisateur :

Connexion bot = Endpoint HTTP (Discord "Interactions Endpoint URL"), pas de bot discord.js à connexion permanente. Une simple route API Next.js reçoit les clics de bouton — s'intègre nativement au modèle de déploiement existant, aucun process supplémentaire à surveiller.
Checklist configurable par service — même logique que materiels_service/champs_rapport déjà en place dans ce projet : chaque service définit sa propre liste de tâches type.
Organisation Discord = une catégorie unique "Campagnes" — tous les channels de campagnes y sont créés, configurée une fois (ID en variable d'environnement).
Étapes côté Discord (à faire par l'utilisateur, hors code)
Créer une Application Discord sur discord.com/developers/applications, y ajouter un Bot → récupérer Bot Token, Public Key, Application ID.
Inviter le bot sur le serveur cible avec les scopes bot + applications.commands et les permissions Manage Channels, Send Messages, View Channels.
Créer manuellement dans Discord la catégorie "Campagnes" → noter son Category ID, et l'ID du serveur (Guild ID).
Une fois la route /api/discord/interactions déployée (étape 7 ci-dessous) et joignable en HTTPS, renseigner cette URL comme "Interactions Endpoint URL" dans les paramètres de l'application Discord — Discord enverra un PING de vérification que la route doit valider (voir étape 7).
Changements côté code
1. Variables d'environnement (.env.exemple + déploiement)
DISCORD_BOT_TOKEN=...
DISCORD_PUBLIC_KEY=...
DISCORD_GUILD_ID=...
DISCORD_CAMPAGNES_CATEGORY_ID=...
Si l'une de ces variables est absente (ex. environnement de dev sans Discord configuré), l'intégration se désactive silencieusement (log unique, no-op) — la création de campagne continue de fonctionner normalement partout où Discord n'est pas configuré.

2. Dépendance
Ajouter discord-interactions (léger, juste la vérification de signature Ed25519 + types de réponse d'interaction) — pas discord.js, puisqu'aucune connexion Gateway permanente n'est nécessaire avec l'approche "Interactions Endpoint".

3. Schéma Prisma — 3 nouveaux modèles
// Config par service (mirroring materiels_service / champs_rapport)
model ChecklistTemplateItem {
  id_checklist_item String   @id @default(cuid())
  id_service          String
  libelle              String
  ordre                Int      @default(0)
  actif                Boolean  @default(true)
  created_at           DateTime @default(now())
  updated_at           DateTime @updatedAt
  service              Service  @relation(fields: [id_service], references: [id_service], onDelete: Cascade)

  @@map("checklist_template_items")
}

// Lien 1:1 campagne <-> channel Discord créé pour elle
model CampagneDiscordChannel {
  id_discord_channel String   @id @default(cuid())
  id_campagne          String   @unique
  channel_id            String
  message_id            String?
  created_at             DateTime @default(now())
  campagne               Campagne @relation(fields: [id_campagne], references: [id_campagne], onDelete: Cascade)

  @@map("campagne_discord_channels")
}

// Tâches réelles de la campagne (copiées du template au moment de la création,
// donc éditer le template plus tard n'affecte pas les campagnes déjà créées)
model CampagneTache {
  id_tache      String    @id @default(cuid())
  id_campagne    String
  libelle         String
  complete        Boolean   @default(false)
  ordre           Int       @default(0)
  completed_at   DateTime?
  completed_by   String?
  created_at     DateTime  @default(now())
  campagne        Campagne  @relation(fields: [id_campagne], references: [id_campagne], onDelete: Cascade)

  @@map("campagne_taches")
}
relations ajoutées sur Service (checklist_template_items) et Campagne (discord_channel, taches). Migration SQL préparée dans prisma/migrations/add_discord_checklist.sql, pas exécutée sans confirmation explicite (comme les migrations précédentes de ce projet).
Limite Discord à connaître : un message ne peut contenir que 5 lignes de boutons × 5 boutons = 25 max. Si un service configure plus de 25 tâches, le service discordCampagneService (point 6) répartira sur plusieurs messages à la suite dans le même channel — à documenter dans l'UI de config ("25 tâches max par message, au-delà : plusieurs messages").

4. Client Discord — lib/integrations/discordClient.ts (nouveau)
Même convention que lib/integrations/proformaClient.ts (seul appel externe existant dans ce projet) : fetch() natif, pas de SDK, erreurs remontées via AppError. Fonctions :

createChannel(nom: string): Promise<{ id: string }> — POST /guilds/{GUILD_ID}/channels (type: 0, parent_id: CATEGORY_ID).
postChecklistMessages(channelId, nomCampagne, taches): Promise<{ messageIds: string[] }> — poste un ou plusieurs messages avec des components (boutons), custom_id = tache:{id_tache}, label ⬜/✅ + style secondary/success selon l'état.
updateChecklistMessage(channelId, messageId, taches) — reconstruit les boutons d'un message existant (utilisé par le handler d'interaction après un clic, et potentiellement par une action de resynchro côté app plus tard).
verifyDiscordRequest(rawBody, signature, timestamp): boolean — vérifie la signature Ed25519 via discord-interactions.
5. UI de config — checklist par service (mirroring exact de MaterielsServiceManager/MaterielServiceFormModal)
components/services/ChecklistTemplateManager.tsx + ChecklistTemplateFormModal.tsx (nouveaux) — même pattern liste/ajout/édition/désactivation logique (actif:false, jamais de suppression physique).
app/api/services/[id]/checklist-items/route.ts (GET/POST) + [itemId]/route.ts (PATCH uniquement) — même forme que les routes materiels-service, rôles ROLES.prestataires.lecture (GET) / ROLES.services.ecriture (POST/PATCH, ADMIN).
Montés dans components/services/DetailService.tsx, nouvelle section "Checklist Discord".
6. Service applicatif — lib/services/discordCampagneService.ts (nouveau)
createDiscordChannelForCampagne(campagne) :

Court-circuite si les variables d'env Discord ne sont pas toutes définies.
discordClient.createChannel(campagne.nom_campagne).
Récupère les ChecklistTemplateItem actifs du service de la campagne (triés par ordre) ; si aucun n'est configuré, crée le channel sans checklist (juste un message d'accueil informatif).
Crée les CampagneTache (copie du template, complete:false).
discordClient.postChecklistMessages(...).
prisma.campagneDiscordChannel.create({ id_campagne, channel_id, message_id }). Toute erreur après la création du channel est loguée (état dégradé acceptable : channel créé sans checklist, visible pour suivi manuel) plutôt que de tenter un rollback complexe.
7. Accroche à la création de campagne — app/api/campagnes/route.ts
Après le $transaction existant (ligne ~267) qui crée la campagne, appel best-effort, non bloquant :

createDiscordChannelForCampagne(campagne).catch((err) =>
  console.error("Échec création channel Discord pour la campagne", campagne.id_campagne, err)
);
Volontairement pas de await bloquant la réponse HTTP : la création de campagne ne doit jamais échouer ni ralentir à cause de Discord (2 appels externes séquentiels = latence non négligeable si synchrone).

8. Endpoint d'interactions Discord — app/api/discord/interactions/route.ts (nouveau, public)
Lit le corps brut (obligatoire pour la vérification de signature — pas de request.json() avant vérification).
Vérifie la signature via les en-têtes X-Signature-Ed25519/X-Signature-Timestamp → 401 si invalide.
type === 1 (PING) → répond { type: 1 } (requis par Discord pour valider l'URL au moment de la configurer dans le portail développeur).
type === 3 (clic sur bouton) → extrait id_tache du custom_id, bascule complete en base (completed_at, completed_by = id Discord du cliqueur), recharge les tâches de la campagne, répond en direct avec type: 7 (UPDATE_MESSAGE) et les boutons reconstruits — dans la fenêtre de 3s imposée par Discord (un toggle + refetch simple tient largement dedans).
Cette route contourne volontairement l'auth JWT habituelle (requireAuth) — commentaire explicite dans le code pour qu'un futur passage n'essaie pas de l'y ajouter par réflexe et casse l'intégration.
9. Visibilité côté app (bonus, peu coûteux vu les données déjà là)
Petit bloc "Checklist Discord" en lecture seule dans components/campagnes/DetailCampagne.tsx : liste des CampagneTache avec leur état ✅/⬜, lien "Ouvrir dans Discord" (https://discord.com/channels/{GUILD_ID}/{channel_id}). Facile à retirer du périmètre si non souhaité pour un premier lot.

10. Traçabilité
HISTORIQUE.md : entrée datée (pourquoi/quoi), selon la convention du projet.

Vérification
npx prisma generate après l'édition du schéma (sûr).
npx tsc --noEmit + eslint sur les fichiers touchés/créés.
Config Discord de test (étapes manuelles ci-dessus) + variables d'env renseignées.
Enregistrer l'Interactions Endpoint URL dans le portail développeur Discord → confirmer que le PING de vérification automatique passe (nécessite l'endpoint déployé et joignable en HTTPS).
Configurer 2-3 tâches sur un service de test.
Créer une campagne pour ce service dans CampTrack → confirmer qu'un channel Discord nommé d'après la campagne apparaît dans la catégorie "Campagnes", avec un message listant la checklist en boutons.
Cliquer un bouton dans Discord → confirmer que le message se met à jour (⬜→✅), que CampagneTache.complete change en base, et que le bloc "Checklist Discord" dans DetailCampagne.tsx (si implémenté) reflète l'état.
Retirer temporairement les variables d'env Discord → confirmer que la création de campagne fonctionne toujours normalement, sans erreur visible pour l'utilisateur, juste sans channel créé — valide le design "best-effort, non bloquant".Channel Discord automatique + checklist par campagne
Contexte
À chaque création de campagne dans CampTrack, l'utilisateur veut qu'un channel Discord soit créé automatiquement (nommé d'après la campagne) dans un serveur Discord déjà lié à l'app, avec une checklist de tâches directement cochable dans le channel (boutons Discord), pour que le suivi opérationnel de la campagne "transite" par Discord.

État actuel (vérifié dans le code) : aucune intégration Discord dans l'app aujourd'hui (seule mention : un webhook Discord dans .github/workflows/deploy.yml pour les notifs de déploiement CI, sans rapport). Aucun modèle de checklist/tâche n'existe. app/api/campagnes/route.ts (POST, lignes 132-277) crée la campagne et retourne, sans effet de bord. Le déploiement est un conteneur Docker persistant sur VPS auto-hébergé (infra/Dockerfile, node server.js), pas du serverless — mais le process Next.js n'a pas de serveur custom (server.js est le build standalone généré par Next), donc pas de point d'accroche pour un bot à connexion permanente sans en ajouter un.

Décisions prises avec l'utilisateur :

Connexion bot = Endpoint HTTP (Discord "Interactions Endpoint URL"), pas de bot discord.js à connexion permanente. Une simple route API Next.js reçoit les clics de bouton — s'intègre nativement au modèle de déploiement existant, aucun process supplémentaire à surveiller.
Checklist configurable par service — même logique que materiels_service/champs_rapport déjà en place dans ce projet : chaque service définit sa propre liste de tâches type.
Organisation Discord = une catégorie unique "Campagnes" — tous les channels de campagnes y sont créés, configurée une fois (ID en variable d'environnement).
Étapes côté Discord (à faire par l'utilisateur, hors code)
Créer une Application Discord sur discord.com/developers/applications, y ajouter un Bot → récupérer Bot Token, Public Key, Application ID.
Inviter le bot sur le serveur cible avec les scopes bot + applications.commands et les permissions Manage Channels, Send Messages, View Channels.
Créer manuellement dans Discord la catégorie "Campagnes" → noter son Category ID, et l'ID du serveur (Guild ID).
Une fois la route /api/discord/interactions déployée (étape 7 ci-dessous) et joignable en HTTPS, renseigner cette URL comme "Interactions Endpoint URL" dans les paramètres de l'application Discord — Discord enverra un PING de vérification que la route doit valider (voir étape 7).
Changements côté code
1. Variables d'environnement (.env.exemple + déploiement)
DISCORD_BOT_TOKEN=...
DISCORD_PUBLIC_KEY=...
DISCORD_GUILD_ID=...
DISCORD_CAMPAGNES_CATEGORY_ID=...
Si l'une de ces variables est absente (ex. environnement de dev sans Discord configuré), l'intégration se désactive silencieusement (log unique, no-op) — la création de campagne continue de fonctionner normalement partout où Discord n'est pas configuré.

2. Dépendance
Ajouter discord-interactions (léger, juste la vérification de signature Ed25519 + types de réponse d'interaction) — pas discord.js, puisqu'aucune connexion Gateway permanente n'est nécessaire avec l'approche "Interactions Endpoint".

3. Schéma Prisma — 3 nouveaux modèles
// Config par service (mirroring materiels_service / champs_rapport)
model ChecklistTemplateItem {
  id_checklist_item String   @id @default(cuid())
  id_service          String
  libelle              String
  ordre                Int      @default(0)
  actif                Boolean  @default(true)
  created_at           DateTime @default(now())
  updated_at           DateTime @updatedAt
  service              Service  @relation(fields: [id_service], references: [id_service], onDelete: Cascade)

  @@map("checklist_template_items")
}

// Lien 1:1 campagne <-> channel Discord créé pour elle
model CampagneDiscordChannel {
  id_discord_channel String   @id @default(cuid())
  id_campagne          String   @unique
  channel_id            String
  message_id            String?
  created_at             DateTime @default(now())
  campagne               Campagne @relation(fields: [id_campagne], references: [id_campagne], onDelete: Cascade)

  @@map("campagne_discord_channels")
}

// Tâches réelles de la campagne (copiées du template au moment de la création,
// donc éditer le template plus tard n'affecte pas les campagnes déjà créées)
model CampagneTache {
  id_tache      String    @id @default(cuid())
  id_campagne    String
  libelle         String
  complete        Boolean   @default(false)
  ordre           Int       @default(0)
  completed_at   DateTime?
  completed_by   String?
  created_at     DateTime  @default(now())
  campagne        Campagne  @relation(fields: [id_campagne], references: [id_campagne], onDelete: Cascade)

  @@map("campagne_taches")
}
relations ajoutées sur Service (checklist_template_items) et Campagne (discord_channel, taches). Migration SQL préparée dans prisma/migrations/add_discord_checklist.sql, pas exécutée sans confirmation explicite (comme les migrations précédentes de ce projet).
Limite Discord à connaître : un message ne peut contenir que 5 lignes de boutons × 5 boutons = 25 max. Si un service configure plus de 25 tâches, le service discordCampagneService (point 6) répartira sur plusieurs messages à la suite dans le même channel — à documenter dans l'UI de config ("25 tâches max par message, au-delà : plusieurs messages").

4. Client Discord — lib/integrations/discordClient.ts (nouveau)
Même convention que lib/integrations/proformaClient.ts (seul appel externe existant dans ce projet) : fetch() natif, pas de SDK, erreurs remontées via AppError. Fonctions :

createChannel(nom: string): Promise<{ id: string }> — POST /guilds/{GUILD_ID}/channels (type: 0, parent_id: CATEGORY_ID).
postChecklistMessages(channelId, nomCampagne, taches): Promise<{ messageIds: string[] }> — poste un ou plusieurs messages avec des components (boutons), custom_id = tache:{id_tache}, label ⬜/✅ + style secondary/success selon l'état.
updateChecklistMessage(channelId, messageId, taches) — reconstruit les boutons d'un message existant (utilisé par le handler d'interaction après un clic, et potentiellement par une action de resynchro côté app plus tard).
verifyDiscordRequest(rawBody, signature, timestamp): boolean — vérifie la signature Ed25519 via discord-interactions.
5. UI de config — checklist par service (mirroring exact de MaterielsServiceManager/MaterielServiceFormModal)
components/services/ChecklistTemplateManager.tsx + ChecklistTemplateFormModal.tsx (nouveaux) — même pattern liste/ajout/édition/désactivation logique (actif:false, jamais de suppression physique).
app/api/services/[id]/checklist-items/route.ts (GET/POST) + [itemId]/route.ts (PATCH uniquement) — même forme que les routes materiels-service, rôles ROLES.prestataires.lecture (GET) / ROLES.services.ecriture (POST/PATCH, ADMIN).
Montés dans components/services/DetailService.tsx, nouvelle section "Checklist Discord".
6. Service applicatif — lib/services/discordCampagneService.ts (nouveau)
createDiscordChannelForCampagne(campagne) :

Court-circuite si les variables d'env Discord ne sont pas toutes définies.
discordClient.createChannel(campagne.nom_campagne).
Récupère les ChecklistTemplateItem actifs du service de la campagne (triés par ordre) ; si aucun n'est configuré, crée le channel sans checklist (juste un message d'accueil informatif).
Crée les CampagneTache (copie du template, complete:false).
discordClient.postChecklistMessages(...).
prisma.campagneDiscordChannel.create({ id_campagne, channel_id, message_id }). Toute erreur après la création du channel est loguée (état dégradé acceptable : channel créé sans checklist, visible pour suivi manuel) plutôt que de tenter un rollback complexe.
7. Accroche à la création de campagne — app/api/campagnes/route.ts
Après le $transaction existant (ligne ~267) qui crée la campagne, appel best-effort, non bloquant :

createDiscordChannelForCampagne(campagne).catch((err) =>
  console.error("Échec création channel Discord pour la campagne", campagne.id_campagne, err)
);
Volontairement pas de await bloquant la réponse HTTP : la création de campagne ne doit jamais échouer ni ralentir à cause de Discord (2 appels externes séquentiels = latence non négligeable si synchrone).

8. Endpoint d'interactions Discord — app/api/discord/interactions/route.ts (nouveau, public)
Lit le corps brut (obligatoire pour la vérification de signature — pas de request.json() avant vérification).
Vérifie la signature via les en-têtes X-Signature-Ed25519/X-Signature-Timestamp → 401 si invalide.
type === 1 (PING) → répond { type: 1 } (requis par Discord pour valider l'URL au moment de la configurer dans le portail développeur).
type === 3 (clic sur bouton) → extrait id_tache du custom_id, bascule complete en base (completed_at, completed_by = id Discord du cliqueur), recharge les tâches de la campagne, répond en direct avec type: 7 (UPDATE_MESSAGE) et les boutons reconstruits — dans la fenêtre de 3s imposée par Discord (un toggle + refetch simple tient largement dedans).
Cette route contourne volontairement l'auth JWT habituelle (requireAuth) — commentaire explicite dans le code pour qu'un futur passage n'essaie pas de l'y ajouter par réflexe et casse l'intégration.
9. Visibilité côté app (bonus, peu coûteux vu les données déjà là)
Petit bloc "Checklist Discord" en lecture seule dans components/campagnes/DetailCampagne.tsx : liste des CampagneTache avec leur état ✅/⬜, lien "Ouvrir dans Discord" (https://discord.com/channels/{GUILD_ID}/{channel_id}). Facile à retirer du périmètre si non souhaité pour un premier lot.

10. Traçabilité
HISTORIQUE.md : entrée datée (pourquoi/quoi), selon la convention du projet.

Vérification
npx prisma generate après l'édition du schéma (sûr).
npx tsc --noEmit + eslint sur les fichiers touchés/créés.
Config Discord de test (étapes manuelles ci-dessus) + variables d'env renseignées.
Enregistrer l'Interactions Endpoint URL dans le portail développeur Discord → confirmer que le PING de vérification automatique passe (nécessite l'endpoint déployé et joignable en HTTPS).
Configurer 2-3 tâches sur un service de test.
Créer une campagne pour ce service dans CampTrack → confirmer qu'un channel Discord nommé d'après la campagne apparaît dans la catégorie "Campagnes", avec un message listant la checklist en boutons.
Cliquer un bouton dans Discord → confirmer que le message se met à jour (⬜→✅), que CampagneTache.complete change en base, et que le bloc "Checklist Discord" dans DetailCampagne.tsx (si implémenté) reflète l'état.
Retirer temporairement les variables d'env Discord → confirmer que la création de campagne fonctionne toujours normalement, sans erreur visible pour l'utilisateur, juste sans channel créé — valide le design "best-effort, non bloquant".