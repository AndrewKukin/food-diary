import 'fake-indexeddb/auto';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readAll,saveEntry,remove,parseBackup,restore,csv} from '../src/storage';
import {totals,type Entry,type Product} from '../src/domain';
test('snapshot, edit/remove, restore idempotence and validation',async()=>{
 const p:Product={id:'off:1234567890123',name:'Условный продукт',brand:'',variant:'',source:'off',basis:{unit:'g',amount:100},values:{kcal:400,protein:10,fat:12,carbs:60}};
 const e:Entry={id:'test-1',date:'2026-12-24',meal:'Обед',amount:30,unit:'g',snapshot:p,productId:p.id};
 await saveEntry(e);assert.equal(totals((await readAll()).entries).kcal,120);
 await saveEntry({...e,id:'test-2',date:'2026-12-25',snapshot:{...p,values:{...p.values,kcal:500}}});
 let state=await readAll();assert.equal(state.products[0].product.values.kcal,500);assert.equal(state.entries.find(x=>x.id===e.id)?.snapshot.values.kcal,400);
 await saveEntry({...e,amount:60},false);state=await readAll();assert.equal(state.products[0].product.values.kcal,500);assert.equal(totals(state.entries.filter(x=>x.date===e.date)).kcal,240);
 await remove(e.id);assert.equal((await readAll()).entries.length,1);
 const backup=parseBackup(JSON.stringify(state));assert.equal(await restore(backup),1);assert.equal(await restore(backup),0);assert.equal((await readAll()).entries.length,2);
 assert.throws(()=>parseBackup(JSON.stringify({...backup,entries:[{...e,amount:0}]})));assert.throws(()=>parseBackup('{}'));
 assert.match(csv([{...e,snapshot:{...p,name:'=cmd'}}]),/"'=cmd"/);
});
