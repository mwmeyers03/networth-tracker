import { validateLots,comparePace } from './InvestmentPanel';
const accounts=[{id:'a',type:'investment'}];
const lot={date:'2024-01-02',accountId:'a',symbol:'ABC',basis:44,asset:'us',shares:2.4,price:15};
test('fractional shares, unrealized losses and no duplicate accounting',()=>{
 expect(validateLots([lot],accounts)).toEqual([lot]);
 expect(accounts).toEqual([{id:'a',type:'investment'}]);
 expect(()=>validateLots([{...lot,accountId:'missing'}],accounts)).toThrow();
 expect(()=>validateLots([{...lot,date:'2025-02-29'}],accounts)).toThrow();
 expect(()=>validateLots([{...lot,price:NaN}],accounts)).toThrow();
 expect(()=>validateLots([{...lot,basis:null}],accounts)).toThrow();
});
test('same cash and fund return conserves wealth independent of timing',()=>{
 const last=comparePace(12500,6,12,6,6).at(-1);
 expect(last.Lump).toBeCloseTo(13250);
 expect(last.Staged).toBeCloseTo(last.Lump);
});
test('staging can help on a declining path and hurt on a rising path',()=>{
 const up=comparePace(10000,12,24,7,0).at(-1);
 const down=comparePace(10000,12,24,-7,0).at(-1);
 expect(up.Staged).toBeLessThan(up.Lump);
 expect(down.Staged).toBeGreaterThan(down.Lump);
 const one=comparePace(10000,1,24,7,0).at(-1);
 expect(one.Staged).toBeCloseTo(up.Lump);
});
