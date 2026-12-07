import { Request, Response } from 'express';
import { account } from '../account';
import { passwordProblem } from '../account/password';
import { signToken } from '../auth/token';
import { guard } from '../guard';

const serverError = (res: Response, context: string, error: unknown) => {
    console.error(`${context}:`, error);
    res.status(500).json({ error: 'Erreur interne du serveur' });
};

const REGISTER_ERRORS = {
    invalid_plate: 'Format de plaque invalide (ex: AA-123-BB)',
    weak_password: passwordProblem('') as string,
    invalid_email: 'Email requis pour la vérification',
    plate_taken: 'Plaque déjà enregistrée',
    email_taken: 'Email déjà enregistré',
    terms_not_accepted: "Vous devez accepter les conditions d'utilisation et la politique de confidentialité",
    email_failed: "Impossible d'envoyer l'email de vérification. Réessayez plus tard.",
    too_soon: "Un email vient d'être envoyé à cette adresse. Patientez une minute avant de réessayer.",
} as const;

export const register = async (req: Request, res: Response) => {
    try {
        const state = await guard().signups();
        if (!state.open) {
            return res.status(503).json({ error: "Les inscriptions sont momentanément fermées. Réessayez plus tard.", code: 'SIGNUPS_CLOSED' });
        }

        const { plate, password, email, acceptTerms } = req.body;
        const result = await account().register({ plate, password, email, acceptTerms });

        if (!result.ok) {
            if (result.reason === 'email_failed') {
                console.error('Registration email failed:', result.detail);
                await guard().record('email_failed');
            }
            const status = result.reason === 'email_failed' ? 502 : result.reason === 'too_soon' ? 429 : 400;
            return res.status(status).json({ error: REGISTER_ERRORS[result.reason] });
        }
        await guard().record('signup');

        res.status(201).json({
            message: 'Inscription réussie. Veuillez vérifier votre email.',
            userId: result.userId,
            email: result.email,
            requiresVerification: true,
            primaryPlate: result.primaryPlate,
        });
    } catch (error) {
        serverError(res, 'Registration Error', error);
    }
};

export const verifyEmail = async (req: Request, res: Response) => {
    try {
        const { userId, code } = req.body;
        const result = await account().verifyEmail(userId, code);

        if (!result.ok) {
            const known = {
                missing: [400, 'ID utilisateur et code requis'],
                not_found: [404, 'Utilisateur introuvable'],
                already_verified: [400, 'Compte déjà vérifié'],
                invalid_code: [400, 'Code invalide ou expiré'],
                too_many_attempts: [429, 'Trop d\'essais. Demandez un nouveau code ou réessayez dans 15 minutes.'],
            } as const;
            if (result.reason === 'too_many_attempts') await guard().record('code_blocked');
            const [status, error] = known[result.reason];
            return res.status(status).json({ error });
        }

        res.json({
            message: 'Compte vérifié avec succès',
            userId: result.userId,
            token: signToken(result.userId),
            email: result.email,
        });
    } catch (error) {
        serverError(res, 'Email Verification Error', error);
    }
};

export const resendVerification = async (req: Request, res: Response) => {
    try {
        const { userId } = req.body;
        if (!userId) return res.status(400).json({ error: 'ID utilisateur requis' });

        const result = await account().resendCode(userId);
        if (!result.ok) {
            const known = {
                not_found: [404, 'Utilisateur introuvable'],
                already_verified: [400, 'Compte déjà vérifié'],
                no_email: [400, 'Aucun email associé à ce compte'],
                email_failed: [502, "Impossible d'envoyer le code. Réessayez plus tard."],
                too_soon: [429, 'Un code vient d\'être envoyé. Patientez une minute avant d\'en demander un autre.'],
            } as const;
            if (result.reason === 'email_failed') await guard().record('email_failed');
            const [status, error] = known[result.reason];
            return res.status(status).json({ error });
        }

        res.json({ message: 'Un nouveau code a été envoyé.' });
    } catch (error) {
        serverError(res, 'Resend Verification Error', error);
    }
};

export const login = async (req: Request, res: Response) => {
    try {
        const { plate, password } = req.body;
        const result = await account().login({ plate, password });

        if (!result.ok) {
            if (result.reason === 'unverified') {
                // Lets the app send the user straight to the code screen.
                return res.status(403).json({
                    error: 'Email non vérifié. Veuillez vérifier votre email.',
                    code: 'EMAIL_NOT_VERIFIED',
                    userId: result.userId,
                    email: result.email,
                });
            }
            if (result.reason === 'suspended') {
                return res.status(403).json({ error: 'Votre compte est suspendu.', code: 'ACCOUNT_SUSPENDED' });
            }
            if (result.reason === 'too_many_attempts') {
                await guard().record('login_blocked');
                return res.status(429).json({ error: 'Trop de tentatives. Réessayez dans 15 minutes.' });
            }
            return res.status(401).json({ error: 'Identifiants invalides' });
        }

        res.json({
            message: 'Connexion réussie',
            userId: result.userId,
            token: signToken(result.userId),
            email: result.email,
            primaryPlate: result.primaryPlate,
        });
    } catch (error) {
        serverError(res, 'Login Error', error);
    }
};

export const forgotPassword = async (req: Request, res: Response) => {
    try {
        const { email } = req.body;
        if (!email) return res.status(400).json({ error: 'Email requis' });

        const result = await account().requestPasswordReset(email);
        if (!result.ok) {
            await guard().record('email_failed');
            return res.status(502).json({ error: "Impossible d'envoyer l'email. Réessayez plus tard." });
        }

        res.json({ message: 'Si cet email existe, un code a été envoyé.' });
    } catch (error) {
        serverError(res, 'Forgot Password Error', error);
    }
};

export const resetPassword = async (req: Request, res: Response) => {
    try {
        const { email, code, newPassword } = req.body;
        if (!email || !code || !newPassword) return res.status(400).json({ error: 'Tous les champs sont requis' });

        const result = await account().resetPassword({ email, code, newPassword });
        if (!result.ok) {
            if (result.reason === 'too_many_attempts') {
                await guard().record('code_blocked');
                return res.status(429).json({ error: 'Trop d\'essais. Demandez un nouveau code ou réessayez dans 15 minutes.' });
            }
            const error = result.reason === 'weak_password' ? passwordProblem('') : 'Code invalide ou expiré';
            return res.status(400).json({ error });
        }

        res.json({ message: 'Mot de passe réinitialisé avec succès' });
    } catch (error) {
        serverError(res, 'Reset Password Error', error);
    }
};
