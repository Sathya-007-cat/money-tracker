// Keeps the app shell on the phone so it opens instantly and works offline.
// Data requests (to script.google.com) are never cached here.
var CACHE = 'money-v34', KEEP = 'money-static-1';
var SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
// Shown only when there is no signal and no saved copy: a page with a button, never a blank screen.
var HELP = '<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Money</title><body style="font-family:sans-serif;display:grid;place-items:center;min-height:90vh;text-align:center"><div><h2>No connection</h2><p>Your data is safe in your Sheet.<br>Check Wi-Fi or mobile data.</p><button onclick="location.reload()" style="font-size:18px;padding:12px 24px">Try again</button></div>';
function help(req) { return req.mode === 'navigate' ? new Response(HELP, { headers: { 'Content-Type': 'text/html;charset=utf-8' } }) : Response.error(); }
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL.map(function (u) { return new Request(u, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE && k !== KEEP; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
function save(name, req, res) {
  if (res && (res.ok || (name === KEEP && res.type === 'opaque'))) { var copy = res.clone(); caches.open(name).then(function (c) { c.put(req, copy); }); }
  return res;
}
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  var own = url.origin === location.origin;
  if ((own && url.pathname.indexOf('/fonts/') >= 0) || url.hostname === 'cdn.jsdelivr.net') {
    // Fonts and the QR scanner never change: cache first, kept across app updates.
    e.respondWith(caches.match(req).then(function (r) { return r || fetch(req).then(function (res) { return save(KEEP, req, res); }); }));
  } else if (own) {
    // Newest version first, but never wait more than 2.5 s on a weak signal: then open the saved copy.
    var net = fetch(req).then(function (res) { return save(CACHE, req, res); });
    var saved = function () { return caches.match(req, { ignoreSearch: true }).then(function (r) { return r || (req.mode === 'navigate' ? caches.match('./') : undefined); }); };
    e.waitUntil(net.catch(function () {}));
    e.respondWith(new Promise(function (done) {
      var t = setTimeout(function () { saved().then(function (r) { if (r) done(r); }); }, 2500);
      var late = setTimeout(function () { saved().then(function (r) { done(r || help(req)); }); }, 20000);
      // An error page from the server (404, 5xx) must not replace the working saved copy.
      net.then(function (res) { if (res.status >= 400) return saved().then(function (r) { done(r || res); }); done(res); },
        function () { return saved().then(function (r) { done(r || help(req)); }); }).then(function () { clearTimeout(t); clearTimeout(late); });
    }));
  }
});
