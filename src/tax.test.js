const {calcTax,aca,taxLimits,defaultTax,validateTax}=require('./tax');
test('employee withholding and payments each credit the income bill exactly once',()=>{
 const t=calcTax({wages:66500,withheld:3000,estimated:2000});
 expect(t.federal).toBeCloseTo(5800);
 expect(t.due).toBeCloseTo(800);
 expect(t.marginal).toBe(.22);
 expect(t.payroll).toBeCloseTo(66500*.0765);
 expect(t.total).toBe(t.federal);
});
test('independent caps per worker and combined employers per individual',()=>{
 const one=calcTax({wages:150000,jobs:[{wages:50000}],seIncome:50000});
 expect(one.seSS).toBe(0);
 expect(one.seMed).toBeCloseTo(50000*.9235*.029);
 expect(one.additional).toBeCloseTo(50000*.9235*.009);
 const two=calcTax({status:'joint',wages:150000,jobs:[{wages:150000,spouse:true}]});
 expect(two.payroll).toBeCloseTo(300000*.0765);
 expect(two.additional).toBeCloseTo(450);
});
test('partial SS cap, Medicare proxy override and half-SE adjustment',()=>{
 const r=calcTax({ssWages:180000,wages:150000,medicareWages:192000,seIncome:21000,seExpenses:1000});
 expect(r.seSS).toBeCloseTo(4500*.124);
 expect(r.additional).toBeCloseTo((20000*.9235-8000)*.009);
 expect(r.agi).toBeCloseTo(170000-(4500*.124+20000*.9235*.029)/2);
 expect(r.qbi).toBeCloseTo((r.agi-150000)*.2);
});
test('fully phased business qualification and wage constraint',()=>{
 const args={wages:400000,seIncome:40000, businessWages:2000};
 expect(calcTax(args).qbi).toBeCloseTo(1000);
 expect(calcTax({...args,qbiMode:'service'}).qbi).toBe(0);
 expect(calcTax({...args,qbiMode:'none'}).qbi).toBe(0);
});
test('preferential income stacked on ordinary income and NIIT ceiling',()=>{
 const r=calcTax({wages:56100,gains:20000});
 expect(r.gainsTax).toBeCloseTo((20000-9450)*.15);
 expect(calcTax({wages:198000,dividends:3000}).niit).toBeCloseTo(38);
 expect(calcTax({wages:500000,dividends:3000}).niit).toBeCloseTo(114);
});
test('calendar and retirement inputs',()=>{
 expect(taxLimits(2026).k401).toBe(24500);expect(taxLimits(2027).k401).toBe(25500);
 expect(taxLimits(2027).ssCap).toBe(192300);
 expect(calcTax({wages:29400,year:2027}).total).toBeCloseTo(1280);
 expect(calcTax({wages:29400,year:2027,roth:7000}).total).toBeCloseTo(1280);
 expect(calcTax({wages:29400,year:2027,conversion:1000}).total).toBeCloseTo(1400);
 expect(calcTax({wages:29400,year:2027,itemized:30000}).total).toBe(0);
});
test('benchmark cap and 400 percent ACA cliff',()=>{
 const p={premium:10000,benchmark:10000,size:1,year:2026,magi:62600};
 expect(aca(p).net).toBeCloseTo(62600*.0996);
 expect(aca({...p,magi:62601}).net).toBe(10000);
 expect(aca({...p,eligible:false}).subsidy).toBe(0);
 expect(aca({...p,premium:500}).net).toBe(0);
});
test('malformed data cannot override schedules',()=>{
 expect(validateTax(defaultTax())).toEqual(defaultTax());
 expect(()=>validateTax({jobs:[{withheld:'7'}]})).toThrow();
 expect(()=>validateTax({year:2028})).toThrow();
 expect(()=>validateTax({wages:NaN})).toThrow();
});
