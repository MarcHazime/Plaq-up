import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SPACING, RADIUS, SHADOWS } from '../constants/theme';
import { useAuth } from '../context/auth';
import { api } from '../services/api';
import type { MyBadges } from '../services/api';
import { localBadges } from '../badges/adapters';
import { announce } from '../badges/announce';
import { PRIVATE_BADGES, PUBLIC_BADGES } from '../badges/catalog';
import type { BadgeInfo } from '../badges/catalog';
import type { LocalBadgeView } from '../badges/local';

const MAX_DISPLAYED = 3;

interface Row {
    info: BadgeInfo;
    unlockedAt: string | null;
    progress: { current: number; target: number } | null;
}

const date = (iso: string) => new Date(iso).toLocaleDateString('fr-FR');

export default function Badges() {
    const { user } = useAuth();
    const [local, setLocal] = useState<LocalBadgeView[]>([]);
    const [pub, setPub] = useState<MyBadges | null>(null);
    const [offline, setOffline] = useState(false);

    const refresh = useCallback(async () => {
        setLocal(await localBadges.list());
        if (!user) return;
        try {
            const mine = await api.getMyBadges(user.id);
            announce(mine.newlyEarned);
            setPub(mine);
            setOffline(false);
        } catch {
            setOffline(true);
        }
    }, [user]);

    useFocusEffect(useCallback(() => { refresh(); }, [refresh]));

    const privateRows: Row[] = PRIVATE_BADGES.map(info => {
        const v = local.find(l => l.id === info.id);
        return { info, unlockedAt: v?.unlockedAt ?? null, progress: v?.progress ?? null };
    });
    const publicRows: Row[] = PUBLIC_BADGES.map(info => {
        const v = pub?.badges.find(b => b.id === info.id);
        return { info, unlockedAt: v?.earnedAt ?? null, progress: v?.progress ?? null };
    });

    const toggleDisplayed = async (row: Row) => {
        if (!user || !pub || !row.unlockedAt) return;
        const chosen = pub.displayed.includes(row.info.id)
            ? pub.displayed.filter(id => id !== row.info.id)
            : [...pub.displayed, row.info.id];
        if (chosen.length > MAX_DISPLAYED) {
            return Alert.alert('Trois au maximum', 'Retirez-en un avant d\'en choisir un autre.');
        }
        try {
            await api.updateBadgeSettings(user.id, { displayed: chosen });
            setPub({ ...pub, displayed: chosen });
        } catch (e: any) {
            Alert.alert('Erreur', e.message);
        }
    };

    const renderRow = ({ info, unlockedAt, progress }: Row, onPress?: () => void, chosen?: boolean) => {
        const hidden = info.secret && !unlockedAt;
        return (
            <TouchableOpacity key={info.id} style={[styles.row, !unlockedAt && styles.rowLocked]} disabled={!onPress || !unlockedAt} onPress={onPress}>
                <View style={[styles.icon, unlockedAt ? styles.iconOn : null]}>
                    <Ionicons name={(hidden ? 'help' : info.icon) as any} size={22} color={unlockedAt ? COLORS.surface : COLORS.textSecondary} />
                </View>
                <View style={{ flex: 1 }}>
                    <Text style={styles.title}>{hidden ? '???' : info.title}</Text>
                    <Text style={styles.muted}>{hidden ? 'Haut fait secret' : info.description}</Text>
                    {unlockedAt ? (
                        <Text style={styles.done}>Obtenu le {date(unlockedAt)}</Text>
                    ) : progress ? (
                        <>
                            <View style={styles.bar}><View style={[styles.barFill, { width: `${(progress.current / progress.target) * 100}%` }]} /></View>
                            <Text style={styles.muted}>{progress.current} / {progress.target}</Text>
                        </>
                    ) : null}
                </View>
                {onPress && unlockedAt ? (
                    <Ionicons name={chosen ? 'eye' : 'eye-off-outline'} size={22} color={chosen ? COLORS.primary : COLORS.textSecondary} />
                ) : null}
            </TouchableOpacity>
        );
    };

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <ScrollView contentContainerStyle={styles.content}>
                <Text style={styles.section}>Visibles par les autres</Text>
                <Text style={styles.hint}>
                    {pub?.show
                        ? `Choisissez jusqu'à ${MAX_DISPLAYED} hauts faits (œil) : ils s'affichent sous votre pseudo, pour les personnes qui trouvent votre plaque ou discutent avec vous.`
                        : 'Personne ne les voit pour l\'instant. Activez « Afficher mes hauts faits aux autres » dans Profil pour en montrer jusqu\'à trois.'}
                </Text>
                {offline && !pub ? <Text style={styles.hint}>Connexion impossible : ces hauts faits sont vérifiés par le serveur.</Text> : null}
                {publicRows.map(r => renderRow(r, pub?.show ? () => toggleDisplayed(r) : undefined, pub?.displayed.includes(r.info.id)))}

                <Text style={[styles.section, { marginTop: SPACING.l }]}>Privés</Text>
                <Text style={styles.hint}>Calculés sur votre téléphone, jamais visibles par les autres. Une fois obtenus, ils restent acquis.</Text>
                {privateRows.map(r => renderRow(r))}
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.background },
    content: { padding: SPACING.m, gap: SPACING.s },
    section: { fontSize: 20, fontWeight: 'bold', color: COLORS.text },
    hint: { color: COLORS.textSecondary, fontSize: 13, marginBottom: SPACING.s },
    row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.m, backgroundColor: COLORS.surface, borderRadius: RADIUS.m, padding: SPACING.m, ...SHADOWS.small },
    rowLocked: { opacity: 0.7 },
    icon: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.background, alignItems: 'center', justifyContent: 'center' },
    iconOn: { backgroundColor: COLORS.primary },
    title: { fontSize: 16, fontWeight: 'bold', color: COLORS.text },
    muted: { color: COLORS.textSecondary, fontSize: 13 },
    done: { color: COLORS.success, fontSize: 12, marginTop: 2 },
    bar: { height: 6, borderRadius: 3, backgroundColor: COLORS.background, marginTop: 6, overflow: 'hidden' },
    barFill: { height: 6, backgroundColor: COLORS.primary },
});
