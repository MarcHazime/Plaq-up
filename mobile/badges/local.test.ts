import { describe, expect, it } from 'vitest';
import { createLocalBadges, factsFromProgress } from './local';
import type { LocalFacts } from './local';
import { MemoryLocalStateStore } from './memory';
import { ALL_BADGES, PRIVATE_BADGES } from './catalog';

function setup() {
    const facts: LocalFacts = { plates: 0, letters: 0, departments: 0, photos: 0, notes: 0, temporary: 0 };
    const badges = createLocalBadges({ store: new MemoryLocalStateStore(), facts: async () => ({ ...facts }), now: () => new Date('2026-12-07T10:00:00Z') });
    return { facts, badges };
}

describe('collection badges', () => {
    it('unlocks milestones once, and reports only the new ones', async () => {
        const { facts, badges } = setup();
        expect(await badges.check()).toEqual([]);
        facts.plates = 1;
        expect(await badges.check()).toEqual(['first_plate']);
        expect(await badges.check()).toEqual([]);
        facts.plates = 10;
        expect(await badges.check()).toEqual(['collector_10']);
    });

    it('keeps a badge after the plates are deleted', async () => {
        const { facts, badges } = setup();
        facts.plates = 10;
        await badges.check();
        facts.plates = 0;
        expect(await badges.check()).toEqual([]);
        const unlocked = (await badges.list()).filter(b => b.unlockedAt).map(b => b.id);
        expect(unlocked).toEqual(['first_plate', 'collector_10']);
    });

    it('unlocks the first photo, note and temporary plate', async () => {
        const { facts, badges } = setup();
        Object.assign(facts, { photos: 1, notes: 2, temporary: 1 });
        expect((await badges.check()).sort()).toEqual(['chronicler', 'photographer', 'temporary']);
    });

    it('counts letters and départements toward their badges', async () => {
        const { facts, badges } = setup();
        Object.assign(facts, { letters: 13, departments: 10 });
        expect((await badges.check()).sort()).toEqual(['alphabet_13', 'alphabet_5', 'traveler']);
        const alphabet26 = (await badges.list()).find(b => b.id === 'alphabet_26')!;
        expect(alphabet26.progress).toEqual({ current: 13, target: 26 });
    });
});

describe('events', () => {
    it('unlocks when the first event is recorded', async () => {
        const { badges } = setup();
        expect(await badges.record('deadline_added')).toEqual(['planner']);
        expect(await badges.record('deadline_added')).toEqual([]);
        expect(await badges.record('deadline_done')).toEqual(['up_to_date']);
        expect(await badges.record('parked')).toEqual(['parked']);
        expect(await badges.record('invite_shared')).toEqual(['ambassador']);
    });
});

describe('catalog', () => {
    it('has a rule for every private badge and the ids are unique', async () => {
        const { badges } = setup();
        expect((await badges.list()).map(b => b.id).sort()).toEqual(PRIVATE_BADGES.map(b => b.id).sort());
        expect(new Set(ALL_BADGES.map(b => b.id)).size).toBe(ALL_BADGES.length);
    });

    it('keeps exactly three secrets', () => {
        expect(ALL_BADGES.filter(b => b.secret).map(b => b.id).sort()).toEqual(['alphabet_26', 'ambassador', 'temporary']);
    });

    it('reads facts from the collection progress', () => {
        expect(factsFromProgress({ total: 3, lettersFound: 2, departments: ['75', '13'], photos: 1, notes: 2, temporary: 1 })).toEqual({
            plates: 3, letters: 2, departments: 2, photos: 1, notes: 2, temporary: 1,
        });
    });
});
