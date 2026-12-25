export const keys = ['kcal','protein','fat','carbs'] as const;
export type Key = typeof keys[number];
export type Nutrition = Record<Key,number>;
export type Values = Record<Key,number|null>;
export const labels: Record<Key,string> = {kcal:'ккал',protein:'Белки',fat:'Жиры',carbs:'Углеводы'};
export const meals = ['Завтрак','Обед','Ужин','Перекус'] as const;
export type Meal = typeof meals[number];
export type Unit = 'g'|'ml';
export type Basis = {unit:Unit; amount:number};
export type Product = {id:string; name:string; brand:string; variant:string; source:'off'|'label'|'fndds'|'table'|'custom'; url?:string; sourceDetail?:string; barcode?:string; basis:Basis|null; values:Values; packGrams?:number};
export type Entry = {id:string; date:string; meal:Meal; amount:number; unit:Unit; productId:string; snapshot:Product};
export type Saved = {id:string; product:Product; favorite:boolean; lastUsed:number};
export type Goals = Partial<Nutrition>;
export type SearchResult = {products:Product[]; confident:boolean};
export const blankValues = ():Values => ({kcal:null,protein:null,fat:null,carbs:null});
export const isNumber = (x:unknown):x is number => typeof x==='number' && Number.isFinite(x) && x>=0;
export const isPositive = (x:unknown):x is number => isNumber(x)&&x>0;
export function inputNum(s:string) {const t=s.trim().replace(',','.');return /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(t) ? Number(t) : NaN;}
export function calculate(p:Product,amount:number,unit:Unit):Nutrition|null {
 if(!p.basis || !isPositive(p.basis.amount) || p.basis.unit!==unit || !isPositive(amount) || !keys.every(k=>isNumber(p.values[k])))return null;
 const n=Object.fromEntries(keys.map(k=>[k,p.values[k]!*(amount/p.basis!.amount)])) as Nutrition;
 return keys.every(k=>isNumber(n[k]))?n:null;
}
export function totals(entries:Entry[]):Nutrition {return entries.reduce((a,e)=>{
 const n=calculate(e.snapshot,e.amount,e.unit);if(n)for(const k of keys)a[k]+=n[k];return a;
},{kcal:0,protein:0,fat:0,carbs:0});}
export const format=(n:number,k:Key)=>n.toLocaleString('ru-RU',{maximumFractionDigits:k==='kcal'?0:1,minimumFractionDigits:k==='kcal'?0:1});
export const unitName=(u:Unit)=>u==='g'?'г':'мл';
export const decimal=(n:number)=>String(n).replace('.',',');
export function localDate(d=new Date()) {return `${String(d.getFullYear()).padStart(4,'0')}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
export function dateAt(s:string){const d=new Date(2000,0,1,12);const [y,m,n]=s.split('-').map(Number);d.setFullYear(y,m-1,n);return d;}
export function validDate(s:unknown):s is string {return typeof s==='string'&&/^[1-9]\d{3}-\d{2}-\d{2}$/.test(s)&&localDate(dateAt(s))===s;}
export function shiftDate(s:string,days:number){const d=dateAt(s);d.setDate(d.getDate()+days);return localDate(d);}
export const uid=()=>crypto.randomUUID();

export const sourceText=(p:Product)=>p.source==='off'?'Open Food Facts':p.source==='fndds'?'USDA FoodData Central (FNDDS), справочно':p.source==='table'?'Таблица КБЖУ пользователя, справочно':p.source==='custom'?'Мои данные':'С упаковки';
