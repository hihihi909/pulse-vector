'use strict';

const BUILD = '__PULSE_SW_VERSION__';
const ASSETS = __PULSE_SW_ASSETS__;
const PREFIX = 'pulse-vector-offline-';
const CACHE = PREFIX + BUILD;
const scope = new URL(self.registration.scope);
const assetUrls = new Set(ASSETS.map(path => new URL(path, scope).href));
let downloadTask=null;

async function broadcast(message) {
  const clients = await self.clients.matchAll({type:'window',includeUncontrolled:true});
  for (const client of clients) client.postMessage({...message,version:BUILD});
}

async function downloadOffline() {
  const cache = await caches.open(CACHE);
  let completed = 0;
  const queue = [...assetUrls];
  async function worker() {
    while (queue.length) {
      const url = queue.shift();
      let response = await cache.match(url);
      if (!response) {
        response = await fetch(url,{cache:'reload'});
        if (!response.ok) throw new Error('Could not download '+new URL(url).pathname);
        if (url.endsWith('/version.json') && (await response.clone().json()).version !== BUILD) {
          throw new Error('The new release is still being published.');
        }
        if (url.endsWith('/index.html') && !(await response.clone().text()).includes("const runningVersion='"+BUILD+"'")) {
          throw new Error('The new game page is still being published.');
        }
        await cache.put(url,response);
      }
      completed++;
      await broadcast({type:'OFFLINE_PROGRESS',completed,total:assetUrls.size});
    }
  }
  await Promise.all([worker(),worker(),worker()]);
  await broadcast({type:'OFFLINE_READY',total:assetUrls.size});
}

function ensureOffline() {
  if(!downloadTask)downloadTask=downloadOffline().finally(()=>{downloadTask=null});
  return downloadTask;
}
self.addEventListener('install',event=>{
  event.waitUntil(ensureOffline().then(()=>self.skipWaiting()).catch(async error=>{
    await broadcast({type:'OFFLINE_ERROR',message:error.message||'Offline download interrupted.'});
    throw error;
  }));
});

self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys()){
      if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key);
    }
    await self.clients.claim();
    await broadcast({type:'OFFLINE_READY',total:assetUrls.size});
  })());
});

self.addEventListener('message',event=>{
  if(event.data?.type==='OFFLINE_REPAIR'){
    event.waitUntil(ensureOffline().catch(error=>broadcast({type:'OFFLINE_ERROR',message:error.message||'Offline download interrupted.'})));
    return;
  }
  if(event.data?.type!=='OFFLINE_STATUS')return;
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    const keys=new Set((await cache.keys()).map(request=>request.url));
    const completed=[...assetUrls].filter(url=>keys.has(url)).length;
    const message={type:completed===assetUrls.size?'OFFLINE_READY':'OFFLINE_PROGRESS',version:BUILD,completed,total:assetUrls.size};
    if(event.ports[0])event.ports[0].postMessage(message);
    else event.source?.postMessage(message);
  })());
});

async function cachedAsset(url) {
  const cache=await caches.open(CACHE);
  return cache.match(url);
}

async function networkFirst(request,fallbackUrl) {
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),2500);
  try{
    const response=await fetch(request,{signal:controller.signal,cache:'no-store'});
    if(response.ok)return response;
  }catch{}
  finally{clearTimeout(timeout)}
  return await cachedAsset(fallbackUrl)||new Response('Pulse Vector needs an initial online download.',{status:503,headers:{'Content-Type':'text/plain'}});
}

async function audioRange(request,response) {
  const header=request.headers.get('range');
  if(!header)return response;
  const match=/^bytes=(\d*)-(\d*)$/.exec(header.trim());
  const bytes=await response.arrayBuffer(),length=bytes.byteLength;
  if(!match||(!match[1]&&!match[2]))return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+length}});
  let start=match[1]?Number(match[1]):Math.max(0,length-Number(match[2]));
  let end=match[1]&&match[2]?Math.min(length-1,Number(match[2])):length-1;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>end||start>=length){
    return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+length}});
  }
  return new Response(bytes.slice(start,end+1),{status:206,statusText:'Partial Content',headers:{
    'Content-Type':response.headers.get('Content-Type')||'application/octet-stream',
    'Content-Length':String(end-start+1),
    'Content-Range':`bytes ${start}-${end}/${length}`,
    'Accept-Ranges':'bytes'
  }});
}

self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
  const clean=new URL(url.pathname,scope.origin).href;
  if(request.mode==='navigate'){
    event.respondWith(networkFirst(request,new URL('index.html',scope).href));return;
  }
  if(url.pathname===new URL('version.json',scope).pathname){
    event.respondWith(networkFirst(request,new URL('version.json',scope).href));return;
  }
  if(!assetUrls.has(clean))return;
  event.respondWith((async()=>{
    const response=await cachedAsset(clean);
    if(!response)return fetch(request);
    if(request.headers.has('range'))return audioRange(request,response);
    return response;
  })());
});
