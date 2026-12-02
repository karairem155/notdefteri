// Bilgi kartlarının hesabı (DOM yok): deste kurma, aralıklı tekrar (SM-2), kırpma kutusu.
// kartlar.js arayüzü bu dosyayı kullanır; test/kartlar-testi.mjs doğrudan yükler.
//
// Defterdeki veri (yoksa boş sayılır, eski defterler olduğu gibi çalışır):
//   nb.kartlar = {
//     elle:  [{ id, soru, cevap, pageId|null, t }],          // elle yazılan soru / cevap
//     durum: { [kartId]: { ef, aralik, tekrar, sonraki, son } },   // tekrar takvimi
//     haric: [kartId]                                       // desteden çıkarılan örtü kartları
//   }
// Örtü kartı kimliği "o:<sayfa>:<örtü>", elle kart "e:<id>". Örtü kartı ayrıca saklanmaz: sayfadaki
// her ezber örtüsü (buzlu ya da desenli) kendiliğinden karttır; örtü silinince kart da düşer.

export const GUN = 86400000;
export const DAKIKA = 60000;
/** Yanlış bilinen kart bu kadar sonra yine sorulur (aynı oturumda). */
export const TEKRAR_DK = 10;
/** Bir oturumda en çok bu kadar yeni kart gelir (geri kalanı sonraki günlere). */
export const GUNLUK_YENI = 20;

/** Puanlar: SM-2'nin 0-5 ölçeğinden dördü (Anki'deki gibi). */
export const NOTLAR = [
  { not: 1, ad: "Tekrar" },
  { not: 3, ad: "Zor" },
  { not: 4, ad: "İyi" },
  { not: 5, ad: "Kolay" }
];

/** Defterin kart verisi; yoksa boş (defter değiştirilmez). */
export function kartVerisi(notebook) {
  const k = (notebook && notebook.kartlar) || {};
  return {
    elle: Array.isArray(k.elle) ? k.elle : [],
    durum: k.durum && typeof k.durum === "object" ? k.durum : {},
    haric: Array.isArray(k.haric) ? k.haric : []
  };
}

/** Defterde kart verisi yoksa kurar ve döndürür (store.mutate içinde çağrılır). */
export function kartVerisiHazirla(notebook) {
  const v = kartVerisi(notebook);
  notebook.kartlar = { ...(notebook.kartlar || {}), elle: v.elle, durum: v.durum, haric: v.haric };
  return notebook.kartlar;
}

export const ortuKartId = (pageId, coverId) => `o:${pageId}:${coverId}`;
export const elleKartId = (id) => `e:${id}`;

/**
 * Destedeki kartlar, defterdeki sırayla: önce sayfa sırası (örtüler sayfadaki sırasıyla),
 * sayfaya bağlı elle kartlar o sayfanın arkasında, bağsızlar en sonda.
 * Her kart: { id, tur: "ortu" | "elle", pageId, sayfaNo, coverId?, soru?, cevap?, durum|null }.
 */
export function desteKur(notebook) {
  const v = kartVerisi(notebook);
  const haric = new Set(v.haric);
  const sayfalar = (notebook && notebook.pages) || [];
  const sayfaNo = new Map(sayfalar.map((p, i) => [p.id, i + 1]));
  const elleSayfada = new Map();
  const bagsiz = [];
  for (const e of v.elle) {
    if (!e || !e.id) continue;
    const kart = { id: elleKartId(e.id), tur: "elle", elleId: e.id, pageId: e.pageId && sayfaNo.has(e.pageId) ? e.pageId : null, soru: e.soru || "", cevap: e.cevap || "", durum: v.durum[elleKartId(e.id)] || null };
    kart.sayfaNo = kart.pageId ? sayfaNo.get(kart.pageId) : null;
    if (kart.pageId) { if (!elleSayfada.has(kart.pageId)) elleSayfada.set(kart.pageId, []); elleSayfada.get(kart.pageId).push(kart); }
    else bagsiz.push(kart);
  }
  const deste = [];
  for (const p of sayfalar) {
    for (const c of p.covers || []) {
      if (!c || !c.id || !c.rect) continue;
      const id = ortuKartId(p.id, c.id);
      if (haric.has(id)) continue;
      deste.push({ id, tur: "ortu", pageId: p.id, sayfaNo: sayfaNo.get(p.id), coverId: c.id, durum: v.durum[id] || null });
    }
    if (elleSayfada.has(p.id)) deste.push(...elleSayfada.get(p.id));
  }
  return deste.concat(bagsiz);
}

/** Yerel saatle günün başı (tekrar günü gece yarısı başlar). */
export function gunBasi(zaman) {
  const d = new Date(zaman);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Kart bugün sorulmalı mı: yeni (hiç çalışılmamış) ya da vadesi gelmiş. */
export function vadesiGeldiMi(kart, simdi) {
  return !kart.durum || !(kart.durum.sonraki > simdi);
}

/**
 * SM-2: kartın yeni takvimi. `not` 1 (Tekrar) / 3 (Zor) / 4 (İyi) / 5 (Kolay).
 *  - 3'ün altı: kart baştan öğrenilir, 10 dk sonra yine sorulur, kolaylık 0,2 düşer.
 *  - İlk doğru 1 gün, ikinci 6 gün, sonra önceki aralık × kolaylık (Zor'da × 1,2, Kolay'da ek × 1,3).
 *  - Kolaylık (ef) SM-2 formülüyle güncellenir, 1,3'ün altına inmez.
 * Gün aralığı gece yarısına yuvarlanır: "3 gün sonra" o günün başında hazır olur.
 */
export function puanla(durum, not, simdi) {
  const d = durum ? { ...durum } : { ef: 2.5, aralik: 0, tekrar: 0, sonraki: 0 };
  let ef = Number.isFinite(d.ef) ? d.ef : 2.5;
  let aralik = Number.isFinite(d.aralik) ? d.aralik : 0;
  let tekrar = Number.isFinite(d.tekrar) ? d.tekrar : 0;
  if (not < 3) {
    tekrar = 0;
    aralik = 0;
    ef = Math.max(1.3, ef - 0.2);
    return { ef: yuvarla(ef), aralik, tekrar, sonraki: simdi + TEKRAR_DK * DAKIKA, son: simdi };
  }
  tekrar += 1;
  if (tekrar === 1) aralik = not === 5 ? 3 : 1;
  else if (tekrar === 2) aralik = not === 3 ? 3 : not === 5 ? 8 : 6;
  else aralik = Math.max(aralik + 1, Math.round(aralik * (not === 3 ? 1.2 : not === 5 ? ef * 1.3 : ef)));
  ef = Math.max(1.3, ef + (0.1 - (5 - not) * (0.08 + (5 - not) * 0.02)));
  return { ef: yuvarla(ef), aralik, tekrar, sonraki: gunBasi(simdi) + aralik * GUN, son: simdi };
}

const yuvarla = (x) => Math.round(x * 1000) / 1000;

/** Düğmenin altındaki kısa süre yazısı: "10 dk", "1 gün", "3 hf", "2 ay". */
export function sureYazisi(durum, simdi) {
  if (!durum) return "";
  if (durum.aralik === 0) return `${Math.max(1, Math.round((durum.sonraki - simdi) / DAKIKA))} dk`;
  const g = durum.aralik;
  if (g < 14) return `${g} gün`;
  if (g < 60) return `${Math.round(g / 7)} hf`;
  if (g < 365) return `${Math.round(g / 30)} ay`;
  return `${Math.round((g / 365) * 10) / 10} yıl`.replace(".", ",");
}

/**
 * Oturumun sırası: vadesi gelmiş kartlar (en eski vade önce), sonra yeni kartlar
 * (deste sırasıyla, en çok `yeniSiniri`).
 */
export function oturumSirasi(deste, simdi, yeniSiniri = GUNLUK_YENI) {
  const vadeli = deste.filter((k) => k.durum && !(k.durum.sonraki > simdi)).sort((a, b) => a.durum.sonraki - b.durum.sonraki);
  const yeni = deste.filter((k) => !k.durum).slice(0, Math.max(0, yeniSiniri));
  return vadeli.concat(yeni);
}

/** Destenin özeti: toplam, yeni, bugün vadesi gelen, en yakın gelecek vade (yoksa null). */
export function desteOzeti(deste, simdi) {
  let yeni = 0, vadeli = 0, enYakin = null;
  for (const k of deste) {
    if (!k.durum) { yeni++; continue; }
    if (!(k.durum.sonraki > simdi)) vadeli++;
    else if (enYakin === null || k.durum.sonraki < enYakin) enYakin = k.durum.sonraki;
  }
  return { toplam: deste.length, yeni, vadeli, enYakin };
}

/** "Bugün", "yarın", "3 gün sonra", "12 Ara" gibi vade yazısı. */
export function vadeYazisi(zaman, simdi) {
  if (zaman == null) return "";
  if (zaman <= simdi) return "Bugün";
  const fark = Math.round((gunBasi(zaman) - gunBasi(simdi)) / GUN);
  if (fark <= 0) return "Bugün";
  if (fark === 1) return "Yarın";
  if (fark < 7) return `${fark} gün sonra`;
  return new Date(zaman).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
}

/**
 * Örtü kartında gösterilecek sayfa parçası (sayfa birimi): örtünün döndürülmüş sınır kutusu ve
 * çevresi (soldaki/sağdaki yazı soru gibi okunsun diye yanlara daha geniş), sayfaya kırpılmış.
 */
export function kirpmaKutusu(rect, rotation, size) {
  const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
  const a = ((rotation || 0) * Math.PI) / 180;
  const cos = Math.abs(Math.cos(a)), sin = Math.abs(Math.sin(a));
  const bw = rect.w * cos + rect.h * sin, bh = rect.w * sin + rect.h * cos;
  // Satırın baştan sona görünmesi en iyi bağlam: dar sayfada bütün genişlik, geniş sayfada ±450.
  const yanPay = Math.max(450, bw * 0.6);
  const ustPay = Math.max(60, bh * 1.2);
  const x0 = Math.max(0, Math.floor(cx - bw / 2 - yanPay));
  const x1 = Math.min(size.w, Math.ceil(cx + bw / 2 + yanPay));
  const y0 = Math.max(0, Math.floor(cy - bh / 2 - ustPay));
  const y1 = Math.min(size.h, Math.ceil(cy + bh / 2 + ustPay));
  return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
}
