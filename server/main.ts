import express from 'express';
import {resolve} from 'node:path';
import {api} from './routes';
const app=express();
app.disable('x-powered-by');
app.use((_req,res,next)=>{res.set({'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'});next();});
app.get('/healthz',(_req,res)=>{res.json({ok:true});});
app.use('/api',api());
if(process.env.DEV_SERVER==='1'){
 const {createServer}=await import('vite');
 const vite=await createServer({server:{middlewareMode:true},appType:'spa'});app.use(vite.middlewares);
}else{
 app.use(express.static(resolve('dist'),{setHeaders(res,path){res.set('Cache-Control',path.includes('/assets/')?'public, max-age=31536000, immutable':'no-cache');}}));
}
app.listen(Number(process.env.PORT||4173),'0.0.0.0',()=>console.log('Food Diary HTTP server ready'));
