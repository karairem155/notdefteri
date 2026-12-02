// Procreate fırça içe aktarma: .brush ve .brushset dosyalarını çözer.
//
// Biçim (Procreate 4/5): ikisi de ZIP.
//   .brush     kökte Brush.archive (ikili plist, NSKeyedArchiver; kök sınıf SilicaBrush),
//              Shape.png (siyah zemin üstünde beyaz şekil; beyaz = boya), Grain.png,
//              QuickLook/Thumbnail.png. "Reset/" altında fabrika kopyası olabilir (yok sayılır).
//   .brushset  her fırça bir UUID klasöründe aynı dosyalarla; kökte brushset.plist
//              (takım adı + fırça sırası).
// Shape.png yoksa (Procreate'in hazır şekillerinden biri: bundledShapePath) yuvarlak şekil kullanılır.
//
// Bağımlılık yok. Saf kısımlar (zipOku, bplistCoz, keyedCoz, procreateCozumle, sekilMaskesi,
// yuvarlakMaske) Node'da da çalışır; PNG işleme (procreateOku) tarayıcı tuvali ister.

const ENTRY_SINIRI = 64 * 1024 * 1024;   // tek ZIP girdisi en fazla 64 MB açılır (zip bombası koruması)
export const TOPLAM_SINIRI = 256 * 1024 * 1024; // bir içe aktarmada açılan toplam (iç içe .brush'lar dahil, ortak)
const IC_DERINLIK = 1;                    // .brushset içindeki .brush açılır; onun içindeki .brush açılmaz
const SEKIL_KENAR_SINIRI = 4096;          // Shape.png en çok 4096 piksel kenar (iPad'de bellek)
const BOZUK = "Bozuk fırça dosyası";

/* ------------------------------------------------------------------ ZIP */

const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16)) + b[o + 3] * 0x1000000;

async function deflateRawAc(veri, beklenen) {
  if (typeof DecompressionStream === "undefined") throw new Error("Bu tarayıcı sıkıştırılmış dosyaları açamıyor (iPadOS 16.4 ya da üstü gerekli)");
  const akis = new Blob([veri]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const okuyucu = akis.getReader();
  const sinir = Math.min(ENTRY_SINIRI, beklenen + 1024);
  const parcalar = [];
  let toplam = 0;
  for (;;) {
    const { done, value } = await okuyucu.read();
    if (done) break;
    toplam += value.length;
    if (toplam > sinir) { try { await okuyucu.cancel(); } catch (_) {} throw new Error("Fırça dosyasındaki bir parça beklenenden büyük; dosya bozuk olabilir"); }
    parcalar.push(value);
  }
  const cikti = new Uint8Array(toplam);
  let o = 0;
  for (const p of parcalar) { cikti.set(p, o); o += p.length; }
  return cikti;
}

/**
 * ZIP merkezi dizinini okur. Dönüş: [{ ad, yontem, boyut, sikisik, veri: () => Promise<Uint8Array> }]
 * Yalnız stored (0) ve deflate (8). ZIP64 ve şifreli girdi desteklenmez (anlaşılır hata verir).
 */
export function zipOku(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (b.length < 22 || b[0] !== 0x50 || b[1] !== 0x4b) throw new Error("Bu dosya Procreate fırçası değil (ZIP arşivi değil)");
  // Merkezi dizin sonu (EOCD): sondan geriye, en fazla 64 KB yorum payıyla ara.
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 0xffff); i--) {
    if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 0x05 && b[i + 3] === 0x06) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("Fırça dosyası bozuk ya da eksik inmiş (ZIP dizini bulunamadı)");
  const adet = u16(b, eocd + 10);
  const cdBoy = u32(b, eocd + 12);
  const cdBas = u32(b, eocd + 16);
  if (adet === 0xffff || cdBas === 0xffffffff || cdBoy === 0xffffffff) throw new Error("Bu fırça dosyası çok büyük (ZIP64) ve desteklenmiyor");
  if (cdBas + cdBoy > b.length) throw new Error("Fırça dosyası bozuk ya da eksik inmiş");
  const girdiler = [];
  const metin = new TextDecoder("utf-8");
  let o = cdBas;
  for (let n = 0; n < adet; n++) {
    if (o + 46 > b.length || u32(b, o) !== 0x02014b50) throw new Error("Fırça dosyası bozuk (ZIP dizini okunamadı)");
    const bayrak = u16(b, o + 8);
    const yontem = u16(b, o + 10);
    const sikisik = u32(b, o + 20);
    const boyut = u32(b, o + 24);
    const adBoy = u16(b, o + 28), ekBoy = u16(b, o + 30), yorumBoy = u16(b, o + 32);
    const yerel = u32(b, o + 42);
    const ad = metin.decode(b.subarray(o + 46, o + 46 + adBoy)).replace(/\\/g, "/");
    o += 46 + adBoy + ekBoy + yorumBoy;
    if (sikisik === 0xffffffff || boyut === 0xffffffff || yerel === 0xffffffff) throw new Error("Bu fırça dosyası çok büyük (ZIP64) ve desteklenmiyor");
    if (ad.endsWith("/")) continue;   // klasör
    girdiler.push({
      ad, yontem, boyut, sikisik,
      veri: async () => {
        if (bayrak & 1) throw new Error("Fırça dosyası şifreli; açılamıyor");
        if (yerel + 30 > b.length || u32(b, yerel) !== 0x04034b50) throw new Error("Fırça dosyası bozuk (" + ad + ")");
        const bas = yerel + 30 + u16(b, yerel + 26) + u16(b, yerel + 28);
        if (bas + sikisik > b.length) throw new Error("Fırça dosyası eksik inmiş (" + ad + ")");
        const ham = b.subarray(bas, bas + sikisik);
        if (yontem === 0) return ham.slice();
        if (yontem === 8) {
          const acik = await deflateRawAc(ham, boyut);
          if (acik.length !== boyut) throw new Error("Fırça dosyası bozuk (" + ad + " açılamadı)");
          return acik;
        }
        throw new Error("Fırça dosyası desteklenmeyen bir sıkıştırma kullanıyor (yöntem " + yontem + ")");
      },
    });
  }
  return girdiler;
}

/* ------------------------------------------------------------ İkili plist */

/** NSKeyedArchiver nesne başvurusu (bplist 0x8n). */
export class UID {
  constructor(deger) { this.deger = deger; }
}

/** bplist00 çözücü. Dönüş: JS değeri (dict -> nesne, array -> dizi, data -> Uint8Array, UID -> UID). */
export function bplistCoz(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const imza = String.fromCharCode(...b.subarray(0, 8));
  if (b.length < 40 || !imza.startsWith("bplist0")) throw new Error("Fırça ayarları okunamadı (ikili plist değil)");
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  // DataView sınır dışında RangeError atıyor (İngilizce, anlamsız): önce denetle.
  const sinir = (o, n) => { if (!(o >= 0) || o + n > b.length) throw new Error(BOZUK + " (ayarlar okunamadı)"); };
  const sayiOku = (o, n) => {
    if (o + n > b.length) throw new Error("Fırça ayarları bozuk");
    if (n === 1) return b[o];
    if (n === 2) return dv.getUint16(o);
    if (n === 3) return (b[o] << 16) | (b[o + 1] << 8) | b[o + 2];
    if (n === 4) return dv.getUint32(o);
    if (n === 8) return Number(dv.getBigUint64(o));
    let v = 0;
    for (let i = 0; i < n; i++) v = v * 256 + b[o + i];
    return v;
  };
  const t = b.length - 32;
  const ofsBoy = b[t + 6], refBoy = b[t + 7];
  const nesneSay = sayiOku(t + 8, 8), ust = sayiOku(t + 16, 8), tablo = sayiOku(t + 24, 8);
  if (!ofsBoy || !refBoy || nesneSay < 1 || nesneSay > 1e6 || ust >= nesneSay || tablo + nesneSay * ofsBoy > t) throw new Error("Fırça ayarları bozuk");
  const ofs = (i) => sayiOku(tablo + i * ofsBoy, ofsBoy);
  const hafiza = new Map();
  const cozuluyor = new Set();

  const sayac = (o, alt) => {
    // Uzunluk: alt nibble; 0xF ise ardından int nesnesi gelir.
    if (alt !== 0xf) return [alt, o + 1];
    sinir(o + 1, 1);
    const m = b[o + 1];
    if ((m & 0xf0) !== 0x10) throw new Error("Fırça ayarları bozuk");
    const n = 1 << (m & 0xf);
    return [sayiOku(o + 2, n), o + 2 + n];
  };

  const nesne = (i) => {
    if (hafiza.has(i)) return hafiza.get(i);
    if (cozuluyor.has(i)) throw new Error("Fırça ayarları bozuk (döngü)");
    if (i >= nesneSay) throw new Error("Fırça ayarları bozuk");
    cozuluyor.add(i);
    const o = ofs(i);
    if (o >= t) throw new Error("Fırça ayarları bozuk");
    const m = b[o], ust4 = m >> 4, alt = m & 0xf;
    let v;
    switch (ust4) {
      case 0x0:
        v = m === 0x08 ? false : m === 0x09 ? true : null; break;
      case 0x1: {
        const n = 1 << alt;
        sinir(o + 1, n);
        if (n === 8) v = Number(dv.getBigInt64(o + 1));
        else if (n === 16) v = Number(dv.getBigInt64(o + 9));
        else v = sayiOku(o + 1, n);
        break;
      }
      case 0x2: {
        const n = 1 << alt;
        if (o + 1 + n > b.length) throw new Error("Fırça ayarları bozuk");
        v = n === 4 ? dv.getFloat32(o + 1) : n === 8 ? dv.getFloat64(o + 1) : NaN; break;
      }
      case 0x3:
        sinir(o + 1, 8);
        v = new Date((dv.getFloat64(o + 1) + 978307200) * 1000); break;
      case 0x4: {
        const [n, bas] = sayac(o, alt);
        if (bas + n > b.length) throw new Error("Fırça ayarları bozuk");
        v = b.slice(bas, bas + n); break;
      }
      case 0x5: {
        const [n, bas] = sayac(o, alt);
        if (bas + n > b.length) throw new Error("Fırça ayarları bozuk");
        let s = "";
        for (let k = 0; k < n; k++) s += String.fromCharCode(b[bas + k]);
        v = s; break;
      }
      case 0x6: {
        const [n, bas] = sayac(o, alt);
        if (bas + n * 2 > b.length) throw new Error("Fırça ayarları bozuk");
        let s = "";
        for (let k = 0; k < n; k++) s += String.fromCharCode((b[bas + 2 * k] << 8) | b[bas + 2 * k + 1]);
        v = s; break;
      }
      case 0x8:
        v = new UID(sayiOku(o + 1, alt + 1)); break;
      case 0xa: case 0xc: {
        const [n, bas] = sayac(o, alt);
        v = [];
        for (let k = 0; k < n; k++) v.push(nesne(sayiOku(bas + k * refBoy, refBoy)));
        break;
      }
      case 0xd: {
        const [n, bas] = sayac(o, alt);
        v = {};
        for (let k = 0; k < n; k++) {
          const anahtar = nesne(sayiOku(bas + k * refBoy, refBoy));
          const deger = nesne(sayiOku(bas + (n + k) * refBoy, refBoy));
          if (typeof anahtar === "string" && anahtar !== "__proto__") v[anahtar] = deger;
        }
        break;
      }
      default:
        throw new Error("Fırça ayarları bozuk (bilinmeyen plist türü 0x" + m.toString(16) + ")");
    }
    cozuluyor.delete(i);
    hafiza.set(i, v);
    return v;
  };
  try {
    return nesne(ust);
  } catch (e) {
    // Gözden kaçan bir sınır dışı okuma ya da çok derin iç içe yapı (yığın taşması) da anlaşılır hata olsun.
    if (e instanceof RangeError) throw new Error(BOZUK + " (ayarlar okunamadı)");
    throw e;
  }
}

/** Basit XML plist (yalnız brushset.plist için yedek): dict/array/string/integer/real/true/false. */
function xmlPlistCoz(metin) {
  const belirtec = /<(\/?)(dict|array|key|string|integer|real|true|false|data)\s*(\/?)>|([^<]+)/g;
  const yigin = [];
  let kok;
  const ekle = (v) => {
    const ust = yigin[yigin.length - 1];
    if (!ust) { kok = v; return; }
    if (Array.isArray(ust.deger)) ust.deger.push(v);
    else if (ust.anahtar != null) { ust.deger[ust.anahtar] = v; ust.anahtar = null; }
  };
  let m, metinTampon = "";
  while ((m = belirtec.exec(metin))) {
    if (m[4] != null) { metinTampon += m[4]; continue; }
    const [, kapat, etiket, bos] = m;
    const yazi = metinTampon.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();
    metinTampon = "";
    if (etiket === "dict" || etiket === "array") {
      if (bos) { ekle(etiket === "dict" ? {} : []); continue; }
      if (!kapat) { const d = etiket === "dict" ? {} : []; ekle(d); yigin.push({ deger: d, anahtar: null }); }
      else yigin.pop();
      continue;
    }
    if (etiket === "true" || etiket === "false") { ekle(etiket === "true"); continue; }
    if (!kapat) { if (bos) ekle(etiket === "string" || etiket === "key" ? "" : null); continue; }
    if (etiket === "key") { const ust = yigin[yigin.length - 1]; if (ust) ust.anahtar = yazi; }
    else if (etiket === "integer" || etiket === "real") ekle(Number(yazi));
    else if (etiket === "string") ekle(yazi);
    else if (etiket === "data") ekle(null);
  }
  return kok;
}

/* ------------------------------------------------------- NSKeyedArchiver */

const DIZI_SINIFLARI = new Set(["NSArray", "NSMutableArray", "NSSet", "NSMutableSet", "NSOrderedSet", "NSMutableOrderedSet"]);
const SOZLUK_SINIFLARI = new Set(["NSDictionary", "NSMutableDictionary"]);

/**
 * NSKeyedArchiver plist'ini nesne ağacına çevirir.
 * Dönüş: { kok, nesneler, coz(indeks) } — kok: $top.root'un çözülmüş hâli.
 * Bilinmeyen sınıflar düz nesne olur ve `$sinif` alanında sınıf adı durur.
 */
export function keyedCoz(plist) {
  if (!plist || typeof plist !== "object" || !Array.isArray(plist.$objects) || !plist.$top) throw new Error("Fırça ayarları tanınmadı (NSKeyedArchiver değil)");
  const objs = plist.$objects;
  const hafiza = new Map();
  const sinifAdi = (o) => {
    const c = o && o.$class instanceof UID ? objs[o.$class.deger] : null;
    return c && typeof c.$classname === "string" ? c.$classname : null;
  };
  const deger = (v, d) => {
    if (v instanceof UID) return nesne(v.deger, d + 1);
    if (Array.isArray(v)) return v.map((x) => deger(x, d + 1));
    return v;
  };
  const nesne = (i, d = 0) => {
    if (d > 64 || i < 0 || i >= objs.length) return null;
    if (hafiza.has(i)) return hafiza.get(i);
    const o = objs[i];
    if (o === "$null") return null;
    if (!o || typeof o !== "object" || Array.isArray(o) || o instanceof Uint8Array || o instanceof Date) { hafiza.set(i, o); return o; }
    const sinif = sinifAdi(o);
    if ("NS.string" in o) { const s = deger(o["NS.string"], d); hafiza.set(i, s); return s; }
    if (sinif && /Data$/.test(sinif) && "NS.data" in o) { const v = deger(o["NS.data"], d); hafiza.set(i, v); return v; }
    if ((sinif && DIZI_SINIFLARI.has(sinif)) || (Array.isArray(o["NS.objects"]) && !Array.isArray(o["NS.keys"]))) {
      const dizi = [];
      hafiza.set(i, dizi);
      for (const x of o["NS.objects"] || []) dizi.push(deger(x, d));
      return dizi;
    }
    if ((sinif && SOZLUK_SINIFLARI.has(sinif)) || (Array.isArray(o["NS.keys"]) && Array.isArray(o["NS.objects"]))) {
      const sozluk = {};
      hafiza.set(i, sozluk);
      const ks = o["NS.keys"] || [], vs = o["NS.objects"] || [];
      for (let k = 0; k < ks.length; k++) {
        const a = deger(ks[k], d);
        if (typeof a === "string" && a !== "__proto__") sozluk[a] = deger(vs[k], d);
      }
      return sozluk;
    }
    const cikti = {};
    hafiza.set(i, cikti);
    if (sinif) cikti.$sinif = sinif;
    for (const k of Object.keys(o)) if (k !== "$class") cikti[k] = deger(o[k], d);
    return cikti;
  };
  const top = plist.$top;
  const kokRef = top.root !== undefined ? top.root : top[Object.keys(top)[0]];
  return { kok: deger(kokRef, 0), nesneler: objs, coz: (i) => nesne(i) };
}

/* --------------------------------------------------------- Fırça ayarları */

const ANAHTARLAR = {
  aralik: ["plotSpacing", "spacing"],
  sacilma: ["plotJitter", "jitter"],
  donme: ["shapeScatter"],
  yonAkis: ["shapeRotation"],
  minBoy: ["minSize"],
  maxBoy: ["maxSize"],
  opaklik: ["maxOpacity"],
  basincBoy: ["dynamicsPressureSize", "pressureSize"],
  basincOpaklik: ["dynamicsPressureOpacity", "pressureOpacity"],
  ters: ["shapeInverted", "shapeInvert"],
  rastgele: ["shapeRandomise", "shapeRandomize"],
  ad: ["name", "brushName"],
  paketSekli: ["bundledShapePath"],
};
const FIRCA_ISARETI = ["paintSize", "plotSpacing", "maxSize", "shapeInverted"];

function bul(nesne, adlar) {
  for (const a of adlar) if (nesne && nesne[a] !== undefined && nesne[a] !== null) return nesne[a];
  return undefined;
}
function sayi(v, varsayilan, en, ust) {
  const n = typeof v === "boolean" ? Number(v) : typeof v === "number" ? v : NaN;
  if (!Number.isFinite(n)) return varsayilan;
  return Math.min(ust, Math.max(en, n));
}

/**
 * Çözülmüş Brush.archive'tan uygulama ayarlarını çıkarır. Bulunamayan anahtar için varsayılan.
 * Hepsi Procreate'in 0..1 kaydırıcı değerleri (aralik hariç: çapın katı olarak yorumlanır).
 */
export function ayarCikar(firca) {
  const f = firca || {};
  const ayar = {
    aralik: sayi(bul(f, ANAHTARLAR.aralik), 0.25, 0.02, 3),   // damga aralığı = çap × aralik
    minBoy: sayi(bul(f, ANAHTARLAR.minBoy), 0, 0, 1),
    maxBoy: sayi(bul(f, ANAHTARLAR.maxBoy), 1, 0, 1),
    opaklik: sayi(bul(f, ANAHTARLAR.opaklik), 1, 0.02, 1),
    sacilma: sayi(bul(f, ANAHTARLAR.sacilma), 0, 0, 1),        // konum titremesi (çap oranı)
    donme: sayi(bul(f, ANAHTARLAR.donme), 0, 0, 1),            // rastgele dönüş miktarı (1 = 360°)
    yonAkis: sayi(bul(f, ANAHTARLAR.yonAkis), 0, -1, 1),       // şeklin çizgi yönünü izlemesi (ham)
    rastgele: !!bul(f, ANAHTARLAR.rastgele),                   // her çizgide rastgele başlangıç açısı
    basincBoy: sayi(bul(f, ANAHTARLAR.basincBoy), 0, 0, 1),
    basincOpaklik: sayi(bul(f, ANAHTARLAR.basincOpaklik), 0, 0, 1),
    ters: !!bul(f, ANAHTARLAR.ters),
  };
  if (ayar.minBoy > ayar.maxBoy) ayar.minBoy = ayar.maxBoy;
  return ayar;
}

/** Fırça sözlüğünü bul: kök SilicaBrush; değilse $objects içinde paintSize/plotSpacing taşıyan ilk sözlük. */
function fircaSozlugu(cozum) {
  const k = cozum.kok;
  if (k && typeof k === "object" && FIRCA_ISARETI.some((a) => a in k)) return k;
  for (let i = 0; i < cozum.nesneler.length; i++) {
    const o = cozum.nesneler[i];
    if (o && typeof o === "object" && !Array.isArray(o) && FIRCA_ISARETI.some((a) => a in o)) return cozum.coz(i);
  }
  return k && typeof k === "object" ? k : {};
}

/** Ad bulunamazsa nijiGPen'in yöntemi: $objects içindeki ilk "düz" metin. */
function tahminiAd(nesneler) {
  for (const o of nesneler) {
    if (typeof o === "string" && o.length && o.length < 80 && !o.startsWith("$") && !o.startsWith("{") && !/\.(png|jpe?g)$/i.test(o) && !/^[0-9A-F-]{30,}$/i.test(o)) return o;
  }
  return null;
}

/* ------------------------------------------------------- Arşiv -> fırçalar */

const dosyaAdi = (ad) => ad.slice(ad.lastIndexOf("/") + 1);
const klasoru = (ad) => ad.slice(0, ad.lastIndexOf("/") + 1);

/**
 * Saf çözüm: ZIP baytlarından fırça listesi (PNG'ler ham bayt, işlenmemiş).
 * Dönüş: [{ ad, ayar, ham, sekilPng?, grainPng?, kucukResimPng?, paketSekli?, klasor }]
 */
export async function procreateCozumle(bytes, dosyaAdiGirdi = "", _ic = null) {
  // _ic (yalnız iç çağrı): { derinlik, butce: { toplam } }. Bütçe iç içe fırçalarla ortak; sıfırlanmaz.
  const derinlik = _ic ? _ic.derinlik : 0;
  const butce = _ic ? _ic.butce : { toplam: 0 };
  const girdiler = zipOku(bytes);
  const kokAd = String(dosyaAdiGirdi || "").replace(/^.*[\\/]/, "").replace(/\.(brushset|brush|zip)$/i, "").trim();
  const oku = async (g) => {
    butce.toplam += g.boyut;
    if (butce.toplam > TOPLAM_SINIRI) { const e = new Error("Fırça dosyası çok büyük"); e.butceAsildi = true; throw e; }
    return g.veri();
  };

  // İç içe .brush dosyaları (bazı takımlar böyle paketleniyor). Yalnız bir kat: daha derini açılmaz.
  const icBrushlar = derinlik < IC_DERINLIK ? girdiler.filter((g) => /\.brush$/i.test(g.ad) && !/(^|\/)__MACOSX\//.test(g.ad)) : [];

  // Fırça klasörleri: Brush.archive ya da Shape.png içeren, Reset/ ve __MACOSX/ dışındaki klasörler
  const gecerli = girdiler.filter((g) => !/(^|\/)(Reset|__MACOSX)\//.test(g.ad));
  const klasorler = new Map();
  for (const g of gecerli) {
    const ad = dosyaAdi(g.ad);
    let k = klasoru(g.ad);
    let tur = null;
    if (ad === "Brush.archive") tur = "arsiv";
    else if (ad === "Shape.png") tur = "sekil";
    else if (ad === "Grain.png") tur = "grain";
    else if (ad === "Thumbnail.png" && /QuickLook\/$/.test(k)) { tur = "kucuk"; k = k.replace(/QuickLook\/$/, ""); }
    if (!tur) continue;
    if (!klasorler.has(k)) klasorler.set(k, {});
    klasorler.get(k)[tur] = g;
  }
  const fircaKlasorleri = [...klasorler.entries()].filter(([, v]) => v.arsiv || v.sekil);

  if (!fircaKlasorleri.length && !icBrushlar.length) throw new Error("Bu dosya Procreate fırçası değil (içinde fırça bulunamadı)");

  // brushset.plist: takım adı ve sıra
  let sira = null, takimAdi = null;
  const setPlist = gecerli.find((g) => dosyaAdi(g.ad) === "brushset.plist");
  if (setPlist) {
    try {
      const v = await oku(setPlist);
      const p = String.fromCharCode(...v.subarray(0, 6)) === "bplist" ? bplistCoz(v) : xmlPlistCoz(new TextDecoder().decode(v));
      if (p && typeof p.name === "string") takimAdi = p.name;
      if (p && Array.isArray(p.brushes)) sira = p.brushes.filter((x) => typeof x === "string");
    } catch (e) { if (e && e.butceAsildi) throw e; /* sıra bilgisi yoksa arşiv sırası */ }
  }
  if (sira) {
    const yer = (k) => { const i = sira.indexOf(k.replace(/\/$/, "").split("/").pop()); return i < 0 ? 1e9 : i; };
    fircaKlasorleri.sort((a, b) => yer(a[0]) - yer(b[0]));
  }

  const sonuc = [];
  for (const [klasor, p] of fircaKlasorleri) {
    let firca = {}, ham = {}, cozum = null;
    if (p.arsiv) {
      try {
        cozum = keyedCoz(bplistCoz(await oku(p.arsiv)));
        firca = fircaSozlugu(cozum);
      } catch (e) {
        if ((fircaKlasorleri.length === 1 && !p.sekil) || e.butceAsildi) throw e;
        firca = {};   // ayarları okunamayan fırçada şekil yine de alınır
      }
    }
    for (const [k, v] of Object.entries(firca)) {
      if (typeof v === "number" || typeof v === "boolean" || (typeof v === "string" && v.length < 200)) ham[k] = v;
    }
    const adDeger = bul(firca, ANAHTARLAR.ad);
    const klasorAdi = klasor.replace(/\/$/, "").split("/").pop();
    const uuidMi = /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/i.test(klasorAdi);
    let ad = typeof adDeger === "string" && adDeger.trim() ? adDeger.trim() : null;
    if (!ad && cozum) ad = tahminiAd(cozum.nesneler);
    if (!ad && fircaKlasorleri.length === 1 && kokAd) ad = kokAd;
    if (!ad && klasorAdi && !uuidMi) ad = klasorAdi;
    if (!ad) ad = (takimAdi || kokAd || "Fırça") + " " + (sonuc.length + 1);
    const paket = bul(firca, ANAHTARLAR.paketSekli);
    sonuc.push({
      ad,
      ayar: ayarCikar(firca),
      ham,
      sekilPng: p.sekil ? await oku(p.sekil) : null,
      grainPng: p.grain ? await oku(p.grain) : null,
      kucukResimPng: p.kucuk ? await oku(p.kucuk) : null,
      paketSekli: typeof paket === "string" ? paket : null,
      klasor,
      takim: takimAdi,
    });
  }

  for (const g of icBrushlar) {
    try { sonuc.push(...await procreateCozumle(await oku(g), dosyaAdi(g.ad), { derinlik: derinlik + 1, butce })); }
    catch (e) { if (e && e.butceAsildi) throw e; /* bozuk iç fırça atlanır */ }
  }
  if (!sonuc.length) throw new Error("Bu dosya Procreate fırçası değil (içinde fırça bulunamadı)");
  return sonuc;
}

/* ------------------------------------------------------- Şekil -> maske */

/**
 * Shape.png pikselleri (RGBA) -> beyaz + alfa maske (RGBA). Saf fonksiyon.
 * Procreate: beyaz = boya, siyah = boş. Görselin kendi saydamlığı varsa çarpılır;
 * saydam zemin üstünde koyu şekil gelirse (Procreate dışı üretim) alfa kullanılır.
 * Dönüş: { veri: Uint8ClampedArray, kaplama: 0..1 ortalama alfa, otomatikTers: bool }
 */
export function sekilMaskesi(rgba, w, h, ters = false) {
  const n = w * h;
  const cikti = new Uint8ClampedArray(n * 4);
  let saydamSay = 0, aToplam = 0, laToplam = 0;
  for (let i = 0; i < n; i++) {
    const a = rgba[i * 4 + 3];
    if (a < 250) saydamSay++;
    aToplam += a;
    laToplam += (a * (rgba[i * 4] * 0.299 + rgba[i * 4 + 1] * 0.587 + rgba[i * 4 + 2] * 0.114)) / 255;
  }
  // Saydam zeminde koyu şekil: parlaklık işe yaramaz, alfa şekildir.
  const alfaSekil = saydamSay > n * 0.01 && laToplam < aToplam * 0.1;
  const kapla = (tersMi) => {
    let top = 0;
    for (let i = 0; i < n; i++) {
      const a = rgba[i * 4 + 3];
      let k;
      if (alfaSekil) k = tersMi ? 255 - a : a;
      else {
        const l = rgba[i * 4] * 0.299 + rgba[i * 4 + 1] * 0.587 + rgba[i * 4 + 2] * 0.114;
        k = ((tersMi ? 255 - l : l) * a) / 255;
      }
      cikti[i * 4] = 255; cikti[i * 4 + 1] = 255; cikti[i * 4 + 2] = 255; cikti[i * 4 + 3] = k;
      top += k;
    }
    return top / (n * 255 || 1);
  };
  let kaplama = kapla(ters), otomatikTers = false;
  // Neredeyse tamamı dolu kare: büyük olasılıkla beyaz zeminde siyah şekil (ters kaydedilmiş).
  if (kaplama > 0.95 && !alfaSekil) { kaplama = kapla(!ters); otomatikTers = true; }
  return { veri: cikti, kaplama, otomatikTers };
}

/** Procreate'in varsayılanına benzeyen sert yuvarlak şekil (beyaz + alfa, kenar yumuşatılmış). */
export function yuvarlakMaske(boy = 256) {
  const veri = new Uint8ClampedArray(boy * boy * 4);
  const m = boy / 2, r = boy / 2 - 1;
  for (let y = 0; y < boy; y++) for (let x = 0; x < boy; x++) {
    const d = Math.hypot(x + 0.5 - m, y + 0.5 - m);
    const a = Math.max(0, Math.min(1, r - d + 0.5));
    const i = (y * boy + x) * 4;
    veri[i] = veri[i + 1] = veri[i + 2] = 255;
    veri[i + 3] = Math.round(a * 255);
  }
  return veri;
}

/* ------------------------------------------------------- Tarayıcı kısmı */

function tuval(w, h) {
  if (typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    return c;
  }
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  throw new Error("Görsel işleme bu ortamda yok");
}
function pngYap(c) {
  if (c.convertToBlob) return c.convertToBlob({ type: "image/png" });
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Fırça görseli üretilemedi"))), "image/png"));
}
function renkCoz(renk) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(renk || "").trim());
  if (!m) return null;
  const v = parseInt(m[1], 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/**
 * PNG'nin IHDR'sinden boyut (açmadan). PNG değilse null. Kenarı SEKIL_KENAR_SINIRI'nı aşarsa anlaşılır hata:
 * 16 bin piksellik bir şekil iPad'de açılırken yüzlerce MB bellek isterdi.
 */
export function pngBoyutu(png) {
  const b = png instanceof Uint8Array ? png : new Uint8Array(png || []);
  const imza = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length < 24 || imza.some((x, i) => b[i] !== x)) return null;
  if (String.fromCharCode(b[12], b[13], b[14], b[15]) !== "IHDR") throw new Error(BOZUK + " (şekil görseli okunamadı)");
  const w = u32be(b, 16), h = u32be(b, 20);
  if (!w || !h) throw new Error(BOZUK + " (şekil görseli okunamadı)");
  if (w > SEKIL_KENAR_SINIRI || h > SEKIL_KENAR_SINIRI) throw new Error(`Fırçanın şekil görseli çok büyük (${w}×${h} piksel; en çok ${SEKIL_KENAR_SINIRI})`);
  return { w, h };
}
const u32be = (b, o) => b[o] * 0x1000000 + ((b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]);

async function sekilPngUret(png, ters, maxKenar, renk) {
  let w, h, piksel, otomatikTers = false, varsayilan = false;
  if (png) {
    pngBoyutu(png);
    const blob = new Blob([png], { type: "image/png" });
    let bmp;
    try {
      bmp = await createImageBitmap(blob, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
    } catch (_) {
      // Eski iPadOS seçenekli çağrıyı reddedebiliyor: seçeneksiz bir kez daha (kenar yumuşaması biraz değişir).
      try { bmp = await createImageBitmap(blob); }
      catch (_e) { throw new Error("Fırçanın şekil görseli açılamadı"); }
    }
    const k = Math.min(1, maxKenar / Math.max(bmp.width, bmp.height));
    w = Math.max(1, Math.round(bmp.width * k));
    h = Math.max(1, Math.round(bmp.height * k));
    const c = tuval(w, h);
    const g = c.getContext("2d", { willReadFrequently: true });
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(bmp, 0, 0, w, h);
    if (bmp.close) bmp.close();
    const m = sekilMaskesi(g.getImageData(0, 0, w, h).data, w, h, ters);
    otomatikTers = m.otomatikTers;
    if (m.kaplama < 0.0005) { piksel = null; } else piksel = m.veri;
  }
  if (!piksel) {
    w = h = Math.min(256, maxKenar);
    piksel = yuvarlakMaske(w);
    varsayilan = true;
  }
  const rgb = renkCoz(renk);
  if (rgb) for (let i = 0; i < piksel.length; i += 4) { piksel[i] = rgb[0]; piksel[i + 1] = rgb[1]; piksel[i + 2] = rgb[2]; }
  const c = tuval(w, h);
  c.getContext("2d").putImageData(new ImageData(piksel, w, h), 0, 0);
  return { blob: await pngYap(c), otomatikTers, varsayilan };
}

/**
 * .brush / .brushset dosyasını okur.
 * @param {File|Blob|ArrayBuffer|Uint8Array} file
 * @param {{ maxKenar?: number, renk?: string }} [secenek]
 *   maxKenar: şekil PNG'sinin en uzun kenarı (varsayılan 256).
 *   renk: "#rrggbb" verilirse şekil o renge boyanır; verilmezse beyaz + alfa (renklendirmeye hazır maske).
 * Takımda şekli açılamayan fırça atlanır; hiçbiri açılamazsa ilk hata fırlatılır.
 * Şekli boş/yok fırçada yuvarlak şekil üretilir (sekilVarsayilan: true).
 * @returns {Promise<Array<{ ad: string, sekil: Blob, ayar: object, kucukResim?: Blob, grain?: Blob,
 *   sekilVarsayilan: boolean, paketSekli: string|null, ham: object }>>}
 */
export async function procreateOku(file, secenek = {}) {
  const maxKenar = Math.max(16, Math.min(1024, secenek.maxKenar || 256));
  const ad = file && typeof file.name === "string" ? file.name : "";
  if (ad && !/\.(brush|brushset|zip)$/i.test(ad)) throw new Error("Bu dosya Procreate fırçası değil (.brush ya da .brushset seçin)");
  let bytes;
  if (file instanceof Uint8Array) bytes = file;
  else if (file instanceof ArrayBuffer) bytes = new Uint8Array(file);
  else if (file && typeof file.arrayBuffer === "function") bytes = new Uint8Array(await file.arrayBuffer());
  else throw new Error("Dosya okunamadı");
  if (!bytes.length) throw new Error("Dosya boş");

  const fircalar = await procreateCozumle(bytes, ad);
  const sonuc = [];
  let ilkHata = null;
  for (const f of fircalar) {
    let s;
    try { s = await sekilPngUret(f.sekilPng, f.ayar.ters, maxKenar, secenek.renk); }
    catch (e) { ilkHata = ilkHata || e; continue; }   // takımda bozuk şekilli fırça atlanır

    const kayit = {
      ad: f.ad,
      sekil: s.blob,
      ayar: { ...f.ayar, otomatikTers: s.otomatikTers },
      sekilVarsayilan: s.varsayilan,
      paketSekli: f.paketSekli,
      ham: f.ham,
    };
    if (f.kucukResimPng) kayit.kucukResim = new Blob([f.kucukResimPng], { type: "image/png" });
    if (f.grainPng) kayit.grain = new Blob([f.grainPng], { type: "image/png" });
    sonuc.push(kayit);
  }
  if (!sonuc.length) throw ilkHata || new Error("Bu dosya Procreate fırçası değil (içinde fırça bulunamadı)");
  return sonuc;
}
