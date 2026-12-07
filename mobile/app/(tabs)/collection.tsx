import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, Modal, TextInput, Image, Share } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCallback, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { COLORS, SPACING, RADIUS, SHADOWS } from '../../constants/theme';
import { useAuth } from '../../context/auth';
import { api } from '../../services/api';
import { checkBadges, recordBadge } from '../../badges/announce';
import { localBadges } from '../../badges/adapters';
import { PRIVATE_BADGES } from '../../badges/catalog';
import { INSTALL_URL } from '../../constants/legal';
import { collection } from '../../collection/adapters';
import { refreshOwnPlates } from '../../collection/own';
import { sinceLabel } from '../../collection/collection';
import { NOTE_MAX } from '../../collection/types';
import type { CollectionEntry, Progress } from '../../collection/types';
import { parseDepartment, DEPARTMENT_TOTAL } from '../../collection/department';

const EMPTY: Progress = { total: 0, letters: {}, lettersFound: 0, temporary: 0, departments: [], photos: 0, notes: 0 };

export default function Collection() {
    const { user } = useAuth();
    const router = useRouter();
    const [entries, setEntries] = useState<CollectionEntry[]>([]);
    const [progress, setProgress] = useState<Progress>(EMPTY);
    const [selected, setSelected] = useState<CollectionEntry | null>(null);
    const [note, setNote] = useState('');
    const [department, setDepartment] = useState('');
    const [unlocked, setUnlocked] = useState(0);

    const refresh = useCallback(async () => {
        if (user) await refreshOwnPlates(user.id, user.plate);
        const list = await collection.list();
        setEntries(list);
        setProgress(await collection.progress());
        setSelected(current => (current ? list.find(e => e.id === current.id) ?? null : null));
        await checkBadges();
        setUnlocked((await localBadges.list()).filter(b => b.unlockedAt).length);
    }, [user]);

    useFocusEffect(useCallback(() => { refresh(); }, [refresh]));

    const open = (entry: CollectionEntry) => {
        setNote(entry.note);
        setDepartment(entry.department ?? '');
        setSelected(entry);
    };

    const pickPhoto = async (source: 'camera' | 'library') => {
        if (!selected) return;
        const permission = source === 'camera'
            ? await ImagePicker.requestCameraPermissionsAsync()
            : await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
            return Alert.alert('Autorisation', "Autorisez l'accès dans les réglages du téléphone pour ajouter une photo.");
        }
        const options = { mediaTypes: ['images'] as ImagePicker.MediaType[], quality: 0.6, allowsEditing: false };
        const result = source === 'camera'
            ? await ImagePicker.launchCameraAsync(options)
            : await ImagePicker.launchImageLibraryAsync(options);
        if (result.canceled || !result.assets[0]) return;
        await collection.update(selected.id, { photoSource: result.assets[0].uri });
        refresh();
    };

    const addPhoto = () =>
        Alert.alert(
            'Photo du véhicule',
            'Photographiez uniquement le véhicule : pas de personnes, pas d\'intérieur. Ne prenez jamais de photo en conduisant.',
            [
                { text: 'Appareil photo', onPress: () => pickPhoto('camera') },
                { text: 'Galerie', onPress: () => pickPhoto('library') },
                { text: 'Annuler', style: 'cancel' },
            ]
        );

    const saveNote = async () => {
        if (!selected) return;
        await collection.update(selected.id, { note, department: parseDepartment(department) });
        refresh();
    };

    const remove = () => {
        if (!selected) return;
        Alert.alert('Supprimer', `Retirer ${selected.plate} de votre collection ?`, [
            { text: 'Annuler', style: 'cancel' },
            { text: 'Supprimer', style: 'destructive', onPress: async () => { await collection.remove(selected.id); setSelected(null); refresh(); } },
        ]);
    };

    // The bridge to the messaging: write to the driver if the plate has an account, else invite them.
    const contact = async () => {
        if (!selected) return;
        try {
            const info = await api.getVehicleInfo(selected.plate);
            if (info?.registeredUser) {
                setSelected(null);
                return router.push(`/chat/${info.registeredUser.id}?relatedPlate=${selected.plate}`);
            }
        } catch {
            return Alert.alert('Connexion', 'Impossible de vérifier la plaque pour le moment. Réessayez plus tard.');
        }
        const shared = await Share.share({
            message: `Je voulais te contacter au sujet de ta voiture (${selected.plate}). Installe Plaq'Up pour recevoir mon message : ${INSTALL_URL}`,
        });
        if (shared.action === Share.sharedAction) recordBadge('invite_shared');
    };

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                <TouchableOpacity style={styles.card} onPress={() => router.push('/badges')}>
                    <View style={styles.badgesRow}>
                        <Ionicons name="trophy" size={22} color={COLORS.primary} />
                        <Text style={[styles.cardTitle, { flex: 1 }]}>Hauts faits : {unlocked} / {PRIVATE_BADGES.length}</Text>
                        <Ionicons name="chevron-forward" size={20} color={COLORS.textSecondary} />
                    </View>
                </TouchableOpacity>

                <View style={styles.card}>
                    <Text style={styles.cardTitle}>{progress.total} plaque{progress.total > 1 ? 's' : ''} croisée{progress.total > 1 ? 's' : ''}</Text>
                    <Text style={styles.muted}>Alphabet : {progress.lettersFound} / 26 premières lettres{progress.temporary > 0 ? ` · ${progress.temporary} plaque${progress.temporary > 1 ? 's' : ''} provisoire${progress.temporary > 1 ? 's' : ''}` : ''}</Text>
                    <Text style={styles.muted}>Départements : {progress.departments.length} / {DEPARTMENT_TOTAL}</Text>
                    <View style={styles.letters}>
                        {Object.keys(progress.letters).map(l => (
                            <View key={l} style={[styles.letter, progress.letters[l] && styles.letterOn]}>
                                <Text style={[styles.letterText, progress.letters[l] && styles.letterTextOn]}>{l}</Text>
                            </View>
                        ))}
                    </View>
                    <Text style={styles.hint}>Collection à usage strictement personnel : elle reste sur votre téléphone, sans position, et le conducteur n'est jamais prévenu.</Text>
                </View>

                {entries.length === 0 ? (
                    <View style={styles.card}>
                        <Text style={styles.muted}>
                            Scannez une plaque avec l'appareil photo dans l'onglet Recherche, puis touchez « Ajouter à ma collection ». Une plaque ne peut être ajoutée qu'en la scannant.
                        </Text>
                    </View>
                ) : (
                    entries.map(e => (
                        <TouchableOpacity key={e.id} style={styles.entry} onPress={() => open(e)}>
                            {e.photoUri ? (
                                <Image source={{ uri: e.photoUri }} style={styles.thumb} />
                            ) : (
                                <View style={[styles.thumb, styles.thumbEmpty]}>
                                    <Ionicons name="car-sport" size={26} color={COLORS.textSecondary} />
                                </View>
                            )}
                            <View style={{ flex: 1 }}>
                                <Text style={styles.plate}>{e.plate}{e.department ? ` · ${e.department}` : ''}</Text>
                                <Text style={styles.muted}>Depuis le {sinceLabel(e.firstSeenAt)}</Text>
                                {e.note ? <Text style={styles.noteText} numberOfLines={2}>{e.note}</Text> : null}
                            </View>
                        </TouchableOpacity>
                    ))
                )}
            </ScrollView>

            <Modal visible={!!selected} animationType="slide" transparent onRequestClose={() => setSelected(null)}>
                <View style={styles.modalBackdrop}>
                    <ScrollView style={styles.modal} keyboardShouldPersistTaps="handled">
                        {selected && (
                            <>
                                <Text style={styles.plateBig}>{selected.plate}</Text>
                                <Text style={styles.muted}>Dans votre collection depuis le {sinceLabel(selected.firstSeenAt)}</Text>

                                {selected.photoUri ? <Image source={{ uri: selected.photoUri }} style={styles.photo} /> : null}
                                <View style={styles.row}>
                                    <TouchableOpacity style={styles.secondaryButton} onPress={addPhoto}>
                                        <Text style={styles.secondaryButtonText}>{selected.photoUri ? 'Changer la photo' : 'Ajouter une photo'}</Text>
                                    </TouchableOpacity>
                                    {selected.photoUri ? (
                                        <TouchableOpacity style={styles.secondaryButton} onPress={async () => { await collection.update(selected.id, { photoSource: null }); refresh(); }}>
                                            <Text style={styles.secondaryButtonText}>Retirer la photo</Text>
                                        </TouchableOpacity>
                                    ) : null}
                                </View>

                                <Text style={styles.label}>Département (facultatif)</Text>
                                <TextInput
                                    style={[styles.input, { flex: 0, width: 120 }]}
                                    value={department}
                                    onChangeText={t => setDepartment(t.toUpperCase().slice(0, 3))}
                                    onBlur={saveNote}
                                    placeholder="Ex. 75"
                                    placeholderTextColor={COLORS.textSecondary}
                                    autoCapitalize="characters"
                                />
                                <Text style={styles.hint}>Le numéro sur la bande bleue à droite de la plaque.</Text>

                                <Text style={styles.label}>Pourquoi cette plaque ? ({note.length}/{NOTE_MAX})</Text>
                                <TextInput
                                    style={[styles.input, { height: 80, paddingTop: 12, textAlignVertical: 'top' }]}
                                    value={note}
                                    onChangeText={setNote}
                                    onBlur={saveNote}
                                    multiline
                                    maxLength={NOTE_MAX}
                                    placeholder="Ex. Vue au marché, belle voiture"
                                    placeholderTextColor={COLORS.textSecondary}
                                />

                                <TouchableOpacity style={styles.primaryButton} onPress={contact}>
                                    <Text style={styles.primaryButtonText}>Contacter ce conducteur</Text>
                                </TouchableOpacity>

                                <View style={styles.row}>
                                    <TouchableOpacity style={styles.secondaryButton} onPress={async () => { await saveNote(); setSelected(null); }}>
                                        <Text style={styles.secondaryButtonText}>Fermer</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity style={styles.secondaryButton} onPress={remove}>
                                        <Text style={[styles.secondaryButtonText, { color: COLORS.error }]}>Supprimer</Text>
                                    </TouchableOpacity>
                                </View>
                            </>
                        )}
                    </ScrollView>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.background },
    content: { padding: SPACING.m, gap: SPACING.m },
    card: { backgroundColor: COLORS.surface, borderRadius: RADIUS.m, padding: SPACING.m, gap: SPACING.s, ...SHADOWS.small },
    cardTitle: { fontSize: 17, fontWeight: 'bold', color: COLORS.text },
    muted: { color: COLORS.textSecondary, fontSize: 14 },
    badgesRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.s },
    hint: { color: COLORS.textSecondary, fontSize: 12 },
    letters: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
    letter: { width: 24, height: 24, borderRadius: 6, backgroundColor: COLORS.background, alignItems: 'center', justifyContent: 'center' },
    letterOn: { backgroundColor: COLORS.primary },
    letterText: { fontSize: 12, color: COLORS.textSecondary },
    letterTextOn: { color: COLORS.surface, fontWeight: 'bold' },
    entry: { flexDirection: 'row', gap: SPACING.m, alignItems: 'center', backgroundColor: COLORS.surface, borderRadius: RADIUS.m, padding: SPACING.m, ...SHADOWS.small },
    thumb: { width: 64, height: 64, borderRadius: RADIUS.s },
    thumbEmpty: { backgroundColor: COLORS.background, alignItems: 'center', justifyContent: 'center' },
    plate: { fontSize: 18, fontWeight: 'bold', color: COLORS.text },
    noteText: { color: COLORS.text, fontSize: 13, marginTop: 2 },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.s, marginVertical: SPACING.s },
    primaryButton: { backgroundColor: COLORS.primary, borderRadius: RADIUS.m, paddingHorizontal: SPACING.m, paddingVertical: 14, alignItems: 'center', marginTop: SPACING.m },
    primaryButtonText: { color: COLORS.surface, fontWeight: 'bold' },
    secondaryButton: { borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.m, paddingHorizontal: SPACING.m, paddingVertical: 12, alignSelf: 'flex-start' },
    secondaryButtonText: { color: COLORS.text, fontWeight: '600' },
    modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
    modal: { backgroundColor: COLORS.surface, borderTopLeftRadius: RADIUS.l, borderTopRightRadius: RADIUS.l, padding: SPACING.l, maxHeight: '90%' },
    plateBig: { fontSize: 24, fontWeight: 'bold', color: COLORS.text },
    photo: { width: '100%', height: 200, borderRadius: RADIUS.m, marginTop: SPACING.m, backgroundColor: COLORS.background },
    label: { marginTop: SPACING.m, marginBottom: SPACING.xs, color: COLORS.textSecondary, fontSize: 13, fontWeight: '600' },
    input: { flex: 1, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, borderRadius: RADIUS.m, paddingHorizontal: SPACING.m, height: 48, fontSize: 16, color: COLORS.text },
});
