// Sayfa arka planı: uygulamayla gelen desen, kullanıcının şablon görseli ya da PDF sayfası.
import { store } from "./store.js";
import { koyuKagit } from "./gorunum.js";
import { ekranRenkTazele } from "./ink.js";
import { planParcalari } from "./planlayici.js";
import { cizgiAyari, arkaAlan, kenarVar } from "./sayfaislem.js";

export const PAPER_COLOR = "#f2f0e6";
const INK = "rgba(120,124,135,0.55)";

function parlaklik(color) {
  const hex = (color || PAPER_COLOR).replace("#", "");
  const full = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return (r * 299 + g * 587 + b * 114) / 1000;
}

/** Sayfa rengine göre desen çizgisi: açık kağıtta gri, koyu kağıtta açık. */
export function pageInk(color) {
  return parlaklik(color) < 130 ? "rgba(255,255,255,0.28)" : INK;
}

/**
 * Şablonun mürekkebi: sayfanın çizgi rengi seçildiyse o renk, yoksa kâğıda göre gri/açık.
 * Koyu kâğıtta (koyu sayfa görünümü dahil) koyu bir çizgi rengi yarı yarıya beyaza açılır; yoksa kaybolur.
 */
function murekkep(color, cizgi) {
  const koyu = parlaklik(color) < 130;
  if (!cizgi || !cizgi.renk) return { ink: pageInk(color), koyu };
  if (koyu && parlaklik(cizgi.renk) < 130) {
    const n = parseInt(cizgi.renk.slice(1), 16);
    const ac = (v) => Math.round(v + (255 - v) * 0.5);
    return { ink: `rgb(${ac(n >> 16)},${ac((n >> 8) & 255)},${ac(n & 255)})`, koyu };
  }
  return { ink: cizgi.renk, koyu };
}

// ── Hazır şablon kitaplığı (2 Ara) ───────────────────────────────────────────
//
// Her şablon sayfa ölçüsüne göre basit parçalar üretir: { c: çizgi (kesik?) } { r: kutu } { o: nokta }
// { y: yazı } { izgara: nokta deseni }.
// Aynı liste ekranda SVG arka plan (yakınlaşınca keskin), anlık görüntü ve dışa aktarmada tuvalle çiziliyor;
// ikisi birebir aynı kalıyor.
const GUN_KISA = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
const GUN_UZUN = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
/**
 * Şablon parçaları. `ek.cizgi` sayfanın çizgi ayarı (aralık çarpanı burada, kalınlık ve renk
 * çizerken), `ek.plan` planlayıcı sayfasının tarihi. Çarpan 1 iken çizim eskisiyle birebir aynı.
 */
function sablonParcalari(paper, w, h, ek = {}) {
  const s = (ek.cizgi && ek.cizgi.aralik) || 1;
  if (paper === "plan") return planParcalari(ek.plan, w, h, s);
  const P = [];
  const cizgi = (x1, y1, x2, y2, k = 1, a = 1, kesik = null) => P.push({ c: [x1, y1, x2, y2], k, a, kesik });
  const kutu = (x, y, bw, bh, k = 1, a = 1, yaricap = 0) => P.push({ r: [x, y, bw, bh], k, a, yaricap });
  const nokta = (x, y, r = 1.4, a = 1) => P.push({ o: [x, y, r], a });
  const yazi = (x, y, t, boy = 11, a = 0.9, hiza = "start", kalin = false) => P.push({ y: [x, y, t], boy, a, hiza, kalin });
  const pay = Math.round(w * 0.06);
  if (paper === "ruled") {
    // Yalnız çizgi ayarı olan sayfada buradan (yoksa CSS degradesi): fillRect(0, y-1, w, 1) ile aynı yer.
    for (let y = 32 * s; y <= h; y += 32 * s) cizgi(0, y - 0.5, w, y - 0.5);
  } else if (paper === "grid") {
    for (let x = 24 * s; x <= w; x += 24 * s) cizgi(x - 0.5, 0, x - 0.5, h);
    for (let y = 24 * s; y <= h; y += 24 * s) cizgi(0, y - 0.5, w, y - 0.5);
  } else if (paper === "dotted") {
    P.push({ izgara: { x0: 12 * s, y0: 12 * s, dx: 24 * s, dy: 24 * s, kaydir: 0, r: 1.6, w, h }, a: 1 });
  } else if (paper === "narrow") {
    for (let y = 24 * s; y <= h; y += 24 * s) cizgi(0, y, w, y);
  } else if (paper === "cornell") {
    const ust = 96, sol = Math.round(w * 0.3), alt = h - Math.round(h * 0.2);
    yazi(pay, 40, "Konu", 10, 0.75); yazi(w * 0.62, 40, "Tarih", 10, 0.75);
    cizgi(pay, 52, w * 0.56, 52, 1, 0.8); cizgi(w * 0.7, 52, w - pay, 52, 1, 0.8);
    cizgi(0, ust, w, ust, 1.4);
    cizgi(sol, ust, sol, alt, 1.4);
    cizgi(0, alt, w, alt, 1.4);
    for (let y = ust + 32 * s; y < alt; y += 32 * s) cizgi(sol + 8, y, w, y, 1, 0.55);
    yazi(12, ust + 20, "Anahtar kelimeler, sorular", 9, 0.6);
    yazi(12, alt + 20, "Özet", 9, 0.6);
    for (let y = alt + 48; y < h - 12; y += 32 * s) cizgi(12, y, w - 12, y, 1, 0.55);
  } else if (paper === "todo") {
    yazi(pay, 44, "Yapılacaklar", 16, 0.85, "start", true);
    cizgi(pay, 58, w - pay, 58, 1.2);
    for (let y = 96; y <= h - 24; y += 36 * s) { kutu(pay, y - 18, 14, 14, 1.2, 0.85, 3); cizgi(pay + 26, y, w - pay, y, 1, 0.55); }
  } else if (paper === "weekly") {
    yazi(pay, 42, "Hafta", 15, 0.85, "start", true);
    cizgi(pay + 58, 46, w * 0.55, 46, 1, 0.7);
    const ust = 70, sutun = (w - pay * 2 - 12) / 2, satir = (h - ust - pay) / 4;
    for (let i = 0; i < 8; i++) {
      const x = pay + (i % 2) * (sutun + 12), y = ust + Math.floor(i / 2) * satir;
      kutu(x, y, sutun, satir - 10, 1, 0.7, 8);
      yazi(x + 10, y + 20, i < 7 ? GUN_UZUN[i] : "Notlar", 11, 0.8, "start", true);
      for (let yy = y + 40; yy < y + satir - 18; yy += 24 * s) cizgi(x + 10, yy, x + sutun - 10, yy, 1, 0.35);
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
    const ust = 80, adEn = Math.round(w * 0.24), gunEn = (w - pay * 2 - adEn) / 31, satirBoy = 28 * s;
    for (let d = 1; d <= 31; d++) yazi(pay + adEn + gunEn * (d - 0.5), ust - 8, String(d), 7, 0.6, "middle");
    const satirSay = Math.floor((h - ust - pay) / satirBoy);
    for (let j = 0; j <= satirSay; j++) cizgi(pay, ust + satirBoy * j, w - pay, ust + satirBoy * j, 1, j === 0 ? 0.8 : 0.45);
    cizgi(pay + adEn, ust, pay + adEn, ust + satirBoy * satirSay, 1, 0.8);
    for (let d = 1; d < 31; d++) cizgi(pay + adEn + gunEn * d, ust, pay + adEn + gunEn * d, ust + satirBoy * satirSay, 1, d % 7 === 0 ? 0.55 : 0.25);
  } else if (paper === "primary") {
    // İlkokul defteri: üst, orta (kesik) ve alt çizgi; harf boyu ve inen/çıkan harfler için.
    for (let y = 40; y + 48 * s <= h; y += 64 * s) {
      cizgi(0, y, w, y, 1, 0.5);
      cizgi(0, y + 16 * s, w, y + 16 * s, 1, 0.45, [5, 5]);   // kesik orta çizgi: 5 dolu, 5 boş
      cizgi(0, y + 32 * s, w, y + 32 * s, 1.4, 0.8);
      cizgi(0, y + 48 * s, w, y + 48 * s, 1, 0.35);
    }
  } else if (paper === "music") {
    for (let y = 70; y + 32 * s <= h - 30; y += 72 * s) for (let k = 0; k < 5; k++) cizgi(pay, y + k * 8 * s, w - pay, y + k * 8 * s, 1, 0.75);
  } else if (paper === "mm") {
    // Her 5. çizgi (1 cm) kalın; sayaçla (aralık çarpanı varken x % 30 tam bölünmüyor).
    for (let i = 0, x = 0; x <= w; i++, x = i * 6 * s) cizgi(x, 0, x, h, i % 5 === 0 ? 1 : 0.5, i % 5 === 0 ? 0.55 : 0.28);
    for (let i = 0, y = 0; y <= h; i++, y = i * 6 * s) cizgi(0, y, w, y, i % 5 === 0 ? 1 : 0.5, i % 5 === 0 ? 0.55 : 0.28);
  } else if (paper === "iso") {
    // Tek tek nokta yerine desen: SVG'de <pattern>, tuvalde döngü (satır satır kayan üçgen ızgara).
    const a = 24 * s;
    P.push({ izgara: { x0: 12, y0: 12, dx: a, dy: a * Math.sqrt(3) / 2, kaydir: a / 2, r: 1.4, w, h }, a: 1 });
  } else if (paper === "kanban") {
    // Üç sütun: başlık hapı + üst üste kart yuvaları (yapışkan not ya da el yazısı kart için).
    yazi(pay, 44, "Kanban", 16, 0.85, "start", true);
    yazi(w * 0.5, 44, "Proje", 10, 0.6); cizgi(w * 0.5 + 34, 46, w - pay, 46, 1, 0.6);
    const ust = 72, ara = 10, en = (w - pay * 2 - ara * 2) / 3;
    ["Yapılacak", "Yapılıyor", "Bitti"].forEach((ad, i) => {
      const x = pay + i * (en + ara);
      kutu(x, ust, en, 30, 1.2, 0.8, 15);
      yazi(x + en / 2, ust + 20, ad, 11, 0.85, "middle", true);
      kutu(x, ust + 40, en, h - pay - ust - 40, 1, 0.35, 10);
      const kart = 62 * s;
      for (let y = ust + 52; y + kart <= h - pay - 10; y += kart + 10) kutu(x + 8, y, en - 16, kart, 1, 0.3, 6);
    });
  } else if (paper === "gunluk") {
    // Günlük plan: solda saatler (07–22, yarım saat kesik), sağda öncelikler, yapılacaklar, notlar.
    yazi(pay, 44, "Günlük plan", 16, 0.85, "start", true);
    yazi(w * 0.56, 44, "Tarih", 10, 0.6); cizgi(w * 0.56 + 34, 46, w - pay, 46, 1, 0.6);
    const ust = 76, alt = h - pay, solEn = Math.round((w - pay * 2) * 0.55), saatEn = 40;
    const saatSay = 16, satir = (alt - ust) / saatSay;
    for (let i = 0; i <= saatSay; i++) {
      const y = ust + satir * i;
      cizgi(pay, y, pay + solEn, y, 1, i === 0 || i === saatSay ? 0.7 : 0.45);
      if (i < saatSay) {
        yazi(pay + 4, y + 14, String(7 + i).padStart(2, "0") + ":00", 9, 0.6);
        cizgi(pay + saatEn, y + satir / 2, pay + solEn, y + satir / 2, 1, 0.25, [3, 4]);
      }
    }
    cizgi(pay + saatEn, ust, pay + saatEn, alt, 1, 0.5);
    const sx = pay + solEn + 18, sEn = w - pay - sx;
    yazi(sx, ust + 12, "Öncelikler", 11, 0.8, "start", true);
    for (let i = 0; i < 3; i++) { const y = ust + 40 + i * 30; yazi(sx, y, String(i + 1), 11, 0.6, "start", true); cizgi(sx + 16, y + 2, sx + sEn, y + 2, 1, 0.5); }
    const yUst = ust + 150;
    yazi(sx, yUst, "Yapılacaklar", 11, 0.8, "start", true);
    const yAlt = yUst + (alt - yUst) * 0.55;
    for (let y = yUst + 30; y < yAlt; y += 28 * s) { kutu(sx, y - 12, 11, 11, 1, 0.75, 2); cizgi(sx + 18, y, sx + sEn, y, 1, 0.45); }
    yazi(sx, yAlt + 16, "Notlar", 11, 0.8, "start", true);
    for (let y = yAlt + 44; y < alt; y += 24 * s) cizgi(sx, y, sx + sEn, y, 1, 0.4);
  } else if (paper === "toplanti") {
    // Toplantı notu: künye satırları, gündem, notlar, aksiyon tablosu (kim / ne zaman).
    yazi(pay, 44, "Toplantı notu", 16, 0.85, "start", true);
    const alanlar = [["Konu", pay, 76, w * 0.62], ["Tarih", w * 0.66, 76, w - pay], ["Katılımcılar", pay, 104, w - pay]];
    for (const [ad, x, y, x2] of alanlar) { yazi(x, y, ad, 10, 0.6); cizgi(x + (ad.length > 6 ? 72 : 38), y + 2, x2, y + 2, 1, 0.55); }
    let y = 136;
    yazi(pay, y + 14, "Gündem", 11, 0.8, "start", true);
    for (let i = 0; i < 4; i++) { const yy = y + 40 + i * 26; nokta(pay + 4, yy - 4, 2, 0.7); cizgi(pay + 14, yy, w - pay, yy, 1, 0.4); }
    y += 40 + 4 * 26 + 10;
    const aksiyonUst = h - pay - Math.round(h * 0.24);
    yazi(pay, y + 14, "Notlar", 11, 0.8, "start", true);
    for (let yy = y + 40; yy < aksiyonUst - 12; yy += 26 * s) cizgi(pay, yy, w - pay, yy, 1, 0.4);
    yazi(pay, aksiyonUst + 14, "Kararlar ve aksiyonlar", 11, 0.8, "start", true);
    const kimX = w - pay - 150, neZamanX = w - pay - 70;
    yazi(kimX + 6, aksiyonUst + 14, "Kim", 9, 0.55); yazi(neZamanX + 6, aksiyonUst + 14, "Ne zaman", 9, 0.55);
    cizgi(pay, aksiyonUst + 22, w - pay, aksiyonUst + 22, 1, 0.7);
    let son = aksiyonUst + 22;
    for (let yy = aksiyonUst + 22 + 26 * s; yy <= h - pay; yy += 26 * s) { kutu(pay, yy - 17, 11, 11, 1, 0.75, 2); cizgi(pay + 18, yy, w - pay, yy, 1, 0.4); son = yy; }
    cizgi(kimX, aksiyonUst + 22, kimX, son, 1, 0.4); cizgi(neZamanX, aksiyonUst + 22, neZamanX, son, 1, 0.4);
  } else if (paper === "storyboard") {
    // Altı kare (16:9), altında sahne açıklaması için iki çizgi.
    yazi(pay, 44, "Storyboard", 16, 0.85, "start", true);
    yazi(w * 0.5, 44, "Proje", 10, 0.6); cizgi(w * 0.5 + 34, 46, w - pay, 46, 1, 0.6);
    const ust = 70, ara = 16, en = (w - pay * 2 - ara) / 2, blok = (h - ust - pay) / 3;
    const kareBoy = Math.min(en * 9 / 16, blok - 64);
    for (let i = 0; i < 6; i++) {
      const x = pay + (i % 2) * (en + ara), y = ust + Math.floor(i / 2) * blok;
      kutu(x, y, en, kareBoy, 1.2, 0.75, 4);
      yazi(x, y + kareBoy + 16, `Sahne ${i + 1}`, 9, 0.6, "start", true);
      for (let yy = y + kareBoy + 36; yy < y + blok - 6; yy += 22 * s) cizgi(x, yy, x + en, yy, 1, 0.4);
    }
  } else if (paper === "harcama") {
    // Harcama tablosu: Tarih | Açıklama | Kategori | Tutar, en altta toplam.
    yazi(pay, 44, "Harcamalar", 16, 0.85, "start", true);
    yazi(w * 0.56, 44, "Ay", 10, 0.6); cizgi(w * 0.56 + 22, 46, w - pay, 46, 1, 0.6);
    const ust = 70, sag = w - pay, satir = 28 * s;
    const sutunlar = [pay, pay + 62, sag - 210, sag - 90, sag];
    const basliklar = ["Tarih", "Açıklama", "Kategori", "Tutar"];
    basliklar.forEach((b, i) => yazi(sutunlar[i] + 6, ust + 19, b, 10, 0.8, "start", true));
    cizgi(pay, ust, sag, ust, 1.2, 0.8);
    cizgi(pay, ust + 28, sag, ust + 28, 1.2, 0.8);
    const toplamY = h - pay - 30;
    let y = ust + 28;
    for (; y + satir <= toplamY; y += satir) cizgi(pay, y + satir, sag, y + satir, 1, 0.35);
    cizgi(pay, toplamY, sag, toplamY, 1.2, 0.8);
    cizgi(pay, toplamY + 30, sag, toplamY + 30, 1.2, 0.8);
    yazi(sutunlar[3] - 8, toplamY + 20, "Toplam", 10, 0.8, "end", true);
    for (const x of sutunlar) cizgi(x, ust, x, x === sutunlar[3] || x === pay || x === sag ? toplamY + 30 : toplamY, 1, 0.5);
  }
  return P;
}
export const KARMASIK_SABLONLAR = new Set(["narrow", "cornell", "todo", "weekly", "monthly", "habit", "primary", "music", "mm", "iso",
  "kanban", "gunluk", "toplanti", "storyboard", "harcama", "plan"]);
/** CSS degradesiyle çizilen üç temel desen: çizgi ayarı varsa onlar da parçalardan çizilir. */
const BASIT_SABLONLAR = new Set(["ruled", "grid", "dotted"]);
const parcali = (paper, cizgi) => KARMASIK_SABLONLAR.has(paper) || (!!cizgi && BASIT_SABLONLAR.has(paper));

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

function izgaraTuvale(ctx, z, kal = 1) {
  const r = z.r * kal;
  ctx.beginPath();
  for (let j = 0, y = z.y0; y <= z.h; j++, y += z.dy) {
    for (let x = z.x0 + (j % 2) * z.kaydir; x <= z.w; x += z.dx) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); }
  }
  ctx.fill();
}

/** Parçaları tuvale çizer. `kal`: sayfanın çizgi kalınlığı çarpanı (çizgi, kutu ve noktalara; yazıya değil). */
function parcalariTuvale(ctx, P, ink, { enInce = 0, koyu = false, kal = 1 } = {}) {
  ctx.save();
  ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineCap = "butt";
  for (const g of cizgiGruplari(P)) {
    ctx.globalAlpha = opaklik(g.a, koyu);
    ctx.lineWidth = Math.max(g.k * kal, enInce);
    ctx.setLineDash(g.kesik || []);
    ctx.beginPath();
    for (const c of g.cizgiler) { ctx.moveTo(c[0], c[1]); ctx.lineTo(c[2], c[3]); }
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const p of P) {
    if (p.c) continue;
    ctx.globalAlpha = opaklik(p.a, koyu);
    if (p.r) { ctx.lineWidth = Math.max(p.k * kal, enInce); ctx.beginPath(); if (p.yaricap && ctx.roundRect) ctx.roundRect(...p.r, p.yaricap); else ctx.rect(...p.r); ctx.stroke(); }
    else if (p.o) { ctx.beginPath(); ctx.arc(p.o[0], p.o[1], p.o[2] * kal, 0, Math.PI * 2); ctx.fill(); }
    else if (p.izgara) izgaraTuvale(ctx, p.izgara, kal);
    else if (p.y) { ctx.font = `${p.kalin ? 600 : 400} ${p.boy}px -apple-system, "SF Pro Text", system-ui, sans-serif`; ctx.textAlign = p.hiza === "middle" ? "center" : p.hiza === "end" ? "right" : "left"; ctx.fillText(p.y[2], p.y[0], p.y[1]); }
  }
  ctx.restore();
}

const svgOnbellek = new Map();
const SVG_ONBELLEK_SINIR = 160;   // planlayıcıda her sayfa ayrı çizim: bellek sınırsız büyümesin
function parcalariSvg(P, w, h, ink, koyu, kal = 1) {
  const kac = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const n = (v) => String(Math.round(v * 100) / 100);
  const ic = [];
  for (const g of cizgiGruplari(P)) {
    let d = "";
    for (const [x1, y1, x2, y2] of g.cizgiler) {
      d += `M${n(x1)} ${n(y1)}` + (y1 === y2 ? `H${n(x2)}` : x1 === x2 ? `V${n(y2)}` : `L${n(x2)} ${n(y2)}`);
    }
    ic.push(`<path d="${d}" stroke-width="${n(g.k * kal)}" stroke-opacity="${n(opaklik(g.a, koyu))}"${g.kesik ? ` stroke-dasharray="${g.kesik.join(" ")}"` : ""}/>`);
  }
  for (const p of P) {
    if (p.c) continue;
    const a = n(opaklik(p.a, koyu));
    if (p.r) ic.push(`<rect x="${n(p.r[0])}" y="${n(p.r[1])}" width="${n(p.r[2])}" height="${n(p.r[3])}" rx="${p.yaricap || 0}" stroke-width="${n(p.k * kal)}" stroke-opacity="${a}"/>`);
    else if (p.o) ic.push(`<circle cx="${n(p.o[0])}" cy="${n(p.o[1])}" r="${n(p.o[2] * kal)}" fill="${ink}" stroke="none" fill-opacity="${a}"/>`);
    else if (p.izgara) {
      // Desen karosu iki satır yüksekliğinde; noktalar karonun içinde (kenarda bölünmesin diye çeyrek kaydırıldı).
      const z = p.izgara, ox = z.dx / 4, oy = z.dy / 2, r = n(z.r * kal);
      ic.push(`<defs><pattern id="iz" patternUnits="userSpaceOnUse" x="${n(z.x0 - ox)}" y="${n(z.y0 - oy)}" width="${n(z.dx)}" height="${n(z.dy * 2)}">`
        + `<g fill="${ink}" stroke="none"><circle cx="${n(ox)}" cy="${n(oy)}" r="${r}"/><circle cx="${n(ox + z.kaydir)}" cy="${n(oy + z.dy)}" r="${r}"/></g></pattern></defs>`
        + `<rect x="${n(z.x0 - z.r * kal)}" y="${n(z.y0 - z.r * kal)}" width="${n(z.w - z.x0 + z.r * kal)}" height="${n(z.h - z.y0 + z.r * kal)}" fill="url(#iz)" stroke="none" fill-opacity="${a}"/>`);
    }
    else if (p.y) ic.push(`<text x="${n(p.y[0])}" y="${n(p.y[1])}" font-size="${p.boy}" font-weight="${p.kalin ? 600 : 400}" text-anchor="${p.hiza}" fill="${ink}" stroke="none" fill-opacity="${a}" font-family="-apple-system, system-ui, sans-serif">${kac(p.y[2])}</text>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" stroke="${ink}" fill="none" shape-rendering="geometricPrecision">${ic.join("")}</svg>`;
}

/** Şablon SVG'sinin bayt boyu (ölçüm/test için). */
export function sablonSvgBoyu(paper, w = 595, h = 842, color, ek = {}) {
  const cizgi = cizgiAyari(ek.cizgi);
  const { ink, koyu } = murekkep(color, cizgi);
  return parcalariSvg(sablonParcalari(paper, w, h, { cizgi, plan: ek.plan }), w, h, ink, koyu, cizgi ? cizgi.kalinlik : 1).length;
}

/** Şablonun parçaları (test ve ölçüm için: ekrandaki SVG ve tuval bu listeden çiziliyor). */
export function sablonParcaListesi(paper, w = 595, h = 842, ek = {}) {
  return sablonParcalari(paper, w, h, { cizgi: cizgiAyari(ek.cizgi), plan: ek.plan });
}

/** Sayfanın şablon seçenekleri (çizgi ayarı + planlayıcı tarihi): paintPaper / paperCss'e verilir. */
export function sayfaSablonEki(page) {
  return { cizgi: page.cizgi || null, plan: page.plan || null };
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
  const cizgi = cizgiAyari(secenek.cizgi);
  const { ink, koyu } = murekkep(color, cizgi);
  ctx.fillStyle = color || PAPER_COLOR;
  ctx.fillRect(0, 0, w, h);
  // Ölçüler CSS karşılığıyla (paperCss) birebir: çizgi karonun dibinde ve
  // 1 birim kalın, nokta karonun ortasında. Aynı olmazsa sayfa çevrilirken
  // desen kayıyor ve kağıdın rengi değişmiş gibi görünüyor.
  ctx.fillStyle = ink;
  if (parcali(paper, cizgi)) {
    // Ekrandaki SVG (paperCss) ile aynı parça listesi: dışa aktarma, önizleme ve ekran birebir.
    const ek = { cizgi, plan: secenek.plan };
    const kal = cizgi ? cizgi.kalinlik : 1;
    if (secenek.onizleme) {
      // Küçük önizleme: şablon A4 genişliğinde kurulup orantıyla küçültülür (150 piksele sığsın);
      // ince çizgiler en az 0.8 piksel kalır, yoksa önizlemede kaybolur.
      const W = 595, H = Math.round(W * h / w), k = w / W;
      ctx.save(); ctx.scale(k, k);
      parcalariTuvale(ctx, sablonParcalari(paper, W, H, ek), ink, { enInce: k < 1 ? 0.8 / k : 0, koyu, kal });
      ctx.restore();
    } else {
      parcalariTuvale(ctx, sablonParcalari(paper, w, h, ek), ink, { koyu, kal });
    }
  } else if (paper === "ruled") {
    for (let y = 32; y <= h; y += 32) ctx.fillRect(0, y - 1, w, 1);
  } else if (paper === "grid") {
    for (let x = 24; x <= w; x += 24) ctx.fillRect(x - 1, 0, 1, h);
    for (let y = 24; y <= h; y += 24) ctx.fillRect(0, y - 1, w, 1);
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
export function paperCss(paper, color, size, ek = {}) {
  const cizgi = cizgiAyari(ek && ek.cizgi);
  const bg = color || PAPER_COLOR;
  const w = (size && size.w) || 595;
  const h = (size && size.h) || 842;
  if (parcali(paper, cizgi)) {
    const { ink, koyu } = murekkep(color, cizgi);
    const plan = (ek && ek.plan) || null;
    const anahtar = `${paper}|${w}|${h}|${ink}|${cizgi ? JSON.stringify(cizgi) : ""}|${plan ? JSON.stringify(plan) : ""}`;
    let url = svgOnbellek.get(anahtar);
    if (url) { svgOnbellek.delete(anahtar); svgOnbellek.set(anahtar, url); }
    else {
      url = `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(parcalariSvg(sablonParcalari(paper, w, h, { cizgi, plan }), w, h, ink, koyu, cizgi ? cizgi.kalinlik : 1))}")`;
      svgOnbellek.set(anahtar, url);
      while (svgOnbellek.size > SVG_ONBELLEK_SINIR) svgOnbellek.delete(svgOnbellek.keys().next().value);
    }
    return { backgroundColor: bg, backgroundImage: url, backgroundPosition: "0 0", backgroundSize: "100% 100%" };
  }
  const ink = pageInk(color);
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

/**
 * PDF sayfasını görsel adresine çevirir (önbellekli).
 * Form değerleri sayfaya yazı nesnesi olarak aktarılmışsa (reference.formAktarildi, editör ilk açılışta
 * yapar) arka plan form alanları OLMADAN çizilir (pdf.js ENABLE_FORMS: yalnız form alanları atlanır;
 * vurgu, not, damga gibi öteki açıklamalar yine basılır). Yoksa PDF'teki değer arka planda kalıp
 * değiştirilen değerin altında görünüyor, basılı onay kutusu da kaldırılamıyordu. Ekran, önizleme ve
 * dışa aktarma (pagerender.js) hepsi buradan geçiyor: üçü aynı görünür.
 */
export async function pdfPageImage(reference, pixelWidth) {
  const kucuk = pixelWidth <= 400;
  const genislik = kucuk ? PDF_KUCUK : PDF_GENISLIK;
  const harita = kucuk ? pdfThumbs : pdfImages;
  const sinir = kucuk ? KUCUK_SINIR : BUYUK_SINIR;
  const formsuz = !!reference.formAktarildi;
  const key = `${reference.asset}#${reference.index}@${genislik}` + (formsuz ? ":formsuz" : "");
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
    const secenek = { canvasContext: ctx, viewport };
    if (formsuz) secenek.annotationMode = (await pdfjs()).AnnotationMode.ENABLE_FORMS;
    const gorev = page.render(secenek);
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
  // Yerleşik desen: tuval değil CSS. Yakınlaştırınca çizgiler keskin kalır.
  const desen = () => {
    const css = paperCss(page.paper, koyu || page.bg, page.size, sayfaSablonEki(page));
    el.style.backgroundColor = css.backgroundColor;
    el.style.backgroundImage = css.backgroundImage;
    el.style.backgroundPosition = css.backgroundPosition;
    el.style.backgroundSize = css.backgroundSize;
    el.style.backgroundRepeat = "repeat";
  };
  // Kenar boşluğu (3.8): PDF / şablon görseli kendi kutusunda, çevresi sayfanın deseni (not alanı).
  const kenarli = kenarVar(page);
  const yerlestir = (image) => {
    if (!kenarli) return image;
    const a = arkaAlan(page), { w, h } = page.size;
    if (getComputedStyle(el).position === "static") el.style.position = "relative";
    Object.assign(image.style, { position: "absolute", left: (a.x / w * 100) + "%", top: (a.y / h * 100) + "%", width: (a.w / w * 100) + "%", height: (a.h / h * 100) + "%" });
    return image;
  };
  if (page.pdf) {
    const url = await pdfPageImage(page.pdf, thumbnail ? 300 : PDF_GENISLIK);
    if (url) {
      if (kenarli) desen();
      else el.style.background = koyu ? "#111" : "#fff";
      el.append(yerlestir(img(url, !!koyu)));
      return;
    }
  }
  if (page.templateAsset) {
    const url = await store.assetURL(page.templateAsset);
    if (url) {
      if (kenarli) desen();
      el.append(yerlestir(img(url, !!koyu)));
      return;
    }
  }
  desen();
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
/**
 * PDF'in sayfadaki kutusu: kenar boşluğu eklenmişse (3.8) reference.alan, yoksa bütün sayfa.
 * Metin satırları ve seçilebilir metin bu kutuya göre ölçeklenip kaydırılıyor.
 */
function pdfKutusu(reference, pageSize) {
  const a = reference.alan;
  return a && a.w > 0 ? { x: a.x || 0, y: a.y || 0, w: a.w } : { x: 0, y: 0, w: pageSize.w };
}
const pdfAnahtar = (reference, pageSize) => {
  const k = pdfKutusu(reference, pageSize);
  return `${reference.asset}#${reference.index}` + (k.x || k.y || reference.alan ? `@${k.x},${k.y},${k.w}` : "");
};

export async function pdfTextLines(reference, pageSize) {
  const key = pdfAnahtar(reference, pageSize);
  if (pdfLines.has(key)) return pdfLines.get(key);
  const doc = await pdfDocument(reference.asset);
  if (!doc) return [];
  const page = await doc.getPage(reference.index + 1);
  const kutu = pdfKutusu(reference, pageSize);
  const viewport = page.getViewport({ scale: kutu.w / page.getViewport({ scale: 1 }).width });
  const content = await page.getTextContent();
  const items = [];
  for (const item of content.items) {
    if (!item.str || !item.str.trim() || !item.transform) continue;
    const [a, b, c, d, e, f] = item.transform;
    const fontHeight = Math.hypot(b, d) || Math.hypot(a, c) || 10;
    // pdf.js koordinatı alt-sol; viewport dönüşümüyle üst-sol'a çevir.
    let [x, yBaseline] = viewport.convertToViewportPoint(e, f);
    x += kutu.x; yBaseline += kutu.y;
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
  const key = pdfAnahtar(reference, pageSize);
  if (pdfItemsCache.has(key)) return pdfItemsCache.get(key);
  const doc = await pdfDocument(reference.asset);
  if (!doc) return [];
  const page = await doc.getPage(reference.index + 1);
  const kutu = pdfKutusu(reference, pageSize);
  const viewport = page.getViewport({ scale: kutu.w / page.getViewport({ scale: 1 }).width });
  const content = await page.getTextContent();
  const items = [];
  for (const item of content.items) {
    if (!item.str || !item.transform) continue;
    const [a, b, c, d, e, f] = item.transform;
    const fontHeight = Math.hypot(b, d) || Math.hypot(a, c) || 10;
    let [x, yBaseline] = viewport.convertToViewportPoint(e, f);
    x += kutu.x; yBaseline += kutu.y;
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

// Adlı hedef → sayfa sırası, belge başına: Etsy planlayıcısında bir sayfada yüzlerce gün bağlantısı aynı
// birkaç ada gidiyor, her biri için işçiye gidip gelmek sayfa açılışını yavaşlatıyordu.
const adliHedefler = new WeakMap();   // doc -> Map(ad -> Promise<sıra | null>)

/** PDF hedefi (ad ya da [sayfa, /XYZ ...] dizisi) → PDF sayfa sırası (0'dan); çözülemezse null. */
async function hedefSirasi(doc, dest) {
  if (dest == null) return null;
  if (typeof dest === "string") {
    let harita = adliHedefler.get(doc);
    if (!harita) adliHedefler.set(doc, (harita = new Map()));
    if (!harita.has(dest)) harita.set(dest, doc.getDestination(dest).then((h) => diziSirasi(doc, h), () => null));
    return harita.get(dest);
  }
  return diziSirasi(doc, dest);
}
async function diziSirasi(doc, hedef) {
  try {
    if (!hedef || hedef[0] == null) return null;
    return typeof hedef[0] === "number" ? hedef[0] : await doc.getPageIndex(hedef[0]);
  } catch (_) { return null; }
}

// ---------- PDF içi bağlantılar ve form alanları (getAnnotations) ----------

const pdfNotlar = new Map();   // pdfAnahtar -> Promise<{ baglar, alanlar }>

/**
 * PDF sayfasının bağlantıları ve form alanları, sayfa koordinatında (pdfTextItems ile aynı ölçek ve
 * kenar boşluğu kayması: PDF kutusu reference.alan).
 * Süren istek de önbellekte: aynı yığın için bağlantılar ve form alanları ayrı ayrı sorunca tek
 * getAnnotations çağrısı yapılır.
 * baglar:  [{ x, y, w, h, url }] dış adres, [{ ..., pdfSayfa }] PDF içi sayfa (0'dan), [{ ..., eylem }] NextPage vb.
 * alanlar: [{ x, y, w, h, ad, tur: "metin"|"kutu"|"secim"|"liste", deger, secenekler, cokSatir, salt, disa }]
 * Etsy planlayıcıları: sekmeler ve takvim günleri PDF içi (GoTo / adlı hedef) bağlantılar.
 */
export function pdfNotlari(reference, pageSize) {
  const key = pdfAnahtar(reference, pageSize);
  if (pdfNotlar.has(key)) return pdfNotlar.get(key);
  const is = pdfNotlariOku(reference, pageSize);
  pdfNotlar.set(key, is);
  // Hata önbellekte kalmasın (belge o an açılamadıysa sonraki istek yeniden denesin).
  is.catch(() => { if (pdfNotlar.get(key) === is) pdfNotlar.delete(key); });
  return is;
}

async function pdfNotlariOku(reference, pageSize) {
  const sonuc = { baglar: [], alanlar: [] };
  const doc = await pdfDocument(reference.asset);
  if (!doc || reference.index + 1 > doc.numPages) return sonuc;
  const page = await doc.getPage(reference.index + 1);
  const kutu = pdfKutusu(reference, pageSize);
  const viewport = page.getViewport({ scale: kutu.w / page.getViewport({ scale: 1 }).width });
  const notlar = await page.getAnnotations({ intent: "display" }).catch(() => []);
  for (const a of notlar || []) {
    if (!a || !a.rect) continue;
    const [x1, y1, x2, y2] = viewport.convertToViewportRectangle(a.rect);
    const alan = { x: Math.min(x1, x2) + kutu.x, y: Math.min(y1, y2) + kutu.y, w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) };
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
      const secenekler = Array.isArray(a.options) ? a.options : [];
      sonuc.alanlar.push({ ...alan, ad: a.fieldName, nid: a.id || null, tur, radyo: !!a.radioButton, disa: a.buttonValue || a.exportValue || null,
        deger: a.fieldValue == null ? "" : a.fieldValue,
        secenekler: secenekler.map((o) => String(o.displayValue != null ? o.displayValue : o.exportValue)),
        secenekDegerleri: secenekler.map((o) => String(o.exportValue != null ? o.exportValue : o.displayValue)),
        cokSatir: !!a.multiLine, salt: !!a.readOnly, enFazla: a.maxLen || 0 });
    }
  }
  return sonuc;
}
