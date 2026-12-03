// Klavye kısayolları (rakip denetimi 12.15). Tek liste hem tuşu eyleme çeviriyor hem de
// "Klavye Kısayolları" penceresini dolduruyor: listede olup çalışmayan kısayol olmasın.
// Modül bağımsız (içe aktarma yok): test/nesne-testi.mjs doğrudan yüklüyor.
//
// Tuş eşleşmesi harflerde ve rakamlarda e.code ile (KeyP, Digit1): Türkçe Q ve F klavyede de
// aynı fiziksel tuş. Öbürleri e.key ile (ok tuşları, Delete, "+", "-").
// iPad'de ⌘ basılı tutunca sistemin kısayol listesi yalnız yerel uygulamalarda çıkıyor; burada
// aynısını komutTutmaIzleyicisi yapıyor (⌘ bir saniye tutulunca liste açılır, bırakınca kapanır).

/** Kısayol: { eylem, ad, kod?|tus?, komut, shift, alt, tekTus? } — tekTus: değiştiricisiz harf (araç seçimi). */
export const KISAYOL_GRUPLARI = [
  { ad: "Genel", liste: [
    { eylem: "geriAl", ad: "Geri al", kod: "KeyZ", komut: true },
    { eylem: "ileriAl", ad: "İleri al", kod: "KeyZ", komut: true, shift: true },
    { eylem: "ileriAl", ad: "İleri al", kod: "KeyY", komut: true, gizli: true },
    { eylem: "ara", ad: "Defterde ara", kod: "KeyF", komut: true },
    { eylem: "odak", ad: "Odak modu", tus: ".", komut: true },
    { eylem: "yazdir", ad: "Yazdır", kod: "KeyP", komut: true },
    { eylem: "kisayollar", ad: "Klavye kısayolları", tus: "/", komut: true }
  ] },
  { ad: "Düzen", liste: [
    { eylem: "kopyala", ad: "Seçimi kopyala", kod: "KeyC", komut: true },
    { eylem: "kes", ad: "Seçimi kes", kod: "KeyX", komut: true },
    { eylem: "yapistir", ad: "Yapıştır", kod: "KeyV", komut: true },
    { eylem: "cogalt", ad: "Seçimi çoğalt", kod: "KeyD", komut: true },
    { eylem: "tumunuSec", ad: "Sayfadaki bütün çizgileri seç", kod: "KeyA", komut: true },
    { eylem: "sil", ad: "Seçimi sil", tus: "Backspace", goster: "⌫" },
    { eylem: "sil", ad: "Seçimi sil", tus: "Delete", gizli: true },
    { eylem: "birak", ad: "Seçimi bırak, paneli kapat", tus: "Escape", goster: "esc" },
    { eylem: "nesneKaydir", ad: "Seçili nesneyi kaydır (⇧ ile 10 nokta)", goster: "← ↑ → ↓", yalnizListe: true }
  ] },
  { ad: "Araçlar", liste: [
    { eylem: "kalem", ad: "Kalem", kod: "KeyP", tekTus: true },
    { eylem: "fosforlu", ad: "Fosforlu kalem", kod: "KeyH", tekTus: true },
    { eylem: "kursun", ad: "Kurşun kalem", kod: "KeyK", tekTus: true },
    { eylem: "silgi", ad: "Silgi", kod: "KeyE", tekTus: true },
    { eylem: "kement", ad: "Seçim (kement)", kod: "KeyL", tekTus: true },
    { eylem: "nesne", ad: "Fotoğraf ve nesneleri düzenle", kod: "KeyO", tekTus: true },
    { eylem: "sekil", ad: "Şekiller", kod: "KeyS", tekTus: true },
    { eylem: "cetvel", ad: "Cetveli göster / gizle", kod: "KeyR", tekTus: true },
    { eylem: "yazi", ad: "Yazı kutusu ekle", kod: "KeyT", tekTus: true },
    { eylem: "lazer", ad: "Lazer işaretçi", kod: "KeyG", tekTus: true }
  ] },
  { ad: "Sayfalar", liste: [
    { eylem: "sonraki", ad: "Sonraki sayfa", tus: "ArrowRight", goster: "→" },
    { eylem: "sonraki", ad: "Sonraki sayfa", tus: "PageDown", gizli: true },
    { eylem: "onceki", ad: "Önceki sayfa", tus: "ArrowLeft", goster: "←" },
    { eylem: "onceki", ad: "Önceki sayfa", tus: "PageUp", gizli: true },
    { eylem: "ilk", ad: "İlk sayfa", tus: "ArrowUp", komut: true, goster: "⌘↑" },
    { eylem: "son", ad: "Son sayfa", tus: "ArrowDown", komut: true, goster: "⌘↓" },
    { eylem: "yeniSayfa", ad: "Bu sayfadan sonra yeni sayfa", kod: "KeyN", komut: true, alt: true }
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

/** Klavye olayının (ya da { key, code, metaKey, ctrlKey, shiftKey, altKey } nesnesinin) kısayolu; yoksa null. */
export function kisayolBul(e) {
  const komut = !!(e.metaKey || e.ctrlKey);
  const shift = !!e.shiftKey;
  const alt = !!e.altKey;
  for (const k of HEPSI) {
    if (k.yalnizListe) continue;
    if (k.tekTus) {
      if (komut || alt || shift) continue;
      if (e.code !== k.kod) continue;
      return k;
    }
    if (!!k.komut !== komut || !!k.alt !== alt) continue;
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
  const tus = k.kod ? k.kod.replace(/^Key|^Digit/, "") : k.tus;
  return (k.alt ? "⌥" : "") + (k.shift ? "⇧" : "") + (k.komut ? "⌘" : "") + tus;
}

/** Pencerede gösterilecek gruplar (yinelenen yedek tuşlar gizli). */
export function kisayolListesi() {
  return KISAYOL_GRUPLARI.map((g) => ({ ad: g.ad, liste: g.liste.filter((k) => !k.gizli).map((k) => ({ ad: k.ad, tus: kisayolYazisi(k) })) }));
}

/**
 * ⌘ tek başına basılı tutulunca (sure ms) goster(), bırakılınca gizle() — iPad'deki kısayol listesi gibi.
 * Başka bir tuşa basılırsa (⌘Z gibi) liste açılmaz.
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
      } else iptal();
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
