import {useEffect,useRef,useState,type FormEvent,type ReactNode} from 'react';
import {blankValues,calculate,dateAt,decimal,format,inputNum,isPositive,keys,labels,localDate,meals,shiftDate,sourceText,totals,uid,unitName,validDate,type Entry,type Goals,type Meal,type Product,type SearchResult,type Unit,type Values} from './domain';
import {normalize,parsePhrase,suggestAmount,type Parsed} from './query';
import * as db from './storage';
import {allDishes,searchDishes} from './dishes';
import {allAlcohol,searchAlcohol,tableBasisNote} from './table';
const initials={kcal:'Энергия',protein:'Белки',fat:'Жиры',carbs:'Углеводы'};
const mealSymbols=['☀','◐','☾','◇'];
const empty={format:'food-diary-ru',version:1,entries:[],products:[],goals:{}} as const;
const title=(p:Product)=>[p.brand&&(!normalize(p.name).includes(normalize(p.brand)))?p.brand:'',p.variant&&p.variant!==p.name?p.variant:''].filter(Boolean).join(' · ');
const basisText=(p:Product)=>p.basis?`на ${decimal(p.basis.amount)} ${unitName(p.basis.unit)}`:'база не указана';
function Source({p}:{p:Product}){return p.url?<a href={p.url} target="_blank" rel="noopener noreferrer">{sourceText(p)} ↗</a>:<span>{sourceText(p)}</span>;}
function Metrics({values}:{values:Values}){return <div className="metrics">{keys.map(k=><span key={k}><small>{labels[k]}</small><strong>{values[k]===null?'нет данных':format(values[k],k)+(k==='kcal'?'':' г')}</strong></span>)}</div>;}
function Dialog({title,close,children}:{title:string;close:()=>void;children:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{
  const dialog=ref.current;if(!dialog)return;
  if(!dialog.open)dialog.showModal();
  const viewport=window.visualViewport;
  const resize=()=>{if(!viewport||viewport.scale>1.01)return;const bottom=Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop);dialog.style.setProperty('--keyboard-gap',`${bottom}px`);dialog.style.setProperty('--visible-height',`${viewport.height}px`);};
  resize();viewport?.addEventListener('resize',resize);viewport?.addEventListener('scroll',resize);
  return()=>{viewport?.removeEventListener('resize',resize);viewport?.removeEventListener('scroll',resize);dialog.close();};
 },[]);
 return <dialog className="sheet" ref={ref} aria-labelledby="sheet-title" onCancel={e=>{e.preventDefault();close();}}><header className="sheet-head"><h2 id="sheet-title" tabIndex={-1} autoFocus>{title}</h2><button type="button" className="icon" aria-label="Закрыть" onClick={close}>×</button></header><div className="sheet-body">{children}</div></dialog>;
}
type Draft={p:Product;date:string;meal:Meal;amount:string;unit:Unit;entry?:Entry;mode:'new'|'edit'|'repeat';fromPack?:boolean;label?:boolean;basisAmount?:string;basisUnit?:Unit;values?:Record<keyof Values,string>};
type SearchView={type:'search';meal:Meal};
type View=SearchView|{type:'draft';draft:Draft}|{type:'settings'};
const fieldValues=(p:Product)=>Object.fromEntries(keys.map(k=>[k,p.values[k]===null?'':decimal(p.values[k]!)])) as Record<keyof Values,string>;
const manualProduct=(parsed:Parsed|null):Product=>({id:'label:'+uid(),source:'label',name:parsed?.name?[parsed.kind&&parsed.kind!==parsed.name?parsed.kind:'',parsed.name].filter(Boolean).join(' '):'',brand:'',variant:parsed?.variant??'',basis:{unit:parsed?.unit??'g',amount:100},values:blankValues()});
const titleDay=(date:string)=>date===localDate()?'Сегодня':new Intl.DateTimeFormat('ru-RU',{weekday:'long'}).format(dateAt(date));
export default function App(){
 const [data,setData]=useState<db.Backup>({...empty,entries:[],products:[]});
 const [date,setDate]=useState(localDate);const [view,setView]=useState<View|null>(null);
 const [ready,setReady]=useState(false);const [online,setOnline]=useState(navigator.onLine);const [swError,setSwError]=useState(false);
 const [storageError,setStorageError]=useState('');const [notice,setNotice]=useState<{text:string;undo?:Entry}|null>(null);
 const [busy,setBusy]=useState(false);const [formError,setFormError]=useState('');
 
 useEffect(()=>{let live=true;db.readAll().then(x=>{if(live){setData(x);setReady(true);}}).catch(()=>{if(live)setStorageError('Не удалось открыть хранилище. Проверьте настройки Safari и перезагрузите страницу.');});return()=>{live=false;};},[]);
 useEffect(()=>{const change=()=>setOnline(navigator.onLine);const err=()=>setSwError(true);addEventListener('online',change);addEventListener('offline',change);addEventListener('offline-install-error',err);return()=>{removeEventListener('online',change);removeEventListener('offline',change);removeEventListener('offline-install-error',err);};},[]);
 async function action<T>(work:()=>Promise<T>,done?:(x:T)=>void){if(busy)return;setBusy(true);setFormError('');try{const result=await work();setData(await db.readAll());done?.(result);}catch{setFormError('Не удалось записать данные. Проверьте доступное место и повторите.');}finally{setBusy(false);}}
 function open(v:View|null){setFormError('');setView(v);}
 function select(p:Product,meal:Meal,parsed:Parsed|null,confident:boolean){
  const s=suggestAmount(parsed,p,confident);const wantsMl=!s&&p.basis?.unit==='ml';
  open({type:'draft',draft:{p,date,meal,mode:'new',amount:s?decimal(s.amount):'',unit:s?.unit??(wantsMl?'ml':'g'),fromPack:s?.pack}});
 }
 function toLabel(d:Draft){const p=d.p;return {...d,p:{...p,id:p.source==='label'||p.source==='custom'?p.id:'label:'+uid(),source:(p.source==='fndds'||p.source==='custom'?'custom':'label') as Product['source'],url:undefined,sourceDetail:undefined},label:true,basisAmount:decimal(p.basis?.amount??100),basisUnit:p.basis?.unit??d.unit,values:fieldValues(p)};}
 function manual(meal:Meal,parsed:Parsed|null,custom=false){open({type:'draft',draft:toLabel({p:{...manualProduct(parsed),source:custom?'custom':'label'},date,meal,mode:'new',amount:parsed?.amount!=null?decimal(parsed.amount):'',unit:parsed?.unit??'g'})});}
 const day=data.entries.filter(e=>e.date===date),sum=totals(day);
 const isToday=date===localDate();
 const d=view?.type==='draft'?view.draft:null;
 return <main className="page">
  <header className="top"><div className="brand"><img src="/icon-192.png" alt=""/><span>Дневник еды</span></div><button className="icon settings" onClick={()=>open({type:'settings'})} disabled={!ready} aria-label="Настройки">⚙</button></header>
  <section className="date-area" aria-label="Выбор дня"><div><p className="eyebrow">МОЙ ДНЕВНИК</p><h1>{titleDay(date)}</h1></div><div className="date-controls"><button className="icon" aria-label="Предыдущий день" onClick={()=>setDate(shiftDate(date,-1))}>‹</button><label className="date-picker"><span>{new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',...(date.slice(0,4)!==localDate().slice(0,4)?{year:'2-digit'}:{})}).format(dateAt(date))}</span><input aria-label="Выбрать дату" type="date" value={date} onChange={e=>{if(validDate(e.target.value))setDate(e.target.value);}}/></label><button className="icon" aria-label="Следующий день" onClick={()=>setDate(shiftDate(date,1))}>›</button></div></section>
  {!isToday&&<button className="text back-today" onClick={()=>setDate(localDate())}>Вернуться к сегодня</button>}
  {!online&&<p className="banner" role="status">Офлайн · Дневник и сохранённые продукты доступны.</p>}
  {(storageError||swError)&&<p className="banner" role="alert">{storageError||'Не удалось подготовить офлайн-запуск. Откройте приложение онлайн и обновите страницу.'}</p>}
  {!view&&formError&&<p className="banner" role="alert">{formError}</p>}
  <section className="summary" aria-label="Итог дня"><p className="eyebrow">ИТОГ ДНЯ</p><div className="energy"><strong data-testid="total-kcal">{format(sum.kcal,'kcal')}</strong><span>ккал{data.goals.kcal!==undefined&&` / ${format(data.goals.kcal,'kcal')}`}</span></div><div className="macros">{keys.slice(1).map(k=><div key={k}><span>{initials[k]}</span><strong>{format(sum[k],k)} г</strong>{data.goals[k]!==undefined&&<small>из {format(data.goals[k]!,k)} г</small>}</div>)}</div></section>
  <div className="list-heading"><h2>Приёмы пищи</h2><span>{day.length?`${day.length} зап.`:'Пока пусто'}</span></div>
  {!ready&&!storageError&&<p role="status" className="muted">Открываем дневник…</p>}
  {meals.map((meal,i)=>{const list=day.filter(e=>e.meal===meal);return <section className="meal" key={meal}><header><span className="meal-icon" aria-hidden="true">{mealSymbols[i]}</span><h3>{meal}</h3><small>{list.length?`${format(totals(list).kcal,'kcal')} ккал`:'Нет записей'}</small><button className="icon meal-add" aria-label={`Добавить: ${meal}`} disabled={!ready} onClick={()=>open({type:'search',meal})}>+</button></header>{list.map(e=>{const n=calculate(e.snapshot,e.amount,e.unit)!;return <button className="entry" key={e.id} onClick={()=>open({type:'draft',draft:{p:e.snapshot,date:e.date,meal:e.meal,unit:e.unit,amount:decimal(e.amount),entry:e,mode:'edit'}})}><span><b>{e.snapshot.name}</b>{title(e.snapshot)&&<small>{title(e.snapshot)}</small>}<small>{decimal(e.amount)} {unitName(e.unit)} · Б {format(n.protein,'protein')} · Ж {format(n.fat,'fat')} · У {format(n.carbs,'carbs')}</small></span><span><b>{format(n.kcal,'kcal')}</b><small>ккал ›</small></span></button>;})}</section>;})}
  <footer className="dock"><button className="primary add" disabled={!ready} onClick={()=>open({type:'search',meal:'Завтрак'})}><span aria-hidden="true">＋</span> Добавить еду</button></footer>
  {notice&&<div className="toast" role="status"><span>{notice.text}</span>{notice.undo&&<button className="text" disabled={busy} onClick={()=>void action(()=>db.saveEntry(notice.undo!,false),()=>setNotice({text:'Запись восстановлена'}))}>Отменить</button>}<button className="icon" aria-label="Скрыть уведомление" onClick={()=>setNotice(null)}>×</button></div>}
  {view?.type==='search'&&<Dialog key="search" title="Добавить еду" close={()=>open(null)}><Search meal={view.meal} online={online} products={data.products} select={select} manual={manual} favorite={p=>void action(()=>db.favorite(p))}/>{formError&&<p role="alert" className="banner">{formError}</p>}</Dialog>}
  {d&&<Dialog key={`draft-${d.mode}-${d.label?'label':'view'}`} title={d.label?(d.p.source==='custom'?'Мои данные о блюде':'Данные с упаковки'):d.mode==='edit'?'Изменить запись':d.mode==='repeat'?'Повторить запись':'Проверьте порцию'} close={()=>{if(!busy)open(null);}}>
   <DraftForm draft={d} update={patch=>setView({type:'draft',draft:{...d,...patch}})} error={formError} busy={busy} onLabel={()=>open({type:'draft',draft:toLabel(d)})} onReview={p=>open({type:'draft',draft:{...d,p,unit:d.unit,fromPack:false,label:false}})} onSave={(p,amount)=>{
    const e:Entry={id:d.mode==='edit'?d.entry!.id:uid(),date:d.date,meal:d.meal,amount,unit:d.unit,productId:p.id,snapshot:p};
    void action(()=>db.saveEntry(e,d.mode==='new'||(d.mode==='edit'&&p.id!==d.entry?.productId)),()=>{setDate(e.date);open(null);setNotice({text:d.mode==='edit'?'Изменения сохранены':'Еда добавлена'});});
   }} onRemove={d.mode==='edit'?()=>void action(()=>db.remove(d.entry!.id),()=>{setNotice({text:'Запись удалена',undo:d.entry});open(null);}):undefined} onRepeat={d.mode==='edit'?()=>open({type:'draft',draft:{p:d.entry!.snapshot,date:shiftDate(d.entry!.date,1),meal:d.entry!.meal,amount:decimal(d.entry!.amount),unit:d.entry!.unit,mode:'repeat'}}):undefined} favorite={d.p.name?()=>void action(()=>db.favorite(d.p)):undefined} isFavorite={!!data.products.find(x=>x.id===d.p.id)?.favorite}/>
  </Dialog>}
  {view?.type==='settings'&&<Dialog key="settings" title="Настройки" close={()=>{if(!busy)open(null);}}><Settings goals={data.goals} busy={busy} error={formError} save={g=>void action(()=>db.setGoals(g),()=>{setNotice({text:'Цели сохранены'});open(null);})} backup={()=>download(`dnevnik-${localDate()}.json`,JSON.stringify(data,null,2),'application/json')} exportCsv={()=>download(`dnevnik-${localDate()}.csv`,db.csv(data.entries),'text/csv;charset=utf-8')} restore={file=>{
   setFormError('');if(file.size>20_000_000){setFormError('Копия слишком большая (максимум 20 МБ).');return;}
   void file.text().then(s=>db.parseBackup(s)).then(valid=>action(()=>db.restore(valid),added=>{setNotice({text:`Импорт: добавлено записей — ${added}`});open(null);})).catch(()=>setFormError('Ошибка импорта: выберите корректную JSON-копию дневника версии 1.'));
  }}/></Dialog>}
 </main>;
}
function previewDishes(){
 const items=allDishes();
 const preferred=['Пельмени','Яичница глазунья','Омлет','Блины','Борщ овощной без мяса'];
 const selected=preferred.map(name=>items.find(p=>p.name===name)).filter((p):p is Product=>!!p);
 return [...selected,...items.filter(p=>!selected.some(x=>x.id===p.id))].slice(0,5);
}
function previewAlcohol(){
 const items=allAlcohol();
 const preferred=['Водка','Пиво','Вино белое сухое','Вино красное сухое','Коньяк'];
 const selected=preferred.map(name=>items.find(p=>p.name===name)).filter((p):p is Product=>!!p);
 return [...selected,...items.filter(p=>!selected.some(x=>x.id===p.id))].slice(0,5);
}
function download(filename:string,text:string,contentType:string){const url=URL.createObjectURL(new Blob([text],{type:contentType}));const a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60_000);}
function Search({meal,online,products,select,manual,favorite}:{meal:Meal;online:boolean;products:db.Backup['products'];select:(p:Product,m:Meal,q:Parsed|null,c:boolean)=>void;manual:(m:Meal,q:Parsed|null,custom?:boolean)=>void;favorite:(p:Product)=>void}){
 const [target,setTarget]=useState(meal),[raw,setRaw]=useState(''),[code,setCode]=useState(''),[mode,setMode]=useState<'all'|'dishes'|'alcohol'|'barcode'>('all');
 const barcode=mode==='barcode';
 const localOnly=mode==='dishes'||mode==='alcohol';
 const [localResults,setLocalResults]=useState<Product[]|null>(null);
 const [alcoholResults,setAlcoholResults]=useState<Product[]|null>(null);
 const [result,setResult]=useState<{state:'idle'|'loading'|'empty'|'found'|'offline'|'unavailable'|'limited'|'invalid';products?:Product[]}>({state:'idle'});
 const request=useRef<AbortController|null>(null);
 useEffect(()=>()=>request.current?.abort(),[]);
 const parsed=raw.trim()?parsePhrase(raw):null;
 function reset(){request.current?.abort();setResult({state:'idle'});setLocalResults(null);setAlcoholResults(null);}
 const displayParsed=!barcode&&parsed&&(parsed.amount!=null||parsed.packCount!=null||parsed.variant);
 async function search(e:FormEvent){
  e.preventDefault();request.current?.abort();
  const query=barcode?code.trim():parsed?.search;
  if(!query&&!raw.trim()&&mode==='dishes'){setLocalResults(previewDishes());return;}
  if(!query&&!raw.trim()&&mode==='alcohol'){setLocalResults(previewAlcohol());return;}
  if(!query||(barcode&&!/^(?:\d{8}|\d{12,14})$/.test(query))){setResult({state:'invalid'});return;}
  if(!barcode){const local=mode==='alcohol'?searchAlcohol(query):searchDishes(query);setLocalResults(local);setAlcoholResults(mode==='all'?searchAlcohol(query):null);if(localOnly){setResult({state:'idle'});return;}}
  if(!navigator.onLine){setResult({state:'offline'});return;}
  const ac=new AbortController();request.current=ac;
  const timer=setTimeout(()=>{ac.abort();setResult({state:navigator.onLine?'unavailable':'offline'});},8000);
  setResult({state:'loading'});
  try{
   const r=await fetch('/api/catalog',{method:'POST',cache:'no-store',signal:ac.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:barcode?'barcode':'text',query})});
   if(!r.ok){setResult({state:r.status===429?'limited':r.status===400?'invalid':'unavailable'});return;}
   const payload:SearchResult=await r.json();if(ac.signal.aborted)return;
   if(!payload.products.length)setResult({state:'empty'});
   else if(payload.confident&&payload.products.length===1&&(barcode||(!searchDishes(query).length&&!searchAlcohol(query).length)))select(payload.products[0],target,barcode?null:parsed,true);
   else setResult({state:'found',products:payload.products});
  }catch{if(!ac.signal.aborted)setResult({state:navigator.onLine?'unavailable':'offline'});}finally{clearTimeout(timer);}
 }
 const shownDishes=mode==='dishes'?(localResults??(!raw.trim()?previewDishes():[])):mode==='all'?(localResults??[]):[];
 const shownAlcohol=mode==='alcohol'?(localResults??(!raw.trim()?previewAlcohol():[])):(mode==='all'?alcoholResults??[]:[]);
 const saved=[...products].sort((a,b)=>b.lastUsed-a.lastUsed);
 const lists=[['Избранное',saved.filter(x=>x.favorite)],['Недавние',saved.filter(x=>!x.favorite&&x.lastUsed>0)]] as const;
 return <><div className="search-tabs" role="group" aria-label="Режим поиска">{([['all','Все'],['dishes','Блюда'],['alcohol','Алкоголь'],['barcode','По штрихкоду']] as const).map(([value,text])=><button key={value} type="button" className={mode===value?'primary':'secondary'} aria-pressed={mode===value} onClick={()=>{reset();setMode(value);}}>{text}</button>)}</div><label>Приём пищи<select value={target} onChange={e=>{reset();setTarget(e.target.value as Meal);}}>{meals.map(m=><option key={m}>{m}</option>)}</select></label>
 <form onSubmit={search} className="stack"><label>{barcode?'Штрихкод':'Что вы съели?'}{barcode?<input inputMode="numeric" maxLength={14} value={code} onChange={e=>{reset();setCode(e.target.value);}} placeholder="Цифры под штрихкодом"/>:<input type="search" maxLength={140} value={raw} onChange={e=>{reset();setRaw(e.target.value);}} placeholder={mode==='dishes'?'Например: 250 г пельменей или яичницы':mode==='alcohol'?'Например: 150 мл вина или пива':'Например: 250 г борща или сухарики'} autoComplete="off"/>}</label>
 {displayParsed&&<p className="hint">{[parsed.name!==parsed.kind&&parsed.name,parsed.kind,parsed.variant,parsed.amount!=null&&`${decimal(parsed.amount)} ${unitName(parsed.unit!)}`,parsed.amount==null&&'Количество потребуется подтвердить'].filter(Boolean).join(' · ')}</p>}
 <button className="primary full" type="submit" disabled={result.state==='loading'}>{result.state==='loading'?'Ищем…':'Найти'}</button></form>
 <button className="secondary full" onClick={()=>manual(target,barcode?null:parsed,mode==='dishes'||mode==='alcohol')}>{mode==='dishes'||mode==='alcohol'?'Ввести свои КБЖУ':'Ввести с упаковки'}</button>
 {shownDishes.length>0&&<section className="results"><h3>Готовые блюда · справочно</h3><p className="hint">КБЖУ зависят от рецепта. Выберите вариант с похожим составом. {tableBasisNote}</p>{shownDishes.map(p=><button type="button" className="result" key={p.id} onClick={()=>select(p,target,parsed,false)}><b>{p.name}</b><small>{title(p)}</small><small>{basisText(p)} · {sourceText(p)}</small><Metrics values={p.values}/></button>)}</section>}
 {shownAlcohol.length>0&&<section className="results"><h3>Алкоголь · справочно</h3><p className="hint">Значения из загруженной таблицы; алкогольные напитки рассчитаны на 100 мл. {tableBasisNote}</p>{shownAlcohol.map(p=><button type="button" className="result" key={p.id} onClick={()=>select(p,target,parsed,false)}><b>{p.name}</b><small>{basisText(p)} · {sourceText(p)}</small><Metrics values={p.values}/></button>)}</section>}
 {(mode==='dishes'||mode==='alcohol')&&localResults?.length===0&&<p className="banner" role="status">{mode==='dishes'?'В справочнике нет такого блюда.':'В справочнике нет такого напитка.'} Попробуйте другое название или внесите свои данные.</p>}
 {!online&&<p className="banner" role="status">Нет интернета. Справочники блюд и алкоголя, а также сохранённые продукты доступны офлайн.</p>}
 {result.state==='loading'&&<p className="hint" role="status">Запрашиваем Open Food Facts…</p>}
 {result.state==='invalid'&&<p className="banner" role="alert">{barcode?'Введите 8, 12, 13 или 14 цифр штрихкода.':'Укажите название или бренд для поиска.'}</p>}
 {result.state==='empty'&&<p className="banner" role="status">{localResults?.length?'Товары в Open Food Facts не найдены. Справочные блюда показаны выше.':'Ничего не найдено. Уточните название, попробуйте штрихкод или введите данные с упаковки.'}</p>}
 {(result.state==='offline'||result.state==='unavailable'||result.state==='limited')&&<p className="banner" role="status">{result.state==='offline'?'Нет интернета: поиск по Open Food Facts недоступен.':result.state==='limited'?'Слишком много запросов. Попробуйте примерно через минуту.':'Каталог временно недоступен.'} Можно использовать сохранённый продукт или данные с упаковки.</p>}
 {result.state==='found'&&<section className="results"><h3>Выберите товар</h3><p className="hint">Сверьте вариант и КБЖУ с упаковкой. Данные каталога добавляют участники.</p>{result.products?.map((p,i)=><button type="button" className="result" key={`${p.id}-${i}`} onClick={()=>select(p,target,barcode?null:parsed,false)}><b>{p.name}</b><small>{[title(p),p.barcode].filter(Boolean).join(' · ')}</small><small>{basisText(p)} · Open Food Facts</small><Metrics values={p.values}/></button>)}</section>}
 {lists.map(([name,items])=>items.length>0&&<section className="results" key={name}><h3>{name}</h3>{items.slice(0,name==='Избранное'?items.length:20).map(({product:p,favorite:isFav})=><div className="saved" key={p.id}><button className="saved-pick" onClick={()=>select(p,target,barcode?null:parsed,false)}><b>{p.name}</b><small>{[title(p),sourceText(p)].filter(Boolean).join(' · ')}</small></button><button className="icon star" aria-label={isFav?`Убрать из избранного: ${p.name}`:`В избранное: ${p.name}`} onClick={()=>favorite(p)}>{isFav?'★':'☆'}</button></div>)}</section>)}
 <p className="hint">Каталог: <a href="https://world.openfoodfacts.org/" target="_blank" rel="noreferrer">Open Food Facts</a> · <a href="https://opendatacommons.org/licenses/odbl/1.0/" target="_blank" rel="noreferrer">ODbL</a>. Поиск не отправляет историю, цели или съеденное количество.</p>
 </>;
}
function DraftForm({draft:d,update,error,busy,onLabel,onReview,onSave,onRemove,onRepeat,favorite,isFavorite}:{draft:Draft;update:(x:Partial<Draft>)=>void;error:string;busy:boolean;onLabel:()=>void;onReview:(p:Product)=>void;onSave:(p:Product,amount:number)=>void;onRemove?:()=>void;onRepeat?:()=>void;favorite?:()=>void;isFavorite:boolean}){
 const [validation,setValidation]=useState('');
 const portion=inputNum(d.amount),p=d.p,n=calculate(p,portion,d.unit);
 function submit(e:FormEvent){e.preventDefault();setValidation('');
  if(d.label){
   const values=Object.fromEntries(keys.map(k=>[k,inputNum(d.values![k])])) as Values;
   const base=inputNum(d.basisAmount!);
   if(!p.name.trim()||!isPositive(base)||!keys.every(k=>Number.isFinite(values[k])&&values[k]!>=0))return setValidation('Укажите название, положительный размер базы и все четыре значения КБЖУ. Ноль вводите только если он есть на упаковке.');
   onReview({...p,name:p.name.trim(),brand:p.brand.trim(),variant:p.variant.trim(),basis:{amount:base,unit:d.basisUnit!},values});return;
  }
  if(!validDate(d.date)||!isPositive(portion))return setValidation('Проверьте дату и введите положительное количество.');
  if(!n)return setValidation('Нужны четыре значения КБЖУ и количество в той же единице, что на этикетке.');
  onSave(p,portion);
 }
 return <form className="stack" onSubmit={submit}>
 {d.label?<><p className="hint">{p.source==='custom'?'Введите свои значения КБЖУ.':'Перепишите КБЖУ с этикетки.'} Для значений на порцию укажите её размер в г или мл. Исправления сохраняются как ваш личный продукт.</p>
 <label>Название<input value={p.name} maxLength={250} onChange={e=>update({p:{...p,name:e.target.value}})}/></label>
 <div className="two"><label>Бренд<input value={p.brand} maxLength={250} onChange={e=>update({p:{...p,brand:e.target.value}})}/></label><label>Вкус / вариант<input value={p.variant} maxLength={250} onChange={e=>update({p:{...p,variant:e.target.value}})}/></label></div>
 <div className="two"><label>Размер базы<input inputMode="decimal" value={d.basisAmount} onChange={e=>update({basisAmount:e.target.value})}/></label><label>Единица базы<select value={d.basisUnit} onChange={e=>{const unit=e.target.value as Unit;update({basisUnit:unit,unit,amount:d.unit===unit?d.amount:''});}}><option value="g">г</option><option value="ml">мл</option></select></label></div>
 <div className="two">{keys.map(k=><label key={k}>{labels[k]}{k!=='kcal'?', г':''}<input inputMode="decimal" value={d.values![k]} placeholder="нет данных" onChange={e=>update({values:{...d.values!,[k]:e.target.value}})}/></label>)}</div><button className="primary full" type="submit">Проверить порцию</button></>:
 <><div className="product-head"><div><h3>{p.name}</h3>{title(p)&&<p>{title(p)}</p>}<p>Источник: <Source p={p}/></p>{p.sourceDetail&&<p>{p.sourceDetail}</p>}</div>{favorite&&<button type="button" className="icon star" disabled={busy} aria-label={isFavorite?'Убрать из избранного':'В избранное'} onClick={favorite}>{isFavorite?'★':'☆'}</button>}</div>
 <div className="box"><p>КБЖУ {basisText(p)}</p><Metrics values={p.values}/></div>
 {(!p.basis||keys.some(k=>p.values[k]===null))&&<p className="banner" role="status">В каталоге не хватает значений или неясна база. Дополните данные с упаковки, чтобы сохранить полную запись.</p>}
 {p.source==='fndds'&&<p className="banner">Это справочная оценка, а не точные КБЖУ вашего блюда. Проверьте состав варианта и введите вес порции вручную, если он не указан.</p>}
 <button type="button" className="text" onClick={onLabel}>{p.source==='fndds'||p.source==='custom'?'Уточнить КБЖУ вручную':'Уточнить по упаковке'}</button>
 <div className="two"><label>Дата<input type="date" value={d.date} onChange={e=>update({date:e.target.value})}/></label><label>Приём пищи<select value={d.meal} onChange={e=>update({meal:e.target.value as Meal})}>{meals.map(m=><option key={m}>{m}</option>)}</select></label></div>
 <div className="two"><label>Сколько съели<input inputMode="decimal" value={d.amount} placeholder="Введите количество" onChange={e=>update({amount:e.target.value,fromPack:false})}/></label><label>Единица<select value={d.unit} onChange={e=>update({unit:e.target.value as Unit,amount:'',fromPack:false})}><option value="g">г</option><option value="ml">мл</option></select></label></div>
 {d.fromPack&&<p className="hint">Подставлен вес с карточки каталога. Проверьте его на упаковке.</p>}
 {p.basis&&p.basis.unit!==d.unit&&<p className="banner">На этикетке значения в {unitName(p.basis.unit)}. Граммы и миллилитры не переводятся автоматически.</p>}
 <div className="box portion"><p>Будет записано за порцию</p>{n?<Metrics values={n}/>:<p className="hint">Для расчёта нужны количество и полные КБЖУ.</p>}</div>
 <button className="primary full" disabled={busy} type="submit">{d.mode==='edit'?'Сохранить изменения':'Записать в дневник'}</button>
 {onRemove&&onRepeat&&<div className="button-row"><button type="button" className="secondary" disabled={busy} onClick={onRepeat}>Повторить в другой день</button><button type="button" className="danger secondary" disabled={busy} onClick={onRemove}>Удалить</button></div>}</>}
 {(error||validation)&&<p className="banner" role="alert">{error||validation}</p>}
 </form>;
}
function Settings({goals,busy,error,save,backup,exportCsv,restore}:{goals:Goals;busy:boolean;error:string;save:(g:Goals)=>void;backup:()=>void;exportCsv:()=>void;restore:(file:File)=>void}){
 const [fields,setFields]=useState(()=>Object.fromEntries(keys.map(k=>[k,goals[k]===undefined?'':decimal(goals[k]!)])) as Record<keyof Values,string>);
 const [validation,setValidation]=useState('');
 return <div className="stack"><form className="stack" onSubmit={e=>{e.preventDefault();const g:Goals={};for(const k of keys){if(!fields[k].trim())continue;const n=inputNum(fields[k]);if(!isPositive(n)){setValidation('Введите положительную цель или оставьте поле пустым.');return;}g[k]=n;}setValidation('');save(g);}}><h3>Дневные цели</h3><p className="hint">Необязательно. Пустые поля не показываются в итогах.</p><div className="two">{keys.map(k=><label key={k}>{labels[k]}{k!=='kcal'?', г':''}<input inputMode="decimal" value={fields[k]} onChange={e=>setFields({...fields,[k]:e.target.value})}/></label>)}</div><button className="primary full" disabled={busy}>Сохранить цели</button>{validation&&<p role="alert" className="banner">{validation}</p>}</form>
 <section className="stack"><h3>Данные на устройстве</h3><p className="hint">Облачной синхронизации нет. Очистка данных браузера или смена телефона может привести к потере дневника. Сохраните JSON-копию в «Файлы» и импортируйте её на новом устройстве.</p><button className="secondary full" onClick={backup}>Скачать копию JSON</button><button className="secondary full" onClick={exportCsv}>Экспорт дневника CSV</button><label className="filepicker">Восстановить из JSON<input type="file" accept=".json,application/json" disabled={busy} onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)restore(file);}}/></label><p className="hint">Копия добавляет отсутствующие записи, не заменяя существующие.</p></section>
 {error&&<p role="alert" className="banner">{error}</p>}
 <section className="box"><h3>Добавить на iPhone</h3><p>Safari → «Поделиться» → «На экран “Домой”».</p><p className="hint">Откройте приложение с иконки онлайн хотя бы один раз перед использованием офлайн.</p></section></div>;
}
