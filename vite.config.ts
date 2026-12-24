import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {createHash} from 'node:crypto';
export default defineConfig({plugins:[react(),{name:'offline-shell',apply:'build',generateBundle(_,bundle){
 const assets=Object.keys(bundle).filter(x=>x.startsWith('assets/')).sort();
 const version=createHash('sha256').update(JSON.stringify(assets)).digest('hex').slice(0,16);
 this.emitFile({type:'asset',fileName:'sw.js',source:`
const CACHE='food-diary-${version}';
const SHELL=${JSON.stringify(['/','/manifest.webmanifest','/icon-192.png','/icon-512.png','/apple-touch-icon.png',...assets.map(x=>'/'+x)])};
self.addEventListener('install', e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL))));
self.addEventListener('activate',e=>e.waitUntil(Promise.all([self.clients.claim(),caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('food-diary-')&&k!==CACHE).map(k=>caches.delete(k))))])));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(u.origin!==self.location.origin||e.request.method!=='GET')return;
 if(e.request.mode==='navigate'&&u.pathname==='/')e.respondWith(caches.open(CACHE).then(c=>c.match('/')).then(r=>r||fetch(e.request)));
 else if(SHELL.includes(u.pathname))e.respondWith(caches.open(CACHE).then(c=>c.match(u.pathname)).then(r=>r||fetch(e.request)));});`});
}}]});
