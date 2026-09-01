import Joi from 'joi'

export const photoTerrainCreateSchema = Joi.object({
  id_campagne:     Joi.string().required().messages({ 'any.required': 'La campagne est requise' }),
  lieu_nom:        Joi.string().trim().min(1).required().messages({ 'any.required': 'Le lieu est requis' }),
  lieu_ville:      Joi.string().trim().optional().allow('', null),
  objet:           Joi.string().trim().optional().allow('', null),
  date_prise:      Joi.string().isoDate().optional(),
  urls:            Joi.array().items(Joi.string()).min(1).required().messages({
    'any.required': 'Au moins une photo est requise',
    'array.min':    'Au moins une photo est requise',
  }),
  // Champs AFFICHE_INDOOR
  url_photo_lieu:  Joi.string().uri().optional().allow('', null),
  typologie:       Joi.string().trim().optional().allow('', null),
  nombre_panneaux: Joi.number().integer().min(1).optional().allow(null),
  public_cible:    Joi.string().trim().optional().allow('', null),
})

export const photoTerrainUpdateSchema = Joi.object({
  id_campagne:     Joi.string().optional(),
  lieu_nom:        Joi.string().trim().min(1).optional(),
  lieu_ville:      Joi.string().trim().optional().allow('', null),
  objet:           Joi.string().trim().optional().allow('', null),
  date_prise:      Joi.string().isoDate().optional(),
  urls:            Joi.array().items(Joi.string()).min(1).optional(),
  // Champs AFFICHE_INDOOR
  url_photo_lieu:  Joi.string().uri().optional().allow('', null),
  typologie:       Joi.string().trim().optional().allow('', null),
  nombre_panneaux: Joi.number().integer().min(1).optional().allow(null),
  public_cible:    Joi.string().trim().optional().allow('', null),
}).min(1)

export const photoTerrainFilterSchema = Joi.object({
  page:        Joi.number().integer().min(1).default(1),
  limit:       Joi.number().integer().min(1).max(100).default(20),
  id_campagne: Joi.string().optional(),
  id_auteur:   Joi.string().optional(),
  lieu_nom:    Joi.string().optional(),
  date_debut:  Joi.string().isoDate().optional(),
  date_fin:    Joi.string().isoDate().optional(),
})

export const photoTerrainRapportSchema = Joi.object({
  type: Joi.string().valid('journalier', 'hebdomadaire', 'mensuel', 'campagne', 'personnalise', 'duree').required(),
  // date_reference n'a de sens que pour les types calculés sur un jour/semaine/mois "glissant".
  date_reference: Joi.string().isoDate().when('type', {
    is: Joi.valid('journalier', 'hebdomadaire', 'mensuel'),
    then: Joi.required(),
    otherwise: Joi.optional(),
  }),
  // Type "personnalise" : période bornée par deux dates explicites.
  // Type "duree" : période bornée par une date de début + un nombre de jours.
  date_debut: Joi.string().isoDate().when('type', {
    is: Joi.valid('personnalise', 'duree'),
    then: Joi.required().messages({ 'any.required': 'La date de début est requise' }),
    otherwise: Joi.optional(),
  }),
  date_fin: Joi.string().isoDate().when('type', {
    is: 'personnalise',
    then: Joi.required().messages({ 'any.required': 'La date de fin est requise' }),
    otherwise: Joi.optional(),
  }),
  duree_jours: Joi.number().integer().min(1).when('type', {
    is: 'duree',
    then: Joi.required().messages({ 'any.required': 'La durée en jours est requise' }),
    otherwise: Joi.optional(),
  }),
  // Le type "campagne" prend tout l'historique de la campagne — pas de date de référence à fournir,
  // mais id_campagne devient obligatoire (le rapport n'a de sens que pour une campagne précise).
  id_campagne: Joi.string().when('type', {
    is: 'campagne',
    then: Joi.required().messages({ 'any.required': 'La campagne est requise pour un rapport global' }),
    otherwise: Joi.optional(),
  }),
  lieu_nom: Joi.string().optional(),
})
