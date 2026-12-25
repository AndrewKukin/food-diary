import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calculate, type Entry} from '../src/domain';
import {allDishes,searchDishes} from '../src/dishes';
import {parsePhrase} from '../src/query';
import {csv,parseBackup} from '../src/storage';

test('Russian dish aliases preserve recipe variants and explicit ingredients',()=>{
 const {search,amount}=parsePhrase('250 г борща');
 const [borscht]=searchDishes(search);
 assert.equal(borscht.id,'fndds:2021-2023:2710105');
 assert.equal(amount,250);
 assert.equal(calculate(borscht,amount!,'g')?.kcal,50);
 assert.equal(searchDishes('овсянка').length,2);
 assert.equal(searchDishes('овсянка на молоке')[0].id,'fndds:2021-2023:2708383');
 assert.equal(searchDishes('плов со свининой').length,0);
 assert.match(searchDishes('плов')[0].name,/без мяса/u);
 assert.equal(searchDishes('цезарь с курицей').length,0);
 assert.ok(searchDishes('пельмени').some(p=>p.name==='Пельмени'&&p.source==='table'));
 assert.ok(searchDishes('яичницы').some(p=>p.name==='Яичница глазунья'&&p.source==='table'));
 assert.equal(searchDishes('оливье').length,0);
 assert.equal(searchDishes('блины с мясом')[0].id,'fndds:2021-2023:2708719');
 assert.equal(searchDishes('чечевичный суп без мяса')[0].id,'fndds:2021-2023:2707462');
 assert.equal(searchDishes('китайские пельмени на пару')[0].id,'fndds:2021-2023:2708708');
 assert.ok(searchDishes('макароны с сыром').length>=1);
 assert.equal(searchDishes('плов 4601234567890').length,0);
});
test('all dishes have complete source values and survive backup validation',()=>{
 const dishes=allDishes();
 assert.equal(dishes.length,new Set(dishes.map(p=>p.id)).size);
 assert.ok(dishes.length>=80,'curated FNDDS catalog should remain expanded');
 assert.ok(dishes.every(p=>(p.source==='fndds'&&p.sourceDetail?.startsWith('FDC '))||(p.source==='table'&&p.sourceDetail?.includes('Пользовательский файл'))));
 const entries:Entry[]=dishes.map(p=>{
  assert.ok(calculate(p,100,'g'));
  assert.equal(calculate(p,100,'ml'),null);
  return {id:p.id,date:'2026-12-25',meal:'Обед',unit:'g',amount:100,productId:p.id,snapshot:p};
 });
 const backup={format:'food-diary-ru',version:1,entries,products:[],goals:{}};
 assert.deepEqual(parseBackup(JSON.stringify(backup)).entries,entries);
 assert.match(csv(entries),/USDA FoodData Central/);
});
