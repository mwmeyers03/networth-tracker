import { today, validate as validateBase } from './finance';
import {defaultTax,validateTax} from './tax';
import {defaultPlan,validatePlanner} from './planner';
import {validateLots} from './InvestmentPanel';
export const KEY='nwt_book_v3';
export const basePlan={income:0,spend:0,monthly:0,rate:0,inflation:0,years:10,goal:100000,extra:0};
export function validate(state){
 if(state?.version!==3)throw Error('Expected a v3 financial plan backup.');
 const base=validateBase({...state,version:2,plan:basePlan,scenarios:[]});
 if(!Array.isArray(state.scenarios)||!state.scenarios.length||state.scenarios.length>30)throw Error('Provide between 1 and 30 saved scenarios.');
 const ids=new Set();
 const scenarios=state.scenarios.map(({id,name,plan})=>{
  if(!id||typeof id!=='string'||id.length>100||ids.has(id)||typeof name!=='string'||!name.trim()||name.length>80)throw Error('Invalid scenario name or ID.');
  ids.add(id);return {id,name:name.trim(),plan:validatePlanner(plan)};
 });
 if(!ids.has(state.active))throw Error('Missing active scenario.');
 const {accounts,budget,transactions}=base;
 const notes=state.notes||[];
 if(!Array.isArray(notes)||notes.length>40||notes.some(n=>typeof n!=='string'||n.length>1000))throw Error('Invalid planning notes.');
 return {version:3,accounts,budget,transactions,scenarios,active:state.active,notes,tax:validateTax(state.tax),lots:validateLots(state.lots,accounts)};
}
export function blank(){
 return {version:3,accounts:[],transactions:[],budget:[],scenarios:[{id:'primary',name:'Base case',plan:defaultPlan()}],active:'primary',tax:defaultTax(),lots:[],notes:[]};
}
export const uid=()=>window.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
export const monthAt=(ms,delta=0)=>{
 const [year,month]=ms.split('-').map(Number);
 return new Date(Date.UTC(year,month-1+delta,1)).toISOString().slice(0,7);
};
export function sample(){
 const now=today();
 const b=blank();
 const balances=[
 ['Everyday checking','cash',3285,4500,3688,3800,4050,4280,4475,4200,4810,4580,4960,5420,5200],
 ['Reserve','cash',6300,6600,7000,7000,7300,7400,7400,7800,7800,8100,8400,8700,9000],
 ['Index funds','investment',12100,12400,12800,13500,14900,15700,15650,15200,16700,17000,16420,17930,18550],
 ['Workplace pension','retirement',24700,25100,25200,25800,26580,26500,26950,27000,28040,28250,28150,29400,30250],
 ['Auto loan','debt',12800,12400,12000,11600,11200,10800,10400,10000,9600,9200,8800,8400,8000],
 ['Credit card','debt',400,500,1400,900,700,1800,1200,2200,1400,1100,1120,750,620]
 ];
 b.accounts=balances.map(([name,type,...values],i)=>({id:uid(),name,type,apr:i===4?5:i===5?18:0,payment:i===4?450:i===5?90:0,history:values.map((amount,j)=>({date:j===12?now:monthAt(now,j-12)+'-01',amount}))}));
 b.budget=[['Housing',1620],['Groceries',380],['Transit',160],['Dining',120],['Utilities',180]].map(([category,limit])=>({id:uid(),category,limit}));
 for(let i=0;i<4;i++) for(const [label,category,amount] of [['Paycheck','Salary',4800],['Rent','Housing',1620],['Supermarket','Groceries',234+i*13],['Train pass','Transit',72],['Lunch','Dining',39],['Electric','Utilities',131],['Dinner','Dining',95]]){
  b.transactions.push({id:uid(),date:monthAt(now,-i)+'-01',label,category,kind:category==='Salary'?'income':'expense',amount});
 }
 b.scenarios.push({id:'later',name:'Later retirement',plan:{...b.scenarios[0].plan,retireAge:60}},{id:'weaker',name:'Slower growth',plan:{...b.scenarios[0].plan,taxableReturn:2,retirementReturn:3,postReturn:1}}); return validate(b);
}
export function readBook(){
 try{
  const raw=localStorage.getItem(KEY);
  return {book:raw===null?blank():validate(JSON.parse(raw)),raw};
 }catch(e){return {error:e.message,book:blank()};}
}
export function writeBook(book,raw){
 const next=JSON.stringify(book);
 if(localStorage.getItem(KEY)!==raw)throw new Error('Another window changed this book. Reload before editing.');
 localStorage.setItem(KEY,next);
 return next;
}
export function download(name,value){
 const csv=name.endsWith('.csv');
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([csv?value:JSON.stringify(value,null,2)],{type:csv?'text/csv;charset=utf-8':'application/json'}));
 a.download='net-worth-'+today()+'-'+name;
 document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
export const txHeaders=['date','kind','category','label','amount'];
export const acHeaders=['accountId','name','type','subtype','apr','payment','date','amount'];
export function csvRows(headers,rows){
 const cell=v=>{
  let s=String(v??'');
  if(typeof v==='string'&&/^[\s]*[=+@'-]/.test(v))s="'"+v;
  return '"'+s.replaceAll('"','""')+'"';
 };
 return [headers.join(','),...rows.map(row=>headers.map(k=>cell(row[k])).join(','))].join('\r\n');
}
export function csvParse(text){
 let rows=[],row=[],quoted=false,after=false,v='';
 text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')+'\n';
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(c==='"'){
   if(quoted&&text[i+1]==='"'){v+=c;i++;continue;}
   if(!quoted&&(after||v))throw Error('Unexpected quote in CSV.');
   after=quoted;quoted=!quoted;continue;
  }
  if(!quoted&&(c===','||c==='\n')){
   row.push(v.replace(/^'(?=\s*[=+@'-])/,''));
   v='';after=false;
   if(c==='\n'){if(row.length>1||row[0].trim())rows.push(row);row=[];}
  }else if(after) throw Error('Unexpected text after a quoted field.');
  else v+=c;
 }
 if(quoted||rows.length<2)throw Error('Expected a header and at least one data row.');
 return rows;
}
export function importCSV(text,book){
 const [headers,...rows]=csvParse(text);
 const tx=headers.join(',')===txHeaders.join(',');
 const num=v=>{if(!/^\d+(\.\d{1,2})?$/.test(v))throw Error('Use positive numbers with no currency symbols and up to two decimals.');return Number(v);};
 if(!tx&&headers.join(',')!==acHeaders.join(','))throw Error('Columns must match one of the CSV templates.');
 const data=JSON.parse(JSON.stringify(book));
 const key=t=>JSON.stringify([t.date,t.kind,t.category,t.label,t.amount]);
 const keys=new Map();
 for(const t of data.transactions)keys.set(key(t),(keys.get(key(t))||0)+1);
 let skipped=0;
 const byId=new Map(data.accounts.map(a=>[a.id,a]));
 const groups=new Map();
 for(const row of rows){
  if(row.length!==headers.length)throw Error('Column count mismatch.');
  if(tx){
   const [date,kind,category,label,value]=row;
   const t={id:uid(),date,kind,category,label,amount:num(value)};
   const k=key(t);
   if(keys.get(k)>0){keys.set(k,keys.get(k)-1);skipped++;continue;}
   data.transactions.push(t);
  }else{
   const [accountId,name,type,subtype,apr,payment,date,value]=row;
   const id=accountId||groups.get(name)||uid();
   if(!accountId)groups.set(name,id);
   let a=byId.get(id);
   if(!a){
    a={id,name,type,subtype:subtype||undefined,apr:num(apr||'0'),payment:num(payment||'0'),history:[]};
    byId.set(id,a); data.accounts.push(a);
   }
   if((a.subtype&&subtype&&a.subtype!==subtype)||a.name!==name||a.type!==type||Number(a.apr||0)!==num(apr||'0')||Number(a.payment||0)!==num(payment||'0'))throw Error('Conflicting account details for '+name+'.');
   const amount=num(value),found=a.history.find(h=>h.date===date);
   if(found){if(found.amount!==amount)throw Error('Conflicting balances for '+name+' on '+date+'.');skipped++;}
   else a.history.push({date,amount});
  }
 }
 return {data:validate(data),summary:(rows.length-skipped)+' new rows · '+skipped+' already recorded'};
}
export function legacy(){
 const keys=['globals','michaelExpenses','briannaExpenses','retirementExpenses','overrides'];
 const backup={};
 for(const k of keys){
  const v=localStorage.getItem('nwt_'+k);
  if(v!==null)backup[k]=JSON.parse(v);
 }
 const accounts=[];
 for(const [field,name,type] of [['total401kBal','401(k)','retirement'],['rothBal','Roth','retirement'],['brokerageBal','Brokerage','investment'],['savingsBal','Savings','cash']]){
  const history=[];
  for(const [year,row] of Object.entries(backup.overrides||{})){
   const date=year+'-12-31';
   if(date<=today()&&Number.isFinite(row[field])&&row[field]>=0)history.push({date,amount:Math.round(row[field]*100)/100});
  }
  if(history.length)accounts.push({name,type,subtype:field==="rothBal"?"roth":undefined,id:uid(),history,apr:0,payment:0});
 }
 return {accounts,backup};
}
