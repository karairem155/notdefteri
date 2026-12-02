// Tablo nesnesi (kind "table"): veri modeli, ekrandaki ızgara ve tuvale çizim.
//
// Biçim: { cells: [[metin]], colW: [oran], rowH: [oran], header, border, headerBg, size, color, rect, rotation, z }
// Sütun genişlikleri ve satır yükseklikleri rect'e oran olarak tutuluyor: nesne boyutlandırılınca
// sütunlar oranlı büyüyüp küçülüyor, dışa aktarma da aynı oranlardan çiziyor.
// Bu dosya hiçbir şey içe aktarmıyor (node testi doğrudan yükleyebilsin diye).

export const TABLO_YAZI_TIPI = "-apple-system, 'SF Pro Text', 'Helvetica Neue', Arial, sans-serif";
export const TABLO_DOLGU = { x: 6, y: 4 };
export const TABLO_SATIR_ARALIGI = 1.3;
export const TABLO_ZEMIN = "rgba(255,255,255,0.92)";
const SUTUN_VARSAYILAN = 120;
const EN_KUCUK = 16;

/** Bir satır metne yetecek yükseklik (dolgu ve kenar çizgisi dahil). */
export function satirYuksekligi(size) {
  return Math.round(size * TABLO_SATIR_ARALIGI + TABLO_DOLGU.y * 2 + 2);
}

/** Yeni tablo verisi; `w`/`h` önerilen boyut (çağıran rect'e koyar). */
export function tabloOlustur(satir = 3, sutun = 3, size = 16) {
  satir = Math.max(1, Math.min(30, Math.round(satir)));
  sutun = Math.max(1, Math.min(12, Math.round(sutun)));
  return {
    cells: Array.from({ length: satir }, () => Array.from({ length: sutun }, () => "")),
    colW: Array.from({ length: sutun }, () => 1 / sutun),
    rowH: Array.from({ length: satir }, () => 1 / satir),
    header: true,
    border: "#8E99AB",
    headerBg: "#E8EEF7",
    size,
    color: "#1C1C1E",
    w: sutun * SUTUN_VARSAYILAN,
    h: satir * satirYuksekligi(size)
  };
}

export const satirSayisi = (t) => (t.cells || []).length;
export const sutunSayisi = (t) => (t.cells && t.cells[0] ? t.cells[0].length : 0);

/** Oranları toplamı 1 olacak şekilde düzeltir; uzunluk uymuyorsa eşit dağıtır. */
function oranla(dizi, n) {
  if (!Array.isArray(dizi) || dizi.length !== n || dizi.some((x) => !(x > 0))) return Array.from({ length: n }, () => 1 / n);
  const top = dizi.reduce((a, b) => a + b, 0);
  return dizi.map((x) => x / top);
}

/** Bozuk/eksik veriyi onarır (dikdörtgen hücre dizisi, oranlar). Tabloyu yerinde değiştirir. */
export function tabloDuzelt(t) {
  if (!Array.isArray(t.cells) || !t.cells.length) t.cells = [[""]];
  const sutun = Math.max(1, ...t.cells.map((r) => (Array.isArray(r) ? r.length : 0)));
  t.cells = t.cells.map((r) => Array.from({ length: sutun }, (_, i) => (Array.isArray(r) && r[i] != null ? String(r[i]) : "")));
  t.colW = oranla(t.colW, sutun);
  t.rowH = oranla(t.rowH, t.cells.length);
  if (!t.size) t.size = 16;
  return t;
}

/** Satır sınırları (px, nesnenin üstünden): [0, …, h]. */
export function satirSinirlari(t) {
  const out = [0];
  let y = 0;
  for (const f of t.rowH) { y += f * t.rect.h; out.push(y); }
  return out;
}

/** Sütun sınırları (px, nesnenin solundan): [0, …, w]. */
export function sutunSinirlari(t) {
  const out = [0];
  let x = 0;
  for (const f of t.colW) { x += f * t.rect.w; out.push(x); }
  return out;
}

/** Nesnenin içindeki nokta (sol üstten, döndürülmemiş) hangi hücrede. */
export function hucreBul(t, lx, ly) {
  const ys = satirSinirlari(t), xs = sutunSinirlari(t);
  let r = ys.findIndex((y, i) => i > 0 && ly < y) - 1;
  let c = xs.findIndex((x, i) => i > 0 && lx < x) - 1;
  if (r < 0) r = ly < 0 ? 0 : satirSayisi(t) - 1;
  if (c < 0) c = lx < 0 ? 0 : sutunSayisi(t) - 1;
  return { r, c };
}

/** `index` konumuna boş satır ekler (0 = en üst, satır sayısı = en alt). Tablo aşağı doğru uzar. */
export function satirEkle(t, index) {
  const n = satirSayisi(t);
  index = Math.max(0, Math.min(n, index));
  const px = t.rowH.map((f) => f * t.rect.h);
  const komsu = px[Math.min(index, n - 1)] || satirYuksekligi(t.size || 16);
  const yeni = Math.max(satirYuksekligi(t.size || 16), Math.min(komsu, satirYuksekligi(t.size || 16) * 2));
  px.splice(index, 0, yeni);
  t.cells.splice(index, 0, Array.from({ length: sutunSayisi(t) || 1 }, () => ""));
  const top = px.reduce((a, b) => a + b, 0);
  t.rect = { ...t.rect, h: top };
  t.rowH = px.map((x) => x / top);
  return index;
}

/** Satırı siler; tek satır kaldıysa silmez (false). Tablo kısalır. */
export function satirSil(t, index) {
  const n = satirSayisi(t);
  if (n <= 1 || index < 0 || index >= n) return false;
  const px = t.rowH.map((f) => f * t.rect.h);
  px.splice(index, 1);
  t.cells.splice(index, 1);
  const top = Math.max(EN_KUCUK, px.reduce((a, b) => a + b, 0));
  t.rect = { ...t.rect, h: top };
  t.rowH = oranla(px, px.length);
  return true;
}

/** `index` konumuna boş sütun ekler (0 = en sol). Tablo sağa doğru genişler. */
export function sutunEkle(t, index) {
  const n = sutunSayisi(t);
  index = Math.max(0, Math.min(n, index));
  const px = t.colW.map((f) => f * t.rect.w);
  const yeni = px.length ? px.reduce((a, b) => a + b, 0) / px.length : SUTUN_VARSAYILAN;
  px.splice(index, 0, yeni);
  for (const satir of t.cells) satir.splice(index, 0, "");
  const top = px.reduce((a, b) => a + b, 0);
  t.rect = { ...t.rect, w: top };
  t.colW = px.map((x) => x / top);
  return index;
}

/** Sütunu siler; tek sütun kaldıysa silmez (false). Tablo daralır. */
export function sutunSil(t, index) {
  const n = sutunSayisi(t);
  if (n <= 1 || index < 0 || index >= n) return false;
  const px = t.colW.map((f) => f * t.rect.w);
  px.splice(index, 1);
  for (const satir of t.cells) satir.splice(index, 1);
  const top = Math.max(EN_KUCUK, px.reduce((a, b) => a + b, 0));
  t.rect = { ...t.rect, w: top };
  t.colW = oranla(px, px.length);
  return true;
}

/** Satırın yüksekliğini en az `px` yapar (metin taşınca); tablo aşağı uzar. Değiştiyse true. */
export function satiriUzat(t, index, px) {
  const pxs = t.rowH.map((f) => f * t.rect.h);
  if (!(px > pxs[index] + 0.5)) return false;
  pxs[index] = Math.ceil(px);
  const top = pxs.reduce((a, b) => a + b, 0);
  t.rect = { ...t.rect, h: top };
  t.rowH = pxs.map((x) => x / top);
  return true;
}

/** Tab ile sonraki (geri = önceki) hücre; sondan sonra null. */
export function sonrakiHucre(t, r, c, geri = false) {
  const sut = sutunSayisi(t), sat = satirSayisi(t);
  let i = r * sut + c + (geri ? -1 : 1);
  if (i < 0 || i >= sut * sat) return null;
  return { r: Math.floor(i / sut), c: i % sut };
}

// ---------- ekrandaki ızgara ----------

/**
 * Izgara öğesi: hücreler `.tablo-hucre` (data-r, data-c). `duzenlenebilir` → contenteditable
 * (Scribble ve klavye ile yazılır). Hücre içeriği düz metin.
 */
export function tabloIzgarasi(t, duzenlenebilir = false) {
  const izgara = document.createElement("div");
  izgara.className = "tablo-izgara";
  izgaraOlcule(izgara, t);
  izgara.style.setProperty("--tbl-border", t.border || "#8E99AB");
  izgara.style.setProperty("--tbl-head", t.headerBg || "#E8EEF7");
  izgara.style.setProperty("--tbl-size", (t.size || 16) + "px");
  izgara.style.setProperty("--tbl-color", t.color || "#1C1C1E");
  const sat = satirSayisi(t), sut = sutunSayisi(t);
  t.cells.forEach((satir, r) => satir.forEach((metin, c) => {
    const hucre = document.createElement("div");
    hucre.className = "tablo-hucre" + (t.header && r === 0 ? " baslik" : "") + (c === sut - 1 ? " son-sutun" : "") + (r === sat - 1 ? " son-satir" : "");
    hucre.dataset.r = String(r);
    hucre.dataset.c = String(c);
    hucre.textContent = metin || "";
    if (duzenlenebilir) {
      // Safari ve Chrome "plaintext-only" biliyor; bilmeyen tarayıcı "true"ya düşer (metin yine innerText'ten okunur).
      hucre.setAttribute("contenteditable", "plaintext-only");
      if (hucre.contentEditable !== "plaintext-only") hucre.setAttribute("contenteditable", "true");
      hucre.setAttribute("spellcheck", "false");
      hucre.setAttribute("role", "textbox");
      hucre.setAttribute("aria-label", `Hücre ${r + 1}. satır ${c + 1}. sütun`);
    }
    izgara.append(hucre);
  }));
  return izgara;
}

/** Satır/sütun oranlarını ızgaraya yazar (yükseklik değişince yeniden kurmadan). */
export function izgaraOlcule(izgara, t) {
  izgara.style.gridTemplateColumns = t.colW.map((f) => `minmax(0, ${f.toFixed(5)}fr)`).join(" ");
  izgara.style.gridTemplateRows = t.rowH.map((f) => `minmax(0, ${f.toFixed(5)}fr)`).join(" ");
}

// ---------- tuvale çizim (dışa aktarma, sayfa çevirme görüntüsü) ----------

/** Metni hücre genişliğine sarar: satır sonları korunur, uzun kelime harf harf bölünür. */
export function metniSar(olc, metin, genislik) {
  const out = [];
  for (const paragraf of String(metin || "").split("\n")) {
    let satir = "";
    for (const kelime of paragraf.split(/ +/)) {
      const dene = satir ? satir + " " + kelime : kelime;
      if (olc(dene) <= genislik) { satir = dene; continue; }
      if (satir) { out.push(satir); satir = ""; }
      if (olc(kelime) <= genislik) { satir = kelime; continue; }
      // Tek kelime bile sığmıyor: harf harf böl.
      for (const harf of kelime) {
        if (satir && olc(satir + harf) > genislik) { out.push(satir); satir = harf; } else satir += harf;
      }
    }
    out.push(satir);
  }
  return out;
}

/** Tabloyu çizer; ctx nesnenin merkezine taşınmış ve döndürülmüş olmalı (pagerender böyle çağırıyor). */
export function tabloCiz(ctx, kaynak) {
  // Kopya üstünde onarılıyor: çizim kayıtlı veriyi değiştirmesin.
  const t = tabloDuzelt({ ...kaynak, cells: Array.isArray(kaynak.cells) ? kaynak.cells.map((r) => (Array.isArray(r) ? r.slice() : [])) : [] });
  const w = t.rect.w, hh = t.rect.h;
  const x0 = -w / 2, y0 = -hh / 2;
  const xs = sutunSinirlari(t), ys = satirSinirlari(t);
  const size = t.size || 16;
  ctx.save();
  ctx.fillStyle = TABLO_ZEMIN;
  ctx.fillRect(x0, y0, w, hh);
  if (t.header) { ctx.fillStyle = t.headerBg || "#E8EEF7"; ctx.fillRect(x0, y0, w, ys[1]); }
  ctx.fillStyle = t.color || "#1C1C1E";
  ctx.textBaseline = "top";
  const olc = (s) => ctx.measureText(s).width;
  t.cells.forEach((satir, r) => {
    ctx.font = `${t.header && r === 0 ? "600 " : ""}${size}px ${TABLO_YAZI_TIPI}`;
    satir.forEach((metin, c) => {
      if (!metin) return;
      const cx = x0 + xs[c], cy = y0 + ys[r], cw = xs[c + 1] - xs[c], ch = ys[r + 1] - ys[r];
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx, cy, cw, ch);
      ctx.clip();
      const satirlar = metniSar(olc, metin, Math.max(4, cw - TABLO_DOLGU.x * 2 - 1));
      // CSS satır kutusu: yazı, satır aralığının yarısı kadar aşağıda başlıyor.
      let y = cy + TABLO_DOLGU.y + size * (TABLO_SATIR_ARALIGI - 1) / 2;
      for (const s of satirlar) { ctx.fillText(s, cx + TABLO_DOLGU.x, y); y += size * TABLO_SATIR_ARALIGI; }
      ctx.restore();
    });
  });
  ctx.strokeStyle = t.border || "#8E99AB";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < xs.length - 1; i++) { ctx.moveTo(x0 + xs[i], y0); ctx.lineTo(x0 + xs[i], y0 + hh); }
  for (let i = 1; i < ys.length - 1; i++) { ctx.moveTo(x0, y0 + ys[i]); ctx.lineTo(x0 + w, y0 + ys[i]); }
  ctx.stroke();
  ctx.strokeRect(x0 + 0.5, y0 + 0.5, w - 1, hh - 1);
  ctx.restore();
}
