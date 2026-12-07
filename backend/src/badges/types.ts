/** Badges the server can verify from what it already knows. Labels live in the app. */
export const PUBLIC_BADGE_IDS = [
    'welcome',
    'first_contact',
    'seniority_1m',
    'seniority_6m',
    'seniority_1y',
    'helpful_1',
    'helpful_5',
    'helpful_20',
] as const;

export type PublicBadgeId = (typeof PUBLIC_BADGE_IDS)[number];

export const MAX_DISPLAYED = 3;

/** What the rules look at. All of it is already stored for the messaging. */
export interface BadgeFacts {
    createdAt: Date;
    verified: boolean;
    messagesSent: number;
    /** Times the user answered a message received (a run of messages counts once). */
    repliesGiven: number;
}

export interface EarnedBadge {
    id: string;
    earnedAt: Date;
}

export interface BadgeSettings {
    show: boolean;
    displayed: string[];
}

/** The seam between the Badges module and its storage. */
export interface BadgeStore {
    facts(userId: string): Promise<BadgeFacts | null>;
    earned(userId: string): Promise<EarnedBadge[]>;
    saveEarned(userId: string, badges: EarnedBadge[]): Promise<void>;
    settings(userId: string): Promise<BadgeSettings | null>;
    saveSettings(userId: string, settings: BadgeSettings): Promise<void>;
}

export interface BadgeView {
    id: PublicBadgeId;
    earnedAt: string | null;
    /** For the badges that count something. */
    progress: { current: number; target: number } | null;
}

export interface MyBadges {
    badges: BadgeView[];
    show: boolean;
    displayed: string[];
    /** Earned for the first time by this call: the app announces them. */
    newlyEarned: PublicBadgeId[];
}

export type SettingsResult = { ok: true } | { ok: false; reason: 'not_found' | 'too_many' | 'not_earned' };
