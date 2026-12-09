const BANKS = [{"id":"CBE","name":"البنك المركزي المصري","domain":"cbe.org.eg","query":"site:cbe.org.eg/en/news-publications"},{"id":"Banque Misr","name":"بنك مصر","domain":"banquemisr.com","query":"site:banquemisr.com/Home/ABOUT%20US/News"},{"id":"NBE","name":"البنك الأهلي المصري","domain":"nbe.com.eg","query":"site:nbe.com.eg"},{"id":"EALB","name":"البنك العقاري المصري العربي","domain":"eal-bank.com","query":"site:eal-bank.com"},{"id":"ABE","name":"البنك الزراعي المصري","domain":"abe.com.eg","query":"site:abe.com.eg"},{"id":"IDB","name":"بنك التنمية الصناعية","domain":"idb.com.eg","query":"site:idb.com.eg"},{"id":"BDC","name":"بنك القاهرة","domain":"bdc.com.eg","query":"site:bdc.com.eg"},{"id":"United Bank","name":"المصرف المتحد","domain":"theubeg.com","query":"site:theubeg.com"},{"id":"AlexBank","name":"بنك الإسكندرية","domain":"alexbank.com","query":"site:alexbank.com"},{"id":"MIDBank","name":"ميدبنك","domain":"midbank.com.eg","query":"site:midbank.com.eg"},{"id":"CIB","name":"البنك التجاري الدولي CIB","domain":"cibeg.com","query":"site:cibeg.com/en/newsroom"},{"id":"Attijariwafa","name":"التجاري وفا بنك إيجيبت","domain":"attijariwafabank.com.eg","query":"site:attijariwafabank.com.eg"},{"id":"SAIB","name":"بنك saib","domain":"saib.com.eg","query":"site:saib.com.eg"},{"id":"Credit Agricole","name":"كريدي أجريكول مصر","domain":"ca-egypt.com","query":"site:ca-egypt.com"},{"id":"ENBD","name":"الإمارات دبي الوطني مصر","domain":"emiratesnbd.com.eg","query":"site:emiratesnbd.com.eg"},{"id":"Suez Canal Bank","name":"بنك قناة السويس","domain":"scbank.com.eg","query":"site:scbank.com.eg"},{"id":"QNB","name":"QNB مصر","domain":"qnb.com.eg","query":"site:qnb.com.eg"},{"id":"Bank NXT","name":"بنك نكست","domain":"banknxteg.com","query":"site:banknxteg.com"},{"id":"ABK","name":"البنك الأهلي الكويتي مصر","domain":"abkegypt.com","query":"site:abkegypt.com"},{"id":"FABMISR","name":"بنك أبوظبي الأول مصر","domain":"fabmisr.com.eg","query":"site:fabmisr.com.eg"},{"id":"KFH","name":"بيت التمويل الكويتي مصر","domain":"kfh.com.eg","query":"site:kfh.com.eg"},{"id":"Faisal","name":"بنك فيصل الإسلامي المصري","domain":"faisalbank.com.eg","query":"site:faisalbank.com.eg"},{"id":"HDB","name":"بنك التعمير والإسكان","domain":"hdb-egy.com","query":"site:hdb-egy.com"},{"id":"Al Baraka","name":"بنك البركة مصر","domain":"albaraka.com.eg","query":"site:albaraka.com.eg"},{"id":"NBK","name":"بنك الكويت الوطني مصر","domain":"nbk.com","query":"site:nbk.com/ar/egypt"},{"id":"ADIB","name":"مصرف أبوظبي الإسلامي مصر","domain":"adib.eg","query":"site:adib.eg"},{"id":"ADCB","name":"بنك أبوظبي التجاري مصر","domain":"adcb.com.eg","query":"site:adcb.com.eg"},{"id":"EGBANK","name":"البنك المصري الخليجي","domain":"eg-bank.com","query":"site:eg-bank.com"},{"id":"AAIB","name":"البنك العربي الأفريقي الدولي","domain":"aaib.com","query":"site:aaib.com"},{"id":"HSBC","name":"HSBC مصر","domain":"hsbc.com.eg","query":"site:hsbc.com.eg"},{"id":"ABC","name":"بنك المؤسسة العربية المصرفية مصر","domain":"bank-abc.com","query":"site:bank-abc.com/world/Egypt"},{"id":"EBank","name":"البنك المصري لتنمية الصادرات","domain":"ebank.com.eg","query":"site:ebank.com.eg"},{"id":"AIB","name":"المصرف العربي الدولي","domain":"aib.com.eg","query":"site:aib.com.eg"},{"id":"Citi","name":"سيتي بنك مصر","domain":"citibank.com","query":"site:citibank.com"},{"id":"Arab Bank","name":"البنك العربي","domain":"arabbank.com","query":"site:arabbank.com"},{"id":"Mashreq","name":"بنك المشرق","domain":"mashreq.com","query":"site:mashreq.com"},{"id":"Standard Chartered","name":"ستاندرد تشارترد مصر","domain":"sc.com","query":"site:sc.com/eg"}];
const MEDIA = [{"id":"Reuters","name":"رويترز","domain":"reuters.com","query":"site:reuters.com/world OR site:reuters.com/markets OR site:reuters.com/business"},{"id":"Bloomberg","name":"بلومبرغ","domain":"bloomberg.com","query":"site:bloomberg.com/news OR site:bloomberg.com/markets"},{"id":"CNBC","name":"CNBC","domain":"cnbc.com","query":"site:cnbc.com/finance OR site:cnbc.com/2026"},{"id":"Financial Times","name":"فاينانشال تايمز","domain":"ft.com","query":"site:ft.com/content"},{"id":"FirstBank Egypt","name":"FirstBank Egypt","domain":"en.firstbankeg.com","query":"site:en.firstbankeg.com"}];

function decodeXml(value) {
  return String(value || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).trim();
}
function readTag(xml, name) {
  const m = xml.match(new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + name + ">", "i"));
  return m ? decodeXml(m[1]) : "";
}
function sourceUrl(item) {
  const m = item.match(/<source\b[^>]*\burl=["']([^"']+)["'][^>]*>/i);
  return m ? decodeXml(m[1]) : "";
}
function hostMatches(url, domain) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === domain || host.endsWith("." + domain);
  } catch { return false; }
}
function googleFeed(query, language = "ar", country = "EG") {
  const q = encodeURIComponent(query + " when:14d");
  const hl = language === "ar" ? "ar" : "en";
  const gl = country;
  const ceid = country + ":" + hl;
  return "https://news.google.com/rss/search?q=" + q + "&hl=" + hl + "&gl=" + gl + "&ceid=" + ceid;
}
async function readFeed(source, group) {
  const response = await fetch(googleFeed(source.query, group === "global" ? "en" : "ar", group === "global" ? "US" : "EG"), {
    headers: { "user-agent": "StreamWalletNews/1.0", "accept": "application/rss+xml, application/xml, text/xml" },
    cf: { cacheTtl: 300, cacheEverything: true }
  });
  if (!response.ok) throw new Error("feed " + response.status);
  const xml = await response.text();
  const items = [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].map(match => {
    const item = match[1];
    const title = readTag(item, "title");
    const publisherUrl = sourceUrl(item);
    const link = readTag(item, "link");
    const published = readTag(item, "pubDate");
    const description = readTag(item, "description").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    if (!title || !link || !hostMatches(publisherUrl, source.domain)) return null;
    return {
      title: title.replace(/\s[-–|]\s[^–|-]+$/, "").trim(),
      url: link,
      publisher: source.name,
      publisherUrl,
      published: published && !Number.isNaN(Date.parse(published)) ? new Date(published).toISOString() : null,
      summary: description.slice(0, 260),
      group,
      sourceId: source.id
    };
  }).filter(Boolean);
  return items;
}
async function collect(sources, group) {
  const settled = await Promise.allSettled(sources.map(source => readFeed(source, group)));
  return settled.flatMap(result => result.status === "fulfilled" ? result.value : []);
}
export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const section = url.searchParams.get("section") || "all";
  const jobs = {};
  if (section === "all" || section === "banks") jobs.banks = collect(BANKS, "bank-official");
  if (section === "all" || section === "sector") jobs.sector = collect([MEDIA[4]], "sector-coverage");
  if (section === "all" || section === "global") jobs.global = collect(MEDIA.slice(0, 4), "global");
  const results = await Promise.all(Object.entries(jobs).map(async ([key, promise]) => {
    const data = await promise;
    return [key, data.sort((a, b) => (Date.parse(b.published || 0) || 0) - (Date.parse(a.published || 0) || 0)).slice(0, key === "banks" ? 60 : 24)];
  }));
  const body = { updatedAt: new Date().toISOString(), bankSources: BANKS.map(({ id, name, domain }) => ({ id, name, domain })), coverage: { banks: BANKS.length, globalPublishers: MEDIA.length - 1, sectorPublishers: 1 }, errors: [] };
  for (const [key, data] of results) body[key] = data;
  return new Response(JSON.stringify(body), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=180, stale-while-revalidate=300",
      "x-content-type-options": "nosniff"
    }
  });
}
