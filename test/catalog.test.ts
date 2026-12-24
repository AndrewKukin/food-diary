import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fromOff,openFoodFacts} from '../server/catalog';
const base={code:'1234567890123',product_name:'Условный продукт',quantity:'80 г',nutrition_data_per:'100g',nutriments:{'energy-kj_100g':1670,proteins_100g:10,fat_100g:12,carbohydrates_100g:60}};
test('catalog never reads kJ as kcal or mixes serving and reference amount',()=>{
 const p=fromOff(base)!;assert.deepEqual(p.basis,{amount:100,unit:'g'});assert.equal(p.values.kcal,null);assert.equal(p.packGrams,80);
 const s=fromOff({...base,nutrition_data_per:'serving',serving_size:'25 g',nutriments:{...base.nutriments,'energy-kcal_100g':400,'energy-kcal_serving':100}})!;
 assert.deepEqual(s.basis,{amount:25,unit:'g'});assert.equal(s.values.kcal,100);assert.equal(s.values.protein,null);
 assert.equal(fromOff({...base,quantity:'250 ml'})?.basis?.unit,'ml');assert.equal(fromOff({...base,quantity:'12 шт.'})?.basis,null);
});
test('provider caches successes and distinguishes timeout/unavailable and rate limits',async()=>{
 let calls=0;const provider=openFoodFacts(async()=>{calls++;return Response.json({hits:[],count:0});});
 assert.deepEqual(await provider.search('несуществующий'),{products:[],confident:false});await provider.search('несуществующий');assert.equal(calls,1);
 const down=openFoodFacts(async()=>new Response(null,{status:503}));await assert.rejects(down.search('x'),/unavailable/);
 const limited=openFoodFacts(async()=>new Response(null,{status:429}));await assert.rejects(limited.search('x'),/limited/);
});
