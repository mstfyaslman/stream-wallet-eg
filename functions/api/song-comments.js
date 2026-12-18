const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
const COOKIE="mm_music_session";
function b64(s){return s.replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-s.length%4)%4);}
async function sign(v,key){const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(key),{name:"HMAC",hash:"SHA-256"},false,["sign"]);const bytes=new Uint8Array(await crypto.subtle.sign("HMAC",k,new TextEncoder().encode(v)));let s="";for(const b of bytes)s+=String.fromCharCode(b);return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");}
async function session(request,env){const raw=(request.headers.get("Cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith(COOKIE+"="))?.slice(COOKIE.length+1);if(!raw||!env.AUTH_SESSION_SECRET)return null;const p=decodeURIComponent(raw).split(".");if(p.length!==2||!(await sign(p[0],env.AUTH_SESSION_SECRET)).split("").every((c,i)=>c===p[1][i])||p[1].length!==(await sign(p[0],env.AUTH_SESSION_SECRET)).length)return null;try{const s=JSON.parse(atob(b64(p[0])));return s.exp>Date.now()?s.user:null;}catch{return null;}}
async function limit(env,request){if(!env.SOCIAL_KV)return false;const ip=request.headers.get("CF-Connecting-IP")||"unknown";const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(ip)));const key="mymusic:comments:"+[...hash].map(x=>x.toString(16).padStart(2,"0")).join("");const n=Number(await env.SOCIAL_KV.get(key)||0);if(n>=12)return false;await env.SOCIAL_KV.put(key,String(n+1),{expirationTtl:300});return true;}
export async function onRequest({request,env}){const u=new URL(request.url),track=(u.searchParams.get("track")||"").slice(0,40);if(!/^[0-9]{1,20}$/.test(track))return json({error:"معرّف الأغنية غير صحيح."},400);if(!env.SOCIAL_KV)return json({error:"التعليقات تحتاج ربط SOCIAL_KV في Cloudflare."},503);
if(request.method==="GET"){const listed=await env.SOCIAL_KV.list({prefix:"mymusic:comment:"+track+":",limit:50});const values=await Promise.all(listed.keys.map(k=>env.SOCIAL_KV.get(k.name,"json")));return json({comments:values.filter(Boolean).sort((a,b)=>a.createdAt.localeCompare(b.createdAt)),count:values.filter(Boolean).length});}
if(request.method!=="POST")return json({error:"Method not allowed"},405);
const origin=request.headers.get("Origin");if(origin&&new URL(origin).host!==u.host)return json({error:"طلب غير مسموح."},403);
const user=await session(request,env);if(!user)return json({error:"سجّل الدخول قبل كتابة تعليق."},401);
if(!(await limit(env,request)))return json({error:"وصلت إلى حد التعليقات المؤقت. حاول لاحقًا."},429);
let body;try{body=await request.json();}catch{return json({error:"بيانات التعليق غير صحيحة."},400);}
const text=typeof body.text==="string"?body.text.trim():"";if(text.length<2||text.length>500)return json({error:"اكتب تعليقًا من 2 إلى 500 حرف."},400);
if(/https?:\/\/|www\./i.test(text))return json({error:"لا تسمح التعليقات بروابط خارجية."},400);
const listed=await env.SOCIAL_KV.list({prefix:"mymusic:comment:"+track+":",limit:100});if(listed.keys.length>=100)return json({error:"وصلت هذه الأغنية إلى الحد المؤقت للتعليقات."},429);
const comment={id:crypto.randomUUID(),trackId:track,text,author:String(user.name||user.username||"مستخدم").slice(0,60),provider:String(user.provider||"Member"),createdAt:new Date().toISOString(),likes:0};
await env.SOCIAL_KV.put("mymusic:comment:"+track+":"+comment.id,JSON.stringify(comment),{expirationTtl:60*60*24*365});
return json({comment},201);
}