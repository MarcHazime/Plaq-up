import BadgeChips from '../../components/BadgeChips';
import { View, Text, TextInput, TouchableOpacity, FlatList, StyleSheet, KeyboardAvoidingView, Platform, Image, ActivityIndicator, Alert, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState, useRef } from 'react';
import { socket } from '../../services/socket';
import { useChatThread } from '../../hooks/useChatThread';
import { api } from '../../services/api';
import { COLORS, SPACING, RADIUS, SHADOWS } from '../../constants/theme';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/auth';
import * as ImagePicker from 'expo-image-picker';
import ImageViewing from 'react-native-image-viewing';

export default function Chat() {
    const params = useLocalSearchParams<{ id: string; relatedPlate?: string }>();
    const id = params.id;
    const relatedPlate = params.relatedPlate;

    const { user } = useAuth();
    const [input, setInput] = useState('');
    const [uploading, setUploading] = useState(false);
    const flatListRef = useRef<FlatList>(null);
    const router = useRouter();

    const { messages, partnerName: partnerPlate, partnerBadges, isBlockedByMe, isBlockedByPartner, setIsBlockedByMe, reload: loadHistory, addPending } = useChatThread({
        userId: user?.id,
        partnerId: id,
        relatedPlate,
        onChanged: animated => setTimeout(() => flatListRef.current?.scrollToEnd({ animated }), 100),
    });

    // Image Zoom State
    const [isImageViewVisible, setIsImageViewVisible] = useState(false);
    const [currentImageIndex, setCurrentImageIndex] = useState(0);
    const [imageUrls, setImageUrls] = useState<{ uri: string }[]>([]);

    const handleOptions = () => {
        Alert.alert(
            "Options",
            `Action pour ${partnerPlate}`,
            [
                {
                    text: isBlockedByMe ? "Débloquer" : "Bloquer",
                    onPress: isBlockedByMe ? handleUnblock : handleBlock,
                    style: isBlockedByMe ? 'default' : 'destructive'
                },
                {
                    text: "Supprimer la conversation",
                    onPress: handleDeleteConversation,
                    style: 'destructive'
                },
                { text: "Annuler", style: "cancel" }
            ]
        );
    };

    // Image links last an hour. If one fails (conversation left open), fetch the history again for fresh ones.
    const lastRefresh = useRef(0);
    const refreshExpiredImages = () => {
        if (Date.now() - lastRefresh.current < 30000) return;
        lastRefresh.current = Date.now();
        loadHistory();
    };

    // Long-press on a message received from the partner.
    const confirmReport = (messageId: string) => {
        const send = async (reason: 'harassment' | 'spam' | 'other') => {
            try {
                await api.reportMessage(messageId, reason);
                Alert.alert('Merci', "Votre signalement a été envoyé. Nous l'examinerons.");
            } catch (error: any) {
                Alert.alert('Erreur', error.message);
            }
        };
        Alert.alert('Signaler ce message', 'Pour quelle raison ?', [
            { text: 'Harcèlement, insultes', onPress: () => send('harassment') },
            { text: 'Spam, publicité', onPress: () => send('spam') },
            { text: 'Autre', onPress: () => send('other') },
        ], { cancelable: true });
    };

    const handleBlock = async () => {
        if (!user || !id) return;
        try {
            await api.blockUser(user.id, id);
            setIsBlockedByMe(true);
            Alert.alert("Succès", `L'utilisateur a été bloqué.`);
        } catch (error) {
            Alert.alert("Erreur", "Impossible de bloquer l'utilisateur.");
        }
    };

    const handleUnblock = async () => {
        if (!user || !id) return;
        try {
            await api.unblockUser(user.id, id);
            setIsBlockedByMe(false);
            Alert.alert("Succès", `L'utilisateur a été débloqué.`);
        } catch (error) {
            Alert.alert("Erreur", "Impossible de débloquer l'utilisateur.");
        }
    };

    const handleDeleteConversation = async () => {
        if (!user || !id) return;
        Alert.alert(
            "Confirmation",
            "Voulez-vous vraiment supprimer cette conversation pour vous ?",
            [
                { text: "Annuler", style: "cancel" },
                {
                    text: "Supprimer",
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await api.deleteConversation(user.id, id);
                            router.back();
                        } catch (error) {
                            Alert.alert("Erreur", "Impossible de supprimer la conversation.");
                        }
                    }
                }
            ]
        );
    };

    const sendMessage = (content: string, image?: { id: string; previewUrl: string | null }) => {
        if ((!content.trim() && !image) || !user || !id) return;
        if (isBlockedByMe) {
            Alert.alert("Action impossible", "Vous avez bloqué cet utilisateur. Débloquez-le pour répondre.");
            return;
        }

        const tempId = Date.now().toString();
        const message = {
            senderId: user.id,
            receiverId: id,
            content: content,
            imageId: image?.id,
            imageUrl: image?.previewUrl, // shown while sending; the server's saved copy replaces it
            tempId,
            relatedPlate, // Add context
            createdAt: new Date().toISOString()
        };

        addPending(message);

        socket.emit('send_message', message);
        setInput('');
    };

    const pickImage = async () => {
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true,
            aspect: [4, 3],
            quality: 0.8,
        });

        if (!result.canceled) {
            uploadImage(result.assets[0].uri);
        }
    };

    const uploadImage = async (uri: string) => {
        if (!user || !id) return;
        setUploading(true);
        try {
            const formData = new FormData();
            formData.append('image', {
                uri,
                name: 'photo.jpg',
                type: 'image/jpeg',
            } as any);

            const response = await api.uploadImage(formData);
            sendMessage('', { id: response.imageId, previewUrl: response.imageUrl });
        } catch (error: any) {
            console.error('Upload failed:', error);
            Alert.alert('Image non envoyée', error?.message || 'Échec de l\'envoi de l\'image');
        } finally {
            setUploading(false);
        }
    };

    const isBlocked = isBlockedByMe || isBlockedByPartner;

    const openImage = (imageUrl: string) => {
        setImageUrls([{ uri: imageUrl }]);
        setIsImageViewVisible(true);
    };

    return (
        <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                    <Ionicons name="arrow-back" size={24} color={COLORS.text} />
                </TouchableOpacity>
                <View style={{ flex: 1 }}>
                    <Text style={styles.headerTitle}>
                        {relatedPlate ? `Concernant ${relatedPlate}` : 'Discussion'}
                    </Text>
                    <Text style={styles.headerSubtitle}>
                        {partnerPlate ? `avec ${partnerPlate}` : 'En ligne'}
                    </Text>
                    <BadgeChips ids={partnerBadges} owner={partnerPlate} />
                </View>
                <TouchableOpacity onPress={handleOptions} style={{ padding: 8 }}>
                    <Ionicons name="ellipsis-vertical" size={24} color={COLORS.text} />
                </TouchableOpacity>
            </View>

            {isBlockedByMe && (
                <View style={{ backgroundColor: '#FEF2F2', padding: 8, alignItems: 'center' }}>
                    <Text style={{ color: COLORS.error, fontSize: 12 }}>Vous avez bloqué cet utilisateur</Text>
                </View>
            )}

            {isBlockedByPartner && (
                <View style={{ backgroundColor: '#FEF2F2', padding: 8, alignItems: 'center' }}>
                    <Text style={{ color: COLORS.error, fontSize: 12 }}>Cet utilisateur vous a bloqué</Text>
                </View>
            )}

            <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
            >
                <FlatList
                    ref={flatListRef}
                    data={messages}
                    keyExtractor={(item, index) => item.id || index.toString()}
                    contentContainerStyle={styles.listContent}
                    renderItem={({ item, index }) => {
                        const isMe = item.senderId === user?.id;
                        const imageUrl = item.imageUrl ? api.getUploadUrl(item.imageUrl) : null;

                        // Date Separator Logic
                        const currentDate = new Date(item.createdAt);
                        const prevMessage = messages[index - 1];
                        const prevDate = prevMessage ? new Date(prevMessage.createdAt) : null;

                        const showDateHeader = !prevDate ||
                            currentDate.getDate() !== prevDate.getDate() ||
                            currentDate.getMonth() !== prevDate.getMonth() ||
                            currentDate.getFullYear() !== prevDate.getFullYear();

                        const dateHeaderFormat = (date: Date) => {
                            const today = new Date();
                            const yesterday = new Date();
                            yesterday.setDate(today.getDate() - 1);

                            if (date.toDateString() === today.toDateString()) return "Aujourd'hui";
                            if (date.toDateString() === yesterday.toDateString()) return "Hier";
                            return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
                        };

                        const timeFormat = (date: Date) => {
                            return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
                        };

                        return (
                            <View>
                                {showDateHeader && (
                                    <View style={{ alignItems: 'center', marginVertical: 12 }}>
                                        <View style={{ backgroundColor: '#E2E8F0', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12 }}>
                                            <Text style={{ fontSize: 12, color: COLORS.textSecondary, fontWeight: '600' }}>
                                                {dateHeaderFormat(currentDate)}
                                            </Text>
                                        </View>
                                    </View>
                                )}

                                <View style={[
                                    styles.messageWrapper,
                                    isMe ? styles.sentWrapper : styles.receivedWrapper
                                ]}>
                                    <Pressable
                                        style={[
                                            styles.message,
                                            isMe ? styles.sent : styles.received
                                        ]}
                                        onLongPress={() => !isMe && item.id && confirmReport(item.id)}
                                        delayLongPress={400}
                                    >
                                        {imageUrl && (
                                            <TouchableOpacity onPress={() => openImage(imageUrl)}>
                                                <Image
                                                    source={{ uri: imageUrl }}
                                                    style={styles.messageImage}
                                                    resizeMode="cover"
                                                    onError={refreshExpiredImages}
                                                />
                                            </TouchableOpacity>
                                        )}
                                        {item.content ? (
                                            <Text style={[
                                                styles.messageText,
                                                isMe ? styles.sentText : styles.receivedText
                                            ]}>{item.content}</Text>
                                        ) : null}
                                        <Text style={[
                                            styles.timestamp,
                                            isMe ? styles.sentTimestamp : styles.receivedTimestamp
                                        ]}>
                                            {timeFormat(currentDate)}
                                        </Text>
                                    </Pressable>
                                </View>
                            </View>
                        );
                    }}
                />

                <View style={[styles.inputContainer, isBlocked && { opacity: 0.5 }]}>
                    <TouchableOpacity
                        style={styles.attachButton}
                        onPress={pickImage}
                        disabled={uploading || isBlocked}
                    >
                        {uploading ? (
                            <ActivityIndicator size="small" color={COLORS.textSecondary} />
                        ) : (
                            <Ionicons name="image" size={24} color={COLORS.primary} />
                        )}
                    </TouchableOpacity>

                    <TextInput
                        style={styles.input}
                        value={input}
                        onChangeText={setInput}
                        placeholder={isBlockedByMe ? "Vous avez bloqué cet utilisateur" : isBlockedByPartner ? "Cet utilisateur vous a bloqué" : "Écrire un message..."}
                        placeholderTextColor={COLORS.textSecondary}
                        multiline
                        editable={!isBlocked}
                    />
                    <TouchableOpacity
                        style={[styles.sendButton, (!input.trim() || isBlocked) && styles.sendButtonDisabled]}
                        onPress={() => sendMessage(input)}
                        disabled={!input.trim() || isBlocked}
                    >
                        <Ionicons name="send" size={20} color={COLORS.surface} />
                    </TouchableOpacity>
                </View>
            </KeyboardAvoidingView>

            <ImageViewing
                images={imageUrls}
                imageIndex={0}
                visible={isImageViewVisible}
                onRequestClose={() => setIsImageViewVisible(false)}
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.background,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: SPACING.m,
        backgroundColor: COLORS.surface,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
    },
    backButton: {
        marginRight: SPACING.m,
    },
    headerTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: COLORS.text,
    },
    headerSubtitle: {
        fontSize: 14,
        color: COLORS.textSecondary,
        fontWeight: '500',
    },
    listContent: {
        padding: SPACING.m,
    },
    messageWrapper: {
        marginBottom: SPACING.s,
        flexDirection: 'row',
    },
    sentWrapper: {
        justifyContent: 'flex-end',
    },
    receivedWrapper: {
        justifyContent: 'flex-start',
    },
    message: {
        padding: SPACING.m,
        borderRadius: RADIUS.l,
        maxWidth: '80%',
        ...SHADOWS.small,
    },
    sent: {
        backgroundColor: COLORS.primary,
        borderBottomRightRadius: 2,
    },
    received: {
        backgroundColor: COLORS.surface,
        borderBottomLeftRadius: 2,
    },
    messageText: {
        fontSize: 16,
        marginBottom: 4,
    },
    sentText: {
        color: COLORS.surface,
    },
    receivedText: {
        color: COLORS.text,
    },
    timestamp: {
        fontSize: 10,
        alignSelf: 'flex-end',
    },
    sentTimestamp: {
        color: 'rgba(255, 255, 255, 0.7)',
    },
    receivedTimestamp: {
        color: COLORS.textSecondary,
    },
    messageImage: {
        width: 200,
        height: 150,
        borderRadius: RADIUS.m,
        marginBottom: SPACING.s,
    },
    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: SPACING.m,
        backgroundColor: COLORS.surface,
        borderTopWidth: 1,
        borderTopColor: COLORS.border,
    },
    attachButton: {
        marginRight: SPACING.m,
        padding: SPACING.s,
    },
    input: {
        flex: 1,
        backgroundColor: COLORS.background,
        borderRadius: RADIUS.l,
        paddingHorizontal: SPACING.m,
        paddingVertical: SPACING.s,
        fontSize: 16,
        color: COLORS.text,
        maxHeight: 100,
        marginRight: SPACING.m,
    },
    sendButton: {
        width: 44,
        height: 44,
        borderRadius: RADIUS.full,
        backgroundColor: COLORS.primary,
        justifyContent: 'center',
        alignItems: 'center',
    },
    sendButtonDisabled: {
        backgroundColor: COLORS.textSecondary,
        opacity: 0.5,
    },
});
