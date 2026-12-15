const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:JSON_HEADERS});}
function cookie(request,name){const x=(request.headers.get("Cookie")||"").split(";").map(v=>v.trim()).find(v=>v.startsWith(name+"="));return x?decodeURIComponent(x.slice(name.length+1)):"";}
async function sign(value,secret){const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);const b=new Uint8Array(await crypto.subtle.sign("HMAC",k,new TextEncoder().encode(value)));return btoa(String.fromCharCode(...b)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");}
function decode64(s){s=s.replace(/-/g,"+").replace(/_/g,"/");while(s.length%4)s+="=";return Uint8Array.from(atob(s),c=>c.charCodeAt(0));}
async function admin(request,env){if(!env.AUTH_SESSION_SECRET||!env.STREAM_ADMIN_USERS)return false;const p=cookie(request,"mm_auth").split(".");if(p.length!==2||await sign(p[0],env.AUTH_SESSION_SECRET)!==p[1])return false;try{const s=JSON.parse(new TextDecoder().decode(decode64(p[0])));if(!s.exp||s.exp<Date.now())return false;const u=s.user||{};const id=(u.provider+":"+u.username).toLowerCase();return env.STREAM_ADMIN_USERS.split(",").map(x=>x.trim().toLowerCase()).includes(id);}catch{return false;}}
async function digest(v){const b=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v)));return Array.from(b,x=>x.toString(16).padStart(2,"0")).join("");}
function token(request){const m=(request.headers.get("Authorization")||"").match(/^Bearer (SWST_[A-Za-z0-9_-]{40,80})$/);return m?m[1]:"";}
const allowedProviders=["Noon","PayPal","XPay","Paymob","Fawry","Geidea","Aramex","Bosta","Mylerz","Custom"];
export async function onRequest({request,env}){
 if(!["GET","POST","PATCH"].includes(request.method))return json({error:"Method not allowed"},405);
 if(!env.DB)return json({error:"قاعدة البيانات غير مهيأة؛ شغّل migration 0007_site_builder_integrations.sql على D1."},503);
 if(request.method==="GET"){
  if(!await admin(request,env))return json({error:"غير مصرح."},403);
  const r=await env.DB.prepare("SELECT r.id,r.provider,r.environment,r.purpose,r.required_secret_names AS requiredSecretNames,r.status,r.admin_note AS adminNote,r.created_at AS createdAt,k.label AS merchant FROM site_builder_integration_requests r JOIN site_builder_keys k ON k.id=r.key_id ORDER BY r.created_at DESC LIMIT 200").all();
  return json({requests:r.results||[]});
 }
 if(request.method==="PATCH"){
  if(!await admin(request,env))return json({error:"غير مصرح."},403);
  let b;try{b=await request.json()}catch{return json({error:"بيانات غير صالحة."},400)}
  const status=["pending","approved","needs_info","rejected","configured"].includes(b.status)?b.status:"";
  if(!b.id||!status)return json({error:"طلب أو حالة غير صالحة."},400);
  const note=String(b.adminNote||"").slice(0,500);
  const r=await env.DB.prepare("UPDATE site_builder_integration_requests SET status=?,admin_note=?,updated_at=datetime('now') WHERE id=?").bind(status,note,String(b.id).slice(0,80)).run();
  return r.meta?.changes?json({success:true}):json({error:"الطلب غير موجود."},404);
 }
 const t=token(request);if(!t)return json({error:"مفتاح التاجر مطلوب."},401);
 const key=await env.DB.prepare("SELECT k.id FROM site_builder_keys k JOIN stream_partner_consents c ON c.jotform_submission_id=k.consent_submission_id AND c.status='approved' WHERE k.token_hash=? AND k.revoked_at IS NULL").bind(await digest(t)).first();
 if(!key)return json({error:"مفتاح غير صحيح أو ملغى."},401);
 let b;try{b=await request.json()}catch{return json({error:"بيانات غير صالحة."},400)}
 const provider=String(b.provider||"");const environment=["sandbox","live"].includes(b.environment)?b.environment:"sandbox";
 const purpose=String(b.purpose||"").trim().slice(0,500);
 const names=Array.isArray(b.secretNames)?b.secretNames.slice(0,12).map(x=>String(x).toUpperCase().replace(/[^A-Z0-9_]/g,"").slice(0,80)).filter(Boolean):[];
 if(!allowedProviders.includes(provider)||!purpose)return json({error:"اختر مزودًا واكتب الغرض من الربط."},400);
 const id=crypto.randomUUID();
 await env.DB.prepare("INSERT INTO site_builder_integration_requests (id,key_id,provider,environment,purpose,required_secret_names) VALUES (?,?,?,?,?,?)").bind(id,key.id,provider,environment,purpose,JSON.stringify([...new Set(names)])).run();
 return json({success:true,id,message:"تم تسجيل طلب الربط. لا ترسل قيم المفاتيح السرية هنا؛ سيضيف مالك المنصة قيمها مباشرة في Cloudflare بعد مراجعتها."},201);
}