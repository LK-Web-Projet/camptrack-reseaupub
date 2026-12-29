import Joi from 'joi'

export const registerSchema = Joi.object({
  email: Joi.string().email().trim().lowercase().required().messages({
    'string.email': 'Email invalide',
    'any.required': 'Email requis'
  }),
  password: Joi.string().min(6).trim().required().messages({
    'string.min': 'Le mot de passe doit contenir au moins 6 caractères',
    'any.required': 'Mot de passe requis'
  }),
  nom: Joi.string().min(2).trim().required().messages({
    'string.min': 'Le nom doit contenir au moins 2 caractères',
    'any.required': 'Nom requis'
  }),
  prenom: Joi.string().min(2).trim().required().messages({
    'string.min': 'Le prénom doit contenir au moins 2 caractères',
    'any.required': 'Prénom requis'
  }),
  type_user: Joi.string().trim().required(),
  role_id: Joi.string().trim().optional(),
  contact: Joi.string().trim().allow('').optional(),
  nom_utilisateur: Joi.string().trim().optional()
})

export const loginSchema = Joi.object({
  email: Joi.string().email().trim().lowercase().required().messages({
    'string.email': 'Email invalide',
    'any.required': 'Email requis'
  }),
  password: Joi.string().required().messages({
    'any.required': 'Mot de passe requis'
  })
})

export const updatePasswordSchema = Joi.object({
  newPassword: Joi.string().min(6).required().messages({
    'string.min': 'Le mot de passe doit contenir au moins 6 caractères',
    'any.required': 'Nouveau mot de passe requis'
  }),
  oldPassword: Joi.string().min(6).optional().messages({
    'string.min': "L'ancien mot de passe doit contenir au moins 6 caractères"
  })
})

// Changement de son propre mot de passe (page Profil) : l'ancien mot de passe est obligatoire
export const changeOwnPasswordSchema = Joi.object({
  currentPassword: Joi.string().required().messages({
    'any.required': 'Mot de passe actuel requis'
  }),
  newPassword: Joi.string().min(6).invalid(Joi.ref('currentPassword')).required().messages({
    'string.min': 'Le mot de passe doit contenir au moins 6 caractères',
    'any.invalid': "Le nouveau mot de passe doit être différent de l'actuel",
    'any.required': 'Nouveau mot de passe requis'
  }),
  confirmPassword: Joi.any().valid(Joi.ref('newPassword')).required().messages({
    'any.only': 'Les mots de passe ne correspondent pas',
    'any.required': 'Confirmation requise'
  })
})

// Tarif journalier personnel d'un superviseur (FCFA) : null = tarif du service, 0 permis.
const tarifJournalierSchema = Joi.number().min(0).allow(null).optional().messages({
  'number.base': 'Le tarif journalier doit être un nombre',
  'number.min': 'Le tarif journalier ne peut pas être négatif'
})

export const userCreateSchema = Joi.object({
  email: Joi.string().email().trim().lowercase().required().messages({
    'string.email': 'Email invalide',
    'any.required': 'Email requis'
  }),
  password: Joi.string().min(6).trim().required().messages({
    'string.min': 'Le mot de passe doit contenir au moins 6 caractères',
    'any.required': 'Mot de passe requis'
  }),
  nom: Joi.string().min(2).trim().required().messages({
    'string.min': 'Le nom doit contenir au moins 2 caractères',
    'any.required': 'Nom requis'
  }),
  prenom: Joi.string().min(2).trim().required().messages({
    'string.min': 'Le prénom doit contenir au moins 2 caractères',
    'any.required': 'Prénom requis'
  }),
  type_user: Joi.string().trim().required(),
  role_id: Joi.string().trim().optional(),
  contact: Joi.string().trim().allow('').optional(),
  nom_utilisateur: Joi.string().trim().optional(),
  est_agent_ia: Joi.boolean().optional(),
  tarif_journalier: tarifJournalierSchema,
  // Fiche prestataire de la même personne (superviseurs seulement ; null ou vide = aucun lien)
  id_prestataire: Joi.string().trim().optional().allow(null, '')
})

export const userUpdateSchema = Joi.object({
  email: Joi.string().email().trim().lowercase().optional().messages({
    'string.email': 'Email invalide'
  }),
  nom: Joi.string().min(2).trim().optional().messages({
    'string.min': 'Le nom doit contenir au moins 2 caractères'
  }),
  prenom: Joi.string().min(2).trim().optional().messages({
    'string.min': 'Le prénom doit contenir au moins 2 caractères'
  }),
  type_user: Joi.string().trim().optional(),
  role_id: Joi.string().trim().optional(),
  contact: Joi.string().trim().allow('').optional(),
  nom_utilisateur: Joi.string().trim().optional(),
  is_active: Joi.boolean().optional(),
  est_agent_ia: Joi.boolean().optional(),
  tarif_journalier: tarifJournalierSchema,
  // Fiche prestataire de la même personne (superviseurs seulement ; null ou vide = aucun lien)
  id_prestataire: Joi.string().trim().optional().allow(null, '')
}).min(1).messages({
  'object.min': 'Au moins un champ doit être fourni pour la modification'
})

// New exports for incident schemas
export { incidentCreateSchema, incidentUpdateSchema, typeIncidentCreateSchema } from './incidentSchemas';

// Exports for appel schemas
export { appelCreateSchema, appelUpdateSchema } from './appelSchemas';

export function validateData<T = any>(schema: Joi.ObjectSchema, data: unknown): { success: true; data: T } | { success: false; error: string } {
  const { error, value } = schema.validate(data, {
    abortEarly: false,
    stripUnknown: true
  })

  if (error) {
    const firstError = error.details[0]
    return { success: false, error: firstError.message }
  }

  return { success: true, data: value as T }
}

// Variante stricte (rejette les clés inconnues au lieu de les retirer silencieusement) —
// utilisée pour les routes terrain (photos-terrain, rapports-journaliers) où une clé
// inattendue signale plus souvent un bug client qu'un champ à ignorer.
export function validateStrict<T = any>(schema: Joi.ObjectSchema, data: unknown): { success: true; data: T } | { success: false; error: string } {
  const { error, value } = schema.validate(data, {
    abortEarly: false,
    allowUnknown: false
  })

  if (error) {
    return { success: false, error: error.details.map(d => d.message).join(', ') }
  }

  return { success: true, data: value as T }
}
