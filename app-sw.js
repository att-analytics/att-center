// Giữ vỏ app lệnh tài xế (app.html) trên máy để mở được khi mất sóng. Chỉ quản app.html, không đụng trang khác.
// Đổi file trong VO thì tăng số bản.
var BAN = 'att-app-vo-1';
var VO = ['app.html', 'app/manifest.json', 'app/icon-192.png', 'app/icon-180.png', 'lib/pdf-4.10.38.min.mjs', 'lib/pdf-4.10.38.worker.min.mjs'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(BAN).then(function (c) { return c.addAll(VO); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf('att-app-vo-') === 0 && k !== BAN; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;       // Apps Script, Drive: không qua đây
  if (e.request.mode === 'navigate') {                                            // app.html: lấy bản mới, mất sóng / chậm quá 4 giây thì dùng bản đã lưu
    var khoa = new URL('app.html', self.registration.scope).href;
    e.respondWith(caches.open(BAN).then(function (c) {
      var mang = fetch(e.request).then(function (r) { if (r.ok) c.put(khoa, r.clone()); return r; });
      var cho = new Promise(function (ok) { setTimeout(ok, 4000); }).then(function () { return c.match(khoa); }).then(function (r) { return r || mang; });
      return Promise.race([mang, cho]).catch(function () { return c.match(khoa).then(function (r) { return r || Response.error(); }); });
    }));
    return;
  }
  e.respondWith(caches.match(e.request).then(function (r) { return r || fetch(e.request); }));
});
