import AsyncStorage from '@react-native-async-storage/async-storage';
import { createLocalBadges, factsFromProgress } from './local';
import type { LocalState, LocalStateStore } from './local';
import { collection } from '../collection/adapters';

const KEY = 'badges.local.v1';

const asyncStorageState: LocalStateStore = {
    async load() {
        try {
            const raw = await AsyncStorage.getItem(KEY);
            return raw ? (JSON.parse(raw) as LocalState) : { unlocked: {}, counters: {} };
        } catch {
            return { unlocked: {}, counters: {} };
        }
    },
    async save(state) {
        await AsyncStorage.setItem(KEY, JSON.stringify(state));
    },
};

export const localBadges = createLocalBadges({
    store: asyncStorageState,
    facts: async () => factsFromProgress(await collection.progress()),
});
