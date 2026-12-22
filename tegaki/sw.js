// その場で書く: 一度開いたら圏外でも開けるように、ページの控えを端末に残す。ネットがあれば裏で新しくする
const C="tegaki-1", F=["./","icon.png","manifest.webmanifest"];
self.addEventListener("install",e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith("tegaki-")&&n!==C).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET"||new URL(e.request.url).origin!==location.origin)return;
  const key=e.request.mode==="navigate"?"./":e.request;
  const net=fetch(e.request.mode==="navigate"?"./":e.request,{cache:"no-cache"}).then(async r=>{if(r.ok)await(await caches.open(C)).put(key,r.clone());return r});
  e.waitUntil(net.catch(()=>{}));
  e.respondWith(caches.open(C).then(c=>c.match(key,{ignoreSearch:true})).then(h=>h||net));
});
