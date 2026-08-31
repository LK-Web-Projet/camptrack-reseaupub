import Joi from 'joi'

// Schéma pour attribuer un ou plusieurs équipements EquiTrack à une affectation prestataire/campagne
export const equitrackEquipementAssignSchema = Joi.object({
  equipment_ids: Joi.array().items(Joi.string().trim().min(1)).min(1).required().messages({
    'array.min': 'Aucun équipement sélectionné',
    'any.required': 'Aucun équipement sélectionné'
  }),
  checkout_notes: Joi.string().trim().max(2000).optional().allow('', null)
})

// Le retour est désormais géré exclusivement côté EquiTrack (voir lib/business/equitrackSync.ts) —
// plus de schéma de saisie de retour ici.
