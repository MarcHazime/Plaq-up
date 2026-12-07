import type { LocalState, LocalStateStore } from './local';

export class MemoryLocalStateStore implements LocalStateStore {
    private state: LocalState = { unlocked: {}, counters: {} };
    async load() {
        return { unlocked: { ...this.state.unlocked }, counters: { ...this.state.counters } };
    }
    async save(state: LocalState) {
        this.state = { unlocked: { ...state.unlocked }, counters: { ...state.counters } };
    }
}
