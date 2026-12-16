import React,{useState} from 'react';
import {balance,today} from './finance';
import {ResponsiveContainer,LineChart,Line,XAxis,YAxis,Tooltip,CartesianGrid} from 'recharts';
import './taxPanel.css';

const names={us:'US stock',international:'International',bond:'Bonds',cash:'Cash'};
const money=x=>x.toLocaleString('en-US',{style:'currency',currency:'USD'});
const total=(rows,f)=>rows.reduce((a,b)=>a+f(b),0);
const value=l=>l.shares*l.price;
const digits=(x,limit=1e10)=>Number.isFinite(x)&&x>=0&&x<limit;
const validAccount=a=>['investment','retirement'].includes(a.type);
export function validateLots(lots,accounts){
 if(!Array.isArray(lots)||lots.length>20000)throw Error('Invalid lot list');
 return lots.map(({accountId,symbol,date,asset,shares,basis,price})=>{
   if(!accounts.some(a=>a.id===accountId&&validAccount(a)))throw Error('Choose an investment or retirement account.');
   if(typeof symbol!=='string'||!/^[A-Z0-9.\- /]{1,24}$/i.test(symbol.trim())||!Object.hasOwn(names,asset))throw Error('Check the symbol or asset class.');
   if(typeof date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(date)||date>today()||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error('Use the purchase date of an existing holding.');
   if(!digits(shares)||!shares||!digits(price)||!digits(shares*price,1e12)||!digits(basis,1e12))throw Error('Enter shares, total basis and price as valid amounts.');
   return {accountId,symbol:symbol.trim().toUpperCase(),date,asset,shares,basis,price};
 });
}
export function comparePace(amount,months,horizon,rate,cashRate){
 const m=(1+rate/100)**(1/12),c=(1+cashRate/100)**(1/12);
 let lump=amount,fund=0,idle=amount;
 const rows=[{month:0,Lump:amount,Staged:amount}];
 for(let i=1;i<=horizon;i++){
   const deposit=i>months?0:i===months?idle:Math.min(amount/months,idle);
   idle=(idle-deposit)*c;fund=(fund+deposit)*m;lump*=m;
   rows.push({month:i,Lump:lump,Staged:fund+idle})
 }
 return rows;
}
export default function InvestmentPanel({accounts,lots=[],onChange,plan,changePlan}){
 const choices=accounts.filter(validAccount);
 const [index,edit]=useState(-1),[error,fail]=useState(''),[remove,ask]=useState(-1);
 const [pace,setPace]=useState({amount:10000,months:12,horizon:60,rate:plan.taxableReturn,cash:plan.cashReturn});
 const [weights,setWeights]=useState(null);
 const selected=weights||[plan.usWeight,plan.internationalWeight,plan.bondWeight];
 const enabled=selected.every(v=>Number.isFinite(v)&&v>=0&&v<=100)&&Math.abs(total(selected,Number)-100)<.0001;
 const pct=(k,i)=>selected[i];
 const annual=selected.reduce((a,w,i)=>a+w*[plan.usReturn,plan.internationalReturn,plan.bondReturn][i]/100,0);
 const lot=lots[index]||{},capital=total(lots,value),cost=total(lots,l=>l.basis);
 const taxable=choices.filter(a=>a.type==='investment'),taxLots=lots.filter(l=>taxable.some(a=>l.accountId===a.id));
 const reconciled=taxable.length>0&&taxLots.length>0&&taxable.every(a=>Math.abs(balance(a)-total(taxLots.filter(l=>l.accountId===a.id),value))<.01);
 function save(e){
   e.preventDefault();
   const draft=Object.fromEntries(new FormData(e.target));
   for(const k of ['price','shares','basis'])draft[k]=+draft[k];
   try{
     const result=validateLots(index===-1?[...lots,draft]:lots.map((l,i)=>i===index?draft:l),accounts);
     onChange(result);fail('');edit(-1);e.target.reset();
   }catch(err){fail(err.message)}
 }
 const limit=(k,lo,hi)=>Math.max(lo,Math.min(hi,Math.round(+pace[k]||0)));
 const months=limit('months',1,120),horizon=Math.max(months,limit('horizon',1,600));
 const path=comparePace(Math.min(1e10,Math.max(0,+pace.amount)),months,horizon,...['rate','cash'].map(k=>Math.min(50,Math.max(-95,+pace[k]))));
 const end=path[path.length-1];
 return <div className="lotpanel">
 <section className="card"><h3>Portfolio mix</h3>
 <p>Set the selected scenario’s target. Cash reserves stay separate from invested assets. Recorded weights reflect only the lots below.</p>
 <div className="tablewrap"><table><thead><tr><th>Asset</th><th>Lot value</th><th>Recorded</th><th>Target %</th><th>Real return %</th></tr></thead>
 <tbody>{Object.entries(names).map(([k,label],i)=>{
 const amount=total(lots.filter(l=>l.asset===k),value);
 return <tr key={k}><td>{label}</td><td>{money(amount)}</td><td>{capital?(100*amount/capital).toFixed(1)+'%':'—'}</td>
 <td>{i===3?'Reserve':<input aria-label={label+' target'} style={{minWidth:78}} type="number" min="0" max="100" value={pct(k,i)} onChange={e=>setWeights(selected.map((v,j)=>i===j?+e.target.value:v))}/>}</td>
 <td><input aria-label={label+' return'} style={{minWidth:78}} type="number" step="any" value={plan[k+'Return']} onChange={e=>changePlan({...plan,[k+'Return']:+e.target.value})}/></td></tr>
 })}</tbody></table></div>
 <div className="bar"><p>{enabled?'Weighted assumption '+annual.toFixed(2)+'% real before fees':'Targets must total 100%'} · {plan.useAllocation?'Weighted forecast':'Account-specific forecast'}</p>
 <button className="primary" disabled={!enabled} onClick={()=>{changePlan({...plan,usWeight:selected[0],internationalWeight:selected[1],bondWeight:selected[2],useAllocation:true});setWeights(null)}}>Use target mix in forecast</button>
 {plan.useAllocation&&<button onClick={()=>changePlan({...plan,useAllocation:false})}>Use account rates</button>}</div></section>
 <section className="card"><h3>Investment lots</h3>
 <p>Enter current holdings at manual prices. For a global fund, split shares and basis into US and international portions. Lots explain balances without adding to them.</p>
 <div className="taxinputs">{choices.map(a=><div key={a.id} className="metric"><span>{a.name}</span><strong>{money(balance(a))}</strong><small>{money(balance(a)-total(lots.filter(l=>l.accountId===a.id),value))} difference from lots</small></div>)}</div>
 {lots.length>0&&<><div className="tablewrap"><table><thead><tr>{['Holding','Account','Bought','Units','Basis','Price','Value','Unrealized',''].map(k=><th key={k}>{k}</th>)}</tr></thead>
 <tbody>{lots.map((l,i)=><tr key={i}><td>{l.symbol}</td><td>{accounts.find(a=>a.id===l.accountId)?.name}</td><td>{l.date}</td><td>{l.shares}</td><td>{money(l.basis)}</td><td>{money(l.price)}</td><td>{money(value(l))}</td><td>{money(value(l)-l.basis)}</td><td><button onClick={()=>{edit(i);ask(-1)}}>Edit</button><button className="danger" onClick={()=>{if(remove===i){onChange(lots.filter((_,j)=>j!==i));ask(-1);edit(-1)}else ask(i)}}>{remove===i?'Confirm removal':'Remove'}</button></td></tr>)}</tbody></table></div>
 <p>{money(capital)} total · {money(cost)} basis · {money(capital-cost)} unrealized</p></>}
 {reconciled?<button onClick={()=>changePlan({...plan,taxableBasis:total(taxLots,l=>l.basis)})}>Copy taxable basis of {money(total(taxLots,l=>l.basis))} to scenario</button>:<p>Match each taxable account to its lots before copying cost basis into the forecast. Roth contribution basis is tracked separately.</p>}
 {!choices.length?<p>Add an investment or retirement account first.</p>:<form key={index} onSubmit={save}>
 <div className="taxinputs">
 <label>Account<select required name="accountId" defaultValue={lot.accountId}>{choices.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
 <label>Asset class<select name="asset" defaultValue={lot.asset}>{Object.entries(names).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>
 {[['symbol','Symbol','text'],['date','Purchase date','date'],['shares','Shares'],['price','Current price per share'],['basis','Total basis, including fees']].map(([k,v,type])=><label key={k}>{v}<input name={k} type={type||'number'} required step="any" min={type?undefined:0} max={k==='date'?today():undefined} defaultValue={lot[k]}/></label>)}</div>
 {error&&<p role="alert">{error}</p>}<button className="primary">{index===-1?'Add lot':'Save lot'}</button>{index!==-1&&<button type="button" onClick={()=>edit(-1)}>Cancel</button>}</form>}
 </section>
 <section className="card"><h3>Invest now or over time?</h3>
 <p>Compare a lump sum with equal monthly purchases starting today. Uninvested cash earns the specified return. The last deposit includes accrued cash interest. Illustrative constant real rates before tax and fees.</p>
 <div className="taxinputs">{[['amount','Available today',0,1e10],['months','Purchase months',1,120],['horizon','Horizon in months',1,600],['rate','Investment return %',-95,50],['cash','Cash return %',-95,50]].map(([k,label,min,max])=><label key={k}>{label}<input type="number" min={min} max={max} step="any" value={pace[k]} onChange={e=>setPace({...pace,[k]:e.target.value})}/></label>)}</div>
 <p>At month {horizon} after {months} purchases · Lump sum {money(end.Lump)} · Staged {money(end.Staged)} · Difference {money(end.Lump-end.Staged)}</p>
 <ResponsiveContainer width="100%" height={265}><LineChart data={path}><CartesianGrid vertical={false} stroke="var(--line)"/><XAxis dataKey="month"/><YAxis width={75} domain={['auto','auto']} tickFormatter={n=>n.toLocaleString('en-US',{notation:'compact'})}/><Tooltip formatter={money} labelFormatter={n=>'Month '+n} contentStyle={{background:'var(--card)'}}/><Line dot={false} dataKey="Lump" stroke="#28a890" strokeWidth={2}/><Line dot={false} dataKey="Staged" stroke="#af8ced" strokeWidth={2}/></LineChart></ResponsiveContainer>
 </section></div>;
}
