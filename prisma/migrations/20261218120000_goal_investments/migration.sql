-- Goals funded by investments: the goal's saved amount follows their latest
-- balances, an investment in several goals split equally (see goals/linked).

-- CreateTable
CREATE TABLE "FinancialGoalInvestment" (
    "goalId" TEXT NOT NULL,
    "investmentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinancialGoalInvestment_pkey" PRIMARY KEY ("goalId","investmentId")
);

-- CreateIndex
CREATE INDEX "FinancialGoalInvestment_investmentId_idx" ON "FinancialGoalInvestment"("investmentId");

-- CreateIndex
CREATE INDEX "FinancialGoalInvestment_userId_idx" ON "FinancialGoalInvestment"("userId");

-- AddForeignKey
ALTER TABLE "FinancialGoalInvestment" ADD CONSTRAINT "FinancialGoalInvestment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialGoalInvestment" ADD CONSTRAINT "FinancialGoalInvestment_goalId_userId_fkey" FOREIGN KEY ("goalId", "userId") REFERENCES "FinancialGoal"("id", "userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialGoalInvestment" ADD CONSTRAINT "FinancialGoalInvestment_investmentId_userId_fkey" FOREIGN KEY ("investmentId", "userId") REFERENCES "Investment"("id", "userId") ON DELETE CASCADE ON UPDATE CASCADE;

