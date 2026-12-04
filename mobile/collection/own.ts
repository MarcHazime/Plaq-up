import { api } from '../services/api';
import { setOwnPlates } from './adapters';

/** Tells the collection which plates are the user's own, so it never keeps them. Offline: keeps the last known list. */
export async function refreshOwnPlates(userId: string, fallback?: string) {
    try {
        const vehicles = await api.getVehicles(userId);
        setOwnPlates(vehicles.map((v: { plate: string }) => v.plate));
    } catch {
        if (fallback) setOwnPlates([fallback]);
    }
}
