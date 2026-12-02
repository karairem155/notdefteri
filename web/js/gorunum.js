// Görünüm (2 Ara): Açık / Koyu / Sistem ve "akıllı" koyu sayfa.
//
// Koyu görünümde arayüz iPad'in koyu hâline geçer (<html data-koyu>, renkler css/koyu.css'te).
// "Koyu sayfa" açıksa defterin açık kâğıtları ekranda koyu, koyu mürekkep (siyah, lacivert…)
// açık gösterilir; renkli mürekkep tonunu korur. Yalnız görüntü: veri değişmez, dışa aktarma,
// yazdırma ve sayfa önizlemeleri her zaman açık sayfa ve gerçek renklerle çıkar.
import { store } from "./store.js";
import { ekranRenkEslemesi } from "./ink.js";

const sistemSorgusu = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

/** Şu an koyu görünüm mü? ("sistem" seçiliyse iPad'in ayarına bakar.) */
export function koyuMu() {
  const g = store.settings.gorunum || "acik";
  return g === "koyu" || (g === "sistem" && !!(sistemSorgusu && sistemSorgusu.matches));
}

/** Koyu sayfa şu an etkin mi? (Koyu görünüm + "Koyu sayfa" seçeneği.) */
export function koyuSayfaEtkin() {
  return koyuMu() && !!store.settings.koyuSayfa;
}

// ── renk yardımcıları ───────────────────────────────────────────────────────

/** "#rgb", "#rrggbb", "#rrggbbaa", "rgb()/rgba()" → [r, g, b, a] (0-255, a 0-1); okunamazsa null. */
function renkOku(renk) {
  const s = String(renk || "").trim();
  let m = s.match(/^#([0-9a-f]{3,8})$/i);
  if (m) {
    let hex = m[1];
    if (hex.length === 3 || hex.length === 4) hex = hex.split("").map((c) => c + c).join("");
    if (hex.length !== 6 && hex.length !== 8) return null;
    const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
    return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16), a];
  }
  m = s.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/i);
  if (m) {
    let a = m[4] == null ? 1 : parseFloat(m[4]);
    if (m[4] && m[4].endsWith("%")) a /= 100;
    return [+m[1], +m[2], +m[3], a];
  }
  return null;
}

/** Göreli parlaklık (WCAG), 0-1. */
function parlaklik(r, g, b) {
  const k = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  return 0.2126 * k(r) + 0.7152 * k(g) + 0.0722 * k(b);
}

function hslden(h, s, l) {
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const ton = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return s === 0 ? [l * 255, l * 255, l * 255] : [ton(h + 1 / 3) * 255, ton(h) * 255, ton(h - 1 / 3) * 255];
}

function hsle(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const en = Math.max(r, g, b), ez = Math.min(r, g, b);
  const l = (en + ez) / 2;
  if (en === ez) return [0, 0, l];
  const d = en - ez;
  const s = l > 0.5 ? d / (2 - en - ez) : d / (en + ez);
  let h;
  if (en === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (en === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

const yaz = (r, g, b, a) => (a >= 1 ? `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})` : `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${+a.toFixed(3)})`);

const murekkepOnbellek = new Map();

/**
 * Koyu sayfada mürekkebin ekrandaki rengi. Koyu renkler (siyah, lacivert, koyu yeşil…)
 * açıklığı tersine çevrilerek açılır, tonu korunur; yeterince parlak renkler (kırmızı,
 * turuncu, fosforlu sarı…) olduğu gibi kalır. Koyu zeminde okunsun diye en az ~0,24 parlaklık.
 */
export function koyuMurekkep(renk) {
  if (!renk) return renk;
  const kayit = murekkepOnbellek.get(renk);
  if (kayit !== undefined) return kayit;
  const c = renkOku(renk);
  let sonuc = renk;
  if (c && parlaklik(c[0], c[1], c[2]) < 0.2) {
    const [h, s, l0] = hsle(c[0], c[1], c[2]);
    let l = 0.95 - 0.9 * l0;
    let rgb = hslden(h, s, l);
    for (let i = 0; i < 12 && parlaklik(...rgb) < 0.24 && l < 0.95; i++) { l = Math.min(0.95, l + 0.03); rgb = hslden(h, s, l); }
    sonuc = yaz(rgb[0], rgb[1], rgb[2], c[3]);
  }
  if (murekkepOnbellek.size > 400) murekkepOnbellek.clear();
  murekkepOnbellek.set(renk, sonuc);
  return sonuc;
}

/** Varsayılan kâğıdın koyu karşılığı (iPad koyu kartı). */
export const KOYU_KAGIT = "#1c1c1e";

/**
 * Sayfa koyu gösterilecekse ekrandaki kâğıt rengi, gösterilmeyecekse null.
 * Kullanıcının seçtiği koyu renk (page.bg) ezilmez: yalnız açık kâğıtlar koyulaşır;
 * renkli açık kâğıt (pembe, yeşil…) tonunu koruyarak koyulaşır.
 */
export function koyuKagit(page) {
  if (!koyuSayfaEtkin() || !page) return null;
  if (!page.bg) return KOYU_KAGIT;
  const c = renkOku(page.bg);
  if (!c) return KOYU_KAGIT;
  if (parlaklik(c[0], c[1], c[2]) < 0.3) return null;     // kullanıcı zaten koyu kâğıt seçmiş
  const [h, s, l] = hsle(c[0], c[1], c[2]);
  if (s < 0.3 || l > 0.93) return KOYU_KAGIT;             // beyaz, krem, açık gri
  const rgb = hslden(h, Math.min(s, 0.32), 0.14);
  return yaz(rgb[0], rgb[1], rgb[2], 1);
}

// ── uygulama ────────────────────────────────────────────────────────────────

let sonKoyuSayfa = null;

/** <html> özniteliklerini, tarayıcı rengini ve mürekkep eşlemesini günceller. Koyu sayfa değiştiyse true. */
export function gorunumUygula() {
  const kok = document.documentElement;
  const koyu = koyuMu();
  const koyuSayfa = koyu && !!store.settings.koyuSayfa;
  if (koyu) kok.dataset.koyu = ""; else delete kok.dataset.koyu;
  if (koyuSayfa) kok.dataset.koyuSayfa = ""; else delete kok.dataset.koyuSayfa;
  kok.style.colorScheme = koyu ? "dark" : "light";
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    if (!meta.dataset.acik) meta.dataset.acik = meta.content;
    meta.content = koyu ? "#000000" : meta.dataset.acik;
  }
  try { localStorage.setItem("notdefteri.gorunum", store.settings.gorunum || "acik"); } catch (_) { /* özel kip */ }
  const degisti = sonKoyuSayfa !== null && sonKoyuSayfa !== koyuSayfa;
  if (sonKoyuSayfa !== koyuSayfa) ekranRenkEslemesi(koyuSayfa ? koyuMurekkep : null, koyuSayfa ? (page) => !!koyuKagit(page) : null);
  sonKoyuSayfa = koyuSayfa;
  return degisti;
}

/** iPad'in açık/koyu ayarı değişince (yalnız "Sistem" seçiliyken etkili) çağrılır. */
export function sistemDegisince(fn) {
  if (!sistemSorgusu) return;
  const dinle = () => { if ((store.settings.gorunum || "acik") === "sistem") fn(); };
  if (sistemSorgusu.addEventListener) sistemSorgusu.addEventListener("change", dinle);
  else if (sistemSorgusu.addListener) sistemSorgusu.addListener(dinle);
}
