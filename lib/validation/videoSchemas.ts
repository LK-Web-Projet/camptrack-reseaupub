import Joi from 'joi'

// id_arret requis uniquement quand contexte === 'ARRET' — sinon la vidéo est générale au rapport
// (JOURNEE) ou prise en déplacement (ITINERAIRE), sans arrêt précis à référencer.
export const videoCreateSchema = Joi.object({
  contexte: Joi.string().valid('ARRET', 'JOURNEE', 'ITINERAIRE').required().messages({
    'any.required': 'Le contexte de la vidéo est requis',
    'any.only': 'Contexte invalide (attendu: ARRET, JOURNEE ou ITINERAIRE)',
  }),
  id_arret: Joi.string().trim().min(1).when('contexte', {
    is: 'ARRET',
    then: Joi.required().messages({ 'any.required': "L'arrêt est requis pour une vidéo de contexte ARRET" }),
    otherwise: Joi.optional().allow(null),
  }),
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
  statistiques: Joi.array().items(
    Joi.object({
      periode_debut: Joi.string().isoDate().required(),
      periode_fin: Joi.string().isoDate().required(),
      details: Joi.object().required(),
    })
  ).optional().default([]),
})
