/**
 * Counts failures per key (an account, an email) and blocks the key for a while once too many pile up.
 * In memory: one server instance, and a restart only gives an attacker a fresh few tries.
 */
export interface AttemptGuard {
    /** True while the key is blocked. */
    blocked(key: string): boolean;
    /** Records a failure. Returns true when this failure blocks the key. */
    fail(key: string): boolean;
    /** Forgets the key (the right password or code was given). */
    clear(key: string): void;
}

export function createAttemptGuard(max: number, blockMs: number, now: () => Date = () => new Date()): AttemptGuard {
    const entries = new Map<string, { failures: number; blockedUntil: number }>();

    const prune = () => {
        const t = now().getTime();
        for (const [key, e] of entries) if (e.blockedUntil !== 0 && e.blockedUntil <= t) entries.delete(key);
        if (entries.size > 10000) entries.clear(); // memory bound: never grow without limit
    };

    return {
        blocked(key) {
            const e = entries.get(key);
            if (!e || e.blockedUntil === 0) return false;
            if (e.blockedUntil <= now().getTime()) {
                entries.delete(key);
                return false;
            }
            return true;
        },
        fail(key) {
            prune();
            const e = entries.get(key) ?? { failures: 0, blockedUntil: 0 };
            e.failures += 1;
            if (e.failures >= max) e.blockedUntil = now().getTime() + blockMs;
            entries.set(key, e);
            return e.blockedUntil !== 0;
        },
        clear(key) {
            entries.delete(key);
        },
    };
}

/** Allows one send per key every `gapMs`: no mail bombing of someone's inbox. */
export function createSendGap(gapMs: number, now: () => Date = () => new Date()) {
    const last = new Map<string, number>();
    return {
        /** True and records the send when allowed; false when too soon. */
        take(key: string): boolean {
            const t = now().getTime();
            const previous = last.get(key);
            if (previous !== undefined && t - previous < gapMs) return false;
            if (last.size > 10000) last.clear();
            last.set(key, t);
            return true;
        },
        /** Forgets a send that did not go out, so the user can try again at once. */
        release(key: string) {
            last.delete(key);
        },
    };
}
