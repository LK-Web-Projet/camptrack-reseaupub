import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import { Client } from "pg";

dotenv.config();

async function main() {
  const backupPath = path.resolve(
    "backups/backup-2026-06-17T10-50-21-731Z.sql"
  );

  if (!fs.existsSync(backupPath)) {
    throw new Error(`Backup introuvable : ${backupPath}`);
  }

  const sql = fs.readFileSync(backupPath, "utf8");

  const client = new Client({
    connectionString:
      process.env.DIRECT_URL || process.env.DATABASE_URL,
    ssl: {
      rejectUnauthorized: false,
    },
  });

  await client.connect();

  console.log("🗑️ Suppression du schéma public...");

  await client.query(`
    DROP SCHEMA IF EXISTS public CASCADE;
    CREATE SCHEMA public;
    GRANT ALL ON SCHEMA public TO postgres;
    GRANT ALL ON SCHEMA public TO public;
  `);

  console.log("📦 Restauration du backup...");

  await client.query(sql);

  console.log("✅ Restauration terminée");

  await client.end();
}

main().catch((err) => {
  console.error("❌ Erreur :", err);
  process.exit(1);
});