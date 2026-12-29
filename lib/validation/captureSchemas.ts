import Joi from "joi";
import { CODES_TYPE_CAPTURE } from "@/lib/business/captureRegles";
import { ACTIONS_TRAITEMENT, MAX_PHOTOS_PAR_TRAITEMENT } from "@/lib/business/captureTraitement";

/** Champs texte d'un envoi de l'écran Capture (la photo elle-même arrive à part, champ `file`). */
export const captureCreateSchema = Joi.object({
  // Identifiant donné à la photo par le téléphone : reconnaît une photo déjà reçue (réponse perdue)
  id_envoi: Joi.string().pattern(/^[A-Za-z0-9-]{12,64}$/).optional(),
  id_campagne: Joi.string().trim().required().messages({ "any.required": "La campagne est requise" }),
  type: Joi.string()
    .valid(...CODES_TYPE_CAPTURE)
    .required()
    .messages({ "any.required": "Le type de photo est requis", "any.only": "Type de photo inconnu" }),
  // Prestataire touché sur l'écran Capture (facultatif)
  id_prestataire: Joi.string().trim().optional().allow(""),
  date_prise: Joi.string().isoDate().optional().allow(""),
  latitude: Joi.number().min(-90).max(90).optional().allow(null, ""),
  longitude: Joi.number().min(-180).max(180).optional().allow(null, ""),
  precision_gps: Joi.number().min(0).optional().allow(null, ""),
  commentaire: Joi.string().trim().max(500).optional().allow(""),
});

export const captureFilterSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  // A_TRAITER = EN_ATTENTE + A_VERIFIER (ce qui attend une décision)
  statut: Joi.string().valid("A_TRAITER", "EN_ATTENTE", "A_VERIFIER", "TRAITEE", "REJETEE").optional(),
  type: Joi.string().valid(...CODES_TYPE_CAPTURE).optional(),
  id_campagne: Joi.string().optional(),
  // "moi" : seulement mes propres photos (fil « mes envois » de l'écran Capture)
  auteur: Joi.string().valid("moi").optional(),
});

/** Traitement d'une sélection de photos (page « Photos à traiter »). */
export const captureTraitementSchema = Joi.object({
  ids: Joi.array()
    .items(Joi.string().trim())
    .min(1)
    .max(MAX_PHOTOS_PAR_TRAITEMENT)
    .unique()
    .required()
    .messages({
      "array.min": "Aucune photo sélectionnée",
      "array.max": `Au plus ${MAX_PHOTOS_PAR_TRAITEMENT} photos à la fois`,
    }),
  action: Joi.string()
    .valid(...ACTIONS_TRAITEMENT)
    .required(),
  // PHOTO_TERRAIN
  lieu_nom: Joi.when("action", {
    is: "PHOTO_TERRAIN",
    then: Joi.string().trim().min(1).max(200).required().messages({ "any.required": "Le lieu est requis" }),
    otherwise: Joi.forbidden(),
  }),
  lieu_ville: Joi.string().trim().max(100).optional().allow(""),
  typologie: Joi.string().trim().max(100).optional().allow(""),
  objet: Joi.string().trim().max(300).optional().allow(""),
  // Date et heure corrigées par le bureau ; absente = celle de la première photo
  date_prise: Joi.date().iso().max("now").optional().messages({
    "date.max": "La date de la photo ne peut pas être dans le futur",
  }),
  // AFFICHE_PRESTATAIRE
  id_prestataire: Joi.when("action", {
    is: "AFFICHE_PRESTATAIRE",
    then: Joi.string().trim().required().messages({ "any.required": "Le prestataire est requis" }),
    otherwise: Joi.forbidden(),
  }),
  // REJETER
  motif: Joi.when("action", {
    is: "REJETER",
    then: Joi.string().trim().min(1).max(300).required().messages({ "any.required": "Le motif du rejet est requis" }),
    otherwise: Joi.forbidden(),
  }),
});

/**
 * Écran Capture, « Valider » d'une série de photos terrain : le lieu est soit un lieu connu
 * (id_lieu), soit écrit à la main (lieu_nom + lieu_ville), jamais les deux.
 */
export const capturePhotoTerrainSchema = Joi.object({
  id_campagne: Joi.string().trim().required().messages({ "any.required": "La campagne est requise" }),
  ids: Joi.array()
    .items(Joi.string().trim())
    .min(1)
    .max(MAX_PHOTOS_PAR_TRAITEMENT)
    .unique()
    .required()
    .messages({
      "array.min": "Aucune photo à valider",
      "array.max": `Au plus ${MAX_PHOTOS_PAR_TRAITEMENT} photos par lieu`,
    }),
  id_lieu: Joi.string().trim().optional(),
  lieu_nom: Joi.string().trim().min(1).max(200).optional(),
  lieu_ville: Joi.string().trim().max(100).optional().allow(""),
  objet: Joi.string().trim().max(300).optional().allow(""),
})
  .xor("id_lieu", "lieu_nom")
  .messages({ "object.missing": "Le lieu est requis", "object.xor": "Choisissez un lieu ou écrivez-le, pas les deux" });
