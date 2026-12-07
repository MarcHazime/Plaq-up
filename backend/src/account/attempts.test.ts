import { describe, expect, it } from 'vitest';
import { createAttemptGuard, createSendGap } from './attempts';

describe('attempt guard', () => {
    it('blocks after the maximum and frees the key after the block', () => {
        let t = new Date('2026-01-01T00:00:00Z');
        const guard = createAttemptGuard(3, 1000, () => t);
        expect(guard.fail('a')).toBe(false);
        expect(guard.fail('a')).toBe(false);
        expect(guard.blocked('a')).toBe(false);
        expect(guard.fail('a')).toBe(true);
        expect(guard.blocked('a')).toBe(true);
        t = new Date(t.getTime() + 1001);
        expect(guard.blocked('a')).toBe(false);
    });

    it('keeps keys apart and forgets a cleared key', () => {
        const guard = createAttemptGuard(2, 1000);
        guard.fail('a');
        guard.clear('a');
        guard.fail('a');
        expect(guard.blocked('a')).toBe(false);
        guard.fail('b');
        guard.fail('b');
        expect(guard.blocked('b')).toBe(true);
        expect(guard.blocked('a')).toBe(false);
    });
});

describe('send gap', () => {
    it('allows one send per gap', () => {
        let t = new Date('2026-01-01T00:00:00Z');
        const gap = createSendGap(1000, () => t);
        expect(gap.take('x')).toBe(true);
        expect(gap.take('x')).toBe(false);
        expect(gap.take('y')).toBe(true);
        t = new Date(t.getTime() + 1000);
        expect(gap.take('x')).toBe(true);
    });
});
