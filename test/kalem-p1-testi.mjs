// Kalem paketi P1 testi (web/js/ink.js): kement süzgeci (2.5), kement çevirme (2.4),
// uç önizlemesi / hover (12.4), kaligrafi ucu (1.1 + 1.3).
// Çalıştır (repo kökünden):  node test/kalem-p1-testi.mjs     Hepsi ✓ olmalı.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const kok = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
let src = fs.readFileSync(path.join(kok, "web", "js", "ink.js"), "utf8");
let sayac = 0;
const store = {};
globalThis.__inkStub = {
  uid: () => "id" + (++sayac),
  store,
  yaziyiCozumle: () => ({ kelimeler: [] }),
  yaziDonusumleri: () => new Map(),
  noktalariDonustur: (p) => p,
  kalemSuzgeci: () => null
};
src = src.replace(/^import .*$/gm, "");
src = "const { uid, store, yaziyiCozumle, yaziDonusumleri, noktalariDonustur, kalemSuzgeci } = globalThis.__inkStub;\n" + src;
src += "\nexport const __ic = { karalamaMi, cizgiYariGenisligi };\n";
globalThis.window = { devicePixelRatio: 1 };
globalThis.Path2D = class { moveTo() {} lineTo() {} quadraticCurveTo() {} bezierCurveTo() {} arc() {} closePath() {} rect() {} };
globalThis.requestAnimationFrame = () => 1;
const M = await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));
const { InkCanvas, drawStroke, kementSuzgeci, secimTuru, aynala, kaligrafiParcalari, kaligrafiAyari, hoverGorunumu, __ic } = M;

let hata = 0;
const kontrol = (ad, kosul, ek = "") => { console.log((kosul ? "✓ " : "✗ ") + ad + (ek ? "   " + ek : "")); if (!kosul) hata++; };

function kayitci() {
  const k = { olaylar: [], globalAlpha: 1, fillStyle: "#000" };
  return new Proxy(k, {
    get: (t, ad) => {
      if (ad in t) return t[ad];
      if (ad === "stroke") return () => t.olaylar.push(["stroke"]);
      if (ad === "fill") return (kural) => t.olaylar.push(["fill", kural, t.globalAlpha]);
      if (ad === "moveTo") return () => t.olaylar.push(["moveTo"]);
      return () => ({});
    },
    set: (t, ad, v) => { t[ad] = v; return true; }
  });
}
function tuval() {
  const dinle = {};
  const ekli = [];
  return { style: {}, width: 0, height: 0, dinle, getContext: () => kayitci(), addEventListener(ad, f) { dinle[ad] = f; },
    setPointerCapture() {}, releasePointerCapture() {}, getBoundingClientRect: () => ({ width: 600, height: 800 }),
    parentElement: { ekli, append(el) { ekli.push(el); el.isConnected = true; } } };
}
const cizgi = (id, ek, pts) => ({ id, color: "#123", width: 2, points: pts, ...ek });
const kare = (x, y, n = 10) => Array.from({ length: n }, (_, i) => [x + i * 3, y + (i % 2) * 2, 0.5]);

// ---------- 2.5 kement süzgeci ----------
{
  kontrol("ayar yoksa her tür seçilir", JSON.stringify(kementSuzgeci(null)) === JSON.stringify({ murekkep: true, fosforlu: true, sekil: true, nesne: true }));
  kontrol("eksik ayar: yalnız kapatılan kapalı", kementSuzgeci({ fosforlu: false }).fosforlu === false && kementSuzgeci({ fosforlu: false }).murekkep === true);
  kontrol("tür: fosforlu / şekil / mürekkep", secimTuru({ tool: "highlighter" }) === "fosforlu" && secimTuru({ tool: "pen", sekil: true }) === "sekil"
    && secimTuru({ tool: "pen" }) === "murekkep" && secimTuru({ tool: "kaligrafi" }) === "murekkep" && secimTuru({ tool: "pencil" }) === "murekkep");

  const sayfa = () => ({ size: { w: 600, h: 800 }, strokes: [
    cizgi("yazi", { tool: "pen" }, kare(100, 100)), cizgi("vurgu", { tool: "highlighter" }, kare(100, 140)),
    cizgi("sekil", { tool: "pen", sekil: true }, kare(100, 180)), cizgi("disarida", { tool: "pen" }, kare(400, 600))] });
  const kement = [[80, 80], [200, 80], [200, 220], [80, 220]];
  const dene = (ayar, suz = true, silent = false) => {
    const s = sayfa();
    const ink = new InkCanvas(tuval(), s, { gecmis: { undo: [], redo: [] }, kementSuzgeci: () => ayar });
    ink.lasso = kement.map((q) => q.slice());
    ink.finishLasso(silent, suz);
    return ink.selection ? [...ink.selection.ids].sort().join(",") : "yok";
  };
  kontrol("süzgeç yokken kement hepsini seçer (dışarıdaki hariç)", dene(null) === "sekil,vurgu,yazi", dene(null));
  kontrol("yalnız mürekkep: fosforlu ve şekil seçilmez", dene({ fosforlu: false, sekil: false }) === "yazi", dene({ fosforlu: false, sekil: false }));
  kontrol("yalnız fosforlu", dene({ murekkep: false, sekil: false }) === "vurgu", dene({ murekkep: false, sekil: false }));
  kontrol("yalnız şekil", dene({ murekkep: false, fosforlu: false }) === "sekil", dene({ murekkep: false, fosforlu: false }));
  kontrol("hiçbir şey eşleşmezse seçim yok", dene({ murekkep: false, fosforlu: false, sekil: false }) === "yok");
  kontrol("alanla silgi (silent) süzülmez", dene({ murekkep: false, fosforlu: false, sekil: false }, false, true) === "sekil,vurgu,yazi");
  kontrol("daireyle seç (suz=false) süzülmez", dene({ fosforlu: false }, false) === "sekil,vurgu,yazi");
  // Ayar store'dan da okunuyor (editör seçenek vermiyor).
  store.settings = { kementSuzgec: { murekkep: false, sekil: false } };
  const s = sayfa();
  const ink = new InkCanvas(tuval(), s, { gecmis: { undo: [], redo: [] } });
  ink.lasso = kement.map((q) => q.slice());
  ink.finishLasso(false, true);
  kontrol("ayar store.settings.kementSuzgec'ten okunuyor", ink.selection && [...ink.selection.ids].join(",") === "vurgu");
  delete store.settings;
  // Kement aracıyla gerçek olay akışı: onUp lasso → süzgeçli finishLasso
  const s2 = sayfa();
  const t2 = tuval();
  let bildirilen = undefined;
  const ink2 = new InkCanvas(t2, s2, { gecmis: { undo: [], redo: [] }, kementSuzgeci: () => ({ murekkep: false, sekil: false }),
    getTool: () => ({ tool: "lasso" }), toPageCoords: (e) => ({ x: e.clientX, y: e.clientY }), onSelection: (b) => { bildirilen = b; } });
  const ol = (tip, x, y) => ({ type: tip, pointerType: "pen", pointerId: 3, buttons: tip === "pointerup" ? 0 : 1, pressure: 0.5, clientX: x, clientY: y, timeStamp: 0, preventDefault() {} });
  ink2.onDown(ol("pointerdown", 80, 80));
  for (const [x, y] of [[200, 80], [200, 220], [80, 220], [80, 82]]) ink2.onMove(ol("pointermove", x, y));
  ink2.onUp(ol("pointerup", 80, 82));
  kontrol("kement aracı (onDown→onMove→onUp) süzgeci uyguluyor", ink2.selection && [...ink2.selection.ids].join(",") === "vurgu" && !!bildirilen);
}

// ---------- 2.4 kement çevirme ----------
{
  const egim = Array.from({ length: 12 }, (_, i) => [100 + i * 5, 100 + i * i * 0.5, 0.2 + i * 0.05, 0.3]);
  const sayfa = { size: { w: 600, h: 800 }, strokes: [cizgi("a", { tool: "pencil" }, egim), cizgi("b", { tool: "dolma", width: 4 }, kare(120, 160)), cizgi("c", { tool: "pen" }, kare(400, 600))] };
  const gecmis = { undo: [], redo: [] };
  let degisim = 0;
  const ink = new InkCanvas(tuval(), sayfa, { gecmis, onChange: () => degisim++ });
  ink.selection = { ids: new Set(["a", "b"]) };
  const once = ink.selectionBounds();
  const eskiA = sayfa.strokes[0];
  const eskiNoktalar = JSON.stringify(eskiA.points);
  const m = ink.flipSelection("x");
  const sonra = ink.selectionBounds();
  const a = sayfa.strokes.find((s) => s.id === "a");
  kontrol("yatay çevir: seçimin kutusu yerinde", Math.abs(once.x - sonra.x) < 0.11 && Math.abs(once.w - sonra.w) < 0.21 && Math.abs(once.y - sonra.y) < 0.01 && Math.abs(once.h - sonra.h) < 0.01,
    `${JSON.stringify(once)} → ${JSON.stringify(sonra)}`);
  kontrol("yatay çevir: ilk nokta sağa geçti, y aynı", Math.abs(a.points[0][0] - (2 * m.x - 100)) < 0.06 && a.points[0][1] === 100, `x ${a.points[0][0]} (merkez ${m.x})`);
  kontrol("basınç ve kurşun eğimi korunuyor", a.points.every((p, i) => p[2] === egim[i][2] && p[3] === 0.3));
  kontrol("seçilmeyen çizgiye dokunulmadı", JSON.stringify(sayfa.strokes[2].points) === JSON.stringify(kare(400, 600)));
  kontrol("geçmişteki eski çizgi yerinde değişmedi (kopyalandı)", a !== eskiA && JSON.stringify(eskiA.points) === eskiNoktalar);
  kontrol("tek Geri Al adımı + kaydedildi", gecmis.undo.length === 1 && degisim === 1);
  const b = sayfa.strokes.find((s) => s.id === "b");
  kontrol("dolma ucu aynalandı (40° → 140°)", b.ucAci === 140, String(b.ucAci));
  ink.flipSelection("x");
  const a2 = sayfa.strokes.find((s) => s.id === "a"), b2 = sayfa.strokes.find((s) => s.id === "b");
  kontrol("iki kez çevirince ilk hâl (noktalar ve dolma açısı)", JSON.stringify(a2.points) === eskiNoktalar && b2.ucAci === 40);
  ink.flipSelection("y");
  const a3 = sayfa.strokes.find((s) => s.id === "a");
  kontrol("dikey çevir: x aynı, y aynalandı", a3.points[0][0] === 100 && a3.points[0][1] > a3.points[a3.points.length - 1][1]);
  ink.undo();
  kontrol("Geri Al dikey çevirmeyi geri alıyor", JSON.stringify(sayfa.strokes.find((s) => s.id === "a").points) === eskiNoktalar);
  ink.selection = null;
  kontrol("seçim yokken çevir hiçbir şey yapmıyor", ink.flipSelection("x") === null);
}

// ---------- 1.1 + 1.3 kaligrafi ucu ----------
const yatayCizgi = (ek) => ({ tool: "kaligrafi", color: "#123", width: 8, points: Array.from({ length: 21 }, (_, i) => [100 + i * 5, 200, 0.5]), ...ek });
const yBoyu = (s) => { const zs = kaligrafiParcalari(s).zarflar; let y0 = Infinity, y1 = -Infinity; for (const z of zs) for (const p of z) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } return y1 - y0; };
{
  const dik = yBoyu(yatayCizgi({ ucAci: 90, kontrast: 0.85 }));
  const paralel = yBoyu(yatayCizgi({ ucAci: 0, kontrast: 0.85 }));
  kontrol("uca dik giden çizgi kalın (uç genişliği)", Math.abs(dik - 8) < 0.01, dik.toFixed(2));
  kontrol("uç yönünde giden çizgi ince (genişlik × (1 − kontrast))", Math.abs(paralel - 8 * 0.15) < 0.01, paralel.toFixed(2));
  const kontrastsiz = yBoyu(yatayCizgi({ ucAci: 0, kontrast: 0 }));
  kontrol("kontrast 0: kare uç, her yönde aynı kalınlık", Math.abs(kontrastsiz - 8) < 0.01, kontrastsiz.toFixed(2));
  const egik = yBoyu(yatayCizgi({ ucAci: 30, kontrast: 0.85 }));
  const beklenen = 8 * Math.sin(30 * Math.PI / 180) + 1.2 * Math.cos(30 * Math.PI / 180);
  kontrol("30° uç: kalınlık W·sin30 + ince·cos30", Math.abs(egik - beklenen) < 0.02, `${egik.toFixed(2)} ≈ ${beklenen.toFixed(2)}`);

  // Düz kesik uç: çizginin başı ucun kendisi (köşeler keskin, yuvarlak değil).
  const p = kaligrafiParcalari(yatayCizgi({ ucAci: 90, kontrast: 0.85 }));
  const ilkUc = p.uclar[0];
  const ilkZarf = p.zarflar[0];
  const icerir = (z, q) => z.some((r) => Math.hypot(r[0] - q[0], r[1] - q[1]) < 1e-9);
  kontrol("baş: ucun dikdörtgen köşeleri zarfın köşesi (düz kesik)", ilkUc.filter((q) => icerir(ilkZarf, q)).length >= 2, `${ilkUc.filter((q) => icerir(ilkZarf, q)).length} köşe`);

  // Tek dolgu: saydam renkte üst üste binen parçalar koyulaşmasın.
  const c = kayitci();
  drawStroke(c, yatayCizgi({ ucAci: 40, kontrast: 0.85, alpha: 0.5 }));
  const dolgular = c.olaylar.filter((o) => o[0] === "fill");
  kontrol("tek dolgu (nonzero), opaklık uygulanıyor, çizgi (stroke) yok", dolgular.length === 1 && dolgular[0][1] === "nonzero" && Math.abs(dolgular[0][2] - 0.5) < 1e-9 && !c.olaylar.some((o) => o[0] === "stroke"),
    `dolgu ${dolgular.length}, alfa ${dolgular[0] && dolgular[0][2]}`);
  // Zarfların hepsi aynı yönde (nonzero birleşimi delik bırakmasın).
  const egri = { tool: "kaligrafi", color: "#123", width: 8, ucAci: 40, kontrast: 0.85, points: Array.from({ length: 40 }, (_, i) => { const a = i / 39 * Math.PI * 1.7; return [Math.round((300 + Math.cos(a) * 40) * 10) / 10, Math.round((300 + Math.sin(a) * 25) * 10) / 10, 0.5]; }) };
  const alanlar = kaligrafiParcalari(egri).zarflar.map((z) => { let t = 0; for (let i = 0, j = z.length - 1; i < z.length; j = i++) t += (z[j][0] + z[i][0]) * (z[j][1] - z[i][1]); return t; });
  kontrol("bütün zarflar aynı yönde (delik yok)", alanlar.every((x) => x > 0) || alanlar.every((x) => x < 0), `${alanlar.length} zarf`);

  // Aynalanmış kaligrafi: uç açısı da aynalanınca süpürülen alan aynı (gerçek ayna görüntüsü).
  const alanTop = (s) => kaligrafiParcalari(s).zarflar.reduce((t, z) => { let a = 0; for (let i = 0, j = z.length - 1; i < z.length; j = i++) a += (z[j][0] + z[i][0]) * (z[j][1] - z[i][1]); return t + Math.abs(a) / 2; }, 0);
  const ayna = aynala(egri, "x", 300, 300);
  const yanlisAyna = { ...ayna, ucAci: egri.ucAci };
  const fark = Math.abs(alanTop(ayna) - alanTop(egri)) / alanTop(egri);
  const yanlisFark = Math.abs(alanTop(yanlisAyna) - alanTop(egri)) / alanTop(egri);
  kontrol("aynalanan kaligrafi ucu da aynalanıyor (alan aynı)", ayna.ucAci === 140 && fark < 0.002 && yanlisFark > fark * 5, `fark %${(fark * 100).toFixed(3)}, açı aynalanmasa %${(yanlisFark * 100).toFixed(2)}`);

  // Ayar: çizgide yoksa store.settings.kaligrafi, o da yoksa varsayılan.
  kontrol("varsayılan uç 40°, kontrast 0.85", JSON.stringify(kaligrafiAyari({})) === JSON.stringify({ aci: 40, kontrast: 0.85 }));
  store.settings = { kaligrafi: { aci: 200, kontrast: 2 } };
  kontrol("ayar sınırlanıyor (200° → 20°, kontrast ≤ 0.95)", JSON.stringify(kaligrafiAyari({})) === JSON.stringify({ aci: 20, kontrast: 0.95 }));
  kontrol("çizginin kendi açısı ayardan önce gelir", kaligrafiAyari({ ucAci: 70, kontrast: 0.5 }).aci === 70);

  // Yazarken: ayar çizgiye yazılıyor (sonradan değişince eski yazı bozulmasın).
  store.settings = { kaligrafi: { aci: 55, kontrast: 0.7 } };
  const sayfa = { size: { w: 600, h: 800 }, strokes: [] };
  const ink = new InkCanvas(tuval(), sayfa, { gecmis: { undo: [], redo: [] }, getTool: () => ({ tool: "kaligrafi", color: "#123", width: 8 }),
    toPageCoords: (e) => ({ x: e.clientX, y: e.clientY }), karalamaSilme: () => true });
  const ol = (tip, x, y) => ({ type: tip, pointerType: "pen", pointerId: 4, buttons: tip === "pointerup" ? 0 : 1, pressure: 0.5, clientX: x, clientY: y, timeStamp: 0, preventDefault() {} });
  ink.onDown(ol("pointerdown", 100, 100));
  for (let i = 1; i <= 20; i++) ink.onMove(ol("pointermove", 100 + i * 4, 100 + Math.sin(i / 3) * 10));
  ink.onUp(ol("pointerup", 180, 100));
  const yazilan = sayfa.strokes[0];
  kontrol("kaligrafi çizgisi uç açısı ve kontrastla kaydedildi", yazilan && yazilan.tool === "kaligrafi" && yazilan.ucAci === 55 && yazilan.kontrast === 0.7, yazilan && JSON.stringify({ ucAci: yazilan.ucAci, kontrast: yazilan.kontrast }));
  store.settings = { kaligrafi: { aci: 10, kontrast: 0.2 } };
  kontrol("ayar değişince yazılmış çizgi kendi açısında kalıyor", kaligrafiAyari(yazilan).aci === 55);
  delete store.settings;
  // El yazısı boyunda kaligrafi "mmm" karalama sayılmamalı.
  const mmm = [];
  for (let k = 0; k < 3; k++) for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI; mmm.push([100 + k * 16 + i * 16 / 12, 120 - Math.sin(a) * 14, 0.5]); }
  kontrol("kaligrafiyle 'mmm' karalama sayılmıyor", __ic.karalamaMi(mmm, 8) === false);
  kontrol("silgi yarıçapı kaligrafide genişliğin yarısı", __ic.cizgiYariGenisligi({ tool: "kaligrafi", width: 8, points: mmm }) === 4);
}

// ---------- 12.4 uç önizlemesi (hover) ----------
{
  const g1 = hoverGorunumu({ tool: "pen", color: "#FF0000", width: 2 }, 1, null, null);
  kontrol("jel 0.5 mm: ekranda en az 4 px nokta", g1.stil.width === "4px" && g1.stil.marginLeft === "-2px", g1.stil.width);
  const g2 = hoverGorunumu({ tool: "pen", color: "#FF0000", width: 6 }, 2, null, null);
  kontrol("büyütmede gerçek kalınlık (6 birim)", g2.stil.width === "6px" && /rgba\(255,0,0/.test(g2.stil.background), g2.stil.background);
  const g3 = hoverGorunumu({ tool: "eraser" }, 1, { size: 20 }, null);
  kontrol("silgi: yarıçap kadar halka (çap 40)", g3.stil.width === "40px" && /solid/.test(g3.stil.border));
  const g4 = hoverGorunumu({ tool: "kaligrafi", color: "#000", width: 10 }, 1, null, { aci: 35, kontrast: 0.8 });
  kontrol("kaligrafi: uç açısıyla dönen ince dikdörtgen", g4.donus === 35 && g4.stil.width === "10px" && Math.abs(parseFloat(g4.stil.height) - 2) < 1e-9, `${g4.stil.width}×${g4.stil.height} ${g4.donus}°`);
  const g5 = hoverGorunumu({ tool: "highlighter", color: "#FFD60A", width: 10 }, 1, null, null);
  kontrol("fosforlu: kalınlık × 2.4 boyunda şerit", g5.stil.height === "24px" && parseFloat(g5.stil.width) < 24);

  const elemanlar = [];
  globalThis.document = { createElement: () => { const el = { style: {}, dataset: {}, siniflar: new Set(), setAttribute() {},
    classList: { add(c) { el.siniflar.add(c); }, remove(c) { el.siniflar.delete(c); }, contains(c) { return el.siniflar.has(c); } } }; elemanlar.push(el); return el; } };
  const t = tuval();
  let arac = { tool: "pen", color: "#172A45", width: 3 };
  const ink = new InkCanvas(t, { size: { w: 600, h: 800 }, strokes: [] }, { gecmis: { undo: [], redo: [] }, getTool: () => arac,
    toPageCoords: (e) => ({ x: e.clientX, y: e.clientY }) });
  const hav = (x, y, ek = {}) => ({ pointerType: "pen", pointerId: 9, buttons: 0, pressure: 0, clientX: x, clientY: y, timeStamp: 0, preventDefault() {}, ...ek });
  t.dinle.pointermove(hav(120, 240));
  const el = t.parentElement.ekli[0];
  kontrol("havadaki kalem: önizleme sayfa katmanına eklendi ve görünüyor", !!el && el.className === "kalem-hover" && el.siniflar.has("gorunur"));
  kontrol("konum ucun altında (translate)", el.style.transform === "translate(120px, 240px)", el.style.transform);
  t.dinle.pointermove(hav(130, 250));
  kontrol("yeni öğe açılmıyor, yalnız konum değişiyor", t.parentElement.ekli.length === 1 && el.style.transform === "translate(130px, 250px)");
  t.dinle.pointerdown({ ...hav(130, 250), buttons: 1, pressure: 0.4 });
  kontrol("kalem kâğıda değince önizleme kayboluyor", !el.siniflar.has("gorunur"));
  t.dinle.pointerup({ ...hav(130, 250) });
  t.dinle.pointermove(hav(140, 260));
  kontrol("kalkınca yeniden görünüyor", el.siniflar.has("gorunur"));
  t.dinle.pointerdown({ pointerType: "touch", pointerId: 2, buttons: 1, clientX: 10, clientY: 10, preventDefault() {} });
  kontrol("parmak dokununca da kayboluyor", !el.siniflar.has("gorunur"));
  t.dinle.pointermove({ pointerType: "mouse", pointerId: 1, buttons: 0, clientX: 50, clientY: 50, preventDefault() {} });
  kontrol("fare gezinmesi önizleme göstermiyor (yalnız Pencil)", !el.siniflar.has("gorunur"));
  t.dinle.pointermove(hav(140, 260));
  t.dinle.pointerleave(hav(700, 260));
  kontrol("tuvalden çıkınca kayboluyor", !el.siniflar.has("gorunur"));
  arac = { tool: "lasso" };
  t.dinle.pointermove(hav(140, 260));
  kontrol("kementte önizleme yok", !el.siniflar.has("gorunur"));
  arac = { tool: "pen", color: "#172A45", width: 3 };
  store.settings = { hoverOnizleme: false };
  t.dinle.pointermove(hav(140, 260));
  kontrol("Uç Önizlemesi kapalıyken gösterilmiyor", !el.siniflar.has("gorunur"));
  delete store.settings;
  arac = { tool: "eraser" };
  ink.options.eraser = () => ({ size: 30 });
  t.dinle.pointermove(hav(140, 260));
  kontrol("silgiye geçince görünüş yenileniyor (çap 60)", el.siniflar.has("gorunur") && el.style.width === "60px" && el.dataset.uc === "eraser", el.style.width);
  ink.hoverGizle();
}

console.log(hata ? `\n${hata} hata` : "\nHepsi geçti");
process.exitCode = hata ? 1 : 0;
