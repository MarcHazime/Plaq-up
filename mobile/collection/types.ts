export interface CollectionEntry {
    id: string;
    /** Canonical `AA-123-BB`. */
    plate: string;
    /** ISO date-time of the first time the plate was collected. */
    firstSeenAt: string;
    note: string;
    /** Département number read on the plate, or null. */
    department: string | null;
    /** Local file kept by the PhotoKeeper, or null. */
    photoUri: string | null;
}

export const NOTE_MAX = 140;

/** Where entries live: the phone's storage in the app, memory in tests. */
export interface CollectionStore {
    load(): Promise<CollectionEntry[]>;
    save(entries: CollectionEntry[]): Promise<void>;
}

/** Copies a picked photo somewhere permanent and deletes it later: expo-file-system in the app, a fake in tests. */
export interface PhotoKeeper {
    keep(sourceUri: string): Promise<string>;
    discard(uri: string): Promise<void>;
}

export type AddResult =
    | { status: 'added'; entry: CollectionEntry }
    | { status: 'already'; entry: CollectionEntry }
    | { status: 'own' }
    | { status: 'invalid' };

export type Lookup =
    | { status: 'new'; plate: string }
    | { status: 'known'; entry: CollectionEntry }
    | { status: 'own' }
    | { status: 'invalid' };

export interface Progress {
    total: number;
    /** First letters of the collected plates, A to Z. */
    letters: Record<string, boolean>;
    lettersFound: number;
    /** Temporary plates (WW-123-AA). */
    temporary: number;
    /** Distinct départements noted on the collected plates. */
    departments: string[];
    photos: number;
    notes: number;
}
