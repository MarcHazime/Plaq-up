import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../services/api';
import { badgeInfo } from './catalog';
import { localBadges } from './adapters';
import type { LocalEvent } from './local';

const ASKED_KEY = 'badges.visibilityAsked.v1';

/** One message for the badges just unlocked, nothing else: no notification. */
export function announce(ids: string[]) {
    const titles = ids.map(id => badgeInfo(id)?.title).filter(Boolean) as string[];
    if (titles.length === 0) return;
    Alert.alert(titles.length === 1 ? 'Nouveau haut fait' : 'Nouveaux hauts faits', titles.join('\n'));
}

/** Call after the collection changed. Never throws: a badge must not break the action that earned it. */
export async function checkBadges() {
    try {
        announce(await localBadges.check());
    } catch {
        // ignore
    }
}

/** Call after something happened once (deadline added, spot saved...). */
export async function recordBadge(event: LocalEvent) {
    try {
        announce(await localBadges.record(event));
    } catch {
        // ignore
    }
}

/**
 * Asks the server for the public badges (it records the new ones), announces them, and the first time
 * proposes to show them to the people who find the user.
 */
export async function syncPublicBadges(userId: string) {
    try {
        const mine = await api.getMyBadges(userId);
        if (mine.newlyEarned.length === 0) return;
        announce(mine.newlyEarned);
        if (mine.show || (await AsyncStorage.getItem(ASKED_KEY))) return;
        await AsyncStorage.setItem(ASKED_KEY, '1');
        const earned = mine.badges.filter(b => b.earnedAt).map(b => b.id);
        Alert.alert(
            'Afficher vos hauts faits ?',
            'Les personnes qui trouvent votre plaque ou discutent avec vous pourront voir jusqu\'à trois hauts faits de votre choix. Seuls ceux qui concernent votre usage de Plaq\'Up sont concernés, jamais votre collection. Vous pouvez changer ce réglage dans Profil.',
            [
                { text: 'Non merci', style: 'cancel' },
                { text: 'Afficher', onPress: () => { api.updateBadgeSettings(userId, { show: true, displayed: earned.slice(0, 3) }).catch(() => undefined); } },
            ]
        );
    } catch {
        // offline: next time
    }
}
