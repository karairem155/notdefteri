// Vektör dışa aktarma (8.4): kalem çizgileri PDF yol komutu / SVG yolu olarak.
//
// Yöntem: ekrandaki çizim kodu (ink.js drawStroke, paper.js paintPaper) bir "kayıt tuvali"ne çizilir.
// Kayıt tuvali CanvasRenderingContext2D'nin kullanılan kısmını taklit eder; her yol, dolgu, çizgi,
// saydamlık ve karışımı (fosforlu: çarpma) bir işlem listesine yazar. Aynı liste iki yazıcıya gider:
// PDF içerik akışı ve SVG. Böylece kalem uçlarının şekli (basınçlı, dolma, fırça, kaligrafi, kurşun)
// ekrandakiyle aynı geometridir; ayrı bir "PDF çizgi" kodu yok.
//
// Bu dosya hiçbir şey içe aktarmaz (node testi): sıkıştırma ve görsel çözme dışarıdan verilir.

const IDENTITY = [1, 0, 0, 1, 0, 0];

/** a × b (önce b, sonra a uygulanır) — [a b c d e f] canvas sırası. */
function carp(m, n) {
  return [
    m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]
  ];
}
const uygula = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

const ADLI_RENKLER = { black: [0, 0, 0], white: [255, 255, 255], red: [255, 0, 0], transparent: [0, 0, 0, 0] };

/** CSS rengi → { r, g, b (0–1), a }; tanınmazsa siyah. */
export function renkCoz(c) {
  if (c && typeof c === "object" && c.renk) return renkCoz(c.renk);   // degrade taslağı: orta durak
  const s = String(c || "").trim().toLowerCase();
  let m;
  if ((m = /^#([0-9a-f]{3,8})$/.exec(s))) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = h.split("").map((x) => x + x).join("");
    const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    const a = h.length >= 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
    return { r: r / 255, g: g / 255, b: b / 255, a };
  }
  if ((m = /^rgba?\(([^)]+)\)$/.exec(s))) {
    const ham = m[1].split(/[\s,/]+/).filter(Boolean);
    const p = ham.slice(0, 3).map((v) => (v.endsWith("%") ? parseFloat(v) * 2.55 : parseFloat(v)));
    const a = ham.length > 3 ? (ham[3].endsWith("%") ? parseFloat(ham[3]) / 100 : parseFloat(ham[3])) : 1;
    return { r: (p[0] || 0) / 255, g: (p[1] || 0) / 255, b: (p[2] || 0) / 255, a: Math.max(0, Math.min(1, a)) };
  }
  const ad = ADLI_RENKLER[s];
  if (ad) return { r: ad[0] / 255, g: ad[1] / 255, b: ad[2] / 255, a: ad.length > 3 ? ad[3] : 1 };
  return { r: 0, g: 0, b: 0, a: 1 };
}

/**
 * Canvas 2D bağlamı taklidi. Yollar eklenirken o anki dönüşümle sayfa birimine çevrilir; yaylar kübik
 * Bezier'e açılır (afin dönüşümde birebir). `canvas` boş bir nesne: ink.js fosforlu çarpma işaretini
 * (vurguCarpimIsaretle) bu nesneye koyar. Desteklenmeyen bir çağrı (yazı, desen dolgu) `desteksiz`i açar:
 * çağıran o katmanı görüntü olarak basabilir.
 */
export class KayitTuvali {
  constructor() {
    this.canvas = {};
    this.ops = [];
    this.desteksiz = false;
    this._yigin = [];
    this._s = { m: IDENTITY.slice(), fillStyle: "#000000", strokeStyle: "#000000", globalAlpha: 1, lineWidth: 1, lineCap: "butt", lineJoin: "miter",
      miterLimit: 10, dash: [], lineDashOffset: 0, globalCompositeOperation: "source-over", kirp: [], font: "10px sans-serif", textAlign: "start", textBaseline: "alphabetic" };
    this._yol = [];
    this._son = null;      // yolun son noktası (sayfa biriminde)
    this._ilk = null;      // alt yolun başı
    // Canvas'ta var olup bizim için anlamsız özellikler: atanabilsin.
    this.shadowColor = "transparent"; this.shadowBlur = 0; this.shadowOffsetX = 0; this.shadowOffsetY = 0;
    this.filter = "none"; this.imageSmoothingEnabled = true; this.imageSmoothingQuality = "low";
  }

  // ---- durum ----
  get fillStyle() { return this._s.fillStyle; } set fillStyle(v) { this._s.fillStyle = v; }
  get strokeStyle() { return this._s.strokeStyle; } set strokeStyle(v) { this._s.strokeStyle = v; }
  get globalAlpha() { return this._s.globalAlpha; } set globalAlpha(v) { if (Number.isFinite(v)) this._s.globalAlpha = Math.max(0, Math.min(1, v)); }
  get lineWidth() { return this._s.lineWidth; } set lineWidth(v) { if (Number.isFinite(v) && v > 0) this._s.lineWidth = v; }
  get lineCap() { return this._s.lineCap; } set lineCap(v) { this._s.lineCap = v; }
  get lineJoin() { return this._s.lineJoin; } set lineJoin(v) { this._s.lineJoin = v; }
  get miterLimit() { return this._s.miterLimit; } set miterLimit(v) { this._s.miterLimit = v; }
  get lineDashOffset() { return this._s.lineDashOffset; } set lineDashOffset(v) { this._s.lineDashOffset = v || 0; }
  get globalCompositeOperation() { return this._s.globalCompositeOperation; } set globalCompositeOperation(v) { this._s.globalCompositeOperation = v; }
  get font() { return this._s.font; } set font(v) { this._s.font = v; }
  get textAlign() { return this._s.textAlign; } set textAlign(v) { this._s.textAlign = v; }
  get textBaseline() { return this._s.textBaseline; } set textBaseline(v) { this._s.textBaseline = v; }
  setLineDash(d) { this._s.dash = Array.isArray(d) ? d.filter((x) => Number.isFinite(x) && x >= 0) : []; }
  getLineDash() { return this._s.dash.slice(); }
  save() { this._yigin.push({ ...this._s, m: this._s.m.slice(), dash: this._s.dash.slice(), kirp: this._s.kirp.slice() }); }
  restore() { if (this._yigin.length) this._s = this._yigin.pop(); }

  // ---- dönüşüm ----
  getTransform() { const [a, b, c, d, e, f] = this._s.m; return { a, b, c, d, e, f }; }
  setTransform(a, b, c, d, e, f) {
    if (a && typeof a === "object") ({ a, b, c, d, e, f } = a);
    this._s.m = [a, b, c, d, e, f].map((v) => (Number.isFinite(v) ? v : 0));
  }
  resetTransform() { this._s.m = IDENTITY.slice(); }
  transform(a, b, c, d, e, f) { this._s.m = carp(this._s.m, [a, b, c, d, e, f]); }
  translate(x, y) { this._s.m = carp(this._s.m, [1, 0, 0, 1, x, y]); }
  scale(x, y) { this._s.m = carp(this._s.m, [x, 0, 0, y, 0, 0]); }
  rotate(a) { const c = Math.cos(a), s = Math.sin(a); this._s.m = carp(this._s.m, [c, s, -s, c, 0, 0]); }

  // ---- yol ----
  beginPath() { this._yol = []; this._son = null; this._ilk = null; }
  moveTo(x, y) { const p = uygula(this._s.m, x, y); this._yol.push(["M", p[0], p[1]]); this._son = p; this._ilk = p; }
  lineTo(x, y) {
    const p = uygula(this._s.m, x, y);
    if (!this._son) { this._yol.push(["M", p[0], p[1]]); this._ilk = p; } else this._yol.push(["L", p[0], p[1]]);
    this._son = p;
  }
  bezierCurveTo(x1, y1, x2, y2, x, y) {
    if (!this._son) this.moveTo(x1, y1);
    const m = this._s.m;
    const a = uygula(m, x1, y1), b = uygula(m, x2, y2), p = uygula(m, x, y);
    this._yol.push(["C", a[0], a[1], b[0], b[1], p[0], p[1]]);
    this._son = p;
  }
  quadraticCurveTo(cx, cy, x, y) {
    if (!this._son) this.moveTo(cx, cy);
    // Kuadratik → kübik: yerel koordinatta son noktayı bulmak için ters dönüşüm yerine sayfa biriminde hesap.
    const m = this._s.m;
    const q = uygula(m, cx, cy), p = uygula(m, x, y), s = this._son;
    this._yol.push(["C", s[0] + (2 / 3) * (q[0] - s[0]), s[1] + (2 / 3) * (q[1] - s[1]), p[0] + (2 / 3) * (q[0] - p[0]), p[1] + (2 / 3) * (q[1] - p[1]), p[0], p[1]]);
    this._son = p;
  }
  closePath() { if (this._son) { this._yol.push(["Z"]); this._son = this._ilk; } }
  rect(x, y, w, h) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath(); }
  roundRect(x, y, w, h, r = 0) {
    const rr = Math.max(0, Math.min(Array.isArray(r) ? r[0] || 0 : typeof r === "object" ? r.x || 0 : r || 0, Math.abs(w) / 2, Math.abs(h) / 2));
    if (!rr) { this.rect(x, y, w, h); return; }
    this.moveTo(x + rr, y);
    this.arcTo(x + w, y, x + w, y + h, rr);
    this.arcTo(x + w, y + h, x, y + h, rr);
    this.arcTo(x, y + h, x, y, rr);
    this.arcTo(x, y, x + w, y, rr);
    this.closePath();
  }
  arcTo(x1, y1, x2, y2, r) {
    // Yalnız eksene paralel köşelerde (roundRect) kullanılıyor: köşe yayı çeyrek daire.
    const s = this._son ? this._yerel(this._son) : [x1, y1];
    const v1 = [s[0] - x1, s[1] - y1], v2 = [x2 - x1, y2 - y1];
    const l1 = Math.hypot(...v1) || 1, l2 = Math.hypot(...v2) || 1;
    const u1 = [v1[0] / l1, v1[1] / l1], u2 = [v2[0] / l2, v2[1] / l2];
    const cosA = u1[0] * u2[0] + u1[1] * u2[1];
    const yari = Math.acos(Math.max(-1, Math.min(1, cosA))) / 2;
    if (!r || yari < 1e-6 || Math.abs(Math.PI / 2 - yari) < 1e-6) { this.lineTo(x1, y1); return; }
    const d = r / Math.tan(yari);
    const p1 = [x1 + u1[0] * d, y1 + u1[1] * d], p2 = [x1 + u2[0] * d, y1 + u2[1] * d];
    const bis = [u1[0] + u2[0], u1[1] + u2[1]], bl = Math.hypot(...bis) || 1;
    const merkezUz = r / Math.sin(yari);
    const c = [x1 + (bis[0] / bl) * merkezUz, y1 + (bis[1] / bl) * merkezUz];
    const a0 = Math.atan2(p1[1] - c[1], p1[0] - c[0]), a1 = Math.atan2(p2[1] - c[1], p2[0] - c[0]);
    const cross = u1[0] * u2[1] - u1[1] * u2[0];
    this.lineTo(p1[0], p1[1]);
    this.arc(c[0], c[1], r, a0, a1, cross > 0);
  }
  _yerel(p) {
    // Sayfa biriminden yerel koordinata (ters dönüşüm).
    const [a, b, c, d, e, f] = this._s.m;
    const det = a * d - b * c || 1;
    const x = p[0] - e, y = p[1] - f;
    return [(d * x - c * y) / det, (-b * x + a * y) / det];
  }
  arc(x, y, r, a0, a1, ccw = false) { this.ellipse(x, y, r, r, 0, a0, a1, ccw); }
  ellipse(x, y, rx, ry, rot, a0, a1, ccw = false) {
    if (!(rx >= 0 && ry >= 0)) return;
    const tam = Math.PI * 2;
    let sweep = a1 - a0;
    if (!ccw) { if (sweep >= tam) sweep = tam; else { sweep = ((sweep % tam) + tam) % tam; if (sweep === 0 && a1 !== a0) sweep = tam; } }
    else { if (-sweep >= tam) sweep = -tam; else { sweep = -((((a0 - a1) % tam) + tam) % tam); if (sweep === 0 && a1 !== a0) sweep = -tam; } }
    const cr = Math.cos(rot), sr = Math.sin(rot);
    const nokta = (t) => { const px = rx * Math.cos(t), py = ry * Math.sin(t); return [x + px * cr - py * sr, y + px * sr + py * cr]; };
    const turev = (t) => { const px = -rx * Math.sin(t), py = ry * Math.cos(t); return [px * cr - py * sr, px * sr + py * cr]; };
    const p0 = nokta(a0);
    if (this._son) this.lineTo(p0[0], p0[1]); else this.moveTo(p0[0], p0[1]);
    if (!sweep) return;
    const parca = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2) - 1e-9));
    const adim = sweep / parca;
    const k = (4 / 3) * Math.tan(adim / 4);
    let t = a0;
    for (let i = 0; i < parca; i++) {
      const t2 = t + adim;
      const b0 = nokta(t), b3 = nokta(t2), d0 = turev(t), d3 = turev(t2);
      this.bezierCurveTo(b0[0] + k * d0[0], b0[1] + k * d0[1], b3[0] - k * d3[0], b3[1] - k * d3[1], b3[0], b3[1]);
      t = t2;
    }
  }

  // ---- boyama ----
  _olcek() { const [a, b, c, d] = this._s.m; return Math.sqrt(Math.abs(a * d - b * c)) || 1; }
  _karisim() { return this._s.globalCompositeOperation === "multiply" ? "multiply" : null; }
  _boya(tur, yol, kural) {
    if (!yol.length) return;
    const stil = tur === "fill" ? this._s.fillStyle : this._s.strokeStyle;
    if (stil && typeof stil === "object" && !stil.renk) { this.desteksiz = true; return; }   // desen dolgu
    const renk = renkCoz(stil);
    const alfa = this._s.globalAlpha * renk.a;
    if (alfa <= 0) return;
    const op = { t: "yol", boya: tur, segs: yol, renk: [renk.r, renk.g, renk.b], alfa, karisim: this._karisim(), kirp: this._s.kirp };
    if (tur === "fill") op.kural = kural === "evenodd" ? "evenodd" : "nonzero";
    else {
      const k = this._olcek();
      op.cizgi = { w: this._s.lineWidth * k, cap: this._s.lineCap, join: this._s.lineJoin, dash: this._s.dash.map((d) => d * k), offset: this._s.lineDashOffset * k };
    }
    this.ops.push(op);
  }
  fill(a, b) {
    if (a && typeof a === "object") { this.desteksiz = true; return; }   // Path2D okunamaz (ink.js vektör kipinde gelmez)
    this._boya("fill", this._yol.slice(), a);
  }
  stroke(a) {
    if (a && typeof a === "object") { this.desteksiz = true; return; }
    this._boya("stroke", this._yol.slice());
  }
  clip(a, b) {
    if (a && typeof a === "object") { this.desteksiz = true; return; }
    this._s.kirp = this._s.kirp.concat([{ segs: this._yol.slice(), kural: a === "evenodd" ? "evenodd" : "nonzero" }]);
  }
  _dikdortgen(x, y, w, h) {
    const m = this._s.m;
    const p = [uygula(m, x, y), uygula(m, x + w, y), uygula(m, x + w, y + h), uygula(m, x, y + h)];
    return [["M", ...p[0]], ["L", ...p[1]], ["L", ...p[2]], ["L", ...p[3]], ["Z"]];
  }
  fillRect(x, y, w, h) { this._boya("fill", this._dikdortgen(x, y, w, h), "nonzero"); }
  strokeRect(x, y, w, h) { this._boya("stroke", this._dikdortgen(x, y, w, h)); }
  clearRect() { /* boş sayfaya kayıt: silinecek bir şey yok */ }

  /** Görsel: kaynak (img / canvas / { jpeg, w, h }) yerinde dikdörtgene; kırpma ve dönüşüm korunur. */
  drawImage(img, ...a) {
    if (!img) return;
    const nw = img.naturalWidth || img.width || img.w || 1, nh = img.naturalHeight || img.height || img.h || 1;
    let sx = 0, sy = 0, sw = nw, sh = nh, dx, dy, dw, dh;
    if (a.length >= 8) [sx, sy, sw, sh, dx, dy, dw, dh] = a;
    else if (a.length >= 4) [dx, dy, dw, dh] = a;
    else { [dx, dy] = a; dw = nw; dh = nh; }
    let m = carp(this._s.m, [dw, 0, 0, dh, dx, dy]);
    let kirp = this._s.kirp;
    if (sx || sy || sw !== nw || sh !== nh) {
      // Kaynak kırpması: görsel tam boy yerleşir, hedef dikdörtgen kırpar.
      kirp = kirp.concat([{ segs: this._dikdortgen(dx, dy, dw, dh), kural: "nonzero" }]);
      m = carp(this._s.m, [dw * nw / sw, 0, 0, dh * nh / sh, dx - sx * dw / sw, dy - sy * dh / sh]);
    }
    this.ops.push({ t: "gorsel", kaynak: img, m, alfa: this._s.globalAlpha, kirp });
  }

  // ---- desteklenmeyenler ----
  fillText() { this.desteksiz = true; }
  strokeText() { this.desteksiz = true; }
  measureText(t) { const px = parseFloat(/(\d+(?:\.\d+)?)px/.exec(this._s.font || "")?.[1] || 10); return { width: String(t || "").length * px * 0.55 }; }
  /**
   * Desen dolgu (kurşun kalemin grafit greni) vektörde tekrar eden görsel olmaz: desenin ortalama rengi ve
   * örtücülüğüyle düz dolgu olur (genel tonu ekrandakiyle aynı kalsın). Okunamazsa null (çağıran düz renge düşer).
   */
  createPattern(img) {
    try {
      const c = img && img.getContext ? img : null;
      const g = c && c.getContext("2d");
      if (!g) return null;
      const { data } = g.getImageData(0, 0, c.width, c.height);
      let a = 0, r = 0, gg = 0, b = 0;
      for (let i = 0; i < data.length; i += 4) { const al = data[i + 3]; a += al; r += data[i] * al; gg += data[i + 1] * al; b += data[i + 2] * al; }
      if (!a) return null;
      const n = data.length / 4;
      return { renk: `rgba(${Math.round(r / a)},${Math.round(gg / a)},${Math.round(b / a)},${(a / n / 255).toFixed(4)})` };
    } catch (_) { return null; }
  }
  createLinearGradient() { return degradeTaslagi(); }
  createRadialGradient() { return degradeTaslagi(); }
  createConicGradient() { return degradeTaslagi(); }
  isPointInPath() { return false; }
}

/** Degrade yerine orta durağın düz rengi (kâğıt ve yazı katmanında nadiren). */
function degradeTaslagi() {
  const duraklar = [];
  return {
    addColorStop(o, c) { duraklar.push([o, c]); duraklar.sort((a, b) => a[0] - b[0]); this.renk = duraklar[Math.floor(duraklar.length / 2)][1]; },
    renk: "#000000"
  };
}

// ---------- ortak yardımcılar ----------

const sayi = (v) => {
  const r = Math.round(v * 1000) / 1000;
  return Object.is(r, -0) ? "0" : String(r);
};

function yolPdf(segs) {
  let out = "";
  for (const s of segs) {
    if (s[0] === "M") out += `${sayi(s[1])} ${sayi(s[2])} m\n`;
    else if (s[0] === "L") out += `${sayi(s[1])} ${sayi(s[2])} l\n`;
    else if (s[0] === "C") out += `${sayi(s[1])} ${sayi(s[2])} ${sayi(s[3])} ${sayi(s[4])} ${sayi(s[5])} ${sayi(s[6])} c\n`;
    else if (s[0] === "Z") out += "h\n";
  }
  return out;
}

function yolSvg(segs) {
  let out = "";
  for (const s of segs) {
    if (s[0] === "M") out += `M${sayi(s[1])} ${sayi(s[2])}`;
    else if (s[0] === "L") out += `L${sayi(s[1])} ${sayi(s[2])}`;
    else if (s[0] === "C") out += `C${sayi(s[1])} ${sayi(s[2])} ${sayi(s[3])} ${sayi(s[4])} ${sayi(s[5])} ${sayi(s[6])}`;
    else if (s[0] === "Z") out += "Z";
  }
  return out;
}

// ---------- yazı (standart 14 yazı tipi, WinAnsi + Türkçe farkları) ----------
// WinAnsi'de olmayan Türkçe harfler, WinAnsi'nin boş ya da Türkçede gereksiz kodlarına yerleştirilir.
const TR_KOD = { "Ğ": 0x81, "Ş": 0x8a, "ğ": 0x8d, "İ": 0x8f, "ı": 0x90, "ş": 0x9a };
export const PDF_FARKLAR = "129 /Gbreve 138 /Scedilla 141 /gbreve 143 /Idotaccent 144 /dotlessi 154 /scedilla";
const WINANSI_EK = { "€": 0x80, "‚": 0x82, "ƒ": 0x83, "„": 0x84, "…": 0x85, "†": 0x86, "‡": 0x87, "ˆ": 0x88, "‰": 0x89, "‹": 0x8b, "Œ": 0x8c, "Ž": 0x8e,
  "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97, "˜": 0x98, "™": 0x99, "›": 0x9b, "œ": 0x9c, "ž": 0x9e, "Ÿ": 0x9f };

/** Karakterin PDF yazı kodu (0–255) ya da null (bu kodlamada yok). */
function karakterKodu(ch) {
  const n = ch.codePointAt(0);
  if (n === 9) return 32;
  if ((n >= 32 && n <= 126) || (n >= 160 && n <= 255)) return n;
  return TR_KOD[ch] ?? WINANSI_EK[ch] ?? null;
}

/** Metin bu kodlamayla yazılabilir mi (Türkçe + Latin-1 + WinAnsi işaretleri)? */
export function pdfYazilabilir(metin) {
  for (const ch of String(metin)) if (ch !== "\n" && karakterKodu(ch) == null) return false;
  return true;
}

/** PDF dize gövdesi: ( ) \ kaçışlı, 127 üstü sekizlik. Yazılamayan karakter varsa null. */
export function pdfYaziKodla(metin) {
  let out = "";
  for (const ch of String(metin)) {
    const k = karakterKodu(ch);
    if (k == null) return null;
    if (k === 40 || k === 41 || k === 92) out += "\\" + String.fromCharCode(k);
    else if (k < 127) out += String.fromCharCode(k);
    else out += "\\" + k.toString(8).padStart(3, "0");
  }
  return out;
}

const CAP = { butt: 0, round: 1, square: 2 };
const JOIN = { miter: 0, round: 1, bevel: 2 };

/**
 * Bir sayfanın işlem listesini PDF içerik akışına çevirir. Sayfa koordinatı y aşağı: akışın başında
 * bir kez çevrilir (1 0 0 -1 0 h cm). Saydamlık ve çarpma karışımı ExtGState'le (gs(k) → ad).
 */
export function icerikAkisi(sayfa, gs, xobj, font = () => "F0") {
  let out = `1 0 0 -1 0 ${sayi(sayfa.h)} cm\n`;
  for (const op of sayfa.ops) {
    out += "q\n";
    for (const k of op.kirp || []) out += yolPdf(k.segs) + (k.kural === "evenodd" ? "W* n\n" : "W n\n");
    if (op.alfa < 1 || op.karisim) out += `/${gs(op.alfa, op.alfa, op.karisim)} gs\n`;
    if (op.t === "yazi") {
      // Yazı: nesnenin dönüşümü (merkez + döndürme), sonra her satır kendi taban çizgisinde. Sayfa y aşağı
      // çevrildiği için harfler Tm'de yeniden çevrilir (1 0 0 -1).
      const [a, b, c, d, e, f] = op.m;
      out += `${sayi(a)} ${sayi(b)} ${sayi(c)} ${sayi(d)} ${sayi(e)} ${sayi(f)} cm\n${sayi(op.renk[0])} ${sayi(op.renk[1])} ${sayi(op.renk[2])} rg\nBT\n/${font(op.aile)} ${sayi(op.boy)} Tf\n`;
      for (const s of op.satirlar) {
        const kod = pdfYaziKodla(s.metin);
        if (kod) out += `1 0 0 -1 ${sayi(s.x)} ${sayi(s.y)} Tm (${kod}) Tj\n`;
      }
      out += "ET\nQ\n";
      continue;
    }
    if (op.t === "gorsel") {
      const [a, b, c, d, e, f] = carp(op.m, [1, 0, 0, -1, 0, 1]);
      out += `${sayi(a)} ${sayi(b)} ${sayi(c)} ${sayi(d)} ${sayi(e)} ${sayi(f)} cm\n/${xobj(op.kaynak)} Do\n`;
    } else if (op.boya === "fill") {
      out += `${sayi(op.renk[0])} ${sayi(op.renk[1])} ${sayi(op.renk[2])} rg\n` + yolPdf(op.segs) + (op.kural === "evenodd" ? "f*\n" : "f\n");
    } else {
      const c = op.cizgi;
      out += `${sayi(op.renk[0])} ${sayi(op.renk[1])} ${sayi(op.renk[2])} RG\n${sayi(c.w)} w ${CAP[c.cap] ?? 0} J ${JOIN[c.join] ?? 0} j\n`;
      if (c.dash && c.dash.length && c.dash.some((x) => x > 0)) out += `[${c.dash.map(sayi).join(" ")}] ${sayi(c.offset || 0)} d\n`;
      out += yolPdf(op.segs) + "S\n";
    }
    out += "Q\n";
  }
  return out;
}

/** Sıkıştırma: CompressionStream('deflate') zlib biçimi üretir (PDF FlateDecode bunu bekler). */
export async function deflate(bytes) {
  if (typeof CompressionStream === "undefined") return null;
  const cs = new CompressionStream("deflate");
  const yazici = cs.writable.getWriter();
  yazici.write(bytes);
  yazici.close();
  return new Uint8Array(await new Response(cs.readable).arrayBuffer());
}

/**
 * Vektör PDF. sayfalar: [{ w, h, ops, links, index }]. links: { x, y, w, h, url } ya da { ..., sayfa }
 * (defterdeki sıra; hedef sayfa da dışa aktarılıyorsa iç bağlantı).
 * secenek.gorselHazirla(kaynak) → { w, h, jpeg } ya da { w, h, rgb, alfa } (Uint8Array'ler); kaynak
 * zaten { jpeg, w, h } ise doğrudan gömülür. secenek.sikistir(bytes) → Uint8Array | null.
 * Dönüş: Uint8Array parçaları (Blob'a verilir).
 */
export async function vektorPdf(sayfalar, secenek = {}) {
  const sikistir = secenek.sikistir || deflate;
  const enc = new TextEncoder();
  const parts = [];
  const offsets = [];
  let length = 0;
  const push = (chunk) => { const bytes = typeof chunk === "string" ? enc.encode(chunk) : chunk; parts.push(bytes); length += bytes.length; };
  let sonNo = 2;
  const yeniNo = () => ++sonNo;
  const obj = (n, body) => { offsets[n] = length; push(`${n} 0 obj\n`); if (typeof body === "string") push(body); else for (const c of body) push(c); push("\nendobj\n"); };
  const akis = async (sozluk, veri) => {
    const bytes = typeof veri === "string" ? enc.encode(veri) : veri;
    const z = bytes.length > 64 ? await sikistir(bytes).catch(() => null) : null;
    if (z && z.length < bytes.length) return [`<< ${sozluk}/Length ${z.length} /Filter /FlateDecode >>\nstream\n`, z, "\nendstream"];
    return [`<< ${sozluk}/Length ${bytes.length} >>\nstream\n`, bytes, "\nendstream"];
  };
  push("%PDF-1.4\n%âãÏÓ\n");

  // Sayfa nesne numaraları önce: iç bağlantılar ileriye de işaret edebilsin.
  const sayfaNo = sayfalar.map(() => yeniNo());
  const konum = new Map(sayfalar.map((s, i) => [s.index, i]));
  // Paylaşılan kaynaklar (bütün sayfalar aynı ExtGState / görsel sözlüğünü kullanır).
  const gsListe = new Map();   // anahtar -> ad
  const gs = (ca, CA, bm) => {
    const k = `${sayi(ca)}|${sayi(CA)}|${bm || ""}`;
    if (!gsListe.has(k)) gsListe.set(k, { ad: "G" + gsListe.size, ca, CA, bm });
    return gsListe.get(k).ad;
  };
  const gorseller = new Map();   // kaynak -> { ad, no }
  const xobj = (kaynak) => {
    if (!gorseller.has(kaynak)) gorseller.set(kaynak, { ad: "I" + gorseller.size, no: yeniNo() });
    return gorseller.get(kaynak).ad;
  };
  const pdfMetni = (t) => String(t).replace(/[^\x20-\x7e]/g, (c) => encodeURI(c)).replace(/[\\()]/g, (c) => "\\" + c);

  const fontlar = new Map();   // aile -> { ad, no }
  const font = (aile) => {
    if (!fontlar.has(aile)) fontlar.set(aile, { ad: "F" + fontlar.size, no: yeniNo() });
    return fontlar.get(aile).ad;
  };
  // Her sayfanın kaynak sözlüğü yalnız kendi kullandıklarını listeler.
  const sayfaIcerik = [];
  const sayfaKaynak = [];
  for (const s of sayfalar) {
    const k = { gs: new Set(), x: new Set(), f: new Set() };
    sayfaIcerik.push(icerikAkisi(s, (...a) => { const ad = gs(...a); k.gs.add(ad); return ad; }, (kaynak) => { const ad = xobj(kaynak); k.x.add(ad); return ad; }, (aile) => { const ad = font(aile); k.f.add(ad); return ad; }));
    sayfaKaynak.push(k);
  }
  const kaynakMetni = (k) => {
    const g = [...gsListe.values()].filter((x) => k.gs.has(x.ad)).map((x) => `/${x.ad} << /Type /ExtGState /ca ${sayi(x.ca)} /CA ${sayi(x.CA)}${x.bm ? " /BM /Multiply" : ""} >>`).join(" ");
    const x = [...gorseller.values()].filter((v) => k.x.has(v.ad)).map((v) => `/${v.ad} ${v.no} 0 R`).join(" ");
    const f = [...fontlar.values()].filter((v) => k.f.has(v.ad)).map((v) => `/${v.ad} ${v.no} 0 R`).join(" ");
    return `<< /ProcSet [/PDF /Text /ImageC]${g ? ` /ExtGState << ${g} >>` : ""}${x ? ` /XObject << ${x} >>` : ""}${f ? ` /Font << ${f} >>` : ""} >>`;
  };

  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, `<< /Type /Pages /Kids [${sayfaNo.map((n) => n + " 0 R").join(" ")}] /Count ${sayfalar.length} >>`);
  for (let i = 0; i < sayfalar.length; i++) {
    const s = sayfalar[i];
    const icNo = yeniNo();
    const acik = [];
    for (const l of s.links || []) {
      const rect = `[${sayi(l.x)} ${sayi(s.h - l.y - l.h)} ${sayi(l.x + l.w)} ${sayi(s.h - l.y)}]`;
      let eylem = null;
      if (l.url) eylem = `/A << /S /URI /URI (${pdfMetni(l.url)}) >>`;
      else if (l.sayfa != null && konum.has(l.sayfa)) eylem = `/Dest [${sayfaNo[konum.get(l.sayfa)]} 0 R /Fit]`;
      if (eylem) acik.push({ n: yeniNo(), govde: `<< /Type /Annot /Subtype /Link /Rect ${rect} /Border [0 0 0] ${eylem} >>` });
    }
    // Sayfa yorumları: görüntü PDF'indeki gibi açılır not (Text). icerik çağırandan PDF dizesi olarak gelir.
    for (const y of s.notlar || []) {
      if (!y || !y.icerik) continue;
      const x = Math.min(Math.max(y.x - 10, 0), s.w - 20), ust = s.h - Math.min(Math.max(y.y - 20, 0), s.h - 20);
      const renk = y.cozuldu ? "0.2 0.78 0.35" : "1 0.62 0.04";
      acik.push({ n: yeniNo(), govde: `<< /Type /Annot /Subtype /Text /Rect [${sayi(x)} ${sayi(ust - 20)} ${sayi(x + 20)} ${sayi(ust)}] /Contents ${y.icerik} /Name /Comment /Open false /C [${renk}] /F 4 >>` });
    }
    const annots = acik.length ? ` /Annots [${acik.map((a) => a.n + " 0 R").join(" ")}]` : "";
    obj(sayfaNo[i], `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${sayi(s.w)} ${sayi(s.h)}] /Contents ${icNo} 0 R /Resources ${kaynakMetni(sayfaKaynak[i])}${annots} >>`);
    obj(icNo, await akis("", sayfaIcerik[i]));
    for (const a of acik) obj(a.n, a.govde);
    sayfaIcerik[i] = null;
  }
  // Yazı tipleri: PDF'in standart 14 yazı tipinden (gömülmez); Türkçe harfler kodlama farklarıyla.
  for (const [aile, f] of fontlar) {
    obj(f.no, `<< /Type /Font /Subtype /Type1 /BaseFont /${aile} /Encoding << /Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences [${PDF_FARKLAR}] >> >>`);
  }
  // Görseller
  for (const [kaynak, g] of gorseller) {
    const v = kaynak && kaynak.jpeg ? kaynak : secenek.gorselHazirla ? await secenek.gorselHazirla(kaynak) : null;
    if (v && v.jpeg) {
      obj(g.no, [`<< /Type /XObject /Subtype /Image /Width ${v.w} /Height ${v.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${v.jpeg.length} >>\nstream\n`, v.jpeg, "\nendstream"]);
    } else if (v && v.rgb) {
      let smask = "";
      if (v.alfa) {
        const no = yeniNo();
        obj(no, await akis(`/Type /XObject /Subtype /Image /Width ${v.w} /Height ${v.h} /ColorSpace /DeviceGray /BitsPerComponent 8 `, v.alfa));
        smask = `/SMask ${no} 0 R `;
      }
      obj(g.no, await akis(`/Type /XObject /Subtype /Image /Width ${v.w} /Height ${v.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 ${smask}`, v.rgb));
    } else {
      // Çözülemeyen görsel: 1×1 saydam (sayfa yine açılsın).
      obj(g.no, await akis("/Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceGray /BitsPerComponent 8 /Decode [1 0] ", new Uint8Array([0])));
    }
  }
  const count = sonNo + 1;
  const xref = length;
  push(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let i = 1; i < count; i++) push(String(offsets[i] || 0).padStart(10, "0") + (offsets[i] ? " 00000 n \n" : " 65535 f \n"));
  push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return parts;
}

/**
 * Tek sayfa SVG. secenek.gorselAdresi(kaynak) → data: adresi (eşzamansız). Bağlantılar <a> olarak
 * (yalnız web adresleri; SVG tek sayfa olduğu için sayfa bağlantısı yok).
 */
export async function vektorSvg(sayfa, secenek = {}) {
  const kac = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const renk = (r) => `rgb(${r.map((v) => Math.round(v * 255)).join(",")})`;
  const defs = [];
  const govde = [];
  const kirpIdleri = new Map();   // kirp dizisi -> id
  const kirpId = (kirp) => {
    if (!kirp || !kirp.length) return null;
    if (kirpIdleri.has(kirp)) return kirpIdleri.get(kirp);
    // İç içe kırpma: her yol bir öncekinin içine (clip-path zinciri).
    let onceki = null;
    for (const k of kirp) {
      const id = "k" + (defs.length + 1);
      defs.push(`<clipPath id="${id}"${onceki ? ` clip-path="url(#${onceki})"` : ""}><path d="${yolSvg(k.segs)}" clip-rule="${k.kural}"/></clipPath>`);
      onceki = id;
    }
    kirpIdleri.set(kirp, onceki);
    return onceki;
  };
  const gorselIdleri = new Map();
  for (const op of sayfa.ops) {
    const kid = kirpId(op.kirp);
    const ortak = (kid ? ` clip-path="url(#${kid})"` : "") + (op.karisim ? ` style="mix-blend-mode:multiply"` : "");
    if (op.t === "yazi") {
      const aile = op.aile === "Courier" ? "'Courier New', Courier, monospace" : "Helvetica, Arial, sans-serif";
      govde.push(`<g transform="matrix(${op.m.map(sayi).join(" ")})"${ortak}><text font-family="${aile}" font-size="${sayi(op.boy)}" fill="${renk(op.renk)}"${op.alfa < 1 ? ` fill-opacity="${sayi(op.alfa)}"` : ""} xml:space="preserve">` +
        op.satirlar.map((s) => `<tspan x="${sayi(s.x)}" y="${sayi(s.y)}">${kac(s.metin)}</tspan>`).join("") + "</text></g>");
      continue;
    }
    if (op.t === "gorsel") {
      if (!gorselIdleri.has(op.kaynak)) {
        const adres = op.kaynak && op.kaynak.dataURL ? op.kaynak.dataURL : secenek.gorselAdresi ? await secenek.gorselAdresi(op.kaynak) : null;
        if (!adres) continue;
        const id = "g" + (gorselIdleri.size + 1);
        defs.push(`<image id="${id}" width="1" height="1" preserveAspectRatio="none" href="${kac(adres)}"/>`);
        gorselIdleri.set(op.kaynak, id);
      }
      govde.push(`<use href="#${gorselIdleri.get(op.kaynak)}" transform="matrix(${op.m.map(sayi).join(" ")})"${op.alfa < 1 ? ` opacity="${sayi(op.alfa)}"` : ""}${ortak}/>`);
    } else if (op.boya === "fill") {
      govde.push(`<path d="${yolSvg(op.segs)}" fill="${renk(op.renk)}"${op.alfa < 1 ? ` fill-opacity="${sayi(op.alfa)}"` : ""}${op.kural === "evenodd" ? ` fill-rule="evenodd"` : ""}${ortak}/>`);
    } else {
      const c = op.cizgi;
      const dash = c.dash && c.dash.length && c.dash.some((x) => x > 0) ? ` stroke-dasharray="${c.dash.map(sayi).join(" ")}"${c.offset ? ` stroke-dashoffset="${sayi(c.offset)}"` : ""}` : "";
      govde.push(`<path d="${yolSvg(op.segs)}" fill="none" stroke="${renk(op.renk)}" stroke-width="${sayi(c.w)}" stroke-linecap="${c.cap}" stroke-linejoin="${c.join}"${dash}${op.alfa < 1 ? ` stroke-opacity="${sayi(op.alfa)}"` : ""}${ortak}/>`);
    }
  }
  for (const l of sayfa.links || []) {
    if (!l.url) continue;
    govde.push(`<a href="${kac(l.url)}" target="_blank"><rect x="${sayi(l.x)}" y="${sayi(l.y)}" width="${sayi(l.w)}" height="${sayi(l.h)}" fill="transparent"/></a>`);
  }
  const W = sayi(sayfa.w), H = sayi(sayfa.h);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}pt" height="${H}pt" viewBox="0 0 ${W} ${H}" style="isolation:isolate">\n` +
    (defs.length ? `<defs>${defs.join("")}</defs>\n` : "") + govde.join("\n") + "\n</svg>\n";
}
