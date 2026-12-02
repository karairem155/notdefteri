// Giriş noktası: yönlendirme (#/, #/n/<defter>/p/<sayfa>, #/n/<defter>/pages, #/settings) ve başlangıç.
import { store } from "./store.js";
import { requestPersistentStorage } from "./db.js";
import { renderLibrary } from "./library.js";
import { toast } from "./ui.js";
import { koyuMu, gorunumUygula, sistemDegisince } from "./gorunum.js";

const app = document.getElementById("app");
let current = null;

// Defter ekranları ağır (çizim, sayfa çevirme, paneller): kütüphane açılırken
// beklenmesin diye ilk gerektiklerinde yükleniyorlar.
const editorYukle = () => import("./editor.js");
const sayfalarYukle = () => import("./pages.js");
const yanYanaYukle = () => import("./split.js");
const ayarlarYukle = () => import("./settings.js");
let rotaSirasi = 0;

export function navigate(hash) {
  if (location.hash === hash) route();
  else location.hash = hash;
}

async function route() {
  const sira = ++rotaSirasi;
  // "?p=..." gibi sorgu kısmı yol parçası değildir; ekranlar onu kendileri okur.
  const parts = (location.hash.slice(1).split("?")[0] || "/").split("/").filter(Boolean);
  let kur;
  if (parts[0] === "s" && parts[1] && parts[2] && store.notebook(parts[1]) && store.notebook(parts[2])) {
    // Yan yana iki defter: #/s/<defter>/<defter>
    const m = await yanYanaYukle();
    kur = () => m.renderSplit(app, parts[1], parts[2]);
  } else if (parts[0] === "n" && parts[1] && store.notebook(parts[1])) {
    if (parts[2] === "pages") { const m = await sayfalarYukle(); kur = () => m.renderPages(app, parts[1]); }
    else { const m = await editorYukle(); kur = () => m.renderEditor(app, parts[1], parts[2] === "p" ? parts[3] : null); }
  } else if (parts[0] === "settings") {
    const m = await ayarlarYukle();
    kur = () => m.renderSettings(app);
  } else {
    if (parts[0] === "n" || parts[0] === "s") { location.hash = "#/"; return; }
    kur = () => renderLibrary(app);
  }
  // Yükleme sürerken başka bir yere gidildiyse bu ekran artık geçersiz.
  if (sira !== rotaSirasi) return;
  if (current && current.destroy) current.destroy();
  current = null;
  app.replaceChildren();
  window.scrollTo(0, 0);
  current = kur();
}

window.addEventListener("hashchange", route);
window.addEventListener("pagehide", () => { store.flush(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) store.flush(); });
store.addEventListener("error", (e) => toast(e.detail));

/** Tarayıcıda mı (http/https), yoksa App Store kabuğunda (Capacitor) mı çalışıyoruz? */
function webde() {
  try { if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) return false; } catch (_) {}
  return location.protocol === "https:" || location.protocol === "http:";
}

/** Servis çalışanı takılı kalırsa uygulama eski sürümde donar; sürüm farklıysa bir kez temizleyip yenile. */
async function surumKontrol() {
  try {
    const metin = await (await fetch("./sw.js", { cache: "no-store" })).text();
    const eslesme = metin.match(/notdefteri-v\d+/);
    if (!eslesme) return;
    const yeni = eslesme[0];
    const anahtarlar = await caches.keys();
    const kurulu = anahtarlar.filter((k) => k.startsWith("notdefteri-v"));
    if (!kurulu.length || kurulu.includes(yeni)) return;
    if (sessionStorage.getItem("notdefteri.tazeleme") === yeni) return;
    sessionStorage.setItem("notdefteri.tazeleme", yeni);
    for (const kayit of await navigator.serviceWorker.getRegistrations()) await kayit.unregister();
    for (const anahtar of anahtarlar) await caches.delete(anahtar);
    await store.flush();
    location.reload();
  } catch (_) { /* çevrimdışı olabilir */ }
}

/**
 * Masa yüzeyi <html data-masa> ile CSS'te değişiyor. "logo" masası pudranın
 * üstüne kurulu (menüler, paneller aynı), yalnız zemin, çubuklar ve düğmeler
 * logodaki gibi: gül zemin üstünde dolgun lacivert. O yüzden data-logo ekleniyor.
 */
function masaYaz(masa) {
  const kok = document.documentElement;
  // "marka": nötr zemin + lacivert çubuklar (varsayılan). "gul": aynısı, gül zeminde. ("logo" eski adı.)
  // "beyaz" (19 Kas, kullanıcı seçimi C): zemin beyaz, rafta açık düğmeler, defterde lacivert çubuklar.
  const lacivertCubuk = masa === "marka" || masa === "gul" || masa === "logo" || masa === "beyaz";
  kok.dataset.masa = lacivertCubuk ? "pudra" : masa;
  if (lacivertCubuk) kok.dataset.logo = ""; else delete kok.dataset.logo;
  if (masa === "gul" || masa === "logo") kok.dataset.gul = ""; else delete kok.dataset.gul;
  if (masa === "beyaz") kok.dataset.beyaz = ""; else delete kok.dataset.beyaz;
}
function masaUygula() {
  const masa = store.settings.masa || "beyaz";
  // Koyu görünümde masa seçimi geçici olarak beyaz masanın (Apple A yönü) koyu hâline döner:
  // koyu renkler (css/koyu.css) o kurallar üstüne kurulu.
  masaYaz(koyuMu() ? "beyaz" : masa);
  cubukUygula();
  try { localStorage.setItem("notdefteri.masa", masa); } catch (_) {}
}

/**
 * Çubuk rengi: hazır dört renk ya da kullanıcının seçtiği herhangi bir renk.
 * Renkten mat-kabarık degrade üretiliyor; açık renkte yazılar ve simgeler laciverte dönüyor.
 */
const CUBUK_HAZIR = { lacivert: "#172a45", kagit: "#f7f1ee", grafit: "#2a2c32", gul: "#e8c6ce" };
function cubukUygula() {
  const kok = document.documentElement;
  const deger = store.settings.cubukRengi || "kagit";
  const hex = CUBUK_HAZIR[deger] || (/^#[0-9a-f]{6}$/i.test(deger) ? deger : CUBUK_HAZIR.lacivert);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const karis = (k, hedef) => `rgb(${[r, g, b].map((c) => Math.round(c + (hedef - c) * k)).join(",")})`;
  const parlaklik = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  kok.style.setProperty("--kil", `linear-gradient(180deg, ${karis(0.12, 255)}, ${hex} 52%, ${karis(0.16, 0)})`);
  // A yönü (19 Kas): defter ekranındaki çubuk ve kalem kutusu düz renk; "Kâğıt" seçilince
  // Apple'daki gibi yarı saydam buzlu cam (bkz. apple.css, data-cubuk-cam).
  kok.style.setProperty("--cubuk-duz", hex);
  if (parlaklik > 0.6) kok.dataset.cubukAcik = ""; else delete kok.dataset.cubukAcik;
  if (deger === "kagit") kok.dataset.cubukCam = ""; else delete kok.dataset.cubukCam;
}
// Veri yüklenene kadar yanlış renk parlamasın: son seçilen masa hemen gelsin (koyu görünüm index.html'de).
try { if (!("koyu" in document.documentElement.dataset)) masaYaz(localStorage.getItem("notdefteri.masa") || "beyaz"); } catch (_) {}
store.addEventListener("settings", (e) => {
  const key = e.detail && e.detail.key;
  if (!key || key === "masa" || key === "cubukRengi") masaUygula();
  if (!key || key === "gorunum" || key === "koyuSayfa") gorunumDegisti();
});

/** Görünüm (açık/koyu/sistem) ya da koyu sayfa değişti: renkler hemen; açık defter kâğıdı yeniden kurulur. */
function gorunumDegisti() {
  const sayfaDegisti = gorunumUygula();
  masaUygula();
  const parca = location.hash.slice(1).split("/").filter(Boolean)[0];
  if (sayfaDegisti && (parca === "n" || parca === "s")) route();
}
sistemDegisince(gorunumDegisti);

store.load().then(async () => {
  gorunumUygula();
  masaUygula();
  route();
  // Kütüphane göründükten sonra defter ekranı arka planda hazırlansın: ilk açılış beklemesin.
  setTimeout(() => { editorYukle().catch(() => {}); }, 1200);
  const persisted = await requestPersistentStorage();
  if (!persisted) console.info("Kalıcı depolama verilmedi; yedekleme önemli.");
  // App Store kabuğunda (Capacitor, capacitor:// şeması) dosyalar zaten uygulamanın içinde:
  // servis çalışanı ve sürüm kontrolü/önbellek temizliği gerekmez. Yalnız web'de (http/https) kur.
  if ("serviceWorker" in navigator && webde()) {
    // Yeni sürüm yayınlandığında: yeni çalışan kurulur, denetimi alınca sayfa bir kez yenilenir.
    let refreshing = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (refreshing || !navigator.serviceWorker.controller) return;
      refreshing = true;
      store.flush().finally(() => location.reload());
    });
    navigator.serviceWorker.register("./sw.js").then((registration) => {
      registration.addEventListener("updatefound", () => {
        const worker = registration.installing;
        if (!worker) return;
        worker.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) toast("Yeni sürüm yüklendi, yenileniyor…");
        });
      });
      registration.update().catch(() => {});
      surumKontrol();
    }).catch((error) => console.warn("Servis çalışanı kurulamadı", error));
  }
}).catch((error) => {
  app.replaceChildren();
  app.append(Object.assign(document.createElement("div"), { className: "empty", textContent: "Veri açılamadı: " + error.message }));
});
