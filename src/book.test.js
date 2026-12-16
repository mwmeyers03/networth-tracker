import {KEY,acHeaders,txHeaders,csvRows,blank,sample,validate,writeBook,readBook,importCSV,legacy} from './book';
import {calcTax} from './tax';
import {projectLife} from './planner';

afterEach(()=>localStorage.clear());
test('local records and scenario changes survive serialization without shared references',()=>{
 const original=sample();
 const raw=writeBook(original,null);
 const copy=readBook();
 expect(copy.raw).toEqual(raw);
 expect(copy.book).toEqual(original);
 copy.book.scenarios[0].plan.retireAge=63;
 expect(copy.book.scenarios[1].plan.retireAge).not.toBe(63);
 expect(readBook().book).toEqual(original);
 expect(()=>writeBook(blank(),null)).toThrow(/another window/i);
 expect(localStorage.getItem(KEY)).toBe(raw);
});
test('invalid nested input cannot corrupt the active book',()=>{
 const original=sample();
 writeBook(original,null);
 const corrupt=sample();
 corrupt.scenarios[1].plan.retireAge=10;
 expect(()=>validate(corrupt)).toThrow();
 expect(()=>validate({...original,tax:{...original.tax,stateRate:-9}})).toThrow();
 expect(()=>validate({...original,lots:[{accountId:'missing'}]})).toThrow();
 expect(()=>validate({...original,active:'missing'})).toThrow();
 expect(readBook().book).toEqual(original);
});
test('malformed stored JSON produces a safe recovery state',()=>{
 localStorage.setItem(KEY,'bad data');
 expect(readBook().error).toBeTruthy();
 expect(localStorage.getItem(KEY)).toEqual('bad data');
});
test('CSV import handles quotes, formula prefixes and duplicate line counts',()=>{
 const original=sample();
 original.transactions[0].label='=4+8,"text"';
 original.transactions.push({...original.transactions[0],id:'another'});
 const csv=csvRows(txHeaders,original.transactions);
 expect(csv).toContain("'=4+8");
 const result=importCSV(csv,blank()).data;
 expect(result.transactions.length).toBe(original.transactions.length);
 expect(result.transactions[0].label).toBe(original.transactions[0].label);
 expect(importCSV(csv,result).data).toEqual(result);
});
test('account CSV roundtrips every mark and rejects conflicting entries',()=>{
 const original=sample();
 const rows=original.accounts.flatMap(a=>a.history.map(h=>({...a,...h,accountId:a.id})));
 const csv=csvRows(acHeaders,rows);
 expect(importCSV(csv,blank()).data.accounts).toEqual(original.accounts);
 rows[0].amount+=1;
 expect(()=>importCSV(csvRows(acHeaders,rows),original)).toThrow(/conflict/i);
 expect(()=>importCSV(csv+'\nmalformed',original)).toThrow();
});
test('legacy values are read only on demand, with no defaults, future estimates or normalization of negatives',()=>{
 expect(legacy().accounts).toHaveLength(0);
 const raw=JSON.stringify({2020:{rothBal:900,savingsBal:-50},2200:{rothBal:5000}});
 localStorage.setItem('nwt_overrides',raw);
 expect(legacy().accounts).toEqual([expect.objectContaining({subtype:'roth',history:[{date:'2020-12-31',amount:900}]})]);
 expect(localStorage.getItem('nwt_overrides')).toBe(raw);
});
test('opening tax liability links to projections exactly once and is reduced by payments',()=>{
 const b=sample(),p=b.scenarios[0].plan;
 const t={...b.tax,wages:80000,withheld:100,estimated:500};
 const before=calcTax(t).due,after=calcTax({...t,estimated:1000}).due;
 const a=projectLife(b.accounts,p,before),c=projectLife(b.accounts,p,after);
 expect(before-after).toBeCloseTo(500);
 expect(c.afterTax-a.afterTax).toBeCloseTo(500);
 expect(c.years[0].netWorth-a.years[0].netWorth).toBeCloseTo(500);
 expect(c.years[1].income).toBe(a.years[1].income);
});
