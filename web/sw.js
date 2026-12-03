// Çevrimdışı çalışma: uygulama kabuğu önbelleğe alınır.
// Yeni sürüm yayınlandığında VERSION değişir, eski önbellek silinir.
const VERSION = "notdefteri-v124";
const SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/app.css",
  "./css/marka.css",
  "./css/apple.css",
  "./css/koyu.css",
  "./css/kalem.css",
  "./css/moduller.css",
  "./css/moduller2.css",
  "./css/kutuphane.css",
  "./css/sayfa.css",
  "./css/pdf.css",
  "./css/aktar.css",
  "./css/ses.css",
  "./css/nesne.css",
  "./js/kisayol.js",
  "./js/olcu.js",
  "./js/semboller.js",
  "./js/hizalama.js",
  "./js/imza.js",
  "./js/gorsel.js",
  "./js/pdfbag.js",
  "./js/moduller-veri.js",
  "./js/zip.js",
  "./js/yorumlar.js",
  "./js/gorunumler.js",
  "./js/altsayfa.js",
  "./js/paketler.js",
  "./js/daktilo.js",
  "./fonts/playpen-sans-latin.woff2",
  "./fonts/playpen-sans-latin-ext.woff2",
  "./fonts/patrick-hand-latin.woff2",
  "./fonts/patrick-hand-latin-ext.woff2",
  "./fonts/kalam-latin.woff2",
  "./fonts/kalam-latin-ext.woff2",
  "./img/maskot/sakin.png",
  "./img/maskot/mutlu.png",
  "./img/maskot/uykulu.png",
  "./img/maskot/saskin.png",
  "./img/maskot/saskin-kirp.png",
  "./js/app.js",
  "./js/db.js",
  "./js/store.js",
  "./js/ui.js",
  "./js/ink.js",
  "./js/yumusatma.js",
  "./js/pomodoro.js",
  "./js/procreate.js",
  "./js/duzenle.js",
  "./js/paper.js",
  "./js/covers.js",
  "./js/folders.js",
  "./js/gorunum.js",
  "./js/library.js",
  "./js/kutuphane-kurallari.js",
  "./js/editor.js",
  "./js/stickermaker.js",
  "./js/ceviri.js",
  "./js/arama.js",
  "./js/surum.js",
  "./js/panels.js",
  "./js/export.js",
  "./js/vektor-pdf.js",
  "./js/ice-aktar.js",
  "./js/aktar-cozum.js",
  "./sounds/page-flip.mp3",
  "./sounds/sayfa-cevir.mp3",
  "./js/pages.js",
  "./js/settings.js",
  "./js/backup.js",
  "./js/addpage.js",
  "./js/sayfaislem.js",
  "./js/planlayici.js",
  "./js/curl.js",
  "./js/gestures.js",
  "./js/split.js",
  "./js/kilit.js",
  "./js/pagerender.js",
  "./js/ortu.js",
  "./js/tablo.js",
  "./js/levha.js",
  "./js/icindekiler.js",
  "./js/tekrar.js",
  "./js/kartlar.js",
  "./js/ipucu.js",
  "./js/ses.js",
  "./vendor/pdf.min.mjs",
  "./vendor/pdf.worker.min.mjs",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/logo.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(SHELL.map((url) => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

// Kod ve stil dosyaları önce ağdan alınır: yeni sürüm beklemeden gelir, ağ yoksa önbellek kullanılır.
const KOD_DOSYASI = /\.(?:js|mjs|css|webmanifest)$|\/$|index\.html$/;

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  // Başka sitelere giden istekler (çeviri gibi) olduğu gibi ağa gitsin.
  if (url.origin !== self.location.origin) return;
  if (KOD_DOSYASI.test(url.pathname)) {
    event.respondWith(
      fetch(event.request).then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(VERSION).then((cache) => cache.put(event.request, copy));
        }
        return response;
      }).catch(() => caches.match(event.request, { ignoreSearch: true }).then((cached) => cached || caches.match("./index.html")))
    );
    return;
  }
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (response.ok && new URL(event.request.url).origin === self.location.origin) {
          const copy = response.clone();
          caches.open(VERSION).then((cache) => cache.put(event.request, copy));
        }
        return response;
      }).catch(() => caches.match("./index.html"));
    })
  );
});
