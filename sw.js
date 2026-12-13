// ひかり便 オフライン用（サービスワーカー）
// 一度開いたページをすまほの中にしまっておき、ネットがなくても開けるようにする。
// ネットがあるときは裏で新しい版を取ってきて、しまい直す。
const CACHE = 'hikaribin';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.add('./index.html')).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => { e.waitUntil(self.clients.claim()); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const isPage = req.mode === 'navigate' || /\/(index\.html)?$/.test(url.pathname);
  const key = isPage ? './index.html' : url.pathname;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(key, { ignoreSearch: true });
    const hitCopy = hit ? hit.clone() : null;   // 先にコピー（hit はページに渡すと読めなくなる）
    const net = fetch(req, { cache: 'no-cache' }).then(async r => {
      if (r.ok) {
        if (isPage && hitCopy) {          // 新しい版かどうか、中身でくらべる
          const [a, b] = await Promise.all([hitCopy.text(), r.clone().text()]);
          if (a !== b) {
            await c.put('./__hb_updated', new Response('1'));       // ページ側が見つけられるように目印を置く
            (await self.clients.matchAll()).forEach(cl => cl.postMessage('hb-updated'));
          }
        }
        await c.put(key, r.clone());
      }
      return r;
    }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    return (await net) || new Response('オフラインです', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  })());
});
