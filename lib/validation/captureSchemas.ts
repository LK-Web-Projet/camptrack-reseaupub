import Joi from "joi";
import { CODES_TYPE_CAPTURE } from "@/lib/business/captureRegles";

/** Champs texte d'un envoi de l'écran Capture (la photo elle-même arrive à part, champ `file`). */
export const captureCreateSchema = Joi.object({
  id_campagne: Joi.string().trim().required().messages({ "any.required": "La campagne est requise" }),
  type: Joi.string()
    .valid(...CODES_TYPE_CAPTURE)
    .required()
    .messages({ "any.required": "Le type de photo est requis", "any.only": "Type de photo inconnu" }),
  date_prise: Joi.string().isoDate().optional().allow(""),
  latitude: Joi.number().min(-90).max(90).optional().allow(null, ""),
  longitude: Joi.number().min(-180).max(180).optional().allow(null, ""),
  precision_gps: Joi.number().min(0).optional().allow(null, ""),
  commentaire: Joi.string().trim().max(500).optional().allow(""),
});

export const captureFilterSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  statut: Joi.string().valid("EN_ATTENTE", "A_VERIFIER", "TRAITEE", "REJETEE").optional(),
  type: Joi.string().valid(...CODES_TYPE_CAPTURE).optional(),
  id_campagne: Joi.string().optional(),
  // "moi" : seulement mes propres photos (fil « mes envois » de l'écran Capture)
  auteur: Joi.string().valid("moi").optional(),
});
