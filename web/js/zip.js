// En küçük zip okuyucu (çıkartma paketlerini içe aktarmak için): merkezî dizinden girdileri okur,
// "saklı" (0) ve "deflate" (8) sıkıştırmayı açar. Açma tarayıcının DecompressionStream("deflate-raw")
// işleviyle (iPadOS 16.4+); dış kütüphane yok. Şifreli ve zip64 arşivler desteklenmiyor (hata verir).

const imza = { yerel: 0x04034b50, merkez: 0x02014b50, son: 0x06054b50 };

/**
 * Zip arşivinin girdilerini listeler: [{ ad, boyut, sikisik, yontem, ofset }] (klasörler hariç).
 * @param {ArrayBuffer|Uint8Array} veri
 */
export function zipGirdileri(veri) {
  const b = veri instanceof Uint8Array ? veri : new Uint8Array(veri);
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  // Merkezî dizinin sonu: dosyanın son 64 KB + 22 baytı içinde, sondan geriye aranır.
  let son = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 0xffff); i--) {
    if (v.getUint32(i, true) === imza.son) { son = i; break; }
  }
  if (son < 0) throw new Error("Zip dosyası okunamadı");
  const adet = v.getUint16(son + 10, true);
  let p = v.getUint32(son + 16, true);
  if (adet === 0xffff || p === 0xffffffff) throw new Error("Bu zip biçimi (zip64) desteklenmiyor");
  const coz = new TextDecoder("utf-8");
  const out = [];
  for (let k = 0; k < adet; k++) {
    if (p + 46 > b.length || v.getUint32(p, true) !== imza.merkez) throw new Error("Zip dizini bozuk");
    const bayrak = v.getUint16(p + 8, true);
    const yontem = v.getUint16(p + 10, true);
    const sikisik = v.getUint32(p + 20, true);
    const boyut = v.getUint32(p + 24, true);
    const adUz = v.getUint16(p + 28, true), ekUz = v.getUint16(p + 30, true), notUz = v.getUint16(p + 32, true);
    const ofset = v.getUint32(p + 42, true);
    const ad = coz.decode(b.subarray(p + 46, p + 46 + adUz));
    p += 46 + adUz + ekUz + notUz;
    if (ad.endsWith("/")) continue;
    out.push({ ad, boyut, sikisik, yontem, ofset, sifreli: !!(bayrak & 1) });
  }
  return out;
}

/** Girdinin ham (sıkışık) baytları. */
function hamVeri(b, girdi) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const o = girdi.ofset;
  if (o + 30 > b.length || v.getUint32(o, true) !== imza.yerel) throw new Error("Zip girdisi bozuk: " + girdi.ad);
  const bas = o + 30 + v.getUint16(o + 26, true) + v.getUint16(o + 28, true);
  return b.subarray(bas, bas + girdi.sikisik);
}

/** Girdiyi açar; Uint8Array döner. */
export async function zipAc(veri, girdi) {
  const b = veri instanceof Uint8Array ? veri : new Uint8Array(veri);
  if (girdi.sifreli) throw new Error("Şifreli zip açılamaz");
  const ham = hamVeri(b, girdi);
  if (girdi.yontem === 0) return ham.slice();
  if (girdi.yontem !== 8) throw new Error("Desteklenmeyen sıkıştırma: " + girdi.ad);
  if (typeof DecompressionStream !== "function") throw new Error("Bu tarayıcı zip açamıyor");
  const akis = new Blob([ham]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(akis).arrayBuffer());
}
