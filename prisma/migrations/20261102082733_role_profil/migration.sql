-- AlterTable
ALTER TABLE "roles" ADD COLUMN     "profil" "UserType" NOT NULL DEFAULT 'EQUIPE';


-- Rôles système : le profil est le rôle lui-même. Les rôles personnalisés existants gardent EQUIPE
-- (le profil qu'ils recevaient déjà par défaut) ; l'admin peut le changer depuis l'écran des rôles.
UPDATE "roles" SET "profil" = "code"::"UserType"
WHERE "code" IN ('ADMIN', 'SUPERVISEUR_CAMPAGNE', 'CONTROLEUR', 'OPERATIONNEL', 'EQUIPE', 'COMPTABLE');
