// Yeni uçlar testi (web/js/ink.js, P1 1.3): sulu boya, sim kalem, yağlı boya.
// - önbellekli Path2D çizimi önbelleksiz (ctx'e doğrudan) çizimle komut komut aynı (ekran = dışa aktarma)
// - sim parıltıları ve yağlı boyanın kenarı tohumlu: her çizimde aynı, taşınınca taşınıyor, uca nokta
//   eklenince önceki desen değişmiyor
// - boyama uçları karalama silmez, basılı tutunca şekle dönmez; sim/yağlı sadeleştirilmez
// - tahmini uç (getPredictedEvents) yalnız canlı çizimde, kayda girmiyor; kaligrafi önbelleğini bozmuyor
// Çalıştır (repo kökünden):  node test/kalem-boya-testi.mjs     Hepsi ✓ olmalı.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const kok = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
let src = fs.readFileSync(path.join(kok, "web", "js", "ink.js"), "utf8");
let sayac = 0;
globalThis.__inkStub = {
  uid: () => "id" + (++sayac),
  store: { settings: {} },
  yaziyiCozumle: () => ({ kelimeler: [] }),
  yaziDonusumleri: () => new Map(),
  noktalariDonustur: (p) => p,
  kalemSuzgeci: () => null
};
src = src.replace(/^import .*$/gm, "");
src = "const { uid, store, yaziyiCozumle, yaziDonusumleri, noktalariDonustur, kalemSuzgeci } = globalThis.__inkStub;\n" + src;
src += "\nexport const __ic = { karalamaMi, suluYaricap, cizgiYariGenisligi };\n";
globalThis.window = { devicePixelRatio: 1 };
globalThis.requestAnimationFrame = () => 1;
class KayitYolu {
  constructor(diger) { this.k = diger && diger.k ? diger.k.slice() : []; }
  moveTo(...a) { this.k.push(["M", ...a]); } lineTo(...a) { this.k.push(["L", ...a]); }
  bezierCurveTo(...a) { this.k.push(["C", ...a]); } arc(...a) { this.k.push(["A", ...a]); }
  closePath() { this.k.push(["Z"]); } quadraticCurveTo(...a) { this.k.push(["Q", ...a]); } rect(...a) { this.k.push(["R", ...a]); }
}
globalThis.Path2D = KayitYolu;
const M = await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));
const { InkCanvas, drawStroke, simNoktalari, yagliOlcu, BOYA_UCLARI, __ic } = M;

let hata = 0;
const kontrol = (ad, kosul, ek = "") => { console.log((kosul ? "✓ " : "✗ ") + ad + (ek ? "   " + ek : "")); if (!kosul) hata++; };

/**
 * drawStroke'un boyama işlemleri sırasıyla: [işlem, renk, opaklık, kalınlık, yol komutları].
 * Path2D varken yol fill/stroke'a verilir; yokken beginPath'ten sonra ctx'e kurulur.
 */
function islemler(stroke, path2d) {
  const eski = globalThis.Path2D;
  globalThis.Path2D = path2d ? KayitYolu : undefined;
  const ops = [], yollar = [];
  let acik = [];
  const durum = { globalAlpha: 1, fillStyle: "#000", strokeStyle: "#000", lineWidth: 1, lineCap: "round", lineJoin: "round", globalCompositeOperation: "source-over", canvas: null };
  const ctx = new Proxy(durum, {
    get: (t, ad) => {
      if (ad in t) return t[ad];
      if (ad === "beginPath") return () => { acik = []; };
      if (ad === "fill" || ad === "stroke") return (a) => {
        const k = a && a.k ? a.k : acik;
        if (a && a.k) yollar.push(a);
        ops.push([ad, String(ad === "fill" ? t.fillStyle : t.strokeStyle), +t.globalAlpha.toFixed(6), ad === "stroke" ? t.lineWidth : 0, JSON.stringify(k)]);
      };
      const harf = { moveTo: "M", lineTo: "L", bezierCurveTo: "C", arc: "A", closePath: "Z", quadraticCurveTo: "Q", rect: "R" }[ad];
      if (harf) return (...a) => acik.push([harf, ...a]);
      return () => ({});
    },
    set: (t, ad, v) => { t[ad] = v; return true; }
  });
  try { drawStroke(ctx, stroke); } finally { globalThis.Path2D = eski; }
  return { ops, yollar, k: JSON.stringify(ops) };
}

const yazi = (tool, ek = {}, n = 70, dx = 0, dy = 0) => ({ id: tool + n, tool, color: "#2a6fdb", width: ek.width || 10, pressure: false, ...ek,
  points: Array.from({ length: n }, (_, i) => {
    const a = (i / (n - 1)) * Math.PI * 3;
    return [Math.round((200 + Math.cos(a) * 30 + i * 2 + dx) * 10) / 10, Math.round((300 + Math.sin(a) * 25 + dy) * 10) / 10, Math.round((0.3 + 0.4 * Math.abs(Math.sin(i / 7))) * 100) / 100];
  }) });

// ---------- önbellekli = önbelleksiz (ekranda ve dışa aktarmada aynı) ----------
for (const [ad, s] of [["sulu", yazi("sulu")], ["sulu (basınçlı)", yazi("sulu", { pressure: true })], ["sim", yazi("sim", { width: 3 })],
  ["sim (basınçlı)", yazi("sim", { width: 3, pressure: true })], ["yağlı", yazi("yagli", { width: 12 })], ["yağlı (basınçlı)", yazi("yagli", { width: 12, pressure: true })],
  ["sim (opaklık %60)", yazi("sim", { width: 4, alpha: 0.6 })], ["sulu (2 nokta)", { ...yazi("sulu"), points: [[10, 10, 0.5], [30, 12, 0.5]] }]]) {
  const yok = islemler(s, false), ilk = islemler(s, true), ikinci = islemler(s, true);
  kontrol(`${ad}: önbellekli çizim önbelleksizle aynı (${yok.ops.length} işlem)`, yok.ops.length >= 2 && ilk.k === yok.k && ikinci.k === yok.k);
  kontrol(`${ad}: ikinci çizimde aynı Path2D (yeniden hesap yok)`, ilk.yollar.length > 0 && ilk.yollar.length === ikinci.yollar.length && ilk.yollar.every((y, i) => y === ikinci.yollar[i]));
  const koyu = islemler({ ...s, color: "#ffffff" }, true);
  kontrol(`${ad}: renk kopyası ({...stroke}, koyu sayfa) aynı yolu kullanıyor`, koyu.yollar.every((y, i) => y === ilk.yollar[i]));
}
{
  // Canlı çizgi: nokta nokta büyürken her adımda önbellekli = baştan hesap.
  for (const tool of ["sulu", "sim", "yagli"]) {
    const kaynak = yazi(tool, { width: tool === "sim" ? 3 : 10, pressure: true }).points;
    const canli = { id: "c-" + tool, tool, color: "#c33", width: tool === "sim" ? 3 : 10, pressure: true, points: kaynak.slice(0, 2) };
    let farkli = 0;
    for (let i = 2; i <= kaynak.length; i++) {
      if (islemler(canli, true).k !== islemler({ ...canli, points: canli.points.map((p) => p.slice()) }, false).k) farkli++;
      if (i < kaynak.length) canli.points.push(kaynak[i]);
    }
    kontrol(`canlı ${tool}: ${kaynak.length - 1} adımın hepsinde önbellekli = baştan hesap`, farkli === 0, `${farkli} farklı`);
  }
}

// ---------- görünüş: saydamlık, kenar, opaklık ----------
{
  const su = islemler(yazi("sulu"), true).ops;
  const govde = su.find((o) => o[0] === "fill"), kenar = su.find((o) => o[0] === "stroke");
  kontrol("sulu: gövde saydam (opaklık 0.30), kenarda ikinci kat (kenar çizgisi)", govde && govde[2] === 0.3 && kenar && kenar[2] > 0.2 && kenar[3] > 0.5, JSON.stringify([govde && govde[2], kenar && kenar[2], kenar && kenar[3]]));
  const su60 = islemler(yazi("sulu", { alpha: 0.5 }), true).ops.find((o) => o[0] === "fill");
  kontrol("sulu: kalem opaklığı da çarpılıyor (%50 → 0.15)", su60[2] === 0.15);
  const ya = islemler(yazi("yagli", { width: 12 }), true).ops;
  kontrol("yağlı: gövde opak (1), üstünde koyu ve açık kıl izleri", ya[0][0] === "fill" && ya[0][2] === 1 && ya.filter((o) => o[0] === "stroke").length === 2
    && ya[1][1] !== ya[2][1] && ya[1][1].startsWith("rgb("), ya.map((o) => o.slice(0, 4).join(" ")).join(" | "));
  const si = islemler(yazi("sim", { width: 3 }), true).ops;
  kontrol("sim: renkli çizgi + 3 renk grubunda parıltı (beyaz, açık, koyu)", si[0][0] === "stroke" && si.filter((o) => o[0] === "fill").length === 3 && si[1][1] === "#ffffff");
}

// ---------- sim parıltıları: tohumlu ----------
{
  const s = yazi("sim", { width: 3 });
  const a = simNoktalari(s), b = simNoktalari({ ...s, points: s.points.map((p) => p.slice()) });
  kontrol(`sim: parıltılar her çizimde aynı yerde (${a.length} parıltı)`, a.length > 50 && JSON.stringify(a) === JSON.stringify(b));
  const t = simNoktalari({ ...s, points: s.points.map((p) => [Math.round((p[0] + 37.3) * 10) / 10, Math.round((p[1] - 12.1) * 10) / 10, p[2]]) });
  const enKotu = Math.max(...a.map((p, i) => Math.hypot(t[i][0] - p[0] - 37.3, t[i][1] - p[1] + 12.1)));
  kontrol("sim: çizgi taşınınca parıltılar da aynı kadar taşınıyor (desen aynı)", t.length === a.length && enKotu < 1e-6 && a.every((p, i) => p[2] === t[i][2] && p[3] === t[i][3]), "sapma " + enKotu.toExponential(1));
  const kisa = simNoktalari({ ...s, points: s.points.slice(0, 40) });
  kontrol("sim: uca nokta eklenince önceki parıltılar değişmiyor (canlı çizimde zıplama yok)", JSON.stringify(a.slice(0, kisa.length)) === JSON.stringify(kisa));
  // Silgi ortadan kesince: kalan parçanın (ilk parçası hariç) parıltıları yerinde.
  const parca = simNoktalari({ ...s, points: s.points.slice(30) });
  const asil = new Set(a.map((p) => p.map((v) => (typeof v === "number" ? v.toFixed(6) : v)).join(",")));
  const kalan = parca.filter((p) => asil.has(p.map((v) => (typeof v === "number" ? v.toFixed(6) : v)).join(","))).length;
  kontrol("sim: silgi kesince kalan parçanın parıltıları yerinde (≥%95)", kalan / parca.length >= 0.95, `${kalan}/${parca.length}`);
  const k = simNoktalari({ ...s, id: "baska" });
  kontrol("sim: kimlik değişse de (çoğalt, kes-yapıştır) aynı desen", JSON.stringify(k) === JSON.stringify(a));
  const yo = a.length / s.points.reduce((t, p, i) => t + (i ? Math.hypot(p[0] - s.points[i - 1][0], p[1] - s.points[i - 1][1]) : 0), 0);
  kontrol("sim: yoğunluk 3 birim kalınlıkta ~0.6 parıltı / birim", yo > 0.45 && yo < 0.75, yo.toFixed(2));
  kontrol("sim: parıltılar çizginin içinde ya da kıyısında (±0.4 kalınlık + yarıçap)", a.every((p) => p[2] <= 3 * 0.23 + 1e-9 && p[2] >= 0.24));
}

// ---------- yağlı boya: tohumlu pürüzlü kenar ----------
{
  const s = yazi("yagli", { width: 12 });
  const o1 = yagliOlcu(s), o2 = yagliOlcu({ ...s, points: s.points.map((p) => [p[0] + 50, p[1] + 20, p[2]]) });
  kontrol("yağlı: kenar her çizimde ve taşınınca aynı", JSON.stringify(o1) === JSON.stringify(o2));
  const fark = o1.radSol.slice(6, -6).map((r, i) => Math.abs(r - o1.radSag[i + 6]));
  kontrol("yağlı: iki kenar ayrı ayrı pürüzlü (sol ≠ sağ, en çok %14 sapma)", Math.max(...fark) > 0.2 && o1.radSol.every((r, i) => r / o1.radSag[i] <= 1.14 / 0.86 + 1e-9 && r / o1.radSag[i] >= 0.86 / 1.14 - 1e-9), "en büyük fark " + Math.max(...fark).toFixed(2) + ", en büyük yarıçap " + Math.max(...o1.radSol).toFixed(2));
}

// ---------- davranış: karalama, basılı tut, sadeleştirme ----------
function tuval() {
  const dinle = {};
  return { style: {}, width: 0, height: 0, dinle, getContext: () => new Proxy({}, { get: () => () => ({}), set: () => true }), addEventListener(ad, f) { dinle[ad] = f; },
    setPointerCapture() {}, releasePointerCapture() {}, getBoundingClientRect: () => ({ width: 600, height: 800 }), parentElement: { append() {} } };
}
const zikzak = () => { const o = []; for (let i = 0; i <= 8; i++) for (let j = 0; j < 8; j++) { const t = j / 8, x0 = 100 + (i % 2 ? 160 : 0), x1 = 100 + ((i + 1) % 2 ? 160 : 0); o.push([x0 + (x1 - x0) * t, 100 + (i + t) * 30 / 8, 0.5]); } return o; };
kontrol("algılayıcı bu zikzakı karalama sayıyor (deneme geçerli)", __ic.karalamaMi(zikzak(), 3));
for (const [tool, silmeli] of [["pen", true], ["sim", true], ["sulu", false], ["yagli", false]]) {
  const sayfa = { size: { w: 600, h: 800 }, strokes: [{ id: "yazi", tool: "pen", color: "#000", width: 2, points: Array.from({ length: 30 }, (_, i) => [110 + i * 5, 110 + (i % 3) * 3, 0.5]) }] };
  const ink = new InkCanvas(tuval(), sayfa, { gecmis: { undo: [], redo: [] }, karalamaSilme: () => true });
  ink.live = { id: "k", tool, color: "#c33", width: 3, pressure: false, points: zikzak() };
  ink.finishLive();
  const kaldi = sayfa.strokes.some((s) => s.id === "yazi");
  kontrol(`${tool} ile zikzak: ${silmeli ? "altındaki yazıyı siler" : "yazıyı SİLMEZ (boyama), çizgi kalır"}`, silmeli ? !kaldi : kaldi && sayfa.strokes.length === 2);
}
{
  const ham = Array.from({ length: 60 }, (_, i) => [100 + i * 1.3, 200 + Math.sin(i / 3) * 0.08, 0.5]);
  for (const [tool, korunur] of [["sim", true], ["yagli", true], ["sulu", true], ["pen", false]]) {
    const sayfa = { size: { w: 600, h: 800 }, strokes: [] };
    const ink = new InkCanvas(tuval(), sayfa, { gecmis: { undo: [], redo: [] } });
    ink.live = { id: "s", tool, color: "#c33", width: 3, pressure: false, points: ham.map((p) => p.slice()) };
    ink.finishLive();
    const n = sayfa.strokes[0].points.length;
    kontrol(`${tool}: kayıtta ${korunur ? "sadeleştirilmez (desen noktalara bağlı)" : "sadeleştirilir"}`, korunur ? n === 60 : n < 60, `${n} nokta`);
  }
}
{
  globalThis.setTimeout = ((asil) => (f, ms) => asil(f, ms))(globalThis.setTimeout);
  for (const [tool, kurulur] of [["sulu", false], ["yagli", false], ["sim", true], ["pen", true]]) {
    const ink = new InkCanvas(tuval(), { size: { w: 600, h: 800 }, strokes: [] }, { gecmis: { undo: [], redo: [] }, shapeRecognition: () => true, holdDelay: () => 600 });
    ink.strokeStyle = { tool };
    ink.armHold([10, 10]);
    kontrol(`${tool}: basılı tut-şekil ${kurulur ? "kuruluyor" : "kurulmuyor (boyarken fırça durur)"}`, !!ink.holdTimer === kurulur);
    ink.disarmHold();
  }
}
// ---------- sulu boya uç incelmesi: uzunluğa bağlı (240 Hz ile 100 Hz aynı), kalkışta kaybolmuyor ----------
{
  const cizgi = (aralik, uzunluk = 80) => Array.from({ length: Math.round(uzunluk / aralik) + 1 }, (_, i) => [100 + i * aralik, 200, Math.round((0.2 + 0.7 * i * aralik / uzunluk) * 100) / 100]);
  const incelmeBoyu = (pts, w) => {
    const rad = __ic.suluYaricap({ points: pts, width: w, pressure: true });
    // Basınçla büyüyen yarıçapı incelmeden ayırmak için incelmesiz yarıçapa oranla ölç: ilk %90 noktası.
    const tam = pts.map((p) => (w * (0.4 + p[2] * 0.9)) / 2);
    let i = 0;
    while (i < rad.length && rad[i] < tam[i] * 0.9) i++;
    return { boy: pts[Math.min(i, pts.length - 1)][0] - pts[0][0], uc: rad[0] / tam[0], son: rad[rad.length - 1] / tam[tam.length - 1] };
  };
  for (const w of [8, 20]) {
    const a = incelmeBoyu(cizgi(3), w), b = incelmeBoyu(cizgi(1.25), w);
    kontrol(`sulu w=${w}: uç incelmesi 100 Hz (3 birim) ve 240 Hz (1.25 birim) örneklemede aynı boyda`, Math.abs(a.boy - b.boy) <= 3 && a.boy >= w * 0.8 && a.boy <= w * 1.6, `${a.boy.toFixed(1)} / ${b.boy.toFixed(1)} birim`);
    kontrol(`sulu w=${w}: iki uç da incelmiş (≤ %35)`, a.uc <= 0.35 && a.son <= 0.35 && b.uc <= 0.35 && b.son <= 0.35, [a.uc, a.son, b.uc, b.son].map((v) => v.toFixed(2)).join(" "));
  }
  // Kayıt: basınçlı düz sulu çizgi kalkışta noktalarını (ve incelmesini) koruyor.
  const sayfa = { size: { w: 600, h: 800 }, strokes: [] };
  const ink = new InkCanvas(tuval(), sayfa, { gecmis: { undo: [], redo: [] } });
  const ham = cizgi(1.25);
  ink.live = { id: "su", tool: "sulu", color: "#c33", width: 20, pressure: true, points: ham.map((p) => p.slice()) };
  const once = __ic.suluYaricap(ink.live);
  ink.finishLive();
  const sonra = __ic.suluYaricap(sayfa.strokes[0]);
  kontrol("sulu: kalkışta yarıçaplar birebir aynı (sadeleştirme uçları şişirmiyor)", JSON.stringify(once) === JSON.stringify(sonra), `${ham.length} → ${sayfa.strokes[0].points.length} nokta`);
}

// ---------- silgi isabeti ve seçim payı: görünen kenara göre ----------
{
  // Hafif dalgalı (yağlı boyanın kıl ucu gürültüsü komşu farkından tohumlanıyor; dümdüz çizgide hep aynı çıkardı).
  const duz = (tool, w, p) => ({ id: tool, tool, color: "#c33", width: w, pressure: true, points: Array.from({ length: 60 }, (_, i) => [100 + i * 2 + Math.round(Math.sin(i * 2.3) * 4) / 10, 200 + Math.round(Math.sin(i * 1.7) * 15) / 10, p]) });
  for (const [tool, p] of [["sulu", 0.95], ["yagli", 0.95], ["sulu", 0.5], ["yagli", 0.5]]) {
    const s = duz(tool, 20, p);
    const gorunen = tool === "sulu" ? Math.max(...__ic.suluYaricap(s)) + Math.max(0.5, 20 * 0.09) / 2 : Math.max(...yagliOlcu(s).radSol, ...yagliOlcu(s).radSag);
    const isabet = __ic.cizgiYariGenisligi(s);
    kontrol(`${tool} (basınç ${p}): silgi isabeti görünen kenarı kapsıyor`, isabet >= gorunen - 1e-9 && isabet <= gorunen * 1.2 + 0.5, `görünen ${gorunen.toFixed(2)} · isabet ${isabet.toFixed(2)} (eski ${(20 / 2).toFixed(2)})`);
  }
  kontrol("jel (pen): isabet eskisi gibi kalınlığın yarısı", __ic.cizgiYariGenisligi({ tool: "pen", width: 3, points: [[0, 0, 0.9], [5, 0, 0.9]] }) === 1.5);
  const sim = { id: "sim", tool: "sim", color: "#c33", width: 12, pressure: true, points: Array.from({ length: 200 }, (_, i) => [100 + i * 2, 200 + Math.sin(i / 5) * 6, 0.95]) };
  const sayfa = { size: { w: 600, h: 800 }, strokes: [sim, duz("pen", 3, 0.5)] };
  const ink = new InkCanvas(tuval(), sayfa, { gecmis: { undo: [], redo: [] } });
  ink.selection = { ids: new Set(["sim"]) };
  const b = ink.selectionBounds();
  const disarida = simNoktalari(sim).filter(([x, y, r, , yildiz]) => { const R = yildiz ? r * 2.4 : r * 1.25; return x - R < b.x || y - R < b.y || x + R > b.x + b.w || y + R > b.y + b.h; }).length;
  kontrol("sim: seçim kutusu parıltıları (yıldızlar dahil) kapsıyor", disarida === 0, `${disarida} parıltı dışarıda`);
  ink.selection = { ids: new Set(["pen"]) };
  const bp = ink.selectionBounds();
  const jp = sayfa.strokes[1].points;
  kontrol("jel: seçim payı eskisi gibi 10", Math.abs(bp.x - (Math.min(...jp.map((p) => p[0])) - 10)) < 1e-9 && Math.abs(bp.y - (Math.min(...jp.map((p) => p[1])) - 10)) < 1e-9);
  // Eski pay (10) ile kaç parıltı dışarıda kalıyordu: ölçüm için.
  const sx = sim.points.map((p) => p[0]), sy = sim.points.map((p) => p[1]);
  const e = { x: Math.min(...sx) - 10, y: Math.min(...sy) - 10, x1: Math.max(...sx) + 10, y1: Math.max(...sy) + 10 };
  const eskiDisari = simNoktalari(sim).filter(([x, y, r, , yildiz]) => { const R = yildiz ? r * 2.4 : r * 1.25; return x - R < e.x || y - R < e.y || x + R > e.x1 || y + R > e.y1; }).length;
  console.log(`  (bilgi: eski 10 payıyla ${eskiDisari} parıltı kutunun dışındaydı; yeni pay ${(b.x - Math.min(...sx)) * -1})`);
}

// ---------- sulu leke deseni: tuval ve renk başına bir kez ----------
{
  let kurulan = 0;
  const durum = { globalAlpha: 1, fillStyle: "#000", strokeStyle: "#000", lineWidth: 1, canvas: null };
  const ctx = new Proxy(durum, {
    get: (t, ad) => (ad in t ? t[ad] : ad === "createPattern" ? () => { kurulan++; return { setTransform() {} }; } : () => ({})),
    set: (t, ad, v) => { t[ad] = v; return true; }
  });
  const eskiDoc = globalThis.document;
  const tuvalYap = () => { const g = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }); return { width: 0, height: 0, getContext: () => g }; };
  globalThis.document = { createElement: () => tuvalYap() };
  try {
    for (let i = 0; i < 20; i++) drawStroke(ctx, yazi("sulu", {}, 20, i * 5));
    for (let i = 0; i < 5; i++) drawStroke(ctx, { ...yazi("sulu", {}, 20, i * 5), color: "#ff0000" });
  } finally { if (eskiDoc === undefined) delete globalThis.document; else globalThis.document = eskiDoc; }
  kontrol("sulu: 25 çizgi, 2 renk → leke deseni 2 kez kuruluyor (her çizgide değil)", kurulan === 2, `${kurulan} kez`);
}

kontrol("BOYA_UCLARI yalnız sulu ve yağlı",BOYA_UCLARI.size === 2 && BOYA_UCLARI.has("sulu") && BOYA_UCLARI.has("yagli"));

// ---------- tahmini uç (P1 1.14): yalnız ekranda, kayda girmez ----------
{
  const ayar = globalThis.__inkStub.store.settings;
  /** Kalemle bir çizgi: her harekette tahmin olayları (dx, dy ileri) verilir; tahmin kapalıysa getPredictedEvents yok. */
  function ciz(tool, { tahmin = true, ileri = 6, sayi = 2, uzak = false } = {}) {
    const t = tuval();
    const sayfa = { size: { w: 600, h: 800 }, strokes: [] };
    const ink = new InkCanvas(t, sayfa, { gecmis: { undo: [], redo: [] }, getTool: () => ({ tool, color: "#123", width: 3, desen: "kalp" }),
      toPageCoords: (e) => ({ x: e.clientX, y: e.clientY }), smoothing: () => 0 });
    const ev = (tip, x, y, tm, tahminli) => ({ type: tip, pointerId: 3, pointerType: "pen", pressure: 0.5, clientX: x, clientY: y, buttons: 1, timeStamp: tm,
      preventDefault() {}, getCoalescedEvents: () => [],
      ...(tahminli ? { getPredictedEvents: () => Array.from({ length: sayi }, (_, k) => ({ pointerType: "pen", pressure: 0, clientX: x + (uzak ? 40 : ileri) * (k + 1), clientY: y, timeStamp: tm + 4 * (k + 1) })) } : {}) });
    t.dinle.pointerdown(ev("pointerdown", 100, 200, 0));
    const anlik = [];
    for (let i = 1; i <= 40; i++) {
      t.dinle.pointermove(ev("pointermove", 100 + i * 3, 200 + Math.sin(i / 4) * 5, i * 8, tahmin));
      anlik.push({ n: ink.live.points.length, tahmin: ink.live.tahmin ? ink.live.tahmin.length : 0, ucX: ink.live.tahmin ? ink.live.tahmin[ink.live.tahmin.length - 1][0] : ink.live.points[ink.live.points.length - 1][0] });
    }
    t.dinle.pointerup(ev("pointerup", 220, 200, 400));
    return { ink, sayfa, anlik };
  }
  const acik = ciz("pen"), kapali = ciz("pen", { tahmin: false });
  const tahminli = acik.anlik.filter((a) => a.tahmin > 0).length;
  kontrol(`tahmin: ${tahminli}/40 harekette canlı uca 1–2 tahmini nokta`, tahminli >= 38 && acik.anlik.every((a) => a.tahmin <= 2));
  kontrol("tahmin: canlı noktalara karışmıyor (her adımda nokta sayısı tahminsizle aynı)", acik.anlik.every((a, i) => a.n === kapali.anlik[i].n));
  const ondeX = acik.anlik.reduce((t, a, i) => t + (a.ucX - kapali.anlik[i].ucX), 0) / acik.anlik.length;
  kontrol("tahmin: çizilen uç ortalama ~1 olay önde (gecikme azalıyor)", ondeX > 5, `ortalama ${ondeX.toFixed(1)} birim önde`);
  const s1 = acik.sayfa.strokes[0], s2 = kapali.sayfa.strokes[0];
  kontrol("tahmin: kaydedilen çizgi tahminsizle birebir aynı, 'tahmin' alanı yok", JSON.stringify(s1.points) === JSON.stringify(s2.points) && !("tahmin" in s1) && !("tahminSayisi" in s1));
  kontrol("tahmin: çizim sonrası canlı dizide geçici nokta kalmıyor", acik.anlik.length === 40 && !acik.ink.live);
  ayar.tahminiUc = false;
  kontrol("tahmin: ayar kapalıyken (Kalem > Yazma ayarları > Tahmini Uç) hiç yok", ciz("pen").anlik.every((a) => a.tahmin === 0));
  delete ayar.tahminiUc;
  kontrol("tahmin: desen kaleminde yok (damga titremesin)", ciz("desen").anlik.every((a) => a.tahmin === 0));
  kontrol("tahmin: ekranda 24 px'ten uzak tahmin atılıyor (dönüşte taşma kısa)", ciz("pen", { uzak: true }).anlik.every((a) => a.tahmin === 0));
  kontrol("tahmin: sulu boya / sim / yağlı / kaligrafide de var", ["sulu", "sim", "yagli", "kaligrafi"].every((u) => ciz(u).anlik.filter((a) => a.tahmin).length >= 38));

  // Kaligrafinin artımlı önbelleği: tahminli ve tahminsiz çizimler karışık gelince de her adımda baştan hesapla aynı.
  const kaynak = yazi("kaligrafi", { width: 6, pressure: true }).points;
  const canli = { id: "ck", tool: "kaligrafi", color: "#123", width: 6, pressure: true, ucAci: 40, kontrast: 0.85, points: kaynak.slice(0, 2) };
  let farkli = 0;
  for (let i = 2; i < kaynak.length; i++) {
    const tah = i % 3 ? [[kaynak[i][0] + 0.7, kaynak[i][1] + 0.4, kaynak[i - 1][2]], [kaynak[i][0] + 2.1, kaynak[i][1] + 0.9, kaynak[i - 1][2]]].slice(0, 1 + (i % 2)) : [];
    const n = canli.points.length;
    canli.tahminSayisi = tah.length;
    canli.points.push(...tah);
    const a = islemler(canli, true).k, b = islemler({ ...canli, tahminSayisi: 0, points: canli.points.map((p) => p.slice()) }, false).k;
    canli.points.length = n;
    delete canli.tahminSayisi;
    if (a !== b) farkli++;
    const c = islemler(canli, true).k, d = islemler({ ...canli, points: canli.points.map((p) => p.slice()) }, false).k;
    if (c !== d) farkli++;
    canli.points.push(kaynak[i]);
  }
  kontrol("tahmin + kaligrafi önbelleği: tahminli/tahminsiz her adımda baştan hesapla aynı", farkli === 0, `${farkli} farklı`);
}

console.log(hata ? `\n${hata} hata` : "\nHepsi geçti");
process.exitCode = hata ? 1 : 0;
