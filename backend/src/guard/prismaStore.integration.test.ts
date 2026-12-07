import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { createGuard } from './guard';
import { createPrismaSettingsStore } from './prismaStore';

// Runs only against a throwaway database (see chat/prismaStore.integration.test.ts).
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('Guard on Postgres', () => {
    let prisma: PrismaClient;

    beforeAll(async () => {
        prisma = new PrismaClient({ datasources: { db: { url } } });
        await prisma.$connect();
    });
    afterAll(() => prisma.$disconnect());
    beforeEach(() => prisma.setting.deleteMany());

    it('keeps the state of the signups across restarts', async () => {
        const store = createPrismaSettingsStore(prisma);
        const first = createGuard({ store, notify: null, log: () => {}, config: { maxSignupsPerHour: 2 } });
        await first.record('signup');
        await first.record('signup');
        const afterRestart = createGuard({ store: createPrismaSettingsStore(prisma), notify: null, log: () => {} });
        expect(await afterRestart.signups()).toEqual({ open: false, reason: 'brake' });
        await afterRestart.setSignups(true);
        expect(await first.signups()).toEqual({ open: true });
    });
});
