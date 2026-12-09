import { Expo } from 'expo-server-sdk';

const expo = new Expo();

export const sendPushNotification = async (pushToken: string, message: string, data?: any) => {
    if (!Expo.isExpoPushToken(pushToken)) {
        console.error(`Push token ${pushToken} is not a valid Expo push token`);
        return;
    }

    const messages = [];
    messages.push({
        to: pushToken,
        sound: 'default',
        body: message,
        data: data || {},
    });

    try {
        const chunks = expo.chunkPushNotifications(messages);
        for (const chunk of chunks) {
            const tickets = await expo.sendPushNotificationsAsync(chunk);
            // Expo answers per message; a refusal (missing FCM credentials,
            // unregistered device) only shows up here.
            for (const ticket of tickets) {
                if (ticket.status === 'error') {
                    console.error('[push] refused by Expo:', ticket.message, JSON.stringify(ticket.details ?? {}));
                }
            }
        }
    } catch (error) {
        console.error('Error sending push notification:', error);
    }
};
