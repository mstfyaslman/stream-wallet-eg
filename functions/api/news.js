const FEEDS = [
  {id:"nogoum",name:"Nogoum FM",kind:"all",url:"https://www.nogoumfm.net/feed/"},
  {id:"youm7-arts",name:"اليوم السابع",kind:"arts",url:"https://news.google.com/rss/search?q=site%3Ayoum7.com%20(%D9%81%D9%86%20OR%20%D8%B3%D9%8A%D9%86%D9%85%D8%A7%20OR%20%D9%85%D9%87%D8%B1%D8%AC%D8%A7%D9%86)%20when%3A7d&hl=ar&gl=EG&ceid=EG%3Aar"},
  {id:"youm7-sports",name:"اليوم السابع",kind:"sports",url:"https://news.google.com/rss/search?q=site%3Ayoum7.com%20(%D8%B1%D9%8A%D8%A7%D8%B6%D8%A9%20OR%20%D8%A7%D9%84%D8%A3%D9%87%D9%84%20OR%20%D8%A7%D9%84%D8%B2%D9%85%D8%A7%D9%84%D9%83)%20when%3A7d&hl=ar&gl=EG&ceid=EG%3Aar"},
  {id:"ahram-arts",name:"بوابة الأهرام",kind:"arts",url:"https://news.google.com/rss/search?q=site%3Agate.ahram.org.eg%20(%D9%81%D9%86%20OR%20%D8%B3%D9%8A%D9%86%D9%85%D8%A7%20OR%20%D9%85%D9%88%D8%B3%D9%8A%D9%82%D9%89)%20when%3A7d&hl=ar&gl=EG&ceid=EG%3Aar"},
  {id:"variety",name:"Variety",kind:"arts",url:"https://news.google.com/rss/search?q=site%3Avariety.com%20(cinema%20OR%20film%20OR%20TV)%20when%3A7d&hl=en&gl=US&ceid=US%3Aen"},
  {id:"billboard",name:"Billboard",kind:"music",url:"https://news.google.com/rss/search?q=site%3Abillboard.com%20(music%20OR%20album%20OR%20charts)%20when%3A7d&hl=en&gl=US&ceid=US%3Aen"},
  {id:"reuters-sports",name:"Reuters",kind:"sports",url:"https://news.google.com/rss/search?q=site%3Areuters.com%20(sports%20OR%20football)%20when%3A7d&hl=en&gl=US&ceid=US%3Aen"},
  {id:"bbc-world",name:"BBC News عربي",kind:"world",url:"https://news.google.com/rss/search?q=site%3Abbc.com%2Farabic%20(%D8%A3%D8%AE%D8%A8%D8%A7%D8%B1%20OR%20%D8%AB%D9%82%D8%A7%D9%81%D8%A9)%20when%3A7d&hl=ar&gl=EG&ceid=EG%3Aar"}
];
const clean = s => (s||"").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/<[^>]+>/g," ").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(Number(n))).replace(/\s+/g," ").trim();
const tag = (s,n) => {const m=s.match(new RegExp("<"+n+"(?:\\s[^>]*)?>([\\s\\S]*?)</"+n+">","i"));return m?clean(m[1]):""};
const attr = (s,n) => {const m=s.match(new RegExp("\\b"+n+"=[\"']([^\"']+)[\"']","i"));return m?m[1]:""};
function imageOf(item){
 const media=item.match(/<(?:media:content|media:thumbnail|enclosure)\b[^>]*>/i);
 if(media){const u=attr(media[0],"url");if(u&&/^https:\/\//i.test(u))return u;}
 const html=item.match(/<img\b[^>]*>/i);
 if(html){const u=attr(html[0],"src")||attr(html[0],"data-src");if(u&&/^https:\/\//i.test(u))return u;}
 const content=item.match(/<content:encoded>([\s\S]*?)<\/content:encoded>/i);
 if(content){const im=content[1].match(/<img\b[^>]*>/i);if(im){const u=attr(im[0],"src")||attr(im[0],"data-src");if(u&&/^https:\/\//i.test(u))return u;}}
 return "";
}
function parse(xml,feed){
 const items=[...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0,16);
 return items.map(([_,it])=>{
  const title=tag(it,"title"),link=tag(it,"link"),description=tag(it,"description"),date=tag(it,"pubDate"),source=tag(it,"source")||feed.name;
  if(!title||!link||!/^https:\/\//i.test(link))return null;
  const desc=description.slice(0,260);
  return {id:feed.id+"-"+link,title,link,description:desc,source,sourceUrl:attr((it.match(/<source\b[^>]*>/i)||[""])[0],"url"),date,image:imageOf(it),kind:feed.kind};
 }).filter(Boolean);
}
async function ogImage(url){
 try{
  const r=await fetch(url,{headers:{"user-agent":"MyMusicNewsBot/1.0 (+https://mymusic-egypt.pages.dev)","accept":"text/html"},signal:AbortSignal.timeout(4500),redirect:"follow"});
  if(!r.ok)return "";
  const html=(await r.text()).slice(0,180000);
  const m=html.match(/<meta[^>]+(?:property|name)=["']og:image["'][^>]+content=["']([^"']+)["']/i)||html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']og:image["']/i);
  return m&&/^https:\/\//i.test(m[1])?m[1]:"";
 }catch{return "";}
}
export async function onRequestGet(){
 const headers={"content-type":"application/json; charset=utf-8","cache-control":"public, max-age=180, s-maxage=300","access-control-allow-origin":"*"};
 const results=await Promise.all(FEEDS.map(async feed=>{
  try{const r=await fetch(feed.url,{headers:{"user-agent":"MyMusicMagazine/1.0","accept":"application/rss+xml, application/xml, text/xml"},signal:AbortSignal.timeout(6500)});if(!r.ok)throw new Error("feed "+r.status);return {feed,items:parse(await r.text(),feed)};}catch{return {feed,items:[]};}
 }));
 const seen=new Set(),items=[];
 for(const batch of results){for(const item of batch.items){if(seen.has(item.link))continue;seen.add(item.link);items.push(item);}}
 const noImage=items.filter(x=>!x.image).slice(0,10);
 const images=await Promise.all(noImage.map(x=>ogImage(x.link)));
 noImage.forEach((x,i)=>{x.image=images[i]||"";});
 const now=Date.now(),week=7*24*60*60*1000;
 const filtered=items.filter(x=>{const d=Date.parse(x.date);return !Number.isFinite(d)||now-d<week*2;}).slice(0,70);
 const categorize=x=>{
  const t=(x.title+" "+x.description).toLowerCase();
  if(x.kind!=="all")return x.kind;
  if(/رياض|الأهلي|الزمالك|محمد صلاح|مباراة|الدوري|football|sport|match/.test(t))return "sports";
  if(/فيلم|سينما|مخرج|ممثل|ممثلة|مسلسل|أوسكار|مهرجان|actor|film|cinema|movie/.test(t))return "arts";
  if(/أغنية|ألبوم|موسيقى|مغن|مطرب|حفلة|billboard|album|music|singer/.test(t))return "music";
  return "nogoum";
 };
 const sections={nogoum:[],arts:[],sports:[],music:[],world:[]};
 for(const item of filtered){const c=categorize(item);(sections[c]||sections.nogoum).push(item);}
 const publishers={};
 for(const item of filtered){const key=item.source||"مصدر إخباري";(publishers[key] ||= []).push(item);}
 return new Response(JSON.stringify({ok:true,updatedAt:new Date().toISOString(),count:filtered.length,sections,publishers,feeds:results.map(x=>({id:x.feed.id,name:x.feed.name,available:x.items.length>0})),note:"Headlines and images remain attributed to their publishers; open the original source for full reporting."}),{headers});
}
