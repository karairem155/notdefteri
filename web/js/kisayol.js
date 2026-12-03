// Klavye kısayolları (rakip denetimi 12.15). Tek liste hem tuşu eyleme çeviriyor hem de
// "Klavye Kısayolları" penceresini dolduruyor: listede olup çalışmayan kısayol olmasın.
// Modül bağımsız (içe aktarma yok): test/nesne-testi.mjs doğrudan yüklüyor.
//
// Harfler e.key ile eşleşir (tuşun üstünde yazan harf): Türkçe F klavyede ⌘C yine kopyalar, ⌘Z
// yine geri alır. e.key Latin harfi değilse (Kiril/Yunan düzen, ⌥ ile değişmiş "˜" gibi) yedek olarak
// fiziksel tuş (e.code, KeyN → N) kullanılır; Türkçe ğ/ı/ş kısayol değildir. Rakamlar e.code ile (Digit1; ⇧/⌥ rakamı değiştiriyor),
// öbürleri e.key ile (ok tuşları, Delete, "+", "-").
// iPad'de ⌘ basılı tutunca sistemin kısayol listesi yalnız yerel uygulamalarda çıkıyor; burada
// aynısını komutTutmaIzleyicisi yapıyor (⌘ bir saniye tutulunca liste açılır, bırakınca kapanır).

/** Kısayol: { eylem, ad, harf?|kod?|tus?, komut, shift, alt, tekTus? } — tekTus: değiştiricisiz harf (araç seçimi). */
export const KISAYOL_GRUPLARI = [
  { ad: "Genel", liste: [
    { eylem: "geriAl", ad: "Geri al", harf: "Z", komut: true },
    { eylem: "ileriAl", ad: "İleri al", harf: "Z", komut: true, shift: true },
    { eylem: "ileriAl", ad: "İleri al", harf: "Y", komut: true, gizli: true },
    { eylem: "ara", ad: "Defterde ara", harf: "F", komut: true },
    { eylem: "odak", ad: "Odak modu", tus: ".", komut: true },
    { eylem: "yazdir", ad: "Yazdır", harf: "P", komut: true },
    { eylem: "kisayollar", ad: "Klavye kısayolları", tus: "/", komut: true }
  ] },
  { ad: "Düzen", liste: [
    { eylem: "kopyala", ad: "Seçimi kopyala", harf: "C", komut: true },
    { eylem: "kes", ad: "Seçimi kes", harf: "X", komut: true },
    { eylem: "yapistir", ad: "Yapıştır", harf: "V", komut: true },
    { eylem: "cogalt", ad: "Seçimi çoğalt", harf: "D", komut: true },
    { eylem: "tumunuSec", ad: "Sayfadaki bütün çizgileri seç", harf: "A", komut: true },
    { eylem: "sil", ad: "Seçimi sil", tus: "Backspace", goster: "⌫" },
    { eylem: "sil", ad: "Seçimi sil", tus: "Delete", gizli: true },
    { eylem: "birak", ad: "Seçimi bırak, paneli kapat", tus: "Escape", goster: "esc" },
    { eylem: "nesneKaydir", ad: "Seçili nesneyi kaydır (⇧ ile 10 nokta)", goster: "← ↑ → ↓", yalnizListe: true }
  ] },
  { ad: "Araçlar", liste: [
    { eylem: "kalem", ad: "Kalem", harf: "P", tekTus: true },
    { eylem: "fosforlu", ad: "Fosforlu kalem", harf: "H", tekTus: true },
    { eylem: "kursun", ad: "Kurşun kalem", harf: "K", tekTus: true },
    { eylem: "silgi", ad: "Silgi", harf: "E", tekTus: true },
    { eylem: "kement", ad: "Seçim (kement)", harf: "L", tekTus: true },
    { eylem: "nesne", ad: "Fotoğraf ve nesneleri düzenle", harf: "O", tekTus: true },
    { eylem: "sekil", ad: "Şekiller", harf: "S", tekTus: true },
    { eylem: "cetvel", ad: "Cetveli göster / gizle", harf: "R", tekTus: true },
    { eylem: "yazi", ad: "Yazı kutusu ekle", harf: "T", tekTus: true },
    { eylem: "lazer", ad: "Lazer işaretçi", harf: "G", tekTus: true }
  ] },
  { ad: "Sayfalar", liste: [
    { eylem: "sonraki", ad: "Sonraki sayfa", tus: "ArrowRight", goster: "→" },
    { eylem: "sonraki", ad: "Sonraki sayfa", tus: "PageDown", gizli: true },
    { eylem: "onceki", ad: "Önceki sayfa", tus: "ArrowLeft", goster: "←" },
    { eylem: "onceki", ad: "Önceki sayfa", tus: "PageUp", gizli: true },
    { eylem: "ilk", ad: "İlk sayfa", tus: "ArrowUp", komut: true, goster: "⌘↑" },
    { eylem: "son", ad: "Son sayfa", tus: "ArrowDown", komut: true, goster: "⌘↓" },
    { eylem: "yeniSayfa", ad: "Bu sayfadan sonra yeni sayfa", harf: "N", komut: true, alt: true }
  ] },
  { ad: "Görünüm", liste: [
    { eylem: "yakinlastir", ad: "Yakınlaştır", tus: "+", komut: true },
    { eylem: "yakinlastir", ad: "Yakınlaştır", tus: "=", komut: true, gizli: true },
    { eylem: "uzaklastir", ad: "Uzaklaştır", tus: "-", komut: true, goster: "⌘−" },
    { eylem: "sayfayaSigdir", ad: "Sayfaya sığdır", kod: "Digit0", komut: true },
    { eylem: "gercekBoyut", ad: "Gerçek boyut (%100)", kod: "Digit1", komut: true },
    { eylem: "genisligeSigdir", ad: "Genişliğe sığdır", kod: "Digit2", komut: true },
    { eylem: "gorunumTek", ad: "Tek sayfa", kod: "Digit1", komut: true, alt: true },
    { eylem: "gorunumCift", ad: "Çift sayfa", kod: "Digit2", komut: true, alt: true },
    { eylem: "gorunumKaydir", ad: "Dikey kaydırma", kod: "Digit3", komut: true, alt: true },
    { eylem: "gorunumDort", ad: "Dört sayfa (2×2)", kod: "Digit4", komut: true, alt: true }
  ] }
];

const HEPSI = KISAYOL_GRUPLARI.flatMap((g) => g.liste);

/** Olayın harfi (büyük, A-Z): önce e.key Latin harfiyse o, değilse fiziksel tuş (e.code); harf yoksa null. */
export function olayHarfi(e) {
  const key = e.key || "";
  if (key.length === 1 && /^[a-z]$/i.test(key)) return key.toUpperCase();
  // Latin düzenin kendi harfi (ğ ı ş ç ö ü): kısayol değil; fiziksel tuşa düşmek F klavyede ı'yı R yapardı.
  // ⌥ basılıyken harf değişmiş olabilir (⌥⌘N → "˜"): o zaman fiziksel tuş.
  if (!e.altKey && /^\p{Script=Latin}$/u.test(key)) return null;
  const m = /^Key([A-Z])$/.exec(e.code || "");
  return m ? m[1] : null;
}

/** Klavye olayının (ya da { key, code, metaKey, ctrlKey, shiftKey, altKey } nesnesinin) kısayolu; yoksa null. */
export function kisayolBul(e) {
  const komut = !!(e.metaKey || e.ctrlKey);
  const shift = !!e.shiftKey;
  const alt = !!e.altKey;
  const harf = olayHarfi(e);
  for (const k of HEPSI) {
    if (k.yalnizListe) continue;
    if (k.tekTus) {
      if (komut || alt || shift) continue;
      if (harf !== k.harf) continue;
      return k;
    }
    if (!!k.komut !== komut || !!k.alt !== alt) continue;
    if (k.harf) {
      if (harf !== k.harf || !!k.shift !== shift) continue;
      return k;
    }
    if (k.kod) {
      if (e.code !== k.kod || !!k.shift !== shift) continue;
      return k;
    }
    // "+" çoğu klavyede ⇧ ile basılıyor: tuşla eşleşenlerde ⇧ yalnız harfte ayırt edici.
    if (k.tus === e.key) return k;
  }
  return null;
}

/** Penceredeki tuş yazısı: ⌥⇧⌘ sırası (Apple'ın sırası: ⌃ ⌥ ⇧ ⌘). */
export function kisayolYazisi(k) {
  if (k.goster && !k.komut) return k.goster;
  if (k.goster) return k.goster;
  const tus = k.harf || (k.kod ? k.kod.replace(/^Digit/, "") : k.tus);
  return (k.alt ? "⌥" : "") + (k.shift ? "⇧" : "") + (k.komut ? "⌘" : "") + tus;
}

/** Pencerede gösterilecek gruplar (yinelenen yedek tuşlar gizli). */
export function kisayolListesi() {
  return KISAYOL_GRUPLARI.map((g) => ({ ad: g.ad, liste: g.liste.filter((k) => !k.gizli).map((k) => ({ ad: k.ad, tus: kisayolYazisi(k) })) }));
}

/**
 * ⌘ tek başına basılı tutulunca (sure ms) goster(), bırakılınca gizle() — iPad'deki kısayol listesi gibi.
 * Başka bir tuşa basılırsa (⌘Z gibi) liste açılmaz; açıksa kapanır ve o tuş kısayol olarak işlenir
 * (keydown, editörün kısayol denetiminden ÖNCE çağrılmalı: liste modal, açıkken kısayollar yutulurdu).
 */
export function komutTutmaIzleyicisi({ goster, gizle, sure = 900 }) {
  let zaman = 0;
  let acik = false;
  const iptal = () => { clearTimeout(zaman); zaman = 0; };
  return {
    keydown(e) {
      if (e.key === "Meta" || e.key === "Control") {
        if (e.repeat || zaman || acik) return;
        zaman = setTimeout(() => { zaman = 0; acik = true; goster(); }, sure);
      } else {
        iptal();
        if (acik) { acik = false; gizle(); }
      }
    },
    keyup(e) {
      if (e.key === "Meta" || e.key === "Control") {
        iptal();
        if (acik) { acik = false; gizle(); }
      }
    },
    birak() { iptal(); if (acik) { acik = false; gizle(); } },
    acikMi: () => acik
  };
}
