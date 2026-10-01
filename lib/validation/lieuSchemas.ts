import Joi from 'joi'
import { validateData } from './schemas';

// `type` est du texte libre, sans contrainte en base — la liste de lib/constants/lieuTypes.ts n'est
// qu'une suggestion côté front (options du <select> + option "Autre, précisez"), pas une validation
// stricte ici : un utilisateur peut taper n'importe quelle valeur.
export const lieuCreateSchema = Joi.object({
  nom: Joi.string().min(2).trim().required().messages({
    'string.min': 'Le nom doit contenir au moins 2 caractères',
    'any.required': 'Nom requis'
  }),
  ville: Joi.string().min(2).trim().required().messages({
    'string.min': 'La ville doit contenir au moins 2 caractères',
    'any.required': 'Ville requise'
  }),
  type: Joi.string().trim().max(50).optional().allow('', null)
})

export const lieuUpdateSchema = Joi.object({
  nom: Joi.string().min(2).trim().optional().messages({
    'string.min': 'Le nom doit contenir au moins 2 caractères'
  }),
  ville: Joi.string().min(2).trim().optional().messages({
    'string.min': 'La ville doit contenir au moins 2 caractères'
  }),
  type: Joi.string().trim().max(50).optional().allow('', null)
}).min(1).messages({
  'object.min': 'Au moins un champ doit être fourni pour la modification'
})

export { validateData };
