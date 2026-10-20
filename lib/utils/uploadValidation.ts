/**
 * Reconnaît le format réel d'un fichier uploadé à partir de ses premiers octets (« magic bytes »).
 *
 * Le type MIME (`file.type`) est fourni par le navigateur, donc falsifiable : un SVG avec script ou
 * un HTML renommé passait la vérification `file.type.startsWith("image/")`. Le contenu, lui, ne ment
 * pas. Sert aussi pour les photos iPhone HEIC, souvent envoyées sans type MIME depuis Windows.
 */

export type FormatFichier = "jpeg" | "png" | "gif" | "webp" | "heic" | "pdf" | "office-ancien" | "office-ooxml";

/** Images affichables telles quelles par les navigateurs et react-pdf. */
export const FORMATS_IMAGE_WEB: readonly FormatFichier[] = ["jpeg", "png", "gif", "webp"];
/** Photos de téléphone : HEIC à faire convertir en JPEG par Cloudinary (format "jpg"). */
export const FORMATS_IMAGE: readonly FormatFichier[] = [...FORMATS_IMAGE_WEB, "heic"];
/** PDF, Word et Excel (.doc/.xls = OLE, .docx/.xlsx = zip OOXML). */
export const FORMATS_DOCUMENT: readonly FormatFichier[] = ["pdf", "office-ancien", "office-ooxml"];

function commencePar(octets: Uint8Array, signature: number[], decalage = 0): boolean {
  return signature.every((o, i) => octets[decalage + i] === o);
}

function ascii(texte: string): number[] {
  return [...texte].map((c) => c.charCodeAt(0));
}

const MARQUES_HEIF = ["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1", "heif"];

export function detecterFormat(octets: Uint8Array): FormatFichier | null {
  if (commencePar(octets, [0xff, 0xd8, 0xff])) return "jpeg";
  if (commencePar(octets, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (commencePar(octets, ascii("GIF87a")) || commencePar(octets, ascii("GIF89a"))) return "gif";
  if (commencePar(octets, ascii("RIFF")) && commencePar(octets, ascii("WEBP"), 8)) return "webp";
  if (commencePar(octets, ascii("ftyp"), 4)) {
    const marque = String.fromCharCode(...octets.slice(8, 12));
    if (MARQUES_HEIF.includes(marque)) return "heic";
  }
  if (commencePar(octets, ascii("%PDF-"))) return "pdf";
  if (commencePar(octets, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return "office-ancien";
  if (commencePar(octets, [0x50, 0x4b, 0x03, 0x04])) return "office-ooxml";
  return null;
}

/** Format détecté s'il fait partie des formats acceptés, sinon null. */
export function formatAccepte(octets: Uint8Array, acceptes: readonly FormatFichier[]): FormatFichier | null {
  const format = detecterFormat(octets);
  return format && acceptes.includes(format) ? format : null;
}
