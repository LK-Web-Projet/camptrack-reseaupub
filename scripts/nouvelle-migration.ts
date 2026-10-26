/**
 * Crée une migration Prisma à partir de la modification de schema.prisma, SANS se connecter à aucune
 * base : `prisma migrate dev` est interdit sur ce projet (pas de base de dev, il propose un reset).
 *
 *   pnpm migration:new ajout_colonne_x              → compare au schéma du dernier commit (HEAD)
 *   pnpm migration:new ajout_colonne_x origin/main  → compare au schéma d'une autre référence git
 *
 * Le SQL généré est à relire avant de committer : pas de DROP inattendu, et pour un ajout de colonne
 * sur une table qui a des données, une valeur par défaut ou une colonne nullable.
 * Il est appliqué automatiquement en prod au démarrage du conteneur (`prisma migrate deploy`).
 */
import { execFileSync } from "child_process";
import { mkdirSync, writeFileSync, mkdtempSync, readdirSync } from "fs";
import { tmpdir } from "os";
import path from "path";

const [nom, reference = "HEAD"] = process.argv.slice(2);
if (!nom || !/^[a-z0-9_]+$/.test(nom)) {
  console.error("Usage : pnpm migration:new <nom_en_snake_case> [référence git]");
  process.exit(1);
}

const ancienSchema = execFileSync("git", ["show", `${reference}:prisma/schema.prisma`], { encoding: "utf8" });
const dossierTemp = mkdtempSync(path.join(tmpdir(), "camptrack-migration-"));
const fichierAncien = path.join(dossierTemp, "schema.prisma");
writeFileSync(fichierAncien, ancienSchema);

const sql = execFileSync(
  process.platform === "win32" ? "npx.cmd" : "npx",
  ["prisma", "migrate", "diff", "--from-schema-datamodel", fichierAncien, "--to-schema-datamodel", "prisma/schema.prisma", "--script"],
  { encoding: "utf8", shell: process.platform === "win32" }
);

if (sql.includes("This is an empty migration")) {
  console.error(`Aucune différence entre ${reference} et prisma/schema.prisma : rien à générer.`);
  process.exit(1);
}

const horodatage = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
const dossier = path.join("prisma", "migrations", `${horodatage}_${nom}`);
if (readdirSync(path.join("prisma", "migrations")).some((d) => d.endsWith(`_${nom}`))) {
  console.error(`Une migration nommée "${nom}" existe déjà.`);
  process.exit(1);
}
mkdirSync(dossier, { recursive: true });
writeFileSync(path.join(dossier, "migration.sql"), sql);

console.log(`Migration créée : ${dossier}/migration.sql — relis le SQL avant de committer.`);
if (/\bDROP\b/i.test(sql)) {
  console.warn("⚠️  Cette migration contient un DROP : vérifie qu'aucune donnée de prod ne sera perdue.");
}
