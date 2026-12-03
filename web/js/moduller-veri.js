// P8 modüllerinin (yorumlar, görünümler, alt sayfalar, çıkartma paketleri) saf işlevleri.
// DOM'a dokunmaz: node testleri (test/moduller-testi.mjs) doğrudan içe aktarıyor.

// ---------- sayfa yorumları (page.yorumlar) ----------
//
// Yorum: { id, x, y, metin, cozuldu, tarih, guncel } — x, y sayfa biriminde (iğnenin ucu).
// Eski sayfalarda alan yok: okuyan her işlev yokluğu boş liste sayar.

export const YORUM_UZUNLUK = 2000;

/** Sayfanın yorumları (alan yoksa boş dizi; sayfaya alan EKLEMEZ). */
export function yorumlariOku(page) {
  return Array.isArray(page && page.yorumlar) ? page.yorumlar : [];
}

/** Metni temizler: baştaki/sondaki boşluk, en çok YORUM_UZUNLUK karakter. */
export function yorumMetni(metin) {
  return String(metin == null ? "" : metin).replace(/\r\n?/g, "\n").trim().slice(0, YORUM_UZUNLUK);
}

/** Sayfaya yorum ekler (sayfayı yerinde değiştirir); eklenen yorum döner. Koordinat sayfaya kırpılır. */
export function yorumEkle(page, { x, y, metin }, id, simdi = Date.now()) {
  const w = (page.size && page.size.w) || 0, hh = (page.size && page.size.h) || 0;
  const yorum = {
    id,
    x: Math.round(Math.min(Math.max(Number(x) || 0, 0), w) * 10) / 10,
    y: Math.round(Math.min(Math.max(Number(y) || 0, 0), hh) * 10) / 10,
    metin: yorumMetni(metin),
    cozuldu: false,
    tarih: simdi,
    guncel: simdi
  };
  if (!Array.isArray(page.yorumlar)) page.yorumlar = [];
  page.yorumlar.push(yorum);
  return yorum;
}

/** Yorumu değiştirir ({ metin?, cozuldu?, x?, y? }); bulunamazsa null. */
export function yorumGuncelle(page, id, degisen, simdi = Date.now()) {
  const y = yorumlariOku(page).find((o) => o.id === id);
  if (!y) return null;
  if ("metin" in degisen) y.metin = yorumMetni(degisen.metin);
  if ("cozuldu" in degisen) y.cozuldu = !!degisen.cozuldu;
  if ("x" in degisen) y.x = Math.min(Math.max(Number(degisen.x) || 0, 0), page.size.w);
  if ("y" in degisen) y.y = Math.min(Math.max(Number(degisen.y) || 0, 0), page.size.h);
  y.guncel = simdi;
  return y;
}

/** Yorumu siler; son yorum gidince alan da kalkar (eski sayfa biçimine döner). Silindiyse true. */
export function yorumSil(page, id) {
  const once = yorumlariOku(page).length;
  if (!once) return false;
  page.yorumlar = page.yorumlar.filter((o) => o.id !== id);
  if (!page.yorumlar.length) delete page.yorumlar;
  return page.yorumlar ? page.yorumlar.length < once : true;
}

/**
 * Defterin bütün yorumları, sayfa sırasıyla: [{ pageId, sayfaNo, no, yorum }].
 * no: sayfadaki sırası (iğnede yazan sayı). cozulenler false ise çözülenler atlanır.
 */
export function yorumListesi(notebook, { cozulenler = true } = {}) {
  const out = [];
  (notebook && notebook.pages || []).forEach((p, i) => {
    yorumlariOku(p).forEach((y, k) => {
      if (!cozulenler && y.cozuldu) return;
      out.push({ pageId: p.id, sayfaNo: i + 1, no: k + 1, yorum: y });
    });
  });
  return out;
}

/** { toplam, acik } */
export function yorumSayisi(notebook) {
  let toplam = 0, acik = 0;
  for (const p of (notebook && notebook.pages) || []) for (const y of yorumlariOku(p)) { toplam++; if (!y.cozuldu) acik++; }
  return { toplam, acik };
}

// ---------- kayıtlı görünümler (nb.gorunumler) ----------
//
// Görünüm: { id, ad, sayfa, zoom, x, y } — x, y ekranın ortasına gelen nokta (sayfa birimi).

export const GORUNUM_ZOOM = [0.5, 6];

export function gorunumZoom(z) {
  const v = Number(z);
  if (!Number.isFinite(v)) return 1;
  return Math.min(GORUNUM_ZOOM[1], Math.max(GORUNUM_ZOOM[0], v));
}

/** Kendiliğinden verilen ad: "4. sayfa · %180". */
export function gorunumAdi(sayfaNo, zoom) {
  return `${sayfaNo}. sayfa · %${Math.round(gorunumZoom(zoom) * 100)}`;
}

/** Görünüm kaydı (veri doğrulanmış). */
export function gorunumKaydi({ id, ad, sayfa, zoom, x, y }, sayfaNo) {
  const z = gorunumZoom(zoom);
  const temiz = String(ad == null ? "" : ad).trim().slice(0, 80);
  return { id, ad: temiz || gorunumAdi(sayfaNo, z), sayfa, zoom: Math.round(z * 1000) / 1000, x: Math.round((Number(x) || 0) * 10) / 10, y: Math.round((Number(y) || 0) * 10) / 10 };
}

/** Defterin görünümleri; sayfası silinmiş olanlar `kayip: true` ile işaretli (silinmez). */
export function gorunumListesi(notebook) {
  const pages = (notebook && notebook.pages) || [];
  return (Array.isArray(notebook && notebook.gorunumler) ? notebook.gorunumler : []).map((g) => {
    const i = pages.findIndex((p) => p.id === g.sayfa);
    return { ...g, sayfaNo: i + 1, kayip: i < 0 };
  });
}

/** Sunum adımı: sıradaki (yon +1) ya da önceki (−1) geçerli dizin; sınırda aynı kalır. */
export function sunumAdimi(i, yon, adet) {
  if (adet <= 0) return -1;
  return Math.min(adet - 1, Math.max(0, i + (yon < 0 ? -1 : 1)));
}

// ---------- alt sayfalar ----------
//
// Alt sayfa defterde sıradan bir sayfa: üst sayfasının hemen arkasında durur, `ustSayfa` alanı üstün
// kimliğini tutar. İki sayfa birbirine görünür bağlantı nesneleriyle (kind "link", altSayfa: "alt" | "ust")
// bağlı: dışa aktarmada PDF bağlantısı, sayfa kopyalama/taşımada bağlantı yönlendirmesi kendiliğinden çalışır.

/** `page`, `ustId`'nin alt sayfası mı (torunlar da)? Döngüye karşı korumalı. */
export function soyundanMi(pages, page, ustId) {
  const byId = new Map(pages.map((p) => [p.id, p]));
  let p = page, adim = 0;
  while (p && p.ustSayfa && adim++ < 64) {
    if (p.ustSayfa === ustId) return true;
    p = byId.get(p.ustSayfa);
  }
  return false;
}

/** Yeni alt sayfanın konacağı sıra: üst sayfanın ve ardındaki bütün alt sayfalarının hemen arkası. */
export function altSayfaKonumu(pages, ustId) {
  const i = pages.findIndex((p) => p.id === ustId);
  if (i < 0) return pages.length;
  let k = i + 1;
  while (k < pages.length && soyundanMi(pages, pages[k], ustId)) k++;
  return k;
}

/** Doğrudan alt sayfalar (defterdeki sırayla). */
export function altSayfalar(pages, ustId) {
  return pages.filter((p) => p.ustSayfa === ustId);
}

export const CIP = { w: 150, h: 30, pay: 14, aralik: 8 };

/** Sayfadaki n. bağlantı çipinin yeri (sağ üst köşeden aşağı doğru; sayfa birimi). */
export function cipYeri(page, sira) {
  const w = Math.min(CIP.w, Math.max(60, page.size.w - 2 * CIP.pay));
  const y = CIP.pay + sira * (CIP.h + CIP.aralik);
  return { x: page.size.w - w - CIP.pay, y: Math.min(y, Math.max(0, page.size.h - CIP.h - CIP.pay)), w, h: CIP.h };
}

/** Sayfadaki alt/üst sayfa çipleri (link nesneleri). */
export function cipler(page) {
  return (page.objects || []).filter((o) => o.kind === "link" && o.altSayfa);
}

/** Hedefi defterde olmayan çipler (silinmiş alt sayfa). */
export function kopukCipler(page, pages) {
  const ids = new Set(pages.map((p) => p.id));
  return cipler(page).filter((o) => !o.baglanti || !ids.has(o.baglanti.sayfa));
}

// ---------- çıkartma / washi paketleri (settings.cikartmaPaketleri) ----------
//
// Paket: { id, ad, tur: "cikartma" | "washi", tarih, gorseller: [{ asset, w, h }] }

export const PAKET_EN_COK = 300;            // bir paketteki görsel sınırı
export const PAKET_DOSYA_EN_COK = 15e6;     // tek görsel (bayt)

/** Pakete alınacak görsel türü mü (dosya adına göre; gizli/sistem dosyaları değil). */
export function paketGorselMi(ad) {
  const s = String(ad || "");
  const son = s.split("/").pop();
  if (!son || son.startsWith(".") || s.startsWith("__MACOSX/") || s.includes("/__MACOSX/")) return false;
  return /\.(png|jpe?g|webp|gif)$/i.test(son);
}

/** Dosya adının MIME türü (zip içindeki girdilerin türü yok). */
export function gorselTuru(ad) {
  const m = /\.([a-z0-9]+)$/i.exec(String(ad || ""));
  const uz = m ? m[1].toLowerCase() : "";
  return { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" }[uz] || "";
}

/** Zip / dosya adından paket adı: uzantı ve klasör atılır, _ ve - boşluk olur. */
export function paketAdi(dosyaAdi) {
  return String(dosyaAdi || "").split(/[\\/]/).pop().replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}

/** Ayarlardaki paket listesini doğrular (bozuk kayıtları atar). */
export function paketleriOku(liste) {
  return (Array.isArray(liste) ? liste : []).filter((p) => p && p.id && Array.isArray(p.gorseller)).map((p) => ({
    id: p.id, ad: String(p.ad || ""), tur: p.tur === "washi" ? "washi" : "cikartma", tarih: p.tarih || 0,
    gorseller: p.gorseller.filter((g) => g && g.asset)
  }));
}

// ---------- daktilo belgesi (15.3) ----------
//
// Klavyeyle yazılan metin sayfalara satır satır dizilir: her sayfada tek bir yazı nesnesi (daktilo: true),
// sayfa `daktilo: { belge, parca }` taşır; belgenin asıl metni nb.daktiloBelgeleri'nde.

export const DAKTILO = { kenar: 48, boyut: 15, satirAraligi: 1.25, ic: { x: 8, y: 6 }, yazi: "'American Typewriter', 'Courier New', ui-monospace, Menlo, monospace" };

/** Kelime kelime sarar; tek başına sığmayan kelimeyi harf harf böler. `olcu(metin)` genişlik verir. */
export function satirlaraBol(metin, enGenis, olcu) {
  const out = [];
  const bol = (kelime) => {   // sığmayan kelime: parçalar (sonuncusu açık kalır)
    const parcalar = [];
    let parca = "";
    for (const ch of kelime) {
      if (parca && olcu(parca + ch) > enGenis) { parcalar.push(parca); parca = ""; }
      parca += ch;
    }
    parcalar.push(parca);
    return parcalar;
  };
  for (const paragraf of String(metin || "").replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n")) {
    let satir = "";
    for (const kelime of paragraf.split(/(\s+)/).filter(Boolean)) {
      if (olcu(satir + kelime) <= enGenis) { satir += kelime; continue; }
      if (/^\s+$/.test(kelime)) { out.push(satir); satir = ""; continue; }   // satır sonundaki boşluk yutulur
      if (satir.trim()) out.push(satir.replace(/\s+$/, ""));
      const p = bol(kelime);
      out.push(...p.slice(0, -1));
      satir = p[p.length - 1];
    }
    out.push(satir.replace(/\s+$/, ""));
  }
  return out;
}

/** Sayfaya sığan satır sayısı ve satır genişliği (sayfa birimi). */
export function daktiloOlcusu(size, boyut = DAKTILO.boyut) {
  // 4 birim pay: tarayıcının satır kırması ölçümle aynı yerde kırsın (yuvarlama farkı).
  const genislik = size.w - 2 * DAKTILO.kenar - 2 * DAKTILO.ic.x - 4;
  const yukseklik = size.h - 2 * DAKTILO.kenar - 2 * DAKTILO.ic.y;
  return { genislik, satir: Math.max(1, Math.floor(yukseklik / (boyut * DAKTILO.satirAraligi))) };
}

/** Metni sayfalara böler: her eleman bir sayfanın yazısı (satırlar \n ile). Boş metin tek boş sayfa. */
export function daktiloSayfalari(metin, size, olcu, boyut = DAKTILO.boyut) {
  const o = daktiloOlcusu(size, boyut);
  const satirlar = satirlaraBol(metin, o.genislik, olcu);
  // Sondaki boş satırlar yeni sayfa açtırmasın.
  while (satirlar.length > 1 && satirlar[satirlar.length - 1] === "") satirlar.pop();
  const out = [];
  for (let i = 0; i < satirlar.length; i += o.satir) out.push(satirlar.slice(i, i + o.satir).join("\n"));
  return out.length ? out : [""];
}

/** Yazı nesnesinin kutusu (kenar boşluğu içinde, sayfa birimi). */
export function daktiloKutusu(size) {
  return { x: DAKTILO.kenar, y: DAKTILO.kenar, w: size.w - 2 * DAKTILO.kenar, h: size.h - 2 * DAKTILO.kenar };
}

// ---------- PDF ----------

/** PDF metin dizesi (UTF-16BE, BOM'lu onaltılık): Türkçe harfler kaybolmasın. */
export function pdfUnicode(metin) {
  let hex = "FEFF";
  for (const ch of String(metin || "")) {
    const kod = ch.codePointAt(0);
    if (kod > 0xffff) {
      const v = kod - 0x10000;
      hex += (0xd800 + (v >> 10)).toString(16).padStart(4, "0") + (0xdc00 + (v & 0x3ff)).toString(16).padStart(4, "0");
    } else hex += kod.toString(16).padStart(4, "0");
  }
  return "<" + hex.toUpperCase() + ">";
}

/**
 * Dışa aktarılan görsele (PNG/JPG) yorum iğneleri: numaralı küçük balonlar. ctx sayfa biriminde
 * (renderPageCanvas ölçeği uygulanmış). Yorum metni görsele yazılmaz (PDF'te ayrı not olarak gider).
 */
export function yorumIgneleriniCiz(ctx, page, { cozulenler = true } = {}) {
  const liste = yorumlariOku(page);
  liste.forEach((y, k) => {
    if (!cozulenler && y.cozuldu) return;
    const r = 11, cx = y.x, cy = y.y - r - 6;
    ctx.save();
    ctx.globalAlpha = y.cozuldu ? 0.6 : 1;
    ctx.fillStyle = y.cozuldu ? "#34c759" : "#ff9f0a";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 2.25);
    ctx.lineTo(y.x, y.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 12px -apple-system, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(k + 1), cx, cy + 0.5);
    ctx.restore();
  });
}
