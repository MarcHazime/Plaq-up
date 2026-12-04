import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { createCollection } from './collection';
import type { CollectionEntry, CollectionStore, PhotoKeeper } from './types';

const KEY = 'collection.entries.v1';

const asyncStorageStore: CollectionStore = {
    async load() {
        try {
            const raw = await AsyncStorage.getItem(KEY);
            return raw ? (JSON.parse(raw) as CollectionEntry[]) : [];
        } catch {
            return [];
        }
    },
    async save(entries) {
        await AsyncStorage.setItem(KEY, JSON.stringify(entries));
    },
};

const filePhotos: PhotoKeeper = {
    async keep(sourceUri) {
        const dir = new Directory(Paths.document, 'collection');
        dir.create({ idempotent: true, intermediates: true });
        const dest = new File(dir, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`);
        new File(sourceUri).copy(dest);
        return dest.uri;
    },
    async discard(uri) {
        try {
            const file = new File(uri);
            if (file.exists) file.delete();
        } catch {
            // already gone
        }
    },
};

/** The user's own plates, set by the signed-in screens so the collection never keeps them. */
let ownPlates: string[] = [];
export const setOwnPlates = (plates: string[]) => {
    ownPlates = plates;
};

export const collection = createCollection({ store: asyncStorageStore, photos: filePhotos, ownPlates: () => ownPlates });
