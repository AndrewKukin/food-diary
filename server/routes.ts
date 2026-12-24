import express from 'express';
import {normalize} from '../src/query';
import {CatalogError,openFoodFacts,validBarcode,type CatalogProvider} from './catalog';
export function api(provider:CatalogProvider=openFoodFacts()){
 const router=express.Router();
 router.use(express.json({limit:'2kb'}));
 router.post('/catalog',async(req,res)=>{
  res.set('Cache-Control','no-store');
  const {query,mode}=req.body??{};
  if(typeof query!=='string'||query.length>140||(mode!=='barcode'&&mode!=='text')){res.status(400).json({error:'invalid'});return;}
  const q=mode==='barcode'?query.trim():normalize(query);
  if(!q||(mode==='barcode'&&!validBarcode(q))){res.status(400).json({error:'invalid'});return;}
  try{res.json(await (mode==='barcode'?provider.barcode(q):provider.search(q)));}
  catch(e){const limited=e instanceof CatalogError&&e.limited;res.status(limited?429:503).json({error:limited?'limited':'unavailable'});}
 });
 router.use((_,res)=>{res.status(404).json({error:'invalid'});});
 router.use(((err,_req,res,_next)=>{res.status(err.status===413?413:400).json({error:'invalid'});}) as express.ErrorRequestHandler);
 return router;
}
