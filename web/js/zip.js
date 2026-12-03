// Kütüphanesiz zip okuyucu (tek modül): çıkartma paketleri (paketler.js) ve Dosyadan İçe Aktar (ice-aktar.js).
// Merkezî dizinden girdileri okur, "saklı" (0) ve "deflate" (8) sıkıştırmayı tarayıcının
// DecompressionStream("deflate-raw") işleviyle açar (iPadOS 16.4+). ZIP64 desteklenir; şifreli girdi açılmaz.
// İki giriş yolu, aynı çözücü:
//   • bellekteki baytlar  → zipGirdileri(veri) (eşzamanlı) + zipAc(veri, girdi)        [küçük paketler]
//   • File / Blob         → zipDosyaGirdileri(blob) + zipGirdiBlob(blob, girdi, tur)   [büyük arşivler: yalnız
//     sondaki dizin ve istenen girdinin dilimi okunur, deflate akışla çözülür; dosya belleğe alınmaz]
// Girdi: { ad, boyut, sikisik, yontem, ofset, sifreli } (klasörler listelenmez).

const IMZA = { yerel: 0x04034b50, merkez: 0x02014b50, son: 0x06054b50, son64: 0x06064b50, konum64: 0x07064b50 };
const u16 = (v, o) => v.getUint16(o, true);
const u32 = (v, o) => v.getUint32(o, true);
const u64 = (v, o) => u32(v, o) + u32(v, o + 4) * 0x100000000;
const EOCD_ARAMA = 22 + 0xffff;   // sondaki kayıt + en uzun yorum

/** Merkezî dizinin sonunu (EOCD) bulur. v: dosyanın sonunu içeren dilim. */
function sonKayit(v) {
  let son = -1;
  for (let i = v.byteLength - 22; i >= Math.max(0, v.byteLength - EOCD_ARAMA); i--) {
    if (u32(v, i) === IMZA.son) { son = i; break; }
  }
  if (son < 0) throw new Error("Zip dosyası okunamadı");
  const kayit = { adet: u16(v, son + 10), dizinBoyu: u32(v, son + 12), dizinOfset: u32(v, son + 16), z64: -1 };
  if (kayit.adet === 0xffff || kayit.dizinBoyu === 0xffffffff || kayit.dizinOfset === 0xffffffff) {
    // ZIP64: konum belirteci EOCD'nin hemen önünde; asıl kayıt dosyada başka yerde.
    const k = son - 20;
    if (k < 0 || u32(v, k) !== IMZA.konum64) throw new Error("Zip dizini bozuk");
    kayit.z64 = u64(v, k + 8);
  }
  return kayit;
}

/** ZIP64 dizin sonu kaydı (v, o noktasında) kayıttaki sayıları günceller. */
function son64Coz(v, o, kayit) {
  if (o < 0 || o + 56 > v.byteLength || u32(v, o) !== IMZA.son64) throw new Error("Zip dizini bozuk");
  kayit.adet = u64(v, o + 32);
  kayit.dizinBoyu = u64(v, o + 40);
  kayit.dizinOfset = u64(v, o + 48);
}

/** Merkezî dizin baytlarını girdilere çevirir (d yalnız dizini kapsar). */
function dizinCoz(d, adet) {
  const coz = new TextDecoder("utf-8");
  const out = [];
  let p = 0;
  for (let k = 0; k < adet; k++) {
    if (p + 46 > d.byteLength || u32(d, p) !== IMZA.merkez) throw new Error("Zip dizini bozuk");
    const bayrak = u16(d, p + 8);
    const yontem = u16(d, p + 10);
    let sikisik = u32(d, p + 20);
    let boyut = u32(d, p + 24);
    const adUz = u16(d, p + 28), ekUz = u16(d, p + 30), notUz = u16(d, p + 32);
    let ofset = u32(d, p + 42);
    if (p + 46 + adUz > d.byteLength) throw new Error("Zip dizini bozuk");
    const ad = coz.decode(new Uint8Array(d.buffer, d.byteOffset + p + 46, adUz));
    // ZIP64 ek alanı (0x0001): 0xFFFFFFFF olan değerler sırayla burada.
    let e = p + 46 + adUz;
    const eSon = Math.min(e + ekUz, d.byteLength);
    while (e + 4 <= eSon) {
      const kimlik = u16(d, e), uz = u16(d, e + 2);
      if (kimlik === 0x0001) {
        let q = e + 4;
        if (boyut === 0xffffffff && q + 8 <= eSon) { boyut = u64(d, q); q += 8; }
        if (sikisik === 0xffffffff && q + 8 <= eSon) { sikisik = u64(d, q); q += 8; }
        if (ofset === 0xffffffff && q + 8 <= eSon) { ofset = u64(d, q); q += 8; }
      }
      e += 4 + uz;
    }
    p += 46 + adUz + ekUz + notUz;
    if (ad.endsWith("/")) continue;
    out.push({ ad, boyut, sikisik, yontem, ofset, sifreli: !!(bayrak & 1) });
  }
  return out;
}

const gorunum = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);

/**
 * Bellekteki zip'in girdilerini listeler (eşzamanlı): [{ ad, boyut, sikisik, yontem, ofset, sifreli }].
 * @param {ArrayBuffer|Uint8Array} veri
 */
export function zipGirdileri(veri) {
  const b = veri instanceof Uint8Array ? veri : new Uint8Array(veri);
  const v = gorunum(b);
  const kayit = sonKayit(v);
  if (kayit.z64 >= 0) son64Coz(v, kayit.z64, kayit);
  if (kayit.dizinOfset + kayit.dizinBoyu > b.length) throw new Error("Zip dizini bozuk");
  return dizinCoz(new DataView(b.buffer, b.byteOffset + kayit.dizinOfset, kayit.dizinBoyu), kayit.adet);
}

/** Girdinin ham (sıkışık) baytları. */
function hamVeri(b, girdi) {
  const v = gorunum(b);
  const o = girdi.ofset;
  if (o + 30 > b.length || u32(v, o) !== IMZA.yerel) throw new Error("Zip girdisi bozuk: " + girdi.ad);
  const bas = o + 30 + u16(v, o + 26) + u16(v, o + 28);
  return b.subarray(bas, bas + girdi.sikisik);
}

/** Ham girdi baytlarını (Blob) açar; Blob döner. */
async function ac(ham, girdi, tur = "") {
  if (girdi.yontem === 0) return new Blob([ham], { type: tur });
  if (girdi.yontem !== 8) throw new Error("Desteklenmeyen sıkıştırma: " + girdi.ad);
  if (typeof DecompressionStream !== "function") throw new Error("Bu tarayıcı zip açamıyor");
  const akis = ham.stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const sonuc = await new Response(akis).blob();
  return tur ? new Blob([sonuc], { type: tur }) : sonuc;
}

/** Bellekteki zip'ten bir girdiyi açar; Uint8Array döner. */
export async function zipAc(veri, girdi) {
  const b = veri instanceof Uint8Array ? veri : new Uint8Array(veri);
  if (girdi.sifreli) throw new Error("Şifreli zip açılamaz");
  const ham = hamVeri(b, girdi);
  if (girdi.yontem === 0) return ham.slice();
  return new Uint8Array(await (await ac(new Blob([ham]), girdi)).arrayBuffer());
}

const dilim = async (blob, bas, son) => new DataView(await blob.slice(bas, son).arrayBuffer());

/**
 * File / Blob zip'in girdileri: dosyanın tamamı okunmaz, yalnız sondaki dizin dilimi (büyük arşivler için).
 * @param {Blob} blob
 */
export async function zipDosyaGirdileri(blob) {
  if (blob.size < 22) throw new Error("Zip dosyası okunamadı");
  const kayit = sonKayit(await dilim(blob, Math.max(0, blob.size - EOCD_ARAMA), blob.size));
  if (kayit.z64 >= 0) son64Coz(await dilim(blob, kayit.z64, kayit.z64 + 56), 0, kayit);
  if (kayit.dizinOfset + kayit.dizinBoyu > blob.size) throw new Error("Zip dizini bozuk");
  return dizinCoz(await dilim(blob, kayit.dizinOfset, kayit.dizinOfset + kayit.dizinBoyu), kayit.adet);
}

/** File / Blob zip'ten bir girdiyi Blob olarak açar (yalnız o girdinin dilimi okunur; deflate akışla). */
export async function zipGirdiBlob(blob, girdi, tur = "") {
  if (girdi.sifreli) throw new Error("Şifreli zip açılamaz");
  const yerel = await dilim(blob, girdi.ofset, girdi.ofset + 30);
  if (yerel.byteLength < 30 || u32(yerel, 0) !== IMZA.yerel) throw new Error("Zip girdisi bozuk: " + girdi.ad);
  const bas = girdi.ofset + 30 + u16(yerel, 26) + u16(yerel, 28);
  return ac(blob.slice(bas, bas + girdi.sikisik), girdi, tur);
}

/** İşe yaramaz girdiler: macOS çatal dosyaları ve gizli/sistem dosyaları. */
export function zipGirdisiAtlanir(g) {
  const ad = g.ad.split("/").pop();
  return g.ad.startsWith("__MACOSX/") || ad.startsWith("._") || ad === ".DS_Store" || ad === "Thumbs.db" || !ad;
}
