/** The investment types the app knows; shared by the filters (server) and the dialogs (client). */
export const INVESTMENT_TYPE_OPTIONS = ['Renda Fixa', 'Tesouro Direto', 'Renda Variável', 'Outros'].map((value) => ({
    value,
    label: value,
}));
