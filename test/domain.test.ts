import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parsePhrase,rankProducts,suggestAmount} from '../src/query';
import {calculate,format,totals,localDate,shiftDate,type Product,type Entry} from '../src/domain';
export const synthetic:Product={id:'label:test',name:'Синтетический продукт',brand:'Три корочки',variant:'Чеснок',source:'label',basis:{unit:'g',amount:100},values:{kcal:400,protein:10,fat:12,carbs:60}};
test('brand, kind, amount and ambiguous flavours',()=>{
 const q=parsePhrase('пачка 30 гр. сухариков “Три корочки”');
 assert.equal(q.name,'Три корочки');assert.equal(q.kind,'сухарики');assert.equal(q.amount,30);assert.equal(q.unit,'g');assert.doesNotMatch(q.search,/30/);
 const products=[{...synthetic,name:'Сухарики',barcode:'1234567890123'},{...synthetic,id:'label:other',name:'Сухарики',variant:'Сыр',values:{...synthetic.values,kcal:412}}];
 assert.equal(rankProducts(q.search,products).confident,false);assert.equal(rankProducts(q.search,products).products.length,2);
 assert.equal(rankProducts('1234567890123',[products[0]],true).confident,true);
 assert.equal(parsePhrase('сухарики 3 корочки со вкусом сыра 30 г').variant,'сыра');
});
test('packages, decimal comma, volume and no invented weight',()=>{
 for(const [q,n] of [['2 пачки по 30 г',60],['полпачки 30 г',15],['0,125 кг',125],['60 граммов',60],['30 гр.',30],['1 пачка, 30 г',30]] as const)assert.equal(parsePhrase(q).amount,n,q);
 const q=parsePhrase('одна пачка сухариков');assert.equal(q.amount,null);assert.equal(suggestAmount(q,synthetic,true),null);assert.equal(suggestAmount(q,{...synthetic,packGrams:40},false),null);assert.equal(suggestAmount(q,{...synthetic,packGrams:40},true)?.amount,40);
 assert.equal(parsePhrase('2 шт. яблок').amount,null);assert.equal(parsePhrase('0,2 л молока').unit,'ml');assert.equal(parsePhrase('0,2 л молока').amount,200);
});
test('synthetic calculation; incompatible units and missing data blocked',()=>{
 const n=calculate(synthetic,30,'g')!;
 assert.deepEqual(Object.fromEntries(Object.entries(n).map(([k,v])=>[k,Number(v.toFixed(3))])),{kcal:120,protein:3,fat:3.6,carbs:18});
 assert.equal(format(n.fat,'fat'),'3,6');assert.equal(calculate(synthetic,30,'ml'),null);
 assert.equal(calculate({...synthetic,values:{...synthetic.values,fat:null}},30,'g'),null);assert.equal(calculate(synthetic,0,'g'),null);
 assert.equal(calculate({...synthetic,basis:{unit:'ml',amount:50}},25,'ml')?.kcal,200);
 const e:Entry={id:'a',date:'2026-12-24',meal:'Обед',amount:.12,unit:'g',snapshot:synthetic,productId:synthetic.id};
 assert.equal(format(totals([e,{...e,id:'b'}]).kcal,'kcal'),'1');
});
test('local dates and calendar rollover',()=>{
 assert.equal(localDate(new Date(2026,0,1,23,59)),'2026-01-01');assert.equal(shiftDate('2024-02-28',1),'2024-02-29');assert.equal(shiftDate('2025-12-31',1),'2026-01-01');
});
