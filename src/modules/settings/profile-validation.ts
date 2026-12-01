// Profile name rule shared by the ECDS input (client) and the profile service
// (server). Kept free of zod so the settings page does not ship the validation
// library to the browser; profile.ts builds its schema from these constants.
export const PROFILE_NAME_MIN_LENGTH = 2;
export const PROFILE_NAME_MAX_LENGTH = 100;
export const PROFILE_NAME_TOO_SHORT = `Informe pelo menos ${PROFILE_NAME_MIN_LENGTH} caracteres.`;
export const PROFILE_NAME_TOO_LONG = `Informe até ${PROFILE_NAME_MAX_LENGTH} caracteres.`;

export function validateProfileName(value: string): string | undefined {
    const name = value.trim();
    if (name.length < PROFILE_NAME_MIN_LENGTH) return PROFILE_NAME_TOO_SHORT;
    if (name.length > PROFILE_NAME_MAX_LENGTH) return PROFILE_NAME_TOO_LONG;
    return undefined;
}
