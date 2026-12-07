export type BadgeScope = 'private' | 'public';

export interface BadgeInfo {
    id: string;
    title: string;
    description: string;
    icon: string; // Ionicons name
    scope: BadgeScope;
    /** Shown as « ??? » until obtained. */
    secret?: boolean;
}

/** On the phone only: computed from the collection, the carnet and the parking spot. */
export const PRIVATE_BADGES: BadgeInfo[] = [
    { id: 'first_plate', title: 'Première plaque', description: 'Ajouter une première plaque à sa collection.', icon: 'flag', scope: 'private' },
    { id: 'collector_10', title: 'Collectionneur', description: '10 plaques dans la collection.', icon: 'albums', scope: 'private' },
    { id: 'enthusiast_50', title: 'Passionné', description: '50 plaques dans la collection.', icon: 'trophy', scope: 'private' },
    { id: 'alphabet_5', title: 'Alphabet 5', description: '5 premières lettres différentes.', icon: 'text', scope: 'private' },
    { id: 'alphabet_13', title: 'Alphabet 13', description: '13 premières lettres différentes.', icon: 'text', scope: 'private' },
    { id: 'alphabet_26', title: 'Alphabet complet', description: 'Les 26 premières lettres, de A à Z.', icon: 'text', scope: 'private', secret: true },
    { id: 'traveler', title: 'Voyageur', description: '10 départements notés.', icon: 'map', scope: 'private' },
    { id: 'photographer', title: 'Photographe', description: 'Ajouter une première photo à une fiche.', icon: 'camera', scope: 'private' },
    { id: 'chronicler', title: 'Chroniqueur', description: 'Écrire une première note sur une fiche.', icon: 'create', scope: 'private' },
    { id: 'temporary', title: 'Provisoire', description: 'Croiser une plaque provisoire (WW).', icon: 'time', scope: 'private', secret: true },
    { id: 'planner', title: 'Prévoyant', description: 'Ajouter une première échéance au carnet.', icon: 'calendar', scope: 'private' },
    { id: 'up_to_date', title: 'En règle', description: 'Marquer une première échéance comme faite.', icon: 'checkmark-done', scope: 'private' },
    { id: 'parked', title: 'Bon repère', description: 'Enregistrer sa première position avec « Garer ici ».', icon: 'location', scope: 'private' },
    { id: 'ambassador', title: 'Ambassadeur', description: "Partager un lien d'installation à un conducteur.", icon: 'share-social', scope: 'private', secret: true },
];

/** Verified by the server: the only ones other users can see, when the owner switches it on. */
export const PUBLIC_BADGES: BadgeInfo[] = [
    { id: 'welcome', title: 'Bienvenue', description: 'Compte vérifié.', icon: 'happy', scope: 'public' },
    { id: 'first_contact', title: 'Premier contact', description: 'Envoyer un premier message.', icon: 'chatbubble', scope: 'public' },
    { id: 'seniority_1m', title: '1 mois', description: 'Inscrit depuis un mois.', icon: 'hourglass', scope: 'public' },
    { id: 'seniority_6m', title: '6 mois', description: 'Inscrit depuis six mois.', icon: 'hourglass', scope: 'public' },
    { id: 'seniority_1y', title: '1 an', description: 'Inscrit depuis un an.', icon: 'ribbon', scope: 'public' },
    { id: 'helpful_1', title: 'Voisin serviable', description: 'Répondre à un message reçu.', icon: 'heart', scope: 'public' },
    { id: 'helpful_5', title: 'Voisin attentionné', description: 'Répondre à 5 messages reçus.', icon: 'heart', scope: 'public' },
    { id: 'helpful_20', title: 'Voisin exemplaire', description: 'Répondre à 20 messages reçus.', icon: 'heart-circle', scope: 'public' },
];

export const ALL_BADGES: BadgeInfo[] = [...PRIVATE_BADGES, ...PUBLIC_BADGES];

export const badgeInfo = (id: string): BadgeInfo | undefined => ALL_BADGES.find(b => b.id === id);
