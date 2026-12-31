const origin = 'https://hihihi909.github.io';
const allowed = new Set(['spike','spike-down','block','pad','orb','saw','cube','ship','wave','gravity-up','gravity-down']);
const idPattern = /^[a-f0-9-]{36}$/i;
const headers = {'Content-Type':'application/json; charset=utf-8','Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Cache-Control':'no-store'};
const json = (value,status=200)=>new Response(JSON.stringify(value),{status,headers});
const integer = (val,min,max)=>Number.isSafeInteger(val)&&val>=min&&val<=max;
function cleanText(value,max){return typeof value==='string'?value.trim().slice(0,max):''}
function validateLevel(value) {
 if (!value || typeof value!=='object' || !integer(value.length,1000,100000) || !integer(value.speed,250,650) || !Array.isArray(value.objects) || !value.objects.length || value.objects.length>1500) return null;
 const objects=[];
 for (const o of value.objects) {
  if(!o||!allowed.has(o.type)||!integer(o.x,200,value.length-20)||!integer(o.y,70,440)||!integer(o.w,1,1000)||!integer(o.h,1,370)||o.y+o.h>440||o.x+o.w>value.length) return null;
  objects.push({type:o.type,x:o.x,y:o.y,w:o.w,h:o.h});
 }
 objects.sort((a,b)=>a.x-b.x);
 const name=cleanText(value.name,32);if(!name)return null;
 return {name,difficulty:'Community',kind:'mixed',speed:value.speed,length:value.length,color:/^#[0-9a-f]{6}$/i.test(value.color)?value.color:'#83fbe3',objects};
}
async function phoneUnlock(request,env){
 const ua=request.headers.get('user-agent')||'';
 if(!/iPhone|iPod|Android.*Mobile|Mobile.*Android/i.test(ua)&&request.headers.get('sec-ch-ua-mobile')!=='?1')return json({error:'Open the private link on your phone.'},403);
 let data;try{data=await request.json()}catch{return json({error:'Invalid unlock request.'},400)}
 const {token,deviceId}=data||{};
 if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token)||typeof deviceId!=='string'||!idPattern.test(deviceId))return json({error:'Invalid unlock link.'},400);
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
 const hash=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
 if(!env.PHONE_UNLOCK_HASH||hash!==env.PHONE_UNLOCK_HASH)return json({error:'Invalid unlock link.'},403);
 await env.DB.prepare('INSERT OR IGNORE INTO device_unlock_claims (claim_hash,device_id,claimed_at) VALUES (?,?,?)').bind(hash,deviceId,Date.now()).run();
 const claim=await env.DB.prepare('SELECT device_id FROM device_unlock_claims WHERE claim_hash=?').bind(hash).first();
 if(!claim||claim.device_id!==deviceId)return json({error:'This unlock has already been claimed by another phone.'},409);
 return json({ok:true,clearedCourses:2})
}
export default {
 async fetch(request,env) {
  const url=new URL(request.url),path=url.pathname;
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  try {
   if(path==='/device-unlock'&&request.method==='POST')return await phoneUnlock(request,env);
   if(path==='/health' || path==='/') {await env.DB.prepare('SELECT COUNT(*) AS total FROM levels').first();return json({ok:true,service:'Pulse Vector Community'});}
   if(path==='/levels'&&request.method==='GET'){
    const query=cleanText(url.searchParams.get('q'),40),sort=url.searchParams.get('sort')==='popular'?'plays DESC, created_at DESC':'created_at DESC';
    const offset=Math.min(10000,Math.max(0,Math.floor(Number(url.searchParams.get('offset'))||0)));
    const result=await env.DB.prepare('SELECT id,name,author,created_at,plays FROM levels WHERE name LIKE ? OR author LIKE ? ORDER BY '+sort+' LIMIT 31 OFFSET ?').bind('%'+query+'%','%'+query+'%',offset).all();
    return json({levels:result.results.slice(0,30),hasMore:result.results.length>30});
   }
   if(path==='/levels'&&request.method==='POST'){
    if(Number(request.headers.get('content-length'))>220000)return json({error:'Level is too large.'},413);
    const text=await request.text();if(text.length>220000)return json({error:'Level is too large.'},413);
    let payload;try{payload=JSON.parse(text)}catch{return json({error:'Invalid level data.'},400)}
    const level=validateLevel(payload.level),author=cleanText(payload.author,28)||'Anonymous';
    if(!level)return json({error:'Place at least one valid object and keep the level within the editor limits.'},400);
    const id=idPattern.test(payload.id||'')?payload.id:crypto.randomUUID();
    await env.DB.prepare('INSERT OR IGNORE INTO levels (id,name,author,data,created_at) VALUES (?,?,?,?,?)').bind(id,level.name,author,JSON.stringify({...level,id:'online-'+id}),Date.now()).run();
    const saved=await env.DB.prepare('SELECT id,name,author FROM levels WHERE id=?').bind(id).first();
    return json({id:saved.id,name:saved.name,author:saved.author},201);
   }
   const match=path.match(/^\/levels\/([a-f0-9-]{36})(\/play)?$/i);
   if(match){
    const id=match[1];
    if(match[2]&&request.method==='POST'){
     await env.DB.prepare('UPDATE levels SET plays=plays+1 WHERE id=?').bind(id).run();return json({ok:true});
    }
    if(!match[2]&&request.method==='GET'){
     const row=await env.DB.prepare('SELECT id,name,author,data,created_at,plays FROM levels WHERE id=?').bind(id).first();
     if(!row)return json({error:'Level not found.'},404);
     return json({id:row.id,author:row.author,plays:row.plays,level:JSON.parse(row.data)});
    }
   }
   return json({error:'Not found.'},404);
  }catch(error){console.error(error);return json({error:'Community service is temporarily unavailable.'},503);}
 }
};

