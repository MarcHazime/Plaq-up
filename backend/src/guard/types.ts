/** Where the guard keeps its few settings: the database in the app, memory in tests. */
export interface SettingsStore {
    get(key: string): Promise<string | null>;
    set(key: string, value: string): Promise<void>;
}

/** Things worth counting: they feed the logs, the brake and the alerts. */
export type SecurityEvent =
    | 'signup'
    | 'email_failed'
    | 'rate_limited'
    | 'login_blocked'
    | 'code_blocked';

export type SignupState = { open: true } | { open: false; reason: 'manual' | 'brake' };

export interface GuardStatus {
    signups: SignupState;
    signupsLastHour: number;
    signupsLastDay: number;
    emailFailuresLast10Min: number;
    rateLimitedLast10Min: number;
    maxSignupsPerHour: number;
    maxSignupsPerDay: number;
}

export interface GuardConfig {
    /** More signups than this in one hour close the signups until an administrator reopens them. */
    maxSignupsPerHour: number;
    /** Same over 24 hours: kept under the daily email quota of the mail provider (300 on Brevo's free plan). */
    maxSignupsPerDay: number;
    /** Failed emails in 10 minutes that raise an alert (a Brevo quota reached shows up like this). */
    emailFailuresToAlert: number;
    /** Requests refused for rate limit in 10 minutes that raise an alert. */
    rateLimitedToAlert: number;
    /** At most one alert of a kind per this many milliseconds. */
    alertGapMs: number;
}

export const DEFAULT_GUARD_CONFIG: GuardConfig = {
    maxSignupsPerHour: 30,
    maxSignupsPerDay: 250,
    emailFailuresToAlert: 5,
    rateLimitedToAlert: 100,
    alertGapMs: 60 * 60 * 1000,
};
