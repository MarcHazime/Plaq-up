import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import dotenv from 'dotenv';

dotenv.config();

import { initMonitoring, Sentry } from './monitoring';
initMonitoring();

import { assertAuthConfigured } from './auth/token';
assertAuthConfigured();
import { assertAccountConfigured, startAccountSweeper } from './account';
assertAccountConfigured();
import { assertImagesConfigured, startImageSweeper } from './images';
assertImagesConfigured();

import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

import { setupSocket } from './socket';
import { installPage } from './install';

import path from 'path';

const app = express();
// Railway puts one proxy in front of the server: without this every client shares the proxy's address,
// so every client shares one rate-limit counter.
app.set('trust proxy', 1);
const httpServer = createServer(app);
const io = new Server(httpServer, {
    maxHttpBufferSize: 100 * 1024, // messages are short text: images go through HTTP
    cors: {
        origin: process.env.ALLOWED_ORIGIN || "*", // Use env var or allow all
        methods: ["GET", "POST"]
    }
});

setupSocket(io);

import authRoutes from './routes/authRoutes';
import userRoutes from './routes/userRoutes';
import chatRoutes from './routes/chatRoutes';
import sivRoutes from './routes/sivRoutes';
import { reportRoutes, adminRoutes } from './routes/moderationRoutes';

// Security Middlewares
app.use(helmet());

import { guard } from './guard';
/** Refuses with a clear message and counts the refusal: a spike of refusals raises an alert. */
const refuse = (error: string) => (_req: express.Request, res: express.Response) => {
    guard().record('rate_limited').catch(() => undefined);
    res.status(429).json({ error });
};

// Rate limiting per client address. The app asks for unread messages every 5 seconds (180 per 15 minutes),
// so the general limit leaves room for that and for a few devices behind one wifi.
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 1500,
    standardHeaders: true,
    legacyHeaders: false,
    handler: refuse('Trop de requêtes. Réessayez dans quelques minutes.'),
});
app.use(limiter);

// Account routes are the ones worth guessing at: only failed attempts count for login and codes,
// everything counts for the routes that send an email.
const failedAttempts = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    handler: refuse('Trop de tentatives. Réessayez dans 15 minutes.'),
});
const emailSends = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    handler: refuse('Trop de demandes. Réessayez dans une heure.'),
});
app.use(['/api/auth/login', '/api/auth/verify', '/api/auth/reset-password'], failedAttempts);
app.use(['/api/auth/register', '/api/auth/resend-verification', '/api/auth/forgot-password'], emailSends);

app.use(cors({
    origin: process.env.ALLOWED_ORIGIN || "*", // Use env var or allow all
}));
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/chats', chatRoutes);
app.use('/api/siv', sivRoutes); // Register SIV routes
app.use('/api/reports', reportRoutes);
app.use('/api/admin', adminRoutes);
// Administration page: static files, the data behind it needs an administrator token.
app.use('/admin', express.static(path.join(__dirname, '..', 'public', 'admin')));

// Legal pages (privacy policy, terms, account deletion): static, public, linked from the app and the stores.
app.get('/app', installPage);
app.use('/legal', express.static(path.join(__dirname, '..', 'public', 'legal')));

app.get('/', (req, res) => {
    res.send('License Plate App API is running');
});

// After all routes: reports unhandled errors (no-op when Sentry is not configured).
Sentry.setupExpressErrorHandler(app);

// Last resort: never send a stack trace or an internal message to a client.
app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('Unhandled error:', error);
    res.status(500).json({ error: 'Erreur interne du serveur' });
});

const PORT = process.env.PORT || 3000;

startImageSweeper();
startAccountSweeper();

httpServer.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});

export { io };
