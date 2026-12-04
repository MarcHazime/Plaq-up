import type { CollectionEntry, CollectionStore, PhotoKeeper } from './types';

export class MemoryCollectionStore implements CollectionStore {
    private data: CollectionEntry[] = [];
    async load() {
        return this.data.map(e => ({ ...e }));
    }
    async save(entries: CollectionEntry[]) {
        this.data = entries.map(e => ({ ...e }));
    }
}

/** Remembers which photos are kept instead of touching the file system. */
export class FakePhotoKeeper implements PhotoKeeper {
    kept = new Set<string>();
    private next = 1;
    async keep(sourceUri: string) {
        const uri = `kept-${this.next++}:${sourceUri}`;
        this.kept.add(uri);
        return uri;
    }
    async discard(uri: string) {
        this.kept.delete(uri);
    }
}
