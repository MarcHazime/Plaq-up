import { describe, expect, it, vi } from 'vitest';
import { createGuard } from './guard';
import { MemorySettingsStore } from './memoryStore';

const MIN = 60 * 1000;

function setup(config = {}) {
    let t = new Date('2026-01-10T10:00:00Z');
    const notify = vi.fn(async () => {});
    const lines: string[] = [];
    const store = new MemorySettingsStore();
    const guard = createGuard({ store, notify, now: () => t, config: { maxSignupsPerHour: 5, emailFailuresToAlert: 3, rateLimitedToAlert: 4, ...config }, log: l => lines.push(l) });
    return { guard, notify, lines, advance: (ms: number) => { t = new Date(t.getTime() + ms); } };
}

describe('signups', () => {
    it('are open by default', async () => {
        expect(await setup().guard.signups()).toEqual({ open: true });
    });

    it('close by themselves past the hourly maximum, and the administrator is told once', async () => {
        const { guard, notify } = setup();
        for (let i = 0; i < 4; i++) await guard.record('signup');
        expect(await guard.signups()).toEqual({ open: true });
        await guard.record('signup');
        expect(await guard.signups()).toEqual({ open: false, reason: 'brake' });
        expect(notify).toHaveBeenCalledTimes(1);
        await guard.record('signup');
        expect(notify).toHaveBeenCalledTimes(1);
    });

    it('do not close when the signups are spread over more than an hour', async () => {
        const { guard, advance } = setup();
        for (let i = 0; i < 20; i++) {
            await guard.record('signup');
            advance(20 * MIN);
        }
        expect(await guard.signups()).toEqual({ open: true });
    });

    it('stay closed until an administrator reopens them, and reopening starts a fresh hour', async () => {
        const { guard, advance } = setup();
        for (let i = 0; i < 5; i++) await guard.record('signup');
        advance(3 * 60 * MIN);
        expect(await guard.signups()).toEqual({ open: false, reason: 'brake' });
        await guard.setSignups(true);
        expect(await guard.signups()).toEqual({ open: true });
        await guard.record('signup');
        expect(await guard.signups()).toEqual({ open: true });
    });

    it('close by themselves past the daily maximum even when each hour stays calm, and say why', async () => {
        const { guard, notify, advance } = setup({ maxSignupsPerHour: 100, maxSignupsPerDay: 6 });
        for (let i = 0; i < 5; i++) {
            await guard.record('signup');
            advance(2 * 60 * MIN);
        }
        expect(await guard.signups()).toEqual({ open: true });
        await guard.record('signup');
        expect(await guard.signups()).toEqual({ open: false, reason: 'brake' });
        expect(notify.mock.calls[0][1]).toContain('24 heures');
    });

    it('can be closed by hand', async () => {
        const { guard } = setup();
        await guard.setSignups(false);
        expect(await guard.signups()).toEqual({ open: false, reason: 'manual' });
    });
});

describe('alerts', () => {
    it('tell about failing emails, at most once an hour', async () => {
        const { guard, notify, advance } = setup();
        for (let i = 0; i < 6; i++) await guard.record('email_failed');
        expect(notify).toHaveBeenCalledTimes(1);
        expect(notify.mock.calls[0][0]).toContain("l'envoi d'emails");
        advance(61 * MIN);
        for (let i = 0; i < 3; i++) await guard.record('email_failed');
        expect(notify).toHaveBeenCalledTimes(2);
    });

    it('tell about a spike of refused requests', async () => {
        const { guard, notify } = setup();
        for (let i = 0; i < 3; i++) await guard.record('rate_limited');
        expect(notify).not.toHaveBeenCalled();
        await guard.record('rate_limited');
        expect(notify).toHaveBeenCalledTimes(1);
    });

    it('do not count events older than ten minutes', async () => {
        const { guard, notify, advance } = setup();
        for (let i = 0; i < 2; i++) await guard.record('email_failed');
        advance(11 * MIN);
        await guard.record('email_failed');
        expect(notify).not.toHaveBeenCalled();
    });

    it('never break the caller when the mail fails or is not configured', async () => {
        const failing = createGuard({ store: new MemorySettingsStore(), notify: async () => { throw new Error('down'); }, config: { maxSignupsPerHour: 1 }, log: () => {} });
        await expect(failing.record('signup')).resolves.toBeUndefined();
        const silent = createGuard({ store: new MemorySettingsStore(), notify: null, config: { maxSignupsPerHour: 1 }, log: () => {} });
        await silent.record('signup');
        expect(await silent.signups()).toEqual({ open: false, reason: 'brake' });
    });
});

describe('logs and status', () => {
    it('log every event with no personal data', async () => {
        const { guard, lines } = setup();
        await guard.record('signup');
        await guard.record('login_blocked');
        expect(lines[0]).toBe('[security] {"event":"signup","signupsLastHour":1,"signupsLastDay":1}');
        expect(lines[1]).toContain('login_blocked');
    });

    it('report the counts to the administration page', async () => {
        const { guard } = setup();
        await guard.record('signup');
        await guard.record('email_failed');
        await guard.record('rate_limited');
        expect(await guard.status()).toEqual({ signups: { open: true }, signupsLastHour: 1, signupsLastDay: 1, emailFailuresLast10Min: 1, rateLimitedLast10Min: 1, maxSignupsPerHour: 5, maxSignupsPerDay: 250 });
    });
});
