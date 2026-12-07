import { MAX_DISPLAYED, PUBLIC_BADGE_IDS } from './types';
import type { BadgeFacts, BadgeStore, BadgeView, MyBadges, PublicBadgeId, SettingsResult } from './types';

const DAY = 24 * 60 * 60 * 1000;

interface Rule {
    id: PublicBadgeId;
    /** What is counted and the target, for the badges shown with a progress bar. */
    progress?: (facts: BadgeFacts, now: Date) => { current: number; target: number };
    earned: (facts: BadgeFacts, now: Date) => boolean;
}

const ageDays = (facts: BadgeFacts, now: Date) => Math.floor((now.getTime() - facts.createdAt.getTime()) / DAY);

const seniority = (id: PublicBadgeId, days: number): Rule => ({
    id,
    progress: (f, now) => ({ current: Math.min(ageDays(f, now), days), target: days }),
    earned: (f, now) => ageDays(f, now) >= days,
});

const helpful = (id: PublicBadgeId, target: number): Rule => ({
    id,
    progress: f => ({ current: Math.min(f.repliesGiven, target), target }),
    earned: f => f.repliesGiven >= target,
});

/**
 * No rule rewards the number of messages sent: that would push users to write to strangers in bulk.
 * They reward answering and seniority.
 */
const RULES: Rule[] = [
    { id: 'welcome', earned: f => f.verified },
    { id: 'first_contact', earned: f => f.messagesSent >= 1 },
    seniority('seniority_1m', 30),
    seniority('seniority_6m', 180),
    seniority('seniority_1y', 365),
    helpful('helpful_1', 1),
    helpful('helpful_5', 5),
    helpful('helpful_20', 20),
];

export interface BadgesDeps {
    store: BadgeStore;
    now?: () => Date;
}

/**
 * Badges: the public achievements of a user, verified by the server.
 * A badge stays earned once obtained, even if what earned it disappears (deleted messages).
 * Interface: mine / updateSettings / publicOf.
 */
export function createBadges(deps: BadgesDeps) {
    const now = deps.now ?? (() => new Date());

    /** Records the badges earned since the last call and returns the user's whole state. */
    async function mine(userId: string): Promise<MyBadges | null> {
        const [facts, earned, settings] = await Promise.all([deps.store.facts(userId), deps.store.earned(userId), deps.store.settings(userId)]);
        if (!facts || !settings) return null;

        const at = now();
        const known = new Map(earned.map(e => [e.id, e.earnedAt]));
        const newlyEarned: PublicBadgeId[] = [];
        for (const rule of RULES) {
            if (!known.has(rule.id) && rule.earned(facts, at)) {
                known.set(rule.id, at);
                newlyEarned.push(rule.id);
            }
        }
        if (newlyEarned.length > 0) {
            await deps.store.saveEarned(userId, newlyEarned.map(id => ({ id, earnedAt: at })));
        }

        const badges: BadgeView[] = RULES.map(rule => ({
            id: rule.id,
            earnedAt: known.get(rule.id)?.toISOString() ?? null,
            progress: rule.progress ? rule.progress(facts, at) : null,
        }));
        return { badges, show: settings.show, displayed: settings.displayed, newlyEarned };
    }

    async function updateSettings(userId: string, changes: { show?: boolean; displayed?: string[] }): Promise<SettingsResult> {
        const settings = await deps.store.settings(userId);
        if (!settings) return { ok: false, reason: 'not_found' };
        const next = { show: changes.show ?? settings.show, displayed: settings.displayed };
        if (changes.displayed) {
            const unique = [...new Set(changes.displayed)];
            if (unique.length > MAX_DISPLAYED) return { ok: false, reason: 'too_many' };
            const earned = new Set((await deps.store.earned(userId)).map(e => e.id));
            if (unique.some(id => !earned.has(id) || !(PUBLIC_BADGE_IDS as readonly string[]).includes(id))) {
                return { ok: false, reason: 'not_earned' };
            }
            next.displayed = unique;
        }
        await deps.store.saveSettings(userId, next);
        return { ok: true };
    }

    /** What another user sees: the badges the owner chose, and nothing when they did not switch it on. */
    async function publicOf(userId: string): Promise<PublicBadgeId[]> {
        const settings = await deps.store.settings(userId);
        if (!settings || !settings.show) return [];
        return settings.displayed.filter((id): id is PublicBadgeId => (PUBLIC_BADGE_IDS as readonly string[]).includes(id)).slice(0, MAX_DISPLAYED);
    }

    return { mine, updateSettings, publicOf };
}

export type Badges = ReturnType<typeof createBadges>;
