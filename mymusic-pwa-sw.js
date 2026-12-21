const CACHE='mymusic-pwa-shell-v2';
const CACHE_PREFIX='mymusic-pwa-shell-';
const LEGACY_CACHE='mymusic-shell-v1';
const SHELL=['/','/mymusic-nogoum.html','/mymusic.html','/mymusic-youtube.html','/manifest.webmanifest','/assets/mymusic-icon.svg'];

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting()));
});

self.addEventListener('activate',event=>{
  event.waitUntil(
    caches.keys()
      .then(keys=>Promise.all(keys.filter(key=>(key.startsWith(CACHE_PREFIX)&&key!==CACHE)||key===LEGACY_CACHE).map(key=>caches.delete(key))))
      .then(()=>self.clients.claim())
  );
});

self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET') return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin||url.pathname.startsWith('/api/')) return;
  event.respondWith(
    caches.open(CACHE).then(async cache=>{
      const cached=await cache.match(request);
      if(cached) return cached;
      try{
        const response=await fetch(request);
        if(response.ok&&response.type!=='opaque') await cache.put(request,response.clone());
        return response;
      }catch(error){
        return await cache.match(request)||await cache.match('/')||Response.error();
      }
    })
  );
});
