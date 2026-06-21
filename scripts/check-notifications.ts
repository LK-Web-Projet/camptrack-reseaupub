import { prisma } from '@/lib/prisma';
import { notificationService } from '@/lib/services/notificationService';

async function main() {
  console.log('=== Vérification notifications (script de test) ===');
  const now = new Date();
  const uniq = `test-${Date.now()}`;

  // 1) Créer un utilisateur (gestionnaire) pour la campagne
  const user = await prisma.user.create({ data: { nom: 'Test', prenom: uniq, email: `test-${uniq}@example.com`, password: 'x', type_user: 'SUPERVISEUR_CAMPAGNE' } });

  // 2) Créer client, lieu, service requis pour la campagne
  const client = await prisma.client.create({ data: { nom: 'ClientTest', prenom: uniq, entreprise: 'CT', type_client: 'EXTERNE' } });
  const lieu = await prisma.lieu.create({ data: { nom: 'LieuTest', ville: 'Ville' } });
  const service = await prisma.service.create({ data: { nom: 'ServiceTest' } });

  // 3) Créer campagne
  const campagne = await prisma.campagne.create({
    data: {
      id_client: client.id_client,
      id_lieu: lieu.id_lieu,
      id_gestionnaire: user.id_user,
      id_service: service.id_service,
      nom_campagne: `Campagne ${uniq}`,
      date_debut: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
      date_fin: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000),
    }
  });

  // 4) Créer prestataire
  const prest = await prisma.prestataire.create({ data: { id_service: service.id_service, nom: 'PrestTest', prenom: uniq, contact: '000', disponible: true } });

  // 5) Créer affectation avec date_fin = today (pour matcher days_before = 0)
  const assignment = await prisma.prestataireCampagne.create({ data: { id_campagne: campagne.id_campagne, id_prestataire: prest.id_prestataire, status: 'ACTIF', date_creation: new Date(), date_fin: new Date() } });

  // 6) Trouver ou mettre à jour une règle existante (ASSIGNMENT_2DAYS_BEFORE) pour qu'elle ait days_before = 0
  let rule = await prisma.notificationRule.findUnique({ where: { type: 'ASSIGNMENT_2DAYS_BEFORE' } });
  let createdRule = false;
  let originalRule: any = null;
  if (rule) {
    originalRule = { days_before: rule.days_before, is_active: rule.is_active };
    await prisma.notificationRule.update({ where: { id_rule: rule.id_rule }, data: { days_before: 0, is_active: true } });
    rule = await prisma.notificationRule.findUnique({ where: { id_rule: rule.id_rule } });
  } else {
    rule = await prisma.notificationRule.create({ data: { type: 'ASSIGNMENT_2DAYS_BEFORE', days_before: 0, title_template: 'Test assignation', message_template: 'Fin: {{date_fin}}' } });
    createdRule = true;
  }

  console.log('Données de test créées:', { campagneId: campagne.id_campagne, prestId: prest.id_prestataire, assignmentKey: `${assignment.id_campagne}:${assignment.id_prestataire}`, ruleId: rule?.id_rule ?? null, createdRule });

  // 7) Lancer génération
  const result = await notificationService.generateNotifications();
  console.log('Résultat génération:', result);

  // 8) Rechercher notifications créées pour notre affectation
  const entityId = `${assignment.id_campagne}:${assignment.id_prestataire}`;
  const notifs = await prisma.notification.findMany({ where: { entity_type: 'AFFECTATION', entity_id: entityId } });
  console.log('Notifications trouvées:', notifs.length, notifs.map(n => ({ id: n.id_notification, title: n.title, message: n.message, user_id: n.user_id })));

  // Cleanup notifications
  await prisma.notification.deleteMany({ where: { entity_id: entityId } });

  // Restaurer ou supprimer la règle
  const ruleId = rule?.id_rule ?? null;
  if (createdRule && ruleId) {
    await prisma.notificationRule.delete({ where: { id_rule: ruleId } });
  } else if (originalRule && ruleId) {
    await prisma.notificationRule.update({ where: { id_rule: ruleId }, data: { days_before: originalRule.days_before, is_active: originalRule.is_active } });
  }
  await prisma.prestataireCampagne.delete({ where: { id_campagne_id_prestataire: { id_campagne: assignment.id_campagne, id_prestataire: assignment.id_prestataire } } });
  await prisma.prestataire.delete({ where: { id_prestataire: prest.id_prestataire } });
  await prisma.campagne.delete({ where: { id_campagne: campagne.id_campagne } });
  await prisma.service.delete({ where: { id_service: service.id_service } });
  await prisma.lieu.delete({ where: { id_lieu: lieu.id_lieu } });
  await prisma.client.delete({ where: { id_client: client.id_client } });
  await prisma.user.delete({ where: { id_user: user.id_user } });

  console.log('Cleanup effectué.');
}

main().catch(err => {
  console.error('Erreur script:', err);
  process.exit(1);
}).finally(() => prisma.$disconnect());
