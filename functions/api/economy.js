const NEWS_FEEDS = [
  {url:"https://news.google.com/rss/search?q=Egypt+economy+business+when:7d&hl=en&gl=EG&ceid=EG:en",category:"اقتصاد مصر"},
  {url:"https://news.google.com/rss/search?q=Egypt+EGX+stocks+market+when:7d&hl=en&gl=EG&ceid=EG:en",category:"البورصة"},
  {url:"https://news.google.com/rss/search?q=global+markets+business+Reuters+Bloomberg+when:7d&hl=en&gl=US&ceid=US:en",category:"الأسواق العالمية"},
  {url:"https://news.google.com/rss/search?q=Egypt+economy+site%3Aenglish.ahram.org.eg+OR+site%3Aarabfinance.com+OR+site%3Aenterprise.news&hl=ar&gl=EG&ceid=EG:ar",category:"أعمال وشركات"}
];
const TRUSTED_SOURCE = /(reuters|bloomberg|cnbc|financial times|wall street journal|associated press|ap news|ahram online|al.?ahram|arab finance|enterprise|alborsa|daily news egypt|central bank of egypt|cbe|imf|world bank|s\&p global|sp global|marketwatch)/i;
const CURRENCIES = [
  ["USD","الدولار الأمريكي"],["EUR","اليورو"],["GBP","الجنيه الإسترليني"],
  ["SAR","الريال السعودي"],["AED","الدرهم الإماراتي"],["KWD","الدينار الكويتي"],
  ["QAR","الريال القطري"],["JPY","الين الياباني"],["CHF","الفرنك السويسري"],["CNY","اليوان الصيني"]
];
function decodeXml(value) {
  return String(value || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1")
    .replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">")
    .replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").trim();
}
function tag(xml,name) {
  const match=xml.match(new RegExp("<"+name+"(?:\\s[^>]*)?>([\\s\\S]*?)</"+name+">","i"));
  return match ? decodeXml(match[1]) : "";
}
async function getNews() {
  const results=await Promise.allSettled(NEWS_FEEDS.map(async feed=>{
    const response=await fetch(feed.url,{headers:{"user-agent":"StreamWalletEconomy/1.0 (+https://mymusic-egypt.pages.dev/)","accept":"application/rss+xml, application/xml, text/xml"}});
    if(!response.ok) throw new Error("RSS "+response.status);
    const xml=await response.text();
    return [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].map(match=>{
      const item=match[1], title=tag(item,"title"), source=tag(item,"source") || (title.match(/\s[-–|]\s([^–|-]+)$/)||[])[1] || "";
      return {title:title.replace(/\s[-–|]\s[^–|-]+$/,"").trim(),url:tag(item,"link"),source, published:tag(item,"pubDate"),category:feed.category};
    }).filter(item=>item.title && item.url && TRUSTED_SOURCE.test(item.source));
  }));
  const all=results.flatMap(r=>r.status==="fulfilled"?r.value:[]);
  const seen=new Set();
  return all.filter(item=>{const k=item.title.toLowerCase();if(seen.has(k))return false;seen.add(k);return true;})
    .sort((a,b)=>new Date(b.published)-new Date(a.published)).slice(0,32);
}
async function getFx() {
  const response=await fetch("https://open.er-api.com/v6/latest/USD",{headers:{"accept":"application/json"}});
  if(!response.ok) throw new Error("FX "+response.status);
  const data=await response.json();
  if(data.result!=="success" || !data.rates || !data.rates.EGP) throw new Error("FX unavailable");
  const usdEgp=Number(data.rates.EGP);
  return {base:"USD",egpPerUsd:usdEgp,updated:data.time_last_update_utc || data.time_last_update_unix || null,
    provider:"ExchangeRate-API · سعر مرجعي متوسط، وليس سعر بنك أو سعر تنفيذ",
    currencies:CURRENCIES.map(([code,name])=>({code,name,egp:code==="USD"?usdEgp:(data.rates.EGP/Number(data.rates[code]||0))})).filter(x=>Number.isFinite(x.egp)&&x.egp>0)};
}
async function yahooQuote(symbol) {
  const url="https://query1.finance.yahoo.com/v8/finance/chart/"+encodeURIComponent(symbol)+"?range=1d&interval=5m";
  const response=await fetch(url,{headers:{"user-agent":"Mozilla/5.0 StreamWalletMarkets/1.0","accept":"application/json"}});
  if(!response.ok) throw new Error("Quote "+symbol+" "+response.status);
  const json=await response.json(), result=json.chart && json.chart.result && json.chart.result[0];
  if(!result) throw new Error("No quote "+symbol);
  const meta=result.meta||{}, q=result.indicators&&result.indicators.quote&&result.indicators.quote[0];
  const closes=(q&&q.close||[]).filter(v=>Number.isFinite(v));
  const price=Number(meta.regularMarketPrice || closes.at(-1));
  const previous=Number(meta.chartPreviousClose || meta.previousClose);
  if(!Number.isFinite(price)||!price) throw new Error("No price "+symbol);
  return {symbol,price,previous:Number.isFinite(previous)?previous:null,currency:meta.currency||"",marketState:meta.marketState||"UNKNOWN",exchange:meta.fullExchangeName||meta.exchangeName||"",updated:meta.regularMarketTime||null};
}
async function getMarkets() {
  const symbols=[
    {symbol:"^CASE30",name:"EGX 30",kind:"index",currency:"نقطة"},
    {symbol:"^GSPC",name:"S&P 500",kind:"index"},
    {symbol:"^IXIC",name:"Nasdaq Composite",kind:"index"},
    {symbol:"^DJI",name:"Dow Jones",kind:"index"},
    {symbol:"GC=F",name:"الذهب (عقود آجلة)",kind:"commodity"},
    {symbol:"CL=F",name:"النفط WTI",kind:"commodity"}
  ];
  return Promise.all(symbols.map(async item=>{
    try {
      const q=await yahooQuote(item.symbol);
      const change=q.previous===null?null:q.price-q.previous;
      const percent=q.previous?change/q.previous*100:null;
      return {...item,...q,change,percent,available:true,delayNotice:"بيانات سوق قد تكون متأخرة حسب مزود البيانات"};
    } catch(error) {
      if(item.symbol==="^CASE30") {
        try {
          const q=await yahooQuote("CASE30.CA");
          const change=q.previous===null?null:q.price-q.previous;
          return {...item,...q,change,percent:q.previous?change/q.previous*100:null,available:true,delayNotice:"بيانات سوق قد تكون متأخرة حسب مزود البيانات"};
        } catch(e) {}
      }
      return {...item,available:false,reason:"البيانات غير متاحة من المزود حالياً"};
    }
  }));
}
export async function onRequestGet({request}) {
  const url=new URL(request.url);
  const requested=url.searchParams.get("section")||"all";
  const jobs={};
  if(requested==="all"||requested==="news") jobs.news=getNews();
  if(requested==="all"||requested==="fx") jobs.fx=getFx();
  if(requested==="all"||requested==="markets") jobs.markets=getMarkets();
  const settled=await Promise.all(Object.entries(jobs).map(async ([key,promise])=>[key,await promise.then(value=>({ok:true,data:value})).catch(()=>({ok:false,error:"تعذر جلب البيانات حالياً"}))]));
  const body={updatedAt:new Date().toISOString()};
  for(const [key,value] of settled) body[key]=value;
  return new Response(JSON.stringify(body),{headers:{"content-type":"application/json; charset=utf-8","cache-control":"public, max-age=60, stale-while-revalidate=120","access-control-allow-origin":"*"}});
}
