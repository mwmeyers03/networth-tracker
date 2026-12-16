/**
 * All rates in percentage points. Recurring spending and premiums in base-year
 * dollars. Salaries, withdrawal conversions and income overrides in nominal USD.
 *
 * projectLife(accounts,plan,taxDue=0) returns
 * {years, warnings:string[], fireYear, fireAge, target, progress, investable, taxDue,
 *  afterTax, cashAvailable, emergency, reserved, retirement, success, failureAge,
 *  sustainable, rates:[{rate,target,fireAge,spending}],paycheck}
 * years include opening year. retirement = row at retireAge; missing ages null.
 * row fields {year,age,retired,netWorth,real,investable,realInvestable,
 *   cash,taxable,traditional,roth,hsa,retirement,debt,equity,assets,interest,
 *   income,salary,partner,taxes,payroll,spending,housing,children,healthcare,
 *   subsidy,magi,relocation,contributions,growth,match,k401,ira,brokerage,
 *   hsaContribution,conversion,withdrawals,gains,basis,rothBasis,unlocked,
 *   taxableDraw,traditionalDraw,rothDraw,hsaDraw,shortfall,savingsRate,priceIndex}
 * paycheck {gross,k401,hsa,payroll,taxes,net,checks,perCheck} first year annual totals.
 * rates rate, progress, savingsRate in percentage points. Sustainable refers to
 * portfolio at retirement times chosen draw rate in real annual dollars.
 * simulate(accounts,plan,taxDue=0,trials=200,seed=42) and testHistory(accounts,plan,taxDue=0)
 * return {trials,successRate,years:[{year,age,p10,p50,p90}],worst,results}
 * percentile values are real net worth, successRate percentage. results is an array
 * of {start,success,failureAge,real} terminal real net worth; start is trial # or calendar year.
 * compareHousing(plan) => {years:[{year,rent,buy,interest,principal,balance,equity,
 *   renterWealth,ownerWealth,advantage}], upfront, payment, breakEven, advantage}
 * advantage positive favors purchase, breakEven first positive year or null.
 */
import { balance } from './finance';
import { observations } from './sequences';
import { calcTax, taxLimits, aca } from './tax';

export function defaultPlan(){
  return {
    baseYear:2026, age:30, retireAge:55, endAge:95, retirementSpend:60000, withdrawalRate:3.5,
    inflation:2, salary:70000, salaryGrowth:3, partnerSalary:0, partnerStart:0, partnerRetireAge:55,
    jointYear:0, paychecks:26, salaries:[], // [{year,salary,partner}] nominal overrides
    max401:true, k401Amount:0, maxRoth:true, iraAmount:0, brokerageMonthly:500,
    match:3, employer:0, vestYears:3, serviceYears:0, unvested:0,
    reserveMonths:4, movingReserve:0, otherReserve:0, investExcess:true,
    taxableBasis:null, rothBasis:null, annualConversion:0, conversionEnd:0,
    inclusiveSpend:true, livingFloor:0, compoundRates:false,halfYearAccess:false,
    taxableReturn:4, retirementReturn:5, postReturn:3, fees:0.1, dividendYield:1.5,
    useAllocation:false, usWeight:60, internationalWeight:30, bondWeight:10,
    usReturn:5, internationalReturn:4, bondReturn:1, cashReturn:0, volatility:15,
    currentRent:1000, nextRent:1100, currentSpending:2200, householdYear:0, householdMonth:1,
    expenses:[{category:'Rent',amount:1800},{category:'Healthcare',amount:0},{category:'Other',amount:1200}],
    buy:false, buyYear:2030, homePrice:300000, downPct:20, mortgageRate:6, term:30,
    propertyTax:1, insurance:1800, maintenance:1, hoa:0, closingPct:3, appreciation:3, sellingPct:6,
    births:[], preschool:1200, school:600, schoolAge:5, birthCost:4000, childHealth:0,
    collegeMonthly:0, leaveMonths:0, partnerLeaveMonths:0,
    state:'Current', stateRate:0, retirementStateRate:0,
    moveYear:0, destination:'Alternative', moveStateRate:0, moveRetirementRate:0,
    livingChange:0, housingChange:0, healthChange:0, moveCost:0, moveBenefit:0, repaymentYears:0,
    parentsUntil:26, employerPremium:0, deductible:0, medicalCosts:0, coinsurance:20, outOfPocketMax:0,
    hsaEligible:false, hsaAnnual:0, acaPremium:0, acaBenchmark:0, medicareAge:65, medicarePremium:0,
    events:[], // [{year,label,income,expense}] additional nominal wages and one-time outlays
  };
}
const pos = n => Math.max(n, 0);
const pct = n => n / 100;
const sum = list => list.reduce((a,b) => a + b, 0);
const allowed = (ok, name) => { if (!ok) throw Error('Check ' + name + '.'); };
const validText = (x,name) => {
  allowed(typeof x === 'string' && x.trim().length && x.length <= 100, name);
  return x.trim();
};
function validNum(value, name, low=0, high=1e12, whole=false){
  allowed(Number.isFinite(value) && (!whole || Number.isInteger(value)) &&
    value>=low && value<=high, name+' ('+low+' to '+high+')');
  return value;
}
function validList(array, name, clean){
  allowed(Array.isArray(array) && array.length <= 300, name);
  return Array.from(array, row => {
    allowed(row !== null && typeof row === 'object', name);
    return clean(row);
  });
}
const yearValue = (v,name) => validNum(v,name,1900,2300,true);
const percentFields = 'usWeight internationalWeight bondWeight fees dividendYield volatility propertyTax maintenance closingPct sellingPct downPct mortgageRate stateRate retirementStateRate moveStateRate moveRetirementRate coinsurance employer match'.split(' ');
const returnFields = 'salaryGrowth usReturn internationalReturn bondReturn cashReturn retirementReturn taxableReturn postReturn appreciation'.split(' ');
const rangeFields = {
  baseYear:[2026,2150,true], age:[18,99,true], retireAge:[19,115,true], endAge:[19,115,true],
  partnerRetireAge:[18,115,true], withdrawalRate:[0.01,100], inflation:[-10,25],
  paychecks:[1,366,true], householdMonth:[1,12,true], term:[1,60,true], schoolAge:[1,18,true],
  leaveMonths:[0,12], partnerLeaveMonths:[0,12], vestYears:[0,50,true], serviceYears:[0,100],
  parentsUntil:[0,100,true], medicareAge:[1,115,true], repaymentYears:[0,100],
  livingChange:[-100,1000], housingChange:[-100,1000], healthChange:[-100,1000],
  reserveMonths:[0,120],conversionEnd:[0,116,true],
};
export function validatePlanner(plan) {
  allowed(plan && typeof plan === 'object','plan');
  const result={};
  for(const [k,example] of Object.entries(defaultPlan())){
    // Preserve the stated meaning of older v3 scenarios.
    const value=plan[k]===undefined?({inclusiveSpend:false,livingFloor:0,compoundRates:false,conversionEnd:0,halfYearAccess:false})[k]:plan[k];
    if(Array.isArray(example)) continue;
    if(typeof example === 'string') result[k]=validText(value,k);
    else if(typeof example === 'boolean') {
      allowed(typeof value === 'boolean',k);
      result[k]=value;
    }
    else if(example === null && value === null) result[k]=null;
    else if((k.endsWith('Year') && k!=='baseYear') || k==='partnerStart')
      result[k]=value===0 ? 0 : yearValue(value,k);
    else if(percentFields.includes(k)) result[k]=validNum(value,k,0,100);
    else if(returnFields.includes(k)) result[k]=validNum(value,k,-99,100);
    else result[k]=validNum(value,k,...(rangeFields[k] || []));
  }
  allowed(result.age < result.retireAge && result.retireAge <= result.endAge,
    'retirement age after current age and no later than the final age');
  allowed(result.endAge-result.age <= observations.length, 'horizon of at most '+observations.length+' years');
  allowed(Math.abs(result.usWeight+result.internationalWeight+result.bondWeight-100)<1e-6,
    'asset allocation totals 100%');
  allowed(Array.isArray(plan.births) && plan.births.length<=100,'birth years');
  result.births=Array.from(plan.births,year=>yearValue(year,'birth year')).sort((a,b)=>a-b);
  result.salaries=validList(plan.salaries,'salaries', e=>({
    year:yearValue(e.year,'salary year'),salary:validNum(e.salary,'salary'),partner:validNum(e.partner,'partner salary'),
  })).sort((a,b)=>a.year-b.year);
  allowed(new Set(result.salaries.map(s=>s.year)).size===result.salaries.length,'unique salary years');
  result.expenses=validList(plan.expenses,'expenses', e=>({
    category:validText(e.category,'category'),amount:validNum(e.amount,'expense amount'),
  }));
  const categories=new Set(result.expenses.map(e=>e.category.toLowerCase()));
  allowed(categories.size===result.expenses.length,'unique household categories');
  result.events=validList(plan.events,'events', e=>({
    year:yearValue(e.year,'event year'), label:validText(e.label,'event name'),
    income:validNum(e.income,'event income'), expense:validNum(e.expense,'event expense'),
  }));
  return result;
}

function mix(p){
  return (p.usWeight*p.usReturn + p.internationalWeight*p.internationalReturn + p.bondWeight*p.bondReturn)/100;
}
function realFactor(rate,fees){return pos(1+pct(rate)) * (1-pct(fees));}
function price(p,year){return (1+pct(p.inflation))**(year-p.baseYear);}
const category = (p,name) => p.expenses.find(e=>e.category.toLowerCase()===name)?.amount ?? 0;
function moved(p,year){ return p.moveYear>0 && year>=p.moveYear; }
function rentPlan(p,year,index){
  const fraction = (!p.householdYear || year<p.householdYear) ? 0 :
    year===p.householdYear ? (13-p.householdMonth)/12 : 1;
  const separate=(1-fraction)*index/(1+pct(p.inflation));
  const rent=12*(p.nextRent*separate+category(p,'rent')*fraction*index);
  const allowance=12*category(p,'healthcare')*fraction*index;
  const other=pos(12*(p.currentSpending*separate+sum(p.expenses.map(e=>e.amount))*fraction*index)-rent-allowance);
  return {rent,allowance,other};
}
function mortgage(p,index,housingFactor){
  const value=p.homePrice*index*housingFactor;
  const down=value*pct(p.downPct), balance=value-down, monthly=pct(p.mortgageRate)/12;
  const payment=monthly ? balance*monthly/(-Math.expm1(-p.term*12*Math.log1p(monthly))) : balance/(p.term*12);
  const fees=value*pct(p.closingPct);
  return {value,balance,monthly,payment,upfront:down+fees,down,fees};
}
function houseYear(p,home,index,location){
  const start=home.balance;
  let interest=0;
  for(let m=0;m<12 && home.balance>0;m++){
    const charge=home.balance*home.monthly;
    interest+=charge;
    home.balance=pos(home.balance+charge-home.payment);
    if(home.balance<1e-6)home.balance=0;
  }
  const carry=home.value*pct(p.propertyTax+p.maintenance) + (p.insurance+p.hoa*12)*index*location;
  const principal=start-home.balance, buy=interest+principal+carry;
  home.value*=1+pct(p.appreciation);
  return {buy,interest,principal,balance:home.balance,equity:home.value*(1-pct(p.sellingPct))-home.balance};
}

// Annual end-of-year comparison, before investment taxes. Both households start
// with the same cash. The renter invests the upfront costs. Each invests any
// recurring cash advantage. Sale fees apply at each hypothetical exit.
export function compareHousing(plan){
  const p=validatePlanner(plan), start=Math.max(p.baseYear+1,p.buyYear);
  const home=mortgage(p,price(p,start),moved(p,start)?1+pct(p.housingChange):1);
  const years=[];
  let breakEven=null, renterWealth=home.upfront, ownerFund=0;
  const growth=realFactor(p.useAllocation?mix(p):p.taxableReturn,p.fees)*(1+pct(p.inflation));
  for(let year=start;year<start+p.term;year++){
    const index=price(p,year), location=moved(p,year)?1+pct(p.housingChange):1;
    const costs=houseYear(p,home,index,location), rent=rentPlan(p,year,index).rent*location;
    renterWealth=renterWealth*growth+pos(costs.buy-rent);
    ownerFund=ownerFund*growth+pos(rent-costs.buy);
    const ownerWealth=costs.equity+ownerFund, advantage=ownerWealth-renterWealth;
    if(breakEven===null && advantage>0) breakEven=year;
    years.push({year,...costs,rent,renterWealth,ownerWealth,advantage});
  }
  return {years,upfront:home.upfront,payment:home.payment,breakEven,advantage:years[years.length-1].advantage};
}

// IRS 590-B ch. 1, Table III and Roth distribution ordering in ch. 2.
// https://www.irs.gov/publications/p590b
// https://www.irs.gov/irb/2026-06_IRB
const divisors=[27.4,26.5,25.5,24.6,23.7,22.9,22,21.1,20.2,19.4,18.5,17.7,16.8,16,
  15.2,14.4,13.7,12.9,12.2,11.5,10.8,10.1,9.5,8.9,8.4,7.8,7.3,6.8,6.4,6,5.6,5.2,
  4.9,4.6,4.3,4.1,3.9,3.7,3.5,3.4,3.3,3.1,3,2.9,2.8,2.7,2.5,2.3,2.0];
function requiredDraw(p,age,traditional){
  const born=p.baseYear-p.age;
  const first=born>=1960?75:born>=1951?73:72;
  return age<first?0:traditional/divisors[age-72];
}
// 2027 statutory limits, then CPI-scaled assumptions. Regular contributions only.
// https://www.irs.gov/irb/2026-48_irb
// https://www.irs.gov/instructions/i8606
function rothLimit(joint,magi,comp,limits) {
  const start=joint?limits.rothJointStart:limits.rothStart;
  const end=joint?limits.rothJointEnd:limits.rothEnd;
  if(magi>=end || comp<=0) return 0;
  const amount=Math.min(limits.ira,comp);
  if(magi<=start)return amount;
  return Math.min(amount,Math.max(200,Math.ceil((amount*(end-magi)/(end-start))/10)*10));
}
function opening(accounts,p,taxDue){
  const v={cash:0,taxable:0,traditional:0,roth:0,hsa:0,other:0,loans:[]};
  for(const a of accounts){
    const value=balance(a);
    if(a.type==='debt')v.loans.push({balance:value,rate:pct(a.apr)/12,payment:a.payment});
    else if(a.type==='cash')v.cash+=value;
    else if(a.type==='investment')v.taxable+=value;
    else if(a.type==='retirement')v[a.subtype||'traditional']+=value;
    else v.other+=value;
  }
  const debt=sum(v.loans.map(l=>l.balance));
  const retirement=v.traditional+v.roth+v.hsa;
  const assets=v.cash+v.taxable+retirement+v.other;
  const afterTax=assets-debt-taxDue;
  const emergency=Math.max(p.currentSpending,p.nextRent)*p.reserveMonths;
  const reserved=emergency+p.movingReserve+p.otherReserve+taxDue;
  const cashAvailable=pos(v.cash-reserved);
  const unvested=p.serviceYears>=p.vestYears?0:Math.min(p.unvested,v.traditional);
  const investable=afterTax-v.other-unvested;
  const basis=p.taxableBasis??0, rothBasis=p.rothBasis??0;
  const initial={year:p.baseYear,age:p.age,retired:false,netWorth:afterTax,real:afterTax,
    investable,realInvestable:investable,cash:v.cash,taxable:v.taxable,traditional:v.traditional,
    roth:v.roth,hsa:v.hsa,retirement,debt:debt+taxDue,equity:0,assets,interest:0,income:0,
    salary:0,partner:0,taxes:0,payroll:0,spending:0,living:0,housing:0,children:0,healthcare:0,subsidy:0,
    magi:0,relocation:0,contributions:0,growth:0,match:0,k401:0,ira:0,brokerage:0,hsaContribution:0,
    conversion:0,withdrawals:0,gains:0,basis,rothBasis,unlocked:0,taxableDraw:0,traditionalDraw:0,
    rothDraw:0,hsaDraw:0,shortfall:0,savingsRate:0,priceIndex:1,reserved,cashAvailable,unvested,
    dividends:0,rmd:0,repayment:0,loanPayment:0,fees:0};
  return {...v,basis,rothBasis,unvested,initial,taxDue,afterTax,investable,cashAvailable,emergency,reserved};
}
function growthFactors(p,retired,n,path) {
  if(path?.historical !== undefined){
    const [,stocks,bonds,cash,cpi]=observations[path.historical+n-1];
    // Replay historical real returns at the plan's inflation rate. Wages,
    // limits, taxes and nominal obligations stay on one coherent dollar scale.
    const index=1+pct(p.inflation),adjust=index/(1+pct(cpi));
    const nominal=(1+pct((stocks*(p.usWeight+p.internationalWeight)+bonds*p.bondWeight)/100))*adjust;
    return {index,taxable:nominal,retirement:nominal,cash:(1+pct(cash))*adjust};
  }
  const shock=path?.random?path.random()*p.volatility:0;
  const index=1+pct(p.inflation);
  const factor=rate=>{
    const gross=1+pct(retired?p.postReturn:p.useAllocation?mix(p):rate);
    if(!p.compoundRates||!path?.random||!p.volatility)return pos(gross+pct(shock))*index;
    // Lognormal gross return with the chosen geometric mean and arithmetic SD.
    const v=(pct(p.volatility)/gross)**2;
    const sigma=Math.sqrt(Math.log((1+Math.sqrt(1+4*v))/2));
    return gross*Math.exp(sigma*shock/p.volatility)*index;
  };
  return {index,taxable:factor(p.taxableReturn),retirement:factor(p.retirementReturn),cash:(1+pct(p.cashReturn))*index};
}
function loanYear(loans){
  let loanPayment=0,interest=0;
  for(const loan of loans){
    for(let i=0;i<12 && loan.balance>0;i++){
      const cost=Math.round(loan.balance*loan.rate*100)/100;
      const paid=Math.min(loan.balance+cost,loan.payment);
      interest+=cost; loanPayment+=paid;
      loan.balance=pos(loan.balance+cost-paid);
    }
  }
  return {balance:sum(loans.map(l=>l.balance)),loanPayment,interest};
}
function employment(p,year,age,retired){
  const row=p.salaries.filter(s=>s.year<=year).pop();
  const growth=(1+pct(p.salaryGrowth))**(year-(row?.year??p.baseYear));
  const partnerGrowth=(1+pct(p.salaryGrowth))**Math.max(0,year-(row?.year??p.partnerStart));
  const partnerOn=p.partnerStart>0 && year>=p.partnerStart && age<p.partnerRetireAge;
  const birth=p.births.includes(year);
  const salary=retired?0:(row?.salary??p.salary)*growth*(birth?1-p.leaveMonths/12:1);
  const partner=partnerOn?(row?.partner??p.partnerSalary)*partnerGrowth*(birth?1-p.partnerLeaveMonths/12:1):0;
  const events=p.events.filter(e=>e.year===year);
  const benefit=p.moveYear===year && !retired?p.moveBenefit:0;
  const wages=salary+sum(events.map(e=>e.income))+benefit;
  return {salary,partner,wages,income:wages+partner,expense:sum(events.map(e=>e.expense)),benefit};
}
function familyCosts(p,year,index,move,age,retired) {
  const ages=p.births.map(b=>year-b).filter(a=>a>=0 && a<18);
  const dependents=ages.filter(a=>a<17).length;
  const housingFactor=move?1+pct(p.housingChange):1;
  const livingFactor=move?1+pct(p.livingChange):1;
  const medicalFactor=move?1+pct(p.healthChange):1;
  const children=index*sum(ages.map(a=>12*((a<p.schoolAge?p.preschool:p.school)*livingFactor+
    p.childHealth*medicalFactor+p.collegeMonthly)+(a===0?p.birthCost:0)));
  const {other,rent,allowance}=rentPlan(p,year,index);
  const living=(retired?pos(p.retirementSpend*index-rent-allowance):other)*livingFactor;
  const medicare=age>=p.medicareAge, underParent=age<p.parentsUntil;
  const market=!medicare && !underParent && retired;
  const premium=(medicare?p.medicarePremium:underParent?0:market?p.acaPremium:p.employerPremium)*index;
  const out=(Math.min(p.deductible,p.medicalCosts)+pct(p.coinsurance)*pos(p.medicalCosts-p.deductible));
  const oop=(p.outOfPocketMax?Math.min(out,p.outOfPocketMax):out)*index;
  return {dependents,size:ages.length+1,housingFactor,medicalFactor,market,living,
    premium:premium*medicalFactor,children,rent:rent*housingFactor,allowance:allowance*medicalFactor,
    oop:oop*medicalFactor};
}

// Balances grow once at the start of each model year. Contributions, draws,
// income and purchases then settle at year-end. Cash earmarked for prior taxes
// is removed before any returns. A negative cash balance carries unmet costs,
// never unrecorded borrowing or automatic sales of home equity.
function pathYears(v,p,path){
  const years=[v.initial];
  let {cash,taxable,traditional,roth,hsa,basis,rothBasis,unvested}=v;
  const loans=v.loans.map(l=>({...l}));
  let home, unlocked=0, priceIndex=1, movePaid=0, service=p.serviceYears;
  const ladder=new Map(), inflation=pct(p.inflation);
  cash-=v.taxDue;
  let failureAge=null;
  for(let n=1;n<=p.endAge-p.age;n++){
    const age=p.age+n, year=p.baseYear+n, retired=age>=p.retireAge;
    const move=moved(p,year), joint=p.jointYear>0 && year>=p.jointYear;
    const factors=growthFactors(p,retired,n,path);
    priceIndex*=factors.index;
    const stateRate=pct(move?(retired?p.moveRetirementRate:p.moveStateRate):(retired?p.retirementStateRate:p.stateRate));
    const rmd=requiredDraw(p,age,pos(traditional-unvested));
    const dividends=taxable*pct(p.dividendYield);
    const interest=pos(cash)*(factors.cash-1);
    const startAssets=taxable+traditional+roth+hsa;
    const fees=pct(p.fees)*(taxable*factors.taxable+(traditional+roth+hsa)*factors.retirement);
    const fee=1-pct(p.fees);
    taxable*=factors.taxable*fee;
    traditional*=factors.retirement*fee;
    unvested*=factors.retirement*fee;
    roth*=factors.retirement*fee;
    hsa*=factors.retirement*fee;
    const growth=taxable+traditional+roth+hsa-startAssets+interest;
    basis+=dividends; // reinvestment already included in total returns
    cash+=interest;
    const {salary,partner,wages,income,expense,benefit}=employment(p,year,age,retired);
    const f=familyCosts(p,year,priceIndex,move,age,retired);
    if(benefit) movePaid=benefit;
    const repay=year>p.moveYear && year-p.moveYear<p.repaymentYears && age===p.retireAge?movePaid:0;
    const relocation=(year===p.moveYear?p.moveCost*priceIndex:0)+repay;
    const loan=loanYear(loans);
    let housing=f.rent, down=0, mortgageInterest=0, principal=0, purchaseCosts=0;
    if(p.buy && year===Math.max(p.buyYear,p.baseYear+1)){
      home=mortgage(p,priceIndex,f.housingFactor);
      down=home.down;
      purchaseCosts=home.fees;
    }
    if(home){
      const costs=houseYear(p,home,priceIndex,f.housingFactor);
      housing=costs.buy+purchaseCosts;
      mortgageInterest=costs.interest;
      principal=costs.principal;
    }
    const limit=taxLimits(year,inflation);
    let hsaContribution=p.hsaEligible && !retired && age>=p.parentsUntil && age<p.medicareAge ?
      Math.min(p.hsaAnnual,(joint||f.size>1?limit.hsaFamily:limit.hsaSingle),salary):0;
    let k401=Math.min(pos(salary-hsaContribution),limit.k401,p.max401?limit.k401:p.k401Amount);
    if(!retired && salary>0) service++;
    let forfeited=0;
    if(service>=p.vestYears)unvested=0;
    else if(retired){forfeited=unvested;traditional-=unvested;unvested=0;}
    unlocked+=ladder.get(year)||0;
    const required=Math.min(traditional,rmd);
    let traditionalDraw=required;
    traditional-=traditionalDraw;
    const conversion=retired&&(!p.conversionEnd||age<p.conversionEnd)?Math.min(traditional,p.annualConversion):0;
    traditional-=conversion;
    roth+=conversion;
    ladder.set(year+5,conversion);
    let gains=0,taxableDraw=0,rothDraw=0;
    const hsaDraw=Math.min(hsa,f.oop); // modeled non-premium qualified bills only
    hsa-=hsaDraw;
    const fixed=expense+f.children+housing+relocation+loan.loanPayment;
    const incomeBase=cash+income+hsaDraw-down-fixed;
    const budgetIndex=priceIndex,benchmark=p.acaBenchmark*priceIndex*f.medicalFactor;
    const partnerTax=!joint && partner ? calcTax({year,wages:partner,stateRate,inflation}) : null;
    function settle(){
      const t=calcTax({year,status:joint?'joint':'single',jobs:joint?[{spouse:true,wages:partner}]:[],
        wages:wages-k401,ssWages:wages,medicareWages:wages,hsa:hsaContribution,
        interest:pos(interest),dividends,gains,ordinary:traditionalDraw,conversion,stateRate,inflation,dependents:f.dependents});
      const payroll=t.payroll+(partnerTax?.payroll||0), taxes=t.total+(partnerTax?.total||0);
      const subsidy=f.market?aca({year,magi:t.magi,size:f.size+(joint?1:0),premium:f.premium,
        benchmark,inflation}).subsidy:0;
      const healthcare=(f.premium?f.premium-subsidy:f.allowance)+f.oop;
      const living=retired&&p.inclusiveSpend?
        Math.max(p.livingFloor*budgetIndex*12*(move?1+pct(p.livingChange):1),p.retirementSpend*budgetIndex-housing-f.children-healthcare-loan.loanPayment):f.living;
      return {taxes,payroll,magi:t.magi,healthcare,subsidy,living,
        available:incomeBase-living+taxableDraw+rothDraw+traditionalDraw-
          k401-hsaContribution-payroll-taxes-healthcare};
    }
    // Optional payroll deferrals cannot create a deficit requiring a sale.
    let result=settle();
    for(let retry=0;retry<40 && result.available < -0.000001 && (k401||hsaContribution);retry++){
      const reduce=retry===39?k401+hsaContribution:-result.available;
      hsaContribution=pos(hsaContribution-pos(reduce-k401));
      k401=pos(k401-reduce);
      result=settle();
    }
    // Sales change gains, which can change subsidy and tax. Recompute until all
    // costs are funded or accessible balances run out. Do not count conversion
    // dollars as spending, taxable gains as income twice, or draw Roth earnings
    // early. Optional sensitivity treats 59½ as halfway through the age-59 row.
    // Eligible draws may cover up to half of recurring expenses in that row.
    let lateAccess=age===59&&p.halfYearAccess?
      (result.living+result.healthcare+housing+f.children+loan.loanPayment)/2:0;
    for(let pass=0;pass<80 && result.available < -0.000001;pass++){
      let need=-result.available;
      if(taxable>0){
        const sale=Math.min(need,taxable), removed=basis*(sale/taxable);
        taxable-=sale; basis=pos(basis-removed); gains+=sale-removed;
        taxableDraw+=sale; need-=sale;
      }
      if(need>0&&lateAccess>0){
        const draw=Math.min(need,roth,rothBasis+unlocked);
        const regular=Math.min(rothBasis,draw);
        rothBasis-=regular;unlocked=pos(unlocked-(draw-regular));
        roth-=draw;rothDraw+=draw;need-=draw;
      }
      if(need>0 && (age>=60||lateAccess>0)){
        const draw=Math.min(need,traditional,age>=60?Infinity:lateAccess);
        if(age<60)lateAccess-=draw;
        traditional-=draw; traditionalDraw+=draw; need-=draw;
      }
      if(need>0){
        const draw=Math.min(need,roth,age>=60?roth:rothBasis+unlocked+lateAccess);
        if(age<60)lateAccess=pos(lateAccess-pos(draw-rothBasis-unlocked));
        const regular=Math.min(rothBasis,draw);
        rothBasis-=regular;unlocked=pos(unlocked-(draw-regular));
        roth-=draw; rothDraw+=draw;
        need-=draw;
      }
      if(need>=-result.available) break;
      result=settle();
    }
    const {taxes,payroll,healthcare,subsidy,magi,living}=result;
    cash=Math.abs(result.available)<0.000001?0:result.available;
    const shortfall=pos(-cash);
    if(shortfall && failureAge===null)failureAge=age;
    const spending=fixed+living+healthcare;
    const limitScale=(1+inflation)**Math.max(0,year-2027);
    const covered=Math.min(salary,375000*limitScale);
    const match=Math.min(pos(75000*limitScale-k401),pos(salary-k401),
      Math.min(covered*pct(p.match),k401)+covered*pct(p.employer));
    traditional+=k401+match;
    if(service<p.vestYears) unvested+=match;
    hsa+=hsaContribution;
    const emergency=p.reserveMonths*(living+housing-purchaseCosts+f.children+healthcare+loan.loanPayment)/12;
    const reserved=emergency+(move?0:p.movingReserve)+p.otherReserve;
    const eligible=rothLimit(joint,magi-conversion,wages-k401+(joint?partner:0),limit);
    const ira=retired?0:Math.min(pos(cash-reserved),eligible,p.maxRoth?limit.ira:p.iraAmount);
    cash-=ira; roth+=ira; rothBasis+=ira;
    const brokerage=Math.min(pos(cash-reserved),p.investExcess?Infinity:retired?0:12*p.brokerageMonthly);
    taxable+=brokerage; basis+=brokerage; cash-=brokerage;
    // An independent, already-taxed deposit for the savings-only experiment.
    // It cannot fund a cash shortfall earlier in its own contribution year.
    if(!retired && path?.deposit){
      const extra=path.deposit*priceIndex;
      taxable+=extra; basis+=extra;
    }
    const contributions=k401+ira+brokerage+hsaContribution+match;
    const withdrawals=taxableDraw+traditionalDraw+rothDraw+hsaDraw;
    const retirement=traditional+roth+hsa;
    const equity=home?home.value-home.balance:0;
    const assets=pos(cash)+v.other+taxable+retirement+(home?.value||0);
    const debt=loan.balance+(home?.balance||0)+shortfall;
    const netWorth=assets-debt, investable=netWorth-equity-v.other-unvested;
    const savingsRate=income>0?100*(income-taxes-payroll-spending)/income:0;
    years.push({year,age,retired,netWorth,real:netWorth/priceIndex,investable,realInvestable:investable/priceIndex,
      cash,taxable,traditional,roth,hsa,retirement,debt,equity,assets,interest:loan.interest,cashInterest:interest,
      income,salary,partner,taxes,payroll,living,
      spending,housing,children:f.children,healthcare,subsidy,magi,relocation,contributions,growth,match,k401,ira,
      brokerage,hsaContribution,conversion,withdrawals,gains,basis,rothBasis,unlocked,taxableDraw,traditionalDraw,
      rothDraw,hsaDraw,shortfall,savingsRate,priceIndex,reserved,cashAvailable:pos(cash-reserved),unvested,
      dividends,rmd:required,repayment:repay,loanPayment:loan.loanPayment,fees,forfeited,down,benefit,
      mortgageInterest,principal,purchaseCosts,emergency,brokerageGap:retired?0:pos(12*p.brokerageMonthly-brokerage)});
  }
  return {years,success:failureAge===null,failureAge};
}

function notices(p,v,years){
  const warnings=[];
  const retired=years.filter(y=>y.retired);
  if(p.inclusiveSpend){
    const low=Math.min(...retired.map(y=>y.living/y.priceIndex/12));
    warnings.push('The all-in budget leaves as little as $'+Math.round(low).toLocaleString('en-US')+' a month in opening-year dollars after housing, children, healthcare and debt payments. Review the living-cost floor. Taxes, one-time events and moving costs are separate.');
    if(retired.some(y=>y.spending/y.priceIndex>p.retirementSpend+.01))warnings.push('Required costs or one-time expenses exceed the retirement spending target in some years.');
  }else warnings.push('Children are added to retirement spending. Healthcare replaces the budget allowance. Check Retirement settings to use an all-in budget.');
  if(v.taxable>0 && p.taxableBasis===null) warnings.push('Cost basis unknown. Opening brokerage sales use zero basis until you supply it.');
  if(v.roth>0 && p.rothBasis===null) warnings.push('Roth contribution history unknown. No opening Roth funds available early until you enter basis.');
  if(v.loans.some(l=>l.balance && !l.payment)) warnings.push('A debt has no payment. Its balance remains outstanding and any interest compounds.');
  if(!p.employerPremium || !p.acaPremium || !p.medicarePremium) warnings.push('Missing premiums use the household allowance. Medical costs are added separately. Verify costs before relying on the plan.');
  if(!p.acaBenchmark || !p.acaPremium) warnings.push('ACA credit needs both premiums. Unspecified amounts receive no modeled subsidy.');
  if(!p.medicalCosts) warnings.push('Non-premium medical spending is set to zero. Review deductible, annual claims and out-of-pocket limit.');
  if(!p.outOfPocketMax && p.medicalCosts) warnings.push('No annual cap applied to modeled medical expenses.');
  if(v.unvested || (p.vestYears && p.serviceYears<p.vestYears)) warnings.push('Vesting uses a cliff. Confirm opening unvested amount, service years and employer terms.');
  if(p.partnerStart) warnings.push('Partner earnings are pooled from the start year. Separate single returns until joint filing. No partner retirement contributions are assumed.');
  if(p.partnerStart && (!p.householdYear || p.householdYear>p.partnerStart)) warnings.push('Partner earnings start before the shared budget. Include their separate costs for those years or change the pooling year.');
  if(p.partnerStart && p.jointYear && p.partnerRetireAge>p.retireAge) warnings.push('Check eligibility for marketplace support if a working spouse offers household coverage.');
  if(p.partnerStart && p.salaries.some(s=>s.year>=p.partnerStart && !s.partner)) warnings.push('A scheduled zero salary overrides the partner starting amount. Review the salary schedule.');
  if(p.currentRent!==p.nextRent) warnings.push('Opening rent is a baseline. The first full forecast year uses the next rent included in monthly spending.');
  if(p.moveYear) warnings.push('Destination rates are editable estimates, not state law. Check moving costs, benefit taxability and clawback terms.');
  if(p.buy && p.moveYear>p.buyYear) warnings.push('The home stays on the balance sheet after relocation. Add a separate scenario for a sale.');
  if(p.currentSpending<p.nextRent)warnings.push('First-year spending is below rent. Housing takes precedence.');
  if(p.householdYear && !category(p,'rent'))warnings.push('No shared rent specified. Include a Rent budget category.');
  const misses=years.filter(y=>y.brokerageGap>0.005);
  if(misses.length)warnings.push('Cash after reserves falls below the annual brokerage target in '+misses.length+' working year(s), starting in '+misses[0].year+'.');
  if(years.some(y=>!y.retired && y.cash+0.005<y.reserved))warnings.push('Cash falls below the reserve target. Reserves constrain brokerage and Roth deposits, but are available to meet expenses.');
  if(p.investExcess)warnings.push('All cash above reserves after Roth contributions goes to brokerage. The monthly target is a comparison floor.');
  if(years.some(y=>y.shortfall)) warnings.push('An unfunded year occurs. Later values carry the unresolved gap as negative cash, without financing costs.');
  if(years.some(y=>y.retired && y.age<60 && y.shortfall && y.traditional>0)) warnings.push('The early-retirement bridge runs short despite inaccessible traditional funds. Review conversions and taxable savings.');
  warnings.push('Federal thresholds after 2027 are inflation scenarios. Regular contributions only. No Social Security benefits, pension, investment-loss carryforwards or early withdrawal penalties are assumed.');
  return warnings;
}
function setup(accounts,plan,taxDue){
  const p=validatePlanner(plan);
  allowed(Number.isFinite(taxDue),'estimated tax due');
  return {p,v:opening(accounts,p,pos(taxDue))};
}
export function projectLife(accounts,plan,taxDue=0){
  const {p,v}=setup(accounts,plan,taxDue);
  const output=pathYears(v,p);
  const {years}=output;
  const retirement=years[p.retireAge-p.age], retirementStart=years[p.retireAge-p.age-1];
  // Compare the user's retirement date with a continued-work counterfactual.
  // This is a gross portfolio threshold, not a tax or bridge feasibility test.
  const throughWork=pathYears(v,{...p,retireAge:p.endAge+1}).years;
  const target=p.retirementSpend/pct(p.withdrawalRate);
  const reached=threshold=>throughWork.find(y=>y.realInvestable>=threshold);
  const fire=reached(target);
  const rates=[3,3.25,3.5,4].map(rate=>{
    const threshold=p.retirementSpend/pct(rate);
    return {rate,target:threshold,fireAge:reached(threshold)?.age??null,
      spending:pos(retirementStart.realInvestable)*pct(rate)};
  });
  const first=years[1], net=first.income-first.k401-first.hsaContribution-first.payroll-first.taxes;
  const paycheck={gross:first.income,k401:first.k401,hsa:first.hsaContribution,payroll:first.payroll,
    taxes:first.taxes,net,checks:p.paychecks,perCheck:net/p.paychecks};
  return {...output,warnings:notices(p,v,years),fireAge:fire?.age??null,fireYear:fire?.year??null,
    target,progress:target?100*v.investable/target:100,investable:v.investable,taxDue:v.taxDue,
    afterTax:v.afterTax,cashAvailable:v.cashAvailable,emergency:v.emergency,reserved:v.reserved,retirement,
    retirementStart,sustainable:pos(retirementStart.realInvestable)*pct(p.withdrawalRate),rates,paycheck,
    rentChange:p.nextRent-p.currentRent};
}

function normal(seed){
  let value=seed>>>0;
  function uniform(){
    value=(Math.imul(1664525,value)+1013904223)>>>0;
    return (value+.5)/4294967296;
  }
  return ()=>Math.sqrt(-2*Math.log(uniform()))*Math.cos(Math.PI*2*uniform());
}
function* trialSteps(p,v,trials,random){
  const columns=Array.from({length:p.endAge-p.age+1},()=>[]);
  const results=[];
  for(let i=0;i<trials;i++){
    if(i && i%40===0)yield i;
    const {years,success,failureAge}=pathYears(v,p,random?{random}:{historical:i});
    years.forEach((row,n)=>columns[n].push(row.real));
    const gap=failureAge==null?null:years[failureAge-p.age];
    const blocked=!!gap && gap.age<60 && (gap.traditional+gap.roth)>gap.shortfall;
    results.push({start:random?i+1:observations[i][0],success,failureAge,blocked,real:years[years.length-1].real});
  }
  const years=columns.map((xs,j)=>{
    xs.sort((a,b)=>a-b);
    function percentile(f){
      const k=(trials-1)*f, i=Math.floor(k);
      return xs[i]+(xs[Math.ceil(k)]-xs[i])*(k-i);
    }
    return {age:p.age+j,year:p.baseYear+j,p10:percentile(.1),p50:percentile(.5),p90:percentile(.9)};
  });
  const worst=results.reduce((w,r)=>w.real<=r.real?w:r);
  return {trials,successRate:100*results.filter(r=>r.success).length/trials,years,worst,results};
}
function finish(steps){
  let step;
  do {step=steps.next()}while(!step.done);
  return step.value;
}
export function simulate(accounts,plan,taxDue=0,trials=200,seed=42){
  return finish(simulationSteps(accounts,plan,taxDue,trials,seed));
}
// Count only, without building/sorting the chart columns. Complete every year
// even after a gap so a trial uses the same random draws in every comparison.
export function* targetSteps(accounts,plan,taxDue,trials,seed,deposit=0){
  const {p,v}=setup(accounts,plan,taxDue);
  validNum(trials,'trials',1,10000,true);
  validNum(seed,'seed',0,4294967295,true);
  validNum(deposit,'additional savings');
  const random=normal(seed);
  let funded=0;
  for(let i=0;i<trials;i++){
    if(i && i%40===0)yield i;
    if(pathYears(v,p,{random,deposit}).success)funded++;
  }
  return funded;
}
export function simulationSteps(accounts,plan,taxDue=0,trials=200,seed=42){
  const {p,v}=setup(accounts,plan,taxDue);
  validNum(trials,'trials',1,10000,true);
  validNum(seed,'seed',0,4294967295,true);
  return trialSteps(p,v,trials,normal(seed));
}
export function testHistory(accounts,plan,taxDue=0){
  const {p,v}=setup(accounts,plan,taxDue);
  return finish(trialSteps(p,v,observations.length-(p.endAge-p.age)+1,null));
}
