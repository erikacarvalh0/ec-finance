/** Keys shared by a list and the forms that add to it (plain module: usable from server and client code). */
export const LIVE_LISTS = {
    expenses: 'expenses',
    incomes: 'incomes',
    investments: 'investments',
    cards: 'cards',
    goals: 'goals',
    budgetCategories: 'budget-categories',
    invoicePayments: (cardId: string, period: string) => `invoice-payments:${cardId}:${period}`,
    goalMovements: (goalId: string) => `goal-movements:${goalId}`,
    investmentSnapshots: (investmentId: string) => `investment-snapshots:${investmentId}`,
    investmentCashflows: (investmentId: string) => `investment-cashflows:${investmentId}`,
} as const;

/** Removes every row of an expense from its live list: the ledger names them `expense:<id>:<month>`. */
export const expenseRows = (id: string) => `expense:${id}`;
