import { describe, expect, it } from 'vitest';
import { createBadges } from './badges';
import { MemoryBadgeStore } from './memoryStore';

const DAY = 24 * 60 * 60 * 1000;

function setup(facts = {}) {
    const store = new MemoryBadgeStore();
    store.addUser('me', facts);
    let current = new Date('2026-01-10T12:00:00Z');
    const badges = createBadges({ store, now: () => current });
    return { store, badges, advance: (days: number) => { current = new Date(current.getTime() + days * DAY); } };
}

const earnedIds = async (b: ReturnType<typeof setup>['badges']) =>
    (await b.mine('me'))!.badges.filter(x => x.earnedAt).map(x => x.id);

describe('earning', () => {
    it('welcomes a verified account and nobody else', async () => {
        expect(await earnedIds(setup().badges)).toEqual(['welcome']);
        expect(await earnedIds(setup({ verified: false }).badges)).toEqual([]);
    });

    it('rewards the first message, never the volume', async () => {
        const { badges, store } = setup({ messagesSent: 1 });
        expect(await earnedIds(badges)).toContain('first_contact');
        store.setFacts('me', { messagesSent: 5000 });
        const ids = (await badges.mine('me'))!.badges.map(b => b.id);
        expect(ids.filter(id => id.includes('contact') || id.includes('message'))).toEqual(['first_contact']);
    });

    it('rewards seniority by days since sign-up', async () => {
        const { badges, advance } = setup({ createdAt: new Date('2026-01-01T12:00:00Z') });
        expect(await earnedIds(badges)).not.toContain('seniority_1m');
        advance(21); // 30 days after sign-up
        expect(await earnedIds(badges)).toContain('seniority_1m');
        advance(200);
        expect(await earnedIds(badges)).toContain('seniority_6m');
    });

    it('rewards answering messages received', async () => {
        const { badges, store } = setup({ repliesGiven: 5 });
        const ids = await earnedIds(badges);
        expect(ids).toEqual(expect.arrayContaining(['helpful_1', 'helpful_5']));
        expect(ids).not.toContain('helpful_20');
        store.setFacts('me', { repliesGiven: 20 });
        expect(await earnedIds(badges)).toContain('helpful_20');
    });

    it('announces a badge once, then keeps it even if what earned it disappears', async () => {
        const { badges, store } = setup({ messagesSent: 1, repliesGiven: 1 });
        expect((await badges.mine('me'))!.newlyEarned).toEqual(expect.arrayContaining(['first_contact', 'helpful_1']));
        expect((await badges.mine('me'))!.newlyEarned).toEqual([]);
        store.setFacts('me', { messagesSent: 0, repliesGiven: 0 });
        expect(await earnedIds(badges)).toEqual(expect.arrayContaining(['first_contact', 'helpful_1']));
    });

    it('shows progress for the badges that count something', async () => {
        const { badges } = setup({ repliesGiven: 2 });
        const helpful5 = (await badges.mine('me'))!.badges.find(b => b.id === 'helpful_5')!;
        expect(helpful5.progress).toEqual({ current: 2, target: 5 });
        expect((await badges.mine('me'))!.badges.find(b => b.id === 'welcome')!.progress).toBeNull();
    });

    it('knows nobody it does not know', async () => {
        expect(await setup().badges.mine('ghost')).toBeNull();
    });
});

describe('what others see', () => {
    it('shows nothing until the owner switches it on', async () => {
        const { badges } = setup({ messagesSent: 1 });
        await badges.mine('me');
        await badges.updateSettings('me', { displayed: ['welcome'] });
        expect(await badges.publicOf('me')).toEqual([]);
        await badges.updateSettings('me', { show: true });
        expect(await badges.publicOf('me')).toEqual(['welcome']);
        await badges.updateSettings('me', { show: false });
        expect(await badges.publicOf('me')).toEqual([]);
    });

    it('lets the owner choose up to three earned badges', async () => {
        const { badges } = setup({ messagesSent: 1, repliesGiven: 5 });
        await badges.mine('me');
        expect(await badges.updateSettings('me', { displayed: ['welcome', 'first_contact', 'helpful_1'] })).toEqual({ ok: true });
        expect(await badges.updateSettings('me', { displayed: ['welcome', 'first_contact', 'helpful_1', 'helpful_5'] })).toEqual({ ok: false, reason: 'too_many' });
        expect((await badges.mine('me'))!.displayed).toEqual(['welcome', 'first_contact', 'helpful_1']);
    });

    it('refuses badges that are not earned or do not exist', async () => {
        const { badges } = setup();
        await badges.mine('me');
        expect(await badges.updateSettings('me', { displayed: ['helpful_20'] })).toEqual({ ok: false, reason: 'not_earned' });
        expect(await badges.updateSettings('me', { displayed: ['collector'] })).toEqual({ ok: false, reason: 'not_earned' });
        expect(await badges.updateSettings('ghost', { show: true })).toEqual({ ok: false, reason: 'not_found' });
    });
});
