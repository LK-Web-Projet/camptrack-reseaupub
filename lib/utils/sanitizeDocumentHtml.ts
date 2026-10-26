import sanitizeHtml from "sanitize-html";

/**
 * Nettoie le HTML produit par mammoth (conversion .docx) avant qu'il soit injecté dans la page
 * (DocumentViewer, dangerouslySetInnerHTML). Mammoth ne filtre rien : un lien `javascript:` ou du
 * HTML glissé dans un .docx serait exécuté chez chaque lecteur du document (XSS stocké).
 *
 * Liste blanche limitée à ce que mammoth produit : texte mis en forme, listes, tableaux, liens
 * (y compris les ancres internes #note1 des notes de bas de page) et images (intégrées en data URI).
 */
export function sanitizeDocumentHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      "h1", "h2", "h3", "h4", "h5", "h6", "p", "br", "hr", "blockquote", "pre", "code",
      "strong", "b", "em", "i", "u", "s", "del", "sup", "sub", "span",
      "ul", "ol", "li",
      "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption",
      "a", "img",
    ],
    allowedAttributes: {
      a: ["href", "id", "name", "title", "target", "rel"],
      img: ["src", "alt", "title", "width", "height"],
      td: ["colspan", "rowspan"],
      th: ["colspan", "rowspan"],
      "*": ["id"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: { img: ["data", "http", "https"] },
    allowProtocolRelative: false,
    transformTags: {
      // Liens ouverts dans un nouvel onglet sans donner accès à window.opener.
      a: sanitizeHtml.simpleTransform("a", { target: "_blank", rel: "noopener noreferrer" }),
    },
  });
}
