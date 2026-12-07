import { View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView, ActivityIndicator, Platform, Modal, Image, Share, Alert } from 'react-native';
import { INSTALL_URL } from '../../constants/legal';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useState, useEffect } from 'react';
import { Ionicons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { useRouter } from 'expo-router';
import { COLORS, SPACING, RADIUS, SHADOWS } from '../../constants/theme';
import { api } from '../../services/api';
import Scanner from '../../components/Scanner';
import { LinearGradient } from 'expo-linear-gradient';

import { formatPlate } from '../../utils/formatting';
import { useAuth } from '../../context/auth';
import BadgeChips from '../../components/BadgeChips';
import { checkBadges, recordBadge } from '../../badges/announce';
import { collection } from '../../collection/adapters';
import { refreshOwnPlates } from '../../collection/own';
import { sinceLabel } from '../../collection/collection';
import type { Lookup } from '../../collection/types';

export default function Search() {
    // Search screen component
    const [plate, setPlate] = useState('');
    const [resultPlate, setResultPlate] = useState(''); // Separate state for displayed result
    const [vehicle, setVehicle] = useState<any>(null); // Renamed from result
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null); // Changed type to allow null
    const [notRegistered, setNotRegistered] = useState<string | null>(null); // plate searched without an account
    const router = useRouter();
    const { user } = useAuth();
    const [collected, setCollected] = useState<Lookup>({ status: 'invalid' });
    // The plate read by the camera: only it can be added to the collection, as long as the field still shows it.
    const [scanned, setScanned] = useState<string | null>(null);

    const [recentSearches, setRecentSearches] = useState<string[]>([]);
    const [showScanner, setShowScanner] = useState(false);

    useEffect(() => {
        loadRecentSearches();
    }, []);

    useEffect(() => {
        if (user) refreshOwnPlates(user.id, user.plate);
    }, [user]);

    // Tells whether the plate typed or scanned is already in the user's collection.
    useEffect(() => {
        let cancelled = false;
        collection.lookup(plate).then(found => { if (!cancelled) setCollected(found); });
        return () => { cancelled = true; };
    }, [plate]);

    const addToCollection = async () => {
        if (!scanned || scanned !== plate) return;
        const result = await collection.add(scanned);
        if (result.status === 'added' || result.status === 'already') {
            setCollected({ status: 'known', entry: result.entry });
            if (result.status === 'added') checkBadges();
        }
    };

    const loadRecentSearches = async () => {
        if (Platform.OS !== 'web') {
            const saved = await SecureStore.getItemAsync('recent_searches');
            if (saved) {
                setRecentSearches(JSON.parse(saved));
            }
        }
    };

    const saveRecentSearch = async (plate: string) => {
        if (Platform.OS === 'web') return;

        const newRecent = [plate, ...recentSearches.filter(p => p !== plate)].slice(0, 5);
        setRecentSearches(newRecent);
        await SecureStore.setItemAsync('recent_searches', JSON.stringify(newRecent));
    };

    const handleSearch = async () => {
        if (!plate.trim()) return;

        setLoading(true);
        setError(null);
        setNotRegistered(null);
        setVehicle(null);
        try {
            // Use getVehicleInfo instead of searchUser
            const data = await api.getVehicleInfo(plate);
            if (data) {
                setVehicle(data);
                setResultPlate(plate); // Lock the displayed plate
                saveRecentSearch(plate);
            } else {
                setNotRegistered(plate);
            }
        } catch (err: any) {
            setError(err.message || 'Échec de la récupération des infos');
        } finally {
            setLoading(false);
        }
    };

    const handleScan = (scannedPlate: string) => {
        setShowScanner(false);
        setPlate(formatPlate(scannedPlate));
        setScanned(formatPlate(scannedPlate));
        collection.lookup(scannedPlate).then(found => {
            if (found.status === 'known') {
                Alert.alert('Déjà dans votre collection', `Cette plaque est dans votre collection depuis le ${sinceLabel(found.entry.firstSeenAt)}.`);
            }
        });
        // Optional: auto-trigger search
        // handleSearch(); 
    };

    return (
        <View style={styles.container}>
            <LinearGradient
                colors={COLORS.primaryGradient as any}
                style={styles.headerBackground}
            />
            <SafeAreaView style={styles.safeArea}>
                <ScrollView contentContainerStyle={styles.content}>
                    <View style={styles.header}>
                        <Image
                            source={require('../../assets/images/logo.png')}
                            style={styles.headerLogo}
                            resizeMode="contain"
                        />
                        <Text style={styles.title}>Plaq'Up</Text>
                    </View>

                    <View style={styles.searchContainer}>
                        <View style={styles.inputWrapper}>
                            <Ionicons name="search" size={20} color={COLORS.textSecondary} style={styles.searchIcon} />
                            <TextInput
                                style={styles.input}
                                placeholder="Plaque (ex: AA-123-BB)"
                                placeholderTextColor={COLORS.textSecondary}
                                value={plate}
                                onChangeText={(text) => setPlate(formatPlate(text))}
                                autoCapitalize="characters"
                                onSubmitEditing={handleSearch}
                            />
                            <TouchableOpacity onPress={() => setShowScanner(true)} style={styles.scanButton}>
                                <Ionicons name="camera" size={24} color={COLORS.primary} />
                            </TouchableOpacity>
                        </View>

                        <TouchableOpacity onPress={handleSearch} disabled={loading}>
                            <LinearGradient
                                colors={COLORS.primaryGradient as any}
                                style={styles.searchButton}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                            >
                                {loading ? (
                                    <ActivityIndicator color={COLORS.surface} />
                                ) : (
                                    <Ionicons name="arrow-forward" size={24} color={COLORS.surface} />
                                )}
                            </LinearGradient>
                        </TouchableOpacity>
                    </View>

                    {collected.status === 'new' && scanned === plate ? (
                        <TouchableOpacity style={styles.collectCard} onPress={addToCollection}>
                            <Ionicons name="albums" size={22} color={COLORS.primary} />
                            <Text style={styles.collectText}>Ajouter à ma collection</Text>
                        </TouchableOpacity>
                    ) : null}
                    {collected.status === 'known' ? (
                        <TouchableOpacity style={styles.collectCard} onPress={() => router.push('/(tabs)/collection')}>
                            <Ionicons name="checkmark-circle" size={22} color={COLORS.success} />
                            <Text style={styles.collectText}>Déjà dans votre collection depuis le {sinceLabel(collected.entry.firstSeenAt)}</Text>
                        </TouchableOpacity>
                    ) : null}

                    {notRegistered ? (
                        <View style={styles.errorContainer}>
                            <Ionicons name="information-circle" size={24} color={COLORS.primary} />
                            <View style={{ flex: 1 }}>
                                <Text style={{ color: COLORS.text, fontWeight: 'bold' }}>Ce conducteur n'est pas encore sur Plaq'Up</Text>
                                <Text style={{ color: COLORS.textSecondary, marginTop: 4 }}>
                                    Invitez-le à installer l'application : il pourra alors recevoir votre message.
                                </Text>
                                <TouchableOpacity
                                    style={{ marginTop: 8, alignSelf: 'flex-start', backgroundColor: COLORS.primary, borderRadius: RADIUS.m, paddingHorizontal: 16, paddingVertical: 10 }}
                                    onPress={async () => {
                                        const shared = await Share.share({
                                            message: `Je voulais te contacter au sujet de ta voiture (${notRegistered}). Installe Plaq'Up pour recevoir mon message : ${INSTALL_URL}`,
                                        });
                                        if (shared.action === Share.sharedAction) recordBadge('invite_shared');
                                    }}
                                >
                                    <Text style={{ color: COLORS.surface, fontWeight: 'bold' }}>Partager le lien d'installation</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    ) : null}

                    {error ? (
                        <View style={styles.errorContainer}>
                            <Ionicons name="alert-circle" size={24} color={COLORS.error} />
                            <Text style={styles.errorText}>{error}</Text>
                        </View>
                    ) : null}

                    {vehicle ? (
                        vehicle.registeredUser ? (
                            <View style={styles.resultCard}>
                                <View style={styles.plateContainer}>
                                    <View style={styles.plateIcon}>
                                        <Ionicons name="car-sport" size={24} color={COLORS.primary} />
                                    </View>
                                    <View>
                                        <Text style={styles.plateLabel}>Immatriculation</Text>
                                        <Text style={styles.plateText}>{vehicle.data?.immatriculation || resultPlate}</Text>
                                    </View>
                                </View>

                                <BadgeChips ids={vehicle.registeredUser.badges} owner={vehicle.data?.immatriculation || resultPlate} />

                                <View style={styles.detailsContainer}>
                                    <View style={styles.detailRow}>
                                        <Text style={styles.detailLabel}>Marque</Text>
                                        <Text style={styles.detailText}>{vehicle.data?.marque || 'N/A'}</Text>
                                    </View>
                                    <View style={styles.detailRow}>
                                        <Text style={styles.detailLabel}>Modèle</Text>
                                        <Text style={styles.detailText}>{vehicle.data?.modele || 'N/A'}</Text>
                                    </View>
                                    <View style={styles.detailRow}>
                                        <Text style={styles.detailLabel}>Carburant</Text>
                                        <Text style={styles.detailText}>{vehicle.data?.energie || 'N/A'}</Text>
                                    </View>
                                    <View style={styles.detailRow}>
                                        <Text style={styles.detailLabel}>Année</Text>
                                        <Text style={styles.detailText}>{vehicle.data?.date_1er_cir ? vehicle.data.date_1er_cir.split('-')[0] : 'N/A'}</Text>
                                    </View>
                                </View>

                                <TouchableOpacity onPress={() => router.push(`/chat/${vehicle.registeredUser.id}?relatedPlate=${vehicle.data?.immatriculation || resultPlate}`)}>
                                    <LinearGradient
                                        colors={COLORS.primaryGradient as any}
                                        style={styles.messageButton}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 0 }}
                                    >
                                        <Ionicons name="chatbubble-ellipses" size={20} color={COLORS.surface} style={styles.buttonIcon} />
                                        <Text style={styles.buttonText}>Envoyer un message</Text>
                                    </LinearGradient>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <View style={styles.notRegisteredContainer}>
                                <Ionicons name="search-outline" size={24} color={COLORS.textSecondary} style={styles.infoIcon} />
                                <Text style={styles.notRegisteredText}>
                                    Aucun utilisateur associé à la plaque {vehicle.data?.immatriculation || resultPlate} n'a été trouvé dans la communauté.
                                </Text>
                            </View>
                        )
                    ) : null}

                    <Modal visible={showScanner} animationType="slide" onRequestClose={() => setShowScanner(false)}>
                        <Scanner onScan={handleScan} onClose={() => setShowScanner(false)} />
                    </Modal>

                </ScrollView>
            </SafeAreaView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    headerBackground: {
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        height: 200,
    },
    safeArea: {
        flex: 1,
    },
    content: {
        padding: SPACING.l,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: SPACING.l,
    },
    headerLogo: {
        width: 40,
        height: 40,
        marginRight: SPACING.s,
    },
    title: {
        fontSize: 24,
        fontWeight: 'bold',
        color: COLORS.surface,
    },
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: SPACING.l,
    },
    inputWrapper: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.surface,
        borderRadius: RADIUS.m,
        paddingHorizontal: SPACING.m,
        marginRight: SPACING.s,
        height: 56,
        ...SHADOWS.medium,
    },
    searchIcon: {
        marginRight: SPACING.s,
    },
    scanButton: {
        padding: SPACING.s,
    },
    input: {
        flex: 1,
        fontSize: 16,
        color: COLORS.text,
        height: '100%',
    },
    searchButton: {
        width: 56,
        height: 56,
        borderRadius: RADIUS.m,
        justifyContent: 'center',
        alignItems: 'center',
        ...SHADOWS.medium,
    },
    loader: {
        marginTop: SPACING.xl,
    },
    errorContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.surface,
        padding: SPACING.m,
        borderRadius: RADIUS.m,
        marginTop: SPACING.m,
        ...SHADOWS.small,
    },
    errorText: {
        color: COLORS.error,
        marginLeft: SPACING.s,
        fontSize: 16,
    },
    collectCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACING.s,
        backgroundColor: COLORS.surface,
        padding: SPACING.m,
        borderRadius: RADIUS.m,
        marginTop: SPACING.m,
        ...SHADOWS.small,
    },
    collectText: {
        flex: 1,
        color: COLORS.text,
        fontWeight: '600',
    },
    resultCard: {
        backgroundColor: COLORS.surface,
        borderRadius: RADIUS.l,
        padding: SPACING.l,
        marginTop: SPACING.m,
        ...SHADOWS.medium,
    },
    plateContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: SPACING.l,
    },
    plateIcon: {
        width: 48,
        height: 48,
        borderRadius: RADIUS.full,
        backgroundColor: '#EEF2FF',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: SPACING.m,
    },
    plateLabel: {
        fontSize: 14,
        color: COLORS.textSecondary,
    },
    plateText: {
        fontSize: 20,
        fontWeight: 'bold',
        color: COLORS.text,
    },
    detailsContainer: {
        marginBottom: SPACING.l,
        backgroundColor: COLORS.background,
        borderRadius: RADIUS.m,
        padding: SPACING.m,
    },
    detailRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: SPACING.s,
    },
    detailLabel: {
        color: COLORS.textSecondary,
        fontSize: 14,
    },
    detailText: {
        color: COLORS.text,
        fontWeight: '600',
        fontSize: 14,
    },
    messageButton: {
        flexDirection: 'row',
        height: 50,
        borderRadius: RADIUS.m,
        justifyContent: 'center',
        alignItems: 'center',
    },
    buttonIcon: {
        marginRight: SPACING.s,
    },
    buttonText: {
        color: COLORS.surface,
        fontSize: 16,
        fontWeight: 'bold',
    },
    notRegisteredContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: SPACING.m,
        backgroundColor: '#F1F5F9',
        borderRadius: RADIUS.m,
    },
    infoIcon: {
        marginRight: SPACING.s,
    },
    notRegisteredText: {
        color: COLORS.textSecondary,
        fontSize: 14,
        flex: 1,
    },
});
