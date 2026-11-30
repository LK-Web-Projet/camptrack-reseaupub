import Joi from 'joi'

// Construit dynamiquement un schéma Joi de validation pour un "sac" de champs personnalisés
// (Record<cle, valeur>) à partir de la liste de définitions de champs d'un service — générique,
// utilisé aussi bien par les rapports journaliers (champs_rapport) que par les prestataires
// (champs_prestataire).

const HEURE_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/

export interface ChampDynamiqueLike {
  cle: string
  label: string
  type_champ: 'NOMBRE' | 'TEXTE' | 'HEURE' | 'BOOLEEN' | 'LISTE_CHOIX'
  obligatoire: boolean
  actif: boolean
  options?: unknown
}

export function baseValidatorFor(champ: ChampDynamiqueLike) {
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
export function buildDonneesSchema(champs: ChampDynamiqueLike[]) {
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

export function validateDonnees(champs: ChampDynamiqueLike[], donnees: unknown) {
  const schema = buildDonneesSchema(champs)
  const { error, value } = schema.validate(donnees ?? {}, { abortEarly: false })
  if (error) {
    return { success: false as const, error: error.details.map((d) => d.message).join(', ') }
  }
  return { success: true as const, data: value as Record<string, unknown> }
}

// Accents, casse, ponctuation et singulier/pluriel ignorés : « Niveau d'étude » = « Niveaux d'études ».
const normaliserLibelle = (label: string) =>
  label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
    .split(' ').map((mot) => (mot.length > 3 ? mot.replace(/[sx]$/, '') : mot)).join(' ')

/** Champs qui empêchent `donnees` d'être valide (obligatoire absent, ou valeur enregistrée devenue
 *  invalide). Les valeurs sont rangées par `cle` : si la même information (même libellé, même type) est
 *  déjà saisie sous la clé d'un autre service, elle est renvoyée dans `valeur_proposee` pour préremplir
 *  la saisie (jamais enregistrée sans validation de l'utilisateur). */
export function champsACompleter<T extends ChampDynamiqueLike>(champs: T[], donnees: Record<string, unknown>) {
  const valide = (champ: T, valeur: unknown) =>
    validateDonnees([champ], valeur === undefined ? {} : { [champ.cle]: valeur }).success

  return champs
    .filter((champ) => champ.actif && !valide(champ, donnees[champ.cle]))
    .map((champ) => {
      const equivalent = champs.find((autre) => {
        const valeur = donnees[autre.cle]
        return (
          autre.cle !== champ.cle &&
          autre.type_champ === champ.type_champ &&
          normaliserLibelle(autre.label) === normaliserLibelle(champ.label) &&
          valeur !== undefined && valeur !== null && valeur !== '' &&
          valide(champ, valeur)
        )
      })
      return { champ, valeur_proposee: equivalent ? donnees[equivalent.cle] : null }
    })
}
