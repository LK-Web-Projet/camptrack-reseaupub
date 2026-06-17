/* eslint-disable */
// scripts/gen-pdf-assets.js
// Génère lib/pdf-assets.ts avec les images statiques encodées en base64 pour react-pdf
//
// IMAGES DE COUVERTURE PAR SERVICE :
//   Déposez vos images dans  public/images/covers/  avec ces noms exacts (PNG recommandé) :
//     tricycle.png             → Publicité Tricycle
//     affichage-indoor.png     → AFFICHAGE INDOOR
//     sac-holographique.png    → SAC HOLOGRAPHIQUE
//     moving-board.png         → MOVING BOARD
//     distribution-flyers.png  → DISTRIBUTION FLYERS
//     mini-bus.png             → MINI BUS
//     velos-publicitaires.png  → VELOS PUBLICITAIRES
//     vtc.png                  → VTC (Affichage VTC)
//
//   Puis relancez :  node scripts/gen-pdf-assets.js
//   Les images manquantes utilisent tricycles.png comme image de secours.

const fs   = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");

function readB64(relPath, mime) {
    const abs = path.join(root, relPath);
    if (!fs.existsSync(abs)) {
        console.error("INTROUVABLE:", abs);
        process.exit(1);
    }
    const b64 = fs.readFileSync(abs).toString("base64");
    return `data:${mime};base64,${b64}`;
}

function tryReadB64(relPath, mime) {
    const abs = path.join(root, relPath);
    if (!fs.existsSync(abs)) return null;
    const b64 = fs.readFileSync(abs).toString("base64");
    return `data:${mime};base64,${b64}`;
}

// ── Assets toujours présents ──────────────────────────────────────────────
const logoMixte  = readB64("public/images/logo_mixte2.png", "image/png");
const tricycles  = readB64("public/images/tricycles.png",   "image/png");

// ── Images de couverture par service ─────────────────────────────────────
const COVERS = [
    { export: "IMG_COVER_TRICYCLE",            file: "covers/tricycle.png" },
    { export: "IMG_COVER_AFFICHAGE_INDOOR",    file: "covers/affichage-indoor.png" },
    { export: "IMG_COVER_SAC_HOLOGRAPHIQUE",   file: "covers/sac-holographique.png" },
    { export: "IMG_COVER_MOVING_BOARD",        file: "covers/moving-board.png" },
    { export: "IMG_COVER_DISTRIBUTION_FLYERS", file: "covers/distribution-flyers.png" },
    { export: "IMG_COVER_MINI_BUS",            file: "covers/mini-bus.png" },
    { export: "IMG_COVER_VELOS_PUBLICITAIRES", file: "covers/velos-publicitaires.png" },
    { export: "IMG_COVER_VTC",                 file: "covers/vtc.png" },
];

// Pour chaque couverture, on essaie de charger l'image dédiée.
// Si absente : on réutilise IMG_COVER_TRICYCLE (aucune duplication de base64).
const coverLines = [];
let tricycleCoverB64 = null;

for (const cover of COVERS) {
    const relPath = `public/images/${cover.file}`;
    const b64 = tryReadB64(relPath, "image/png");

    if (cover.export === "IMG_COVER_TRICYCLE") {
        // Fallback prioritaire : si covers/tricycle.png absent, on prend tricycles.png
        tricycleCoverB64 = b64 ?? tricycles;
        coverLines.push(`export const IMG_COVER_TRICYCLE = "${tricycleCoverB64}";`);
        if (b64) {
            console.log(`  ✓  ${cover.export}  ← ${relPath}`);
        } else {
            console.log(`  ~  ${cover.export}  ← tricycles.png (image de secours)`);
        }
    } else {
        if (b64) {
            coverLines.push(`export const ${cover.export} = "${b64}";`);
            console.log(`  ✓  ${cover.export}  ← ${relPath}`);
        } else {
            coverLines.push(`// ${cover.file} absent — utilise tricycle comme image de secours`);
            coverLines.push(`export { IMG_COVER_TRICYCLE as ${cover.export} };`);
            console.log(`  ~  ${cover.export}  ← tricycle (image de secours)`);
        }
    }
}

const lines = [
    "// AUTO-GENERATED — NE PAS MODIFIER MANUELLEMENT",
    "// Généré par: node scripts/gen-pdf-assets.js",
    "// Images statiques encodées en base64 pour react-pdf.",
    "// react-pdf ne peut pas résoudre les chemins relatifs (/images/...)",
    "",
    `export const IMG_LOGO_MIXTE = "${logoMixte}";`,
    "",
    "// Alias de compatibilité (ancien nom)",
    `export const IMG_TRICYCLES = "${tricycles}";`,
    "",
    "// ── Couvertures par type de service ─────────────────────────────────────",
    ...coverLines,
    "",
];

const outPath = path.join(root, "lib", "pdf-assets.ts");
fs.writeFileSync(outPath, lines.join("\n"), "utf8");
console.log(`\nOK — lib/pdf-assets.ts généré (${Math.round(fs.statSync(outPath).size / 1024)} Ko)`);
console.log("Pour ajouter vos images de couverture, déposez-les dans public/images/covers/ puis relancez ce script.");
