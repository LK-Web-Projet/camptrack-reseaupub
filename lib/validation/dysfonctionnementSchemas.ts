import Joi from "joi"

export const dysfonctionnementCreateSchema = Joi.object({
  titre: Joi.string().min(3).max(200).required().messages({
    "string.empty": "Le titre est requis",
    "string.min": "Le titre doit avoir au moins 3 caractères",
    "any.required": "Le titre est requis",
  }),
  description: Joi.string().min(10).required().messages({
    "string.empty": "La description est requise",
    "string.min": "La description doit avoir au moins 10 caractères",
    "any.required": "La description est requise",
  }),
  id_service: Joi.string().optional().allow(null, ""),
  statut: Joi.string().valid("OUVERT", "EN_COURS", "RESOLU").optional(),
  priorite: Joi.string().valid("FAIBLE", "MOYENNE", "ELEVEE", "CRITIQUE").optional(),
  solution: Joi.string().optional().allow(null, ""),
  date_occurrence: Joi.date().optional(),
  date_resolution: Joi.date().optional().allow(null),
})

export const dysfonctionnementUpdateSchema = Joi.object({
  titre: Joi.string().min(3).max(200).optional(),
  description: Joi.string().min(10).optional(),
  id_service: Joi.string().optional().allow(null, ""),
  statut: Joi.string().valid("OUVERT", "EN_COURS", "RESOLU").optional(),
  priorite: Joi.string().valid("FAIBLE", "MOYENNE", "ELEVEE", "CRITIQUE").optional(),
  solution: Joi.string().optional().allow(null, ""),
  date_occurrence: Joi.date().optional(),
  date_resolution: Joi.date().optional().allow(null),
})

export function validateData<T>(schema: Joi.ObjectSchema<T>, data: unknown): { value: T; error: string | null } {
  const { error, value } = schema.validate(data, { abortEarly: false, stripUnknown: true })
  if (error) {
    const message = error.details.map((d) => d.message).join(", ")
    return { value: value as T, error: message }
  }
  return { value: value as T, error: null }
}
