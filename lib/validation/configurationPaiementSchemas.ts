import Joi from 'joi'
import { validateData } from './schemas'

export interface ConfigurationPaiement {
  id_service: string
  type_client: 'EXTERNE' | 'INTERNE'
  montant_base: number
  montant_penalite?: number
  montant_desinstallation?: number
}

export const configurationPaiementCreateSchema = Joi.object({
  id_service: Joi.string().required().messages({
    'any.required': 'Service requis'
  }),
  type_client: Joi.string().valid('EXTERNE', 'INTERNE').required().messages({
    'any.only': 'Le type de client doit être EXTERNE ou INTERNE',
    'any.required': 'Type de client requis'
  }),
  montant_base: Joi.number().min(0).required().messages({
    'number.base': 'Le montant de base doit être un nombre',
    'number.min': 'Le montant de base ne peut pas être négatif',
    'any.required': 'Montant de base requis'
  }),
  montant_penalite: Joi.number().min(0).optional().default(0).messages({
    'number.base': 'Le montant de pénalité doit être un nombre',
    'number.min': 'Le montant de pénalité ne peut pas être négatif'
  }),
  montant_desinstallation: Joi.number().min(0).optional().default(0).messages({
    'number.base': 'Le montant de désinstallation doit être un nombre',
    'number.min': 'Le montant de désinstallation ne peut pas être négatif'
  })
})

export const configurationPaiementUpdateSchema = Joi.object({
  id_service: Joi.string().optional(),
  type_client: Joi.string().valid('EXTERNE', 'INTERNE').optional().messages({
    'any.only': 'Le type de client doit être EXTERNE ou INTERNE'
  }),
  montant_base: Joi.number().min(0).optional().messages({
    'number.base': 'Le montant de base doit être un nombre',
    'number.min': 'Le montant de base ne peut pas être négatif'
  }),
  montant_penalite: Joi.number().min(0).optional().messages({
    'number.base': 'Le montant de pénalité doit être un nombre',
    'number.min': 'Le montant de pénalité ne peut pas être négatif'
  }),
  montant_desinstallation: Joi.number().min(0).optional().messages({
    'number.base': 'Le montant de désinstallation doit être un nombre',
    'number.min': 'Le montant de désinstallation ne peut pas être négatif'
  })
}).min(1).messages({
  'object.min': 'Au moins un champ doit être fourni pour la modification'
})

export { validateData }
