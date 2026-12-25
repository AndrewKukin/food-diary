import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calculate,type Entry} from '../src/domain';
import {allDishes,searchDishes} from '../src/dishes';
import {allAlcohol,searchAlcohol} from '../src/table';
import {parseBackup} from '../src/storage';

test('user-table dishes include fried eggs and dumplings as offline products',()=>{
 const pelmeni=searchDishes('пельменей').filter(p=>p.source==='table');
 const egg=searchDishes('яичницы').find(p=>p.name==='Яичница глазунья');
 assert.ok(pelmeni.some(p=>p.name==='Пельмени'));
 assert.ok(egg);
 assert.equal(egg?.basis?.unit,'g');
 assert.ok(calculate(egg!,100,'g'));
});

test('alcohol tab contains selected alcoholic drinks from the supplied file on 100 ml basis',()=>{
 const alcohol=allAlcohol();
 assert.equal(alcohol.length,187);
 assert.ok(alcohol.every(p=>p.source==='table'&&p.basis?.unit==='ml'));
 assert.equal(alcohol.some(p=>/безалкогольное|детское шампанское/i.test(p.name)),false);
 assert.ok(searchAlcohol('вина').length>0);
 assert.ok(searchAlcohol('пива').length>0);
 assert.ok(searchAlcohol('портвейна').some(p=>p.name==='Портвейн'));
 assert.ok(searchAlcohol('сангрии').some(p=>p.name==='Сангрия'));
 assert.ok(searchAlcohol('настойку').some(p=>p.name==='Мятная настойка'));
 assert.ok(alcohol.some(p=>p.name==='Саке'));
 assert.ok(alcohol.some(p=>p.name==='Коктейль Кровавая Мэри'));
});

test('reference data is accepted in local backup entries',()=>{
 const p=searchAlcohol('водки')[0]??allAlcohol()[0];
 const entry:Entry={id:'ref-entry',date:'2026-12-25',meal:'Ужин',amount:50,unit:'ml',productId:p.id,snapshot:p};
 const backup={format:'food-diary-ru',version:1,entries:[entry],products:[],goals:{}};
 assert.equal(parseBackup(JSON.stringify(backup)).entries[0].snapshot.source,'table');
 assert.ok(allDishes().length>90);
});
