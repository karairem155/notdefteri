// "Yeniden Diz" testi (web/js/duzenle.js yaziDonusumleri diz kipi, P1 1.9): el yazısı kelimeleri verilen
// genişliğe göre satırlara yeniden akar. Ölçülenler: kelime sırası korunuyor mu, her satır genişliğe
// sığıyor mu, çizgili sayfada satırlar çizgiye oturuyor mu, paragraf korunuyor mu, Geri Al tek adım mı.
// Çalıştır (repo kökünden):  node test/yeniden-diz-testi.mjs     Hepsi ✓ olmalı.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const kok = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const D = await import("data:text/javascript;base64," + Buffer.from(fs.readFileSync(path.join(kok, "web", "js", "duzenle.js"), "utf8")).toString("base64"));

let hata = 0;
const kontrol = (ad, kosul, ek = "") => { console.log((kosul ? "✓ " : "✗ ") + ad + (ek ? "   " + ek : "")); if (!kosul) hata++; };

// ---------- sentetik el yazısı (gövde biriminde harfler; taban y = 0, y aşağı) ----------
const elips = (cx, cy, rx, ry, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = -Math.PI / 2 - (i / n) * Math.PI * 2; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
const HARF = {
  n: { c: [[[0, -1], [0, 0], [0, -0.6], [0.15, -0.95], [0.35, -1], [0.5, -0.8], [0.5, 0]]], g: 0.5 },
  m: { c: [[[0, -1], [0, 0], [0, -0.7], [0.15, -1], [0.3, -0.7], [0.3, 0], [0.3, -0.7], [0.45, -1], [0.6, -0.7], [0.6, 0]]], g: 0.6 },
  o: { c: [elips(0.25, -0.5, 0.25, 0.5)], g: 0.5 },
  a: { c: [elips(0.25, -0.5, 0.25, 0.5), [[0.5, -1], [0.5, 0]]], g: 0.5 },
  e: { c: [[[0, -0.5], [0.5, -0.5], [0.45, -0.8], [0.25, -1], [0.05, -0.85], [0, -0.5], [0.05, -0.15], [0.25, 0], [0.5, -0.1]]], g: 0.5 },
  l: { c: [[[0, -1.7], [0, 0]]], g: 0.05 },
  k: { c: [[[0, -1.7], [0, 0]], [[0.45, -1], [0, -0.45], [0.45, 0]]], g: 0.45 },
  u: { c: [[[0, -1], [0, -0.25], [0.15, 0], [0.35, 0], [0.5, -0.25], [0.5, -1], [0.5, 0]]], g: 0.5 },
  d: { c: [elips(0.25, -0.5, 0.25, 0.5), [[0.5, -1.7], [0.5, 0]]], g: 0.5 }
};
let tohum = 11;
const rnd = () => { tohum = (tohum * 16807) % 2147483647; return tohum / 2147483647 - 0.5; };
let sayac = 0;
const yogun = (poly, olcek) => {
  const o = [];
  for (let i = 1; i < poly.length; i++) {
    const [ax, ay] = poly[i - 1], [bx, by] = poly[i];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.08));
    for (let j = 0; j < n; j++) { const t = j / n; o.push([ax + (bx - ax) * t, ay + (by - ay) * t]); }
  }
  o.push(poly[poly.length - 1]);
  return o.map(([x, y]) => [(x + rnd() * 0.02) * olcek, (y + rnd() * 0.02) * olcek]);
};
function kelime(metin, x, taban, boy) {
  const strokes = [];
  let cx = x;
  for (const ch of metin) {
    const harf = HARF[ch];
    for (const poly of harf.c) strokes.push({ id: "s" + (++sayac), tool: "pen", width: 2, points: yogun(poly, boy).map(([px, py]) => [Math.round((cx + px) * 10) / 10, Math.round((taban + py) * 10) / 10, 0.5]) });
    cx += harf.g * boy + 0.22 * boy;
  }
  return { metin, strokes, son: cx - 0.22 * boy };
}
/** Satırlar: [[metin...], ...] — taban y'leri verilir; kelimeler arası 0.9 gövde. */
function yazi(satirlar, tabanlar, boy = 10, x0 = 60) {
  const kelimeler = [];
  satirlar.forEach((satir, i) => {
    let x = x0;
    for (const m of satir) { const k = kelime(m, x, tabanlar[i], boy); kelimeler.push(k); x = k.son + 0.9 * boy; }
  });
  return kelimeler;
}

const kutu = (pts) => ({ x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), y1: Math.max(...pts.map((p) => p[1])) });
/** Planı uygular; kelime başına yeni kutu ve tabanı (planın by'si) döndürür. */
function diz(kelimeler, ayar) {
  const strokes = kelimeler.flatMap((k) => k.strokes);
  const cozum = D.yaziyiCozumle(strokes);
  const plan = D.yaziDonusumleri(cozum, ayar);
  const sonuc = kelimeler.map((k) => {
    const pts = k.strokes.flatMap((s) => D.noktalariDonustur(s.points, plan.get(s.id)));
    return { metin: k.metin, ...kutu(pts), taban: plan.get(k.strokes[0].id).by };
  });
  return { cozum, plan, sonuc };
}
/** Okuma sırası: tabana göre satırlara böl, satır içinde x'e göre. */
function okumaSirasi(sonuc) {
  const satirlar = [];
  for (const k of sonuc.slice().sort((a, b) => a.taban - b.taban || a.x0 - b.x0)) {
    const s = satirlar.find((q) => Math.abs(q.taban - k.taban) < 0.5);
    if (s) s.k.push(k); else satirlar.push({ taban: k.taban, k: [k] });
  }
  satirlar.forEach((s) => s.k.sort((a, b) => a.x0 - b.x0));
  return satirlar;
}

const METIN = [["kalem", "elma", "ne", "dolu"], ["deme", "kale", "doku", "an"], ["kule", "neden", "mum", "elde"]];
const SAYFA = { w: 595, h: 842 };

// ---------- 1) dar genişlik: daha çok satır, sıra aynı, her satır sığıyor ----------
{
  const kelimeler = yazi(METIN, [120, 150, 180]);
  const sira = kelimeler.map((k) => k.metin).join(" ");
  const ilk = diz(kelimeler, { sayfa: SAYFA });
  const dz = D.dizGenislikAraligi(ilk.cozum, SAYFA.w);
  kontrol("çözüm: 3 satır, 12 kelime; genişlik aralığı mantıklı", ilk.cozum.satirlar.length === 3 && ilk.cozum.kelimeler.length === 12 && dz.alt < dz.varsayilan && dz.varsayilan <= dz.ust,
    `alt ${dz.alt.toFixed(1)} · varsayılan ${dz.varsayilan.toFixed(1)} · üst ${dz.ust.toFixed(1)}`);
  for (const oran of [0.35, 0.55, 0.8]) {
    const genislik = dz.varsayilan * oran;
    const { sonuc } = diz(kelimeler, { sayfa: SAYFA, diz: { genislik } });
    const satirlar = okumaSirasi(sonuc);
    const yeniSira = satirlar.flatMap((s) => s.k.map((k) => k.metin)).join(" ");
    const enSag = Math.max(...satirlar.filter((s) => s.k.length > 1).map((s) => s.k[s.k.length - 1].x1 - dz.sol));
    kontrol(`%${Math.round(oran * 100)} genişlik: kelime sırası aynı (${satirlar.length} satır)`, yeniSira === sira && satirlar.length > 3, yeniSira === sira ? "" : yeniSira);
    kontrol(`%${Math.round(oran * 100)} genişlik: çok kelimeli her satır genişliğe sığıyor`, enSag <= genislik + 0.6, `en geniş ${enSag.toFixed(1)} / ${genislik.toFixed(1)}`);
    kontrol(`%${Math.round(oran * 100)} genişlik: her satır yazının sol kenarından başlıyor`, satirlar.every((s) => Math.abs(s.k[0].x0 - dz.sol) < 0.6));
    // Açgözlü akış: bir satırın ilk kelimesi bir önceki satıra sığmıyor olmalı.
    let gereksiz = 0;
    for (let i = 1; i < satirlar.length; i++) {
      const onceki = satirlar[i - 1].k, ilkK = satirlar[i].k[0];
      const bosluk = onceki.length > 1 ? onceki[1].x0 - onceki[0].x1 : 9;
      if (onceki[onceki.length - 1].x1 + bosluk + (ilkK.x1 - ilkK.x0) <= dz.sol + genislik - 0.6) gereksiz++;
    }
    kontrol(`%${Math.round(oran * 100)} genişlik: gereksiz satır sonu yok`, gereksiz === 0, `${gereksiz}`);
    const aralar = satirlar.slice(1).map((s, i) => s.taban - satirlar[i].taban);
    kontrol(`%${Math.round(oran * 100)} genişlik: satır aralığı eşit`, Math.max(...aralar) - Math.min(...aralar) < 0.01, aralar.map((a) => a.toFixed(1)).join(" "));
  }
  // Varsayılan genişlik: satır sayısı korunur (kelimeler aynı satırlarda kalır).
  const v = okumaSirasi(diz(kelimeler, { sayfa: SAYFA, diz: { genislik: dz.varsayilan } }).sonuc);
  kontrol("varsayılan genişlikte satırlar aynı kalıyor (3 satır, 4'er kelime)", v.length === 3 && v.every((s) => s.k.length === 4), v.map((s) => s.k.length).join("+"));
  // En geniş: tek satıra (ya da en az satıra) toplanır, sayfa kenarını aşmaz.
  const g = okumaSirasi(diz(kelimeler, { sayfa: SAYFA, diz: { genislik: dz.ust } }).sonuc);
  const sagKenar = Math.max(...g.flatMap((s) => s.k.map((k) => k.x1)));
  kontrol("en geniş genişlikte daha az satır, sayfanın sağ kenar payını aşmıyor", g.length < 3 && sagKenar <= SAYFA.w - 4 + 0.6, `${g.length} satır, sağ ${sagKenar.toFixed(1)}`);
  // Sayfadan geniş istense de sayfaya sığar.
  const t = okumaSirasi(diz(kelimeler, { sayfa: SAYFA, diz: { genislik: 5000 } }).sonuc);
  kontrol("sayfadan geniş istenince sayfa kenarında kırılıyor", Math.max(...t.flatMap((s) => s.k.map((k) => k.x1))) <= SAYFA.w - 4 + 0.6);
}

// ---------- 1b) sayfaya sığmayan dar dizme: yazı en çok yarı boya iner (noktaya inmez) ----------
{
  const kelimeler = yazi(METIN, [120, 150, 180]);
  const { cozum } = diz(kelimeler, { sayfa: SAYFA });
  const dz = D.dizGenislikAraligi(cozum, SAYFA.w);
  const kisa = { w: 595, h: 260 };
  for (const cizgi of [null, { aralik: 32, ofset: -0.5 }]) {
    const plan = D.yaziDonusumleri(cozum, { sayfa: kisa, cizgi, diz: { genislik: dz.alt } });
    kontrol(`kısa sayfada en dar dizme${cizgi ? " (çizgili)" : ""}: boy yarının altına inmiyor`, plan.boy >= cozum.varsayilan.boy * 0.5 - 1e-9, `boy ${plan.boy.toFixed(2)} / ${cozum.varsayilan.boy.toFixed(2)}`);
  }
}

// ---------- 2) çizgili sayfa: satırlar çizgiye oturuyor, aralık çizginin katı ----------
{
  const kelimeler = yazi(METIN, [124, 156, 188], 9);
  const cizgi = { aralik: 32, ofset: -0.5 };
  const { cozum } = diz(kelimeler, { sayfa: SAYFA });
  const dz = D.dizGenislikAraligi(cozum, SAYFA.w);
  for (const aralik of [1.6, 2.4, 4.5]) {
    const { sonuc } = diz(kelimeler, { sayfa: SAYFA, cizgi, aralik, diz: { genislik: dz.varsayilan * 0.5 } });
    const satirlar = okumaSirasi(sonuc);
    const sapma = Math.max(...satirlar.map((s) => { const r = ((s.taban - cizgi.ofset) % 32 + 32) % 32; return Math.min(r, 32 - r); }));
    const adimlar = new Set(satirlar.slice(1).map((s, i) => Math.round((s.taban - satirlar[i].taban) * 100) / 100));
    kontrol(`çizgili (aralık ${aralik}×): ${satirlar.length} satırın tabanı çizgide, adım çizginin katı`, sapma < 0.01 && [...adimlar].every((a) => a % 32 === 0 && a >= 32), `sapma ${sapma.toFixed(3)}, adım ${[...adimlar].join(",")}`);
  }
  // Çarpanlı çizgi (Sayfa > Çizgi aralığı 1.5): 48'lik ızgara.
  const { sonuc } = diz(kelimeler, { sayfa: SAYFA, cizgi: { aralik: 48, ofset: -0.5 }, diz: { genislik: dz.varsayilan * 0.5 } });
  kontrol("çarpanlı çizgi (48): tabanlar 48'lik çizgide", okumaSirasi(sonuc).every((s) => { const r = ((s.taban + 0.5) % 48 + 48) % 48; return Math.min(r, 48 - r) < 0.01; }));
}

// ---------- 3) paragraf: boş satır korunuyor ----------
{
  const kelimeler = yazi([["kalem", "ele", "ne"], ["deme", "kale"], ["kule", "neden", "mum"]], [120, 150, 210]);   // 3. satırdan önce boş satır
  const { cozum } = diz(kelimeler, { sayfa: SAYFA });
  const dz = D.dizGenislikAraligi(cozum, SAYFA.w);
  const { sonuc } = diz(kelimeler, { sayfa: SAYFA, diz: { genislik: dz.ust } });
  const satirlar = okumaSirasi(sonuc);
  const kule = satirlar.findIndex((s) => s.k[0].metin === "kule");
  const adim = satirlar[1] ? satirlar[1].taban - satirlar[0].taban : 0;
  kontrol("paragraf: boş satırdan sonraki kelime yeni satırdan başlıyor", kule > 0 && satirlar[kule].k[0].metin === "kule", satirlar.map((s) => s.k.map((k) => k.metin).join(" ")).join(" / "));
  kontrol("paragraf: önceki paragraf tek satıra akmış (geniş)", satirlar[0].k.length === 5);
  const ara = kule > 0 ? satirlar[kule].taban - satirlar[kule - 1].taban : 0;
  kontrol("paragraf: arada bir boş satır (iki satır aralığı)", kule > 0 && ara > 1.5 * (cozum.varsayilan.aralik * cozum.varsayilan.boy) * 0.99, `ara ${ara.toFixed(1)}`);
}

// ---------- 3b) paragraf ölçüsü: araya yazılmış küçük kelime her satırı paragraf yapmıyor ----------
{
  // Doğrudan çözüm (satır tabanları elle): tabanlar arası 40; 155'teki satır 140'ın hemen altına sonradan yazılmış.
  const kel = (x0, taban, w = 40) => ({ ids: ["k" + x0 + "_" + taban], govde: 10, taban, ax: x0 + w / 2, x0, x1: x0 + w, cos: 1, sin: 0, rx0: -w / 2, rx1: w / 2, ry0: -10, ry1: 3, ayri: false, uyumsuz: false });
  const coz = (tabanlar) => {
    const satirlar = tabanlar.map((t) => ({ taban: t, kelimeler: [kel(50, t), kel(100, t), kel(150, t)] }));
    return { kelimeler: satirlar.flatMap((s) => s.kelimeler), satirlar, haric: [], H0: 10, satirArasi: 40, varsayilan: { boy: 10, aralik: 4, bosluk: 1 } };
  };
  const satirTabanlari = (tabanlar) => {
    const plan = D.yaziDonusumleri(coz(tabanlar), { diz: { genislik: 400 }, sayfa: SAYFA });
    return [...new Set([...plan.values()].map((d) => Math.round(d.by)))].sort((a, b) => a - b);
  };
  const duz = satirTabanlari([100, 140, 180, 220]);
  const araya = satirTabanlari([100, 140, 155, 195, 235]);
  kontrol("araya yazılmış kelime: paragraf yok, düz yazıyla aynı satır sayısı", araya.length === duz.length && araya.every((t, i) => t === duz[i]), `düz ${duz.join(",")} · araya ${araya.join(",")}`);
  // Çoğu aralığı boş satır olan yazı (liste gibi): dar aralık (0.5 × ortanca) hâlâ ölçü, boş satırlar korunur.
  const liste = satirTabanlari([100, 130, 190, 250]);
  // İlk iki satır tek satıra akar; sonra iki kez boş satır (satır adımı aralik × boy = 40 → 80).
  kontrol("boş satırlı liste (30 / 60 / 60): iki boş satır korunuyor", liste.length === 3 && liste[1] - liste[0] === 80 && liste[2] - liste[1] === 80, liste.join(","));
}

// ---------- 4) uygulama: Geri Al tek adım (ink.js yaziDuzenle*) ----------
{
  let src = fs.readFileSync(path.join(kok, "web", "js", "ink.js"), "utf8");
  globalThis.__inkStub = { uid: () => "u" + Math.random(), store: { settings: {} }, ...D, kalemSuzgeci: () => null };
  src = src.replace(/^import .*$/gm, "");
  src = "const { uid, store, yaziyiCozumle, yaziDonusumleri, noktalariDonustur, dizGenislikAraligi, kalemSuzgeci } = globalThis.__inkStub;\n" + src;
  globalThis.window = { devicePixelRatio: 1 };
  globalThis.requestAnimationFrame = () => 1;
  globalThis.Path2D = class { moveTo() {} lineTo() {} bezierCurveTo() {} arc() {} closePath() {} };
  const I = await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));
  const tuval = { style: {}, width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => ({}), set: () => true }), addEventListener() {},
    getBoundingClientRect: () => ({ width: 595, height: 842 }), parentElement: { append() {} } };
  const kelimeler = yazi(METIN, [120, 150, 180]);
  const sayfa = { size: SAYFA, strokes: kelimeler.flatMap((k) => k.strokes).map((s) => ({ ...s, color: "#000" })) };
  const asil = JSON.stringify(sayfa.strokes.map((s) => s.points));
  let kayit = 0;
  const gecmis = { undo: [], redo: [] };
  const ink = new I.InkCanvas(tuval, sayfa, { gecmis, onChange: () => kayit++, textLines: () => null });
  ink.selection = { ids: new Set(sayfa.strokes.map((s) => s.id)) };
  const cozum = ink.yaziDuzenleBaslat();
  kontrol("ink: çözüm Yeniden Diz aralığını taşıyor (PDF yok → pdfCizgi null)", cozum && cozum.diz && cozum.diz.ust > cozum.diz.alt && cozum.pdfCizgi === null);
  ink.yaziDuzenleOnizle({ diz: { genislik: cozum.diz.varsayilan * 0.4 } });
  ink.yaziDuzenleOnizle({ diz: { genislik: cozum.diz.varsayilan * 0.45 } });
  kontrol("ink: önizleme sayfa verisine dokunmuyor", JSON.stringify(sayfa.strokes.map((s) => s.points)) === asil && gecmis.undo.length === 0);
  ink.yaziDuzenleUygula();
  kontrol("ink: Uygula → tek geri-al adımı, noktalar değişti", gecmis.undo.length === 1 && JSON.stringify(sayfa.strokes.map((s) => s.points)) !== asil);
  ink.undo();
  kontrol("ink: Geri Al tek dokunuşta asıl yazıya dönüyor", JSON.stringify(sayfa.strokes.map((s) => s.points)) === asil);
  // Mürekkebe bağlı bağlantı: en çok örttüğü kelimeyle birlikte taşınıyor (eski→yeni seçim kutusu oranıyla değil).
  {
    const kel = kelimeler.find((k) => k.metin === "dolu");   // 1. satırın son kelimesi: dar dizmede alt satıra iner
    const pts = kel.strokes.flatMap((s) => sayfa.strokes.find((q) => q.id === s.id).points);
    const kk = kutu(pts);
    const rect = { x: kk.x0 - 3, y: kk.y0 - 3, w: kk.x1 - kk.x0 + 6, h: kk.y1 - kk.y0 + 6 };
    ink.selection = { ids: new Set(sayfa.strokes.map((s) => s.id)) };
    const once = ink.selectionBounds();
    const c2 = ink.yaziDuzenleBaslat();
    ink.yaziDuzenleOnizle({ diz: { genislik: c2.diz.varsayilan * 0.4 } });
    const [yeni] = ink.yaziBaglantiYerleri([rect]);
    const hedef = kutu(kel.strokes.flatMap((s) => ink.yaziOturum.onizleme.get(s.id)));
    const sonra = ink.yaziOnizlemeKutusu();
    ink.yaziDuzenleVazgec();
    const cx = yeni.x + yeni.w / 2, cy = yeni.y + yeni.h / 2;
    const icinde = (x, y) => x >= hedef.x0 && x <= hedef.x1 && y >= hedef.y0 && y <= hedef.y1;
    // Eski yol (seçim kutusu oranı) karşılaştırma için: merkez kelimeden ne kadar uzağa düşüyordu.
    const kx = sonra.w / once.w, ky = sonra.h / once.h;
    const ex = sonra.x + (rect.x + rect.w / 2 - once.x) * kx, ey = sonra.y + (rect.y + rect.h / 2 - once.y) * ky;
    const uzak = (x, y) => Math.hypot(Math.max(hedef.x0 - x, 0, x - hedef.x1), Math.max(hedef.y0 - y, 0, y - hedef.y1));
    kontrol("ink: Yeniden Diz'de bağlantı kelimesiyle birlikte taşınıyor (merkezi kelimenin yeni kutusunda)", icinde(cx, cy) && yeni.w >= 24 && yeni.h >= 24,
      `yeni yol uzaklık ${uzak(cx, cy).toFixed(1)} · eski oran yolu uzaklık ${uzak(ex, ey).toFixed(1)}`);
    kontrol("ink: plan yokken (oturum kapalı) bağlantı yeri null (çağıran eski yola düşer)", ink.yaziBaglantiYerleri([rect]) === null);
  }
  // PDF metin satırı ızgarası: düzenli satırlarda aralık bulunur, düzensizde yok.
  const duzenli = Array.from({ length: 12 }, (_, i) => ({ x: 50, w: 400, y: 100 + i * 18, h: 12 }));
  ink.options.textLines = () => duzenli;
  const iz = ink.pdfSatirIzgarasi();
  kontrol("PDF: düzenli metin satırlarından ızgara (18 birim, taban 0.95·h)", iz && Math.abs(iz.aralik - 18) < 0.01 && Math.abs(((111.4 - iz.ofset) % 18 + 18) % 18) < 0.01, JSON.stringify(iz));
  ink.options.textLines = () => [0, 30, 41, 90, 96, 150].map((y) => ({ x: 50, w: 400, y: 100 + y, h: 12 }));
  kontrol("PDF: düzensiz satırlarda ızgara yok", ink.pdfSatirIzgarasi() === null);
}

console.log(hata ? `\n${hata} hata` : "\nHepsi geçti");
process.exitCode = hata ? 1 : 0;
