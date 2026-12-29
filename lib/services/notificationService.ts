/**
 * Service de Gestion des Notifications In-App
 * Génère et gère les notifications pour les campagnes et affectations
 */

import { NotificationType, NotificationRule, NotificationPriority } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { renderTemplate } from '@/lib/utils/templateEngine';
import { addDays } from '@/lib/utils/dateHelpers';
import { bornesJourBenin, jourBenin, FUSEAU_BENIN } from '@/lib/utils/dateHeureBenin';
import { destinatairesCampagne, idsResponsablesCampagnes } from '@/lib/business/responsablesCampagnes';

// Journées et dates affichées à l'heure du Bénin. Les versions de dateHelpers suivent le fuseau du
// serveur (UTC dans le conteneur) : la journée y commençait à 01:00 au Bénin, et une fin de campagne
// entre 00:00 et 01:00 était annoncée au jour de la veille.
function startOfDay(date: Date): Date {
    return bornesJourBenin(jourBenin(date))!.debut;
}

function endOfDay(date: Date): Date {
    return bornesJourBenin(jourBenin(date))!.fin;
}

/** "26 janvier 2026", jour du Bénin (même présentation que dateHelpers.formatDate). */
function formatDate(date: Date): string {
    return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'long', year: 'numeric', timeZone: FUSEAU_BENIN }).format(date);
}

/** Responsables des campagnes, chargés une seule fois par génération et seulement si besoin. */
function responsablesALaDemande(): () => Promise<string[]> {
    let charges: Promise<string[]> | null = null;
    return () => (charges ??= idsResponsablesCampagnes());
}

export interface GenerationResult {
    success: boolean;
    campaignNotifications: number;
    assignmentNotifications: number;
    total: number;
    errors: string[];
}

export interface GetNotificationsOptions {
    unreadOnly?: boolean;
    limit?: number;
    offset?: number;
}

export class NotificationService {
    // Timestamp du dernier run (en mémoire). Permet un throttling simple pour éviter
    // d'exécuter la génération trop fréquemment sur chaque requête.
    private lastGeneratedAt: Date | null = null;

    // Retourne true si on doit lancer la génération (delta en minutes)
    shouldGenerate(thresholdMinutes: number = 5): boolean {
        if (!this.lastGeneratedAt) return true;
        const diff = (Date.now() - this.lastGeneratedAt.getTime()) / (1000 * 60);
        return diff >= thresholdMinutes;
    }

    /**
     * Finalise automatiquement les affectations dont la date_fin est aujourd'hui
     * en passant leur statut à TERMINE. Retourne le nombre d'affectations mises à jour.
     */
    async finalizeAssignmentsDueToday(): Promise<number> {
        const today = new Date();
        const result = await prisma.prestataireCampagne.updateMany({
            where: {
                date_fin: {
                    gte: startOfDay(today),
                    lte: endOfDay(today)
                },
                status: 'ACTIF',
                // Jamais tant que la campagne n'est pas finie (décision du 2026-12-04) : la date de fin
                // d'une affectation peut tomber avant celle de la campagne (affectation anticipée,
                // campagne prolongée) — le prestataire passait alors TERMINE en pleine campagne.
                campagne: { date_fin: { lt: today } }
            },
            data: { status: 'TERMINE' }
        });

        return result.count;
    }

    /**
     * Génère toutes les notifications selon les règles actives
     */
    async generateNotifications(): Promise<GenerationResult> {
        // Marquer le début du run immédiatement pour éviter les runs concurrents
        this.lastGeneratedAt = new Date();
        const result: GenerationResult = {
            success: true,
            campaignNotifications: 0,
            assignmentNotifications: 0,
            total: 0,
            errors: []
        };

        try {
            // Récupérer toutes les règles actives
            const rules = await prisma.notificationRule.findMany({
                where: { is_active: true }
            });

            // console.log(`📋 ${rules.length} règles actives trouvées`);

            // 1) Finalize assignments that end today: mark as TERMINE
            try {
                const finalized = await this.finalizeAssignmentsDueToday();
                // console.log(`🔁 ${finalized} affectations finalisées automatiquement (date_fin == aujourd\'hui)`);
            } catch (err) {
                const msg = `Erreur lors de la finalisation des affectations: ${err instanceof Error ? err.message : 'Unknown'}`;
                console.error(msg);
                result.errors.push(msg);
                result.success = false;
            }

            // Traiter chaque règle
            for (const rule of rules) {
                try {
                    if (rule.type === 'CAMPAIGN_EXPIRING') {
                        const count = await this.generateCampaignNotifications(rule);
                        result.campaignNotifications += count;
                        // console.log(`✅ ${count} notifications de campagne créées`);
                    } else {
                        const count = await this.generateAssignmentNotifications(rule);
                        result.assignmentNotifications += count;
                        // console.log(`✅ ${count} notifications d'affectation créées (${rule.type})`);
                    }
                } catch (error) {
                    const errorMsg = `Erreur pour la règle ${rule.type}: ${error instanceof Error ? error.message : 'Unknown error'}`;
                    console.error(`❌ ${errorMsg}`);
                    result.errors.push(errorMsg);
                    result.success = false;
                }
            }

            // 2) If no ASSIGNMENT_2DAYS_BEFORE rule exists, create 2-day-before notifications by default
            try {
                const has2DayRule = rules.some(r => r.type === 'ASSIGNMENT_2DAYS_BEFORE' && r.is_active);
                if (!has2DayRule) {
                    const autoCount = await this.generateAssignmentNotifications({
                        id_rule: 'auto-assign-2d',
                        type: 'ASSIGNMENT_2DAYS_BEFORE',
                        days_before: 2,
                        priority: 'MEDIUM' as any,
                        title_template: 'Affectation se terminant bientôt',
                        message_template: 'L\'affectation de {{prestataire_nom}} pour la campagne {{campagne_nom}} se termine le {{date_fin}} (dans {{jours}} jours).',
                        is_active: true,
                        created_at: new Date(),
                        updated_at: new Date()
                    } as any);
                    result.assignmentNotifications += autoCount;
                }
            } catch (err) {
                const msg = `Erreur génération auto 2-days notifications: ${err instanceof Error ? err.message : 'Unknown'}`;
                console.error(msg);
                result.errors.push(msg);
                result.success = false;
            }

            result.total = result.campaignNotifications + result.assignmentNotifications;
            // console.log(`\n🎉 Total: ${result.total} notifications générées`);

            return result;
        } catch (error) {
            console.error('❌ Erreur lors de la génération des notifications:', error);
            result.success = false;
            result.errors.push(error instanceof Error ? error.message : 'Unknown error');
            return result;
        }
    }

    /**
     * Génère les notifications pour les campagnes qui expirent
     */
    async generateCampaignNotifications(rule: NotificationRule): Promise<number> {
        const targetDate = addDays(new Date(), rule.days_before);
        let count = 0;

        // Trouver les campagnes qui expirent à la date cible
        const campaigns = await prisma.campagne.findMany({
            where: {
                date_fin: {
                    gte: startOfDay(targetDate),
                    lte: endOfDay(targetDate)
                },
                status: {
                    notIn: ['TERMINEE', 'ANNULEE']
                }
            },
            include: {
                gestionnaire: true,
                superviseur: true
            }
        });

        // console.log(`🔍 ${campaigns.length} campagnes trouvées expirant le ${formatDate(targetDate)}`);
        const responsables = responsablesALaDemande();

        for (const campaign of campaigns) {
          // Superviseur, sinon gestionnaire, sinon (campagne venue de Proforma) les responsables.
          for (const destinataire of await destinatairesCampagne(campaign, responsables)) {
            // Vérifier si la notification existe déjà
            const existing = await prisma.notification.findFirst({
                where: {
                    entity_type: 'CAMPAGNE',
                    entity_id: campaign.id_campagne,
                    type: rule.type,
                    user_id: destinataire
                }
            });

            if (!existing) {
                // Créer la notification
                await prisma.notification.create({
                    data: {
                        type: rule.type,
                        priority: rule.priority,
                        user_id: destinataire,
                        entity_type: 'CAMPAGNE',
                        entity_id: campaign.id_campagne,
                        title: renderTemplate(rule.title_template, {
                            nom_campagne: campaign.nom_campagne,
                            jours: rule.days_before
                        }),
                        message: renderTemplate(rule.message_template, {
                            nom_campagne: campaign.nom_campagne,
                            date_fin: formatDate(campaign.date_fin),
                            jours: rule.days_before
                        }),
                        // Page de détail de la campagne (l'ancien lien /campagnes/... menait à une page introuvable)
                        action_url: `/dashboard/campagnes/${campaign.id_campagne}`,
                        metadata: {
                            campaign_name: campaign.nom_campagne,
                            campaign_end: campaign.date_fin.toISOString(),
                            days_before: rule.days_before
                        }
                    }
                });
                count++;
            }
          }
        }

        return count;
    }

    /**
     * Génère les notifications pour les affectations qui expirent
     */
    async generateAssignmentNotifications(rule: NotificationRule | any): Promise<number> {
        const targetDate = addDays(new Date(), rule.days_before);
        let count = 0;

        // Trouver les affectations qui expirent à la date cible
        const assignments = await prisma.prestataireCampagne.findMany({
            where: {
                date_fin: {
                    gte: startOfDay(targetDate),
                    lte: endOfDay(targetDate)
                },
                status: 'ACTIF'
            },
            include: {
                prestataire: true,
                campagne: {
                    include: {
                        gestionnaire: true,
                        superviseur: true
                    }
                }
            }
        });

        // console.log(`🔍 ${assignments.length} affectations trouvées expirant le ${formatDate(targetDate)}`);

        const responsables = responsablesALaDemande();
        for (const assignment of assignments) {
            const entityId = `${assignment.id_campagne}:${assignment.id_prestataire}`;
          for (const destinataire of await destinatairesCampagne(assignment.campagne, responsables)) {

            // Vérifier si la notification existe déjà
            const existing = await prisma.notification.findFirst({
                where: {
                    entity_type: 'AFFECTATION',
                    entity_id: entityId,
                    type: rule.type,
                    user_id: destinataire
                }
            });

            if (!existing) {
                // Créer la notification
                await prisma.notification.create({
                    data: {
                        type: rule.type,
                        priority: (rule.priority as NotificationPriority) ?? 'MEDIUM',
                        user_id: destinataire,
                        entity_type: 'AFFECTATION',
                        entity_id: entityId,
                        title: renderTemplate(rule.title_template || 'Affectation se terminant', {
                            prestataire_nom: `${assignment.prestataire.prenom} ${assignment.prestataire.nom}`,
                            jours: rule.days_before
                        }),
                        message: renderTemplate(rule.message_template || 'L\'affectation de {{prestataire_nom}} se termine dans {{jours}} jours', {
                            prestataire_nom: `${assignment.prestataire.prenom} ${assignment.prestataire.nom}`,
                            campagne_nom: assignment.campagne.nom_campagne,
                            date_fin: assignment.date_fin ? formatDate(assignment.date_fin) : 'N/A',
                            jours: rule.days_before
                        }),
                        // Les prestataires affectés s'affichent sur la page de détail de la campagne
                        action_url: `/dashboard/campagnes/${assignment.id_campagne}`,
                        metadata: {
                            provider_name: `${assignment.prestataire.prenom} ${assignment.prestataire.nom}`,
                            campaign_name: assignment.campagne.nom_campagne,
                            assignment_end: assignment.date_fin?.toISOString(),
                            days_before: rule.days_before
                        }
                    }
                });
                count++;
            }
          }
        }

        return count;
    }

    /**
     * Récupère les notifications d'un utilisateur
     */
    async getUserNotifications(userId: string, options?: GetNotificationsOptions) {
        const { unreadOnly = false, limit = 20, offset = 0 } = options || {};

        return await prisma.notification.findMany({
            where: {
                user_id: userId,
                ...(unreadOnly ? { is_read: false } : {})
            },
            orderBy: {
                created_at: 'desc'
            },
            take: limit,
            skip: offset
        });
    }

    /**
     * Compte les notifications non lues d'un utilisateur
     */
    async getUnreadCount(userId: string): Promise<number> {
        return await prisma.notification.count({
            where: {
                user_id: userId,
                is_read: false
            }
        });
    }

    /**
     * Marque une notification comme lue
     */
    async markAsRead(notificationId: string, userId: string): Promise<boolean> {
        // Filtré par user_id : un utilisateur ne peut pas toucher aux notifications d'un autre
        const result = await prisma.notification.updateMany({
            where: { id_notification: notificationId, user_id: userId },
            data: {
                is_read: true,
                read_at: new Date()
            }
        });
        return result.count > 0;
    }

    /**
     * Marque toutes les notifications d'un utilisateur comme lues
     */
    async markAllAsRead(userId: string): Promise<number> {
        const result = await prisma.notification.updateMany({
            where: {
                user_id: userId,
                is_read: false
            },
            data: {
                is_read: true,
                read_at: new Date()
            }
        });

        return result.count;
    }

    /**
     * Supprime une notification
     */
    async deleteNotification(notificationId: string, userId: string): Promise<boolean> {
        // Filtré par user_id : un utilisateur ne peut pas supprimer les notifications d'un autre
        const result = await prisma.notification.deleteMany({
            where: { id_notification: notificationId, user_id: userId }
        });
        return result.count > 0;
    }

    /**
     * Supprime les anciennes notifications (nettoyage)
     */
    async deleteOldNotifications(daysOld: number = 30): Promise<number> {
        const cutoffDate = addDays(new Date(), -daysOld);

        const result = await prisma.notification.deleteMany({
            where: {
                created_at: {
                    lt: cutoffDate
                }
            }
        });

        return result.count;
    }
}

// Export d'une instance singleton
export const notificationService = new NotificationService();
