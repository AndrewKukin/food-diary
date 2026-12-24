import type {Product, Unit} from './domain';
export const normalize=(s:string)=>s.toLocaleLowerCase('ru').replace(/ё/g,'е').normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\b3(?= корочк)/g,'три');
const kinds: [RegExp,string][]=[[/^сухарик(?:и|ов|а|ами|ах)?$/u,'сухарики'],[/^чипс(?:ы|ов|ами|ах)?$/u,'чипсы'],[/^йогурт(?:а|ы|ов)?$/u,'йогурт'],[/^печень(?:е|я|ем)$/u,'печенье'],[/^молок(?:о|а)$/u,'молоко']];
const qty=/(^|[^\p{L}\p{N}])(\d+(?:[.,]\d+)?)\s*(килограмм(?:ов|а)?|грамм(?:ов|а)?|миллилитр(?:ов|а)?|литр(?:ов|а)?|кг|гр\.?|г\.?|мл|л)(?!\p{L})/iu;
const pack=/^пач(?:ка|ку|ки|ек|ке|кой)$/u;
const wrappers=new Set(['пакет','упаковка','упаковку','по','полпачки','пол','одна','одну','один','две','два','шт','штук','штука','штуки']);
export function parsePhrase(phrase:string){
 const q=phrase.normalize('NFKC');
 const quoted=q.match(/[«“„"]([^»”"“]+)[»”"“]/u)?.[1]?.trim()||'';
 const withoutQuotes=q.replace(/[«“„"]([^»”"“]+)[»”"“]/gu,' ');
 const m=qty.exec(withoutQuotes.toLowerCase());
 const clean=withoutQuotes.toLowerCase().replace(/[,;:!?]/g,' ');
 const multi=clean.match(/(?:^|\s)(\d+)\s+пач(?:ки|ек|ка)(?=\s|$)/u);
 const half=/(?:^|[^\p{L}])пол[ -]?пачки(?!\p{L})/u.test(clean);
 const single=/(?:^|\s)(?:(?:одна|одну|1)\s+)?пач(?:ка|ку|ки)(?=\s|$)/u.test(clean);
 const packCount=half?.5:multi?Number(multi[1]):single?1:null;
 let amount:number|null=null, unit:Unit|null=null;
 if(m){const n=Number(m[2].replace(',','.')); const u=m[3]; unit=/^(мл|милли|л)/u.test(u)?'ml':'g'; amount=n*(/^(кг|кило|л)/u.test(u)?1000:1)*(packCount??1);if(!Number.isFinite(amount)||amount<=0)amount=null;}
 const remainder=withoutQuotes.replace(qty,' ').replace(/(?:^|\s)\d+\s+(?=пач(?:ка|ку|ки|ек)(?!\p{L}))/giu,' ').replace(/(?:^|\s)\d+\s*(?:шт\.?|штук[аи]?)(?!\p{L})/giu,' ');
 const parts=remainder.split(/(?:^|\s)(?:со?\s+вкусом|вкус\s*:?)\s*/iu);
 const words=normalize(parts[0]).split(' ').filter(w=>w&&!pack.test(w)&&!wrappers.has(w) );
 let kind='';const rest=words.map(w=>{const match=kinds.find(([r])=>r.test(w));if(match)kind ||= match[1];return match?.[1]??w;});
 const variant=parts.slice(1).join(' ').trim();
 const name=quoted||rest.filter(w=>w!==kind).join(' ')||kind;
 const search=[...new Set(normalize([quoted,...rest,variant].filter(Boolean).join(' ')).split(' ').filter(Boolean))].join(' ');
 return {name,kind,variant,amount,unit,packCount,search};
}
export type Parsed=ReturnType<typeof parsePhrase>;
export function suggestAmount(parsed:Parsed|null, product:Product, confident:boolean){
 if(parsed?.amount!=null && parsed.unit)return {amount:parsed.amount,unit:parsed.unit,pack:false};
 if(confident && parsed?.packCount!=null && product.packGrams && product.basis?.unit!=='ml')return {amount:product.packGrams*parsed.packCount,unit:'g' as const,pack:true};
 return null;
}
export function rankProducts(q:string,products:Product[],barcode=false){
 const nq=normalize(q),tokens=nq.split(' ').filter(Boolean);
 const ranked=products.map((p,i)=>{const name=normalize(p.name),brand=normalize(p.brand),variant=normalize(p.variant);
 const all=new Set(`${name} ${brand} ${variant}`.split(' '));
 const full=tokens.length>0&&tokens.every(t=>all.has(t));
 const score=(p.barcode===q?10000:0)+(name===nq?40:0)+(brand===nq?12:0)+(variant===nq?8:0)+tokens.reduce((s,t)=>s+(name.split(' ').includes(t)?6:0)+(brand.split(' ').includes(t)?8:0)+(variant.split(' ').includes(t)?8:0),0);
 return {p,i,full,score};}).sort((a,b)=>b.score-a.score||a.i-b.i);
 return {products:ranked.map(x=>x.p),confident:ranked.length===1&&(barcode?ranked[0].p.barcode===q:ranked[0].full)};
}
