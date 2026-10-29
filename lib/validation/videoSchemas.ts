import Joi from 'joi'

// Schéma partagé pour le couple contexte/id_arret, identique dans videoCreateSchema (ancien circuit
// Cloudinary) et uploadInitSchema (nouveau circuit R2 multipart) — même règle métier dans les deux cas.
const contexteEtArretSchema = {
  contexte: Joi.string().valid('ARRET', 'JOURNEE', 'ITINERAIRE').required().messages({
    'any.required': 'Le contexte de la vidéo est requis',
    'any.only': 'Contexte invalide (attendu: ARRET, JOURNEE ou ITINERAIRE)',
  }),
  id_arret: Joi.string().trim().min(1).when('contexte', {
    is: 'ARRET',
    then: Joi.required().messages({ 'any.required': "L'arrêt est requis pour une vidéo de contexte ARRET" }),
    otherwise: Joi.optional().allow(null),
  }),
}

// id_arret requis uniquement quand contexte === 'ARRET' — sinon la vidéo est générale au rapport
// (JOURNEE) ou prise en déplacement (ITINERAIRE), sans arrêt précis à référencer.
export const videoCreateSchema = Joi.object({
  ...contexteEtArretSchema,
  url_cloudinary: Joi.string().uri().required().messages({
    'any.required': "L'URL de la vidéo est requise",
    'string.uri': "L'URL de la vidéo est invalide",
  }),
  nom_fichier: Joi.string().trim().optional().allow('', null),
  duree_secondes: Joi.number().integer().min(0).optional().allow(null),
  taille_octets: Joi.number().integer().min(0).optional().allow(null),
  date_capture: Joi.string().isoDate().optional().allow(null),
})

// Résultat poussé par le service IA externe sur POST /api/integration/videos/[id]/analyse.
// `erreur` requis si statut = ECHEC ; `statistiques` optionnelles (peuvent être absentes si l'analyse
// n'a pas produit de découpage temporel, ex. échec avant tout traitement).
export const analyseVideoResultSchema = Joi.object({
  statut: Joi.string().valid('TERMINEE', 'ECHEC').required().messages({
    'any.required': 'Le statut du résultat est requis',
    'any.only': 'Statut invalide (attendu: TERMINEE ou ECHEC)',
  }),
  modele: Joi.string().trim().optional().allow('', null),
  version_modele: Joi.string().trim().optional().allow('', null),
  date_debut: Joi.string().isoDate().optional().allow(null),
  date_fin: Joi.string().isoDate().optional().allow(null),
  resume: Joi.object().optional().allow(null),
  precision_estimee: Joi.number().min(0).max(1).optional().allow(null),
  erreur: Joi.string().trim().when('statut', {
    is: 'ECHEC',
    then: Joi.required().messages({ 'any.required': 'Le message d\'erreur est requis quand statut = ECHEC' }),
    otherwise: Joi.optional().allow('', null),
  }),
  cle_video_annotee: Joi.string().trim().pattern(/^analyses\/[\w\-]+\//).optional().allow('', null).messages({
    'string.pattern.base': 'La clé de la vidéo annotée doit commencer par analyses/{id_video}/',
  }),
  statistiques: Joi.array().items(
    Joi.object({
      periode_debut: Joi.string().isoDate().required(),
      periode_fin: Joi.string().isoDate().required(),
      details: Joi.object().required(),
    })
  ).optional().default([]),
})

export const videoUploadDepotSchema = Joi.object({
  type: Joi.string().valid('annotee').required().messages({
    'any.required': 'Le type est requis',
    'any.only': 'Le type de vidéo annotée doit être "annotee"',
  }),
  content_type: Joi.string().valid('video/mp4').required().messages({
    'any.required': 'Le type MIME est requis',
    'any.only': 'Le type MIME de la vidéo annotée doit être "video/mp4"',
  }),
  taille_octets: Joi.number().integer().min(1).max(2147483648).required().messages({
    'number.base': 'La taille en octets est invalide',
    'number.integer': 'La taille en octets doit être un entier',
    'number.min': 'La taille en octets doit être supérieure à 0',
    'number.max': 'La taille en octets ne doit pas dépasser 2 Gio',
    'any.required': 'La taille en octets est requise',
  }),
})

// POST /api/videos/upload/init — nouveau circuit R2 (upload multipart résumable), page dédiée vidéos.
// Indépendant du rapport journalier : juste une campagne, et soit un arrêt précis (id_lieu/contexte
// dérivés de l'arrêt) soit un lieu choisi directement (contexte JOURNEE, pas d'arrêt/rapport associé).
// Coexiste avec videoCreateSchema (ancien circuit Cloudinary, intégré au formulaire de rapport
// journalier, upload déjà terminé avant l'appel).
export const uploadInitSchema = Joi.object({
  id_campagne: Joi.string().trim().min(1).required().messages({
    'any.required': 'La campagne est requise',
  }),
  id_arret: Joi.string().trim().min(1).optional().allow('', null),
  id_lieu: Joi.string().trim().min(1).when('id_arret', {
    is: Joi.string().trim().min(1).required(),
    then: Joi.optional().allow('', null),
    otherwise: Joi.required().messages({ 'any.required': "Le lieu est requis si aucun arrêt n'est choisi" }),
  }),
  nom_fichier: Joi.string().trim().optional().allow('', null),
  taille_octets: Joi.number().integer().min(0).optional().allow(null),
  content_type: Joi.string().trim().optional().default('video/mp4'),
  date_capture: Joi.string().isoDate().optional().allow(null),
})

const partieSchema = Joi.object({
  numero: Joi.number().integer().min(1).max(10000).required(),
})

export const uploadPartsRequestSchema = Joi.object({
  id_video: Joi.string().trim().min(1).required(),
  numeros_parties: Joi.array().items(Joi.number().integer().min(1).max(10000)).min(1).required().messages({
    'any.required': 'La liste des numéros de parties est requise',
    'array.min': 'Au moins un numéro de partie est requis',
  }),
})

export const uploadCompleteSchema = Joi.object({
  id_video: Joi.string().trim().min(1).required(),
  parties: Joi.array().items(
    partieSchema.keys({ etag: Joi.string().trim().required() })
  ).min(1).required().messages({
    'any.required': 'La liste des parties envoyées est requise',
    'array.min': 'Au moins une partie est requise pour finaliser l\'envoi',
  }),
  taille_octets: Joi.number().integer().min(0).optional().allow(null),
})

export const uploadAbortSchema = Joi.object({
  id_video: Joi.string().trim().min(1).required(),
})
