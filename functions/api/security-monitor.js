const COOKIE="mm_auth";
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}})}
function cookie(request,name){const raw=request.headers.get("Cookie")||"";const item=raw.split(";").map(x=>x.trim()).find(x=>x.startsWith(name+"="));return item?decodeURIComponent(item.slice(name.length+1)):""}
function decode64(v){let s=v.replace(/-/g,"+").replace(/_/g,"/");while(s.length%4)s+="=";return Uint8Array.from(atob(s),c=>c.charCodeAt(0))}
async function sign(v,secret){const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);const bytes=new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(v)));let raw="";for(const b of bytes)raw+=String.fromCharCode(b);return btoa(raw).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"")}
async function getUser(request,env){const raw=cookie(request,COOKIE),secret=env.AUTH_SESSION_SECRET;if(!raw||!secret)return null;const p=raw.split(".");if(p.length!==2)return null;const expected=await sign(p[0],secret);if(expected.length!==p[1].length)return null;let diff=0;for(let i=0;i<expected.length;i++)diff|=expected.charCodeAt(i)^p[1].charCodeAt(i);if(diff)return null;try{const s=JSON.parse(new TextDecoder().decode(decode64(p[0])));return s.exp>Date.now()&&s.user?.id?s.user:null}catch{return null}}
function safe(v,n=100){return String(v||"").replace(/[\u0000-\u001f\u007f]/g,"").slice(0,n)}
export async function onRequest({request,env}){
 if(!env.DB)return json({error:"قاعدة بيانات الرقابة غير مربوطة."},503);
 if(request.method==="POST"){
  const origin=request.headers.get("Origin");if(origin&&origin!==new URL(request.url).origin)return json({error:"طلب غير مسموح."},403);
  const user=await getUser(request,env);if(!user)return json({error:"يلزم تسجيل الدخول."},401);
  let body;try{body=await request.json()}catch{return json({error:"بيانات غير صالحة."},400)}
  if(body.action==="session"){
   const ref=safe(body.sessionRef,80);if(!/^[a-zA-Z0-9_-]{12,80}$/.test(ref))return json({error:"معرف الجلسة غير صالح."},400);
   const old=await env.DB.prepare("SELECT id FROM security_events WHERE user_id=? AND event_type='session_observed' AND session_ref=? LIMIT 1").bind(String(user.id),ref).first();if(old)return json({success:true,duplicate:true});
   await env.DB.prepare("INSERT INTO security_events(user_id,username,event_type,device_summary,browser_language,timezone,country_code,session_ref) VALUES(?,?,'session_observed',?,?,?,?,?)").bind(String(user.id),safe(user.username||user.name),safe(body.device,80),safe(body.language,24),safe(body.timezone,64),safe(request.headers.get("CF-IPCountry"),2),ref).run();
   return json({success:true});
  }
  if(body.action==="lost-card"){
   const last4=safe(body.last4,4);if(last4&&!/^\d{4}$/.test(last4))return json({error:"آخر أربعة أرقام فقط أو اترك الحقل فارغاً."},400);
   const details={last4:last4||null,note:safe(body.note,300),status:"needs_manual_review"};
   await env.DB.prepare("INSERT INTO security_events(user_id,username,event_type,details_json) VALUES(?,?,'lost_card_reported',?)").bind(String(user.id),safe(user.username||user.name),JSON.stringify(details)).run();
   return json({success:true,status:"received_for_manual_review",message:"تم تسجيل البلاغ للمراجعة. يجب إيقاف البطاقة عبر البنك أو مصدر البطاقة فوراً؛ هذا البلاغ لا يوقفها تلقائياً."},201);
  }
  return json({error:"إجراء غير معروف."},400);
 }
 if(request.method==="GET"){
  const token=(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");if(!env.STREAM_ADMIN_TOKEN||token.length<32||token!==env.STREAM_ADMIN_TOKEN)return json({error:"غير مصرح."},401);
  const type=new URL(request.url).searchParams.get("type")==="lost_card_reported"?"lost_card_reported":"session_observed";
  const limit=Math.min(100,Math.max(1,Number(new URL(request.url).searchParams.get("limit"))||50));
  const result=await env.DB.prepare("SELECT id,user_id,username,event_type,event_time,device_summary,browser_language,timezone,country_code,details_json FROM security_events WHERE event_type=? ORDER BY id DESC LIMIT ?").bind(type,limit).all();
  return json({success:true,events:result.results||[]});
 }
 return json({error:"طريقة غير مدعومة."},405);
}