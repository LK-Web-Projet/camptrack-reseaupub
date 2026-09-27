import Joi from 'joi'

// Heure de la journée, format "HH:mm" — combinée à `date_rapport` côté route pour produire un DateTime.
export const HEURE_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/

export const arretCreateSchema = Joi.object({
  ordre: Joi.number().integer().min(0).optional(),
  lieu_nom: Joi.string().trim().min(1).required().messages({
    'any.required': 'Le nom du lieu est requis',
  }),
  // Lien optionnel vers le lieu choisi dans l'itinéraire (voir RapportJournalierItineraireLieu) —
  // lieu_nom reste la valeur affichée, auto-remplie côté front depuis ce lieu.
  id_lieu: Joi.string().trim().optional().allow(null),
  urls: Joi.array().items(Joi.string()).min(1).required().messages({
    'any.required': 'Au moins une photo est requise',
    'array.min': 'Au moins une photo est requise',
  }),
})

export const arretUpdateSchema = Joi.object({
  ordre: Joi.number().integer().min(0).optional(),
  lieu_nom: Joi.string().trim().min(1).optional(),
  id_lieu: Joi.string().trim().optional().allow(null),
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
  itineraire: Joi.string().trim().optional().allow('', null),
  // Liste ordonnée d'id_lieu choisis pour la tournée — calculée côté front à partir du picker de
  // lieux (voir RapportJournalierForm.tsx). `itineraire` (texte) est dérivé des mêmes lieux et envoyé
  // en plus, pour ne rien changer côté PDF/agrégation qui ne lisent que ce champ texte.
  itineraire_lieux: Joi.array().items(Joi.string().trim().min(1)).optional().default([]),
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
  itineraire: Joi.string().trim().optional().allow('', null),
  itineraire_lieux: Joi.array().items(Joi.string().trim().min(1)).optional(),
  donnees: Joi.object().optional().allow(null),
}).min(1).messages({
  'object.min': 'Au moins un champ doit être fourni pour la modification',
})

export const rapportJournalierFilterSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
})

// Logique de validation des champs dynamiques ("cle" -> valeur) extraite dans un module générique
// partagé avec les champs personnalisés du prestataire (champs_prestataire) — voir
// lib/validation/champsDynamiquesSchemas.ts. Re-exportée ici pour ne rien casser côté appelants
// existants (app/api/campagnes/[id]/rapports-journaliers/**).
export { buildDonneesSchema, validateDonnees } from './champsDynamiquesSchemas'
export type { ChampDynamiqueLike as ChampRapportLike } from './champsDynamiquesSchemas'
