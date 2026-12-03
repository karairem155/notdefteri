// Sembol ve şekil kitaplığı (rakip denetimi 2.12) ve kayıtlı imzanın vektör çizgileri (4.9).
// Modül bağımsız (içe aktarma yok): test/nesne-testi.mjs doğrudan yüklüyor.
//
// Semboller şekil aracının çizdiğiyle aynı dilde: her parça bir kalem çizgisi (tool "pen", sabit
// kalınlık, sekil: true). Sayfaya konunca kement seçimi olarak gelir: taşınır, büyütülür, rengi
// değişir, silgiyle silinir, dışa aktarmada keskin kalır. Çizimler W × H kutusunda tanımlı.

const TAM = Math.PI * 2;

/** Elips (ya da yay) noktaları; döndür: derece, merkez etrafında. */
function elips(cx, cy, rx, ry, a0 = 0, a1 = TAM, n = 48, dondur = 0) {
  const out = [];
  const r = dondur * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  for (let i = 0; i <= n; i++) {
    const t = a0 + (a1 - a0) * i / n;
    const x = Math.cos(t) * rx, y = Math.sin(t) * ry;
    out.push([cx + x * c - y * s, cy + x * s + y * c]);
  }
  return out;
}

/** Kübik Bézier örnekleri. */
function bez(p0, p1, p2, p3, n = 16) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
  }
  return out;
}

/** (x0,y0)'dan (x1,y1)'e bakan ok başı: iki kanat tek çizgide (kanat → uç → kanat). */
function okBasi(x0, y0, x1, y1, boy = 14, yari = false) {
  const a = Math.atan2(y1 - y0, x1 - x0);
  const k1 = [x1 + Math.cos(a + Math.PI * 0.82) * boy, y1 + Math.sin(a + Math.PI * 0.82) * boy];
  const k2 = [x1 + Math.cos(a - Math.PI * 0.82) * boy, y1 + Math.sin(a - Math.PI * 0.82) * boy];
  return yari ? [k2, [x1, y1]] : [k1, [x1, y1], k2];
}

const kapat = (pts) => [...pts, pts[0]];

/** Kategoriler ve semboller: { id, ad, w, h, cizgiler: [[[x, y], …], …] }. */
export const SEMBOL_KATEGORILERI = [
  { id: "oklar", ad: "Oklar", semboller: [
    { id: "ok", ad: "Ok", w: 100, h: 40, cizgiler: [[[6, 20], [94, 20]], okBasi(6, 20, 94, 20, 16)] },
    { id: "cift-ok", ad: "Çift yönlü ok", w: 100, h: 40, cizgiler: [[[6, 20], [94, 20]], okBasi(6, 20, 94, 20, 16), okBasi(94, 20, 6, 20, 16)] },
    { id: "kavisli-ok", ad: "Kavisli ok", w: 100, h: 60, cizgiler: (() => { const y = bez([8, 54], [20, 0], [80, 0], [92, 50], 24); const s = y[y.length - 3]; return [y, okBasi(s[0], s[1], 92, 50, 15)]; })() },
    { id: "kirik-ok", ad: "Dirsekli ok", w: 100, h: 80, cizgiler: [[[10, 6], [10, 66], [92, 66]], okBasi(10, 66, 92, 66, 15)] },
    { id: "donus-ok", ad: "Döngü oku", w: 80, h: 80, cizgiler: (() => { const y = elips(40, 40, 32, 32, -Math.PI * 0.35, Math.PI * 1.45, 40); const s = y[y.length - 2], e = y[y.length - 1]; return [y, okBasi(s[0], s[1], e[0], e[1], 13)]; })() },
    { id: "blok-ok", ad: "Kalın ok", w: 100, h: 60, cizgiler: [kapat([[4, 18], [58, 18], [58, 2], [96, 30], [58, 58], [58, 42], [4, 42]])] },
    { id: "denge-ok", ad: "Denge oku (⇌)", w: 100, h: 40, cizgiler: [[[6, 14], [94, 14]], okBasi(6, 14, 94, 14, 14, true), [[94, 28], [6, 28]], okBasi(94, 28, 6, 28, 14, true)] },
    { id: "yukari-asagi", ad: "Dikey çift ok", w: 40, h: 100, cizgiler: [[[20, 6], [20, 94]], okBasi(20, 94, 20, 6, 15), okBasi(20, 6, 20, 94, 15)] }
  ] },
  { id: "akis", ad: "Akış", semboller: [
    { id: "surec", ad: "İşlem", w: 100, h: 60, cizgiler: [kapat([[2, 2], [98, 2], [98, 58], [2, 58]])] },
    { id: "karar", ad: "Karar", w: 100, h: 70, cizgiler: [kapat([[50, 2], [98, 35], [50, 68], [2, 35]])] },
    { id: "basla-bitir", ad: "Başla / Bitir", w: 100, h: 50, cizgiler: [kapat([...elips(27, 25, 23, 23, Math.PI / 2, Math.PI * 1.5, 20), ...elips(73, 25, 23, 23, -Math.PI / 2, Math.PI / 2, 20)])] },
    { id: "giris-cikis", ad: "Giriş / Çıkış", w: 100, h: 56, cizgiler: [kapat([[20, 2], [98, 2], [80, 54], [2, 54]])] },
    { id: "belge", ad: "Belge", w: 100, h: 66, cizgiler: [[[2, 56], [2, 2], [98, 2], [98, 56], ...bez([98, 56], [72, 42], [50, 74], [26, 62], 14).slice(1), ...bez([26, 62], [16, 57], [8, 54], [2, 56], 8).slice(1)]] },
    { id: "veritabani", ad: "Veri tabanı", w: 80, h: 90, cizgiler: [elips(40, 14, 37, 11), [[3, 14], [3, 76]], [[77, 14], [77, 76]], elips(40, 76, 37, 11, 0, Math.PI, 24)] },
    { id: "alt-surec", ad: "Alt işlem", w: 100, h: 60, cizgiler: [kapat([[2, 2], [98, 2], [98, 58], [2, 58]]), [[14, 2], [14, 58]], [[86, 2], [86, 58]]] },
    { id: "hazirlik", ad: "Hazırlık", w: 100, h: 56, cizgiler: [kapat([[20, 2], [80, 2], [98, 28], [80, 54], [20, 54], [2, 28]])] },
    { id: "baglayici", ad: "Bağlayıcı", w: 50, h: 50, cizgiler: [elips(25, 25, 22, 22)] }
  ] },
  { id: "matematik", ad: "Matematik", semboller: [
    { id: "toplam", ad: "Toplam (Σ)", w: 70, h: 90, cizgiler: [[[64, 12], [64, 4], [6, 4], [38, 45], [6, 86], [64, 86], [64, 78]]] },
    { id: "kok", ad: "Kök (√)", w: 100, h: 80, cizgiler: [[[4, 46], [16, 40], [32, 76], [50, 4], [96, 4]]] },
    { id: "integral", ad: "İntegral (∫)", w: 50, h: 100, cizgiler: [[...bez([44, 10], [38, -2], [26, 2], [25, 24], 10), ...bez([25, 76], [24, 98], [12, 102], [6, 90], 10)]] },
    { id: "pi", ad: "Pi (π)", w: 80, h: 70, cizgiler: [[[4, 14], [76, 10]], bez([26, 13], [26, 38], [22, 54], [12, 66]), bez([54, 12], [52, 38], [53, 60], [70, 64])] },
    { id: "sonsuz", ad: "Sonsuz (∞)", w: 100, h: 50, cizgiler: [(() => { const o = []; for (let i = 0; i <= 64; i++) { const t = i / 64 * TAM, d = 1 + Math.sin(t) ** 2; o.push([50 + 46 * Math.cos(t) / d, 25 + 46 * Math.sin(t) * Math.cos(t) / d]); } return o; })()] },
    { id: "esit-degil", ad: "Eşit değil (≠)", w: 70, h: 70, cizgiler: [[[6, 25], [64, 25]], [[6, 45], [64, 45]], [[46, 6], [24, 64]]] },
    { id: "kucuk-esit", ad: "Küçük eşit (≤)", w: 70, h: 80, cizgiler: [[[62, 6], [8, 32], [62, 58]], [[8, 74], [62, 74]]] },
    { id: "buyuk-esit", ad: "Büyük eşit (≥)", w: 70, h: 80, cizgiler: [[[8, 6], [62, 32], [8, 58]], [[8, 74], [62, 74]]] },
    { id: "arti-eksi", ad: "Artı eksi (±)", w: 70, h: 80, cizgiler: [[[6, 30], [64, 30]], [[35, 4], [35, 56]], [[6, 74], [64, 74]]] },
    { id: "aci", ad: "Açı (∠)", w: 90, h: 80, cizgiler: [[[80, 6], [6, 74], [86, 74]], elips(6, 74, 34, 34, -Math.atan2(68, 74), 0, 14)] },
    { id: "delta", ad: "Delta (Δ)", w: 80, h: 76, cizgiler: [kapat([[40, 4], [76, 72], [4, 72]])] },
    { id: "eksen", ad: "Koordinat ekseni", w: 100, h: 100, cizgiler: [[[4, 80], [96, 80]], okBasi(4, 80, 96, 80, 12), [[20, 96], [20, 4]], okBasi(20, 96, 20, 4, 12)] }
  ] },
  { id: "bilim", ad: "Bilim", semboller: [
    { id: "atom", ad: "Atom", w: 100, h: 100, cizgiler: [elips(50, 50, 6, 6, 0, TAM, 16), elips(50, 50, 46, 16, 0, TAM, 48), elips(50, 50, 46, 16, 0, TAM, 48, 60), elips(50, 50, 46, 16, 0, TAM, 48, -60)] },
    { id: "benzen", ad: "Benzen halkası", w: 90, h: 100, cizgiler: [kapat([0, 1, 2, 3, 4, 5].map((i) => [45 + 42 * Math.cos(-Math.PI / 2 + i * Math.PI / 3), 50 + 42 * Math.sin(-Math.PI / 2 + i * Math.PI / 3)])), elips(45, 50, 24, 24)] },
    { id: "erlen", ad: "Erlenmeyer", w: 80, h: 100, cizgiler: [[[30, 4], [30, 38], [4, 94], [76, 94], [50, 38], [50, 4]], [[24, 4], [56, 4]], [[16, 70], [64, 70]]] },
    { id: "direnc", ad: "Direnç", w: 100, h: 40, cizgiler: [[[2, 20], [22, 20], [27, 6], [35, 34], [43, 6], [51, 34], [59, 6], [67, 34], [73, 20], [98, 20]]] },
    { id: "pil", ad: "Pil", w: 100, h: 60, cizgiler: [[[2, 30], [44, 30]], [[44, 6], [44, 54]], [[56, 18], [56, 42]], [[56, 30], [98, 30]]] },
    { id: "lamba", ad: "Lamba", w: 100, h: 50, cizgiler: [[[2, 25], [30, 25]], elips(50, 25, 20, 20), [[36, 11], [64, 39]], [[64, 11], [36, 39]], [[70, 25], [98, 25]]] },
    { id: "toprak", ad: "Topraklama", w: 60, h: 70, cizgiler: [[[30, 2], [30, 34]], [[4, 34], [56, 34]], [[14, 48], [46, 48]], [[24, 62], [36, 62]]] },
    { id: "mercek", ad: "İnce kenarlı mercek", w: 50, h: 100, cizgiler: [(() => { const t = Math.acos(45 / 64); return kapat([...elips(-20, 50, 64, 64, -t, t, 20), ...elips(70, 50, 64, 64, Math.PI - t, Math.PI + t, 20).slice(1)]); })()] },
    { id: "dalga", ad: "Dalga", w: 100, h: 50, cizgiler: [Array.from({ length: 49 }, (_, i) => [2 + i * 2, 25 - 20 * Math.sin(i / 48 * TAM * 2)])] }
  ] }
];

const SEMBOLLER = new Map(SEMBOL_KATEGORILERI.flatMap((k) => k.semboller.map((s) => [s.id, s])));

export function sembolBul(id) {
  return SEMBOLLER.get(id) || null;
}

/** Panel küçük resmi için SVG yol verisi (viewBox "0 0 w h"). */
export function sembolSvgYolu(sembol) {
  return sembol.cizgiler.map((c) => c.map(([x, y], i) => (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1)).join(" ")).join(" ");
}

/** Kenarlara 3 nokta aralıkla ara nokta: çizim yumuşatması köşeleri yuvarlamasın (ink.js densify gibi). */
function sik(pts, adim = 3) {
  if (pts.length < 2) return pts.slice();
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i];
    const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / adim));
    for (let k = 1; k <= n; k++) out.push([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n, q[2]]);
  }
  return out;
}

const yuvarla = (v) => Math.round(v * 10) / 10;

/** Sayfaya konacak kutu: merkezde, büyük kenarı `boy` nokta, oranı sembolünki. */
export function sembolKutusu(sembol, merkez, boy = 150) {
  const k = boy / Math.max(sembol.w, sembol.h);
  const w = sembol.w * k, h = sembol.h * k;
  return { x: merkez.x - w / 2, y: merkez.y - h / 2, w, h };
}

/**
 * Sembolün sayfa çizgileri. stil: { color, width, alpha }; kimlik: () => yeni id.
 * Çizgi kalınlığı sembolle büyümez (şekil aracındaki gibi seçilen kalınlık).
 */
export function sembolCizgileri(sembol, kutu, stil, kimlik) {
  const sx = kutu.w / sembol.w, sy = kutu.h / sembol.h;
  return sembol.cizgiler.filter((c) => c.length >= 2).map((c) => {
    const pts = sik(c.map(([x, y]) => [kutu.x + x * sx, kutu.y + y * sy, 0.5])).map(([x, y, p]) => [yuvarla(x), yuvarla(y), p]);
    const s = { id: kimlik(), tool: "pen", color: stil.color, width: stil.width, pressure: false, points: pts, sekil: true };
    if (stil.alpha != null && stil.alpha < 1) s.alpha = stil.alpha;
    return s;
  });
}

// ---------- kayıtlı imza ----------

/**
 * Çizilen imza çizgilerini saklanacak biçime getirir: sol üst (0,0), en sağ/alt w, h.
 * cizgiler: [{ points: [[x, y, basınç], …], width, color }] → { w, h, cizgiler } (ya da boşsa null).
 */
export function imzaNormalle(cizgiler) {
  const dolu = (cizgiler || []).filter((c) => c.points && c.points.length >= 2);
  if (!dolu.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const c of dolu) for (const p of c.points) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  const pay = Math.max(...dolu.map((c) => c.width || 2)) / 2;
  x0 -= pay; y0 -= pay; x1 += pay; y1 += pay;
  return {
    w: yuvarla(x1 - x0), h: yuvarla(y1 - y0),
    cizgiler: dolu.map((c) => ({ width: c.width || 2, color: c.color || "#1C1C1E", points: c.points.map((p) => [yuvarla(p[0] - x0), yuvarla(p[1] - y0), p[2] == null ? 0.5 : Math.round(p[2] * 100) / 100]) }))
  };
}

/** Saklı imzanın sayfa çizgileri: kutuya oranı korunarak sığar; kalınlık ölçekle büyür, basınç kalır. */
export function imzaCizgileri(imza, kutu, kimlik, renk = null) {
  const k = Math.min(kutu.w / imza.w, kutu.h / imza.h);
  const ox = kutu.x + (kutu.w - imza.w * k) / 2, oy = kutu.y + (kutu.h - imza.h * k) / 2;
  return imza.cizgiler.map((c) => ({
    id: kimlik(), tool: "pen", color: renk || c.color, width: Math.round(c.width * k * 100) / 100, pressure: true,
    points: c.points.map(([x, y, p]) => [yuvarla(ox + x * k), yuvarla(oy + y * k), p])
  }));
}
