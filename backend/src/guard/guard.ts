import { DEFAULT_GUARD_CONFIG } from './types';
import type { GuardConfig, GuardStatus, SecurityEvent, SettingsStore, SignupState } from './types';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const TEN_MINUTES = 10 * 60 * 1000;
const SIGNUPS_KEY = 'signups';

export interface GuardDeps {
    store: SettingsStore;
    /** Tells the administrator. Never throws into the caller. Null means no alerts. */
    notify: ((subject: string, text: string) => Promise<void>) | null;
    now?: () => Date;
    config?: Partial<GuardConfig>;
    /** Where the log lines go. */
    log?: (line: string) => void;
}

/**
 * Guard: watches for abuse and brakes it. It counts security events, closes the signups when too many
 * arrive in an hour, and emails the administrator once per kind of problem per hour.
 * Only the signups close: people already signed up keep writing to each other.
 * Interface: signups / setSignups / record / status.
 */
export function createGuard(deps: GuardDeps) {
    const now = deps.now ?? (() => new Date());
    const cfg: GuardConfig = { ...DEFAULT_GUARD_CONFIG, ...deps.config };
    const log = deps.log ?? ((line: string) => console.log(line));

    const times: Record<SecurityEvent, number[]> = { signup: [], email_failed: [], rate_limited: [], login_blocked: [], code_blocked: [] };
    const lastAlert = new Map<string, number>();

    // Only the oldest window is pruned: a short window must not erase what a longer one still counts.
    const countSince = (event: SecurityEvent, windowMs: number) => {
        const t = now().getTime();
        times[event] = times[event].filter(at => at > t - DAY);
        return times[event].filter(at => at > t - windowMs).length;
    };

    async function alert(kind: string, subject: string, text: string) {
        if (!deps.notify) return;
        const t = now().getTime();
        const previous = lastAlert.get(kind);
        if (previous !== undefined && t - previous < cfg.alertGapMs) return;
        lastAlert.set(kind, t);
        try {
            await deps.notify(subject, text);
        } catch (error) {
            console.error('[security] alert failed:', error);
        }
    }

    async function signups(): Promise<SignupState> {
        const value = await deps.store.get(SIGNUPS_KEY);
        if (value === 'closed:manual') return { open: false, reason: 'manual' };
        if (value === 'closed:brake') return { open: false, reason: 'brake' };
        return { open: true };
    }

    async function setSignups(open: boolean): Promise<void> {
        await deps.store.set(SIGNUPS_KEY, open ? 'open' : 'closed:manual');
        // Reopening starts a fresh hour: the same burst must not close them again at once.
        if (open) times.signup = [];
        log(`[security] ${JSON.stringify({ event: open ? 'signups_reopened' : 'signups_closed_manually' })}`);
    }

    /** Counts the event, writes it to the logs, and applies the brake or raises the alert when a threshold is crossed. */
    async function record(event: SecurityEvent): Promise<void> {
        times[event].push(now().getTime());
        const lastHour = countSince('signup', HOUR);
        const lastDay = countSince('signup', DAY);
        log(`[security] ${JSON.stringify({ event, signupsLastHour: lastHour, signupsLastDay: lastDay })}`);

        const overHour = lastHour >= cfg.maxSignupsPerHour;
        const overDay = lastDay >= cfg.maxSignupsPerDay;
        if (event === 'signup' && (overHour || overDay) && (await signups()).open) {
            await deps.store.set(SIGNUPS_KEY, 'closed:brake');
            log(`[security] ${JSON.stringify({ event: 'signups_closed_by_brake', signupsLastHour: lastHour, signupsLastDay: lastDay })}`);
            await alert(
                'brake',
                "Plaq'Up : inscriptions fermées automatiquement",
                (overHour
                    ? `${lastHour} inscriptions en moins d'une heure : les inscriptions sont fermées pour limiter un abus possible.`
                    : `${lastDay} inscriptions en 24 heures : les inscriptions sont fermées pour rester sous le quota d'emails quotidien de votre fournisseur.`) +
                    "\nLes utilisateurs déjà inscrits ne sont pas touchés.\nRouvrez-les depuis la page d'administration quand tout est normal."
            );
        }
        if (event === 'email_failed' && countSince('email_failed', TEN_MINUTES) >= cfg.emailFailuresToAlert) {
            await alert(
                'email',
                "Plaq'Up : l'envoi d'emails échoue",
                "Plusieurs emails de vérification ont échoué en 10 minutes. Vérifiez le quota et l'état de votre compte Brevo : sans email, personne ne peut s'inscrire."
            );
        }
        if (event === 'rate_limited' && countSince('rate_limited', TEN_MINUTES) >= cfg.rateLimitedToAlert) {
            await alert(
                'rate',
                "Plaq'Up : beaucoup de requêtes refusées",
                `Plus de ${cfg.rateLimitedToAlert} requêtes refusées pour excès en 10 minutes : un client ou un robot martèle le serveur. Consultez les journaux Railway (lignes [security]).`
            );
        }
    }

    async function status(): Promise<GuardStatus> {
        return {
            signups: await signups(),
            signupsLastHour: countSince('signup', HOUR),
            signupsLastDay: countSince('signup', DAY),
            emailFailuresLast10Min: countSince('email_failed', TEN_MINUTES),
            rateLimitedLast10Min: countSince('rate_limited', TEN_MINUTES),
            maxSignupsPerHour: cfg.maxSignupsPerHour,
            maxSignupsPerDay: cfg.maxSignupsPerDay,
        };
    }

    return { signups, setSignups, record, status };
}

export type Guard = ReturnType<typeof createGuard>;
