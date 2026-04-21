import Joi from "joi"

export const documentCreateSchema = Joi.object({
  titre: Joi.string().min(2).max(200).required().messages({
    "string.empty": "Le titre est requis",
    "any.required": "Le titre est requis",
  }),
  description: Joi.string().max(1000).optional().allow("", null),
  id_service: Joi.string().optional().allow("", null),
})

export function validateDocumentData<T>(
  schema: Joi.ObjectSchema<T>,
  data: unknown
): { value: T; error: string | null } {
  const { error, value } = schema.validate(data, { abortEarly: false, stripUnknown: true })
  if (error) {
    return { value: value as T, error: error.details.map((d) => d.message).join(", ") }
  }
  return { value: value as T, error: null }
}

export const ALLOWED_MIME_TYPES: Record<string, string> = {
  "text/plain": "TXT",
  "text/markdown": "MD",
  "application/pdf": "PDF",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "DOCX",
  "application/msword": "DOC",
}

export const ALLOWED_EXTENSIONS: Record<string, string> = {
  ".txt": "TXT",
  ".md": "MD",
  ".pdf": "PDF",
  ".docx": "DOCX",
  ".doc": "DOC",
}

export const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10 MB
