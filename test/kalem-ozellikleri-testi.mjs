// Kalem özellikleri testi (web/js/ink.js): kesik/noktalı çizgi, eğimle gölgeleyen kurşun,
// daireyle seç ve lazer işaretçi.
// Çalıştır (repo kökünden):  node test/kalem-ozellikleri-testi.mjs     Hepsi ✓ olmalı.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const kok = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
let src = fs.readFileSync(path.join(kok, "web", "js", "ink.js"), "utf8");
let sayac = 0;
globalThis.__inkStub = {
  uid: () => "id" + (++sayac),
  store: {},
  yaziyiCozumle: () => ({ kelimeler: [] }),
  yaziDonusumleri: () => new Map(),
  noktalariDonustur: (p) => p,
  kalemSuzgeci: () => null
};
src = src.replace(/^import .*$/gm, "");
src = "const { uid, store, yaziyiCozumle, yaziDonusumleri, noktalariDonustur, kalemSuzgeci } = globalThis.__inkStub;\n" + src;
// Testte iç fonksiyonlara erişim.
src += "\nexport const __ic = { round, cutStroke, simplify, karalamaMi, golgeOrani, cizgiYariGenisligi };\n";
globalThis.window = { devicePixelRatio: 1 };
globalThis.Path2D = class { moveTo() {} lineTo() {} quadraticCurveTo() {} bezierCurveTo() {} arc() {} closePath() {} rect() {} };
const kareler = [];
globalThis.requestAnimationFrame = (f) => { kareler.push(f); return kareler.length; };
const M = await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));
const { InkCanvas, drawStroke, cizgiDeseni, egimAcisi, halkaIcindekiler, __ic } = M;

let hata = 0;
const kontrol = (ad, kosul, ek = "") => { console.log((kosul ? "✓ " : "✗ ") + ad + (ek ? "   " + ek : "")); if (!kosul) hata++; };

/** Çağrıları kaydeden 2B bağlam: hangi kalınlıkla, hangi kesik desenle stroke/fill yapıldı. */
function kayitci() {
  const k = { olaylar: [], dash: [], lineWidth: 1, globalAlpha: 1, strokeStyle: "#000" };
  return new Proxy(k, {
    get: (t, ad) => {
      if (ad in t) return t[ad];
      if (ad === "setLineDash") return (d) => { t.dash = d.slice(); t.olaylar.push(["dash", d.slice()]); };
      if (ad === "stroke") return () => t.olaylar.push(["stroke", t.lineWidth, t.dash.slice(), t.globalAlpha, typeof t.strokeStyle]);
      if (ad === "fill") return () => t.olaylar.push(["fill"]);
      return () => ({});
    },
    set: (t, ad, v) => { t[ad] = v; return true; }
  });
}

// ---------- 1) kesik / noktalı çizgi ----------
const yol = Array.from({ length: 40 }, (_, i) => [100 + i * 5, 200 + Math.sin(i / 4) * 10, 0.3 + (i % 5) / 10]);
kontrol("düz çizgide desen yok", cizgiDeseni({ tool: "pen", width: 3, points: yol }) === null);
const kd = cizgiDeseni({ tool: "pen", width: 3, cizgiTuru: "kesik", points: yol });
kontrol("kesik: parça ve boşluk var, boşluk kalınlıktan büyük", kd && kd.desen.length === 2 && kd.desen[1] > kd.genislik, kd && JSON.stringify(kd.desen.map((x) => +x.toFixed(2))));
const nd = cizgiDeseni({ tool: "pen", width: 3, cizgiTuru: "noktali", points: yol });
kontrol("noktalı: sıfıra yakın parça + boşluk", nd && nd.desen[0] < 0.1 && nd.desen[1] > nd.genislik, nd && JSON.stringify(nd.desen.map((x) => +x.toFixed(2))));
kontrol("desen kaleminde kesik yok sayılır", cizgiDeseni({ tool: "desen", width: 3, cizgiTuru: "kesik", points: yol }) === null);

for (const [uc, basinc] of [["pen", false], ["pen", true], ["fineliner", false], ["dolma", false], ["pencil", false], ["highlighter", false]]) {
  const c = kayitci();
  drawStroke(c, { tool: uc, color: "#123", width: 3, pressure: basinc, cizgiTuru: "kesik", points: yol });
  const st = c.olaylar.filter((o) => o[0] === "stroke");
  const dolgu = c.olaylar.some((o) => o[0] === "fill");
  const sonDash = c.olaylar.filter((o) => o[0] === "dash").pop();
  kontrol(`kesik ${uc}${basinc ? " (basınçlı)" : ""}: tek kesik yol, dolgu yok, desen sonra sıfırlanıyor`,
    st.length === 1 && st[0][2].length === 2 && !dolgu && sonDash && sonDash[1].length === 0,
    `stroke ${st.length}, kalınlık ${st[0] && st[0][1].toFixed(2)}, desen ${st[0] && JSON.stringify(st[0][2].map((x) => +x.toFixed(1)))}`);
}
{
  const c = kayitci();
  drawStroke(c, { tool: "dolma", color: "#123", width: 4, points: yol });
  kontrol("düz dolma hâlâ basınçlı dolguyla çiziliyor (değişmedi)", c.olaylar.some((o) => o[0] === "fill") && !c.olaylar.some((o) => o[0] === "dash"));
}
{
  const parca = __ic.cutStroke({ id: "k", tool: "pen", width: 3, cizgiTuru: "noktali", points: yol }, yol[20], 6);
  kontrol("piksel silgi: parçalar çizgi türünü koruyor", parca.length === 2 && parca.every((p) => p.cizgiTuru === "noktali"), `${parca.length} parça`);
}

// ---------- 2) eğim ----------
kontrol("altitudeAngle 0.3 okunuyor", Math.abs(egimAcisi({ altitudeAngle: 0.3 }) - 0.3) < 1e-9);
kontrol("tiltX 60° → 30° (0.524 rad)", Math.abs(egimAcisi({ tiltX: 60, tiltY: 0 }) - Math.PI / 6) < 1e-3, egimAcisi({ tiltX: 60, tiltY: 0 }).toFixed(3));
kontrol("varsayılan π/2 + gerçek tilt → yatık olan alınır", Math.abs(egimAcisi({ altitudeAngle: Math.PI / 2, tiltX: 70 }) - (Math.PI / 2 - 70 * Math.PI / 180)) < 1e-3);
kontrol("WebKit varsayılanı (tiltX 90, açı yok) eğim sayılmıyor", egimAcisi({ tiltX: 90, tiltY: 0 }) === null && egimAcisi({ altitudeAngle: 0, tiltX: 90 }) === null);
kontrol("eğim bilgisi yoksa null", egimAcisi({}) === null && egimAcisi({ altitudeAngle: undefined, tiltX: 0, tiltY: 0 }) === null);
kontrol("round 4. elemanı (eğim) koruyor", JSON.stringify(__ic.round([1.234, 5.678, 0.456, 0.3049])) === "[1.2,5.7,0.46,0.3]");
kontrol("round eğimsiz noktada 3 eleman", __ic.round([1, 2, 0.5]).length === 3);
kontrol("el yazısı açısında (50°) gölge yok", __ic.golgeOrani(50 * Math.PI / 180) === 0);
kontrol("0.3 rad'da güçlü gölge", __ic.golgeOrani(0.3) >= 0.75, __ic.golgeOrani(0.3).toFixed(2));
kontrol("yatık yazış (32°) gölgelemiyor", __ic.golgeOrani(32 * Math.PI / 180) === 0);
{
  // Yatık kurşunla bir eskizin üstünü taramak karalama sayılıp eskizi silmemeli.
  const daire = { id: "daire", tool: "pencil", width: 2.4, points: Array.from({ length: 60 }, (_, i) => { const a = i / 59 * Math.PI * 2; return [300 + Math.cos(a) * 50, 300 + Math.sin(a) * 50, 0.5]; }) };
  const tarama = [];
  for (let k = 0; k < 10; k++) { const y = 260 + k * 8; for (let i = 0; i <= 10; i++) tarama.push([k % 2 ? 350 - i * 10 : 250 + i * 10, y, 0.4, 0.3]); }
  const duz = tarama.map((p) => p.slice(0, 3));
  kontrol("aynı zikzak eğimsiz kurşunla karalama sayılıyor (algılayıcı çalışıyor)", __ic.karalamaMi(duz, 2.4) === true);
  const sayfa = { size: { w: 600, h: 800 }, strokes: [daire] };
  let sildi = 0;
  const ink = new InkCanvas(tuval(), sayfa, { gecmis: { undo: [], redo: [] }, karalamaSilme: () => true, onKaralamaSildi: (n) => { sildi = n; } });
  ink.live = { id: "golge", tool: "pencil", color: "#333", width: 2.4, points: tarama };
  ink.finishLive();
  kontrol("eğimle gölgeleme alttaki eskizi silmiyor", sildi === 0 && sayfa.strokes.length === 2, sayfa.strokes.map((s) => s.id).join(","));
  const sayfa2 = { size: { w: 600, h: 800 }, strokes: [structuredClone(daire)] };
  const ink2 = new InkCanvas(tuval(), sayfa2, { gecmis: { undo: [], redo: [] }, karalamaSilme: () => true });
  ink2.live = { id: "karala", tool: "pencil", color: "#333", width: 2.4, points: duz };
  ink2.finishLive();
  kontrol("eğimsiz kurşunla karalama hâlâ siliyor", sayfa2.strokes.length === 0, sayfa2.strokes.map((s) => s.id).join(",") || "boş");
}

const egimli = (a) => ({ tool: "pencil", color: "#3a3d44", width: 2.4, points: Array.from({ length: 30 }, (_, i) => [100 + i * 6, 300, 0.5, a]) });
{
  const c = kayitci();
  drawStroke(c, egimli(1.2));
  const st = c.olaylar.filter((o) => o[0] === "stroke");
  kontrol("dik kurşun (1.2 rad): normal tek çizgi, kalınlık 2.4", st.length === 1 && Math.abs(st[0][1] - 2.4) < 1e-6, `kalınlık ${st[0] && st[0][1]}`);
}
{
  const c = kayitci();
  drawStroke(c, egimli(0.3));
  const dolgu = c.olaylar.filter((o) => o[0] === "fill").length;
  const cizgi = c.olaylar.filter((o) => o[0] === "stroke").length;
  kontrol("yatık kurşun tek kenar dolgusuyla çiziliyor (ton + gren, üst üste binen parça yok)", dolgu >= 1 && dolgu <= 2 && cizgi === 0, `dolgu ${dolgu}, stroke ${cizgi}`);
  const { rad, alfa } = M.kursunGolgeOlcusu(egimli(0.3));
  const enGenis = Math.max(...rad) * 2;
  kontrol("yatık kurşun (0.3 rad): en az 5 kat geniş ve açık", enGenis >= 2.4 * 5 && alfa < 0.6, `kalınlık ${enGenis.toFixed(1)} (×${(enGenis / 2.4).toFixed(1)}), opaklık çarpanı ${alfa.toFixed(2)}`);
  const uclar = [rad[0] * 2, rad[rad.length - 1] * 2];
  kontrol("gölge uçlarda daralıyor", uclar.every((u) => u < enGenis * 0.6), uclar.map((u) => u.toFixed(1)).join(" / "));
  kontrol("yatık kurşunda silgi yarıçapı geniş izi kapsıyor", __ic.cizgiYariGenisligi(egimli(0.3)) >= enGenis / 2 - 0.01, __ic.cizgiYariGenisligi(egimli(0.3)).toFixed(1));
}
{
  // Eğimli noktalar başka kodlardan geçince eğim kaybolmamalı.
  const s = egimli(0.3);
  const ink = new InkCanvas(tuval(), { size: { w: 600, h: 800 }, strokes: [s] }, {});
  ink.selection = { ids: new Set([s.id = "e1"]) };
  ink.transformSelection({ dx: 10, dy: 5, scale: 1.2, rotate: 15, center: { x: 200, y: 300 } });
  kontrol("taşı/döndür eğimi koruyor", ink.page.strokes[0].points.every((p) => p.length === 4 && p[3] === 0.3));
  ink.duplicateSelection();
  kontrol("çoğalt eğimi koruyor", ink.page.strokes[1].points.every((p) => p.length === 4 && p[3] === 0.3));
  const sade = __ic.simplify(s.points, 0.35);
  kontrol("sadeleştirme eğimi koruyor", sade.every((p) => p[3] === 0.3));
  kontrol("karalama algılayıcısı 4 elemanlı noktada çalışıyor", __ic.karalamaMi(s.points, 2.4) === false);
}

function tuval() {
  return { style: {}, width: 0, height: 0, getContext: () => kayitci(), addEventListener() {}, getBoundingClientRect: () => ({ width: 600, height: 800 }), parentElement: null };
}

// ---------- 3) daireyle seç ----------
const halka = (cx, cy, r, tur = 1.0, n = 60) => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI * 2 * tur; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.7, 0.5]; });
const kelime = { id: "kel", tool: "pen", width: 2, points: Array.from({ length: 20 }, (_, i) => [250 + i * 5, 300 + Math.sin(i) * 6, 0.5]) };
const uzak = { id: "uzak", tool: "pen", width: 2, points: [[500, 700, 0.5], [540, 700, 0.5]] };
const ids = halkaIcindekiler({ id: "h", points: halka(297, 300, 80) }, [kelime, uzak, { id: "h" }], 1);
kontrol("kelimenin çevresine halka → kelime seçilecek", ids && ids.has("kel") && !ids.has("uzak"), ids ? [...ids].join(",") : "yok");
kontrol("biraz taşan halka (1.08 tur) da kapalı sayılıyor", !!halkaIcindekiler({ id: "h", points: halka(297, 300, 80, 1.08) }, [kelime], 1));
kontrol("biraz açık kalan halka (0.93 tur) da kapalı sayılıyor", !!halkaIcindekiler({ id: "h", points: halka(297, 300, 80, 0.93) }, [kelime], 1));
kontrol("içi boş halka → öneri yok", halkaIcindekiler({ id: "h", points: halka(100, 600, 60) }, [kelime, uzak], 1) === null);
kontrol("yarım daire (C) → öneri yok", halkaIcindekiler({ id: "h", points: halka(297, 300, 80, 0.55) }, [kelime], 1) === null);
// El yazısındaki "o" harfi: ekranda ~25 px; içinde bir nokta olsa da öneri çıkmamalı.
const nokta = { id: "n", tool: "pen", width: 2, points: [[300, 300, 0.5], [300.4, 300.4, 0.5]] };
kontrol("küçük 'o' harfi (ekranda 25 px) → öneri yok", halkaIcindekiler({ id: "h", points: halka(300, 300, 12) }, [nokta], 1) === null);
kontrol("gidip gelen düz çizgi → öneri yok", halkaIcindekiler({ id: "h", points: [...Array.from({ length: 20 }, (_, i) => [200 + i * 10, 300, 0.5]), ...Array.from({ length: 20 }, (_, i) => [390 - i * 10, 302, 0.5])] }, [kelime], 1) === null);
kontrol("daire karalama sayılmıyor (silmez)", __ic.karalamaMi(halka(297, 300, 80), 2) === false);

{
  // Seç'e dokunulunca: halka sayfadan kalkar (ayrı Geri Al adımı), kelime seçilir.
  const dugmeler = [];
  globalThis.document = { createElement: () => { const el = { style: {}, dinle: {}, setAttribute() {}, setPointerCapture() {},
    addEventListener(ad, f) { this.dinle[ad] = f; }, remove() { this.kaldirildi = true; } }; dugmeler.push(el); return el; } };
  const sayfa = { size: { w: 600, h: 800 }, strokes: [structuredClone(kelime)] };
  const gecmis = { undo: [], redo: [] };
  let secim = null, degisim = 0;
  const t = tuval();
  t.parentElement = { append(el) { this.son = el; } };
  t.setPointerCapture = () => {};
  t.releasePointerCapture = () => {};
  const ink = new InkCanvas(t, sayfa, { gecmis, daireSecim: () => true, onSelection: (b) => { secim = b; }, onChange: () => { degisim++; },
    getTool: () => ({ tool: "pen", color: "#000", width: 2 }), toPageCoords: (e) => ({ x: e.clientX, y: e.clientY }) });
  const olay = (id, x, y, ek = {}) => ({ pointerType: "pen", pointerId: id, buttons: 1, button: 0, pressure: 0.5, clientX: x, clientY: y, timeStamp: 0,
    preventDefault() {}, stopPropagation() {}, ...ek });
  const oncekiGeriAl = gecmis.undo.length;
  ink.live = { id: "halka1", tool: "pen", color: "#000", width: 2, points: halka(297, 300, 80) };
  ink.finishLive();
  const d1 = t.parentElement.son;
  kontrol("halka normal mürekkep olarak kaydedildi, Seç önerildi", sayfa.strokes.length === 2 && !!ink.halka && !!d1, `çizgi ${sayfa.strokes.length}`);
  const dx = parseFloat(d1.style.left), dy = parseFloat(d1.style.top);
  const hk = { x0: 217, x1: 377, y0: 244, y1: 356 };
  kontrol("düğme halkanın dışında (mürekkebi örtmüyor)", dx + 60 <= hk.x0 || dx >= hk.x1 || dy + 34 <= hk.y0 || dy >= hk.y1, `sol ${dx.toFixed(0)}, üst ${dy.toFixed(0)}`);
  d1.dinle.pointerdown(olay(5, dx + 20, dy + 10));
  kontrol("düğmeye inmek tek başına seçmiyor (pointerdown'da çalışmıyor)", !ink.selection && sayfa.strokes.length === 2 && !!ink.halka);
  d1.dinle.pointerup(olay(5, dx + 21, dy + 11, { buttons: 0 }));
  kontrol("yerinde dokunup kaldırınca: halka silindi, kelime seçildi", sayfa.strokes.length === 1 && ink.selection && ink.selection.ids.has("kel") && !!secim);
  kontrol("Seç ayrı Geri Al adımı (halka adımı yerinde)", gecmis.undo.length === oncekiGeriAl + 2, `${oncekiGeriAl} → ${gecmis.undo.length}`);
  kontrol("Seç: düğme kaldırıldı", d1.kaldirildi === true && !ink.halka);
  ink.undo();
  kontrol("1. Geri Al: halka geri geldi, seçim bırakıldı", sayfa.strokes.some((s) => s.id === "halka1") && !ink.selection);
  ink.undo();
  kontrol("2. Geri Al: halka kalktı", sayfa.strokes.length === 1 && sayfa.strokes[0].id === "kel");
  ink.redo(); ink.redo();
  kontrol("İleri Al ×2: seçim sonrası hâl (halka yok)", sayfa.strokes.length === 1);
  ink.halkaSecimi = false; ink.selection = null;

  // Kalem düğmenin üstüne inip kayarsa: düğme kapanır, çizgi yutulmaz.
  ink.live = { id: "halkaK", tool: "pen", color: "#000", width: 2, points: halka(297, 300, 80) };
  ink.finishLive();
  const d2 = t.parentElement.son;
  const kx = parseFloat(d2.style.left) + 20, ky = parseFloat(d2.style.top) + 10;
  const cizgiOnce = sayfa.strokes.length;
  d2.dinle.pointerdown(olay(6, kx, ky));
  d2.dinle.pointermove(olay(6, kx + 3, ky + 1));
  kontrol("küçük kıpırtı (3 px) düğmeyi kapatmıyor", !!ink.halka);
  d2.dinle.pointermove(olay(6, kx + 30, ky + 4));
  kontrol("kayınca düğme kapandı, tuvalde çizgi başladı", !ink.halka && d2.kaldirildi === true && ink.activePointer === 6 && !!ink.live);
  for (let i = 1; i <= 10; i++) ink.onMove(olay(6, kx + 30 + i * 6, ky + 4));
  ink.onUp(olay(6, kx + 90, ky + 4, { buttons: 0 }));
  const yeni = sayfa.strokes[sayfa.strokes.length - 1];
  kontrol("çizgi kaydedildi, düğmeye indiği noktadan başlıyor, seçim yok", sayfa.strokes.length === cizgiOnce + 1 && Math.abs(yeni.points[0][0] - kx) < 0.2 && !ink.selection,
    `${yeni.points.length} nokta, ilk x ${yeni.points[0][0]} (iniş ${kx.toFixed(1)})`);
  sayfa.strokes = sayfa.strokes.filter((s) => s.id === "kel");
  ink.options.toPageCoords = () => ({ x: 10, y: 10 });

  // Seçimin dışına kalemle dokunmak yalnız seçimi bırakır, çizgi başlatmaz.
  ink.live = { id: "halkaS", tool: "pen", color: "#000", width: 2, points: halka(297, 300, 80) };
  ink.finishLive();
  ink.halkaSec();
  ink.onDown({ pointerType: "pen", pointerId: 3, buttons: 1, preventDefault() {}, clientX: 0, clientY: 0 });
  kontrol("dışarı dokunuş seçimi bırakıyor, çizim başlamıyor", !ink.selection && ink.activePointer === null && !ink.live);

  // Dokunulmazsa halka kalır; yeni dokunuş öneriyi kapatır.
  ink.live = { id: "halka2", tool: "pen", color: "#000", width: 2, points: halka(297, 300, 80) };
  ink.finishLive();
  const vardi = !!ink.halka;
  ink.options.getTool = () => ({ tool: "pen", color: "#000", width: 2 });
  ink.options.toPageCoords = () => ({ x: 10, y: 10 });
  ink.onDown({ pointerType: "pen", pointerId: 4, buttons: 1, preventDefault() {}, clientX: 0, clientY: 0, timeStamp: 0 });
  kontrol("dokunulmazsa halka mürekkep olarak kalıyor, sonraki dokunuş öneriyi kapatıyor", vardi && !ink.halka && sayfa.strokes.some((s) => s.id === "halka2"));
  ink.onUp({ pointerType: "pen", pointerId: 4, preventDefault() {}, clientX: 0, clientY: 0 });

  // Basılı tutup şekle dönen daire (sekil) öneri getirmez.
  ink.live = { id: "halka3", tool: "pen", color: "#000", width: 2, points: halka(297, 300, 80), shape: true };
  ink.finishLive();
  kontrol("şekle dönüşmüş daire Seç önermiyor", !ink.halka);
  // Ayar kapalıysa öneri yok.
  ink.options.daireSecim = () => false;
  ink.live = { id: "halka4", tool: "pen", color: "#000", width: 2, points: halka(297, 300, 80) };
  ink.finishLive();
  kontrol("ayar kapalıyken öneri yok", !ink.halka);
  delete globalThis.document;
}

// ---------- 4) lazer ----------
{
  const sayfa = { size: { w: 600, h: 800 }, strokes: [] };
  const gecmis = { undo: [], redo: [] };
  let degisim = 0;
  let x = 100;
  const ink = new InkCanvas(tuval(), sayfa, { gecmis, getTool: () => ({ tool: "lazer" }), lazer: () => ({ kip: "iz", renk: "#FF3B30" }),
    toPageCoords: () => ({ x, y: 200 }), onChange: () => { degisim++; } });
  const olay = (tip) => ({ type: tip, pointerType: "pen", pointerId: 9, buttons: tip === "up" ? 0 : 1, pressure: 0.5, preventDefault() {}, clientX: x, clientY: 200, timeStamp: 0 });
  ink.onDown(olay("down"));
  for (let i = 0; i < 20; i++) { x += 8; ink.onMove(olay("move")); }
  const izNokta = ink.lazerIzler.length ? ink.lazerIzler[0].noktalar.length : 0;
  ink.onUp(olay("up"));
  kontrol("lazer izi tutuluyor (yalnız bellekte)", izNokta === 21, `${izNokta} nokta`);
  kontrol("lazer sayfaya yazmıyor, Geri Al'a girmiyor, kaydı tetiklemiyor", sayfa.strokes.length === 0 && gecmis.undo.length === 0 && degisim === 0);
  kontrol("kalem kalkınca iz sönmeye başlıyor", ink.lazerIzler[0].bitis != null);
}

console.log(hata ? `\n${hata} hata` : "\nHepsi ✓");
process.exit(hata ? 1 : 0);
