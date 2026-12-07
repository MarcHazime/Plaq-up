import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { createBadges, Badges } from './badges';
import { createPrismaBadgeStore } from './prismaStore';

// Runs only against a throwaway database (see chat/prismaStore.integration.test.ts).
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('Badges on Postgres', () => {
    let prisma: PrismaClient;
    let badges: Badges;

    const makeUser = (id: string) => prisma.user.create({ data: { id, password: 'x', email: `${id}@x.fr`, isVerified: true } });
    const say = (senderId: string, receiverId: string, minute: number) =>
        prisma.message.create({ data: { senderId, receiverId, content: 'hi', createdAt: new Date(Date.UTC(2026, 0, 1, 10, minute)) } });

    beforeAll(async () => {
        prisma = new PrismaClient({ datasources: { db: { url } } });
        badges = createBadges({ store: createPrismaBadgeStore(prisma), now: () => new Date('2026-01-02T00:00:00Z') });
        await prisma.$connect();
    });
    afterAll(() => prisma.$disconnect());
    beforeEach(async () => {
        await prisma.message.deleteMany();
        await prisma.user.deleteMany();
        await Promise.all(['a', 'b'].map(makeUser));
    });

    it('counts a reply once per turn, not per message', async () => {
        await say('a', 'b', 0);
        await say('b', 'a', 1); // b answers a
        await say('b', 'a', 2); // same run: does not count again
        await say('a', 'b', 3); // a answers b
        await say('a', 'b', 4);
        const a = (await badges.mine('a'))!;
        const b = (await badges.mine('b'))!;
        expect(a.badges.find(x => x.id === 'helpful_1')!.earnedAt).not.toBeNull();
        expect(a.badges.find(x => x.id === 'helpful_5')!.progress).toEqual({ current: 1, target: 5 });
        expect(b.badges.find(x => x.id === 'helpful_5')!.progress).toEqual({ current: 1, target: 5 });
    });

    it('persists earned badges and settings, and removes them with the account', async () => {
        await say('a', 'b', 0);
        await badges.mine('a');
        await badges.updateSettings('a', { show: true, displayed: ['welcome', 'first_contact'] });
        expect(await badges.publicOf('a')).toEqual(['welcome', 'first_contact']);
        expect(await prisma.userBadge.count({ where: { userId: 'a' } })).toBe(2);

        await prisma.message.deleteMany();
        await prisma.user.delete({ where: { id: 'a' } });
        expect(await prisma.userBadge.count({ where: { userId: 'a' } })).toBe(0);
    });
});
