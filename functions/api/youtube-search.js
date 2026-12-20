const HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
function json(data, status=200){ return new Response(JSON.stringify(data), {status, headers:HEADERS}); }
export async function onRequest({request, env}) {
  if (request.method !== "GET") return json({error:"Method not allowed"},405);
  const key = env.YOUTUBE_API_KEY;
  if (!key) return json({error:"بحث الفيديو غير مفعّل بعد. يلزم إضافة YOUTUBE_API_KEY كـ Secret في Cloudflare Pages. لا تضع المفتاح في المتصفح أو المستودع.",code:"YOUTUBE_NOT_CONFIGURED"},503);
  const url = new URL(request.url);
  const q = (url.searchParams.get("q")||"").trim();
  const type = url.searchParams.get("type")||"video";
  const max = Math.min(12,Math.max(1,Number.parseInt(url.searchParams.get("maxResults")||"12",10)||12));
  if(q.length<2||q.length>100) return json({error:"اكتب عبارة بحث من حرفين إلى 100 حرف."},400);
  if(type!=="video") return json({error:"نوع البحث غير مدعوم."},400);
  const params = new URLSearchParams({part:"snippet",q,type,maxResults:String(max),safeSearch:"strict",regionCode:"EG",relevanceLanguage:"ar",videoEmbeddable:"true",videoSyndicated:"true",key});
  try {
    const upstream = await fetch("https://youtube.googleapis.com/youtube/v3/search?"+params.toString(),{headers:{Accept:"application/json"}});
    const data = await upstream.json().catch(()=>({}));
    if(!upstream.ok) return json({error:upstream.status===403?"رفض YouTube API الطلب. تحقق من تفعيل YouTube Data API v3 والحصة ومفتاح YOUTUBE_API_KEY.":"تعذر جلب نتائج الفيديو حاليًا.",code:data?.error?.errors?.[0]?.reason||"YOUTUBE_UPSTREAM_ERROR"},503);
    const items=(data.items||[]).map(item=>{
      const id=item.id?.videoId||"", s=item.snippet||{};
      return {type:"video",videoId:id,title:s.title||"بدون عنوان",description:s.description||"",channelTitle:s.channelTitle||"",publishedAt:s.publishedAt||null,thumbnail:s.thumbnails?.high?.url||s.thumbnails?.medium?.url||s.thumbnails?.default?.url||"",url:id?"https://www.youtube.com/watch?v="+encodeURIComponent(id):""};
    }).filter(x=>x.videoId);
    return json({items,nextPageToken:data.nextPageToken||null});
  } catch { return json({error:"تعذر الاتصال بمصدر الفيديو من الخادم."},502); }
}