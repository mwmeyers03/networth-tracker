import React,{useEffect,useRef,useState} from 'react';
import {ArrowDownToLine, Target} from 'lucide-react';
import {csvRows,download,validate} from './book';
import {solveGoal} from './goal';
import {calcTax} from './tax';
import './goal.css';

const money=v=>Math.round(v).toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
const rate=(k,n)=>(k*100/n).toFixed(2)+'%';
const keyOf=(accounts,plan,due)=>JSON.stringify([accounts,plan,due]);
function initialResult(accounts,plan,due){
 // Optional precomputed snapshot in a local-only export. Never display it after
 // a scenario, account or tax change. Public builds contain no such payload.
 const tag=document.getElementById('offline-goal-result');
 if(!tag)return null;
 try{
  const data=JSON.parse(tag.textContent),b=validate(data.snapshot),t=calcTax(b.tax);
  const original=keyOf(b.accounts,b.scenarios[0].plan,Math.max(t.federalDue,0)+Math.max(t.stateDue,0));
  if(original===keyOf(accounts,plan,due)&&data.result.seed===42)return data.result;
 }catch{}
 return null;
}

export default function GoalPanel({book,plan,taxDue,modal,go}){
 const {accounts}=book;
 const [loaded]=useState(()=>initialResult(accounts,plan,taxDue));
 const [draft,set]=useState({retireAge:plan.retireAge,retirementSpend:plan.retirementSpend,
   livingFloor:plan.livingFloor,annualConversion:plan.annualConversion,conversionEnd:plan.conversionEnd,
   target:90,share:50,offer:0,trials:loaded?loaded.trials:250,seed:42,mode:'both'});
 const [progress,report]=useState(null),[issue,error]=useState(''),[result,show]=useState(loaded);
 const timer=useRef(null);
 useEffect(()=>()=>clearTimeout(timer.current),[]);
 const cancel=()=>{clearTimeout(timer.current);report(null)};
 const edit=(k,v)=>{cancel();set({...draft,[k]:v});show(null);error('')};
 const field=(k,name,min=0,max=10000000,step=1)=><label>{name}<input type="number" min={min} max={max} step={step} required value={draft[k]} onChange={e=>edit(k,e.target.value===''?'':+e.target.value)}/></label>;
 const p={...plan,retireAge:draft.retireAge,partnerRetireAge:draft.retireAge,
   retirementSpend:draft.retirementSpend,livingFloor:draft.livingFloor,
   annualConversion:draft.annualConversion,conversionEnd:draft.conversionEnd};
 function start(e){
  e.preventDefault();cancel();show(null);error('');
  const gen=solveGoal(accounts,p,taxDue,{target:draft.target,trials:draft.trials,
    seed:draft.seed,share:draft.share/100,mode:draft.mode,offer:draft.offer});
  function run(){
   try{
    const end=performance.now()+35;
    let next;
    do{next=gen.next()}while(!next.done&&next.value.completed!==draft.trials&&performance.now()<end);
    if(next.done){report(null);show(next.value);return}
    report(next.value);timer.current=setTimeout(run,0);
   }catch(x){report(null);error(x.message)}
  }
  timer.current=setTimeout(run,0);
 }
 const year=plan.baseYear+draft.retireAge-plan.age;
 const save=()=>modal({mode:'scenario',title:'Save a new scenario',name:'Stop at '+draft.retireAge+' · '+money(result.pay.amount)+' extra pay',plan:result.ledger.updated});
 return <div className="goals">
 <section className="card">
 <div className="bar"><h2>What would it take to stop together?</h2><button onClick={()=>go(2)}>Life plan →</button></div>
 <p>{draft.retireAge>plan.age+1?year+' · '+(draft.retireAge-plan.age-1)+' full saving years · ':''}Fund every year through age {plan.endAge}. Dollar inputs use {plan.baseYear} purchasing power, except Roth conversions. Changes here are temporary.</p>
 <div className="goalchips"><span>{plan.inclusiveSpend?'Children and healthcare included':'Child costs extra'}</span><span>{plan.postReturn}% real return after retirement</span><span>{plan.volatility}% volatility</span><span>{plan.investExcess?'Invest all surplus':'Capped brokerage transfers'}</span></div>
 <form onSubmit={start}>
 <div className="gridfields">
 {field('retireAge','Both stop at my age',plan.age+2,plan.endAge)}
 {field('retirementSpend','Annual spending goal')}
 {field('target','Target funded paths (%)',1,100,.1)}
 <label>Estimate<select aria-label="Estimate" value={draft.mode} onChange={e=>edit('mode',e.target.value)}><option value="both">Pay and savings</option><option value="pay">Gross pay only</option><option value="deposit">Extra deposits only</option><option value="offer">Test a specific raise</option></select></label>
 </div>
 {draft.mode==='offer'&&<div className="gridfields">{field('offer','Additional gross household pay / year')}</div>}
 <details><summary>Salary split, timing and simulation settings</summary>
 <div className="gridfields">
 {field('share','My share once both earn (%)',0,100)}
 {field('livingFloor','Other living minimum / month')}
 {field('annualConversion','Annual nominal Roth conversion')}
 {field('conversionEnd','First age without conversions (0 = no cutoff)',0,116)}
 {field('seed','Random seed',1,2147483646)}
 </div>
 <p>You cover all extra pay until your partner earns a positive scheduled salary. Raises keep pace with inflation. Unpaid leave reduces actual pay. Income tax, payroll, retirement limits and employer contributions are recalculated each year.</p></details>
 <div className="bar goalrun"><label>Paths per estimate<select value={draft.trials} onChange={e=>edit('trials',+e.target.value)}>{[250,1000,5000].map(n=><option value={n} key={n}>{n.toLocaleString('en-US')} {n===250?'· preview':n===5000?'· thorough':''}</option>)}</select></label>
 {progress?<button type="button" onClick={cancel}>Cancel calculation</button>:<button className="primary" type="submit"><Target/>Calculate targets</button>}</div>
 </form>
 {issue&&<p role="alert" className="notice">{issue}</p>}
 {progress&&<div className="goalprogress"><progress value={progress.completed} max={draft.trials}/><p>{progress.kind==='base'?'Checking current plan':progress.kind==='pay'?'Testing extra gross pay':'Testing annual deposits'} · {money(progress.amount)} · {progress.completed} / {draft.trials} paths · {progress.observations.length} estimates complete</p></div>}
 </section>
 {result?<Results r={result} p={p} save={save}/>:!progress&&<section className="card"><h3>Two ways to reach the same goal</h3><p>Extra gross pay tests a higher salary before tax. Extra deposits test new after-tax money invested at year-end in a taxable account. Each route is solved separately. Do not add them together.</p><p>Start with a preview, then use 5,000 paths to narrow sampling noise. The calculation runs on this device. Saving a salary scenario lets you check it against different seeds in Risk tests.</p></section>}
 </div>;
}

function Results({r,p,save}){
 const [real,toggle]=useState(false);
 const {pay,deposit,ledger,trials,target,baseline}=r;
 const funding=n=>rate(n,trials);
 const columns={year:'Year',yourPay:'You',partnerPay:'Partner',pay:'Gross income',tax:'Taxes',spending:'Spending',saving:'New savings',extraSaving:'Added savings',match:'Employer'};
 const rows=ledger?.rows.map(y=>Object.fromEntries(Object.keys(y).map(k=>[k,['year','age','index'].includes(k)?y[k]:Math.round(y[k]/(real?y.index:1))])))||[];
 const average=k=>ledger.rows.reduce((sum,y)=>sum+y[k]/y.index,0)/ledger.rows.length;
 const csv=()=>download('salary-target-'+(real?p.baseYear:'nominal')+'.csv',csvRows(Object.keys(rows[0]),rows));
 const cards=[[pay,'Extra household salary','Before taxes, per year'],[deposit,'Extra taxable deposit','Already taxed, per year']];
 return <>
 <section className="card goalresult">
 <div className="bar"><h3>{r.mode==='offer'?'Specific raise · current plan '+funding(baseline):'From '+funding(baseline)+' to a '+target+'% target'}</h3><span>{trials.toLocaleString('en-US')} paths · Seed {r.seed}</span></div>
 <div className="goaltotals">{cards.map(([s,title,sub])=>s&&<div key={title}><span>{title}</span>
 <strong>{s.amount==null?'Over '+money(s.limit):money(s.amount)}</strong>
 <div>{sub}{s.amount!=null?' · '+money(s.amount/12)+'/mo':''}</div>
 <p>{funding(s.funded)} funded{s.prior!=null?' vs '+funding(s.below)+' at '+money(s.prior):s.amount===null?' at the search limit':''}</p></div>)}</div>
 <p>{r.mode==='both'?'Independent alternatives in':'Amounts in'} {p.baseYear} dollars above your existing plan. The pay case uses existing investment rules. The deposit case adds new taxable investments at year-end. It assumes a source outside current cash flow.</p>
 </section>
 {ledger&&<section className="card">
 <div className="bar"><h3>Household salary and savings schedule</h3><div className="switch"><button className={!real?'active':''} onClick={()=>toggle(false)}>Nominal</button><button className={real?'active':''} onClick={()=>toggle(true)}>{p.baseYear} dollars</button></div></div>
 <p>With steady returns, annual household savings average <b>{money(average('saving'))}</b> against {money(average('baselineSaving'))} under your original pay schedule. Estimated retirement balance <b>{money(ledger.start)}</b>. These summaries use {p.baseYear} dollars.</p>
 <div className="goalbars">{rows.map(y=><div key={y.year} title={y.year+' · '+money(y.pay)+' gross · '+money(y.saving)+' saved'}><span>{y.year}</span><div><i style={{width:100*Math.max(y.pay,0)/Math.max(1,...rows.map(a=>a.pay))+'%'}}><b style={{width:100*Math.max(0,Math.min(1,y.saving/Math.max(1,y.pay)))+'%'}}/></i></div><span>{money(y.saving)}</span></div>)}</div>
 <div className="goalkey"><span>New savings</span><span>Taxes and spending</span></div>
 <div className="tablewrap"><table><thead><tr>{Object.values(columns).map(c=><th key={c}>{c}</th>)}</tr></thead><tbody>{rows.map(y=><tr key={y.year}>{Object.keys(columns).map(k=><td key={k}>{k==='year'?y[k]:money(y[k])}</td>)}</tr>)}</tbody></table></div>
 <p>New savings = earned income minus payroll, other taxes and spending. This counts your own retirement contributions and excludes employer deposits, investment growth and transfers of existing cash. Dollar amounts are independently rounded. Market returns can change taxes and actual savings.</p>
 <div className="actions"><button onClick={csv}><ArrowDownToLine/>Annual CSV</button><button className="primary" onClick={save}>Save salary scenario</button></div>
 </section>}
 <section className="card"><details><summary>How the target was found · {r.observations.length} estimates</summary>
 <p>Every test uses the same return draws. In target mode, the search assumes higher inputs usually help and brackets the target on a $1,000 annual grid up to $2 million. Tax and benefit thresholds may cause local reversals. A sampled crossing is an estimate. Test another seed, spending floor and return assumption before making decisions.</p>
 {r.reversals&&<p className="notice">Some larger amounts performed worse. Inspect thresholds before using this result.</p>}
 <div className="tablewrap"><table><thead><tr><th>Route</th><th>Extra / year</th><th>Funded paths</th><th>Rate</th></tr></thead><tbody>{r.observations.map(o=><tr key={o.kind+o.amount}><td>{({base:'Current',pay:'Gross pay',deposit:'Deposit'})[o.kind]}</td><td>{money(o.amount)}</td><td>{o.funded} / {trials}</td><td>{funding(o.funded)}</td></tr>)}</tbody></table></div>
 </details></section></>;
}
