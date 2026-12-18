const COOKIE="mm_music_session",STATE="mm_music_state",RETURN="mm_music_return",MAX_AGE=604800;
const CANONICAL="stream-wallet-eg.pages.dev";
const json=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...extra}});
function b64(bytes){let s="";for(const b of bytes)s+=String.fromCharCode(b);return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");}
function unb64(s){s=s.replace(/-/g,"+").replace(/_/g,"/");while(s.length%4)s+="=";return Uint8Array.from(atob(s),c=>c.charCodeAt(0));}
async function sign(v,key){const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(key),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return b64(new Uint8Array(await crypto.subtle.sign("HMAC",k,new TextEncoder().encode(v))));}
async function valid(v,s,key){const e=await sign(v,key);if(e.length!==s.length)return false;let d=0;for(let i=0;i<e.length;i++)d|=e.charCodeAt(i)^s.charCodeAt(i);return d===0;}
function getCookie(req,name){const raw=req.headers.get("Cookie")||"";const p=raw.split(";").map(x=>x.trim()).find(x=>x.startsWith(name+"="));return p?decodeURIComponent(p.slice(name.length+1)):"";}
function setCookie(n,v,age){return n+"="+encodeURIComponent(v)+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age="+age;}
function go(url,cookies=[]){const h=new Headers({Location:url,"Cache-Control":"no-store"});cookies.forEach(c=>h.append("Set-Cookie",c));return new Response(null,{status:302,headers:h});}
function safeReturn(v){return typeof v==="string"&&v.startsWith("/mymusic/")&&!v.startsWith("//")&&!v.includes("\\")?v:"/mymusic/";}
async function token(url,body){const r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify(body)});const d=await r.json().catch(()=>({}));if(!r.ok||!d.access_token)throw new Error(d.error_description||d.error||"OAuth token exchange failed");return d.access_token;}
export async function onRequest({request,env}){
 const u=new URL(request.url),provider=(u.searchParams.get("provider")||"").toLowerCase(),action=(u.searchParams.get("action")||"me").toLowerCase(),secret=env.AUTH_SESSION_SECRET;
 if(u.hostname!==CANONICAL){
  if(action==="start"){const dest=new URL("https://"+CANONICAL+"/api/mymusic-auth");dest.searchParams.set("provider",provider);dest.searchParams.set("action","start");dest.searchParams.set("return_to",safeReturn(u.searchParams.get("return_to")||"/mymusic/"));return go(dest.toString());}
  return json({error:"افتح رابط MyMusic المجاني لتسجيل الدخول."},400);
 }
 if(action==="me"){
  const raw=getCookie(request,COOKIE);if(!raw||!secret)return json({authenticated:false});
  const p=raw.split(".");if(p.length!==2||!(await valid(p[0],p[1],secret)))return json({authenticated:false});
  try{const s=JSON.parse(new TextDecoder().decode(unb64(p[0])));if(!s.exp||s.exp<Date.now())return json({authenticated:false});return json({authenticated:true,user:s.user});}catch{return json({authenticated:false});}
 }
 if(action==="logout"){if(request.method!=="POST")return json({error:"Method not allowed"},405);return json({success:true},200,{"Set-Cookie":setCookie(COOKIE,"",0)});}
 if(!["github","gitlab"].includes(provider))return json({error:"مزود تسجيل الدخول غير معروف."},400);
 if(!secret)return json({error:"تسجيل الدخول لم يكتمل إعداده بعد. يلزم إعداد AUTH_SESSION_SECRET في Cloudflare."},503);
 const github=provider==="github",clientId=github?env.MYMUSIC_GITHUB_CLIENT_ID:env.MYMUSIC_GITLAB_CLIENT_ID,clientSecret=github?env.MYMUSIC_GITHUB_CLIENT_SECRET:env.MYMUSIC_GITLAB_CLIENT_SECRET;
 if(!clientId||!clientSecret)return json({error:"يلزم إعداد مفاتيح تسجيل الدخول الآمن لهذا الموقع في Cloudflare قبل تفعيل الحسابات."},503);
 const callback="https://"+CANONICAL+"/api/mymusic-auth?provider="+provider+"&action=callback";
 if(action==="start"){
  const state=b64(crypto.getRandomValues(new Uint8Array(32))),ret=safeReturn(u.searchParams.get("return_to")||"/mymusic/");
  const dest=new URL(github?"https://github.com/login/oauth/authorize":"https://gitlab.com/oauth/authorize");
  dest.searchParams.set("client_id",clientId);dest.searchParams.set("redirect_uri",callback);dest.searchParams.set("response_type","code");dest.searchParams.set("state",state);dest.searchParams.set("scope",github?"read:user user:email":"read_user");
  return go(dest.toString(),[setCookie(STATE,state,600),setCookie(RETURN,ret,600)]);
 }
 if(action==="callback"){
  const state=u.searchParams.get("state")||"",saved=getCookie(request,STATE),ret=safeReturn(getCookie(request,RETURN)),code=u.searchParams.get("code");
  const clear=[setCookie(STATE,"",0),setCookie(RETURN,"",0)];
  if(!state||!saved||state!==saved||!code)return go("https://"+CANONICAL+ret+"?login_error=state",clear);
  try{
   const access=await token(github?"https://github.com/login/oauth/access_token":"https://gitlab.com/oauth/token",{client_id:clientId,client_secret:clientSecret,code,redirect_uri:callback,...(github?{}:{grant_type:"authorization_code"})});
   const profileResponse=await fetch(github?"https://api.github.com/user":"https://gitlab.com/api/v4/user",{headers:{Authorization:"Bearer "+access,Accept:"application/json","User-Agent":"MyMusic-Website"}});
   if(!profileResponse.ok)throw new Error("Profile request failed");const p=await profileResponse.json();
   const user=github?{id:String(p.id),username:p.login,name:p.name||p.login,avatar:p.avatar_url||"",provider:"GitHub"}:{id:String(p.id),username:p.username,name:p.name||p.username,avatar:p.avatar_url||"",provider:"GitLab"};
   const payload=b64(new TextEncoder().encode(JSON.stringify({user,exp:Date.now()+MAX_AGE*1000}))),signature=await sign(payload,secret);
   return go("https://"+CANONICAL+ret+"?login=success",[setCookie(COOKIE,payload+"."+signature,MAX_AGE),...clear]);
  }catch{return go("https://"+CANONICAL+ret+"?login_error=oauth",clear);}
 }
 return json({error:"إجراء غير مدعوم."},400);
}