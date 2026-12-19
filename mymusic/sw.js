const CACHE = "mymusic-shell-v4";
const SHELL = ["/mymusic/","/mymusic/manifest.json","/mymusic/icon.svg","/mymusic/install.html","/mymusic/creator-studio.html","/mymusic/music-library.html","/mymusic/youtube-studio.html","/mymusic/creator-milestones.html","/mymusic/revenue-and-templates.html","/mymusic/artists.html","/mymusic/privacy.html","/mymusic/terms.html"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("mymusic-shell-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=="GET"||u.origin!==self.location.origin||u.pathname.startsWith("/api/"))return;
 if(r.mode==="navigate"&&u.pathname.startsWith("/mymusic/"))e.respondWith(fetch(r).then(res=>{if(res.ok)caches.open(CACHE).then(c=>c.put(r,res.clone()));return res;}).catch(()=>caches.match(r).then(x=>x||caches.match("/mymusic/"))));
});