import { syncRolesAndPermissions } from "../lib/rbac/service";
import { prisma } from "../lib/prisma";

async function main() {
  console.log("🚀 Synchronisation des rôles et permissions...");
  await syncRolesAndPermissions();
  console.log("✅ Synchronisation terminée avec succès.");
  
  const rolesCount = await prisma.role.count();
  const permsCount = await prisma.permission.count();
  const rolePermsCount = await prisma.rolePermission.count();

  console.log(`📊 Statistiques : ${rolesCount} rôles, ${permsCount} permissions, ${rolePermsCount} liaisons rôle-permission.`);
}

main()
  .catch((e) => {
    console.error("❌ Erreur de synchronisation:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

