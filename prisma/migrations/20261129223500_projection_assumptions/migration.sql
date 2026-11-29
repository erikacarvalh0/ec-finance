CREATE TABLE "InvestmentProjectionAssumption" (
 "id" TEXT NOT NULL, "investmentId" TEXT NOT NULL, "userId" TEXT NOT NULL, "scenario" TEXT NOT NULL, "assumptions" JSONB NOT NULL, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "InvestmentProjectionAssumption_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "InvestmentProjectionAssumption_investmentId_userId_fkey" FOREIGN KEY ("investmentId","userId") REFERENCES "Investment"("id","userId") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "InvestmentProjectionAssumption_investmentId_userId_scenario_key" ON "InvestmentProjectionAssumption"("investmentId","userId","scenario");
