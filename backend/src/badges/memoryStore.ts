import type { BadgeFacts, BadgeSettings, BadgeStore, EarnedBadge } from './types';

/** In-memory BadgeStore: the second adapter that makes the seam real, and the one tests use. */
export class MemoryBadgeStore implements BadgeStore {
    private facts_ = new Map<string, BadgeFacts>();
    private earned_ = new Map<string, EarnedBadge[]>();
    private settings_ = new Map<string, BadgeSettings>();

    addUser(id: string, facts: Partial<BadgeFacts> = {}) {
        this.facts_.set(id, { createdAt: new Date('2026-01-01T00:00:00Z'), verified: true, messagesSent: 0, repliesGiven: 0, ...facts });
        this.settings_.set(id, { show: false, displayed: [] });
    }
    setFacts(id: string, facts: Partial<BadgeFacts>) {
        this.facts_.set(id, { ...this.facts_.get(id)!, ...facts });
    }

    async facts(userId: string) {
        return this.facts_.get(userId) ?? null;
    }
    async earned(userId: string) {
        return [...(this.earned_.get(userId) ?? [])];
    }
    async saveEarned(userId: string, badges: EarnedBadge[]) {
        this.earned_.set(userId, [...(this.earned_.get(userId) ?? []), ...badges]);
    }
    async settings(userId: string) {
        const s = this.settings_.get(userId);
        return s ? { ...s, displayed: [...s.displayed] } : null;
    }
    async saveSettings(userId: string, settings: BadgeSettings) {
        this.settings_.set(userId, { ...settings, displayed: [...settings.displayed] });
    }
}
