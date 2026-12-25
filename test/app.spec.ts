import {test,expect,type Page} from '@playwright/test';
import type {Product} from '../src/domain';
const p:Product={id:'off:1234567890123',barcode:'1234567890123',name:'Тестовые сухарики',brand:'Три корочки',variant:'Чеснок',source:'off',basis:{unit:'g',amount:100},values:{kcal:400,protein:10,fat:12,carbs:60}};
const add=(page:Page)=>page.getByRole('button',{name:'Добавить еду',exact:true}).click();
const amount=(page:Page)=>page.getByRole('textbox',{name:'Сколько съели'});
const total=(page:Page)=>page.getByTestId('total-kcal');
async function manual(page:Page,name:string,grams:string){
 await add(page);await page.getByRole('button',{name:'Ввести с упаковки'}).click();
 await page.getByLabel('Название').fill(name);
 for(const [label,val] of [['ккал','400'],['Белки, г','10'],['Жиры, г','12'],['Углеводы, г','60']])await page.getByLabel(label,{exact:true}).fill(val);
 await page.getByRole('button',{name:'Проверить порцию'}).click();await amount(page).fill(grams);
 await page.getByRole('button',{name:'Записать в дневник'}).click();
}
test('manual confirmation, edit/delete/undo, new date, no horizontal overflow',async({page})=>{
 await page.goto('/');await manual(page,'Синтетический продукт','30');await expect(total(page)).toHaveText('120');
 await page.getByRole('button',{name:/Синтетический продукт/}).click();await amount(page).fill('60,0');await page.getByRole('button',{name:'Сохранить изменения'}).click();await expect(total(page)).toHaveText('240');
 await page.getByRole('button',{name:/Синтетический продукт/}).click();await page.getByRole('button',{name:'Удалить',exact:true}).click();await expect(total(page)).toHaveText('0');
 await page.getByRole('button',{name:'Отменить'}).click();await expect(total(page)).toHaveText('240');
 await page.getByRole('button',{name:/Синтетический продукт/}).click();await page.getByRole('button',{name:'Повторить в другой день'}).click();await page.getByRole('button',{name:'Записать в дневник'}).click();await expect(total(page)).toHaveText('240');
 await page.getByRole('button',{name:'Вернуться к сегодня'}).click();await expect(total(page)).toHaveText('240');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});
test('ambiguous catalogue, amount not sent, incomplete and absent results, distinct outage',async({page})=>{
 await page.addInitScript(({p})=>{
  const original=window.fetch.bind(window);
  window.fetch=async(input,init)=>{
   if(input!=='/api/catalog')return original(input,init);
   const body=JSON.parse(String(init?.body));
   if(/30|пачка/.test(body.query))return new Response(null,{status:400});
   if(body.query==='ошибка')return Response.json({error:'unavailable'},{status:503});
   if(body.query==='пусто')return Response.json({products:[],confident:false});
   return Response.json({confident:false,products:[p,{...p,id:'off:1234567890124',variant:'Сыр',values:{...p.values,fat:null}}]});
  };
 },{p});
 await page.goto('/');await add(page);
 const search=page.getByLabel('Что вы съели?');const find=page.getByRole('button',{name:'Найти',exact:true});
 await search.fill('пусто');await find.click();await expect(page.getByText(/Ничего не найдено/)).toBeVisible();await expect(page.getByRole('button',{name:'Ввести с упаковки'})).toBeVisible();
 await search.fill('ошибка');await find.click();await expect(page.getByText(/Каталог временно недоступен/)).toBeVisible();
 await search.fill('пачка 30 гр. сухариков “Три корочки”');await find.click();await expect(page.getByRole('heading',{name:'Выберите товар'})).toBeVisible();await expect(total(page)).toHaveText('0');
 await page.getByRole('button',{name:/Сыр/}).click();await expect(amount(page)).toHaveValue('30');await expect(page.getByText(/В каталоге не хватает/)).toBeVisible();
 await page.getByRole('button',{name:'Уточнить по упаковке'}).click();await expect(page.getByLabel('Жиры, г')).toHaveValue('');await page.getByLabel('Жиры, г').fill('12');await page.getByRole('button',{name:'Проверить порцию'}).click();await expect(page.getByText(/Источник: С упаковки/)).toBeVisible();await page.getByRole('button',{name:'Записать в дневник'}).click();await expect(total(page)).toHaveText('120');
});
test('offline reload, recent item, manual, and repeat JSON import',async({page,context})=>{
 await page.goto('/');await manual(page,'Офлайн продукт','30');await expect(total(page)).toHaveText('120');
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await context.setOffline(true);await page.reload();await expect(total(page)).toHaveText('120');
 await add(page);await page.getByRole('button',{name:'Офлайн продукт С упаковки',exact:true}).click();await amount(page).fill('15');await page.getByRole('button',{name:'Записать в дневник'}).click();await expect(total(page)).toHaveText('180');
 await manual(page,'Второй офлайн продукт','5');await expect(total(page)).toHaveText('200');
 await page.getByRole('button',{name:'Настройки'}).click();const download=page.waitForEvent('download');await page.getByRole('button',{name:'Скачать копию JSON'}).click();const backup=await(await download).path();
 const input=page.locator('input[type=file]');await input.setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{}')});await expect(page.getByText(/Ошибка импорта/)).toBeVisible();
 await input.setInputFiles(backup);await expect(page.getByText(/Импорт: добавлено записей — 0/)).toBeVisible();
 await page.getByRole('button',{name:'Настройки'}).click();await input.setInputFiles(backup);await expect(page.getByText(/Импорт: добавлено записей — 0/)).toBeVisible();await expect(total(page)).toHaveText('200');
});
test('ready dishes search and confirmation work offline with recipe variants',async({page,context})=>{
 await page.goto('/');await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await context.setOffline(true);await page.reload();await add(page);
 await page.getByRole('button',{name:'Блюда',exact:true}).click();
 const input=page.getByLabel('Что вы съели?');
 const find=page.getByRole('button',{name:'Найти',exact:true});
 await input.fill('150 г плова со свининой');await find.click();
 await expect(page.getByText(/В справочнике нет такого блюда/)).toBeVisible();
 await input.fill('200 г овсянки');await find.click();
 await expect(page.getByRole('button',{name:/Овсяная каша на (воде|молоке)/})).toHaveCount(2);
 await page.getByRole('button',{name:/Овсяная каша на воде/}).click();
 await expect(amount(page)).toHaveValue('200');
 await expect(page.getByText(/Это справочная оценка/)).toBeVisible();
 await expect(page.getByRole('link',{name:/USDA FoodData Central/})).toBeVisible();
 await expect(total(page)).toHaveText('0');
 await page.getByRole('button',{name:'Записать в дневник'}).click();
 await expect(page.getByText("Еда добавлена")).toBeVisible();
 await page.reload();await expect(page.getByRole('button',{name:/Овсяная каша на воде/})).toBeVisible();
});


test('user-table dishes and alcohol are searchable offline; default lists stay at five items',async({page,context})=>{
 await page.goto('/');await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await context.setOffline(true);await page.reload();await add(page);
 const input=page.getByLabel('Что вы съели?');
 const find=page.getByRole('button',{name:'Найти',exact:true});
 await page.getByRole('button',{name:'Блюда',exact:true}).click();
 await expect(page.locator('button.result')).toHaveCount(5);
 await expect(page.getByRole('button',{name:/^Пельмени/})).toBeVisible();
 await expect(page.getByRole('button',{name:/^Яичница глазунья/})).toBeVisible();
 await input.fill('200 г пельменей');await find.click();
 await page.locator('button.result').filter({hasText:'Пельмени'}).first().click();
 await expect(amount(page)).toHaveValue('200');
 await page.getByRole('button',{name:'Записать в дневник'}).click();
 await expect(page.getByText('Еда добавлена')).toBeVisible();
 await add(page);await page.getByRole('button',{name:'Алкоголь',exact:true}).click();
 await expect(page.locator('button.result')).toHaveCount(5);
 await input.fill('150 мл вина');await find.click();
 await expect(page.getByRole('heading',{name:'Алкоголь · справочно'})).toBeVisible();
 await page.getByRole('button',{name:/^Вино белое сухое/}).click();
 await expect(amount(page)).toHaveValue('150');
 await page.getByRole('button',{name:'Записать в дневник'}).click();
 await expect(page.getByText('Еда добавлена')).toBeVisible();
});
