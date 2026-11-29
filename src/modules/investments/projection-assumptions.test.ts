import { describe,it,expect } from 'vitest';
import { assumptionsSchema } from './projection-assumptions';
const base={initialBalanceInCents:'100000',referenceDate:'2026-11-29',expectedRate:-5,periodicity:'ANNUAL',rateKind:'VARIABLE',maturityDate:null,reinvestmentAnnualRate:null,costsAndTaxes:'GROSS',flows:[]};
describe('projection assumptions',()=>{
 it('accepts negative scenarios',()=>expect(assumptionsSchema.safeParse(base).success).toBe(true));
 it('rejects total loss or worse as a compound rate',()=>expect(assumptionsSchema.safeParse({...base,expectedRate:-100}).success).toBe(false));
 it('requires explicit index assumptions',()=>expect(assumptionsSchema.safeParse({...base,rateKind:'INDEXED'}).success).toBe(false));
 it('requires costs and tax rates for explicit modeling',()=>expect(assumptionsSchema.safeParse({...base,costsAndTaxes:'EXPLICIT'}).success).toBe(false));
 it('rejects flows before reference',()=>expect(assumptionsSchema.safeParse({...base,flows:[{date:'2026-11-28',type:'DEPOSIT',amountInCents:'100'}]}).success).toBe(false));
});
