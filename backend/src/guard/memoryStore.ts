import type { SettingsStore } from './types';

export class MemorySettingsStore implements SettingsStore {
    values = new Map<string, string>();
    async get(key: string) {
        return this.values.get(key) ?? null;
    }
    async set(key: string, value: string) {
        this.values.set(key, value);
    }
}
