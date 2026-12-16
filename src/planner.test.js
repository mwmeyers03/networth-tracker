import {
  defaultPlan, validatePlanner, projectLife, compareHousing, simulate, testHistory,
} from './planner';
import { observations } from './sequences';
import { calcTax, taxLimits } from './tax';

const ac=(type,amount,subtype,props={})=>({
  id:subtype||type,name:subtype||type,type,subtype,history:[{date:'2020-01-01',amount}],apr:0,payment:0,...props,
});
const cash=x=>ac('cash',x), brokerage=x=>ac('investment',x,'taxable');
const trad=x=>ac('retirement',x,'traditional'), roth=x=>ac('retirement',x,'roth');
const hsa=x=>ac('retirement',x,'hsa');
const simple={
  ...defaultPlan(),inclusiveSpend:false,age:30,retireAge:40,endAge:50,salary:0,salaryGrowth:0,inflation:0,
  taxableReturn:0,retirementReturn:0,postReturn:0,fees:0,dividendYield:0,
  max401:false,maxRoth:false,brokerageMonthly:0,match:0,employer:0,investExcess:false,
  reserveMonths:0,nextRent:0,currentSpending:0,retirementSpend:0,
};
const run=(accounts,plan={},tax=0)=>projectLife(accounts,{...simple,...plan},tax);
const first=(accounts,plan={},tax=0)=>run(accounts,plan,tax).years[1];

test('schema validates and round-trips without mutating input',()=>{
  const p={...defaultPlan(),births:[2032,2031],events:[{year:2030,label:'Trip',expense:500,income:0}]};
  const copy=JSON.stringify(p);
  expect(validatePlanner(p).births).toEqual([2031,2032]);
  expect(JSON.stringify(p)).toBe(copy);
  expect(validatePlanner(JSON.parse(JSON.stringify(defaultPlan())))).toEqual(defaultPlan());
});
test.each([
  {inflation:Infinity},{fees:-2},{retireAge:30},{retireAge:51},{age:105},
  {usWeight:20},{withdrawalRate:0},{term:0},{births:[2030.5]},{investExcess:'false'},
  {events:[{year:2040,label:'',income:0,expense:0}]},
  {salaries:Array(2).fill({year:2032,salary:1,partner:2})},
  {expenses:[{category:'Rent',amount:1},{category:'RENT',amount:2}]},
])('malformed scenario rejected %#',overrides=>{
  expect(()=>validatePlanner({...simple,...overrides})).toThrow();
});

test('outstanding tax is a liability once, paid before first-year growth',()=>{
  const r=run([cash(17000),brokerage(10000),ac('debt',400),ac('property',5000)],{
    reserveMonths:2,currentSpending:250,movingReserve:400,otherReserve:100,
  },800);
  expect(r.investable).toBe(25800);
  expect(r.afterTax).toBe(30800);
  expect(r.years[0].netWorth).toBe(30800);
  expect(r.cashAvailable).toBe(15200);
  expect(r.years[1].netWorth).toBe(27800);
  expect(r.years[1].debt).toBe(400);
  expect(r.warnings.join(' ')).toMatch(/remains outstanding/);
  expect(run([cash(1000)],{},-100).afterTax).toBe(1000);
});

test('opening dollars, real return, fees and reinvested dividends counted once',()=>{
  const a=first([brokerage(10000),trad(20000),cash(3000)],{
    inflation:2,taxableReturn:6,retirementReturn:8,cashReturn:-1,
    fees:1,dividendYield:2,taxableBasis:7000,
  });
  expect(a.taxable).toBeCloseTo(10000*1.06*1.02*.99);
  expect(a.traditional).toBeCloseTo(20000*1.08*1.02*.99);
  expect(a.cash).toBeCloseTo(3000*.99*1.02);
  expect(a.dividends).toBe(200);
  expect(a.basis).toBe(7200);
  expect(a.real).toBeCloseTo(a.netWorth/1.02);
  expect(a.growth).toBeCloseTo(a.netWorth-33000);
  expect(a.contributions).toBe(0);
});
test('portfolio mode uses percentage-point weights and post-retirement override',()=>{
  const r=run([brokerage(1000)],{useAllocation:true,usReturn:10,internationalReturn:5,bondReturn:-2,
    postReturn:-5,retireAge:32});
  expect(r.years[1].taxable).toBeCloseTo(1073);
  expect(r.years[2].taxable).toBeCloseTo(1073*.95);
});
test('regular 401k, HSA and IRA limits, payroll, match cap, reserves and wealth conservation',()=>{
  const config={salary:110000,max401:true,maxRoth:true,match:5,employer:2,hsaEligible:true,hsaAnnual:10000,
    currentSpending:1600,brokerageMonthly:900,otherReserve:1000,reserveMonths:3};
  const out=run([cash(1000)],config);
  const y=out.years[1], lim=taxLimits(2027);
  expect(y.k401).toBe(lim.k401);
  expect(y.hsaContribution).toBe(lim.hsaSingle);
  expect(y.ira).toBe(lim.ira);
  expect(y.match).toBe(7700);
  expect(y.payroll).toBeCloseTo(110000*.0765);
  expect(y.magi).toBeCloseTo(110000-lim.k401-lim.hsaSingle);
  expect(y.taxes).toBeCloseTo(calcTax({year:2027,wages:y.magi,ssWages:110000}).total);
  expect(y.brokerage).toBe(10800);
  expect(y.reserved).toBe(5800);
  expect(y.netWorth).toBeCloseTo(1000+y.income+y.match-y.spending-y.taxes-y.payroll);
  expect(out.paycheck.perCheck).toBeCloseTo((110000-y.payroll-y.taxes-y.hsaContribution-y.k401)/26);
  expect(y.unvested).toBe(7700);
  expect(out.years[3].unvested).toBe(0);
});
test('employer portion vests on service cliff, or is forfeited on retirement',()=>{
  const out=run([trad(2000)],{salary:80000,employer:5,vestYears:4,unvested:1000,retireAge:32});
  expect(out.years[1].unvested).toBe(5000);
  expect(out.years[2].traditional).toBe(1000);
  expect(out.years[2].forfeited).toBe(5000);
});
test('Roth phaseout and taxable compensation bounds',()=>{
  expect(first([],{salary:185000,maxRoth:true}).ira).toBe(0);
  expect(first([],{salary:165500,maxRoth:true}).ira).toBe(3750);
  expect(first([cash(10000)],{salary:1000,maxRoth:true}).ira).toBe(1000);
  expect(first([cash(20000)],{salary:1100,max401:true,maxRoth:true}).ira).toBe(0);
});
test('optional deferrals cannot trigger a taxable sale to fund ordinary expenses',()=>{
  const row=first([brokerage(60000)],{salary:30000,currentSpending:2000,max401:true,maxRoth:true});
  expect(row.taxableDraw).toBe(0);
  expect(row.shortfall).toBe(0);
  expect(row.k401).toBeLessThan(6000);
  expect(row.k401).toBeGreaterThan(0);
});
test('retirement bridge draws regular basis then seasoned conversions, never fresh conversions',()=>{
  const o=run([cash(400),trad(1500),roth(2000)],{
    retireAge:31,rothBasis:100,annualConversion:100,retirementSpend:100,
  });
  expect(o.years[4].cash).toBe(0);
  expect(o.years[5].rothDraw).toBe(100);
  expect(o.years[5].rothBasis).toBe(0);
  expect(o.years[6].rothDraw).toBe(100);
  expect(o.years[6].shortfall).toBe(0);
  expect(o.years[6].unlocked).toBe(0);
  expect(o.years[6].roth).toBe(2400);
  expect(o.years[6].traditional).toBe(900);
  const blocked=run([trad(5000),roth(900)],{retireAge:31,retirementSpend:100,annualConversion:300});
  expect(blocked.failureAge).toBe(31);
  expect(blocked.years[1].shortfall).toBe(100);
  expect(blocked.years[1].rothDraw).toBe(0);
  expect(blocked.years[1].netWorth).toBe(5800);
});
test('traditional assets accessible at whole age 60 and RMD uses prior balance',()=>{
  const out=run([trad(24600),cash(100)],{age:58,retireAge:59,endAge:64,retirementSpend:100});
  expect(out.years[1].traditionalDraw).toBe(0);
  expect(out.years[2].traditionalDraw).toBe(100);
  const age75=first([trad(24600)],{age:74,retireAge:75,endAge:90});
  expect(age75.traditionalDraw).toBeCloseTo(1000);
  expect(age75.cash).toBeCloseTo(1000);
});
test('sale gross-up pays actual modeled tax and tracks average cost',()=>{
  const row=first([brokerage(140000)],{retireAge:31,retirementSpend:100000,taxableBasis:28000});
  expect(row.gains).toBeCloseTo(row.taxableDraw*.8);
  expect(row.taxes).toBeGreaterThan(0);
  expect(row.taxableDraw).toBeCloseTo(row.spending+row.taxes);
  expect(row.basis).toBeCloseTo(row.taxable*.2);
  expect(row.shortfall).toBe(0);
});
test('ACA MAGI responds to conversion, HSA used for non-premium costs only',()=>{
  const p={retireAge:31,acaPremium:8000,acaBenchmark:9000,deductible:500,medicalCosts:5000,
    coinsurance:20,outOfPocketMax:1200,annualConversion:30000};
  const out=first([cash(50000),trad(100000),hsa(5000)],p);
  expect(out.hsaDraw).toBe(1200);
  expect(out.subsidy).toBeGreaterThan(0);
  expect(out.magi).toBe(30000);
  expect(out.healthcare).toBe(9200-out.subsidy);
  expect(first([cash(50000),trad(100000)],{...p,annualConversion:88000}).subsidy).toBe(0);
});
test('household move is prorated, events and births do not recur',()=>{
  const r=run([cash(10000)],{salary:60000,nextRent:1000,currentSpending:2000,
    salaries:[{year:2027,salary:84000,partner:50000}],partnerStart:2028,householdMonth:7,
    householdYear:2027,expenses:[{category:'Rent',amount:3000},{category:'Other',amount:1000}],
    births:[2027],preschool:500,school:200,schoolAge:2,birthCost:1000,leaveMonths:3,
    moveYear:2029,moveCost:5000,moveBenefit:3000,repaymentYears:2,retireAge:34,
    events:[{year:2028,label:'Event',income:500,expense:700}]});
  expect(r.years[1]).toMatchObject({housing:24000,children:7000,spending:43000,salary:63000,partner:0});
  expect(r.years[2]).toMatchObject({children:6000,income:134500,spending:54700});
  expect(r.years[3]).toMatchObject({children:2400,relocation:5000,income:137000});
  expect(r.years[4]).toMatchObject({repayment:3000});
});
test('down payment creates equity, fees and interest are actual costs',()=>{
  const p={...simple,buy:true,buyYear:2027,homePrice:120000,closingPct:1,downPct:20,
    mortgageRate:0,term:10,maintenance:0,propertyTax:0,appreciation:0,insurance:0,
    sellingPct:0,nextRent:800,currentSpending:800};
  const comparison=compareHousing(p);
  expect(comparison.payment).toBe(800);
  expect(comparison.upfront).toBe(25200);
  expect(comparison.years[9].balance).toBe(0);
  // Both pay the same monthly amount. The owner accumulates principal, while
  // the renter retains the unused down payment and closing funds.
  expect(comparison.advantage).toBeCloseTo(120000-25200);
  const row=first([cash(200000)],p);
  expect(row.equity).toBeCloseTo(33600);
  expect(row.netWorth).toBeCloseTo(198800);
  expect(row.debt).toBeCloseTo(86400);
});
test('Monte Carlo repeatability, zero-volatility identity and complete contiguous windows',()=>{
  const p={...simple,salary:60000,taxableReturn:4,retirementSpend:30000,volatility:0};
  const a=[brokerage(45000)];
  const baseline=projectLife(a,p).years;
  const flat=simulate(a,p,0,3,42);
  expect(flat.years.map(y=>y.p50)).toEqual(baseline.map(y=>y.real));
  expect(simulate(a,{...p,volatility:10},0,5,404)).toEqual(simulate(a,{...p,volatility:10},0,5,404));
  const backtest=testHistory(a,p);
  expect(backtest.trials).toBe(79);
  expect(backtest.results[0].start).toBe(1928);
  expect(backtest.results[78].start).toBe(2006);
  expect(observations.map(row=>row[0])).toEqual(Array.from({length:98},(_,i)=>1928+i));
  for(const row of backtest.years){
    expect(row.p10).toBeLessThanOrEqual(row.p50);
    expect(row.p50).toBeLessThanOrEqual(row.p90);
  }
});
test('debt service settles interest and principal while transfers conserve wealth',()=>{
  const r=run([cash(19000),ac('debt',6500,null,{apr:4.75,payment:300})],{salary:50000,
    retirementSpend:1000,currentSpending:100,nextRent:100,max401:true,maxRoth:true,
    employer:4,match:3,vestYears:3,taxableReturn:5,retirementReturn:6,dividendYield:1,
    investExcess:true,annualConversion:5000,fees:.05},1200);
  for(let i=1;i<r.years.length;i++){
    const a=r.years[i-1],b=r.years[i];
    const outgo=b.taxes+b.payroll+b.spending-b.loanPayment+b.interest+b.forfeited;
    expect(b.netWorth-a.netWorth).toBeCloseTo(b.income+b.growth+b.match-outgo,4);
    expect(b.assets-b.debt).toBeCloseTo(b.netWorth);
    expect(b.retirement).toBeCloseTo(b.roth+b.traditional+b.hsa);
  }
});
test('salary growth starts from first partner paycheck, and joint returns use both paychecks',()=>{
  const p={partnerSalary:32000,partnerStart:2028,salaryGrowth:5,salary:45000,jointYear:2028};
  const out=run([],p);
  expect(out.years[1].partner).toBe(0);
  expect(out.years[2].partner).toBe(32000);
  expect(out.years[3].partner).toBe(33600);
  expect(out.years[2].taxes).toBeCloseTo(calcTax({wages:45000*1.05**2,
    jobs:[{spouse:true,wages:32000}],status:'joint',year:2028,inflation:0}).total);
});
test('modeled premiums replace the household allowance once and change by coverage stage',()=>{
  const out=run([cash(100000)],{age:24,retireAge:27,endAge:66,parentsUntil:26,
    employerPremium:2500,acaPremium:4000,medicarePremium:1500,
    householdYear:2028,expenses:[{category:'Healthcare',amount:120}],retirementSpend:1440});
  expect(out.years[1].healthcare).toBe(0);
  expect(out.years[2].spending).toBe(2500);
  expect(out.years[3].spending).toBe(4000);
  expect(out.years[41].spending).toBe(1500);
});
test('effective location changes apply separately to living, housing, premiums and taxes',()=>{
  const p={salary:55000,nextRent:900,currentSpending:1200,moveYear:2027,employerPremium:1200,
    livingChange:10,housingChange:20,healthChange:-25,moveStateRate:4,moveCost:4300};
  const r=first([],p);
  expect(r.housing).toBeCloseTo(12960);
  expect(r.healthcare).toBeCloseTo(900);
  expect(r.spending).toBeCloseTo(12960+3960+900+4300);
  expect(r.taxes).toBeCloseTo(calcTax({year:2027,wages:55000,stateRate:.04}).total);
});
test('investments beyond emergency, relocation and other reserves respect annual cash availability',()=>{
  const p={salary:40000,currentSpending:1000,reserveMonths:2,movingReserve:8000,
    otherReserve:3000,brokerageMonthly:5000,investExcess:true,maxRoth:true};
  const r=first([],p);
  expect(r.reserved).toBe(13000);
  expect(r.cash).toBeCloseTo(13000);
  expect(r.brokerageGap).toBeCloseTo(60000-r.brokerage);
  expect(r.savingsRate).toBeCloseTo(100*(r.income-r.taxes-r.payroll-r.spending)/r.income);
});
test('brokerage basis, outstanding debt and unknown medical costs have warnings',()=>{
  const r=run([ac('debt',500),brokerage(400),roth(300)],{});
  const warnings=r.warnings.join(' ');
  expect(warnings).toMatch(/Cost basis unknown/);
  expect(warnings).toMatch(/Roth contribution history unknown/);
  expect(warnings).toMatch(/no payment/);
  expect(warnings).toMatch(/premiums/);
});

test('inclusive budget counts housing, child care and healthcare once and honors a floor',()=>{
 const p={retireAge:31,inclusiveSpend:true,retirementSpend:80000,householdYear:2027,
   expenses:[{category:'Rent',amount:2500},{category:'Healthcare',amount:250}],
   births:[2021,2023],preschool:1650,school:950};
 expect(first([],p)).toMatchObject({spending:80000,housing:30000,children:31200,healthcare:3000,living:15800});
 expect(first([],{...p,livingFloor:2520}).spending).toBe(94440);
 expect(first([],{...p,inclusiveSpend:false}).spending).toBe(111200);
 expect(first([],{...p,medicalCosts:700,deductible:800}).healthcare).toBe(3700);
 expect(validatePlanner({...simple,inclusiveSpend:undefined}).inclusiveSpend).toBe(false);
});
test('conversion cutoff excludes the cutoff year, tax-year waiting period remains',()=>{
 const rows=run([trad(30000)],{retireAge:31,annualConversion:1000,conversionEnd:33}).years;
 expect(rows.slice(1,4).map(y=>y.conversion)).toEqual([1000,1000,0]);
 expect(rows.slice(5,8).map(y=>y.unlocked)).toEqual([0,1000,2000]);
});
test('partial access at 59 is limited and an early locked balance is classified separately',()=>{
 const plan={...simple,retirementSpend:1000,retireAge:59,age:58,endAge:61,volatility:0};
 expect(simulate([cash(600),trad(10000)],plan,0,1).results[0]).toMatchObject({failureAge:59,blocked:true});
 expect(first([cash(600),trad(10000)],{...plan,halfYearAccess:true}).shortfall).toBe(0);
 expect(first([trad(10000)],{...plan,halfYearAccess:true}).shortfall).toBe(500);
});
test('historical real gains are independent of the nominal inflation scale in a tax deferred account',()=>{
 const plan={...simple,retireAge:31,endAge:31,usWeight:100,internationalWeight:0,bondWeight:0};
 const at=x=>testHistory([trad(1000)],{...plan,inflation:x}).results[0].real;
 expect(at(0)).toBeCloseTo(at(4),8);
 expect(at(0)).toBeCloseTo(1000*(100+observations[0][1])/(100+observations[0][4]),8);
});
test('compound simulations reproduce the no-volatility path and use paired shocks',()=>{
 const plan={...simple,compoundRates:true,retirementReturn:5,volatility:0,retireAge:32};
 const a=[trad(1000)];
 expect(simulate(a,plan,0,45).years[1].p50).toBeCloseTo(1050);
 const draw=age=>simulate(a,{...plan,volatility:15,retireAge:age},0,50,43).years[1];
 expect(draw(35)).toEqual(draw(36));
});
