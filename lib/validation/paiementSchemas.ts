import Joi from 'joi'
import { validateData } from './schemas'

// Types pour Paiement
export interface PaiementPrestataire {
  id_campagne: string
  id_prestataire: string
  paiement_base: number
  paiement_final: number
  sanction_montant: number
  statut_paiement?: boolean
  date_paiement?: string | null
  type?: 'INSTALLATION' | 'DESINSTALLATION' | 'AUTRE' | 'RENOUVELLEMENT'
  description?: string | null
}

export interface PaiementQueryParams {
  page: number
  limit: number
  id_campagne?: string
  id_prestataire?: string
  statut_paiement?: boolean
  statut?: string
}

// Schéma pour créer/mettre à jour un paiement
export const paiementCreateSchema = Joi.object({
  id_campagne: Joi.string().required().messages({
    'any.required': 'ID campagne requis'
  }),
  id_prestataire: Joi.string().required().messages({
    'any.required': 'ID prestataire requis'
  }),
  paiement_base: Joi.number().min(0).required().messages({
    'number.base': 'Le paiement de base doit être un nombre',
    'number.min': 'Le paiement de base ne peut pas être négatif',
    'any.required': 'Paiement de base requis'
  }),
  type: Joi.string().valid('INSTALLATION', 'DESINSTALLATION', 'AUTRE', 'RENOUVELLEMENT').optional().default('INSTALLATION'),
  description: Joi.string().optional().allow('', null)
})

// Schéma pour les query params
export const paiementQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(50),
  id_campagne: Joi.string().optional(),
  id_prestataire: Joi.string().optional(),
  statut_paiement: Joi.boolean().optional(),
  statut: Joi.string().valid('EN_ATTENTE', 'PARTIEL', 'PAYE', 'ANNULE').optional().allow('')
})

// Types pour Transaction
export interface TransactionCreate {
  montant: number
  moyen_paiement?: string
  reference?: string
  note?: string
  cashRegisterId: number
  /** Ligne du budget de la campagne — présente seulement si la campagne a un budget géré dans Proforma */
  ligneBudgetId?: string
  /** UUID créé par le navigateur à l'ouverture du formulaire — identifie la tentative, reprenable */
  cleFormulaire: string
}

// Schéma pour créer une transaction
export const transactionCreateSchema = Joi.object({
  montant: Joi.number().greater(0).required().messages({
    'number.base': 'Le montant doit être un nombre',
    'number.greater': 'Le montant doit être supérieur à 0',
    'any.required': 'Montant requis'
  }),
  moyen_paiement: Joi.string().optional().allow(''),
  reference: Joi.string().optional().allow(''),
  note: Joi.string().optional().allow(''),
  cashRegisterId: Joi.number().integer().required().messages({
    'number.base': 'Choisissez une caisse',
    'any.required': 'Choisissez une caisse'
  }),
  ligneBudgetId: Joi.string().trim().min(1).optional(),
  cleFormulaire: Joi.string().guid().required().messages({
    'any.required': 'Clé de formulaire requise',
    'string.guid': 'Clé de formulaire invalide'
  })
})

export { validateData }
