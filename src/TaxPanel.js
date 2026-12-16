import React from 'react';
import {calcTax,aca,defaultTax,taxLimits} from './tax';
import './taxPanel.css';

const dollars=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD'});
const percent=n=>(n*100).toFixed(2)+'%';
const jobFields=[['wages','Box 1 · Taxable wages'],['ssWages','Box 3 · Social Security'],['medicareWages','Box 5 · Medicare'],['withheld','Box 2 · Federal withheld']];
const refs=[
 ['Federal schedules · 2026','https://www.irs.gov/irb/2025-45_IRB'],
 ['Federal schedules · 2027','https://www.irs.gov/irb/2026-48_irb'],
 ['Social Security base','https://www.ssa.gov/OACT/COLA/cbbdet.html'],
 ['Self-employment tax','https://www.irs.gov/taxtopics/tc554'],
 ['Additional Medicare','https://www.irs.gov/instructions/i8959'],
 ['NIIT','https://www.irs.gov/instructions/i8960'],
 ['QBI worksheet','https://www.irs.gov/instructions/i8995a'],
 ['Retirement limits','https://www.irs.gov/newsroom/401k-limit-increases-to-25500-for-2027-ira-limit-remains-7500'],
 ['HSA · 2026','https://www.irs.gov/pub/irs-drop/rp-25-19.pdf'],
 ['HSA · 2027','https://www.irs.gov/irb/2026-25_irb'],
 ['ACA · 2026','https://www.irs.gov/pub/irs-drop/rp-25-25.pdf'],
 ['ACA · 2027','https://www.irs.gov/irb/2026-31_irb'],
 ['Poverty levels','https://www.healthcare.gov/glossary/federal-poverty-level-fpl/']
];
export default function TaxPanel({tax,onChange}){
 const p={...defaultTax(),...tax},q=calcTax(p),lim=taxLimits(p.year);
 const patch=change=>onChange({...p,...change});
 const fields=(pairs,obj=p,set=patch)=><div className="taxinputs">{pairs.map(([key,label])=>{
 const rate=key==='stateRate',value=obj[key];
 return <label key={key}>{label}<input type="number" step="any" min={key==='gains'?undefined:0} max={rate?100:undefined} value={value==null?'':rate?+(value*100).toFixed(5):value} placeholder={key==='ssWages'?'Uses Box 1':key==='medicareWages'?'Uses Box 3':'Excluded'} onChange={e=>{
 const n=e.target.valueAsNumber;
 set({[key]:Number.isFinite(n)?Math.min(rate?100:99999999999,Math.max(key==='gains'?-99999999999:0,n))/(rate?100:1):null});
 }}/></label>})}</div>;
 const summary=(name,value,sub)=><div className="metric"><span>{name}</span><strong>{value}</strong><small>{sub}</small></div>;
 const lines=items=><dl>{items.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{dollars(v)}</dd></div>)}</dl>;
 const a=aca({year:p.year,size:p.size||1,magi:q.magi,benchmark:p.benchmark||0,premium:p.premium||0});
 const jobs=p.jobs||[];
 return <div className="taxpanel">
 <div className="bar"><h2>Tax estimate</h2><div className="bar">
 <select aria-label="Tax year" value={p.year} onChange={e=>patch({year:+e.target.value})}><option>2026</option><option>2027</option></select>
 <select aria-label="Filing status" value={p.status} onChange={e=>patch({status:e.target.value})}><option value="single">Single</option><option value="joint">Married filing jointly</option><option value="head">Head of household</option></select></div></div>
 <div className="taxstats">
 {summary(q.due<0?'Estimated net refund':'Estimated balance due',dollars(Math.abs(q.due)),'After payments and withholding')}
 {summary('Adjusted gross income',dollars(q.agi),'Before standard or itemized deduction')}
 {summary('Ordinary bracket',percent(q.marginal),'On the next dollar of taxable ordinary income')}
 {summary('Effective rate',q.agi>0?percent(q.effective):'—','Total modeled tax ÷ AGI, excluding regular W-2 FICA')}
 </div>
 <div className="notice">This estimate updates the current tax liability. Switching years reapplies the same inputs under that schedule. Save a backup first if you need separate returns. Blank optional fields are excluded. Blank Box 3 uses Box 1 and blank Box 5 uses Box 3.</div>
 {p.provisional&&<div className="notice">Provisional year-end inputs. Combined W-2 amounts, investment character, final 1099 revenue and business eligibility need review. Investment income starts as ordinary interest. Split combined wages before adding individual employers. The 1099 income applies only here.</div>}
 <div className="taxlayout">
 <div className="taxstack">
 <section className="card"><h3>W-2 wages</h3>
 <p>Use taxable Box 1 amounts after payroll deductions. Do not deduct payroll retirement or HSA contributions a second time.</p>
 {fields(jobFields)}
 {jobs.map((job,i)=><div key={i} className="jobrow"><div className="bar"><b>W-2 {i+2}</b><button onClick={()=>patch({jobs:jobs.filter((_,j)=>j!==i)})}>Remove</button></div>
 {p.status==='joint'&&<label><input type="checkbox" checked={!!job.spouse} onChange={e=>patch({jobs:jobs.map((v,j)=>i===j?{...v,spouse:e.target.checked}:v)})}/> Spouse’s employer</label>}
 {fields(jobFields,job,delta=>patch({jobs:jobs.map((v,j)=>i===j?{...v,...delta}:v)}))}</div>)}
 <button onClick={()=>patch({jobs:[...jobs,{}]})}>+ Add employer</button></section>
 <section className="card"><h3>Self-employment</h3>
 {fields([['seIncome','Gross receipts'],['seExpenses','Deductible costs'],['selfRetirement','Deductible self-employed plan'],['businessWages','W-2 wages paid by business'],['propertyBasis','Qualified property UBIA']])}
 <label>QBI classification<select value={p.qbiMode} onChange={e=>patch({qbiMode:e.target.value})}><option value="regular">Eligible trade or business</option><option value="service">Specified service business</option><option value="none">No QBI deduction</option></select></label>
 <label><input type="checkbox" checked={p.material!==false} onChange={e=>patch({material:e.target.checked})}/> Material participation for minimum deduction</label>
 <p>Models one active business for the primary filer. Wage limit phase-in is {percent(q.phase)}. Without QBI the estimated balance would be {dollars(calcTax({...p,qbiMode:'none'}).due)}.</p></section>
 <section className="card"><h3>Investments and retirement</h3>
 {fields([['interest','Interest and ordinary dividends'],['dividends','Qualified dividends only'],['gains','Net long-term gains or losses'],['ordinary','Other ordinary income'],['conversion','Taxable Roth conversion'],['deductibleIRA','Allowed traditional IRA deduction'],['roth','Roth IRA deposit · after tax'],['hsa','Deductible HSA outside payroll']])}
 <p>Base elective deferral limit {dollars(lim.k401)}. Combined IRA limit {dollars(lim.ira)} before income restrictions. Roth deposits do not reduce taxable income.</p>
 {p.roth>0&&q.agi-(p.conversion||0)>=(p.status==='joint'?lim.rothJointStart:lim.rothStart)&&<p className="notice">Check direct Roth IRA eligibility against modified AGI. Your estimate reaches the phase-out range.</p>}
 {(+p.roth||0)+(+p.deductibleIRA||0)>lim.ira&&<p className="notice">Entered IRA amounts exceed the base limit. Confirm deductible amounts and eligibility.</p>}</section>
 <section className="card"><h3>Deductions and payments</h3>
 {fields([['itemized','Allowed itemized total'],['dependents','Eligible children under 17'],['credits','Other nonrefundable credits'],['estimated','Estimated federal payments'],['otherPaid','Other federal credits paid'],['stateRate','Effective state rate (%)'],['stateExempt','State-exempt AGI'],['statePaid','State payments and withholding']])}
 <p>Uses the higher of allowed itemized deductions and {dollars(q.standard)}. Use an effective rate on nonexempt AGI for state scenarios. This does not reproduce individual state returns.</p></section>
 <section className="card"><h3>Marketplace premium check</h3>
 {fields([['size','Tax household size'],['magiAddback','Marketplace MAGI additions'],['premium','Annual policy premium'],['benchmark','Annual benchmark silver cost']])}
 <p>MAGI {dollars(q.magi)} · {a.level.toFixed(1)}% of poverty level for {p.size||1} people.</p>
 {p.benchmark>0&&p.premium>0?lines([['Potential premium credit',a.subsidy],['Net annual premium',a.net]]):<p>Enter both premiums to estimate the credit.</p>}
 <p>Assumes full-year eligibility in the contiguous states, no qualifying employer or government coverage, and household income from 100% through 400% of the poverty line. Check eligibility separately. This illustration does not change the tax balance.</p></section>
 </div><div className="taxstack"><section className="card"><h3>Calculation</h3>
 {lines([['W-2 taxable wages',q.wages],['Business profit',q.profit],['Investment income',q.investment],['½ SE tax adjustment',-q.seTax/2],['Adjusted gross income',q.agi],['Deduction',-q.deduction],['QBI deduction',-q.qbi],['Taxable income',q.taxable],['Ordinary tax',q.incomeTax],['Preferential rates',q.gainsTax],['Federal after credits',q.federal],['Self-employed SS',q.seSS],['Self-employed Medicare',q.seMed],['Additional Medicare',q.additional],['Net investment tax',q.niit],['State estimate',q.state],['Total liability',q.total],['Federal withholding',-q.withheld],['Estimated payments',-(p.estimated||0)],['Other paid incl. state',-(p.otherPaid||0)-(p.statePaid||0)],['Federal balance',q.federalDue],['State balance',q.stateDue],['Net due',q.due]])}
 <p>Employee payroll taxes of {dollars(q.payroll)} are separate. Annual Social Security wage base {dollars(lim.ssCap)} per worker.</p></section>
 <section className="card"><h3>Estimate sensitivity</h3><p>Change in tax for additional business receipts, holding expenses and payments fixed.</p>
 {lines([1000,5000,10000,25000].map(x=>['+'+dollars(x),calcTax({...p,seIncome:(p.seIncome||0)+x}).total-q.total]))}</section>
 <section className="card"><h3>Model boundaries</h3><p>Planning estimate only. No AMT, penalties, carryovers, special gain classes, foreign income, refundable credits or special deductions. Enter allowed deductions after applying caps. Assumes ordinary investment income is subject to NIIT and MAGI equals AGI for NIIT. Future simulations extrapolate thresholds beyond 2027. Verify filing and payment decisions independently.</p>
 <details><summary>Official references</summary>{refs.map(([k,url])=><a key={k} href={url} target="_blank" rel="noreferrer">{k} ↗</a>)}</details></section>
 </div></div></div>;
}
