import {validatePlanner,projectLife,targetSteps} from './planner';

// Preserve the input schedule and its nominal growth between explicit rows.
// The pay increment is a real annual salary offer, before any unpaid leave.
export function salaryPlan(plan,annual,share=.5){
  const p=validatePlanner(plan);
  if(!Number.isFinite(annual)||annual<0||!(share>=0&&share<=1))throw Error('Invalid wage increment or split.');
  if(!annual)return p;
  const first=p.baseYear+1,stop=p.baseYear+p.retireAge-p.age;
  const rows=p.salaries.filter(r=>r.year<first||r.year>=stop);
  for(let year=first;year<stop;year++){
    const prev=p.salaries.filter(s=>s.year<=year).pop();
    const rate=1+p.salaryGrowth/100;
    const base=(prev?.salary??p.salary)*rate**(year-(prev?.year??p.baseYear));
    const partner=(prev?.partner??p.partnerSalary)*rate**Math.max(0,year-(prev?.year??p.partnerStart));
    const jointly=p.partnerStart>0 && year>=p.partnerStart && p.age+year-p.baseYear<p.partnerRetireAge && partner>0;
    const bump=annual*(1+p.inflation/100)**(year-p.baseYear);
    const second=jointly?bump*(1-share):0;
    rows.push({year,salary:base+(bump-second),partner:partner+second});
  }
  return validatePlanner({...p,salaries:rows});
}

export const saved=y=>y.income-y.payroll-y.taxes-y.spending;
export function payLedger(accounts,plan,taxDue,amount,share){
  const updated=salaryPlan(plan,amount,share);
  const ref=projectLife(accounts,plan,taxDue),solved=projectLife(accounts,updated,taxDue);
  const rows=solved.years.slice(1,plan.retireAge-plan.age).map((y,i)=>{
    const b=ref.years[i+1];
    return {year:y.year,age:y.age,index:y.priceIndex,yourPay:y.salary,partnerPay:y.partner,
      pay:y.income,basePay:b.income,tax:y.taxes+y.payroll,spending:y.spending,
      saving:saved(y),baselineSaving:saved(b),extraSaving:saved(y)-saved(b),match:y.match,
      retirement:y.k401+y.ira+y.hsaContribution,brokerage:y.brokerage};
  });
  return {updated,rows,start:solved.retirementStart.realInvestable};
}

export function* solveGoal(accounts,plan,taxDue,opts={}){
  const {target=90,trials=500,seed=42,share=.5,mode='both',offer=0,step=1000,ceiling=2000000}=opts;
  const p=validatePlanner(plan);
  if(!(target>0&&target<=100)||!Number.isInteger(step)||step<1||ceiling<step||!Number.isFinite(ceiling)
      ||!['pay','deposit','both','offer'].includes(mode)||!Number.isFinite(share)||share<0||share>1)
    throw Error('Check probability, salary split and search bounds.');
  if(p.retireAge<=p.age+1)throw Error('There are no full saving years before retirement. Try a later retirement age.');
  if(p.partnerStart&&p.partnerRetireAge!==p.retireAge)throw Error('Choose the same retirement date for both people.');
  const needed=Math.ceil(target*trials/100-1e-9);
  const observations=[];
  function* count(kind,amount){
    const candidate=kind==='pay'?salaryPlan(p,amount,share):p;
    const gen=targetSteps(accounts,candidate,taxDue,trials,seed,kind==='deposit'?amount:0);
    let next;
    do{
      next=gen.next();
      if(!next.done)yield {kind,amount,completed:next.value,observations};
    }while(!next.done);
    observations.push({kind,amount,funded:next.value});
    yield {kind,amount,completed:trials,observations};
    return next.value;
  }
  const baseline=yield* count('base',0);
  function* search(kind){
    if(baseline>=needed)return {amount:0,funded:baseline};
    const cap=Math.floor(ceiling/step);
    let a=0,b=Math.min(cap,Math.ceil(Math.max(25000,p.retirementSpend*(kind==='pay'?3:2))/step));
    let low=baseline,high=yield* count(kind,b*step);
    while(high<needed&&b<cap){
      a=b; low=high; b=Math.min(cap,b*2);
      high=yield* count(kind,b*step);
    }
    if(high<needed)return {amount:null,funded:high,limit:b*step};
    // Use a bracketed secant with a forced interior step. Verify both neighboring
    // grid points, since the empirical function is discrete.
    while(b-a>1){
      const frac=Math.min(.85,Math.max(.15,(needed-low)/(high-low)));
      const m=Math.max(a+1,Math.min(b-1,Math.round(a+(b-a)*frac)));
      const n=yield* count(kind,m*step);
      if(n>=needed){b=m;high=n}else{a=m;low=n}
    }
    return {amount:b*step,funded:high,below:low,prior:a*step};
  }
  const pay=mode==='deposit'?null:mode==='offer'?{amount:offer,funded:offer?yield* count('pay',offer):baseline}:yield* search('pay');
  const deposit=mode==='pay'||mode==='offer'?null:yield* search('deposit');
  const ledger=pay?.amount!=null?payLedger(accounts,p,taxDue,pay.amount,share):null;
  const reversals=observations.some(a=>observations.some(b=>a.kind===b.kind&&a.amount<b.amount&&a.funded>b.funded));
  return {pay,deposit,ledger,mode,trials,seed,target,share,needed,baseline,observations,reversals};
}
