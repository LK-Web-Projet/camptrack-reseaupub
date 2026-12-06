-- Compte utilisé par un agent IA (restrictions serveur en plus du rôle)
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "est_agent_ia" BOOLEAN NOT NULL DEFAULT false;
