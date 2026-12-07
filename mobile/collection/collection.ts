import { parse } from '../utils/plate';
import { parseDepartment } from './department';
import { NOTE_MAX } from './types';
import type { AddResult, CollectionEntry, CollectionStore, Lookup, PhotoKeeper, Progress } from './types';

export interface CollectionDeps {
    store: CollectionStore;
    photos: PhotoKeeper;
    /** The user's own plates: never collected. Read at each call, they can change. */
    ownPlates: () => string[] | Promise<string[]>;
    now?: () => Date;
    newId?: () => string;
}

export interface EntryChanges {
    note?: string;
    /** Département number, or null to clear it. */
    department?: string | null;
    /** A new photo picked by the user, or null to remove the current one. Omit to keep it. */
    photoSource?: string | null;
}

const clampNote = (note: string) => note.trim().slice(0, NOTE_MAX);

/**
 * Ma collection: the plates a user has come across, kept on the phone only.
 * Interface: lookup / add / update / remove / list / progress.
 * `add` is only called with a plate the scanner has read: nobody can fill the collection by typing plates.
 */
export function createCollection(deps: CollectionDeps) {
    const now = deps.now ?? (() => new Date());
    const newId = deps.newId ?? (() => `${now().getTime()}-${Math.random().toString(36).slice(2, 8)}`);

    const isOwn = async (plate: string) => {
        const own = await deps.ownPlates();
        return own.some(p => parse(p) === plate);
    };

    async function lookup(input: string): Promise<Lookup> {
        const plate = parse(input);
        if (!plate) return { status: 'invalid' };
        if (await isOwn(plate)) return { status: 'own' };
        const entry = (await deps.store.load()).find(e => e.plate === plate);
        return entry ? { status: 'known', entry } : { status: 'new', plate };
    }

    async function add(input: string, details: { note?: string; department?: string; photoSource?: string } = {}): Promise<AddResult> {
        const found = await lookup(input);
        if (found.status === 'invalid' || found.status === 'own') return { status: found.status };
        if (found.status === 'known') return { status: 'already', entry: found.entry };
        const entry: CollectionEntry = {
            id: newId(),
            plate: found.plate,
            firstSeenAt: now().toISOString(),
            note: clampNote(details.note ?? ''),
            department: details.department ? parseDepartment(details.department) : null,
            photoUri: details.photoSource ? await deps.photos.keep(details.photoSource) : null,
        };
        const entries = await deps.store.load();
        await deps.store.save([entry, ...entries]);
        return { status: 'added', entry };
    }

    async function update(id: string, changes: EntryChanges): Promise<CollectionEntry | null> {
        const entries = await deps.store.load();
        const entry = entries.find(e => e.id === id);
        if (!entry) return null;
        const next = { ...entry };
        if (changes.note !== undefined) next.note = clampNote(changes.note);
        if (changes.department !== undefined) {
            next.department = changes.department ? parseDepartment(changes.department) : null;
        }
        if (changes.photoSource !== undefined) {
            next.photoUri = changes.photoSource ? await deps.photos.keep(changes.photoSource) : null;
            if (entry.photoUri) await deps.photos.discard(entry.photoUri);
        }
        await deps.store.save(entries.map(e => (e.id === id ? next : e)));
        return next;
    }

    async function remove(id: string): Promise<void> {
        const entries = await deps.store.load();
        const entry = entries.find(e => e.id === id);
        if (!entry) return;
        if (entry.photoUri) await deps.photos.discard(entry.photoUri);
        await deps.store.save(entries.filter(e => e.id !== id));
    }

    /** Newest first. */
    async function list(): Promise<CollectionEntry[]> {
        return (await deps.store.load()).map(e => ({ ...e, department: e.department ?? null })).sort((a, b) => b.firstSeenAt.localeCompare(a.firstSeenAt));
    }

    async function progress(): Promise<Progress> {
        const entries = await deps.store.load();
        const letters: Record<string, boolean> = {};
        for (let c = 65; c <= 90; c++) letters[String.fromCharCode(c)] = false;
        let temporary = 0;
        const departments = new Set<string>();
        for (const e of entries) {
            if (e.department) departments.add(e.department);
            letters[e.plate[0]] = true;
            if (e.plate.startsWith('WW')) temporary++;
        }
        return { total: entries.length, letters, lettersFound: Object.values(letters).filter(Boolean).length, temporary, departments: [...departments].sort(), photos: entries.filter(e => e.photoUri).length, notes: entries.filter(e => e.note).length };
    }

    return { lookup, add, update, remove, list, progress };
}

export type Collection = ReturnType<typeof createCollection>;

export const sinceLabel = (iso: string) => {
    const d = new Date(iso);
    const two = (n: number) => String(n).padStart(2, '0');
    return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`;
};
