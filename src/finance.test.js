import {
  balance, summarize, changes, history, monthlyHistory, today, cashflow,
  validate, project, payoff,
} from './finance';

const mark=(date,amount)=>({date,amount});
const a=(type,name,marks,extras={})=>({id:name,name,type,history:marks,...extras});
const accounts=[
  a('cash','Bank',[mark('2020-03-01',4.99),mark('2020-01-10',5.19)]),
  a('retirement','Long term',[mark('2020-02-29',2.25)],{subtype:'roth'}),
  a('debt','Loan',[mark('2020-02-01',1.20),mark('2020-03-01',0)],{apr:5,payment:.5}),
];
const plan={income:0,spend:0,monthly:0,rate:0,inflation:0,years:1,goal:100,extra:0};
const transactions=[
  {id:'pay',kind:'income',date:'2020-05-18',category:'Job',label:'Pay',amount:35.7},
  {id:'food',kind:'expense',date:'2020-05-18',category:'FOOD',label:'Meal',amount:10.2},
  {id:'ride',kind:'expense',date:'2020-05-18',category:'Transit',label:'Train',amount:1.3},
  {id:'june',kind:'expense',date:'2020-06-01',category:'food',label:'Tea',amount:5},
];
const budget=[{id:'daily',category:'Food',limit:10.25}];
const sample={version:2,accounts,transactions,budget,plan,scenarios:[]};

test('independent asynchronous marks and complete month ends incl leap year',()=>{
  expect(balance(accounts[0],'2020-01-01')).toEqual(0);
  expect(balance(accounts[0],'2020-01-10')).toEqual(5.19);
  expect(balance(accounts[0],'2020-02-28')).toEqual(5.19);
  expect(balance(accounts[0])).toEqual(4.99);
  const months=monthlyHistory(accounts,4,'2020-03-02');
  expect(months.map(m=>m.date)).toEqual(['2019-12-31','2020-01-31','2020-02-29','2020-03-02']);
  expect(months.map(m=>m.netWorth)).toEqual([0,5.19,6.24,7.24]);
  expect(months.map(m=>m.payments)).toEqual([0,0,.5,0]);
  expect(months[3].invested).toEqual(2.25);
  expect(history(accounts)).toHaveLength(4);
  history(accounts).forEach(({date,...point})=>expect(point).toEqual(summarize(accounts,date)));
  expect(changes(accounts,'2020-02-29').map(r=>r.change)).toEqual([-.2,0,1.2]);
  expect(monthlyHistory(accounts,1)[0].date).toEqual(today());
});

test('case-normalized categories, no omitted expenses or cross-month spill',()=>{
  const r=cashflow(transactions,budget,'2020-05');
  expect(r).toMatchObject({income:35.7,expenses:11.5,net:24.2,remaining:-1.25});
  expect(r.categories[0].remaining).toBe(.05);
  expect(r.categories[1]).toEqual({category:'Transit',limit:0,spent:1.3,remaining:-1.3});
  expect(cashflow(transactions,budget,'2020-06').expenses).toBe(5);
  expect(cashflow(transactions,budget,'2020-07').remaining).toBe(10.25);
});

test('validation preserves subtypes, dates, cents and immutability through JSON',()=>{
  const before=JSON.stringify(sample), normalized=validate(sample);
  expect(normalized.accounts[1].subtype).toBe('roth');
  expect(normalized.accounts[0].history[0].date).toBe('2020-01-10');
  expect(validate(JSON.parse(JSON.stringify(normalized)))).toEqual(normalized);
  expect(JSON.stringify(sample)).toBe(before);
});

test.each([
  {version:1},
  {accounts:[accounts[0],accounts[0]]},
  {accounts:[{...accounts[1],subtype:'other'}]},
  {accounts:[{...accounts[2],apr:101}]},
  {accounts:[{...accounts[2],payment:-1}]},
  {accounts:[a('cash','A',[])]},
  {accounts:[a('cash','A',[mark('2021-02-29',1)])]},
  {accounts:[a('cash','A',[mark('2024-02-29',2),mark('2024-02-29',3)])]},
  {transactions:[{...transactions[0],date:'9999-01-01'}]},
  {transactions:[{...transactions[0],amount:0}]},
  {transactions:[{...transactions[0],amount:1.001}]},
  {transactions:[{...transactions[0],label:' '}]},
  {transactions:[{...transactions[0],amount:Infinity}]},
  {budget:[budget[0],{...budget[0],id:'two',category:' food '}]},
  {plan:{...plan,rate:NaN}},
])('invalid backup rejected before activation %#',changed=>{
  expect(()=>validate({...sample,...changed})).toThrow();
});

test('monthly debt accrual with half-cent rounding and no final overpayment',()=>{
  const loan=a('debt','Test',[mark('2020-01-01',25)],{apr:4.56,payment:30});
  expect(payoff(loan)).toEqual({months:1,interest:.10});
  expect(payoff({...loan,payment:.1})).toEqual({months:null,interest:null});
  expect(payoff({...loan,apr:0,payment:1},4)).toEqual({months:5,interest:0});
});
test('moving funds and paying down debt do not create new wealth',()=>{
  const loan=a('debt','Test',[mark('2020-01-01',300)],{apr:0,payment:25});
  const r=project([loan],{...plan,income:50,monthly:10,extra:25,goal:0});
  expect(r.debtFreeMonth).toBe(6);
  expect(r.goalMonth).toBe(6);
  expect(r.shortfallMonth).toBe(1);
  expect(r.years[1]).toMatchObject({cash:180,invested:120,debt:0,netWorth:300});
});
