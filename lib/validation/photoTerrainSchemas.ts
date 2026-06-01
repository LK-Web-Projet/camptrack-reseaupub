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
  type:           Joi.string().valid('journalier', 'hebdomadaire', 'mensuel').required(),
  date_reference: Joi.string().isoDate().required(),
  id_campagne:    Joi.string().optional(),
  lieu_nom:       Joi.string().optional(),
})
