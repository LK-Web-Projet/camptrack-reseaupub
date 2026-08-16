import Joi from 'joi'
import { validateData } from './schemas'

export const materielServiceCreateSchema = Joi.object({
  nom_materiel: Joi.string().trim().min(2).max(80).required().messages({
    'string.min': 'Le nom du matériel doit contenir au moins 2 caractères',
    'any.required': 'Nom du matériel requis',
  }),
  montant_penalite: Joi.number().min(0).required().messages({
    'number.min': 'Le montant de la pénalité ne peut pas être négatif',
    'any.required': 'Montant de la pénalité requis',
  }),
  ordre: Joi.number().integer().min(0).optional(),
  actif: Joi.boolean().optional(),
})

export const materielServiceUpdateSchema = Joi.object({
  nom_materiel: Joi.string().trim().min(2).max(80).optional(),
  montant_penalite: Joi.number().min(0).optional(),
  ordre: Joi.number().integer().min(0).optional(),
  actif: Joi.boolean().optional(),
}).min(1).messages({
  'object.min': 'Au moins un champ doit être fourni pour la modification',
})

export { validateData }
