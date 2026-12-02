// Kütüphanenin kuralları (2 Ara, rakip denetimi P3): akıllı klasör eşleşmesi, sıralama,
// toplu etiketleme ve hızlı not adı. Hiçbir şey içe aktarmıyor (store, DOM yok): hem
// library.js kullanıyor hem de test/kutuphane-testi.mjs Node'da doğrudan deniyor.

const GUN = 86400000;

/** Sıralama seçenekleri (Ayar: kutuphaneSirasi). Favoriler her sırada önde kalır. */
export const SIRALAMALAR = [
  { id: "duzenleme", ad: "Düzenleme tarihi" },
  { id: "olusturma", ad: "Oluşturma tarihi" },
  { id: "ad", ad: "Ad" }
];

/** Akıllı klasörün tarih seçenekleri. */
export const TARIH_SECENEKLERI = [
  { id: null, ad: "Fark etmez" },
  { id: "bugun", ad: "Bugün" },
  { id: "7", ad: "Son 7 gün" },
  { id: "30", ad: "Son 30 gün" }
];

const adKarsilastir = (a, b) => String(a || "").localeCompare(String(b || ""), "tr", { numeric: true, sensitivity: "base" });

/** Defterleri seçilen sıraya dizer (yeni dizi). Favoriler önde, sonra seçilen ölçüt. */
export function defterSirala(liste, sira = "duzenleme") {
  return [...liste].sort((a, b) => {
    if (!!a.isFavourite !== !!b.isFavourite) return a.isFavourite ? -1 : 1;
    if (sira === "ad") return adKarsilastir(a.title, b.title) || (b.updatedAt || 0) - (a.updatedAt || 0);
    if (sira === "olusturma") return (b.createdAt || 0) - (a.createdAt || 0) || (b.updatedAt || 0) - (a.updatedAt || 0);
    return (b.updatedAt || 0) - (a.updatedAt || 0);
  });
}

/** Klasör adları: "Ad" sırasında alfabetik, öbür sıralarda kullanıcının sırası. */
export function klasorSirala(adlar, sira = "duzenleme") {
  return sira === "ad" ? [...adlar].sort(adKarsilastir) : [...adlar];
}

/** Boş kural: kayıtlı ama hiçbir koşulu olmayan akıllı klasör (kaydetmeye izin verilmez). */
export function kuralBosMu(kural) {
  if (!kural) return true;
  return !(kural.etiketler && kural.etiketler.length) && !kural.tarih && !kural.favori;
}

/** Kuralın tarih sınırı (ms); tarih koşulu yoksa null. */
export function tarihSiniri(tarih, simdi = Date.now()) {
  if (!tarih) return null;
  if (tarih === "bugun") { const t = new Date(simdi); return new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime(); }
  const gun = Number(tarih);
  return Number.isFinite(gun) && gun > 0 ? simdi - gun * GUN : null;
}

/**
 * Defter akıllı klasörün kuralına uyuyor mu? Bütün koşullar birlikte (VE) aranır.
 * kural = { etiketler: [], etiketKipi: "herhangi" | "hepsi", tarih: null | "bugun" | "7" | "30",
 *           tarihAlani: "updatedAt" | "createdAt", favori: bool }
 * Çöpteki defter hiçbir zaman uymaz; boş kural hiçbir deftere uymaz.
 */
export function akilliUyar(defter, kural, simdi = Date.now()) {
  if (!defter || defter.isTrashed || kuralBosMu(kural)) return false;
  if (kural.favori && !defter.isFavourite) return false;
  const istenen = kural.etiketler || [];
  if (istenen.length) {
    const var_ = new Set(defter.etiketler || []);
    const uyan = istenen.filter((e) => var_.has(e)).length;
    if (kural.etiketKipi === "hepsi" ? uyan < istenen.length : uyan === 0) return false;
  }
  const sinir = tarihSiniri(kural.tarih, simdi);
  if (sinir !== null) {
    const alan = kural.tarihAlani === "createdAt" ? "createdAt" : "updatedAt";
    if (!((defter[alan] || 0) >= sinir)) return false;
  }
  return true;
}

/** Kuralın kısa Türkçe özeti: "#ödev veya #sınav · son 7 günde düzenlenen · favori". */
export function kuralYazisi(kural) {
  if (kuralBosMu(kural)) return "Koşul yok";
  const parca = [];
  const e = kural.etiketler || [];
  if (e.length) parca.push(e.map((x) => "#" + x).join(kural.etiketKipi === "hepsi" ? " ve " : " veya "));
  if (kural.tarih) {
    const fiil = kural.tarihAlani === "createdAt" ? "oluşturulan" : "düzenlenen";
    parca.push(kural.tarih === "bugun" ? `bugün ${fiil}` : `son ${kural.tarih} günde ${fiil}`);
  }
  if (kural.favori) parca.push("favori");
  return parca.join(" · ");
}

/** Kaydedilecek kuralı temizler: bilinmeyen alanlar atılır, etiketler tekilleşir. */
export function kuralTemizle(kural = {}) {
  const etiketler = [...new Set((kural.etiketler || []).map((e) => String(e).trim()).filter(Boolean))];
  return {
    etiketler,
    etiketKipi: kural.etiketKipi === "hepsi" ? "hepsi" : "herhangi",
    tarih: ["bugun", "7", "30"].includes(kural.tarih) ? kural.tarih : null,
    tarihAlani: kural.tarihAlani === "createdAt" ? "createdAt" : "updatedAt",
    favori: !!kural.favori
  };
}

/**
 * Seçili defterlerde bir etiketin durumu: "hepsi" (hepsinde var), "bazi", "yok".
 * `listeler`: her defterin etiket dizisi.
 */
export function etiketDurumu(listeler, etiket) {
  if (!listeler.length) return "yok";
  const sayi = listeler.filter((l) => (l || []).includes(etiket)).length;
  return sayi === 0 ? "yok" : sayi === listeler.length ? "hepsi" : "bazi";
}

/**
 * Toplu etiketleme: `durumlar` etiket -> "hepsi" | "yok" | "bazi". "hepsi" her deftere eklenir,
 * "yok" her defterden çıkarılır, "bazi" dokunulmaz. Defterin kendi sırası korunur.
 */
export function topluEtiketle(etiketler, durumlar) {
  const sonuc = (etiketler || []).filter((e) => durumlar[e] !== "yok");
  for (const [e, d] of Object.entries(durumlar)) if (d === "hepsi" && !sonuc.includes(e)) sonuc.push(e);
  return sonuc;
}

/** Hızlı notun adı: "Hızlı not 2 Ara 14:05". Yalnız tarih ve saat; başka metin yok. */
export function hizliNotAdi(tarih = new Date()) {
  const gun = tarih.toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
  const saat = `${String(tarih.getHours()).padStart(2, "0")}:${String(tarih.getMinutes()).padStart(2, "0")}`;
  return `Hızlı not ${gun} ${saat}`;
}

/**
 * Son açılanlar kaydı (localStorage "notdefteri.sonAcilanlar", editor.js yazıyor) → defter listesi.
 * Silinmiş ya da çöpteki defter atlanır, aynı defter bir kez. `bul(id)` defteri verir.
 */
export function sonAcilanDefterler(kayitlar, bul) {
  const gorulen = new Set();
  const sonuc = [];
  for (const g of Array.isArray(kayitlar) ? kayitlar : []) {
    if (!g || gorulen.has(g.id)) continue;
    const n = bul(g.id);
    if (!n || n.isTrashed) continue;
    gorulen.add(g.id);
    sonuc.push({ notebook: n, zaman: g.zaman || 0, sayfa: g.sayfa || null });
  }
  return sonuc.sort((a, b) => b.zaman - a.zaman);
}

/** Kütüphanenin adresle açılan görünümleri (manifest kısayolları): #/hizli-not, #/son, #/favoriler. */
export function adrestenGorunum(hash) {
  const yol = String(hash || "").replace(/^#\/?/, "").split("?")[0].replace(/\/+$/, "");
  if (yol === "hizli-not") return "hizli-not";
  if (yol === "son") return "son";
  if (yol === "favoriler") return "favori";
  return null;
}
