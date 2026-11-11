import Joi from 'joi'
import { validateData } from './schemas'

export const serviceCreateSchema = Joi.object({
  nom: Joi.string().min(2).trim().required().messages({
    'string.min': 'Le nom doit contenir au moins 2 caractères',
    'any.required': 'Nom requis'
  }),
  description: Joi.string().trim().optional().allow(''),
  famille: Joi.string().trim().max(30).optional().allow('', null).messages({
    'string.max': 'La famille ne doit pas dépasser 30 caractères'
  }),
  tarif_journalier_superviseur: Joi.number().min(0).optional().messages({
    'number.min': 'Le tarif journalier du superviseur ne peut pas être négatif'
  }),
  image_couverture: Joi.string().uri().optional().allow('', null)
})

export const serviceUpdateSchema = Joi.object({
  nom: Joi.string().min(2).trim().optional().messages({
    'string.min': 'Le nom doit contenir au moins 2 caractères'
  }),
  description: Joi.string().trim().optional().allow(''),
  mode_rapport: Joi.string().valid('INSTALLATION_SIMPLE', 'DEPLOIEMENT_JOURNALIER', 'VISITE_PONCTUELLE').optional(),
  mot_renouvellement: Joi.string().trim().min(1).max(30).optional().allow('', null),
  necessite_vehicule: Joi.boolean().optional(),
  famille: Joi.string().trim().max(30).optional().allow('', null).messages({
    'string.max': 'La famille ne doit pas dépasser 30 caractères'
  }),
  tarif_journalier_superviseur: Joi.number().min(0).optional().messages({
    'number.min': 'Le tarif journalier du superviseur ne peut pas être négatif'
  }),
  image_couverture: Joi.string().uri().optional().allow('', null)
}).min(1).messages({
  'object.min': 'Au moins un champ doit être fourni pour la modification'
})

export {validateData}