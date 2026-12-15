const offlinePage = `<!doctype html>
<html lang="ar" dir="rtl">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0c0e13">
<title>CHAOS ROOM</title>
<style>
  body { margin: 0; min-height: 100vh; min-height: 100svh; display: grid; place-items: center;
    background: radial-gradient(ellipse at 50% 30%, #251e3c, #0c0e13 68%); color: #f6f2e9; font: 1rem system-ui, sans-serif; }
  main { max-width: 24rem; padding: 2rem 1.25rem; text-align: center; }
  strong { display: inline-flex; align-items: center; gap: .7rem; font: 900 .95rem system-ui; letter-spacing: .12em; }
  strong::before { content: ''; width: .72rem; height: .72rem; border-radius: .23rem; margin: 0 .95rem .95rem 0;
    transform: rotate(-9deg); color: #c6fa6e; background: currentColor; box-shadow: .9rem 0, 0 .9rem, .9rem .9rem; }
  h1 { font-size: clamp(1.5rem, 6vw, 2rem); margin: 1.5rem 0 .5rem; }
  p { color: #ced1dd; line-height: 1.7; margin: .5rem 0; }
  p[lang] { font-size: .85rem; color: #b8afd3; }
  button { cursor: pointer; font: inherit; font-weight: bold; color: #16210e; background: #c6fa6e; border: 0;
    border-radius: .8rem; padding: .8rem 2rem; margin-top: 1rem; box-shadow: 0 4px #6b883e, 0 8px 24px #b9f56d24; }
</style>
<main>
  <strong dir="ltr">CHAOS ROOM</strong>
  <h1>الاتصال مقطوع</h1>
  <p>اتصل بالنت عشان تفتح اللعبة أو ترجع لأوضتك.</p>
  <p lang="en" dir="ltr">You’re offline. Reconnect to open the game or return to your room.</p>
  <form><button>جرّب تاني / Retry</button></form>
</main>
</html>`;

self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.mode !== 'navigate' || request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !(/^\/$|^\/room\/[A-Z2-9]{6}\/?$/i).test(url.pathname)) return;
  event.respondWith(fetch(request).catch(() => new Response(offlinePage, {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  })));
});
