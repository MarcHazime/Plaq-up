import bcrypt from 'bcryptjs';
import { prisma } from '../db';
import { mailerFromEnv } from '../mailer';
import { createAccount, Account } from './account';
import { createPrismaAccountStore } from './prismaStore';

export const accountStore = createPrismaAccountStore(prisma);

let instance: Account | undefined;

/** Built on first use, so the environment is loaded by then. */
export function account(): Account {
    return (instance ??= createAccount({
        store: accountStore,
        mailer: mailerFromEnv(),
        hasher: { hash: p => bcrypt.hash(p, 10), compare: (p, h) => bcrypt.compare(p, h) },
    }));
}

const UNVERIFIED_MAX_AGE = 7 * 24 * 3600 * 1000;

/** Hourly: removes the accounts never verified after a week, so abandoned and fake signups do not pile up. */
export function startAccountSweeper(intervalMs = 3600 * 1000) {
    const sweep = () =>
        account().purgeUnverified(UNVERIFIED_MAX_AGE).then(
            n => n && console.log(`[account] removed ${n} unverified account(s)`),
            error => console.error('[account] sweep failed:', error)
        );
    const timer = setInterval(sweep, intervalMs);
    timer.unref();
    setTimeout(sweep, 60 * 1000).unref();
}

/** Fails at startup, not at the first signup, when email is misconfigured. */
export function assertAccountConfigured() {
    mailerFromEnv();
}

export { displayName } from './pseudo';
