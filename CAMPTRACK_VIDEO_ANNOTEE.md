# CampTrack — Afficher la vidéo analysée (floutée + annotée)

> Spécification pour l'agent de développement CampTrack.
> Le worker trafic-track (`worker_camptrack.py`) est **déjà prêt** et suit exactement ce contrat.
> Tant que la route du §3 n'existe pas, le worker envoie les comptages sans vidéo : rien ne casse.

## 1. Objectif

Après une analyse, l'utilisateur voit **la vidéo analysée** à la place de la vidéo originale :
- visages et têtes floutés, zones de plaques floutées (floutage fait par le worker AVANT le dessin) ;
- boîtes colorées par classe, libellé et identifiant de suivi (« Piéton #12 ») ;
- bandeau « Personnes : N   Véhicules : M » qui s'incrémente pendant la lecture.

La vidéo **originale** (non floutée) n'est plus montrée qu'aux rôles autorisés (administrateurs).

## 2. Flux

```mermaid
sequenceDiagram
  participant W as Worker (Kaggle / Modal / PC)
  participant A as CampTrack API
  participant R as Cloudflare R2
  participant U as Utilisateur

  W->>A: GET /api/integration/videos?statut=EN_ATTENTE
  A-->>W: [{id, url, ...}]
  W->>W: détection + suivi + floutage + dessin → annotee.mp4 (H.264)
  W->>A: POST /api/integration/videos/{id}/url-depot {type, content_type, taille_octets}
  A-->>W: {url (PUT signé), cle}
  W->>R: PUT annotee.mp4 (Content-Type: video/mp4)
  W->>A: POST /api/integration/videos/{id}/analyse {..., cle_video_annotee}
  A->>A: AnalyseVideo.cle_video_annotee = cle
  U->>A: GET /api/videos/{id}/lecture
  A-->>U: {url (GET signé), type: "annotee"}
  U->>R: lecture dans <video>
```

## 3. Nouvelle route d'intégration — URL de dépôt

`POST /api/integration/videos/{id}/url-depot` — même authentification que les autres routes
d'intégration (`Authorization: Bearer <CAMPTRACK_VIDEO_INTEGRATION_API_KEY>`).

Entrée (valider avec zod) :
```json
{ "type": "annotee", "content_type": "video/mp4", "taille_octets": 767982 }
```
- `type` : `"annotee"` uniquement (pour l'instant) ;
- `content_type` : `"video/mp4"` uniquement ;
- `taille_octets` : entier > 0 et ≤ 2 Gio.

Traitement :
1. la vidéo `{id}` existe et a une analyse `EN_ATTENTE` ou `EN_COURS` (sinon `409`) ;
2. clé R2 : `analyses/{id_video}/{id_analyse}/annotee.mp4` ;
3. URL signée **PUT**, valable 3600 s, avec `ContentType: "video/mp4"` dans la commande signée
   (le worker envoie exactement cet en-tête) :
   ```ts
   const url = await getSignedUrl(r2, new PutObjectCommand({
     Bucket: process.env.R2_BUCKET, Key: cle, ContentType: "video/mp4",
   }), { expiresIn: 3600 });
   ```

Réponse `200` :
```json
{ "url": "https://<compte>.r2.cloudflarestorage.com/...", "cle": "analyses/<id_video>/<id_analyse>/annotee.mp4", "expire_dans_s": 3600 }
```
Erreurs : `401` jeton invalide · `404` vidéo inconnue · `409` pas d'analyse active · `400` entrée invalide.

> Le dépôt se fait de serveur (worker) à R2 : **aucune règle CORS** n'est nécessaire pour ce PUT.

## 4. Route de résultat existante — un champ en plus

`POST /api/integration/videos/{id}/analyse` accepte désormais, en option :
```json
{ "cle_video_annotee": "analyses/<id_video>/<id_analyse>/annotee.mp4" }
```
- n'accepter que des clés qui commencent par `analyses/{id_video}/` (sinon `400`) ;
- (recommandé) vérifier l'existence de l'objet avec `HeadObject` ; s'il est absent, enregistrer
  l'analyse quand même mais sans la clé, et journaliser un avertissement ;
- enregistrer dans `AnalyseVideo.cle_video_annotee` (le champ existe déjà dans le schéma ;
  sinon l'ajouter : `cle_video_annotee String?`).

Le worker peut aussi envoyer `resume.personnes` et `resume.vehicules` (nombres) : les accepter.

## 5. Nouvelle route utilisateur — lecture

`GET /api/videos/{id}/lecture` — session utilisateur CampTrack.

Logique :
1. dernière analyse `TERMINEE` de la vidéo avec `cle_video_annotee` non nul
   → URL signée **GET** (3600 s) → `{ "url": ..., "type": "annotee" }` ;
2. sinon, si l'utilisateur a un rôle autorisé (admin) → vidéo originale (URL R2 signée ou
   `url_cloudinary`) → `{ "url": ..., "type": "originale" }` ;
3. sinon → `{ "url": null, "type": null, "message": "Vidéo disponible après analyse" }`.

Paramètre optionnel `?version=originale` : réservé aux rôles autorisés (`403` sinon).

## 6. Interface

Sur la fiche vidéo / le détail d'analyse :
```tsx
<video controls preload="metadata" playsInline src={lecture.url} className="w-full rounded-lg" />
```
- badge au-dessus : « Vidéo analysée — visages et plaques floutés » si `type === "annotee"` ;
- bouton « Voir l'originale » visible **uniquement** pour les rôles autorisés ;
- l'URL expire au bout d'une heure : la demander à l'ouverture de la page (ne pas la mettre en cache),
  et redemander si la lecture échoue ;
- pendant l'analyse (`EN_ATTENTE` / `EN_COURS`) : afficher l'état plutôt qu'un lecteur vide ;
- légende des couleurs sous le lecteur (Piéton, Passager 2R, Moto, Voiture, Minibus, Bus, Camion,
  Tricycle, Vélo, Panneau pub).

> Lecture dans `<video>` depuis R2 : pas besoin de CORS tant qu'on n'ajoute pas l'attribut
> `crossorigin` ni de lecture des pixels dans un `<canvas>`.

## 7. Vie privée

- la vidéo originale reste dans R2, accessible seulement par URL signée et seulement aux rôles autorisés ;
- toute vidéo montrée aux autres utilisateurs, ou utilisée dans une présentation, est la version `annotee` ;
- le floutage est automatique et peut manquer un visage (personne non détectée, très petite, de dos) :
  le signaler dans l'interface (« floutage automatique ») et prévoir un bouton « signaler un défaut ».

## 8. Critères d'acceptation

1. Sans la route §3, une analyse se termine normalement (comptages enregistrés, pas de vidéo).
2. Avec la route, après analyse, `AnalyseVideo.cle_video_annotee` est rempli et l'objet existe dans R2.
3. `GET /api/videos/{id}/lecture` renvoie la vidéo annotée à un utilisateur standard, jamais l'originale.
4. Un administrateur peut basculer vers l'originale ; un utilisateur standard reçoit `403` avec `?version=originale`.
5. La vidéo se lit dans Chrome, Firefox et Safari (mobile compris) sans téléchargement complet préalable.
6. Une clé `cle_video_annotee` qui ne commence pas par `analyses/{id_video}/` est refusée (`400`).

## 9. Format produit par le worker (pour information)

MP4 · H.264 (`libx264`) · `yuv420p` · `+faststart` · largeur 1280 px · 10 images/s
(une image analysée sur trois d'une vidéo à 30 i/s) · même durée que l'originale ·
environ 3 à 6 Mo par minute.
