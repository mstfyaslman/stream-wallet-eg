const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"public, max-age=0, s-maxage=900, stale-while-revalidate=3600","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});
const countries=new Set(["eg","us","gb","sa","ae","in","fr","de","tr","ca","au","jp","kr","br","mx"]);
const clean=(v,max=100)=>typeof v==="string"?v.trim().slice(0,max):"";
async function apple(url){const r=await fetch(url,{headers:{"Accept":"application/json"},signal:AbortSignal.timeout(9000)});if(!r.ok)throw new Error("catalog_unavailable");const d=await r.json();if(!Array.isArray(d.results))throw new Error("invalid_catalog");return d.results;}
export async function onRequest({request}) {
 if(request.method!=="GET")return json({error:"Method not allowed"},405);
 const u=new URL(request.url),type=clean(u.searchParams.get("type"),20),country=(clean(u.searchParams.get("country"),2)||"eg").toLowerCase();
 if(!countries.has(country))return json({error:"Unsupported store region"},400);
 const base="https://itunes.apple.com/";
 try {
  if(type==="artists"){
   const q=clean(u.searchParams.get("q"),100);if(q.length<2)return json({error:"اكتب اسم فنان من حرفين على الأقل."},400);
   const p=new URLSearchParams({term:q,entity:"musicArtist",attribute:"artistTerm",limit:"25",country});
   const rows=await apple(base+"search?"+p);
   return json({results:rows.filter(x=>x.artistId&&x.artistName).map(x=>({id:x.artistId,name:x.artistName,genre:x.primaryGenreName||"",storeUrl:x.artistViewUrl||"",kind:x.artistType||"artist"}))});
  }
  if(type==="albums"){
   const id=clean(u.searchParams.get("artistId"),24);if(!/^\d{1,20}$/.test(id))return json({error:"معرّف الفنان غير صالح."},400);
   const p=new URLSearchParams({id,entity:"album",limit:"50",sort:"recent",country});
   const rows=await apple(base+"lookup?"+p);
   const artist=rows.find(x=>x.wrapperType==="artist");
   const albums=rows.filter(x=>x.wrapperType==="collection"&&x.collectionId).map(x=>({id:x.collectionId,name:x.collectionName||"Album",artist:x.artistName||artist?.artistName||"",year:(x.releaseDate||"").slice(0,4),artwork:x.artworkUrl100||"",trackCount:x.trackCount||0,storeUrl:x.collectionViewUrl||""}));
   return json({artist:artist?{id:artist.artistId,name:artist.artistName,genre:artist.primaryGenreName||"",storeUrl:artist.artistLinkUrl||""}:null,albums});
  }
  if(type==="tracks"){
   const id=clean(u.searchParams.get("albumId"),24);if(!/^\d{1,20}$/.test(id))return json({error:"معرّف الألبوم غير صالح."},400);
   const p=new URLSearchParams({id,entity:"song",country});
   const rows=await apple(base+"lookup?"+p);
   const album=rows.find(x=>x.wrapperType==="collection");
   const tracks=rows.filter(x=>x.wrapperType==="track"&&x.trackId).map(x=>({id:x.trackId,name:x.trackName||"Track",artist:x.artistName||"",album:x.collectionName||"",durationMs:x.trackTimeMillis||0,preview:x.previewUrl||"",storeUrl:x.trackViewUrl||x.collectionViewUrl||"",artwork:x.artworkUrl100||"",trackNumber:x.trackNumber||0}));
   return json({album:album?{id:album.collectionId,name:album.collectionName||"",artist:album.artistName||"",storeUrl:album.collectionViewUrl||""}:null,tracks});
  }
  return json({error:"Unknown catalog request"},400);
 } catch(e){return json({error:e.message==="catalog_unavailable"?"كتالوج الموسيقى غير متاح الآن. حاول لاحقًا.":"تعذر الاتصال بكتالوج الموسيقى."},502);}
}
