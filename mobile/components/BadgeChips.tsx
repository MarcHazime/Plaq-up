import { View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/theme';
import { badgeInfo } from '../badges/catalog';

/** Up to three public badges the owner chose to show. Touch to read what they mean. */
export default function BadgeChips({ ids, owner }: { ids: string[] | undefined; owner?: string }) {
    const infos = (ids ?? []).map(badgeInfo).filter((b): b is NonNullable<typeof b> => !!b).slice(0, 3);
    if (infos.length === 0) return null;

    const detail = () =>
        Alert.alert(owner ? `Hauts faits de ${owner}` : 'Hauts faits', infos.map(b => `${b.title} : ${b.description}`).join('\n\n'));

    return (
        <TouchableOpacity style={styles.row} onPress={detail} accessibilityLabel="Voir les hauts faits">
            {infos.map(b => (
                <View key={b.id} style={styles.chip}>
                    <Ionicons name={b.icon as any} size={12} color={COLORS.primary} />
                    <Text style={styles.text}>{b.title}</Text>
                </View>
            ))}
        </TouchableOpacity>
    );
}

const styles = StyleSheet.create({
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
    chip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FFF7ED', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
    text: { fontSize: 11, color: COLORS.text, fontWeight: '600' },
});
