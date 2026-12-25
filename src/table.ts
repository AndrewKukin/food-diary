import table from './table.generated.json';
import type {Product,Unit} from './domain';
import {normalize} from './query';

type Row={line:number;name:string;protein:number;fat:number;carbs:number;kcal:number};
const reference=table as {source:string;basisNote:string;dishes:Row[];alcohol:Row[]};
const detail=(row:Row)=>`${reference.source} · строка ${row.line}`;
function product(row:Row,kind:'dish'|'alcohol'):Product{
 const unit:Unit=kind==='alcohol'?'ml':'g';
 return {id:`table-${kind}:${row.line}`,name:row.name,brand:'',variant:'',source:'table',sourceDetail:detail(row),basis:{amount:100,unit},values:{kcal:row.kcal,protein:row.protein,fat:row.fat,carbs:row.carbs}};
}
const nounForms:Record<string,string[]>={
 'яичница':['яичницу','яичницы','яичнице','яичницей'],
 'пельмени':['пельменей','пельменями','пельменям','пельменях'],
 'вареники':['вареников','варениками','вареникам','варениках'],
 'блины':['блин','блина','блинов','блинами','блинах'],
 'котлеты':['котлета','котлету','котлеты','котлет','котлетами'],
 'голубцы':['голубцов','голубцами','голубцах'],
 'щи':['щей'],
 'вино':['вина','вину','вином','вине'],
 'пиво':['пива','пиву','пивом','пиве'],
 'водка':['водки','водку','водкой','водке'],
 'ликер':['ликера','ликеру','ликером','ликере'],
 'ликёр':['ликёра','ликёру','ликёром','ликёре'],
 'портвейн':['портвейна','портвейну','портвейном','портвейне'],
 'сангрия':['сангрии','сангрию','сангрией','сангрии'],
 'настойка':['настойки','настойку','настойкой','настойке'],
 'коньяк':['коньяка','коньяку','коньяком','коньяке'],
 'ром':['рома','рому','ромом','роме'],
 'сидр':['сидра','сидру','сидром','сидре'],
 'абсент':['абсента','абсентом','абсенте'],
 'вермут':['вермута','вермутом','вермуте'],
 'джин':['джина','джину','джином','джине'],
 'самогон':['самогона','самогоном','самогоне']
};
function aliases(row:Row,kind:'dish'|'alcohol'){
 const result=new Set([normalize(row.name)]);
 const words=normalize(row.name).split(' ');
 const first=words[0];
 if(first)result.add(first);
 for(const word of words)if(nounForms[word]){result.add(word);for(const form of nounForms[word])result.add(normalize(form));}
 // The source prefixes a small set of frozen dishes with cuisine labels.
 if(kind==='dish'&&/^блюдо\s/u.test(row.name)){
  const cleaned=row.name.replace(/^Блюдо\s+\S+\s+/iu,'').replace(/\s+4 сезона$/iu,'');
  result.add(normalize(cleaned));
 }
 return result;
}
const dishRows=reference.dishes.map(row=>({row,product:product(row,'dish'),aliases:aliases(row,'dish')}));
const alcoholRows=reference.alcohol.map(row=>({row,product:product(row,'alcohol'),aliases:aliases(row,'alcohol')}));
export const tableDishes=()=>dishRows.map(x=>x.product);
export const allAlcohol=()=>alcoholRows.map(x=>x.product);
function find(query:string,rows:typeof dishRows){
 let key=normalize(query).replace(/^(?:порция|тарелка|съел|съела)\s+/u,'');
 const forms=Object.entries(nounForms).flatMap(([base,variants])=>variants.map(form=>[normalize(form),base] as const));
 const words=key.split(' ');
 if(words[0])words[0]=forms.find(([form])=>form===words[0])?.[1]??words[0];
 key=words.join(' ');
 return key?rows.filter(row=>row.aliases.has(key)).map(row=>row.product):[];
}
export const searchTableDishes=(query:string)=>find(query,dishRows);
export const searchAlcohol=(query:string)=>find(query,alcoholRows);
export const tableBasisNote=reference.basisNote;
