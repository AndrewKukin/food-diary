import {openDB,type DBSchema} from 'idb';
import {calculate,isNumber,isPositive,keys,meals,sourceText,validDate,type Entry,type Goals,type Product,type Saved} from './domain';
interface Schema extends DBSchema {
 entries:{key:string;value:Entry}; products:{key:string;value:Saved}; settings:{key:'goals';value:Goals};
}
let db:ReturnType<typeof openDB<Schema>>|undefined;
const open=()=>db??=openDB<Schema>('food-diary-ru',1,{upgrade(d){d.createObjectStore('entries',{keyPath:'id'});d.createObjectStore('products',{keyPath:'id'});d.createObjectStore('settings');}}).catch(e=>{db=undefined;throw e;});
export type Backup={format:'food-diary-ru';version:1;entries:Entry[];products:Saved[];goals:Goals};
export async function readAll():Promise<Backup>{
 const tx=(await open()).transaction(['entries','products','settings'],'readonly');
 const [entries,products,goals]=await Promise.all([tx.objectStore('entries').getAll(),tx.objectStore('products').getAll(),tx.objectStore('settings').get('goals')]);
 await tx.done;return {format:'food-diary-ru',version:1,entries,products,goals:goals??{}};
}
export async function saveEntry(entry:Entry,refreshProduct=true){
 const tx=(await open()).transaction(['entries','products'],'readwrite');
 await tx.objectStore('entries').put(entry);
 const store=tx.objectStore('products'),old=await store.get(entry.productId);
 if(refreshProduct||!old)await store.put({id:entry.productId,product:entry.snapshot,favorite:old?.favorite??false,lastUsed:Date.now()});
 await tx.done;
}
export async function remove(id:string){await (await open()).delete('entries',id);}
export async function favorite(product:Product){
 const tx=(await open()).transaction('products','readwrite');const old=await tx.store.get(product.id);
 await tx.store.put({id:product.id,product:old?.product??product,favorite:!old?.favorite,lastUsed:old?.lastUsed??0});await tx.done;
}
export async function setGoals(goals:Goals){await (await open()).put('settings',goals,'goals');}
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const string=(x:unknown,max:number):x is string=>typeof x==='string'&&x.length<=max;
const id=(x:unknown)=>typeof x==='string'&&/^[\w:-]{1,120}$/.test(x);
const offUrl=(x:unknown)=>typeof x==='string'&&/^https:\/\/world\.openfoodfacts\.org\/product\/\d{8,14}$/.test(x);
function validProduct(p:unknown):p is Product{
 return record(p)&&id(p.id)&&string(p.name,250)&&!!p.name.trim()&&string(p.brand,250)&&string(p.variant,250)
 &&(p.source==='off'||p.source==='label'||p.source==='fndds'||p.source==='table'||p.source==='custom')&&(p.sourceDetail===undefined||string(p.sourceDetail,250))&&(p.url===undefined||(p.source==='fndds'?typeof p.url==='string'&&/^https:\/\/fdc\.nal\.usda\.gov\/food-search\?query=[\w.%!'()*~+-]+$/.test(p.url):offUrl(p.url)))&&(p.barcode===undefined||(typeof p.barcode==='string'&&/^\d{8,14}$/.test(p.barcode)))
 &&(p.packGrams===undefined||isPositive(p.packGrams))&&(p.basis===null||(record(p.basis)&&isPositive(p.basis.amount)&&(p.basis.unit==='g'||p.basis.unit==='ml')))
 &&record(p.values)&&keys.every(k=>{const v=(p.values as Record<string,unknown>)[k];return v===null||isNumber(v);});
}
const validEntry=(e:unknown):e is Entry=>record(e)&&id(e.id)&&validDate(e.date)&&meals.some(m=>m===e.meal)&&(e.unit==='g'||e.unit==='ml')&&isPositive(e.amount)&&validProduct(e.snapshot)&&e.productId===e.snapshot.id&&!!calculate(e.snapshot,e.amount,e.unit);
const validSaved=(s:unknown):s is Saved=>record(s)&&validProduct(s.product)&&s.id===s.product.id&&typeof s.favorite==='boolean'&&isNumber(s.lastUsed);
export function parseBackup(text:string):Backup{
 const d:unknown=JSON.parse(text);
 if(!record(d)||d.format!=='food-diary-ru'||d.version!==1||!Array.isArray(d.entries)||!Array.isArray(d.products)||d.entries.length>50000||d.products.length>50000||!d.entries.every(validEntry)||!d.products.every(validSaved)||!record(d.goals))throw Error('format');
 const goals:Goals={};for(const [k,v] of Object.entries(d.goals)){if(!keys.some(x=>x===k)||!isPositive(v))throw Error('goals');goals[k as keyof Goals]=v;}
 return {format:'food-diary-ru',version:1,entries:d.entries,products:d.products,goals};
}
export async function restore(data:Backup){
 const tx=(await open()).transaction(['entries','products','settings'],'readwrite');
 const entries=tx.objectStore('entries'),products=tx.objectStore('products'),settings=tx.objectStore('settings');
 let added=0;
 for(const e of data.entries)if(!(await entries.getKey(e.id))){await entries.add(e);added++;}
 for(const p of data.products)if(!(await products.getKey(p.id)))await products.add(p);
 const current=await settings.get('goals');await settings.put({...data.goals,...current},'goals');
 await tx.done;return added;
}
const cell=(s:string|number)=>{let t=String(s);if(typeof s==='string'&&/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/u.test(t))t="'"+t;return '"'+t.replaceAll('"','""')+'"';};
export function csv(entries:Entry[]){return '\uFEFF'+[
 ['Дата','Приём пищи','Название','Бренд','Вариант','Количество','Единица','ккал','Белки, г','Жиры, г','Углеводы, г','Источник','Карточка'],
 ...[...entries].sort((a,b)=>a.date.localeCompare(b.date)).map(e=>{const p=e.snapshot,n=calculate(p,e.amount,e.unit)!;return [e.date,e.meal,p.name,p.brand,p.variant,e.amount,e.unit==='g'?'г':'мл',...keys.map(k=>n[k]),sourceText(p),p.url??''];})
 ].map(row=>row.map(cell).join(';')).join('\r\n')+'\r\n';}
