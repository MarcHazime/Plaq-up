/** What the private badges look at in the collection. */
export interface LocalFacts {
    plates: number;
    letters: number;
    departments: number;
    photos: number;
    notes: number;
    temporary: number;
}

/** Things that happen once in a screen and leave no trace of their own. */
export type LocalEvent = 'deadline_added' | 'deadline_done' | 'parked' | 'invite_shared';

export interface LocalState {
    /** Badge id -> ISO date. A badge stays unlocked once it is. */
    unlocked: Record<string, string>;
    counters: Partial<Record<LocalEvent, number>>;
}

/** Where the state lives: the phone's storage in the app, memory in tests. */
export interface LocalStateStore {
    load(): Promise<LocalState>;
    save(state: LocalState): Promise<void>;
}

export interface LocalBadgeView {
    id: string;
    unlockedAt: string | null;
    progress: { current: number; target: number } | null;
}

interface Ctx {
    facts: LocalFacts;
    counters: Partial<Record<LocalEvent, number>>;
}

interface Rule {
    id: string;
    value: (c: Ctx) => number;
    target: number;
    /** Whether a progress bar means something for this badge. */
    showProgress?: boolean;
}

const RULES: Rule[] = [
    { id: 'first_plate', value: c => c.facts.plates, target: 1 },
    { id: 'collector_10', value: c => c.facts.plates, target: 10, showProgress: true },
    { id: 'enthusiast_50', value: c => c.facts.plates, target: 50, showProgress: true },
    { id: 'alphabet_5', value: c => c.facts.letters, target: 5, showProgress: true },
    { id: 'alphabet_13', value: c => c.facts.letters, target: 13, showProgress: true },
    { id: 'alphabet_26', value: c => c.facts.letters, target: 26, showProgress: true },
    { id: 'traveler', value: c => c.facts.departments, target: 10, showProgress: true },
    { id: 'photographer', value: c => c.facts.photos, target: 1 },
    { id: 'chronicler', value: c => c.facts.notes, target: 1 },
    { id: 'temporary', value: c => c.facts.temporary, target: 1 },
    { id: 'planner', value: c => c.counters.deadline_added ?? 0, target: 1 },
    { id: 'up_to_date', value: c => c.counters.deadline_done ?? 0, target: 1 },
    { id: 'parked', value: c => c.counters.parked ?? 0, target: 1 },
    { id: 'ambassador', value: c => c.counters.invite_shared ?? 0, target: 1 },
];

export interface LocalBadgesDeps {
    store: LocalStateStore;
    facts: () => Promise<LocalFacts>;
    now?: () => Date;
}

/**
 * Private badges, computed on the phone. Simple milestones: no streak, no speed, no ranking.
 * Interface: record (an event happened) / check (the collection changed) / list.
 * Both return the badges unlocked by the call, for the app to announce.
 */
export function createLocalBadges(deps: LocalBadgesDeps) {
    const now = deps.now ?? (() => new Date());

    async function unlockNew(state: LocalState): Promise<string[]> {
        const ctx: Ctx = { facts: await deps.facts(), counters: state.counters };
        const fresh = RULES.filter(r => !state.unlocked[r.id] && r.value(ctx) >= r.target).map(r => r.id);
        for (const id of fresh) state.unlocked[id] = now().toISOString();
        return fresh;
    }

    async function check(): Promise<string[]> {
        const state = await deps.store.load();
        const fresh = await unlockNew(state);
        if (fresh.length > 0) await deps.store.save(state);
        return fresh;
    }

    async function record(event: LocalEvent): Promise<string[]> {
        const state = await deps.store.load();
        state.counters[event] = (state.counters[event] ?? 0) + 1;
        const fresh = await unlockNew(state);
        await deps.store.save(state);
        return fresh;
    }

    async function list(): Promise<LocalBadgeView[]> {
        const state = await deps.store.load();
        const ctx: Ctx = { facts: await deps.facts(), counters: state.counters };
        return RULES.map(r => ({
            id: r.id,
            unlockedAt: state.unlocked[r.id] ?? null,
            progress: r.showProgress ? { current: Math.min(r.value(ctx), r.target), target: r.target } : null,
        }));
    }

    return { record, check, list };
}

export type LocalBadges = ReturnType<typeof createLocalBadges>;

export const factsFromProgress = (p: { total: number; lettersFound: number; departments: string[]; photos: number; notes: number; temporary: number }): LocalFacts => ({
    plates: p.total,
    letters: p.lettersFound,
    departments: p.departments.length,
    photos: p.photos,
    notes: p.notes,
    temporary: p.temporary,
});
