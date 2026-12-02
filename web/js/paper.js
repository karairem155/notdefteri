// Sayfa arka planı: uygulamayla gelen desen, kullanıcının şablon görseli ya da PDF sayfası.
import { store } from "./store.js";
import { koyuKagit } from "./gorunum.js";
import { ekranRenkTazele } from "./ink.js";

export const PAPER_COLOR = "#f2f0e6";
const INK = "rgba(120,124,135,0.55)";

/** Sayfa rengine göre desen çizgisi: açık kağıtta gri, koyu kağıtta açık. */
export function pageInk(color) {
  const hex = (color || PAPER_COLOR).replace("#", "");
  const full = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  const luma = (r * 299 + g * 587 + b * 114) / 1000;
  return luma < 130 ? "rgba(255,255,255,0.28)" : INK;
}

// ── Hazır şablon kitaplığı (2 Ara) ───────────────────────────────────────────
//
// Her şablon sayfa ölçüsüne göre basit parçalar üretir: { c: çizgi (kesik?) } { r: kutu } { o: nokta }
// { y: yazı } { izgara: nokta deseni }.
// Aynı liste ekranda SVG arka plan (yakınlaşınca keskin), anlık görüntü ve dışa aktarmada tuvalle çiziliyor;
// ikisi birebir aynı kalıyor.
const GUN_KISA = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
const GUN_UZUN = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
function sablonParcalari(paper, w, h) {
  const P = [];
  const cizgi = (x1, y1, x2, y2, k = 1, a = 1, kesik = null) => P.push({ c: [x1, y1, x2, y2], k, a, kesik });
  const kutu = (x, y, bw, bh, k = 1, a = 1, yaricap = 0) => P.push({ r: [x, y, bw, bh], k, a, yaricap });
  const nokta = (x, y, r = 1.4, a = 1) => P.push({ o: [x, y, r], a });
  const yazi = (x, y, t, boy = 11, a = 0.9, hiza = "start", kalin = false) => P.push({ y: [x, y, t], boy, a, hiza, kalin });
  const pay = Math.round(w * 0.06);
  if (paper === "narrow") {
    for (let y = 24; y <= h; y += 24) cizgi(0, y, w, y);
  } else if (paper === "cornell") {
    const ust = 96, sol = Math.round(w * 0.3), alt = h - Math.round(h * 0.2);
    yazi(pay, 40, "Konu", 10, 0.75); yazi(w * 0.62, 40, "Tarih", 10, 0.75);
    cizgi(pay, 52, w * 0.56, 52, 1, 0.8); cizgi(w * 0.7, 52, w - pay, 52, 1, 0.8);
    cizgi(0, ust, w, ust, 1.4);
    cizgi(sol, ust, sol, alt, 1.4);
    cizgi(0, alt, w, alt, 1.4);
    for (let y = ust + 32; y < alt; y += 32) cizgi(sol + 8, y, w, y, 1, 0.55);
    yazi(12, ust + 20, "Anahtar kelimeler, sorular", 9, 0.6);
    yazi(12, alt + 20, "Özet", 9, 0.6);
    for (let y = alt + 48; y < h - 12; y += 32) cizgi(12, y, w - 12, y, 1, 0.55);
  } else if (paper === "todo") {
    yazi(pay, 44, "Yapılacaklar", 16, 0.85, "start", true);
    cizgi(pay, 58, w - pay, 58, 1.2);
    for (let y = 96; y <= h - 24; y += 36) { kutu(pay, y - 18, 14, 14, 1.2, 0.85, 3); cizgi(pay + 26, y, w - pay, y, 1, 0.55); }
  } else if (paper === "weekly") {
    yazi(pay, 42, "Hafta", 15, 0.85, "start", true);
    cizgi(pay + 58, 46, w * 0.55, 46, 1, 0.7);
    const ust = 70, sutun = (w - pay * 2 - 12) / 2, satir = (h - ust - pay) / 4;
    for (let i = 0; i < 8; i++) {
      const x = pay + (i % 2) * (sutun + 12), y = ust + Math.floor(i / 2) * satir;
      kutu(x, y, sutun, satir - 10, 1, 0.7, 8);
      yazi(x + 10, y + 20, i < 7 ? GUN_UZUN[i] : "Notlar", 11, 0.8, "start", true);
      for (let yy = y + 40; yy < y + satir - 18; yy += 24) cizgi(x + 10, yy, x + sutun - 10, yy, 1, 0.35);
    }
  } else if (paper === "monthly") {
    yazi(pay, 42, "Ay", 15, 0.85, "start", true);
    cizgi(pay + 34, 46, w * 0.5, 46, 1, 0.7);
    const ust = 84, en = (w - pay * 2) / 7, boy = (h - ust - pay) / 6;
    GUN_KISA.forEach((g, i) => yazi(pay + en * i + en / 2, ust - 10, g, 10, 0.7, "middle", true));
    for (let i = 0; i <= 7; i++) cizgi(pay + en * i, ust, pay + en * i, ust + boy * 6, 1, 0.6);
    for (let j = 0; j <= 6; j++) cizgi(pay, ust + boy * j, w - pay, ust + boy * j, 1, 0.6);
  } else if (paper === "habit") {
    yazi(pay, 42, "Alışkanlık takibi", 15, 0.85, "start", true);
    const ust = 80, adEn = Math.round(w * 0.24), gunEn = (w - pay * 2 - adEn) / 31, satirBoy = 28;
    for (let d = 1; d <= 31; d++) yazi(pay + adEn + gunEn * (d - 0.5), ust - 8, String(d), 7, 0.6, "middle");
    const satirSay = Math.floor((h - ust - pay) / satirBoy);
    for (let j = 0; j <= satirSay; j++) cizgi(pay, ust + satirBoy * j, w - pay, ust + satirBoy * j, 1, j === 0 ? 0.8 : 0.45);
    cizgi(pay + adEn, ust, pay + adEn, ust + satirBoy * satirSay, 1, 0.8);
    for (let d = 1; d < 31; d++) cizgi(pay + adEn + gunEn * d, ust, pay + adEn + gunEn * d, ust + satirBoy * satirSay, 1, d % 7 === 0 ? 0.55 : 0.25);
  } else if (paper === "primary") {
    // İlkokul defteri: üst, orta (kesik) ve alt çizgi; harf boyu ve inen/çıkan harfler için.
    for (let y = 40; y + 48 <= h; y += 64) {
      cizgi(0, y, w, y, 1, 0.5);
      cizgi(0, y + 16, w, y + 16, 1, 0.45, [5, 5]);   // kesik orta çizgi: 5 dolu, 5 boş
      cizgi(0, y + 32, w, y + 32, 1.4, 0.8);
      cizgi(0, y + 48, w, y + 48, 1, 0.35);
    }
  } else if (paper === "music") {
    for (let y = 70; y + 32 <= h - 30; y += 72) for (let k = 0; k < 5; k++) cizgi(pay, y + k * 8, w - pay, y + k * 8, 1, 0.75);
  } else if (paper === "mm") {
    for (let x = 0; x <= w; x += 6) cizgi(x, 0, x, h, x % 30 === 0 ? 1 : 0.5, x % 30 === 0 ? 0.55 : 0.28);
    for (let y = 0; y <= h; y += 6) cizgi(0, y, w, y, y % 30 === 0 ? 1 : 0.5, y % 30 === 0 ? 0.55 : 0.28);
  } else if (paper === "iso") {
    // Tek tek nokta yerine desen: SVG'de <pattern>, tuvalde döngü (satır satır kayan üçgen ızgara).
    const a = 24;
    P.push({ izgara: { x0: 12, y0: 12, dx: a, dy: a * Math.sqrt(3) / 2, kaydir: a / 2, r: 1.4, w, h }, a: 1 });
  }
  return P;
}
export const KARMASIK_SABLONLAR = new Set(["narrow", "cornell", "todo", "weekly", "monthly", "habit", "primary", "music", "mm", "iso"]);

/**
 * Koyu kâğıtta mürekkep zaten soluk (beyaz %28): parçaların kendi opaklığıyla bir daha çarpılınca
 * milimetrik ince çizgiler kayboluyordu. Koyuda opaklık 0.5..1 aralığına sıkıştırılır (sıra korunur);
 * açık kâğıt değişmez.
 */
const opaklik = (a, koyu) => {
  const v = a == null ? 1 : a;
  return koyu ? 0.5 + 0.5 * v : v;
};

/** Aynı kalınlık/opaklık/kesikteki çizgiler tek yol olur (SVG'de tek <path>, tuvalde tek stroke). */
function cizgiGruplari(P) {
  const gruplar = new Map();
  for (const p of P) {
    if (!p.c) continue;
    const anahtar = `${p.k}|${p.a}|${p.kesik ? p.kesik.join(",") : ""}`;
    let g = gruplar.get(anahtar);
    if (!g) { g = { k: p.k, a: p.a, kesik: p.kesik, cizgiler: [] }; gruplar.set(anahtar, g); }
    g.cizgiler.push(p.c);
  }
  return [...gruplar.values()];
}

function izgaraTuvale(ctx, z) {
  ctx.beginPath();
  for (let j = 0, y = z.y0; y <= z.h; j++, y += z.dy) {
    for (let x = z.x0 + (j % 2) * z.kaydir; x <= z.w; x += z.dx) { ctx.moveTo(x + z.r, y); ctx.arc(x, y, z.r, 0, Math.PI * 2); }
  }
  ctx.fill();
}

function parcalariTuvale(ctx, P, ink, { enInce = 0, koyu = false } = {}) {
  ctx.save();
  ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineCap = "butt";
  for (const g of cizgiGruplari(P)) {
    ctx.globalAlpha = opaklik(g.a, koyu);
    ctx.lineWidth = Math.max(g.k, enInce);
    ctx.setLineDash(g.kesik || []);
    ctx.beginPath();
    for (const c of g.cizgiler) { ctx.moveTo(c[0], c[1]); ctx.lineTo(c[2], c[3]); }
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const p of P) {
    if (p.c) continue;
    ctx.globalAlpha = opaklik(p.a, koyu);
    if (p.r) { ctx.lineWidth = Math.max(p.k, enInce); ctx.beginPath(); if (p.yaricap && ctx.roundRect) ctx.roundRect(...p.r, p.yaricap); else ctx.rect(...p.r); ctx.stroke(); }
    else if (p.o) { ctx.beginPath(); ctx.arc(p.o[0], p.o[1], p.o[2], 0, Math.PI * 2); ctx.fill(); }
    else if (p.izgara) izgaraTuvale(ctx, p.izgara);
    else if (p.y) { ctx.font = `${p.kalin ? 600 : 400} ${p.boy}px -apple-system, "SF Pro Text", system-ui, sans-serif`; ctx.textAlign = p.hiza === "middle" ? "center" : "left"; ctx.fillText(p.y[2], p.y[0], p.y[1]); }
  }
  ctx.restore();
}

const svgOnbellek = new Map();
function parcalariSvg(P, w, h, ink, koyu) {
  const kac = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const n = (v) => String(Math.round(v * 100) / 100);
  const ic = [];
  for (const g of cizgiGruplari(P)) {
    let d = "";
    for (const [x1, y1, x2, y2] of g.cizgiler) {
      d += `M${n(x1)} ${n(y1)}` + (y1 === y2 ? `H${n(x2)}` : x1 === x2 ? `V${n(y2)}` : `L${n(x2)} ${n(y2)}`);
    }
    ic.push(`<path d="${d}" stroke-width="${g.k}" stroke-opacity="${n(opaklik(g.a, koyu))}"${g.kesik ? ` stroke-dasharray="${g.kesik.join(" ")}"` : ""}/>`);
  }
  for (const p of P) {
    if (p.c) continue;
    const a = n(opaklik(p.a, koyu));
    if (p.r) ic.push(`<rect x="${n(p.r[0])}" y="${n(p.r[1])}" width="${n(p.r[2])}" height="${n(p.r[3])}" rx="${p.yaricap || 0}" stroke-width="${p.k}" stroke-opacity="${a}"/>`);
    else if (p.o) ic.push(`<circle cx="${n(p.o[0])}" cy="${n(p.o[1])}" r="${p.o[2]}" fill="${ink}" stroke="none" fill-opacity="${a}"/>`);
    else if (p.izgara) {
      // Desen karosu iki satır yüksekliğinde; noktalar karonun içinde (kenarda bölünmesin diye çeyrek kaydırıldı).
      const z = p.izgara, ox = z.dx / 4, oy = z.dy / 2;
      ic.push(`<defs><pattern id="iz" patternUnits="userSpaceOnUse" x="${n(z.x0 - ox)}" y="${n(z.y0 - oy)}" width="${n(z.dx)}" height="${n(z.dy * 2)}">`
        + `<g fill="${ink}" stroke="none"><circle cx="${n(ox)}" cy="${n(oy)}" r="${z.r}"/><circle cx="${n(ox + z.kaydir)}" cy="${n(oy + z.dy)}" r="${z.r}"/></g></pattern></defs>`
        + `<rect x="${n(z.x0 - z.r)}" y="${n(z.y0 - z.r)}" width="${n(z.w - z.x0 + z.r)}" height="${n(z.h - z.y0 + z.r)}" fill="url(#iz)" stroke="none" fill-opacity="${a}"/>`);
    }
    else if (p.y) ic.push(`<text x="${n(p.y[0])}" y="${n(p.y[1])}" font-size="${p.boy}" font-weight="${p.kalin ? 600 : 400}" text-anchor="${p.hiza}" fill="${ink}" stroke="none" fill-opacity="${a}" font-family="-apple-system, system-ui, sans-serif">${kac(p.y[2])}</text>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" stroke="${ink}" fill="none" shape-rendering="geometricPrecision">${ic.join("")}</svg>`;
}

/** Şablon SVG'sinin bayt boyu (ölçüm/test için). */
export function sablonSvgBoyu(paper, w = 595, h = 842, color) {
  const ink = pageInk(color);
  return parcalariSvg(sablonParcalari(paper, w, h), w, h, ink, ink !== INK).length;
}

/**
 * Deseni verilen tuvale çizer (CSS piksel boyutu w×h, dpr ölçekli).
 * `secenek.onizleme`: küçük önizleme (Sayfa Ekle hücresi): şablon A4 genişliğinde (595) kurulup
 * küçültülür, ince çizgiler okunur kalsın diye kalınlaştırılır. Sayfa çiziminde (paintPaper) bu yok.
 */
export function drawPaper(canvas, paper, w, h, color, secenek = {}) {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = w + "px";
  canvas.style.height = h + "px";
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  paintPaper(ctx, paper, w, h, color, secenek);
}

/**
 * Deseni hazır bir bağlama çizer (anlık görüntü ve önizlemeler için). w×h sayfa birimi: şablonlar
 * ekrandaki paperCss SVG'siyle aynı ölçüde çizilir (A5, yatay, Letter dahil).
 */
export function paintPaper(ctx, paper, w, h, color, secenek = {}) {
  const ink = pageInk(color);
  ctx.fillStyle = color || PAPER_COLOR;
  ctx.fillRect(0, 0, w, h);
  // Ölçüler CSS karşılığıyla (paperCss) birebir: çizgi karonun dibinde ve
  // 1 birim kalın, nokta karonun ortasında. Aynı olmazsa sayfa çevrilirken
  // desen kayıyor ve kağıdın rengi değişmiş gibi görünüyor.
  ctx.fillStyle = ink;
  if (paper === "ruled") {
    for (let y = 32; y <= h; y += 32) ctx.fillRect(0, y - 1, w, 1);
  } else if (paper === "grid") {
    for (let x = 24; x <= w; x += 24) ctx.fillRect(x - 1, 0, 1, h);
    for (let y = 24; y <= h; y += 24) ctx.fillRect(0, y - 1, w, 1);
  } else if (KARMASIK_SABLONLAR.has(paper)) {
    const koyu = ink !== INK;
    if (secenek.onizleme) {
      // Küçük önizleme: şablon A4 genişliğinde kurulup orantıyla küçültülür (150 piksele sığsın);
      // ince çizgiler en az 0.8 piksel kalır, yoksa önizlemede kaybolur.
      const W = 595, H = Math.round(W * h / w), k = w / W;
      ctx.save(); ctx.scale(k, k);
      parcalariTuvale(ctx, sablonParcalari(paper, W, H), ink, { enInce: k < 1 ? 0.8 / k : 0, koyu });
      ctx.restore();
    } else {
      parcalariTuvale(ctx, sablonParcalari(paper, w, h), ink, { koyu });
    }
  } else if (paper === "dotted") {
    ctx.beginPath();
    for (let x = 12; x <= w; x += 24) {
      for (let y = 12; y <= h; y += 24) {
        ctx.moveTo(x + 1.6, y);
        ctx.arc(x, y, 1.6, 0, Math.PI * 2);
      }
    }
    ctx.fill();
  }
}

/**
 * Yerleşik desenin CSS karşılığı: çizgi/kare/nokta degradeyle çizilir.
 * Tuval yerine CSS kullanmak, yakınlaştırınca desenin bulanıklaşmasını önler.
 */
export function paperCss(paper, color, size) {
  const ink = pageInk(color);
  const bg = color || PAPER_COLOR;
  const w = (size && size.w) || 595;
  const h = (size && size.h) || 842;
  const yok = { backgroundColor: bg, backgroundImage: "none", backgroundPosition: "0 0", backgroundSize: "auto" };
  // Ölçüler yüzdeyle verilir: hem tam sayfada hem küçük önizlemede desen aynı oranda kalır.
  const yuzde = (deger, tam) => (deger / tam * 100);
  if (paper === "ruled") {
    const tile = yuzde(32, h);
    const cizgi = 100 - yuzde(1, 32) * 1;                       // çizgi karonun dibinde
    return { backgroundColor: bg, backgroundImage: `linear-gradient(180deg, transparent 0 ${cizgi.toFixed(2)}%, ${ink} ${cizgi.toFixed(2)}% 100%)`, backgroundPosition: "0 0", backgroundSize: `100% ${tile.toFixed(3)}%` };
  }
  if (paper === "grid") {
    const tileX = yuzde(24, w);
    const tileY = yuzde(24, h);
    const cizgiX = 100 - yuzde(1, 24);
    const cizgiY = 100 - yuzde(1, 24);
    return {
      backgroundColor: bg,
      backgroundImage: `linear-gradient(90deg, transparent 0 ${cizgiX.toFixed(2)}%, ${ink} ${cizgiX.toFixed(2)}% 100%), linear-gradient(180deg, transparent 0 ${cizgiY.toFixed(2)}%, ${ink} ${cizgiY.toFixed(2)}% 100%)`,
      backgroundPosition: "0 0",
      backgroundSize: `${tileX.toFixed(3)}% 100%, 100% ${tileY.toFixed(3)}%`
    };
  }
  if (paper === "dotted") {
    const tileX = yuzde(24, w);
    const tileY = yuzde(24, h);
    return {
      backgroundColor: bg,
      backgroundImage: `radial-gradient(circle at 50% 50%, ${ink} 0 9%, transparent 11%)`,
      backgroundPosition: "0 0",
      backgroundSize: `${tileX.toFixed(3)}% ${tileY.toFixed(3)}%`
    };
  }
  if (KARMASIK_SABLONLAR.has(paper)) {
    const anahtar = `${paper}|${w}|${h}|${ink}`;
    let url = svgOnbellek.get(anahtar);
    if (!url) {
      url = `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(parcalariSvg(sablonParcalari(paper, w, h), w, h, ink, ink !== INK))}")`;
      svgOnbellek.set(anahtar, url);
    }
    return { backgroundColor: bg, backgroundImage: url, backgroundPosition: "0 0", backgroundSize: "100% 100%" };
  }
  return yok;
}

/** Görsel URL'sini yükleyip verilen dikdörtgene "cover" oranında çizer. */
export function drawImageURL(ctx, url, x, y, w, h) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      const scale = Math.max(w / image.width, h / image.height);
      const dw = image.width * scale;
      const dh = image.height * scale;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
      ctx.restore();
      resolve(true);
    };
    image.onerror = () => resolve(false);
    image.src = url;
  });
}

let pdfjsPromise = null;
function pdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("../vendor/pdf.min.mjs").then((mod) => {
      mod.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdf.worker.min.mjs", import.meta.url).href;
      return mod;
    });
  }
  return pdfjsPromise;
}

const pdfDocs = new Map();

// ── PDF sayfa görüntüsü önbelleği ───────────────────────────────────────────
//
// Üç dert vardı: (1) aynı sayfa her istenen genişlik için baştan çiziliyordu —
// ekran 1400, çevirme dokusu 800×ölçek istediği için tek sayfa iki üç kez
// çiziliyor ve her biri yüzlerce milisaniye sürüyordu; (2) sonuç data URL
// olarak saklanıyordu, yani sayfa başına yarım megabaytlık metin JS yığınında
// kalıyordu; (3) önbellek hiç boşalmıyordu, defter uzadıkça bellek şişiyordu.
//
// Artık iki sabit boyut var (ekran ve küçük önizleme), sonuç blob olarak
// tutuluyor ve en eski kayıtlar atılırken adresleri geri veriliyor.
export const PDF_GENISLIK = 1200;     // ekranda ve çevirme dokusunda aynı
const PDF_KUCUK = 300;                // ızgara önizlemesi
const BUYUK_SINIR = 10;
const KUCUK_SINIR = 60;
const pdfImages = new Map();
const pdfThumbs = new Map();
const pdfBekleyen = new Map();

function onbellektenAl(harita, key) {
  const url = harita.get(key);
  if (!url) return null;
  harita.delete(key);           // en son kullanılan sona gitsin (LRU)
  harita.set(key, url);
  return url;
}

function onbellegeKoy(harita, key, url, sinir) {
  harita.set(key, url);
  while (harita.size > sinir) {
    const eski = harita.keys().next().value;
    URL.revokeObjectURL(harita.get(eski));
    harita.delete(eski);
  }
}

async function pdfDocument(assetId) {
  if (pdfDocs.has(assetId)) return pdfDocs.get(assetId);
  const blob = await store.assetBlob(assetId);
  if (!blob) return null;
  const lib = await pdfjs();
  const data = new Uint8Array(await blob.arrayBuffer());
  const doc = await lib.getDocument({ data }).promise;
  pdfDocs.set(assetId, doc);
  return doc;
}

/** PDF'in sayfa boyutlarını A4 genişliğine ölçekleyerek döndürür. */
export async function pdfPageSizes(assetId) {
  const doc = await pdfDocument(assetId);
  if (!doc) return [];
  const sizes = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const viewport = page.getViewport({ scale: 1 });
    const w = 595;
    const h = Math.max(100, Math.round(w * viewport.height / viewport.width));
    sizes.push({ w, h });
  }
  return sizes;
}

/** PDF sayfasını görsel adresine çevirir (önbellekli). */
export async function pdfPageImage(reference, pixelWidth) {
  const kucuk = pixelWidth <= 400;
  const genislik = kucuk ? PDF_KUCUK : PDF_GENISLIK;
  const harita = kucuk ? pdfThumbs : pdfImages;
  const sinir = kucuk ? KUCUK_SINIR : BUYUK_SINIR;
  const key = `${reference.asset}#${reference.index}@${genislik}`;
  const hazir = onbellektenAl(harita, key);
  if (hazir) return hazir;
  // Aynı sayfa aynı anda iki yerden istenebiliyor (ekran ve çevirme dokusu);
  // ikisi de çizmeye kalkarsa iş iki katına çıkıyor.
  if (pdfBekleyen.has(key)) return pdfBekleyen.get(key);
  const is = (async () => {
    const doc = await pdfDocument(reference.asset);
    if (!doc || reference.index + 1 > doc.numPages) return null;
    const page = await doc.getPage(reference.index + 1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: genislik / base.width });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // Ağır PDF'lerde çizim bazen hiç bitmiyor. Süre sınırı olmazsa bu sözü
    // bekleyen her şey (sayfa arka planı, çevirme dokusu, kapak animasyonu)
    // sonsuza kadar asılı kalıyor ve defterden çıkılamıyor.
    const gorev = page.render({ canvasContext: ctx, viewport });
    const bitti = await Promise.race([
      gorev.promise.then(() => true, () => false),
      new Promise((resolve) => setTimeout(() => resolve(false), 8000))
    ]);
    if (!bitti) {
      try { gorev.cancel(); } catch (_) { /* iptal edilemezse de bırakıyoruz */ }
      return null;
    }
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    onbellegeKoy(harita, key, url, sinir);
    return url;
  })().finally(() => pdfBekleyen.delete(key));
  pdfBekleyen.set(key, is);
  return is;
}

/**
 * Sayfa arka plan öğesini doldurur: PDF > kendi şablon > desen.
 * `el` bir div; içine canvas ya da img koyar. Boyut sayfanın kendi boyutudur.
 */
export async function renderBackground(el, page, { thumbnail = false } = {}) {
  el.replaceChildren();
  // Koyu sayfa (yalnız ekranda; küçük önizlemeler gerçek renkte): açık kâğıt koyu gösterilir,
  // PDF ve şablon görseli tersine çevrilir. Sınıf eşzamanlı konuyor: kardeş mürekkep tuvali
  // (.layer-ink) rengini buna bakarak eşliyor.
  const koyu = thumbnail ? null : koyuKagit(page);
  if (el.classList.contains("koyu-kagit") !== !!koyu) { el.classList.toggle("koyu-kagit", !!koyu); ekranRenkTazele(); }
  const bg = koyu || page.bg || PAPER_COLOR;
  el.style.background = bg;
  el.style.backgroundImage = "none";
  const { w, h } = page.size;
  if (page.pdf) {
    const url = await pdfPageImage(page.pdf, thumbnail ? 300 : PDF_GENISLIK);
    if (url) {
      el.style.background = koyu ? "#111" : "#fff";
      el.append(img(url, !!koyu));
      return;
    }
  }
  if (page.templateAsset) {
    const url = await store.assetURL(page.templateAsset);
    if (url) {
      el.append(img(url, !!koyu));
      return;
    }
  }
  // Yerleşik desen: tuval değil CSS. Yakınlaştırınca çizgiler keskin kalır.
  const css = paperCss(page.paper, koyu || page.bg, page.size);
  el.style.backgroundColor = css.backgroundColor;
  el.style.backgroundImage = css.backgroundImage;
  el.style.backgroundPosition = css.backgroundPosition;
  el.style.backgroundSize = css.backgroundSize;
  el.style.backgroundRepeat = "repeat";
}

function img(url, tersCevir = false) {
  const image = document.createElement("img");
  image.src = url;
  image.alt = "";
  image.draggable = false;
  image.style.cssText = "width:100%;height:100%;object-fit:cover;display:block;pointer-events:none" + (tersCevir ? ";filter:invert(0.9) hue-rotate(180deg)" : "");
  return image;
}

const pdfLines = new Map();

/**
 * PDF sayfasındaki metin satırlarını sayfa koordinatında verir: [{ x, y, w, h }].
 * Aynı satırdaki parçalar birleştirilir. Görsel PDF'lerde (taranmış) boş döner.
 */
export async function pdfTextLines(reference, pageSize) {
  const key = `${reference.asset}#${reference.index}`;
  if (pdfLines.has(key)) return pdfLines.get(key);
  const doc = await pdfDocument(reference.asset);
  if (!doc) return [];
  const page = await doc.getPage(reference.index + 1);
  const viewport = page.getViewport({ scale: pageSize.w / page.getViewport({ scale: 1 }).width });
  const content = await page.getTextContent();
  const items = [];
  for (const item of content.items) {
    if (!item.str || !item.str.trim() || !item.transform) continue;
    const [a, b, c, d, e, f] = item.transform;
    const fontHeight = Math.hypot(b, d) || Math.hypot(a, c) || 10;
    // pdf.js koordinatı alt-sol; viewport dönüşümüyle üst-sol'a çevir.
    const [x, yBaseline] = viewport.convertToViewportPoint(e, f);
    const scale = viewport.scale;
    const h = fontHeight * scale;
    const w = (item.width || 0) * scale;
    items.push({ x, y: yBaseline - h * 0.8, w, h, baseline: yBaseline });
  }
  // Aynı taban çizgisine yakın parçaları tek satırda birleştir.
  items.sort((p, q) => p.baseline - q.baseline || p.x - q.x);
  const lines = [];
  for (const it of items) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.baseline - it.baseline) < Math.max(2, it.h * 0.35)) {
      const right = Math.max(last.x + last.w, it.x + it.w);
      last.x = Math.min(last.x, it.x);
      last.w = right - last.x;
      last.h = Math.max(last.h, it.h);
      last.y = Math.min(last.y, it.y);
    } else {
      lines.push({ ...it });
    }
  }
  pdfLines.set(key, lines);
  return lines;
}

const pdfItemsCache = new Map();

/** PDF metin parçalarını tek tek verir (seçilebilir metin katmanı için): [{ x, y, w, h, str }]. */
export async function pdfTextItems(reference, pageSize) {
  const key = `${reference.asset}#${reference.index}`;
  if (pdfItemsCache.has(key)) return pdfItemsCache.get(key);
  const doc = await pdfDocument(reference.asset);
  if (!doc) return [];
  const page = await doc.getPage(reference.index + 1);
  const viewport = page.getViewport({ scale: pageSize.w / page.getViewport({ scale: 1 }).width });
  const content = await page.getTextContent();
  const items = [];
  for (const item of content.items) {
    if (!item.str || !item.transform) continue;
    const [a, b, c, d, e, f] = item.transform;
    const fontHeight = Math.hypot(b, d) || Math.hypot(a, c) || 10;
    const [x, yBaseline] = viewport.convertToViewportPoint(e, f);
    const scale = viewport.scale;
    const h = fontHeight * scale;
    items.push({ x, y: yBaseline - h * 0.8, w: (item.width || 0) * scale, h, str: item.str, eol: !!item.hasEOL });
  }
  pdfItemsCache.set(key, items);
  return items;
}

// ---------- defter içi arama ve içindekiler ----------

const pdfSayfaMetni = new Map();   // "asset#index" -> düz metin

/** PDF sayfasının düz metni (önbellekli). */
export async function pdfSayfaMetniAl(reference) {
  const key = `${reference.asset}#${reference.index}`;
  if (pdfSayfaMetni.has(key)) return pdfSayfaMetni.get(key);
  const doc = await pdfDocument(reference.asset);
  if (!doc) return "";
  const page = await doc.getPage(reference.index + 1);
  const content = await page.getTextContent();
  const metin = content.items.map((it) => (it.str || "") + (it.hasEOL ? "\n" : " ")).join("").replace(/[ \t]+/g, " ");
  pdfSayfaMetni.set(key, metin);
  return metin;
}

/**
 * PDF'in içindekiler (yer imi) ağacı, düzleştirilmiş: [{ baslik, derinlik, index }].
 * index: PDF sayfa sırası (0'dan); çözülemeyen hedefler atlanıyor.
 */
export async function pdfIcindekiler(assetId) {
  const doc = await pdfDocument(assetId);
  if (!doc) return [];
  const agac = await doc.getOutline().catch(() => null);
  if (!agac || !agac.length) return [];
  const liste = [];
  const gez = async (dugumler, derinlik) => {
    for (const d of dugumler) {
      const index = await hedefSirasi(doc, d.dest);
      if (index != null && d.title) liste.push({ baslik: d.title.trim(), derinlik, index });
      if (d.items && d.items.length && derinlik < 3) await gez(d.items, derinlik + 1);
    }
  };
  await gez(agac, 0);
  return liste;
}

/** PDF hedefi (ad ya da [sayfa, /XYZ ...] dizisi) → PDF sayfa sırası (0'dan); çözülemezse null. */
async function hedefSirasi(doc, dest) {
  if (dest == null) return null;
  try {
    const hedef = typeof dest === "string" ? await doc.getDestination(dest) : dest;
    if (!hedef || hedef[0] == null) return null;
    return typeof hedef[0] === "number" ? hedef[0] : await doc.getPageIndex(hedef[0]);
  } catch (_) { return null; }
}

// ---------- PDF içi bağlantılar ve form alanları (getAnnotations) ----------

const pdfNotlar = new Map();   // "asset#index@genişlik" -> { baglar, alanlar }

/**
 * PDF sayfasının bağlantıları ve form alanları, sayfa koordinatında (pdfTextItems ile aynı ölçek).
 * baglar:  [{ x, y, w, h, url }] dış adres, [{ ..., pdfSayfa }] PDF içi sayfa (0'dan), [{ ..., eylem }] NextPage vb.
 * alanlar: [{ x, y, w, h, ad, tur: "metin"|"kutu"|"secim"|"liste", deger, secenekler, cokSatir, salt, disa }]
 * Etsy planlayıcıları: sekmeler ve takvim günleri PDF içi (GoTo / adlı hedef) bağlantılar.
 */
export async function pdfNotlari(reference, pageSize) {
  const key = `${reference.asset}#${reference.index}@${Math.round(pageSize.w)}`;
  if (pdfNotlar.has(key)) return pdfNotlar.get(key);
  const sonuc = { baglar: [], alanlar: [] };
  const doc = await pdfDocument(reference.asset);
  if (!doc || reference.index + 1 > doc.numPages) return sonuc;
  const page = await doc.getPage(reference.index + 1);
  const viewport = page.getViewport({ scale: pageSize.w / page.getViewport({ scale: 1 }).width });
  const notlar = await page.getAnnotations({ intent: "display" }).catch(() => []);
  for (const a of notlar || []) {
    if (!a || !a.rect) continue;
    const [x1, y1, x2, y2] = viewport.convertToViewportRectangle(a.rect);
    const alan = { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) };
    if (alan.w < 2 || alan.h < 2) continue;
    if (a.subtype === "Link") {
      if (a.url || a.unsafeUrl) sonuc.baglar.push({ ...alan, url: String(a.url || a.unsafeUrl) });
      else if (a.dest != null) { const i = await hedefSirasi(doc, a.dest); if (i != null) sonuc.baglar.push({ ...alan, pdfSayfa: i }); }
      else if (a.action) sonuc.baglar.push({ ...alan, eylem: String(a.action) });
    } else if (a.subtype === "Widget" && a.fieldName && !a.hidden) {
      const tur = a.fieldType === "Tx" ? "metin"
        : a.fieldType === "Btn" && (a.checkBox || a.radioButton) ? "kutu"
        : a.fieldType === "Ch" ? (a.combo ? "secim" : "liste") : null;
      if (!tur) continue;
      sonuc.alanlar.push({ ...alan, ad: a.fieldName, tur, radyo: !!a.radioButton, disa: a.buttonValue || a.exportValue || null,
        deger: a.fieldValue == null ? "" : a.fieldValue,
        secenekler: Array.isArray(a.options) ? a.options.map((o) => String(o.displayValue != null ? o.displayValue : o.exportValue)) : [],
        cokSatir: !!a.multiLine, salt: !!a.readOnly, enFazla: a.maxLen || 0 });
    }
  }
  pdfNotlar.set(key, sonuc);
  return sonuc;
}
