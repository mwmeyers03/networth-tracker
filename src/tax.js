// US federal planning model. See TaxPanel for sources and limitations.
// Only 2026 and 2027 are published schedules. Future thresholds are scenarios.
const positive=x=>Math.max(0,x);
const pct=x=>Math.max(0,Math.min(1,x));
const rules=[
 {single:[16100,49450,545500,12400,50400,105700,201775,256225,640600],
 head:[24150,66200,579600,17700,67450,105700,201750,256200,640600],
 joint:[32200,98900,613700,24800,100800,211400,403550,512450,768700]},
 {single:[16600,51050,563200,12800,52025,109125,208325,264550,661375],
 head:[24925,68350,598400,18250,69650,109100,208300,264550,661350],
 joint:[33200,102100,633600,25600,104050,218250,416650,529100,793650]}];
const rates=[.10,.12,.22,.24,.32,.35,.37];
const scale=(year,inflation)=>(1+inflation)**Math.max(0,year-2027);
function taxLimits(year=2026,inflation=.025){
 const s=scale(year,inflation),b=year>2026;
 const a=b?[25500,7500,4500,9000,192300,158000,173000,250000,260000]:[24500,7500,4400,8750,184500,153000,168000,242000,252000];
 const [k401,ira,hsaSingle,hsaFamily,ssCap,rothStart,rothEnd,rothJointStart,rothJointEnd]=a.map(n=>Math.round(n*s));
 return {k401,ira,hsaSingle,hsaFamily,ssCap,rothStart,rothEnd,rothJointStart,rothJointEnd};
}
function aca({year=2026,magi=0,size=1,benchmark=0,premium=0,inflation=.025,eligible=true}={}){
 const b=year>2026;
 const fpl=((b?15960:15650)+(b?5680:5500)*positive(size-1))*scale(year,inflation);
 const level=100*magi/fpl,steps=[100,133,150,200,250,300,400];
 const a=b?[2.15,3.23,4.30,6.78,8.66,10.22,10.22]:[2.10,3.14,4.19,6.60,8.44,9.96,9.96];
 let i=0;while(i<5&&level>=steps[i+1])i++;
 const rate=(i===0?a[0]:a[i]+(a[i+1]-a[i])*(level-steps[i])/(steps[i+1]-steps[i]))/100;
 const subsidy=eligible&&level>=100&&level<=400?Math.min(premium,positive(benchmark-magi*rate)):0;
 return {fpl,level,rate,subsidy,net:positive(premium-subsidy)};
}
function calcTax(o={}){
 const {year=2026,status='single',inflation=.025}=o;
 const b=year>2026,s=scale(year,inflation),joint=status==='joint',lim=taxLimits(year,inflation);
 const [standard,low,high,...brackets]=(rules[+b][status]||rules[+b].single).map(n=>n*s);
 const amount=k=>Number(o[k])||0;
 const rows=[o,...(o.jobs||[])];
 let wages=0,ss=0,spouse=0,med=0,withheld=0;
 for(const row of rows){
   const w=+row.wages||0,base=+(row.ssWages??w);
   wages+=w;
   if(joint&&row.spouse)spouse+=base;else ss+=base;
   med+=+(row.medicareWages??base);
   withheld+=+row.withheld||0;
 }
 const payroll=.062*(Math.min(lim.ssCap,ss)+Math.min(lim.ssCap,spouse))+.0145*med;
 const profit=amount('seIncome')-amount('seExpenses');
 const self=profit*.9235>=400?profit*.9235:0;
 const seSS=.124*Math.min(self,positive(lim.ssCap-ss)),seMed=.029*self,seTax=seSS+seMed;
 const threshold=joint?250000:200000;
 const additional=.009*positive(med+self-threshold);
 const capital=amount('dividends')+positive(amount('gains'));
 const investment=amount('interest')+amount('dividends')+Math.max(-3000,amount('gains'));
 const adjustments=amount('deductibleIRA')+amount('hsa')+amount('selfRetirement');
 const agi=wages+profit+amount('conversion')+amount('ordinary')+investment-seTax/2-adjustments;
 const magi=agi+amount('magiAddback');
 const niit=.038*Math.min(positive(agi-threshold),positive(investment));
 const deduction=Math.max(standard,amount('itemized'));
 const before=positive(agi-deduction);
 const qStart=(b?208300:201750)*s*(joint?2:1);
 const phase=pct((before-qStart)/((joint?150000:75000)*s));
 const allowed=o.qbiMode==='none'?0:o.qbiMode==='service'?1-phase:1;
 const qIncome=positive(profit-seTax/2-amount('selfRetirement'))*allowed;
 const maxWage=allowed*Math.max(.5*amount('businessWages'),.25*amount('businessWages')+.025*amount('propertyBasis'));
 const qCandidate=.2*qIncome-phase*positive(.2*qIncome-maxWage);
 const qbi=Math.min(before,Math.max(qIncome>=1000&&o.material!==false?(b?400:400)*s:0,Math.min(.2*positive(before-capital),qCandidate)));
 const taxable=positive(before-qbi),ordinary=positive(taxable-capital);
 let marginal=.10,incomeTax=0,start=0;
 for(let i=0;i<rates.length;i++){
   const end=brackets[i]??Infinity;
   incomeTax+=rates[i]*positive(Math.min(end,ordinary)-start);
   marginal=rates[i];if(ordinary<end)break;
   start=end;
 }
 const gainsTax=.15*positive(Math.min(high,taxable)-Math.max(ordinary,low))+.2*positive(taxable-Math.max(ordinary,high));
 const childCredit=positive(amount('dependents')*(b?2300:2200)*s-50*Math.ceil(positive(agi-(joint?400000:200000))/1000));
 const federal=positive(incomeTax+gainsTax-childCredit-amount('credits'));
 const state=positive(agi-amount('stateExempt'))*amount('stateRate');
 const total=federal+seTax+niit+additional+state;
 const federalDue=total-state-withheld-amount('estimated')-amount('otherPaid');
 const stateDue=state-amount('statePaid');
 const due=federalDue+stateDue;
 return {agi,magi,wages,investment,profit,withheld,seSS,seMed,seTax,additional,niit,deduction,standard,before,qIncome,qbi,phase,taxable,ordinary,incomeTax,gainsTax,childCredit,federal,state,total,payroll,federalDue,stateDue,due,marginal,effective:total/Math.max(1,agi),rothCash:amount('roth')};
}
const defaultTax=()=>({year:2026,status:'single',jobs:[],qbiMode:'regular',stateRate:0});
function validateTax(input){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Invalid tax inputs');
 const result=defaultTax();
 for(const [key,v] of Object.entries(input)){
  if(key==='jobs'&&Array.isArray(v)&&v.length<=60){
   result.jobs=v.map(job=>{
     if(!job||typeof job!=='object'||Object.keys(job).some(k=>!['spouse','wages','ssWages','medicareWages','withheld'].includes(k)))throw Error('Invalid W-2');
     const r=validateTax(job);
     return Object.fromEntries(Object.keys(job).map(k=>[k,r[k]]));
   });continue;
  }
  if(key==='year'?[2026,2027].includes(v):
     key==='status'?['single','head','joint'].includes(v):
     key==='qbiMode'?['regular','service','none'].includes(v):
     ['provisional','material','spouse'].includes(key)?typeof v==='boolean':
     ['wages','ssWages','medicareWages','withheld','estimated','seIncome','seExpenses','interest','dividends','gains','conversion','ordinary','stateRate','stateExempt','statePaid','otherPaid','deductibleIRA','hsa','selfRetirement','roth','itemized','propertyBasis','businessWages','credits','dependents','magiAddback','benchmark','premium','size'].includes(key)&&
     (v===null||(Number.isFinite(v)&&v<1e11&&v>=(key==='gains'?-1e11:0)&&(key!=='stateRate'||v<=1))))result[key]=v;
  else throw Error('Invalid tax field '+key);
 }
 return result;
}
module.exports={taxLimits,calcTax,aca,defaultTax,validateTax};
