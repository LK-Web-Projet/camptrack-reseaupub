import Joi from 'joi'

const TYPE_CHAMP_VALUES = ['NOMBRE', 'TEXTE', 'HEURE', 'BOOLEEN', 'LISTE_CHOIX']
const MODE_AGREGATION_VALUES = ['SOMME', 'MOYENNE', 'MAX', 'DERNIERE_VALEUR', 'LISTE']

// `cle` : identifiant stable utilisé comme clé dans le JSON `donnees` de RapportJournalier.
// Immuable après création (la route PATCH l'ignore si elle est présente dans le body).
export const serviceChampRapportCreateSchema = Joi.object({
  cle: Joi.string().trim().pattern(/^[a-z][a-z0-9_]*$/).min(2).max(60).required().messages({
    'string.pattern.base': 'La clé doit être en minuscules (lettres, chiffres, underscores), ex: nombre_velos_deployes',
    'any.required': 'La clé est requise',
  }),
  label: Joi.string().trim().min(2).max(120).required().messages({
    'any.required': 'Le libellé est requis',
  }),
  type_champ: Joi.string().valid(...TYPE_CHAMP_VALUES).required().messages({
    'any.required': 'Le type de champ est requis',
  }),
  unite: Joi.string().trim().max(30).optional().allow('', null),
  obligatoire: Joi.boolean().optional(),
  ordre: Joi.number().integer().min(0).optional(),
  options: Joi.array().items(Joi.string().trim().min(1)).min(1).when('type_champ', {
    is: 'LISTE_CHOIX',
    then: Joi.required(),
    otherwise: Joi.optional().allow(null),
  }).messages({
    'any.required': 'Les options sont requises pour une liste de choix',
    'array.min': 'Au moins une option est requise',
  }),
  agregation: Joi.string().valid(...MODE_AGREGATION_VALUES).optional().allow(null),
  actif: Joi.boolean().optional(),
})

// `cle` et `type_champ` ne sont volontairement pas modifiables : cf. commentaire ci-dessus.
export const serviceChampRapportUpdateSchema = Joi.object({
  label: Joi.string().trim().min(2).max(120).optional(),
  unite: Joi.string().trim().max(30).optional().allow('', null),
  obligatoire: Joi.boolean().optional(),
  ordre: Joi.number().integer().min(0).optional(),
  options: Joi.array().items(Joi.string().trim().min(1)).min(1).optional().allow(null),
  agregation: Joi.string().valid(...MODE_AGREGATION_VALUES).optional().allow(null),
  actif: Joi.boolean().optional(),
}).min(1).messages({
  'object.min': 'Au moins un champ doit être fourni pour la modification',
})
