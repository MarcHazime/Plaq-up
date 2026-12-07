import { prisma } from '../db';
import { createBadges } from './badges';
import { createPrismaBadgeStore } from './prismaStore';

export const badges = createBadges({ store: createPrismaBadgeStore(prisma) });
export { PUBLIC_BADGE_IDS, MAX_DISPLAYED } from './types';
