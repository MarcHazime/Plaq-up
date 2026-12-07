import type { PrismaClient } from '@prisma/client';
import type { BadgeStore } from './types';

export function createPrismaBadgeStore(prisma: PrismaClient): BadgeStore {
    return {
        async facts(userId) {
            const user = await prisma.user.findUnique({ where: { id: userId }, select: { createdAt: true, isVerified: true } });
            if (!user) return null;
            const messagesSent = await prisma.message.count({ where: { senderId: userId } });
            // A reply is the first message of a user's run in a conversation, right after a message from the other person.
            const rows = await prisma.$queryRaw<{ n: number }[]>`
                SELECT COUNT(*)::int AS n FROM (
                    SELECT "senderId",
                           LAG("senderId") OVER (
                               PARTITION BY LEAST("senderId", "receiverId"), GREATEST("senderId", "receiverId")
                               ORDER BY "createdAt", "id"
                           ) AS prev
                    FROM "Message"
                    WHERE "senderId" = ${userId} OR "receiverId" = ${userId}
                ) t
                WHERE t."senderId" = ${userId} AND t.prev IS NOT NULL AND t.prev <> ${userId}`;
            return { createdAt: user.createdAt, verified: user.isVerified, messagesSent, repliesGiven: rows[0]?.n ?? 0 };
        },
        async earned(userId) {
            const rows = await prisma.userBadge.findMany({ where: { userId } });
            return rows.map(r => ({ id: r.badgeId, earnedAt: r.earnedAt }));
        },
        async saveEarned(userId, badges) {
            await prisma.userBadge.createMany({
                data: badges.map(b => ({ userId, badgeId: b.id, earnedAt: b.earnedAt })),
                skipDuplicates: true,
            });
        },
        async settings(userId) {
            const user = await prisma.user.findUnique({ where: { id: userId }, select: { showBadges: true, displayedBadges: true } });
            return user ? { show: user.showBadges, displayed: user.displayedBadges } : null;
        },
        async saveSettings(userId, settings) {
            await prisma.user.update({ where: { id: userId }, data: { showBadges: settings.show, displayedBadges: settings.displayed } });
        },
    };
}
