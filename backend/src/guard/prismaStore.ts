import type { PrismaClient } from '@prisma/client';
import type { SettingsStore } from './types';

export function createPrismaSettingsStore(prisma: PrismaClient): SettingsStore {
    return {
        async get(key) {
            return (await prisma.setting.findUnique({ where: { key } }))?.value ?? null;
        },
        async set(key, value) {
            await prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
        },
    };
}
