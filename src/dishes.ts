import rows from './fndds.generated.json';
import {type Product} from './domain';
import {normalize} from './query';
import {searchTableDishes,tableDishes} from './table';

const fdcSearchUrl='https://fdc.nal.usda.gov/food-search?query=';
const dishes=rows.map(row=>({
 aliases:new Set([row.name,...row.aliases].map(normalize)),
 product:{id:`fndds:2021-2023:${row.fdcId}`,name:row.name,brand:'',variant:row.variant,source:'fndds',
  url:fdcSearchUrl+encodeURIComponent(row.original),basis:{amount:100,unit:'g'},values:row.values,sourceDetail:`FDC ${row.fdcId} · ${row.original}`} satisfies Product,
}));

// Full aliases only: matching «плов» inside «плов со свининой» would be misleading.
export const allDishes=()=>[...dishes.map(row=>row.product),...tableDishes()];

export function searchDishes(query:string):Product[]{
 const key=normalize(query).replace(/^(?:порция|тарелка|съел|съела)\s+/u,'');
 return [...dishes.filter(row=>row.aliases.has(key)).map(row=>row.product),...searchTableDishes(key)];
}
