import Joi from 'joi'
import { validateData } from './schemas';
import { LIEU_TYPE_VALUES } from '@/lib/constants/lieuTypes';

export const lieuCreateSchema = Joi.object({
  nom: Joi.string().min(2).trim().required().messages({
    'string.min': 'Le nom doit contenir au moins 2 caractères',
    'any.required': 'Nom requis'
  }),
  ville: Joi.string().min(2).trim().required().messages({
    'string.min': 'La ville doit contenir au moins 2 caractères',
    'any.required': 'Ville requise'
  }),
  type: Joi.string().valid(...LIEU_TYPE_VALUES).optional().allow('', null).messages({
    'any.only': `Type invalide (attendu: ${LIEU_TYPE_VALUES.join(', ')})`
  })
})

export const lieuUpdateSchema = Joi.object({
  nom: Joi.string().min(2).trim().optional().messages({
    'string.min': 'Le nom doit contenir au moins 2 caractères'
  }),
  ville: Joi.string().min(2).trim().optional().messages({
    'string.min': 'La ville doit contenir au moins 2 caractères'
  }),
  type: Joi.string().valid(...LIEU_TYPE_VALUES).optional().allow('', null).messages({
    'any.only': `Type invalide (attendu: ${LIEU_TYPE_VALUES.join(', ')})`
  })
}).min(1).messages({
  'object.min': 'Au moins un champ doit être fourni pour la modification'
})

export { validateData };