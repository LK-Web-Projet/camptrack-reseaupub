import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/utils/errorHandler";
import { ClientType } from "@prisma/client";

export async function getConfigurationPaiement(id_service: string, type_client: ClientType) {
  const config = await prisma.configurationPaiement.findUnique({
    where: { id_service_type_client: { id_service, type_client } },
  });

  if (!config) {
    throw new AppError(
      `Aucune configuration de paiement définie pour ce service (type de client: ${type_client}). ` +
      `Configurez-la dans Paramètres > Configuration des paiements avant de continuer.`,
      400
    );
  }

  return config;
}
