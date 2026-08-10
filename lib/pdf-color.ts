// Dérive une petite palette cohérente à partir d'une seule couleur principale,
// pour la personnalisation "à la volée" des rapports PDF (voir ReportCustomizationModal).
// L'utilisateur choisit une couleur ; on calcule automatiquement une teinte foncée
// (remplace les fonds quasi-noirs codés en dur) et une teinte plus sombre pour les accents.

export interface ReportPalette {
  /** Couleur choisie par l'utilisateur, telle quelle — remplace l'accent rouge par défaut. */
  accent: string
  /** Variante plus sombre de l'accent — remplace les accents foncés par défaut. */
  accentDark: string
  /** Teinte très sombre dérivée — remplace les fonds noirs codés en dur (page de garde, bandeaux…). */
  ink: string
}

export function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '').trim()
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  const int = parseInt(h, 16)
  return [(int >> 16) & 255, (int >> 8) & 255, int & 255]
}

function rgbToHex(rgb: [number, number, number]): string {
  const toHex = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0')
  return `#${toHex(rgb[0])}${toHex(rgb[1])}${toHex(rgb[2])}`
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  const l = (max + min) / 2
  let h = 0, s = 0
  const d = max - min
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1))
    switch (max) {
      case r: h = ((g - b) / d) % 6; break
      case g: h = (b - r) / d + 2; break
      default: h = (r - g) / d + 4; break
    }
    h *= 60
    if (h < 0) h += 360
  }
  return [h, s, l]
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  let rgb: [number, number, number] = [0, 0, 0]
  if (h < 60) rgb = [c, x, 0]
  else if (h < 120) rgb = [x, c, 0]
  else if (h < 180) rgb = [0, c, x]
  else if (h < 240) rgb = [0, x, c]
  else if (h < 300) rgb = [x, 0, c]
  else rgb = [c, 0, x]
  return [(rgb[0] + m) * 255, (rgb[1] + m) * 255, (rgb[2] + m) * 255]
}

/** Valide un hex "#rrggbb" (ou "#rgb"). Utilisé pour ignorer une saisie invalide dans le color-picker. */
export function isValidHexColor(hex: string): boolean {
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex.trim())
}

export function deriveReportPalette(hex: string): ReportPalette {
  const [r, g, b] = hexToRgb(hex)
  const [h, s] = rgbToHsl(r, g, b)
  const accentDark = rgbToHex(hslToRgb(h, s, 0.32))
  // Teinte "ink" : même teinte, saturation plafonnée et luminosité basse — un fond
  // sombre cohérent avec la couleur choisie plutôt que le noir fixe d'origine.
  const ink = rgbToHex(hslToRgb(h, Math.min(s, 0.35), 0.14))
  return { accent: hex, accentDark, ink }
}
