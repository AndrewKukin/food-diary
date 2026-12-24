import {blankValues,isPositive,type Basis,type Product,type SearchResult,type Unit} from '../src/domain';
import {normalize as normalizeName,rankProducts} from '../src/query';
export interface CatalogProvider {search(query:string):Promise<SearchResult>; barcode(code:string):Promise<SearchResult>}
export class CatalogError extends Error {constructor(public readonly limited=false){super(limited?'limited':'unavailable');}}
const fields='code,product_name,product_name_ru,brands,generic_name,generic_name_ru,quantity,product_quantity,product_quantity_unit,serving_size,serving_quantity,serving_quantity_unit,nutrition_data_per,nutriments';
const text=(x:unknown)=>typeof x==='string'?x.trim().slice(0,250):'';
const obj=(x:unknown):Record<string,unknown>=>x&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:{};
const num=(x:unknown)=>typeof x==='number'?x:typeof x==='string'&&/^\d+(?:[.,]\d+)?$/.test(x.trim())?Number(x.replace(',','.')):NaN;
const barcodePattern=/^(?:\d{8}|\d{12,14})$/;
export const validBarcode=(s:string)=>barcodePattern.test(s);
function measure(raw:unknown):Basis|null {
 const m=text(raw).match(/^(\d+(?:[.,]\d+)?)\s*(kg|g|ml|cl|dl|l|кг|гр\.?|г\.?|мл|л)(?:\s*[℮e])?$/iu);
 if(!m)return null;
 const u=m[2].toLowerCase(), unit:Unit=/^(?:kg|g|кг|гр\.?|г\.?)$/u.test(u)?'g':'ml';
 const amount=num(m[1])*({kg:1000,кг:1000,l:1000,л:1000,cl:10,dl:100}[u]??1);
 return isPositive(amount)?{amount,unit}:null;
}
export function fromOff(data:unknown):Product|null {
 const d=obj(data),code=text(d.code),name=text(d.product_name_ru)||text(d.product_name)||text(d.generic_name_ru)||text(d.generic_name);
 if(!validBarcode(code)||!name)return null;
 const brand=Array.isArray(d.brands)?d.brands.map(x=>text(x).replace(/^\w\w:/,'')).filter(Boolean).join(', ').slice(0,250):text(d.brands);
 const generic=text(d.generic_name_ru)||text(d.generic_name);
 const prefix=brand.split(',')[0].trim();
 const tail=prefix&&normalizeName(name).startsWith(normalizeName(prefix)+' ')?name.split(/\s+/).slice(prefix.split(/\s+/).length).join(' '):'';
 const variant=name.match(/(?:со?\s+вкусом|вкус\s*:)\s+(.+)$/iu)?.[1]||tail||(generic&&generic!==name?generic:'');
 const parsedPack=measure(d.quantity), parsedServing=measure(d.serving_size);
 const packUnit=text(d.product_quantity_unit), servingUnit=text(d.serving_quantity_unit);
 const packAmount=num(d.product_quantity), servingAmount=num(d.serving_quantity);
 const pack=parsedPack||((packUnit==='g'||packUnit==='ml')&&isPositive(packAmount)?{unit:packUnit,amount:packAmount}:null);
 const serving=parsedServing||((servingUnit==='g'||servingUnit==='ml')&&isPositive(servingAmount)?{unit:servingUnit,amount:servingAmount}:null);
 const n=obj(d.nutriments), per=text(d.nutrition_data_per);
 // OFF v2 uses the legacy *_100g key even for volume-based products.
 // If the package and portion indicate different units, don't infer a base.
 let basis:Basis|null=null, suffix='_100g';
 if(per==='serving'){basis=serving;suffix='_serving';}
 if(per==='100ml'){basis={unit:'ml',amount:100}; suffix=Object.keys(n).some(k=>k.endsWith('_100ml'))?'_100ml':'_100g';}
 if(per==='100g'&&!(pack&&serving&&pack.unit!==serving.unit)){
  const unit=pack?.unit??serving?.unit;
  if(unit)basis={unit,amount:100};
 }
 const values=blankValues();
 if(basis)for(const [out,key] of [['kcal','energy-kcal'],['protein','proteins'],['fat','fat'],['carbs','carbohydrates']] as const){
  const v=num(n[key+suffix]);
  // Outliers are flagged as incomplete rather than silently corrected.
  const limit=(out==='kcal'?1000:100)*basis.amount/100;
  if(Number.isFinite(v)&&v>=0&&(basis.unit==='ml'||v<=limit))values[out]=v;
 }
 return {id:'off:'+code,barcode:code,name,brand,variant,basis,values,source:'off',url:`https://world.openfoodfacts.org/product/${code}`,...(pack?.unit==='g'?{packGrams:pack.amount}:{})};
}
export function openFoodFacts(fetcher:typeof fetch=fetch):CatalogProvider {
 const cache=new Map<string,{until:number;data:SearchResult}>();
 const running=new Map<string,Promise<SearchResult>>();
 const budgets={text:[] as number[],barcode:[] as number[]};
 const cooldown={text:0,barcode:0};
 const userAgent=`FoodDiaryRU/1.0 (${(process.env.OFF_CONTACT||'local development').replace(/[^\x20-\x7e]/g,'').slice(0,160)})`;
 async function get(kind:'text'|'barcode',query:string){
  const key=kind+':'+query, now=Date.now();
  const hit=cache.get(key);if(hit&&hit.until>now)return hit.data;
  if(hit)cache.delete(key);
  const pending=running.get(key);if(pending)return pending;
  if(cooldown[kind]>now)throw new CatalogError(true);
  const budget=budgets[kind]=budgets[kind].filter(t=>t>now-60000);
  if(budget.length>=(kind==='text'?8:12))throw new CatalogError(true);
  budget.push(now);
  const promise=(async()=>{
   const url=kind==='text'?new URL('https://search.openfoodfacts.org/search'):new URL(`https://world.openfoodfacts.org/api/v2/product/${query}.json`);
   url.searchParams.set('fields',fields);
   if(kind==='text'){url.searchParams.set('q',query);url.searchParams.set('langs','ru,en');url.searchParams.set('page_size','18');}
   let response:Response;
   try{response=await fetcher(url,{signal:AbortSignal.timeout(5500),headers:{'User-Agent':userAgent,Accept:'application/json'}});}catch{throw new CatalogError();}
   if(response.status===429||response.status===503){
    const header=response.headers.get('retry-after'); const delay=header?(Number.isFinite(Number(header))?Number(header)*1000:Date.parse(header)-Date.now()):60000;
    cooldown[kind]=Date.now()+Math.max(60000,Number.isFinite(delay)?delay:0);throw new CatalogError(response.status===429);
   }
   let body:Record<string,unknown>;
   try{body=obj(await response.json());}catch{throw new CatalogError();}
   let rows:unknown[];
   if(kind==='barcode'){
    if(body.status===0&&(response.ok||response.status===404))rows=[];
    else if(response.ok&&body.status===1&&body.product)rows=[body.product];
    else throw new CatalogError();
   }else{
    if(!response.ok||!Array.isArray(body.hits)||body.timed_out===true)throw new CatalogError();
    rows=body.hits;
   }
   const products=rows.map(fromOff).filter((p):p is Product=>!!p);
   if(rows.length&&!products.length)throw new CatalogError();
   const result=rankProducts(query,products,kind==='barcode');
   if(kind==='text'&&(rows.length!==products.length||typeof body.count!=='number'||body.count!==1))result.confident=false;
   // Honor upstream no-store/no-cache and max-age when provided. No persistent catalogue mirror.
   const cc=response.headers.get('cache-control')||'';
   if(!/no-store|no-cache|private/i.test(cc)){
    const max=cc.match(/(?:s-maxage|max-age)=(\d+)/i);
    const ttl=Math.min(result.products.length?900:60,max?Number(max[1]):Infinity)*1000;
    if(ttl>0){if(cache.size>=256)cache.delete(cache.keys().next().value!);cache.set(key,{until:Date.now()+ttl,data:result});}
   }
   return result;
  })();
  running.set(key,promise);try{return await promise;}finally{running.delete(key);}
 }
 return {search:q=>get('text',q),barcode:b=>get('barcode',b)};
}
