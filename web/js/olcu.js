// Ölçü hesapları: yakınlaştırma ön ayarları (rakip denetimi 3.3) ve cetvel ölçeği (2.10).
// Modül bağımsız (içe aktarma yok): test/nesne-testi.mjs doğrudan yüklüyor.
//
// Sayfa birimi 72 dpi nokta (PDF noktası): A4 595 × 842. 1 cm = 72 / 2,54 ≈ 28,35 nokta.
// "Gerçek boyut" (%100) PDF okuyucuların tanımı: 1 nokta = 96/72 CSS pikseli (A4 ≈ 794 px en).

export const NOKTA_CM = 72 / 2.54;
export const NOKTA_INC = 72;
export const GERCEK_OLCEK = 96 / 72;

/**
 * Ön ayarın editör yakınlaştırması (zoom). Ekrandaki ölçek fitScale × zoom.
 * tur: "sayfa" | "genislik" | "gercek" | sayı (yüzde, ör. 150)
 * o: { fitScale, sayfaW, sayfaH, govdeW, govdeH, kaydir, pay }
 *   Sayfa sayfa görünümde fitScale sayfayı (ya da çift sayfayı) ekrana sığdırır: zoom 1 = sayfaya sığdır.
 *   Dikey kaydırmada fitScale sütunun enine sığdırır: zoom 1 = genişliğe sığdır.
 */
export function onAyarZoom(tur, o) {
  const pay = o.pay == null ? 8 : o.pay;
  const genislikOlcegi = Math.max(0.01, (o.govdeW - pay) / Math.max(1, o.sayfaW));
  const sayfaOlcegi = Math.max(0.01, Math.min(genislikOlcegi, (o.govdeH - pay) / Math.max(1, o.sayfaH)));
  let olcek;
  if (tur === "sayfa") olcek = sayfaOlcegi;
  else if (tur === "genislik") olcek = genislikOlcegi;
  else if (tur === "gercek") olcek = GERCEK_OLCEK;
  else olcek = GERCEK_OLCEK * (Number(tur) || 100) / 100;
  return olcek / Math.max(0.01, o.fitScale);
}

/** Ekrandaki ölçeğin yüzde yazısı (gerçek boyuta göre): 1,333 → "%100". */
export function yuzdeYazisi(ekranOlcegi) {
  return "%" + Math.round(ekranOlcegi / GERCEK_OLCEK * 100);
}

/** Yakınlaştır / uzaklaştır adımları (gerçek boyutun yüzdesi). */
export const YUZDE_ADIMLARI = [25, 33, 50, 67, 75, 90, 100, 110, 125, 150, 175, 200, 250, 300, 400, 500];

/** Şimdiki yüzdeden bir sonraki (yon = 1) ya da önceki (yon = -1) adım. */
export function sonrakiYuzde(simdiki, yon) {
  if (yon > 0) return YUZDE_ADIMLARI.find((v) => v > simdiki + 0.5) || YUZDE_ADIMLARI[YUZDE_ADIMLARI.length - 1];
  return [...YUZDE_ADIMLARI].reverse().find((v) => v < simdiki - 0.5) || YUZDE_ADIMLARI[0];
}

// ---------- cetvel ----------

/** Cetvel birimleri: büyük çentik (numaralı), orta ve küçük çentik aralıkları (sayfa noktası). */
export const CETVEL_BIRIMLERI = {
  cm: { ad: "Santimetre", kisa: "cm", buyuk: NOKTA_CM, orta: NOKTA_CM / 2, kucuk: NOKTA_CM / 10 },
  inc: { ad: "İnç", kisa: "inç", buyuk: NOKTA_INC, orta: NOKTA_INC / 2, kucuk: NOKTA_INC / 8 }
};

export function cetvelBirimi(ad) {
  return CETVEL_BIRIMLERI[ad] || CETVEL_BIRIMLERI.cm;
}

/** Uzunluk (sayfa noktası) → "7,4 cm" / "2,9 inç" / "6 mm" (1 cm altı mm ile). */
export function uzunlukYazisi(nokta, birimAdi = "cm") {
  const n = Math.max(0, nokta);
  if (birimAdi === "inc") return (Math.round(n / NOKTA_INC * 100) / 100).toLocaleString("tr-TR") + " inç";
  const cm = n / NOKTA_CM;
  if (cm < 1) return Math.round(cm * 10).toLocaleString("tr-TR") + " mm";
  return (Math.round(cm * 10) / 10).toLocaleString("tr-TR") + " cm";
}

/** Cetvel kenarı boyunca ölçülen uzunluk: noktaların cetvel yönüne izdüşümünün kapsadığı aralık. */
export function cetveldekiUzunluk(noktalar, aciDerece) {
  if (!noktalar || noktalar.length < 2) return 0;
  const a = aciDerece * Math.PI / 180;
  const dx = Math.cos(a), dy = Math.sin(a);
  let en = Infinity, en2 = -Infinity;
  for (const p of noktalar) { const t = p[0] * dx + p[1] * dy; if (t < en) en = t; if (t > en2) en2 = t; }
  return en2 - en;
}

/** Cetvel üstündeki numaralı çentikler: [{ x, yazi }] (x cetvelin sol ucundan, nokta). */
export function cetvelNumaralari(uzunluk, birimAdi = "cm") {
  const b = cetvelBirimi(birimAdi);
  const out = [];
  for (let i = 0; i * b.buyuk <= uzunluk - 6; i++) out.push({ x: i * b.buyuk, yazi: String(i) });
  return out;
}

// ---------- görsel kırpma ----------

/**
 * Kırpılmış görselin kutudaki yeri (editör ve dışa aktarma aynı hesabı kullanır).
 * kirp: { x, y, w, h } görselin kendi ölçüsüne göre 0..1 (yoksa bütün görsel). Kırpılan bölge kutuyu
 * "cover" gibi doldurur (kırpmasız fotoğraftaki object-fit: cover ile aynı). Dönen dikdörtgen
 * görselin TAMAMININ çizileceği yer (kutuya göre); kutunun dışı kesilir.
 */
export function kirpYerlesimi(dogalW, dogalH, kirp, kutuW, kutuH) {
  const k = kirp || { x: 0, y: 0, w: 1, h: 1 };
  const kw = Math.max(1e-6, k.w * dogalW), kh = Math.max(1e-6, k.h * dogalH);
  const s = Math.max(kutuW / kw, kutuH / kh);
  return {
    x: (kutuW - kw * s) / 2 - k.x * dogalW * s,
    y: (kutuH - kh * s) / 2 - k.y * dogalH * s,
    w: dogalW * s,
    h: dogalH * s
  };
}

/** Kırpma dikdörtgenini 0..1 içine ve en az `en` boyuna sıkıştırır; bütün görselse null. */
export function kirpDuzelt(k, en = 0.04) {
  let w = Math.min(1, Math.max(en, k.w)), h = Math.min(1, Math.max(en, k.h));
  let x = Math.min(Math.max(0, k.x), 1 - w), y = Math.min(Math.max(0, k.y), 1 - h);
  const r = (v) => Math.round(v * 10000) / 10000;
  x = r(x); y = r(y); w = r(w); h = r(h);
  if (x <= 0.0005 && y <= 0.0005 && w >= 0.9995 && h >= 0.9995) return null;
  return { x, y, w, h };
}
