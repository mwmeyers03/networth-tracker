import React,{useEffect,useState,useMemo} from 'react';
import {simulationSteps,testHistory,projectLife} from './planner';

function wilson(k,n){
 const z=1.959964,p=k/n,a=1+z*z/n;
 const mid=(p+z*z/(2*n))/a,half=z*Math.sqrt((p*(1-p)+z*z/(4*n))/n)/a;
 return [Math.max(0,mid-half),Math.min(1,mid+half)].map(x=>(100*x).toFixed(1)+'%').join(' – ');
}
export default function ScenarioRisk({rows,accounts,taxDue,copy}){
 const [count,setCount]=useState(250);
 const key=JSON.stringify([rows.map(r=>r.plan),accounts,taxDue,count]);
 const [report,update]=useState({});
 useEffect(()=>{
   const [plans,records,due,n]=JSON.parse(key);
   let timer,index=0,steps;
   const results=[];
   function next(){
     try{
       const p=plans[index];
       if(!steps)steps=simulationSteps(records,p,due,n,42);
       const step=steps.next();
       if(!step.done){timer=setTimeout(next,0);return}
       steps=null;
       const monte=step.value,historical=testHistory(records,p,due);
       const k=monte.results.filter(t=>t.success).length;
       const h=historical.results.filter(t=>t.success).length;
       const early=monte.results.filter(t=>!t.success&&t.failureAge<60).length;
       results.push({k,n,h,total:historical.trials,early});
       update({key,results:results.slice()});
       if(++index<plans.length)timer=setTimeout(next,45);
     }catch(e){update({key,error:e.message})}
   }
   timer=setTimeout(next,500);
   return ()=>clearTimeout(timer);
 },[key]);
 const current=key===report.key?report:{};
 return <><section className="card">
 <div className="bar"><h3>Funding risk across plans</h3><label>Trials per plan
 <select aria-label="Trials per comparison" value={count} onChange={e=>setCount(+e.target.value)}>{[100,250,500,1000,5000].map(n=><option key={n}>{n}</option>)}</select></label></div>
 <p>Each plan starts with the same accounts and random seed. A path succeeds only if it covers every year through the selected end age. Compare like horizons.</p>
 {current.error?<p role="alert">{current.error}</p>:<div className="tablewrap">
 <table><thead><tr><th>Scenario</th><th>Fully funded</th><th>95% simulation interval</th><th>Gap before 60</th><th>Historical paths funded</th></tr></thead>
 <tbody>{rows.map(({id,name},i)=>{
   const r=current.results?.[i];
   return <tr key={id}><td>{name}</td>{r?<><td><b>{(100*r.k/count).toFixed(1)}%</b></td><td>{wilson(r.k,count)}</td><td>{(100*r.early/count).toFixed(1)}%</td><td>{r.h} / {r.total}</td></>:<td colSpan="4">Calculating…</td>}</tr>
 })}</tbody></table></div>}
 <p>The Wilson interval measures sampling error under this return model. It excludes uncertainty in future markets, income and costs. Historical windows overlap. The Risk tests tab shows the assumptions and individual paths.</p>
 </section><Bridge plan={rows[0].plan} accounts={accounts} taxDue={taxDue} copy={copy}/></>;
}

const usd=n=>Math.round(n).toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
function Bridge({plan,accounts,taxDue,copy}){
 const [paired,pair]=useState(plan.partnerRetireAge===plan.retireAge);
 const [point,inspect]=useState('');
 const grid=useMemo(()=>{
   const ages=Array.from({length:Math.min(6,plan.endAge-plan.retireAge+1)},(_,i)=>plan.retireAge+i);
   const amounts=[...new Set([0,10000,20000,30000,40000,60000,plan.annualConversion])].sort((a,b)=>a-b);
   return ages.map(retireAge=>amounts.map(annualConversion=>{
     const patch={retireAge,annualConversion,partnerRetireAge:paired?retireAge:plan.partnerRetireAge};
     const result=projectLife(accounts,{...plan,...patch},taxDue);
     return {id:retireAge+'-'+annualConversion,patch,result};
   }));
 },[accounts,plan,taxDue,paired]);
 const current=grid.flat().find(c=>c.id===point)||grid[0].find(c=>c.patch.annualConversion===plan.annualConversion);
 const {result,patch}=current;
 const gap=result.years.find(r=>r.shortfall>0);
 return <section className="card">
 <h3>Can the portfolio bridge early retirement?</h3>
 <p>Rows change the first year without salary. Columns change the annual nominal Roth conversion from that year on, limited by available pretax funds{plan.conversionEnd?' and ending before age '+plan.conversionEnd:''}. Each cell shows the first age with an unfunded expense, or full funding through {plan.endAge}, at your fixed return assumptions.</p>
 {plan.partnerStart>0&&<label><input type="checkbox" checked={paired} onChange={e=>pair(e.target.checked)}/> Stop partner income in the same year</label>}
 <div className="tablewrap"><table><thead><tr><th>Stop at</th>{grid[0].map(c=><th key={c.id}>{usd(c.patch.annualConversion)}</th>)}</tr></thead>
 <tbody>{grid.map(row=><tr key={row[0].id}><td>{row[0].patch.retireAge} · {row[0].result.retirement.year}</td>{row.map(({id,result:r,patch:p})=>
 <td key={id}><button aria-pressed={current.id===id} aria-label={'Age '+p.retireAge+', convert '+p.annualConversion+', '+(r.success?'funded':'gap at '+r.failureAge)} onClick={()=>inspect(id)}
 style={{background:r.success?'var(--wash)':'var(--highlight)',color:r.success?'var(--ok)':'var(--gold)',outline:current.id===id?'2px solid var(--brand)':'none',minWidth:80}}>
 {r.success?'Funded':'Gap at '+r.failureAge}</button></td>)}</tr>)}</tbody></table></div>
 <div className="bar" style={{marginTop:20}}><b>Age {patch.retireAge} · {usd(patch.annualConversion)} annual conversion</b>
 <button onClick={()=>copy('Age '+patch.retireAge+' · '+usd(patch.annualConversion)+' conversions',patch)}>Save as new scenario</button></div>
 <p>{usd(result.retirementStart.realInvestable)} investable before retirement in {plan.baseYear} dollars. {gap?'First gap of '+usd(gap.shortfall/gap.priceIndex)+' in '+gap.year+' with '+usd(gap.traditional/gap.priceIndex)+' still in pretax accounts.':'All modeled costs are covered through age '+plan.endAge+'.'}</p>
 <p>Each conversion increases taxable income. Converted amounts become available after five tax years. {plan.halfYearAccess?'The model approximates midyear access during age 59.':'Before age 60 the annual model uses taxable assets and accessible Roth funds.'} Check actual cost basis, contribution history, taxes and health insurance before interpreting these scenarios.</p>
 </section>;
}
