const HEADERS = {"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:HEADERS});}
function clean(v,max=700){return typeof v==="string"?v.replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,max):"";}
function sameOrigin(request){const origin=request.headers.get("Origin");if(!origin)return true;try{return new URL(origin).origin===new URL(request.url).origin;}catch{return false;}}
async function rateLimit(request,env){const limiter=env.MYMUSIC_NEWS_RATE_LIMITER;if(!limiter||typeof limiter.limit!=="function")return false;const ip=request.headers.get("CF-Connecting-IP")||"unknown";const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(ip));const key=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");try{return (await limiter.limit({key})).success===true;}catch{return false;}}
export async function onRequest({request,env}){
 if(request.method!=="POST")return json({error:"Method not allowed."},405);
 if(!sameOrigin(request))return json({error:"Cross-origin requests are not accepted."},403);
 if(env.MYMUSIC_IMAGE_ENABLED!=="true")return json({error:"إنشاء الصور عبر Gemini غير مفعّل بعد على الخادم."},503);
 if(!env.GEMINI_API_KEY)return json({error:"مفتاح Gemini غير مضبوط في أسرار الخادم."},503);
 if(!await rateLimit(request,env))return json({error:"خدمة الصور غير جاهزة أو وصلت إلى حد الطلبات. حاول لاحقًا."},503);
 let raw;try{raw=await request.text();}catch{return json({error:"تعذر قراءة الطلب."},400);}
 if(raw.length>3000)return json({error:"الطلب أكبر من الحد المسموح."},413);
 let body;try{body=JSON.parse(raw);}catch{return json({error:"صيغة الطلب غير صحيحة."},400);}
 const prompt=clean(body.prompt,700);if(!prompt)return json({error:"اكتب وصف الصورة."},400);
 const aspect=["1:1","9:16","16:9"].includes(body.aspectRatio)?body.aspectRatio:"1:1";
 const model=clean(env.MYMUSIC_IMAGE_MODEL||"gemini-3.1-flash-image",100);
 let upstream;try{upstream=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent",{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":env.GEMINI_API_KEY},body:JSON.stringify({contents:[{role:"user",parts:[{text:"Create one original, high-quality visual asset for a global music magazine design. Do not include text, logos, watermarks, signatures, or fake branding. Prompt: "+prompt}]}],generationConfig:{responseModalities:["IMAGE"],imageConfig:{aspectRatio:aspect}}})});}catch{return json({error:"تعذر الاتصال بـ Gemini الآن."},502);}
 const data=await upstream.json().catch(()=>({}));
 if(!upstream.ok)return json({error:upstream.status===429?"حصة Gemini وصلت إلى الحد الحالي؛ حاول لاحقًا.":"تعذر إنشاء الصورة. تحقق من صلاحية المفتاح وإتاحة نموذج الصور."},upstream.status===429?429:502);
 const parts=data?.candidates?.[0]?.content?.parts||[];
 const imagePart=parts.find(p=>p.inlineData?.data&&/^image\/(png|jpeg|webp)$/.test(p.inlineData.mimeType||""));
 if(!imagePart)return json({error:"لم يُرجع Gemini صورة قابلة للعرض."},502);
 const imageData=imagePart.inlineData.data;
 if(imageData.length>12*1024*1024)return json({error:"الصورة الناتجة أكبر من الحد المسموح للمعاينة."},502);
 return json({imageData,mimeType:imagePart.inlineData.mimeType,model,aspectRatio:aspect});
}