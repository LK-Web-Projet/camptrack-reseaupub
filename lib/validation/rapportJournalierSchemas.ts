import Joi from 'joi'

// Heure de la journée, format "HH:mm" — combinée à `date_rapport` côté route pour produire un DateTime.
export const HEURE_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/

export const arretCreateSchema = Joi.object({
  ordre: Joi.number().integer().min(0).optional(),
  lieu_nom: Joi.string().trim().min(1).required().messages({
    'any.required': 'Le nom du lieu est requis',
  }),
  itineraire: Joi.string().trim().optional().allow('', null),
  urls: Joi.array().items(Joi.string()).min(1).required().messages({
    'any.required': 'Au moins une photo est requise',
    'array.min': 'Au moins une photo est requise',
  }),
})

export const arretUpdateSchema = Joi.object({
  ordre: Joi.number().integer().min(0).optional(),
  lieu_nom: Joi.string().trim().min(1).optional(),
  itineraire: Joi.string().trim().optional().allow('', null),
  urls: Joi.array().items(Joi.string()).min(1).optional(),
}).min(1).messages({
  'object.min': 'Au moins un champ doit être fourni pour la modification',
})

// `id_campagne`/`id_auteur` viennent de l'URL et de la session, pas du body.
// `donnees` (les champs dynamiques du service) est volontairement laissé libre ici :
// il est validé séparément par `validateDonnees()`, construit à partir des ServiceChampRapport actifs.
export const rapportJournalierCreateSchema = Joi.object({
  date_rapport: Joi.string().isoDate().required().messages({
    'any.required': 'La date du rapport est requise',
  }),
  heure_debut: Joi.string().pattern(HEURE_PATTERN).optional().allow(null).messages({
    'string.pattern.base': "L'heure de début doit être au format HH:mm",
  }),
  heure_fin: Joi.string().pattern(HEURE_PATTERN).optional().allow(null).messages({
    'string.pattern.base': "L'heure de fin doit être au format HH:mm",
  }),
  commentaire: Joi.string().trim().optional().allow('', null),
  donnees: Joi.object().optional().allow(null),
  arrets: Joi.array().items(arretCreateSchema).optional().default([]),
})

export const rapportJournalierUpdateSchema = Joi.object({
  date_rapport: Joi.string().isoDate().optional(),
  heure_debut: Joi.string().pattern(HEURE_PATTERN).optional().allow(null).messages({
    'string.pattern.base': "L'heure de début doit être au format HH:mm",
  }),
  heure_fin: Joi.string().pattern(HEURE_PATTERN).optional().allow(null).messages({
    'string.pattern.base': "L'heure de fin doit être au format HH:mm",
  }),
  commentaire: Joi.string().trim().optional().allow('', null),
  donnees: Joi.object().optional().allow(null),
}).min(1).messages({
  'object.min': 'Au moins un champ doit être fourni pour la modification',
})

export const rapportJournalierFilterSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
})

interface ChampRapportLike {
  cle: string
  label: string
  type_champ: 'NOMBRE' | 'TEXTE' | 'HEURE' | 'BOOLEEN' | 'LISTE_CHOIX'
  obligatoire: boolean
  actif: boolean
  options?: unknown
}

function baseValidatorFor(champ: ChampRapportLike) {
  switch (champ.type_champ) {
    case 'NOMBRE':
      return Joi.number()
    case 'BOOLEEN':
      return Joi.boolean()
    case 'HEURE':
      return Joi.string().pattern(HEURE_PATTERN).messages({
        'string.pattern.base': `Le champ "${champ.label}" doit être au format HH:mm`,
      })
    case 'LISTE_CHOIX':
      return Joi.string().valid(...(Array.isArray(champ.options) ? champ.options as string[] : []))
    case 'TEXTE':
    default:
      return Joi.string().trim().allow('')
  }
}

// Construit un schéma Joi à la volée à partir des champs actifs d'un service.
// Rejette par défaut les clés non déclarées (aucune option allowUnknown) — même niveau de
// garde-fou qu'un schéma statique, sans jamais nécessiter de migration pour un nouveau champ.
export function buildDonneesSchema(champs: ChampRapportLike[]) {
  const shape: Record<string, Joi.Schema> = {}
  for (const champ of champs) {
    if (!champ.actif) continue
    let validator = baseValidatorFor(champ)
    validator = champ.obligatoire
      ? validator.required().messages({ 'any.required': `Le champ "${champ.label}" est requis` })
      : validator.optional().allow(null)
    shape[champ.cle] = validator
  }
  return Joi.object(shape)
}

export function validateDonnees(champs: ChampRapportLike[], donnees: unknown) {
  const schema = buildDonneesSchema(champs)
  const { error, value } = schema.validate(donnees ?? {}, { abortEarly: false })
  if (error) {
    return { success: false as const, error: error.details.map((d) => d.message).join(', ') }
  }
  return { success: true as const, data: value as Record<string, unknown> }
}
