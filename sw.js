const CACHE='otoskor-v9';
const ASSETS=['./','./index.html','./otoskor-engine.js','./otoskor-katalog.js','./otoskor-surum.js','./manifest.json',
  './fonts/barlow-condensed-latin-700-normal.woff2',
  './fonts/barlow-condensed-latin-ext-700-normal.woff2',
  './fonts/barlow-latin-400-normal.woff2',
  './fonts/barlow-latin-500-normal.woff2',
  './fonts/barlow-latin-600-normal.woff2',
  './fonts/barlow-latin-700-normal.woff2',
  './fonts/barlow-latin-ext-400-normal.woff2',
  './fonts/barlow-latin-ext-500-normal.woff2',
  './fonts/barlow-latin-ext-600-normal.woff2',
  './fonts/barlow-latin-ext-700-normal.woff2'];

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>Promise.all(ASSETS.map(a=>c.add(new Request(a,{cache:'reload'})).catch(()=>null)))));
  self.skipWaiting();
});

self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))));
  self.clients.claim();
});

// Yalnızca aynı origin'deki GET istekleri (uygulama kabuğu) önbelleğe alınır.
// API (/v1/...), Firebase, gstatic ve diğer tüm çapraz origin istekleri ASLA yakalanmaz/önbelleğe alınmaz.
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET') return;
  const url=new URL(req.url);
  if(url.origin!==self.location.origin) return;
  if(url.pathname.includes('/v1/')||req.headers.has('authorization')) return;
  e.respondWith(
    // no-cache: yeni sayfa eski hesap dosyasıyla açılmasın (GitHub Pages dosyaları 10 dk saklatır)
    fetch(req,{cache:'no-cache'}).then(res=>{
      if(res&&res.ok&&res.type==='basic'){const copy=res.clone();caches.open(CACHE).then(c=>c.put(req,copy)).catch(()=>{})}
      return res;
    }).catch(()=>caches.match(req).then(r=>r||caches.match('./index.html')))
  );
});

self.addEventListener('message',e=>{
  if(e.data&&e.data.type==='SKIP_WAITING') self.skipWaiting();
});
