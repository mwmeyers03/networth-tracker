import {defaultPlan,simulate,targetSteps,projectLife} from './planner';
import {solveGoal,salaryPlan,payLedger} from './goal';
const finish=g=>{let r;do r=g.next();while(!r.done);return r.value};
const plan={...defaultPlan(),baseYear:2026,age:30,endAge:36,retireAge:34,partnerRetireAge:34,partnerStart:2028,salary:0,partnerSalary:20000,retirementSpend:20000,currentSpending:0,nextRent:0,fees:0,max401:false,maxRoth:false,match:0,employer:0,dividendYield:0,reserveMonths:0,postReturn:0,taxableReturn:0,salaryGrowth:0,volatility:0,inflation:0};
test('three equal year-end taxable deposits meet three flat withdrawals with no other household income',()=>{
 const p={...plan,partnerStart:0};
 const r=finish(solveGoal([],p,0,{trials:10}));
 expect(r.deposit).toMatchObject({amount:20000,prior:19000,below:0,funded:10});
 expect(r.pay.amount).toBeGreaterThan(20000);
 expect(simulate([],r.ledger.updated,0,10).successRate).toBe(100);
 expect(r.ledger.rows).toHaveLength(3);
});
test('salaries respect inflation, delayed partner, annual overrides and leave',()=>{
 const p={...plan,leaveMonths:6,births:[2027],inflation:10,salaries:[{year:2028,salary:60000,partner:50000},{year:2030,salary:0,partner:0}]};
 const orig=JSON.stringify(p);
 const updated=salaryPlan(p,10000);
 expect(updated.salaries[0].salary).toBeCloseTo(11000);
 expect(updated.salaries[1].salary).toBeCloseTo(66050);
 expect(updated.salaries[1].partner).toBeCloseTo(56050);
 expect(updated.salaries[2].partner).toBeCloseTo(56655);
 expect(updated.salaries[3].salary).toBe(0);
 expect(projectLife([],updated).years[1].salary).toBeCloseTo(5500);
 expect(JSON.stringify(p)).toBe(orig);
});
test('count agrees exactly with chart engine with common seed and nonzero volatility',()=>{
 const p={...plan,volatility:22,partnerSalary:31500};
 const rate=simulate([],p,0,100,243).successRate;
 expect(finish(targetSteps([],p,0,100,243))).toBeCloseTo(rate);
});
test('baseline funded, cap reached, no saving years and inconsistent stop dates',()=>{
 expect(finish(solveGoal([],{...plan,retirementSpend:0},0,{trials:1})).pay.amount).toBe(0);
 expect(finish(solveGoal([],plan,0,{trials:1,ceiling:1000})).deposit.amount).toBeNull();
 expect(()=>finish(solveGoal([],{...plan,retireAge:31},0))).toThrow(/saving years/);
 expect(()=>finish(solveGoal([],{...plan,partnerRetireAge:35},0))).toThrow(/same retirement/);
});
test('salary case excludes employer deposits and redeployed cash from new savings',()=>{
 const cash=[{type:'cash',id:'c',name:'c',history:[{date:'2026-01-02',amount:50000}]}];
 const {rows}=payLedger(cash,{...plan,employer:6},0,50000,.5);
 expect(rows[0].saving).toBeCloseTo(rows[0].pay-rows[0].tax);
 expect(rows[0].brokerage-rows[0].saving).toBeCloseTo(50000);
 expect(rows[0].match).toBeCloseTo(3000);
});

test('a specific raise is evaluated against the original model and can be replayed',()=>{
 const r=finish(solveGoal([],plan,0,{mode:'offer',offer:14500,trials:30,seed:12}));
 expect(r.deposit).toBeNull();
 expect(r.pay.amount).toEqual(14500);
 expect(r.pay.funded).toEqual(simulate([],r.ledger.updated,0,30,12).results.filter(x=>x.success).length);
});
