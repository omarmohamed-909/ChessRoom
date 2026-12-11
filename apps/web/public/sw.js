const offlinePage = `<!doctype html>
<html lang="ar" dir="rtl">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0c0e13">
<title>CHAOS ROOM</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0c0e13; color: #f4f4f6; font: 1rem system-ui, sans-serif; }
  main { max-width: 26rem; padding: 1.5rem; }
  strong { color: #c6fa6e; }
  button { font: inherit; color: #0c0e13; background: #c6fa6e; border: 0; border-radius: .6rem; padding: .7rem 1rem; }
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
