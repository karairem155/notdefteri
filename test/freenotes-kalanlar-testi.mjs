// Freenotes'tan kalanlar testi: desenli ezber bandı (web/js/ortu.js), fosforlu çarpma karışımı ve
// düz vurgu (web/js/ink.js), PDF satırında uca yetişme, kement görüntüsü kutusu (pagerender.js) ve
// tema paletleri (panels.js).
// Çalıştır (repo kökünden):  node test/freenotes-kalanlar-testi.mjs     Hepsi ✓ olmalı.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const kok = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const oku = (ad) => fs.readFileSync(path.join(kok, "web", "js", ad), "utf8");
const yukle = (src) => import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));

let hata = 0;
const kontrol = (ad, kosul, ek = "") => { console.log((kosul ? "✓ " : "✗ ") + ad + (ek ? "   " + ek : "")); if (!kosul) hata++; };

// ---------- ink.js (bağımlılıklar sahte) ----------
let sayac = 0;
let suzgecUret = () => null;
globalThis.__inkStub = {
  uid: () => "id" + (++sayac),
  store: {},
  yaziyiCozumle: () => ({ kelimeler: [] }),
  yaziDonusumleri: () => new Map(),
  noktalariDonustur: (p) => p,
  kalemSuzgeci: (...a) => suzgecUret(...a)
};
let inkSrc = oku("ink.js").replace(/^import .*$/gm, "");
inkSrc = "const { uid, store, yaziyiCozumle, yaziDonusumleri, noktalariDonustur, kalemSuzgeci } = globalThis.__inkStub;\n" + inkSrc;
globalThis.window = { devicePixelRatio: 1 };
globalThis.Path2D = class { moveTo() {} lineTo() {} quadraticCurveTo() {} bezierCurveTo() {} arc() {} closePath() {} rect() {} };
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};
const { InkCanvas, drawStroke, vurguCarpimIsaretle, acikKagit } = await yukle(inkSrc);

/** Karışım kipini kaydeden bağlam. */
function kayitci(canvas) {
  const k = { canvas, kipler: [], globalCompositeOperation: "source-over", lineWidth: 1, globalAlpha: 1 };
  return new Proxy(k, {
    get: (t, ad) => {
      if (ad in t) return t[ad];
      if (ad === "stroke" || ad === "fill") return () => t.kipler.push(t.globalCompositeOperation);
      return () => ({});
    },
    set: (t, ad, v) => { t[ad] = v; return true; }
  });
}

// 1) Fosforlu çarpma (multiply) yalnız işaretli tuvalde
{
  const vurgu = { tool: "highlighter", color: "#FFD60A", width: 6, points: [[10, 10, 0.5], [200, 10, 0.5]] };
  const isaretli = {}, duz = {};
  vurguCarpimIsaretle(isaretli);
  const a = kayitci(isaretli), b = kayitci(duz);
  drawStroke(a, vurgu);
  drawStroke(b, vurgu);
  kontrol("dışa aktarma tuvalinde fosforlu multiply ile çiziliyor", a.kipler.length > 0 && a.kipler.every((k) => k === "multiply"), a.kipler.join(","));
  kontrol("işaretsiz tuvalde source-over (ekranda ayrı vurgu katmanı CSS ile karıştırıyor)", b.kipler.length > 0 && b.kipler.every((k) => k === "source-over"));
  const c = kayitci(isaretli);
  drawStroke(c, { tool: "pen", color: "#000", width: 2, points: [[10, 10, 0.5], [200, 40, 0.5]] });
  kontrol("işaretli tuvalde bile kalem çizgisi source-over", c.kipler.length > 0 && c.kipler.every((k) => k === "source-over"));
}

// 2) Açık kâğıt
kontrol("beyaz / krem kâğıt açık", acikKagit({ bg: "#FFFFFF" }) && acikKagit({ bg: "#F6F1E4" }));
kontrol("lacivert / siyah kâğıt koyu", !acikKagit({ bg: "#1C2A44" }) && !acikKagit({ bg: "#000" }));
kontrol("PDF sayfası açık sayılır", acikKagit({ bg: "#000000", pdf: { asset: "x" } }));

// 3) Düz vurgu ve PDF satırında uca yetişme
function tuval() {
  return { style: {}, width: 0, height: 0, getContext() { return kayitci(this); }, addEventListener() {}, setPointerCapture() {}, releasePointerCapture() {},
    getBoundingClientRect: () => ({ width: 600, height: 800 }), parentElement: null, classList: { toggle() {}, add() {}, remove() {}, contains: () => false } };
}
const olay = (x, y, ek = {}) => ({ pointerType: "pen", pointerId: 9, buttons: 1, button: 0, pressure: 0.5, clientX: x, clientY: y, timeStamp: 0,
  preventDefault() {}, stopPropagation() {}, ...ek });
function vurguCiz(secenek, noktalar, hazirla) {
  const sayfa = { size: { w: 600, h: 800 }, strokes: [] };
  const ink = new InkCanvas(tuval(), sayfa, { gecmis: { undo: [], redo: [] }, getTool: () => ({ tool: "highlighter", color: "#7CE35A", width: 6 }),
    toPageCoords: (e) => ({ x: e.clientX, y: e.clientY }), ...secenek });
  ink.onDown(olay(...noktalar[0]));
  if (hazirla) hazirla(ink);
  for (const p of noktalar.slice(1, -1)) ink.onMove(olay(...p));
  ink.onUp(olay(...noktalar[noktalar.length - 1], { buttons: 0, pressure: 0 }));
  return sayfa.strokes[sayfa.strokes.length - 1];
}
{
  // Süzgeç yokken (sahte) kalkış noktası eklenmiyor: son hareket noktası ucu belirler.
  const yol = Array.from({ length: 21 }, (_, i) => [80 + i * 17, 560 + i * 0.6 + Math.sin(i) * 2]);
  const s = vurguCiz({ fosforluDuz: () => true }, yol);
  kontrol("düz vurgu: iki nokta, tam yatay (±6° içinde)", s && s.points.length === 2 && s.points[0][1] === s.points[1][1] && s.points[1][0] === yol[yol.length - 2][0],
    s && JSON.stringify(s.points.map((p) => p.slice(0, 2))));
  kontrol("düz vurgu işareti kayda geçmiyor", s && !("duz" in s));
  const dik = vurguCiz({ fosforluDuz: () => true }, [[100, 100], [150, 140], [200, 180], [200, 180]]);
  kontrol("eğik çekilen düz vurgu eğik kalıyor (yalnız yataya yakınsa düzlenir)", dik && dik.points.length === 2 && dik.points[1][1] === 180);
  const serbest = vurguCiz({ fosforluDuz: () => false }, yol);
  kontrol("Düz Vurgu kapalıyken fosforlu serbest çizgi", serbest && serbest.points.length > 2);
}
{
  // Süzgeç kalemin gerisinde kalır; kalkışta uca yetişen noktalar da PDF satırına oturmalı.
  suzgecUret = () => ({ ayar: { gamma: 0 }, ekle: (x, y) => [x - 3, y + 2], ucaYetis: (x, y) => [[x - 2, y + 1.6], [x - 1, y + 0.8], [x, y]] });
  const satir = { x0: 50, x1: 560, y: 163.2, width: 3 };
  const s = vurguCiz({}, [[60, 165], [120, 166], [200, 164], [300, 167], [360, 165]], (ink) => { ink.textLine = satir; ink.live.points = [[60, 163.2, 0.5]]; });
  const ys = s ? [...new Set(s.points.map((p) => p[1]))] : [];
  kontrol("PDF satırında fosforlu: uca yetişme noktaları dahil hepsi satırda", s && ys.length === 1 && ys[0] === 163.2, `y: ${ys.join(", ")}`);
  suzgecUret = () => null;
}

// ---------- ortu.js (bağımlılığı yok) ----------
const ortu = await import("../web/js/ortu.js");
kontrol("buzlu örtü desenli değil", !ortu.desenliMi({ style: "band" }) && !ortu.desenliMi({ style: "band", desen: "buzlu" }));
kontrol("çizgili / puantiye / kareli / düz desenli", ["cizgili", "puantiye", "kareli", "duz"].every((d) => ortu.desenliMi({ style: "band", desen: d })));
kontrol("sınıf: buzlu bant 'band'", ortu.ortuSinifi({ style: "band" }) === "band");
kontrol("sınıf: desenli bant 'band washi desen-puantiye'", ortu.ortuSinifi({ style: "band", desen: "puantiye" }) === "band washi desen-puantiye");
kontrol("stil listesinde 5 seçenek, ilki Buzlu", ortu.EZBER_STILLERI.length === 5 && ortu.EZBER_STILLERI[0][0] === "buzlu");
{
  const cizimler = (desen) => {
    const k = { dikdortgen: 0, yay: 0 };
    const ctx = new Proxy({}, { get: (t, ad) => ad === "fillRect" ? () => k.dikdortgen++ : ad === "arc" ? () => k.yay++ : ad === "createLinearGradient" ? () => ({ addColorStop() {} }) : t[ad] || (() => {}), set: (t, ad, v) => { t[ad] = v; return true; } });
    ortu.bantDeseniCiz(ctx, desen, "#F4A7C0", 180, 28);
    return k;
  };
  const d = cizimler("duz"), c = cizimler("cizgili"), p = cizimler("puantiye"), q = cizimler("kareli");
  kontrol("düz bant: zemin + parlaklık", d.dikdortgen === 2 && d.yay === 0);
  kontrol("çizgili bant: 180 birimde 10 şerit", c.dikdortgen === 12, `${c.dikdortgen}`);
  kontrol("puantiye bant: noktalar çiziliyor", p.yay >= 26, `${p.yay} nokta`);
  kontrol("kareli bant: dikey + yatay şeritler", q.dikdortgen === 2 + 12 + 2, `${q.dikdortgen}`);
}
{
  // Dışa aktarma: desenli bant kırpılıp desenle, buzlu bant bulanık sayfayla çiziliyor.
  const olaylar = [];
  const ctx = new Proxy({}, { get: (t, ad) => {
    if (["clip", "drawImage", "fill"].includes(ad)) return () => olaylar.push(ad);
    if (ad === "fillRect") return () => olaylar.push("fillRect");
    if (ad === "createLinearGradient") return () => ({ addColorStop() {} });
    return t[ad] || (() => {});
  }, set: (t, ad, v) => { t[ad] = v; return true; } });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage() {} }) }) };
  const sayfa = { size: { w: 600, h: 800 }, covers: [
    { style: "band", desen: "cizgili", tint: "#F4A7C0", rect: { x: 50, y: 100, w: 200, h: 28 } },
    { style: "band", blur: 6, tint: "#E9EDF3", tintOpacity: 0.45, rect: { x: 50, y: 200, w: 200, h: 28 } }
  ] };
  ortu.ortuleriCiz(ctx, sayfa, { width: 1200, height: 1600 }, 2);
  kontrol("dışa aktarma: iki örtü de kırpılıyor", olaylar.filter((o) => o === "clip").length === 2);
  kontrol("dışa aktarma: buzlu örtü bulanık kopyayı çiziyor, desenli çizmiyor", olaylar.filter((o) => o === "drawImage").length === 1);
}

// ---------- pagerender.js: kement görüntüsü kutusu ve ölçeği ----------
{
  const src = oku("pagerender.js");
  const al = (ad) => { const i = src.indexOf("export function " + ad); const j = src.indexOf("\n}\n", i); return src.slice(i, j + 2); };
  const { alanKutusu, alanOlcegi } = await yukle(al("alanKutusu") + "\n" + al("alanOlcegi"));
  const size = { w: 595, h: 842 };
  const k = alanKutusu([[50.4, 395.2], [460.7, 395], [460, 450.3], [50, 450]], size);
  kontrol("kutu tam sayıya genişliyor", k && k.x === 50 && k.y === 395 && k.w === 411 && k.h === 56, JSON.stringify(k));
  const t = alanKutusu([[-20, -10], [700, -10], [700, 900], [-20, 900]], size);
  kontrol("kutu sayfaya kırpılıyor", t && t.x === 0 && t.y === 0 && t.w === 595 && t.h === 842);
  kontrol("çok küçük alan görüntü vermiyor", alanKutusu([[10, 10], [20, 10], [20, 15]], size, 30) === null && alanKutusu([[1, 1], [2, 2]], size) === null);
  kontrol("A4'te ölçek istenen (2)", alanOlcegi(size, 2) === 2);
  const b = alanOlcegi({ w: 3000, h: 4000 }, 3);
  kontrol("büyük sayfada tam sayfa tuvali 16 MP altında", 3000 * 4000 * b * b <= 16e6 + 1, `ölçek ${b.toFixed(3)}`);
}

// ---------- panels.js: paletler ----------
{
  const src = oku("panels.js");
  const i = src.indexOf("export const VURGU_RENKLERI"), j = src.indexOf("/** Kalınlık gösterimi");
  const P = await yukle(src.slice(i, j));
  kontrol("5 hazır vurgu rengi (sarı, yeşil, pembe, mavi, turuncu)", P.VURGU_RENKLERI.map((r) => r[0]).join(",") === "Sarı,Yeşil,Pembe,Mavi,Turuncu");
  kontrol("hazır paletler 5–8 renk", P.HAZIR_PALETLER.length === 5 && P.HAZIR_PALETLER.every((p) => p.renkler.length >= 5 && p.renkler.length <= 8 && p.renkler.every((c) => /^#[0-9A-F]{6}$/.test(c))));
  const sahte = { settings: { palette: ["#1C1C1E"], renkPaleti: "okyanus", ozelPaletler: [{ id: "a1", ad: "Biyoloji", renkler: ["#2BB5B5"] }], renkSayaclari: { "#FF0000": 3, "#00FF00": 9 } },
    sikRenkler(n) { const s = this.settings.renkSayaclari; return Object.keys(s).sort((a, b) => s[b] - s[a]).slice(0, n); } };
  const liste = P.paletler(sahte);
  kontrol("liste: Favoriler, Sık Kullanılan, 5 hazır, özel", liste.map((p) => p.ad).join(",") === "Favoriler,Sık Kullanılan,Pastel,Doğa,Okyanus,Vintage,Neon,Biyoloji");
  kontrol("Sık Kullanılan çoktan aza", liste[1].renkler.join(",") === "#00FF00,#FF0000");
  kontrol("aktif palet ayardan", P.aktifPalet(sahte).ad === "Okyanus");
  sahte.settings.renkPaleti = "ozel:a1";
  kontrol("özel palet seçilebiliyor", P.aktifPalet(sahte).ad === "Biyoloji" && P.aktifPalet(sahte).tur === "ozel");
  sahte.settings.renkPaleti = "ozel:silindi";
  kontrol("silinmiş palet seçiliyse Favoriler", P.aktifPalet(sahte).key === "favori");
}

// ---------- store.js: renk sayacı ve palet kaydı (yöntemler ayrı yüklenir) ----------
{
  const src = oku("store.js");
  const yontem = (ad) => { const i = src.indexOf("\n  " + ad + "("); const j = src.indexOf("\n  }\n", i); return src.slice(i, j + 4); };
  const govde = ["renkSay", "sikRenkler", "paletEkle", "paletGuncelle", "paletSil"].map(yontem).join("\n");
  const { Sahte } = await yukle("let n = 0; const uid = () => 'p' + (++n);\nexport class Sahte {\n constructor() { this.settings = { renkPaleti: 'favori', ozelPaletler: [], renkSayaclari: {} }; this.yazilan = []; }\n setSetting(k, v) { this.settings[k] = v; this.yazilan.push(k); }\n" + govde + "\n}");
  const s = new Sahte();
  for (let i = 0; i < 5; i++) s.renkSay("#7CE35A");
  s.renkSay("#1C1C1E");
  kontrol("sayaç bellekte artıyor, hemen yazılmıyor", s.settings.renkSayaclari["#7CE35A"] === 5 && !s.yazilan.includes("renkSayaclari"));
  kontrol("sık renkler sırası", s.sikRenkler(8).join(",") === "#7CE35A,#1C1C1E");
  for (let i = 0; i < 50; i++) s.renkSay("#" + (0x100000 + i).toString(16).toUpperCase());
  kontrol("en çok 40 renk tutuluyor, en çok kullanılan kalıyor", Object.keys(s.settings.renkSayaclari).length === 40 && s.settings.renkSayaclari["#7CE35A"] === 5);
  clearTimeout(s.renkSayacZamani);
  const id = s.paletEkle("Biyoloji", ["#2bb5b5", "#2BB5B5", "#ff0000"]);
  kontrol("palet eklendi, renkler büyük harf ve tekil", s.settings.ozelPaletler.length === 1 && s.settings.ozelPaletler[0].renkler.join(",") === "#2BB5B5,#FF0000");
  s.paletGuncelle(id, { ad: "Kimya" });
  kontrol("palet adı değişti", s.settings.ozelPaletler[0].ad === "Kimya");
  s.settings.renkPaleti = "ozel:" + id;
  s.paletSil(id);
  kontrol("seçili palet silinince Favoriler'e dönüyor", s.settings.ozelPaletler.length === 0 && s.settings.renkPaleti === "favori");
}

console.log(hata ? `\n${hata} kontrol başarısız` : "\nHepsi geçti");
process.exit(hata ? 1 : 0);
