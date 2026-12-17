import { Prisma } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { withoutRecordValues } from './database-error';

const clientVersion = 'test';

describe('withoutRecordValues', () => {
    it('keeps the code and constraint of a refused record, not its values', () => {
        const error = new Prisma.PrismaClientUnknownRequestError(
            'ConnectorError(PostgresError { code: "23514", message: "new row for relation \\"CreditCard\\" violates check constraint \\"CreditCard_billing_days_check\\"", detail: Some("Failing row contains (Cartão da Ana, 99)") })',
            { clientVersion },
        );
        const result = withoutRecordValues(error, 'CreditCard.create');
        expect(result).toBe(error);
        expect(error.message).toBe('Database error in CreditCard.create: 23514 CreditCard_billing_days_check');
        expect(error.stack).not.toContain('Ana');
    });

    it('names the invalid argument without the data sent', () => {
        const error = new Prisma.PrismaClientValidationError(
            'Invalid invocation: { description: "Consulta médica" }\n\nArgument `amountInCents`: Invalid value provided.',
            { clientVersion },
        );
        withoutRecordValues(error, 'Expense.create');
        expect(error.message).toBe('Invalid arguments in Expense.create (amountInCents)');
        expect(error.stack).not.toContain('Consulta');
    });

    it('leaves other errors as they are', () => {
        const error = new Error('Database unavailable');
        expect(withoutRecordValues(error, 'Expense.create')).toBe(error);
        expect(error.message).toBe('Database unavailable');
    });
});
