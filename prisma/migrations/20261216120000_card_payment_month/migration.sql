-- Which month's balance pays a card's invoices. CLOSING (the default) counts an
-- invoice in the month it closes; DUE keeps the previous rule (the month it is due).
CREATE TYPE "InvoicePaymentMonth" AS ENUM ('CLOSING', 'DUE');

ALTER TABLE "CreditCard" ADD COLUMN "paymentMonth" "InvoicePaymentMonth" NOT NULL DEFAULT 'CLOSING';
