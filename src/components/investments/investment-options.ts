import { INVESTMENT_TYPES } from '@/modules/investments/types';

/** The investment types the app knows; shared by the filters (server) and the dialogs (client). */
export const INVESTMENT_TYPE_OPTIONS = INVESTMENT_TYPES.map(({ name }) => ({ value: name, label: name }));
