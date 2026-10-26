ALTER TABLE "appels" ADD COLUMN IF NOT EXISTS "id_utilisateur" TEXT;

DO $$
BEGIN
    ALTER TABLE "appels" ADD CONSTRAINT "appels_id_utilisateur_fkey" FOREIGN KEY ("id_utilisateur") REFERENCES "users"("id_user") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;
