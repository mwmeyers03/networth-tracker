import React, {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowDownToLine,Sun,Moon,CalendarDays,Calculator,Target,SlidersHorizontal,GitCompareArrows,Dices,Copy,Plus,X,Pencil,Trash2,ChevronRight,Undo2,LayoutDashboard,WalletCards,ArrowRightLeft,ChartNoAxesCombined,Database,ShieldCheck,ChevronLeft,ArrowRight,Landmark,CreditCard,BriefcaseBusiness,House,Coins,ChartPie,Menu} from 'lucide-react';
import {ResponsiveContainer,AreaChart,Area,LineChart,Line,ReferenceLine,CartesianGrid,XAxis,YAxis,Tooltip} from 'recharts';
import {today,summarize,balance,history,changes,cashflow,payoff,monthlyHistory} from './finance';
import {KEY,validate,uid,sample,monthAt,readBook,writeBook,download,csvRows,txHeaders,acHeaders,importCSV,legacy} from './book';
import {projectLife,simulationSteps,testHistory,compareHousing} from './planner';
import {calcTax} from './tax';
import ScenarioRisk from './ScenarioRisk';
import GoalPanel from './GoalPanel';
import TaxPanel from './TaxPanel';
import InvestmentPanel from './InvestmentPanel';
import './tracker.css';

const units=(value,decimals=2)=>value.toLocaleString('en-US',{style:'currency',currency:'USD',minimumFractionDigits:decimals,maximumFractionDigits:decimals});
const cash=v=>units(v,Math.abs(v%1)<.001?0:2);
const signed=v=>(v>0?'+':'')+cash(v);
const short=v=>v.toLocaleString('en-US',{notation:'compact',maximumFractionDigits:1,style:'currency',currency:'USD'});
const fmt=(date,monthOnly=false)=>new Date(date.slice(0,10)+(date.length===7?'-01':'')+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:monthOnly?undefined:'numeric',year:'numeric'});
const when=m=>m===null?'Beyond horizon':m===0?'Today':fmt(monthAt(today(),m),true);
const tone=v=>v<0?'neg':v>0?'pos':'';
const pages=[['Overview',LayoutDashboard],['Compare',GitCompareArrows],['Life plan',SlidersHorizontal],['Timeline',CalendarDays],['Risk tests',Dices],['Accounts',WalletCards],['Budget',ArrowRightLeft],['Investments',ChartNoAxesCombined],['Taxes',Calculator],['Backups',Database],['Savings target',Target]];
const types={cash:['Cash',Landmark],investment:['Investments',ChartPie],retirement:['Retirement',BriefcaseBusiness],property:['Property',House],other:['Other',Coins],debt:['Debt',CreditCard]};

const replace=(list,obj)=>list.some(x=>x.id===obj.id)?list.map(x=>x.id===obj.id?obj:x):[...list,obj];
function Metric({title,value,sub,accent}){return <div className="metric"><span>{title}</span><strong className={accent}>{value}</strong>{sub&&<small>{sub}</small>}</div>}
function Tag({type}){const Icon=types[type][1];return <i className={'tag t-'+type}><Icon size={18}/></i>}
function Gauge({value,max}){return <div className="gauge"><div style={{width:Math.max(0,Math.min(value/(max||1)*100,100))+'%'}}/></div>}
function Group({title,action,children,look=''}){return <section className={'card '+look}><div className="bar"><h2>{title}</h2>{action}</div>{children}</section>}
function Empty({children}){return <p className="empty">{children}</p>}
function Chart({rows,projection=false}){
 if(rows.length<2)return <Empty>{rows.length?'Record a second date to see how your balances change.':'No balances recorded.'}</Empty>;
 return <div className="plot"><ResponsiveContainer width="100%" height="100%"><AreaChart data={rows} margin={{left:0,right:24,bottom:0,top:12}}>
 <defs><linearGradient id="tint" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#a3f3ce" stopOpacity={.32}/><stop offset="100%" stopColor="#a3f3ce" stopOpacity={.01}/></linearGradient></defs>
 <CartesianGrid vertical={false} stroke="#ffffff22"/><XAxis dataKey={projection?'year':'date'} tickFormatter={d=>projection?'Y'+d:fmt(d,true)} minTickGap={30} tickLine={false} axisLine={false} tickMargin={11} stroke="#a1c3b9"/><YAxis domain={['auto','auto']} tickFormatter={short} width={60} tickLine={false} axisLine={false} stroke="#a1c3b9"/>
 <Tooltip cursor={{stroke:'#fff6'}} content={({active,payload})=>{if(!active||!payload?.length)return null;const d=payload[0].payload;return <div className="tooltip">{projection?'Year '+d.year:fmt(d.date)}<strong>{cash(d.netWorth)}</strong>{projection?cash(d.real)+' today':cash(d.assets)+' assets'}<br/>{cash(d.debt)} debt</div>}}/>
 <Area dataKey="netWorth" type="linear" stroke="#aaf8ca" strokeWidth={2.5} fill="url(#tint)" isAnimationActive={false} dot={rows.length<=15?{r:2.6,fill:'#aaf8ca'}:false}/>
 {projection&&<Area dataKey="real" type="linear" stroke="#ffce99" strokeWidth={2} fill="none" isAnimationActive={false} strokeDasharray="5 4"/>}
 </AreaChart></ResponsiveContainer></div>
}
function Modal({title,close,children}){
 const ref=useRef();
 useEffect(()=>{const modal=ref.current;modal.showModal();return ()=>modal.close()},[]);
 return <dialog ref={ref} aria-label={title} onCancel={close}><div className="bar"><h2>{title}</h2><button className="icon" aria-label="Close" onClick={close}><X/></button></div>{children}</dialog>
}
function Field({title,name,type='text',value,min,max,step,options,...props}){
 return <label>{title}{options?<select name={name} defaultValue={value} {...props}>{options.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>:
 <input name={name} type={type} defaultValue={value} maxLength={100} min={min??(type==='date'?'1900-01-01':type==='number'?0:undefined)} max={max??(type==='date'?today():type==='number'?999999999999:undefined)} step={step??(type==='number'?'.01':undefined)} required {...props}/>}</label>
}
function Editor({modal,book,commit,month,close}){
 const {mode,item,mark}=modal;
 const [category,setCategory]=useState(item?.type||'cash');
 const [error,setError]=useState('');
 const [date,setDate]=useState(today());

 const id=item?.id||uid(),accounts=book.accounts,tx=book.transactions;
 const [busy,setBusy]=useState(false);
 const current=month===today().slice(0,7)?today():month+'-01';
 const save=(e)=>{
  e.preventDefault();
  const data=Object.fromEntries(new FormData(e.currentTarget));
  const saveMark=(a,d,amount)=>({...a,history:[...a.history.filter(h=>h.date!==d),{date:d,amount:+amount}]});
  const patch=(key,obj)=>commit({...book,[key]:replace(book[key],obj)});
  try{
   if(mode==='account'){
    const a={id,name:data.name,type:data.type,subtype:data.subtype,apr:+data.apr||0,payment:+data.payment||0,history:item?.history||[]};
    patch('accounts',item?a:saveMark(a,data.date,data.amount));
   }else if(mode==='balance')patch('accounts',saveMark(item,data.date,data.amount));
   else if(mode==='refresh') {
    const updates=accounts.filter((a,i)=>data['a'+i]!=='');
    if(!updates.length)throw Error('Enter at least one new balance.');
    commit({...book,accounts:accounts.map((a,i)=>data['a'+i]!==''?saveMark(a,data.date,data['a'+i]):a)});
   }else if(mode==='transaction')patch('transactions',{id,...data,amount:+data.amount});
   else if(mode==='limit'){
    const renamed=item&&item.category!==data.category;
    commit({...book,budget:replace(book.budget,{id,category:data.category,limit:+data.limit}),transactions:renamed?tx.map(t=>t.kind==='expense'&&t.category.toLowerCase()===item.category.toLowerCase()?{...t,category:data.category}:t):tx});
   }else if(mode==='scenario'){
    const chosen=item?{...item,name:data.name}:{id,name:data.name,plan:modal.plan};
    commit({...book,active:chosen.id,scenarios:replace(book.scenarios,chosen)});
   }else if(mode==='confirm'){setBusy(true);modal.run();}
   close();
  }catch(e){setError(e.message);setBusy(false)}
 };
 const existing=item?.history?.find(h=>h.date===date);
 return <Modal title={modal.title} close={close}><form onSubmit={save}>
 {mode==='account'&&<>
 <Field title="Account name" name="name" value={item?.name} placeholder="e.g. Checking" autoFocus/>
 <Field title="Type" name="type" options={Object.entries(types).map(([k,v])=>[k,v[0]])} value={category} onChange={e=>setCategory(e.target.value)}/>
 {category==='retirement'&&<Field title="Tax treatment" name="subtype" options={[['traditional','Traditional'],['roth','Roth'],['hsa','HSA']]} value={item?.subtype}/>}
 {item&&category!==item.type&&<p className="notice">Changing the type affects the entire history.</p>}
 {!item&&<div className="pair"><Field title={category==='debt'?'Amount owed':'Opening balance'} name="amount" type="number"/><Field title="As of" name="date" type="date" value={today()}/></div>}
 {category==='debt'&&<><div className="pair"><Field title="APR (%)" name="apr" type="number" max={100} value={item?.apr||0}/><Field title="Monthly payment" name="payment" type="number" value={item?.payment||0}/></div><p>Enter the outstanding debt as a positive amount. Payments are fixed in the forecast.</p></>}
 </>}
 {mode==='balance'&&<>
 <Field title="As of" name="date" type="date" value={mark?.date||date} readOnly={!!mark} onChange={e=>setDate(e.target.value)}/>
 <Field title={item.type==='debt'?'Outstanding debt':'Balance'} name="amount" type="number" key={date} value={mark?.amount??existing?.amount} placeholder={String(balance(item,date))} autoFocus/>
 {(mark||existing)&&<p className="notice">Saving replaces the entry for this date. Other dates stay unchanged.</p>}
 </>}
 {mode==='refresh'&&<>
 <Field title="As of" name="date" type="date" value={date} onChange={e=>setDate(e.target.value)}/>
 <p>Leave a field empty to skip it. Entered values replace any same-day entries. Use positive amounts for debts.</p>
 {accounts.map((a,i)=><Field key={a.id} title={a.name+' · '+types[a.type][0]} type="number" name={'a'+i} required={false} placeholder={cash(balance(a,date))}/>)}
 </>}
 {mode==='transaction'&&<>
 <Field title="Description" name="label" value={item?.label} autoFocus/>
 <div className="pair"><Field title="Kind" options={[['expense','Expense'],['income','Income']]} name="kind" value={item?.kind}/><Field title="Amount" type="number" min=".01" name="amount" value={item?.amount}/></div>
 <Field title="Category" name="category" list="categories" value={item?.category}/>
 <datalist id="categories">{Array.from(new Set([...book.budget,...tx].map(t=>t.category))).map(c=><option key={c}>{c}</option>)}</datalist>
 <Field title="Date" name="date" type="date" value={item?.date||current}/>
 <p>Tracking cash flow leaves your account balances unchanged. Exclude transfers between accounts.</p>
 </>}
 {mode==='limit'&&<>
 <Field title="Spending category" name="category" value={item?.category||modal.category} autoFocus/>
 <Field title="Monthly limit" name="limit" type="number" value={item?.limit}/>
 <p>Limits apply across all months. Renaming a category also renames its past expense entries.</p>
 </>}
 {mode==='scenario'&&<Field title="Scenario name" name="name" maxLength={80} value={item?.name||modal.name} autoFocus/>}
 {mode==='confirm'&&modal.body}
 {error&&<p role="alert" className="notice">{error}</p>}
 <div className="foot"><button type="button" onClick={close}>Cancel</button><button disabled={busy} className={modal.risk?'danger':'primary'} type="submit">{modal.action||'Save'}</button></div>
 </form></Modal>
}


const pct=n=>Number.isFinite(n)?n.toFixed(1)+'%':'—';
function Table({columns,rows}){
 return <div className="tablewrap"><table><thead><tr>{columns.map((v,i)=><th key={i}>{v}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((c,j)=><td key={j}>{c}</td>)}</tr>)}</tbody></table></div>
}
function Accounts({book,modal,confirm,commit,projected,taxDue}){
 const [range,setRange]=useState('12M'),[expanded,expand]=useState(null);
 const {accounts}=book;
 const data=useMemo(()=>history(accounts),[accounts]),start=data[0]?.date;
 const rows=range==='All'?data:monthlyHistory(accounts,parseInt(range,10)).filter(r=>r.date>=start);
 const first=rows[0]?.date||today();
 const total=summarize(accounts);
 const remove=(a,entry)=>{
  const linked=book.lots.some(l=>l.accountId===a.id);
  confirm('Remove '+(entry?'balance':'account')+'?',<p>{entry?'This removes the '+fmt(entry.date)+' balance.':'All balances for '+a.name+' will be removed.'}{!entry&&linked?' Associated investment lots will also be removed.':''}</p>,()=>{
   commit({...book,accounts:entry?replace(accounts,{...a,history:a.history.filter(h=>h.date!==entry.date)}):accounts.filter(x=>x!==a),lots:entry?book.lots:book.lots.filter(l=>l.accountId!==a.id)});
  },'Remove',true);
 };
 const update=(a,mark)=>modal({mode:'balance',title:a.name,item:a,mark});
 return <>
 <div className="bar"><p>Reported balances · USD · {fmt(today())}</p><div className="actions">{accounts.length>0&&<button onClick={()=>modal({mode:'refresh',title:'Update balances'})}>Check in</button>}<button className="primary" onClick={()=>modal({mode:'account',title:'Add account'})}><Plus/>Add account</button></div></div>
 <div className="split"><Group title="Net worth before tax" look="hero" action={<div className="switch">{['3M','6M','12M','All'].map(s=><button className={range===s?'active':''} key={s} onClick={()=>setRange(s)}>{s}</button>)}</div>}>
 <h3>{cash(total.netWorth)}</h3>{rows.length>=2&&<span>{signed(total.netWorth-rows[0].netWorth)} since {fmt(first)}</span>}
 <Chart rows={rows}/></Group>
 <Group title="Cash reserves">
 {Object.entries({'Total cash':total.cash,'Unpaid taxes':taxDue,'Emergency fund':projected.emergency,'Moving & other':projected.reserved-projected.emergency-taxDue}).map(([k,v])=><div className="line" key={k}>{k}<b>{cash(v)}</b></div>)}
 <Metric title="Available above reserves" value={cash(projected.cashAvailable)}/>
 <p>Current tax estimate is deducted once. Historical values exclude this liability.</p>
 </Group></div>
 <Group title="Balances" action={<span className="muted">As of the last entry for each account</span>}>
 <div className="stats"><Metric title="Assets" value={cash(total.assets)}/><Metric title="Debts" value={cash(total.debt)}/><Metric title="Estimated tax due" value={cash(taxDue)}/><Metric title="After tax" value={cash(total.netWorth-taxDue)}/></div>
 {!accounts.length&&<Empty>Add an account or import balances in Backups.</Empty>}
 {accounts.map(a=>{
 const isDebt=a.type==='debt',paid=isDebt?payoff(a):null;
 return <div className="record" key={a.id}>
 <div className="bar"><button className="bare account" aria-expanded={expanded===a.id} onClick={()=>expand(expanded===a.id?null:a.id)}><Tag type={a.type}/><span>{a.name}<small>{types[a.type][0]} · {a.subtype||''} {fmt(a.history.at(-1).date)}</small></span><ChevronRight/></button>
 <div className="actions"><b>{cash(balance(a)*(isDebt?-1:1))}</b><button className="icon" aria-label={'Edit '+a.name} onClick={()=>modal({mode:'account',title:'Edit account',item:a})}><Pencil/></button><button onClick={()=>update(a)}>Update</button></div></div>
 {expanded===a.id&&<div className="inset">{isDebt&&<p>{a.apr}% APR · {cash(a.payment)}/mo · {paid.months===null?'No payoff in 100 years at this payment':when(paid.months)+' payoff with '+cash(paid.interest)+' estimated interest'}</p>}
 {a.history.slice().reverse().map(h=><div className="line" key={h.date}>{fmt(h.date)}<div className="actions">{cash(h.amount)}<button className="icon" aria-label="Edit balance" onClick={()=>update(a,h)}><Pencil/></button>{a.history.length>1&&<button className="icon" aria-label="Remove balance" onClick={()=>remove(a,h)}><Trash2/></button>}</div></div>)}
 <button className="bare neg" onClick={()=>remove(a)}>Remove account</button></div>}
 </div>})}
 </Group>
 {rows.length>=2&&<Group title={'Change since '+fmt(first)}><Table columns={['Account','Prior','Current','Impact on net worth']} rows={changes(accounts,first).map(c=>[c.name,cash(c.before),cash(c.after),<b className={tone(c.change)}>{signed(c.change)}</b>])}/><p>Unreported balances count as zero until the first entry. Balances carry forward between check-ins.</p></Group>}
 </>
}
function Budget({book,modal,commit,confirm,month,setMonth,plan,changePlan}){
 const {transactions,budget}=book;
 const [query,search]=useState('');
 const flow=cashflow(transactions,budget,month);
 const entries=transactions.filter(t=>t.date.startsWith(month)&&[t.category,t.label].join(' ').toLowerCase().includes(query.toLowerCase())).sort((a,b)=>b.date.localeCompare(a.date));
 const edit=(item)=>modal({mode:'transaction',title:item?'Edit transaction':'Add transaction',item});
 const limit=(item,category)=>modal({mode:'limit',title:item?'Edit limit':'Set monthly limit',item,category});
 const remove=(key,item)=>confirm('Remove '+(key==='budget'?'limit':'transaction')+'?',<p>{item.label||item.category} · {cash(item.amount??item.limit)}{key==='budget'?' · All transactions will be kept.':''}</p>,()=>commit({...book,[key]:book[key].filter(v=>v.id!==item.id)}),'Remove',true);
 const annual=transactions.filter(t=>t.date.slice(0,4)===month.slice(0,4)).reduce((o,t)=>{o[t.kind]+=t.amount;return o},{income:0,expense:0});
 return <>
 <div className="bar"><div className="actions"><button aria-label="Previous month" className="icon" onClick={()=>setMonth(monthAt(month,-1))}><ChevronLeft/></button><input type="month" aria-label="Month" min="1900-01" max={today().slice(0,7)} value={month} onChange={e=>e.target.value&&e.target.validity.valid&&setMonth(e.target.value)}/><button aria-label="Next month" className="icon" disabled={month>=today().slice(0,7)} onClick={()=>setMonth(monthAt(month,1))}><ChevronRight/></button></div>
 <button className="primary" onClick={()=>edit()}><Plus/>Add transaction</button></div>
 <section className="card stats">
 <Metric title="Monthly income" value={cash(flow.income)}/><Metric title="Expenses" value={cash(flow.expenses)} sub={cash(flow.limit)+' budgeted'}/>
 <Metric title="Net cash flow" value={signed(flow.net)} accent={tone(flow.net)}/><Metric title="Monthly savings rate" value={pct(flow.net/flow.income*100)} sub={month.slice(0,4)+' recorded year · '+pct(100*(annual.income-annual.expense)/annual.income)}/>
 </section>
 <Group title="Monthly limits" action={<button onClick={()=>limit()}><Plus/>Add category</button>}>
 <p>Recorded expenses against recurring limits. Plans and account balances stay separate. Exclude transfers and payments of card purchases already recorded.</p>
 {flow.categories.map(c=>{
 const b=budget.find(v=>v.category===c.category);
 return <div className="line" key={c.category}><strong>{c.category}</strong><div className={'grow '+(c.remaining<0?'over':'')}><Gauge value={c.spent} max={c.limit}/></div><div className="actions"><span className={c.remaining<0?'neg':''}>{cash(c.spent)} / {b?cash(c.limit):'unplanned'}</span>
 <button className="icon" aria-label={'Edit '+c.category+' limit'} onClick={()=>limit(b,c.category)}><Pencil/></button>{b&&<button className="icon" aria-label={'Delete '+c.category+' limit'} onClick={()=>remove('budget',b)}><Trash2/></button>}</div></div>
 })}
 {!flow.categories.length&&<Empty>Add a category or copy household estimates from this scenario.</Empty>}
 <div className="bar"><button onClick={()=>confirm('Use household estimates?',<p>Replace recurring limits with the monthly estimates in this scenario. Actual transactions remain unchanged.</p>,()=>commit({...book,budget:plan.expenses.map(e=>({category:e.category,id:uid(),limit:e.amount}))}),'Replace limits')}>Use plan estimates</button>
 {flow.limit>0&&<button onClick={()=>confirm('Update forecast?',<p>Use the {cash(flow.limit)} monthly limit total as pre-household spending, including rent. This affects the selected scenario.</p>,()=>changePlan({...plan,currentSpending:flow.limit}),'Update plan')}>Use limits in forecast</button>}</div>
 </Group>
 <Group title="Transactions" action={<input placeholder="Search transactions" aria-label="Search transactions" value={query} onChange={e=>search(e.target.value)}/>}>
 {entries.length?<Table columns={['Date','Description','Category','Amount','']} rows={entries.map(t=>[fmt(t.date),t.label,t.category,<b className={t.kind==='income'?'pos':''}>{signed((t.kind==='income'?1:-1)*t.amount)}</b>,<div className="actions"><button className="icon" aria-label="Edit transaction" onClick={()=>edit(t)}><Pencil/></button><button className="icon" aria-label="Delete transaction" onClick={()=>remove('transactions',t)}><Trash2/></button></div>])}/>:<Empty>No matching entries for {fmt(month,true)}.</Empty>}
 </Group>
 </>
}
function Backups({book,commit,confirm,demo,restore,raw}){
 const [error,setError]=useState('');
 const [legacyData]=useState(()=>{try{return legacy()}catch{return null}});
 const file=useRef();
 const ingest=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  try{
   setError('');
   if(f.size>12000000)throw Error('Please choose a file smaller than 12 MB.');
   const text=await f.text();
   const isCsv=f.name.toLowerCase().endsWith('.csv');
   const {data,summary}=isCsv?importCSV(text,book):{data:validate(JSON.parse(text)),summary:'Replace all active records and scenarios.'};
   confirm(isCsv?'Merge CSV?':'Restore backup?',<><p>{f.name}</p><p>{summary}</p><p>{data.accounts.length} accounts · {data.transactions.length} transactions · {data.scenarios.length} scenarios · {cash(summarize(data.accounts).netWorth)} before tax</p><p>Download your current data first if needed. This change can be undone until reload.</p><button type="button" onClick={()=>download('backup.json',book)}>Download current data</button></>,()=>isCsv?commit(data):restore(data),isCsv?'Merge':'Restore',!isCsv);
  }catch(e){setError(e.message)}
 };
 const accounts=book.accounts.flatMap(a=>a.history.map(h=>({...h,...a,accountId:a.id})));
 return <>
 <Group title="Local backups"><p>Save an unencrypted JSON copy before moving devices or clearing browser storage. Data is local to this browser profile and origin. Keep exports private. Backups contain account history, investment lots, budgets, transactions, tax inputs, notes and all saved scenarios.</p>
 <div className="actions"><button className="primary" onClick={()=>download('backup.json',book)}><ArrowDownToLine/>Download JSON</button>
 <button disabled={demo} onClick={()=>file.current.click()}>Import JSON or CSV</button>
 <input hidden ref={file} type="file" accept=".csv,.json" onChange={ingest}/>
 {raw&&<button onClick={()=>download('previous.json',JSON.parse(raw))}>Download session-start copy</button>}</div>
 {demo&&<p>Exit sample mode to import real records.</p>}{error&&<p className="notice" role="alert">{error}</p>}
 </Group>
 <Group title="Spreadsheet exchange"><p>Use the exact column order below. Amounts are positive USD, dates use YYYY-MM-DD. Duplicate transactions are matched by all fields. Use the same account ID to append balances. Conflicting entries are rejected.</p>
 <div className="actions"><button onClick={()=>download('balances.csv',csvRows(acHeaders,accounts))}>Account history CSV</button><button onClick={()=>download('transactions.csv',csvRows(txHeaders,book.transactions))}>Transactions CSV</button></div>
 <pre>{acHeaders.join(',')}<br/>{txHeaders.join(',')}</pre>
 <p>Types include cash, investment, retirement, property, other and debt. Retirement subtypes are traditional, roth and hsa. Transaction kinds are income and expense.</p>
 </Group>
 <Group title="Previous planner"><p>Earlier planner settings are stored separately. Use npm run legacy in the project for the former calculator. Only manually entered, nonnegative year-end balances from completed years are eligible to copy. Review them first because prior overrides may be hypothetical.</p>
 {legacyData&&Object.keys(legacyData.backup).length>0?<div className="actions"><button onClick={()=>download('legacy.json',legacyData.backup)}>Export old settings</button>
 {legacyData.accounts.length>0&&<button disabled={book.accounts.length>0||demo} onClick={()=>confirm('Copy these overrides?',<><p>Confirm these are actual balances.</p>{legacyData.accounts.map(a=><p key={a.name}>{a.name} · {a.history.map(h=>h.date+' '+cash(h.amount)).join(', ')}</p>)}</>,()=>commit({...book,accounts:legacyData.accounts}),'Copy balances')}>Review balances</button>}</div>:<p>No previous settings detected in this profile.</p>}</Group>
 </>
}
const fields={
 baseYear:'Opening year',age:'Age now',retireAge:'Retire at age',endAge:'Plan through age',retirementSpend:'Annual spending goal',inclusiveSpend:'Include children and healthcare in the goal',livingFloor:'Minimum other living costs / month',compoundRates:'Treat returns as compound annual growth',conversionEnd:'Stop conversions at age (0 = no cutoff)',halfYearAccess:'Allow half a year of access at age 59',withdrawalRate:'Withdrawal rate (%)',
 inflation:'Inflation (%)',salary:'Current annual salary',salaryGrowth:'Salary growth (%)',partnerSalary:'Partner initial salary',partnerStart:'Partner start year',partnerRetireAge:'Partner stops at your age',jointYear:'File jointly from',paychecks:'Pay periods per year',
 max401:'Maximize 401(k)',k401Amount:'401(k) / year',maxRoth:'Maximize Roth IRA',iraAmount:'Roth IRA / year',brokerageMonthly:'Brokerage / month',match:'Employer match (%)',employer:'Additional employer (%)',vestYears:'Years to vest',serviceYears:'Service completed (years)',unvested:'401(k) unvested today',
 reserveMonths:'Emergency months',movingReserve:'Relocation reserve',otherReserve:'Other cash reserve',investExcess:'Invest surplus after reserves',
 taxableBasis:'Taxable cost basis',rothBasis:'Roth contributions available',annualConversion:'Roth conversions / year',
 taxableReturn:'Taxable real return (%)',retirementReturn:'Retirement account real return (%)',postReturn:'Real return after retiring (%)',fees:'Annual fees (%)',dividendYield:'Dividend yield (%)',
 useAllocation:'Model by asset mix',usWeight:'US equities (%)',internationalWeight:'International (%)',bondWeight:'Bonds (%)',usReturn:'US real return (%)',internationalReturn:'International real return (%)',bondReturn:'Bond real return (%)',cashReturn:'Cash real return (%)',volatility:'Annual volatility (%)',
 currentRent:'Current rent / month',nextRent:'Next rent / month',currentSpending:'Next monthly spend incl. rent',householdYear:'Household start year',householdMonth:'Start month (1–12)',
 buy:'Buy in this scenario',buyYear:'Purchase year',homePrice:'Home price',downPct:'Down payment (%)',mortgageRate:'Mortgage APR (%)',term:'Term (years)',propertyTax:'Property tax (%)',insurance:'Insurance / year',maintenance:'Maintenance (%)',hoa:'HOA / month',closingPct:'Closing costs (%)',appreciation:'Annual appreciation (%)',sellingPct:'Selling costs (%)',
 preschool:'Before school / month',school:'School years / month',schoolAge:'School starts at age',birthCost:'Cost per birth',childHealth:'Child health / month',collegeMonthly:'College saving / month',leaveMonths:'Unpaid leave (months)',partnerLeaveMonths:'Partner unpaid leave (months)',
 state:'Current state',stateRate:'State tax on earnings (%)',retirementStateRate:'State tax after retirement (%)',moveYear:'Move year',destination:'Destination',moveStateRate:'New state tax (%)',moveRetirementRate:'New retirement tax (%)',livingChange:'Cost of living change (%)',housingChange:'Housing change (%)',healthChange:'Healthcare change (%)',moveCost:'Moving costs',moveBenefit:'Employer benefit',repaymentYears:'Repay if leaving within (years)',
 parentsUntil:'Parents’ coverage ends at',employerPremium:'Employer plan premium / yr',deductible:'Deductible',medicalCosts:'Medical charges / year',coinsurance:'Coinsurance (%)',outOfPocketMax:'Out-of-pocket limit',hsaEligible:'Eligible for HSA',hsaAnnual:'HSA deposits / year',acaPremium:'Marketplace premium / yr',acaBenchmark:'Benchmark premium / yr',medicareAge:'Medicare start age',medicarePremium:'Medicare premium / year'
};
const sections=[
 ['Retirement','baseYear age retireAge endAge retirementSpend withdrawalRate inflation inclusiveSpend livingFloor','Your retirement age is the first full year without primary pay. With inclusive spending, housing, debt service, children and healthcare reduce the amount available for everything else. The minimum for other costs can push spending above the goal. Income taxes and one-time costs are separate. With this switch off, child costs are extra and actual healthcare replaces the original allowance.'],
 ['Career','salary salaryGrowth partnerStart partnerSalary partnerRetireAge jointYear paychecks','Scheduled nominal salaries override growth. Zero disables partner income or joint filing in the respective year fields. Use your own age for the partner stop date.'],
 ['Contributions','max401 k401Amount maxRoth iraAmount brokerageMonthly match employer vestYears serviceYears unvested','Amounts are annual unless marked monthly. Employer percentages are estimates. Enter any unvested employer balance separately.'],
 ['Reserves','reserveMonths movingReserve otherReserve investExcess','Taxes are reserved separately using the Taxes page. Review cash available in Accounts.'],
 ['Investment returns','taxableReturn retirementReturn postReturn fees dividendYield useAllocation usReturn internationalReturn bondReturn cashReturn volatility compoundRates','Real returns exclude inflation. By default simulations use an arithmetic average. Compound mode instead sets the geometric mean for lognormal gross returns at the same annual volatility. Allocation modeling uses the specified mix. Edit target weights in Investments. Costs and returns are assumptions.'],
 ['Early withdrawals','taxableBasis rothBasis annualConversion conversionEnd halfYearAccess','The standard annual model waits for age 60. The optional age-59 test approximates reaching 59½ at midyear and limits extra draws to half the recurring budget. Check exact dates and eligibility. Enter documented balances only. Roth basis excludes earnings. Conversions create taxable income and have separate seasoning periods. Inspect yearly withdrawals in Timeline.'],
 ['Household','currentRent nextRent currentSpending householdYear householdMonth','The first forecast year uses nominal personal spending. The household schedule replaces that budget from the start month. A zero start year keeps personal spending.'],
 ['Rent or buy','buy buyYear homePrice downPct mortgageRate term propertyTax insurance maintenance hoa closingPct appreciation sellingPct','The switch includes a purchase in the full plan. The stand-alone comparison below evaluates both choices.'],
 ['Children','preschool school schoolAge birthCost childHealth collegeMonthly leaveMonths partnerLeaveMonths','Births are hypothetical. Costs are per child in opening-year dollars. Use Compare to examine different family timelines.'],
 ['Healthcare','parentsUntil employerPremium deductible medicalCosts coinsurance outOfPocketMax hsaEligible hsaAnnual acaPremium acaBenchmark medicareAge medicarePremium','Enter annual household costs in opening-year dollars. Zero premiums or charges omit costs. Marketplace assistance depends on income and household size.'],
 ['Relocation','state stateRate retirementStateRate moveYear destination moveStateRate moveRetirementRate livingChange housingChange healthChange moveCost moveBenefit repaymentYears','Use estimated effective rates for each location. A zero move year disables relocation. Leave benefits at zero unless modeled explicitly.'],
 ['One-time events','','Add cash expenses and extra taxable wages by calendar year. Use nominal dollars. Do not repeat amounts already in the plan.']
];
function Live({title,value,change,text=false,nullable=false,disabled=false}){
 const [draft,set]=useState(null),[err,error]=useState(null);
 const edit=e=>{
  const v=e.target.value;
  set(v);
  try{
   if(!v&&!nullable)throw Error('A value is required.');
   change(text?v:v===''?null:Number(v));error(null);
  }catch(x){error(x.message)}
 };
 if(typeof value==='boolean')return <label className="toggle"><input checked={value} type="checkbox" onChange={e=>{try{change(e.target.checked);error(null)}catch(x){error(x.message)}}}/>{title}{err&&<small className="neg">{err}</small>}</label>;
 return <label>{title}<input aria-label={title} type={text?'text':'number'} step="any" maxLength={100} placeholder={nullable?'Unknown':''} disabled={disabled} value={draft??value??''} onChange={edit} onBlur={()=>{set(null);if(err)error('Last edit was invalid and reverted. '+err)}} onFocus={()=>error(null)}/>{err&&<small className="neg">{err}</small>}</label>;
}
function Knobs({plan,changePlan,keys}){
 return <div className="gridfields">{keys.split(' ').filter(Boolean).map(k=><Live key={k} title={fields[k]} value={plan[k]} text={['state','destination'].includes(k)} nullable={['taxableBasis','rothBasis'].includes(k)} disabled={(k==='k401Amount'&&plan.max401)||(k==='iraAmount'&&plan.maxRoth)} change={v=>changePlan({...plan,[k]:v})}/>)}</div>
}
function Salary({projected}){
 const p=projected.paycheck;
 return <Group title={projected.years[1].year+' · Household paycheck estimate'}><div className="stats"><Metric title="Per pay period" value={cash(p.perCheck)} sub={p.checks+' equal periods'}/><Metric title="Gross income" value={cash(p.gross)}/><Metric title="Annual take-home" value={cash(p.net)}/><Metric title="Monthly average" value={cash(p.net/12)}/></div>
 <Table columns={['Estimated deductions','Annual','Per check']} rows={Object.entries({'401(k)':p.k401,HSA:p.hsa,Payroll:p.payroll,'Other taxes':p.taxes}).map(([k,v])=>[k,cash(v),cash(v/p.checks)])}/><p>Annualized approximate taxes and contributions. Actual withholding and pay schedules may differ.</p></Group>
}
function Housing({plan}){
 const h=compareHousing(plan);
 return <Group title="Rent versus buy">
 <p>Compare homeowner equity after sale against a renter who invests the initial outlay and subsequent cash-flow differences.</p>
 <div className="stats"><Metric title="Upfront purchase" value={cash(h.upfront)}/><Metric title="Mortgage / month" value={cash(h.payment)}/><Metric title="First year ahead" value={h.breakEven||'Never'}/><Metric title="Final buy advantage" value={signed(h.advantage)} accent={tone(h.advantage)}/></div>
 {h.years.length>0&&<><Lines data={h.years} names={[['renterWealth','Rent & invest'],['ownerWealth','Buy & sell']]} />
 <details><summary>Annual ownership costs</summary><Table columns={['Year','Rent','Buy','Interest','Principal','Outstanding','Equity','Buy advantage']} rows={h.years.map(v=>[v.year,...['rent','buy','interest','principal','balance','equity','advantage'].map(k=>units(v[k],0))])}/></details></>}
 </Group>
}
function Schedule({kind,plan,changePlan,confirm}){
 const list=plan[kind],[error,setError]=useState('');
 const birth=kind==='births',salary=kind==='salaries',expense=kind==='expenses';
 function save(next){changePlan({...plan,[kind]:next});setError('')}
 function add(){
  try{
   const yr=plan.baseYear+1;
   let year=yr;
   const taken=new Set(list.map(t=>birth?t:t.year));while(taken.has(year))year++;
   let category='Additional expense';
   if(expense){let i=1;const labels=new Set(list.map(t=>t.category));while(labels.has(category))category='Additional expense '+(++i)}
   const obj=birth?year:salary?{year,salary:list.at(-1)?.salary??plan.salary,partner:list.at(-1)?.partner??plan.partnerSalary}:expense?{category,amount:0}:{year,label:'New event',income:0,expense:0};
   save([...list,obj]);
  }catch(e){setError(e.message)}
 }
 const locked=t=>expense&&['rent','healthcare'].includes(t.category.toLowerCase());
 const headers=salary?{year:'Year',salary:'Your salary',partner:'Partner salary'}:expense?{category:'Category',amount:'Monthly USD'}:birth?{year:'Birth year'}:{year:'Year',label:'Description',income:'Extra wages',expense:'Outlay'};
 return <Group title={salary?'Salary schedule':expense?'Monthly household estimates':birth?'Birth years':'Events'} action={<button onClick={add}><Plus/>Add {salary?'year':expense?'category':birth?'child':'event'}</button>}>
 {error&&<p className="notice">{error}</p>}
 {expense&&<p>{cash(list.reduce((a,b)=>a+b.amount,0))} / month, calculated from individual estimates. Rent and Healthcare are used separately by the model.</p>}
 {list.length===0?<Empty>No entries in this scenario.</Empty>:list.map((obj,i)=><div className="line schedule" key={i}>
 {Object.entries(headers).map(([k,title])=><Live title={title} key={k} text={['category','label'].includes(k)} disabled={k==='category'&&locked(obj)} value={birth?obj:obj[k]} change={v=>save(list.map((x,j)=>j!==i?x:birth?v:{...obj,[k]:v}))}/>)}
 <button className="icon" disabled={locked(obj)} aria-label={'Remove row '+(i+1)} onClick={()=>confirm('Remove entry?',<p>{Object.values(birth?{year:obj}:obj).join(' · ')}</p>,()=>save(list.filter((_,j)=>j!==i)),'Remove',true)}><Trash2/></button></div>)}
 </Group>
}
function Life({plan,changePlan,projected,section,select,confirm}){
 const [title,keys,intro]=sections[section];
 const list={1:'salaries',6:'expenses',8:'births',11:'events'}[section];
 return <>
 <div className="subnav">{sections.map(([name],i)=><button key={name} className={section===i?'active':''} onClick={()=>select(i)}>{name}</button>)}</div>
 <div className="stats card sticky"><Metric title="Target reached" value={fire(projected)}/><Metric title="Spending at chosen rate" value={units(projected.sustainable,0)}/><Metric title="First gap at age" value={projected.failureAge??'None'}/><Metric title={'Wealth at '+plan.endAge} value={short(projected.years.at(-1).real)} sub="Opening-year dollars"/></div>
 <Group title={title}><p>{intro}</p><Knobs plan={plan} changePlan={changePlan} keys={keys}/></Group>
 {section===6&&<p>Monthly change from current rent to the first projection year · {signed(plan.nextRent-plan.currentRent)}</p>}
 {section===1&&<Salary projected={projected}/>}
 {section===7&&<Housing plan={plan}/>}
 {list&&<Schedule kind={list} plan={plan} changePlan={changePlan} confirm={confirm}/>}
 <Warnings projected={projected}/>
 </>
}
const colors=['#aaf8ca','#ffc281','#9bcafd','#d5acf9','#f8a6b5','#e3e78f'];
const fire=p=>p.fireYear?String(p.fireYear)+' · '+p.fireAge:'Beyond horizon';
function Warnings({projected}){
 const notes=projected.warnings;
 if(!notes?.length)return null;
 return <details className="card warning"><summary>{notes.length} assumptions to review · {notes[0]}</summary><ul>{notes.slice(1).map((w,i)=><li key={i}>{w}</li>)}</ul></details>
}
function Lines({data,names,retire,dark=false,age=false}){
 if(!data.length)return <Empty>No projection data</Empty>;
 const axis=dark?'#a9ccc1':'var(--muted)',palette=dark?colors:['#188873','#d77238','#3c8bcb','#8452c4','#c7437c','#768f38'];
 return <><div className="plot"><ResponsiveContainer width="100%" height="100%">
 <LineChart data={data} margin={{left:0,right:22,bottom:5,top:15}}>
 <CartesianGrid stroke={dark?'#ffffff26':'var(--line)'} vertical={false}/>
 <XAxis dataKey={age?'age':'year'} minTickGap={28} axisLine={false} tickLine={false} stroke={axis} tickMargin={10}/>
 <YAxis width={62} tickFormatter={short} domain={['auto','auto']} axisLine={false} tickLine={false} stroke={axis}/>
 {retire&&<ReferenceLine x={retire} stroke={dark?'#f2f8ddaa':'var(--muted)'} strokeDasharray="4 5"/>}
 <Tooltip cursor={{stroke:axis}} content={({active,payload})=>{
  if(!active||!payload?.length)return null;const p=payload[0].payload;
  return <div className="tooltip">{age?'Age '+p.age:p.year}{!age&&p.age?' · Age '+p.age:''}{names.map(([k,label])=>p[k]!=null&&<div key={k}>{label}<b>{units(p[k],0)}</b></div>)}</div>
 }}/>
 {names.map(([k,label],i)=><Line key={k} dataKey={k} name={label} type="linear" stroke={palette[i]} strokeWidth={i===0?2.8:2} dot={false} activeDot={{r:4}} isAnimationActive={false}/>)}
 </LineChart></ResponsiveContainer></div>
 <div className="legend">{names.map(([k,v],i)=><span key={k}><i style={{background:palette[i]}}/>{v}</span>)}{retire&&<span>┊ Retirement {retire}</span>}</div></>
}
function Assumptions({plan,changePlan}){
 const [err,error]=useState('');
 const set=(k,v)=>{try{changePlan({...plan,[k]:v});error('')}catch(e){error(e.message)}};
 return <><div className="ranges">{[['retireAge',plan.age+1,plan.endAge,1],['retirementSpend',0,Math.max(180000,plan.retirementSpend),1000],['withdrawalRate',1,Math.max(6,plan.withdrawalRate),.05]].map(([k,min,max,step])=>
 <label key={k}><span>{fields[k]}<b>{k==='retirementSpend'?cash(plan[k]):k==='withdrawalRate'?plan[k]+'%':plan[k]}</b></span><input type="range" min={min} max={max} step={step} value={plan[k]} onChange={e=>set(k,+e.target.value)}/></label>)}</div>{err&&<p className="notice">{err}</p>}</>
}
function Trends({projected,plan,active,scenarios}){
 const [unit,unitsMode]=useState('Real'),[axis,toggle]=useState(false),[line,setLine]=useState('Net worth');
 const p=projected,real=unit==='Real';
 const lines={'Net worth':[['netWorth','Net worth'],['investable','Investable']],Accounts:[['taxable','Taxable'],['traditional','Traditional'],['roth','Roth'],['hsa','HSA'],['cash','Cash']],'Growth':[['contributions','Contributions'],['growth','Market growth'],['withdrawals','Withdrawals']],'Cash flow':[['income','Gross income'],['spending','Spending'],['levies','Taxes & payroll']]};
 let rows,names;
 if(!scenarios){
  rows=p.years.map(r=>({year:r.year,age:r.age,...Object.fromEntries(lines[line].map(([k])=>[k,(k==='levies'?r.taxes+r.payroll:r[k])/(real?r.priceIndex:1)]))}));
  names=lines[line];
 }else{
  const keys=new Set();
  const field=axis?'age':'year';
  const items=scenarios.map(s=>new Map(s.result.years.map(r=>{keys.add(r[field]);return [r[field],real?r.real:r.netWorth]})));
  names=scenarios.map((s,i)=>['s'+i,s.name]);
  rows=Array.from(keys).sort((a,b)=>a-b).map(v=>({[field]:v,...Object.fromEntries(items.map((m,i)=>['s'+i,m.get(v)]))}));
 }
 return <Group title={scenarios?'Net worth comparison':line+' projection'} look="hero" action={<div className="switch">{['Real','Nominal'].map(v=><button key={v} className={unit===v?'active':''} onClick={()=>unitsMode(v)}>{v}</button>)}</div>}>
 <div className="bar chartTools"><span>{real?plan.baseYear+' purchasing power':'Future USD'} · {axis?'Age':'Calendar year'}</span>
 <div className="actions">{!scenarios&&<select aria-label="Chart measure" value={line} onChange={e=>setLine(e.target.value)}>{Object.keys(lines).map(k=><option key={k}>{k}</option>)}</select>}<button onClick={()=>toggle(!axis)}>By {axis?'year':'age'}</button></div></div>
 <Lines dark data={rows} names={names} age={axis} retire={scenarios?null:axis?plan.retireAge:plan.baseYear+plan.retireAge-plan.age}/>
 </Group>
}
function Overview(props){
 const {projected:p,plan,changePlan,book,go,taxDue,risk,trials,openSection}=props;
 const total=summarize(book.accounts);
 const next=p.years[1],start=p.years[0],isNew=!book.accounts.length,firstGap=p.years.find(r=>r.shortfall>0);
 const monthly=cashflow(book.transactions,book.budget);
 const year=book.transactions.filter(t=>t.date.startsWith(today().slice(0,4))).reduce((a,t)=>{a[t.kind]+=t.amount;return a},{income:0,expense:0});
 return <>
 {isNew&&<section className="card welcome"><div><h2>Start with your balances</h2><p>Forecasts start with no recorded assets and illustrative assumptions. Open a private plan or add accounts and customize the model.</p></div><div className="actions"><button className="primary" onClick={()=>props.file.current.click()}>Import plan</button><button onClick={()=>go(5)}>Add accounts</button><button onClick={props.tryDemo}>Explore sample</button></div></section>}
 <div className="stats card">
 <Metric title="Reported net worth" value={cash(total.netWorth)} sub={'Assets less '+cash(total.debt)+' debt'}/>
 <Metric title="After estimated taxes" value={cash(total.netWorth-taxDue)} sub={cash(taxDue)+' remaining liability'}/>
 <Metric title="Investable wealth" value={units(p.investable,0)} sub={'Cash above reserves '+units(p.cashAvailable,0)}/>
 <Metric title="At target by year-end" value={p.fireYear??'—'} sub={p.fireAge?'Age '+p.fireAge+' if work continues':'Target beyond horizon'}/>
 </div>
 <div className="split">
 <Trends {...props}/>
 <Group title="Retirement target" action={<button className="icon" aria-label="Edit retirement" onClick={()=>openSection(0)}><SlidersHorizontal/></button>}>
 <h3>{units(p.target,0)}</h3>
 <Gauge value={p.investable} max={p.target}/>
 <p>{pct(p.progress)} saved today · {plan.baseYear} USD</p><p>At retirement · {units(p.retirementStart.realInvestable,0)} projected · {units(Math.abs(p.target-p.retirementStart.realInvestable),0)} {p.retirementStart.realInvestable>=p.target?"above":"below"} target</p>
 <Assumptions plan={plan} changePlan={changePlan}/>
 {plan.partnerStart>0&&plan.partnerRetireAge!==plan.retireAge&&<p>Partner earnings stop when you reach age {plan.partnerRetireAge}.</p>}
 <div className="actions"><button className="primary" onClick={()=>go(10)}>Find savings target <Target/></button><button onClick={()=>go(1)}>Compare scenarios <ArrowRight/></button></div>
 </Group></div>
 <Warnings projected={p}/>
 <div className="stats card">
 <Metric title="Gross draw at chosen rate" value={units(p.sustainable,0)} sub={'Annual · real at age '+plan.retireAge}/>
 <Metric title="Base case funding" value={p.success?'Through '+plan.endAge:'Gap at '+p.failureAge} accent={p.success?'pos':'neg'} sub="Assumed constant returns"/>
 <Metric title="Monte Carlo success" value={isNew?'—':risk?.mc?pct(risk.mc.successRate):risk?.error?'Unavailable':risk?.progress?risk.progress+' / '+trials:'Calculating…'} sub={<button className="bare" onClick={()=>go(4)}>{trials} paths · Why this rate? →</button>}/>
 <Metric title="Annual savings rate" value={pct(next.savingsRate)} sub={next.year+' projected'}/>
 </div>
 <div className="pair">
 <Group title="First retirement budget" action={<button onClick={()=>openSection(0)}>Edit</button>}>
 <p>{p.retirement.year} · {plan.baseYear} dollars per month · {plan.inclusiveSpend?'Inclusive spending':'Child costs extra'}</p>
 {['housing','children','healthcare','loanPayment','living'].map((k,i)=><div className="line" key={k}><span>{['Housing','Children','Healthcare','Loan payments','Other living costs'][i]}</span><div className="grow"><Gauge value={p.retirement[k]} max={p.retirement.spending}/></div><b>{units(p.retirement[k]/p.retirement.priceIndex/12,0)}</b></div>)}
 <div className="line"><b>Annual spending</b><b>{units(p.retirement.spending/p.retirement.priceIndex,0)}</b></div>
 <p>Income taxes are separate. One-time expenses can raise the annual total.</p>
 </Group>
 <Group title="Before age 60" action={<button onClick={()=>openSection(5)}>Review access</button>}>
 <p>At the start of retirement in {plan.baseYear} dollars</p>
 {['cash','taxable','rothBasis','traditional'].map((k,i)=><div className="line" key={k}><span>{['Cash','Taxable investments','Roth contribution basis','Pretax retirement'][i]}</span><b>{units(p.retirementStart[k]/p.retirementStart.priceIndex,0)}</b></div>)}
 <p>{firstGap&&firstGap.age<60?'At age '+firstGap.age+', the fixed-return path falls short by '+units(firstGap.shortfall/firstGap.priceIndex,0)+' with '+units((firstGap.traditional+firstGap.roth)/firstGap.priceIndex,0)+' in traditional and Roth accounts.':'Review five-year conversion timing and taxable cost basis before relying on withdrawals.'}</p>
 <button onClick={()=>go(1)}>Explore conversion amounts →</button></Group>
 </div><div className="pair"><Group title="Investments today" action={<button className="bare" onClick={()=>go(7)}>View lots <ChevronRight/></button>}>
 {Object.entries({'Taxable':start.taxable,Traditional:start.traditional,Roth:start.roth,HSA:start.hsa}).map(([name,value])=><div key={name} className="line"><span>{name}</span><div className="grow"><Gauge value={value} max={total.invested}/></div><b>{cash(value)}</b></div>)}
 <div className="line"><b>Total investments</b><b>{cash(total.invested)}</b></div></Group>
 <Group title={'Cash flow · '+next.year} action={<button className="bare" onClick={()=>openSection(1)}>Paycheck <ChevronRight/></button>}>
 {Object.entries({'Gross pay':next.income,'Income and payroll taxes':next.taxes+next.payroll,'Living expenses':next.spending,'Investment contributions':next.contributions,'Market growth':next.growth}).map(([k,v])=><div className="line" key={k}><span>{k}</span><b>{units(v,0)}</b></div>)}</Group>
 </div>
 <Group title="Recorded cash flow" action={<button className="bare" onClick={()=>go(6)}>Open budget <ChevronRight/></button>}>{book.transactions.length?<div className="stats"><Metric title="This month" value={fmt(today(),true)}/><Metric title="Net cash flow" value={signed(monthly.net)}/><Metric title="Monthly savings rate" value={pct(monthly.net/monthly.income*100)}/><Metric title="Year-to-date rate" value={pct((year.income-year.expense)/year.income*100)}/></div>:<p>Record income and expenses in Budget to see your actual savings rates.</p>}</Group>
 <Group title="Withdrawal rates" action={<button className="bare" onClick={()=>openSection(5)}>Withdrawal settings <ChevronRight/></button>}>
 <Table columns={['Annual draw','Portfolio target','First age at target','Gross draw at retirement']} rows={p.rates.map(r=>[r.rate+'%',units(r.target,0),r.fireAge??'Beyond horizon',units(r.spending,0)])}/>
 <p>The target is annual spending divided by the draw rate. The first age at target assumes continued work if needed. Spending at retirement uses the starting portfolio at the chosen retirement age. Neither test guarantees funding for life.</p>
 </Group>
 </>
}
function Compare(props){
 const {book,projected,plan,changePlan,active,modal,confirm,commit,go,results}=props;
 const [selected,choose]=useState(book.scenarios.map(s=>s.id).slice(0,4));
 const displayed=[active.id,...selected.filter(id=>id!==active.id&&results.some(s=>s.id===id))].slice(0,6);
 const list=displayed.map(id=>results.find(s=>s.id===id)).filter(Boolean);
 const copy=(name='Copy of '+active.name,patch={})=>modal({mode:'scenario',title:'Save a new scenario',name,plan:{...plan,...patch}});
 const remove=s=>confirm('Delete '+s.name+'?',<p>All shared balances and other scenarios are kept.</p>,()=>commit({...book,scenarios:book.scenarios.filter(t=>t.id!==s.id),active:book.scenarios.find(t=>t.id!==s.id).id}),'Delete',true);
 return <>
 <div className="bar"><div><h2>{active.name}</h2><p>Edits save to this plan. Duplicate it to try changes while preserving the original.</p></div>
 <div className="actions"><button onClick={()=>modal({mode:'scenario',title:'Rename scenario',item:active})}>Rename</button><button className="primary" onClick={()=>copy()}><Copy/>Duplicate</button><button className="icon" aria-label="Delete scenario" disabled={book.scenarios.length<2} onClick={()=>remove(active)}><Trash2/></button></div></div>
 <section className="card choices">{results.map(s=><label key={s.id}><input type="checkbox" disabled={s.id===active.id||(!displayed.includes(s.id)&&list.length>=6)} checked={displayed.includes(s.id)} onChange={e=>choose(e.target.checked?[...displayed,s.id]:displayed.filter(id=>id!==s.id))}/>{s.name}</label>)}</section>
 <Trends {...props} scenarios={list}/>
 <Group title="Side by side">
 <Table columns={['Scenario',...list.map(s=><button className={s.id===active.id?'primary':''} onClick={()=>commit({...book,active:s.id})}>{s.name}</button>)]} rows={[
 ['Stop work at',...list.map(s=>s.plan.retireAge)],['Partner stops at your age',...list.map(s=>s.plan.partnerStart?s.plan.partnerRetireAge:'—')],['Include child costs',...list.map(s=>s.plan.inclusiveSpend?'Yes':'Extra')],['First year actual budget · real',...list.map(s=>units(s.result.retirement.spending/s.result.retirement.priceIndex,0))],['Retirement spending',...list.map(s=>units(s.plan.retirementSpend,0))],['Rate',...list.map(s=>s.plan.withdrawalRate+'%')],['Target reached · year & age',...list.map(s=>fire(s.result))],['At retirement · real',...list.map(s=>units(s.result.retirementStart.realInvestable,0))],['Annual draw · real',...list.map(s=>units(s.result.sustainable,0))],['First unfunded age',...list.map(s=>s.result.failureAge??'None')],['Final age',...list.map(s=>s.plan.endAge)],['Final worth · real',...list.map(s=>units(s.result.years.at(-1).real,0))],['Children modeled',...list.map(s=>s.plan.births.join(', ')||'None')],['Relocate to',...list.map(s=>s.plan.moveYear?s.plan.destination:'No move')],['Housing',...list.map(s=>s.plan.buy?'Buy '+s.plan.buyYear:'Rent')]]}/>
 <p>Select a column heading to edit that plan. Up to six displayed. All share current balances and the same opening tax liability. Check start years and horizons before comparing real values.</p>
 </Group>
 <ScenarioRisk key={active.id} rows={list} accounts={book.accounts} taxDue={props.taxDue} copy={copy}/>
 <Group title={'Adjust '+active.name} action={<button onClick={()=>go(2)}>All assumptions <ArrowRight/></button>}><Assumptions plan={plan} changePlan={changePlan}/><Knobs plan={plan} changePlan={changePlan} keys="retirementReturn taxableReturn postReturn inflation brokerageMonthly annualConversion"/></Group>
 <Group title="Create a variation"><p>Each button starts a copy with the indicated assumption changed. Other inputs stay as they are.</p>
 <div className="actions"><button onClick={()=>copy('Work five more years',{retireAge:Math.min(plan.endAge,plan.retireAge+5),partnerRetireAge:Math.min(plan.endAge,plan.partnerRetireAge+5)})}>Retire 5 years later</button>
 <button onClick={()=>copy('Higher returns',returnShift(plan,1))}>Returns +1 pp</button>
 <button onClick={()=>copy('Lower returns',returnShift(plan,-2))}>Returns −2 pp</button>
 <button onClick={()=>copy('Different housing',{buy:!plan.buy})}>{plan.buy?'Rent':'Buy'}</button><button onClick={()=>copy('Family timeline',{births:plan.births.length?[]:[plan.baseYear+5]})}>{plan.births.length?'No children':'One child'}</button>
 <button onClick={()=>copy('Relocation timeline',{moveYear:plan.moveYear?0:plan.baseYear+5})}>{plan.moveYear?'Stay':'Move in five years'}</button></div>
 </Group>
 <Warnings projected={projected}/>
 </>
}
function returnShift(plan,by){
 return Object.fromEntries(['retirementReturn','taxableReturn','postReturn','usReturn','internationalReturn','bondReturn'].map(k=>[k,Math.min(100,Math.max(-99,plan[k]+by))]));
}
const ledger={
 'Balances':'netWorth investable cash taxable traditional roth hsa equity debt unvested shortfall',
 'Income & tax':'salary partner income payroll taxes magi gains dividends savingsRate',
 'Spending':'spending housing children healthcare living subsidy relocation loanPayment interest mortgageInterest principal',
 'Investing':'contributions k401 match ira brokerage brokerageGap hsaContribution growth fees basis',
 'Withdrawals':'withdrawals taxableDraw traditionalDraw rothDraw hsaDraw conversion rothBasis unlocked rmd shortfall'
};
const captions={living:'Other living costs',k401:'401(k)',ira:'Roth IRA',hsa:'HSA',magi:'MAGI',hsaContribution:'HSA deposit',rmd:'RMD',hsaDraw:'HSA draw',taxes:'Non-payroll taxes'};
const caption=k=>captions[k]||k[0].toUpperCase()+k.slice(1).replace(/[A-Z]/g,m=>' '+m.toLowerCase());
function Timeline(props){
 const {projected,plan}=props;
 const [group,setGroup]=useState('Balances'),[real,setReal]=useState(false),[selected,select]=useState(plan.retireAge);
 const r=projected.years.find(y=>y.age===selected)||projected.years[1],cols=ledger[group].split(' ');
 const show=(y,k)=>y[k]==null?'—':k==='savingsRate'?y.income?pct(y[k]):'—':units(y[k]/(real?y.priceIndex:1),0);
 return <>
 <Trends {...props}/>
 <Group title={'Year '+r.year+' · Age '+r.age} action={<div className="switch">{['Nominal','Real'].map((s,i)=><button key={s} className={i===+real?'active':''} onClick={()=>setReal(!!i)}>{s}</button>)}</div>}>
 <input aria-label="Inspect age" type="range" value={r.age} min={plan.age} max={plan.endAge} onChange={e=>select(+e.target.value)}/>
 <div className="stats"><Metric title="Net worth" value={show(r,'netWorth')}/><Metric title="Healthcare" value={show(r,'healthcare')}/><Metric title="Taxes incl. payroll" value={units((r.taxes+r.payroll)/(real?r.priceIndex:1),0)}/><Metric title="Funding gap" value={show(r,'shortfall')} accent={r.shortfall?'neg':''}/></div></Group>
 <Group title="Year-by-year ledger" action={<button onClick={()=>download('projection.csv',csvRows([...new Set(projected.years.flatMap(Object.keys))],projected.years))}><ArrowDownToLine/>Full data CSV</button>}>
 <p>{real?'In '+plan.baseYear+' dollars':'Nominal USD'}. The opening year shows current balances after estimated taxes. Later rows are year-end projections. The brokerage gap shows any shortfall against the annual deposit target. The export includes nominal fields plus real net worth and investable amounts.</p>
 <div className="subnav">{Object.keys(ledger).map(g=><button key={g} className={g===group?'active':''} onClick={()=>setGroup(g)}>{g}</button>)}</div>
 <Table columns={['Year · Age',...cols.map(caption)]} rows={projected.years.map(y=>[<button className={y.age===r.age?'primary':'bare'} onClick={()=>select(y.age)}>{y.year} · {y.age}</button>,...cols.map(k=>show(y,k))])}/>
 </Group></>
}
function Risk({risk,trials,setTrials,seed,setSeed,plan,changePlan}){
 const [type,choose]=useState('mc');
 const output=risk?.[type];
 return <>
 <Group title="Sequence risk" action={<div className="switch"><button className={type==='mc'?'active':''} onClick={()=>choose('mc')}>Monte Carlo</button><button className={type==='past'?'active':''} onClick={()=>choose('past')}>Historical</button></div>}>
 {type==='mc'?<>
 <p>{plan.compoundRates?'Lognormal gross returns calibrated to a compound growth target.':'Normal annual real returns with an arithmetic mean. Volatility lowers typical compounded growth.'} Investments share one shock each year. Inflation is fixed. A trial succeeds when all years through age {plan.endAge} are funded. This simulation cannot capture every market or personal risk.</p>
 <div className="gridfields"><label>Trial count<select value={trials} onChange={e=>setTrials(+e.target.value)}>{[100,250,500,1000,5000].map(v=><option key={v}>{v}</option>)}</select></label>
 <Live title="Random seed" value={seed} change={v=>{if(!Number.isInteger(v)||v<=0||v>=2147483647)throw Error('Enter a positive integer below 2147483647');setSeed(v)}}/>
 <Live title="Annual volatility (%)" value={plan.volatility} change={v=>changePlan({...plan,volatility:v})}/></div></>:
 <p>Overlapping {plan.endAge-plan.age}-year US windows covering accumulation and retirement. US equities proxy all stocks, including international. Bonds use 10-year Treasuries. Source data include <a href="https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datafile/histretSP.html" target="_blank" rel="noreferrer">US returns</a> and <a href="https://www.minneapolisfed.org/about-us/monetary-policy/inflation-calculator/consumer-price-index-1913-" target="_blank" rel="noreferrer">CPI</a> from 1928 through 2025. Returns are adjusted for historical inflation, then converted to the plan’s inflation rate so salaries, taxes and expenses stay comparable. Windows overlap.</p>}
 </Group>
 {risk?.error?<p className="notice">{risk.error}</p>:output?<Group title="Real net worth by age" action={<button onClick={()=>download('risk-'+type+'.csv',csvRows(['start','success','failureAge','blocked','real'],output.results))}><ArrowDownToLine/>Outcomes CSV</button>}>
 <div className="stats"><Metric title="Funded through final age" value={pct(output.successRate)}/><Metric title={type==='mc'?'Trials':'Historical windows'} value={output.trials}/><Metric title="Median final wealth" value={units(output.years.at(-1).p50,0)}/><Metric title="10th percentile" value={units(output.years.at(-1).p10,0)}/></div>
 <div className="stats">
 <Metric title="All years funded" value={output.results.filter(r=>r.success).length}/>
 <Metric title="Gap with locked funds" value={output.results.filter(r=>r.blocked).length} sub="First gap before age 60"/>
 <Metric title="Other early gaps" value={output.results.filter(r=>!r.success&&!r.blocked&&r.failureAge<60).length}/>
 <Metric title="First gap at 60+" value={output.results.filter(r=>r.failureAge>=60).length}/>
 </div>
 <p>A single unfunded expense counts as failure. The locked-funds count flags cases with more in retirement accounts than the first shortfall. Access can involve taxes and restrictions. Later values on failed paths carry an unpaid deficit and are illustrative only.</p>
 <Lines data={output.years} names={[['p50','Median'],['p10','10th percentile'],['p90','90th percentile']]} age retire={plan.retireAge}/>
 <p>Each point is a cross-section of outcomes in {plan.baseYear} dollars. The percentile lines may follow different trials from one year to the next.</p>
 <details><summary>Lowest final balances</summary><Table columns={[type==='mc'?'Trial':'Start year','First gap at age','Final net worth']} rows={output.results.slice().sort((a,b)=>a.real-b.real).slice(0,15).map(x=>[x.start,x.failureAge??'None',units(x.real,0)])}/></details>
 </Group>:<Empty>{risk?.progress?risk.progress+' of '+trials+' paths calculated':'Recalculating paths…'}</Empty>}
 </>
}
function useRisk(book,plan,taxDue,trials,seed,enabled){
 const [data,setData]=useState(null);
 const key=JSON.stringify([book.accounts,plan,taxDue,trials,seed]); const ready=data?.key===key && !!data?.mc;
 useEffect(()=>{
  if(!enabled||ready)return;
  let steps,past;
  function batch(){
   try{
    if(!steps){
     const [accounts,p,due,n,s]=JSON.parse(key);
     steps=simulationSteps(accounts,p,due,n,s);
     past=testHistory(accounts,p,due);
    }
    const next=steps.next();
    if(next.done)setData({key,mc:next.value,past});
    else{
      if(next.value%200===0)setData({key,progress:next.value,past});
      timer=setTimeout(batch,0);
    }
   }catch(e){setData({key,error:e.message})}
  }
  let timer=setTimeout(batch,300);
  return ()=>clearTimeout(timer);
 },[key,enabled,ready]);
 return data?.key===key?data:null;
}
function Tracker(){
 const [initial]=useState(readBook),[book,setBook]=useState(initial.book),[page,changePage]=useState(0),[section,select]=useState(0);
 const [menu,toggle]=useState(false),[month,setMonth]=useState(today().slice(0,7)),[popup,modal]=useState(null),[error,setError]=useState('');
 const [realBook,leave]=useState(null),demo=!!realBook;
 const [trials,setTrials]=useState(()=>document.querySelector('meta[name="audit-trials"]')?5000:1000),[seed,setSeed]=useState(42);
 const raw=useRef(initial.raw),undos=useRef([]),last=useRef(0),directFile=useRef();
 const [dark,darken]=useState(()=>{try{return localStorage.getItem('nwt_theme')==='dark'}catch{return false}});
 const active=book.scenarios.find(s=>s.id===book.active),plan=active.plan;
 const currentTax=calcTax(book.tax); const taxDue=Math.max(0,currentTax.federalDue)+Math.max(0,currentTax.stateDue);
 const results=useMemo(()=>book.scenarios.map(s=>({...s,result:projectLife(book.accounts,s.plan,taxDue)})),[book.accounts,book.scenarios,taxDue]);
 const projected=results.find(s=>s.id===book.active).result;
 const risk=useRisk(book,plan,taxDue,trials,seed,page===4||(page===0&&book.accounts.length>0));
 const go=i=>{changePage(i);toggle(false);window.scrollTo(0,0);setError('')};
 const openSection=i=>{select(i);go(2)};
 function commit(next,action='save'){
  const clean=validate(next);
  if(!demo){
   if(initial.error)throw Error('Saved data is unreadable. Download a copy before recovery.');
   raw.current=writeBook(clean,raw.current);
  }
  if(action!=='undo'&&(action!=='live'||Date.now()-last.current>850||!undos.current.length)){
   undos.current=[book,...undos.current.slice(0,11)];
  }
  last.current=action==='live'?Date.now():0;
  setBook(clean);setError('');
 }
 function safe(fn){try{return fn()}catch(e){setError(e.message)}}
 const changePlan=next=>commit({...book,scenarios:replace(book.scenarios,{...active,plan:next})},'live');
 const confirm=(title,body,run,action,risk)=>modal({mode:'confirm',title,body,run,action,risk});
 const restore=data=>{commit(data);select(0);go(0)};
 const switchDemo=()=>safe(()=>{
  if(demo){setBook(realBook);leave(null)}
  else{const b=sample();leave(book);setBook(b)}
  undos.current=[];go(0);select(0);
 });
 const directImport=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  try{
   if(f.size>12000000)throw Error('Please choose a backup under 12 MB.');
   const data=validate(JSON.parse(await f.text()));
   confirm('Open this financial plan?',<><p>{f.name} · {data.accounts.length} accounts · {data.scenarios.length} scenarios</p><p>Restoring replaces your current records in this browser. Download a backup first to keep a copy.</p><button type="button" onClick={()=>download('backup.json',book)}>Save current records</button></>,()=>restore(data),'Restore plan');
  }catch(x){setError(x.message)}
 };
 const props={book,commit,confirm,modal,projected,taxDue,active,results,plan,changePlan,risk,raw:demo?null:initial.raw,trials,setTrials,seed,setSeed,go,openSection,section,select,month,setMonth,restore,demo,tryDemo:switchDemo,file:directFile};
 const pageView=[
  <Overview {...props}/>,<Compare {...props}/>,<Life {...props} key={active.id+':'+section}/>,<Timeline {...props}/>,<Risk {...props}/>,
  <Accounts {...props}/>,<Budget {...props} changePlan={changePlan}/>,
  <InvestmentPanel key={active.id} accounts={book.accounts} lots={book.lots} onChange={lots=>safe(()=>commit({...book,lots}))} plan={plan} changePlan={p=>safe(()=>changePlan(p))}/>,
  <TaxPanel tax={book.tax} onChange={tax=>safe(()=>commit({...book,tax},'live'))}/>,
  <Backups {...props}/>,<GoalPanel {...props} key={active.id+JSON.stringify([book.accounts,plan,taxDue])}/>
 ][page];
 return <div className={'tracker'+(dark?' dark':'')}>
 {menu&&<button className="scrim" aria-label="Close navigation" onClick={()=>toggle(false)}/>}
 <aside className={menu?'opened':''}><div className="brand"><svg viewBox="0 0 40 40"><rect width="40" height="40" rx="11" fill="#103c32"/><path d="M8 30L20 10h7L15 30zm12 0 8-13 4 7-4 6z" fill="#b2f8c7"/></svg>Net Worth</div>
 <nav>{[0,10,1,2,3,4,5,6,7,8,9].map(i=>({page:pages[i],i})).map(({page:[label,Icon],i})=><React.Fragment key={label}>{[0,5,9].includes(i)&&<small>{i===0?'Planning':i===5?'Records':'Storage'}</small>}<button aria-current={page===i?'page':undefined} onClick={()=>go(i)}><Icon/>{label}</button></React.Fragment>)}</nav>
 <div className="local"><ShieldCheck/>{demo?'Temporary sample':initial.error?'Storage unavailable':'Local only · USD'}</div>
 </aside>
 <main><div className="wrap">
 <header className="bar"><div className="actions"><button className="icon mobile" onClick={()=>toggle(true)} aria-label="Navigation"><Menu/></button><h1>{pages[page][0]}</h1></div>
 <div className="actions"><select aria-label="Active scenario" value={active.id} onChange={e=>safe(()=>commit({...book,active:e.target.value}))}>{book.scenarios.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>
 <button className="icon" title="Undo last change" aria-label="Undo" disabled={!undos.current.length} onClick={()=>safe(()=>{commit(undos.current[0],'undo');undos.current.shift()})}><Undo2/></button>
 <button className="icon" title="Switch theme" aria-label="Switch theme" onClick={()=>{darken(!dark);try{localStorage.setItem('nwt_theme',dark?'light':'dark')}catch{}}}>{dark?<Sun/>:<Moon/>}</button>
 <button className="icon" aria-label="Download backup" title="Download backup" onClick={()=>download('backup.json',book)}><ArrowDownToLine/></button>
 </div></header>
 <input hidden type="file" accept=".json" ref={directFile} onChange={directImport}/>
 {demo&&<div className="bar notice">Sample data · Changes stay in this session.<button onClick={switchDemo}>Exit sample</button></div>}
 {initial.error&&<div className="notice">Storage unavailable or damaged. Editing is disabled to protect your data. {initial.error}<button onClick={()=>safe(()=>{const saved=localStorage.getItem(KEY);if(saved)download('raw.json',saved)})}>Export raw copy</button></div>}
 {error&&<div className="bar notice" role="alert">{error}<button onClick={()=>setError('')}>Dismiss</button></div>}
 {book.notes.length>0&&page===0&&<details className="planNotes"><summary>Imported assumptions and missing inputs · {book.notes.length} notes</summary><ul>{book.notes.map((note,i)=><li key={i}>{note}</li>)}</ul></details>}
 {pageView}
 <footer>Local financial model · USD · {demo?'Sample data':'Valid edits save on this device'}. Projections depend on assumptions. Review taxes, eligibility and missing costs before making decisions.</footer>
 </div></main>
 {popup&&<Editor modal={popup} book={book} month={month} commit={commit} close={()=>modal(null)}/>}
 </div>
}
export default class App extends React.Component{
 state={error:null};
 static getDerivedStateFromError(error){return {error}}
 render(){if(!this.state.error)return <Tracker/>;
 return <div className="tracker"><section className="card"><h2>The planner could not display this data.</h2><p>{this.state.error.message}</p><button onClick={()=>window.location.reload()}>Reload</button><button onClick={()=>download('recovery.json',JSON.parse(localStorage.getItem(KEY)))}>Export records</button></section></div>}
}
