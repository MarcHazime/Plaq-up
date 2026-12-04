/** French département codes: 01-95 (2A, 2B for Corsica, no 20) and the overseas 971-976. */
const CODES = new Set<string>([
    ...Array.from({ length: 95 }, (_, i) => String(i + 1).padStart(2, '0')).filter(c => c !== '20'),
    '2A', '2B', '971', '972', '973', '974', '976',
]);

/** Canonical code for what the user typed, or null when it is not a département. */
export const parseDepartment = (input: string): string | null => {
    const code = input.trim().toUpperCase();
    const padded = /^\d$/.test(code) ? `0${code}` : code;
    return CODES.has(padded) ? padded : null;
};

export const DEPARTMENT_TOTAL = CODES.size;
