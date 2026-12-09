// Guarda en el celular lo necesario para que la página de la ruta abra sin internet
var CACHE = "ruta-v2";
var RUTA = new URL("ruta.html", self.location).href;
var BASICOS = [
  RUTA,
  "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css",
  "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js",
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js",
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(BASICOS.map(function (u) { return c.add(u).catch(function () {}); }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  // Borra cachés de versiones anteriores
  e.waitUntil(
    caches.keys().then(function (ks) {
      return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

function recortar(c) {
  c.keys().then(function (ks) {
    if (ks.length > 900) {
      ks.slice(0, ks.length - 800).forEach(function (k) {
        if (k.url.indexOf("tile.openstreetmap.org") >= 0) { c.delete(k); }
      });
    }
  });
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") { return; }
  var u = new URL(req.url);

  // La página de la ruta: primero internet (para tener siempre la última versión), si no hay, la guardada
  if (req.mode === "navigate" && u.origin === self.location.origin && /ruta\.html$/.test(u.pathname)) {
    e.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var cp = res.clone();
          caches.open(CACHE).then(function (c) { c.put(RUTA, cp); });
        }
        return res;
      }).catch(function () { return caches.match(RUTA); })
    );
    return;
  }

  // Mapa, Leaflet y Firebase (solo los archivos de la librería): primero lo guardado.
  // Las llamadas a la base de datos y al inicio de sesión no se guardan nunca.
  var esLibreria = u.hostname === "cdn.jsdelivr.net" ||
                   (u.hostname === "www.gstatic.com" && u.pathname.indexOf("/firebasejs/") === 0);
  if (esLibreria || u.hostname.indexOf("tile.openstreetmap.org") >= 0) {
    e.respondWith(
      caches.match(req).then(function (hit) {
        if (hit) { return hit; }
        return fetch(req).then(function (res) {
          if (res && res.ok) {
            var cp = res.clone();
            caches.open(CACHE).then(function (c) { c.put(req, cp).then(function () { recortar(c); }); });
          }
          return res;
        });
      })
    );
  }
});
