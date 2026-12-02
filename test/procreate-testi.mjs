// Procreate fırça içe aktarıcısının (web/js/procreate.js) saf kısımlarının testi.
// Çalıştır (repo kökünden):  node test/procreate-testi.mjs
// Gerçek .brush yerine test içinde ZIP + ikili plist (NSKeyedArchiver) üretilir.
// PNG çözme/üretme tarayıcı tuvali ister; burada yalnız piksel->maske fonksiyonu sınanır.

import zlib from "node:zlib";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const kok = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const P = await import(pathToFileURL(path.join(kok, "web", "js", "procreate.js")).href);
const { zipOku, bplistCoz, keyedCoz, procreateCozumle, sekilMaskesi, yuvarlakMaske, ayarCikar, UID, pngBoyutu, TOPLAM_SINIRI } = P;

let gecen = 0, kalan = 0;
const esit = (ad, a, b) => {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  if (ok) gecen++; else kalan++;
  console.log((ok ? "  ok   " : "  HATA ") + ad + (ok ? "" : `\n         beklenen ${JSON.stringify(b)}\n         gelen    ${JSON.stringify(a)}`));
};
const yakin = (ad, a, b, tol = 1e-6) => esit(ad + ` (~${b})`, Math.abs(a - b) <= tol, true);
const hataVerir = async (ad, fn, kalip) => {
  try { await fn(); esit(ad, "hata vermedi", "hata: " + kalip); }
  catch (e) { esit(ad + " -> " + e.message, kalip.test(e.message), true); }
};

/* ---------------- Yardımcı: ikili plist yazıcı (test için) ---------------- */
class Real { constructor(v) { this.v = v; } }
function bplistYaz(kokDeger) {
  const nesneler = [];   // her biri Buffer parçası
  const ekle = (v) => {
    const i = nesneler.length;
    nesneler.push(null);
    nesneler[i] = kodla(v);
    return i;
  };
  const say = (ust, n) => {
    if (n < 15) return Buffer.from([(ust << 4) | n]);
    return Buffer.concat([Buffer.from([(ust << 4) | 0xf]), intKodla(n)]);
  };
  const intKodla = (n) => {
    if (n < 0) { const b = Buffer.alloc(9); b[0] = 0x13; b.writeBigInt64BE(BigInt(n), 1); return b; }
    if (n < 256) return Buffer.from([0x10, n]);
    if (n < 65536) { const b = Buffer.alloc(3); b[0] = 0x11; b.writeUInt16BE(n, 1); return b; }
    if (n < 2 ** 32) { const b = Buffer.alloc(5); b[0] = 0x12; b.writeUInt32BE(n, 1); return b; }
    const b = Buffer.alloc(9); b[0] = 0x13; b.writeBigInt64BE(BigInt(n), 1); return b;
  };
  const REF = 2;
  const refler = (dizi) => { const b = Buffer.alloc(dizi.length * REF); dizi.forEach((r, k) => b.writeUInt16BE(r, k * REF)); return b; };
  function kodla(v) {
    if (v === null) return Buffer.from([0x00]);
    if (v === false) return Buffer.from([0x08]);
    if (v === true) return Buffer.from([0x09]);
    if (v instanceof Real) { const b = Buffer.alloc(9); b[0] = 0x23; b.writeDoubleBE(v.v, 1); return b; }
    if (typeof v === "number") return intKodla(v);
    if (v instanceof UID) return v.deger < 256 ? Buffer.from([0x80, v.deger]) : Buffer.from([0x81, v.deger >> 8, v.deger & 255]);
    if (typeof v === "string") {
      if (/^[\x00-\x7f]*$/.test(v)) return Buffer.concat([say(5, v.length), Buffer.from(v, "latin1")]);
      const b = Buffer.alloc(v.length * 2);
      for (let k = 0; k < v.length; k++) b.writeUInt16BE(v.charCodeAt(k), k * 2);
      return Buffer.concat([say(6, v.length), b]);
    }
    if (v instanceof Uint8Array) return Buffer.concat([say(4, v.length), Buffer.from(v)]);
    if (Array.isArray(v)) { const r = v.map(ekle); return Buffer.concat([say(0xa, r.length), refler(r)]); }
    const anahtarlar = Object.keys(v);
    const kr = anahtarlar.map(ekle), vr = anahtarlar.map((k) => ekle(v[k]));
    return Buffer.concat([say(0xd, anahtarlar.length), refler(kr), refler(vr)]);
  }
  ekle(kokDeger);
  const govde = [Buffer.from("bplist00", "latin1")];
  const ofsetler = [];
  let o = 8;
  for (const n of nesneler) { ofsetler.push(o); govde.push(n); o += n.length; }
  const tablo = Buffer.alloc(ofsetler.length * 4);
  ofsetler.forEach((x, k) => tablo.writeUInt32BE(x, k * 4));
  const iz = Buffer.alloc(32);
  iz[6] = 4; iz[7] = REF;
  iz.writeBigUInt64BE(BigInt(nesneler.length), 8);
  iz.writeBigUInt64BE(0n, 16);
  iz.writeBigUInt64BE(BigInt(o), 24);
  return new Uint8Array(Buffer.concat([...govde, tablo, iz]));
}

/** SilicaBrush benzeri NSKeyedArchiver arşivi. alanlar: { anahtar: değer }; string'ler $objects'e UID ile gider. */
function fircaArsivi(alanlar) {
  const objs = ["$null"];
  const sinifIdx = 1;
  objs.push({ $classname: "SilicaBrush", $classes: ["SilicaBrush", "NSObject"] });
  const firca = { $class: new UID(sinifIdx) };
  objs.push(firca);
  const fircaIdx = 2;
  for (const [k, v] of Object.entries(alanlar)) {
    if (typeof v === "string") { objs.push(v); firca[k] = new UID(objs.length - 1); }
    else if (v === null) firca[k] = new UID(0);
    else firca[k] = v;
  }
  return bplistYaz({ $version: 100000, $archiver: "NSKeyedArchiver", $top: { root: new UID(fircaIdx) }, $objects: objs });
}

/* ---------------- Yardımcı: ZIP yazıcı ---------------- */
function crc32(b) {
  let c = ~0;
  for (let i = 0; i < b.length; i++) { c ^= b[i]; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
  return ~c >>> 0;
}
function zipYaz(dosyalar, { zip64 = false } = {}) {
  const yerel = [], merkez = [];
  let o = 0;
  for (const [ad, icerik, yontem = 8] of dosyalar) {
    const veri = Buffer.from(icerik);
    const sik = yontem === 8 ? zlib.deflateRawSync(veri) : veri;
    const adB = Buffer.from(ad, "utf8");
    const crc = crc32(veri);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x800, 6); lh.writeUInt16LE(yontem, 8);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(sik.length, 18); lh.writeUInt32LE(veri.length, 22); lh.writeUInt16LE(adB.length, 26);
    yerel.push(lh, adB, sik);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x800, 8); ch.writeUInt16LE(yontem, 10);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(sik.length, 20); ch.writeUInt32LE(veri.length, 24); ch.writeUInt16LE(adB.length, 28);
    ch.writeUInt32LE(o, 42);
    merkez.push(ch, adB);
    o += 30 + adB.length + sik.length;
  }
  const cd = Buffer.concat(merkez);
  const e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0);
  e.writeUInt16LE(zip64 ? 0xffff : dosyalar.length, 8); e.writeUInt16LE(zip64 ? 0xffff : dosyalar.length, 10);
  e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(zip64 ? 0xffffffff : o, 16);
  return new Uint8Array(Buffer.concat([...yerel, cd, e]));
}

const sahtePng = (etiket) => new Uint8Array(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(etiket)]));

/* ================================ Testler ================================ */

console.log("ZIP");
{
  const z = zipYaz([["a.txt", "merhaba dünya ".repeat(50), 8], ["klasor/b.bin", new Uint8Array([1, 2, 3]), 0]]);
  const g = zipOku(z);
  esit("girdi adları", g.map((x) => x.ad), ["a.txt", "klasor/b.bin"]);
  esit("deflate açılır", new TextDecoder().decode(await g[0].veri()), "merhaba dünya ".repeat(50));
  esit("stored açılır", [...await g[1].veri()], [1, 2, 3]);
  await hataVerir("ZIP değil", () => zipOku(new TextEncoder().encode("bu bir metin dosyası, zip değil")), /Procreate fırçası değil/);
  await hataVerir("ZIP64", () => zipOku(zipYaz([["x", "y"]], { zip64: true })), /ZIP64/);
  await hataVerir("kesik dosya", () => zipOku(z.slice(0, z.length - 30)), /bozuk|eksik/);
}

console.log("İkili plist");
{
  const veri = { tam: 42, buyuk: 70000, eksi: -5, ondalik: new Real(0.125), dogru: true, yanlis: false, ascii: "abc", turkce: "Yağlı Boya ışık", uzun: "x".repeat(40), dizi: [1, "iki", new Real(3.5)], uid: new UID(7), bos: null };
  const c = bplistCoz(bplistYaz(veri));
  esit("tam sayı", c.tam, 42);
  esit("2 baytlık tam sayı", c.buyuk, 70000);
  esit("eksi sayı", c.eksi, -5);
  esit("ondalık", c.ondalik, 0.125);
  esit("bool", [c.dogru, c.yanlis], [true, false]);
  esit("ascii", c.ascii, "abc");
  esit("utf-16 (Türkçe)", c.turkce, "Yağlı Boya ışık");
  esit("uzun metin (0xF sayaç)", c.uzun.length, 40);
  esit("dizi", c.dizi, [1, "iki", 3.5]);
  esit("UID", c.uid instanceof UID && c.uid.deger, 7);
  esit("null", c.bos, null);
  await hataVerir("bplist değil", () => bplistCoz(new TextEncoder().encode("<?xml version='1.0'?><plist></plist> doldurma doldurma")), /ikili plist değil/);
  const bozuk = bplistYaz({ a: 1 }); bozuk[bozuk.length - 1] = 0xff;
  await hataVerir("bozuk tablo", () => bplistCoz(bozuk), /bozuk/);
}

console.log("NSKeyedArchiver");
{
  const objs = [
    "$null",
    { $class: new UID(2), "NS.keys": [new UID(3)], "NS.objects": [new UID(4)] },
    { $classname: "NSMutableDictionary", $classes: ["NSMutableDictionary", "NSDictionary", "NSObject"] },
    "anahtar",
    { $class: new UID(5), "NS.objects": [new UID(6), new UID(0)] },
    { $classname: "NSArray", $classes: ["NSArray", "NSObject"] },
    { $class: new UID(7), "NS.string": "değişken metin" },
    { $classname: "NSMutableString", $classes: ["NSMutableString", "NSString", "NSObject"] },
  ];
  const plist = bplistCoz(bplistYaz({ $archiver: "NSKeyedArchiver", $version: 100000, $top: { root: new UID(1) }, $objects: objs }));
  const { kok: k } = keyedCoz(plist);
  esit("sözlük/dizi/metin çözülür", k, { anahtar: ["değişken metin", null] });
  await hataVerir("NSKeyedArchiver değil", () => keyedCoz({ foo: 1 }), /NSKeyedArchiver değil/);
}

console.log("Ayarlar");
{
  esit("hiçbiri yoksa varsayılan", ayarCikar({}), { aralik: 0.25, minBoy: 0, maxBoy: 1, opaklik: 1, sacilma: 0, donme: 0, yonAkis: 0, rastgele: false, basincBoy: 0, basincOpaklik: 0, ters: false });
  const a = ayarCikar({ plotSpacing: 0.5, minSize: 0.9, maxSize: 0.4, maxOpacity: 7, plotJitter: "x" });
  esit("sınırlama: min>max, opaklık<=1, metin yok sayılır", [a.aralik, a.minBoy, a.maxBoy, a.opaklik, a.sacilma], [0.5, 0.4, 0.4, 1, 0]);
}

console.log(".brush");
{
  const arsiv = fircaArsivi({
    name: "Kömür Kalem", plotSpacing: new Real(0.08), plotJitter: new Real(0.3), maxSize: new Real(0.6), minSize: new Real(0.05),
    maxOpacity: new Real(0.9), shapeScatter: new Real(1), shapeRotation: new Real(0), shapeRandomise: true,
    shapeInverted: true, dynamicsPressureSize: new Real(0.75), paintSize: new Real(0.2), bundledGrainPath: null,
  });
  const z = zipYaz([
    ["Brush.archive", arsiv], ["Shape.png", sahtePng("sekil"), 0], ["Grain.png", sahtePng("grain"), 0],
    ["QuickLook/Thumbnail.png", sahtePng("kucuk"), 0], ["Reset/Brush.archive", fircaArsivi({ name: "FABRİKA" })],
  ]);
  const f = await procreateCozumle(z, "kömür.brush");
  esit("tek fırça (Reset/ yok sayıldı)", f.length, 1);
  esit("ad", f[0].ad, "Kömür Kalem");
  esit("ayarlar", { ...f[0].ayar, aralik: +f[0].ayar.aralik.toFixed(3) }, { aralik: 0.08, minBoy: 0.05, maxBoy: 0.6, opaklik: 0.9, sacilma: 0.3, donme: 1, yonAkis: 0, rastgele: true, basincBoy: 0.75, basincOpaklik: 0, ters: true });
  esit("PNG'ler doğru yerden", [f[0].sekilPng && Buffer.from(f[0].sekilPng.subarray(8)).toString(), Buffer.from(f[0].grainPng.subarray(8)).toString(), Buffer.from(f[0].kucukResimPng.subarray(8)).toString()], ["sekil", "grain", "kucuk"]);
  esit("ham değerler", f[0].ham.paintSize, 0.2);

  // Adı olmayan, şekli olmayan (hazır şekil kullanan) fırça: ad dosyadan, şekil yok -> varsayılan yuvarlak
  const z2 = zipYaz([["Brush.archive", fircaArsivi({ plotSpacing: new Real(0.1), bundledShapePath: "shape-round.png" })]]);
  const f2 = await procreateCozumle(z2, "C:/indir/Benim Fırçam.brush");
  esit("ad dosya adından", f2[0].ad, "Benim Fırçam");
  esit("şekil yok + paket şekli", [f2[0].sekilPng, f2[0].paketSekli], [null, "shape-round.png"]);

  // Brush.archive yok, yalnız Shape.png: varsayılan ayarlar
  const f3 = await procreateCozumle(zipYaz([["Shape.png", sahtePng("s"), 0]]), "yalin.brush");
  esit("yalnız şekil", [f3[0].ad, f3[0].ayar.aralik], ["yalin", 0.25]);

  await hataVerir("fırçasız ZIP", () => procreateCozumle(zipYaz([["resim.jpg", "x"]]), "a.brush"), /Procreate fırçası değil/);
  await hataVerir("bozuk Brush.archive", () => procreateCozumle(zipYaz([["Brush.archive", "çöp veri, plist değil............................"]]), "a.brush"), /ikili plist değil/);
}

console.log(".brushset");
{
  const u1 = "11111111-2222-3333-4444-555555555555", u2 = "AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE", u3 = "99999999-2222-3333-4444-555555555555";
  const set = bplistYaz({ name: "Suluboya Takımı", brushes: [u2, u3, u1] });
  const z = zipYaz([
    [u1 + "/Brush.archive", fircaArsivi({ name: "Islak Kenar", plotSpacing: new Real(0.2) })],
    [u1 + "/Shape.png", sahtePng("s1"), 0],
    [u2 + "/Brush.archive", fircaArsivi({ name: "Kuru Fırça", shapeInverted: false })],
    [u2 + "/Grain.png", sahtePng("g2"), 0],
    [u3 + "/Brush.archive", fircaArsivi({ paintSize: new Real(0.5) })],
    ["brushset.plist", set],
    ["__MACOSX/" + u1 + "/._Shape.png", "x"],
  ]);
  const f = await procreateCozumle(z, "suluboya.brushset");
  esit("üç fırça, brushset.plist sırasıyla", f.map((x) => x.ad), ["Kuru Fırça", "Suluboya Takımı 2", "Islak Kenar"]);
  esit("klasör eşleşmesi", [f[2].ayar.aralik, Buffer.from(f[2].sekilPng.subarray(8)).toString(), Buffer.from(f[0].grainPng.subarray(8)).toString()], [0.2, "s1", "g2"]);

  // XML brushset.plist yedeği
  const xml = `<?xml version="1.0"?><plist version="1.0"><dict><key>name</key><string>XML &amp; Takım</string><key>brushes</key><array><string>${u1}</string><string>${u2}</string></array></dict></plist>`;
  const fx = await procreateCozumle(zipYaz([[u2 + "/Shape.png", sahtePng("b"), 0], [u1 + "/Shape.png", sahtePng("a"), 0], ["brushset.plist", xml]]), "x.brushset");
  esit("XML plist sırası ve takım adı", fx.map((x) => x.ad), ["XML & Takım 1", "XML & Takım 2"]);
  esit("XML sırası doğru klasör", Buffer.from(fx[0].sekilPng.subarray(8)).toString(), "a");

  // İç içe .brush dosyaları
  const ic = zipYaz([["Brush.archive", fircaArsivi({ name: "İç Fırça" })]]);
  const fi = await procreateCozumle(zipYaz([["takim/ic.brush", ic, 0]]), "paket.zip");
  esit("iç içe .brush", fi.map((x) => x.ad), ["İç Fırça"]);
}

console.log("Sınırlar");
{
  // (a) İç içe .brush yalnız bir kat açılır: a.brush içindeki b.brush atlanır.
  const derin = zipYaz([["Brush.archive", fircaArsivi({ name: "Derin" })]]);
  const orta = zipYaz([["Brush.archive", fircaArsivi({ name: "Orta" })], ["ic/derin.brush", derin, 0]]);
  const fd = await procreateCozumle(zipYaz([["takim/orta.brush", orta, 0]]), "paket.zip");
  esit("iç içe derinlik 1 (daha derini açılmaz)", fd.map((x) => x.ad), ["Orta"]);

  // (a) Bütçe iç fırçayla ortak: dıştaki okuma bütçeyi neredeyse doldurunca içteki okuma aşar.
  // Bütçe sıfırlansaydı iç fırça açılır ve "Orta" dönerdi.
  const kalanPay = orta.length + 10;   // dış .brush okunabilir, içindeki Brush.archive sığmaz
  await hataVerir("bütçe iç içe fırçayla paylaşılır", () => procreateCozumle(zipYaz([["takim/orta.brush", orta, 0]]), "paket.zip", { derinlik: 0, butce: { toplam: TOPLAM_SINIRI - kalanPay } }), /çok büyük/);

  // (b) PNG IHDR boyutu
  const ihdr = (w, h) => {
    const b = Buffer.alloc(33);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
    b.writeUInt32BE(13, 8); b.write("IHDR", 12, "latin1"); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20);
    return new Uint8Array(b);
  };
  esit("PNG boyutu IHDR'den", pngBoyutu(ihdr(256, 128)), { w: 256, h: 128 });
  esit("4096 sınırda geçer", pngBoyutu(ihdr(4096, 4096)), { w: 4096, h: 4096 });
  await hataVerir("4096'dan büyük şekil", () => pngBoyutu(ihdr(8192, 64)), /çok büyük \(8192×64 piksel; en çok 4096\)/);
  await hataVerir("IHDR yok", () => pngBoyutu(new Uint8Array([...ihdr(1, 1).subarray(0, 12), 0x41, 0x42, 0x43, 0x44, ...new Array(17).fill(0)])), /Bozuk fırça dosyası/);
  esit("PNG değilse null (createImageBitmap karar verir)", pngBoyutu(new Uint8Array(40)), null);

  // (c) bplist: sınır dışı okuma ve aşırı derin yapı anlaşılır Türkçe hata
  const buyukInt = (() => {
    // tek nesne: 0x1F (2^15 baytlık tam sayı) — dosyada o kadar bayt yok
    const govde = Buffer.concat([Buffer.from("bplist00", "latin1"), Buffer.from([0x1f, 0, 0, 0])]);
    const tablo = Buffer.from([8]);
    const iz = Buffer.alloc(32); iz[6] = 1; iz[7] = 1;
    iz.writeBigUInt64BE(1n, 8); iz.writeBigUInt64BE(0n, 16); iz.writeBigUInt64BE(BigInt(govde.length), 24);
    return new Uint8Array(Buffer.concat([govde, tablo, iz]));
  })();
  await hataVerir("bplist sınır dışı tam sayı", () => bplistCoz(buyukInt), /Bozuk fırça dosyası/);
  const derinPlist = (() => {
    // 200 bin iç içe dizi: [[[[...0]]]] — yığın taşması RangeError olarak kalmasın
    const N = 200000, parca = [], ofs = [];
    let o = 8;
    for (let i = 0; i < N; i++) { const b = Buffer.alloc(5); b[0] = 0xa1; b.writeUInt32BE(i + 1, 1); parca.push(b); ofs.push(o); o += 5; }
    parca.push(Buffer.from([0x10, 0])); ofs.push(o); o += 2;
    const tablo = Buffer.alloc(ofs.length * 4); ofs.forEach((x, k) => tablo.writeUInt32BE(x, k * 4));
    const iz = Buffer.alloc(32); iz[6] = 4; iz[7] = 4;
    iz.writeBigUInt64BE(BigInt(ofs.length), 8); iz.writeBigUInt64BE(0n, 16); iz.writeBigUInt64BE(BigInt(o), 24);
    return new Uint8Array(Buffer.concat([Buffer.from("bplist00", "latin1"), ...parca, tablo, iz]));
  })();
  await hataVerir("aşırı derin plist", () => bplistCoz(derinPlist), /Bozuk fırça dosyası/);
}

console.log("Şekil maskesi");
{
  // 2x2: beyaz, siyah, gri(128), beyaz-yarı-saydam
  const p = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255, 128, 128, 128, 255, 255, 255, 255, 128]);
  const m = sekilMaskesi(p, 2, 2, false);
  esit("beyaz=opak, siyah=saydam, gri=yarı, alfa çarpılır", [m.veri[3], m.veri[7], m.veri[11], m.veri[15]], [255, 0, 128, 128]);
  esit("renk beyaz", [m.veri[0], m.veri[1], m.veri[2], m.veri[4]], [255, 255, 255, 255]);
  const t = sekilMaskesi(p, 2, 2, true);
  esit("shapeInverted ters çevirir", [t.veri[3], t.veri[7]], [0, 255]);
  // Saydam zeminde siyah şekil (Procreate dışı PNG): alfa şekil olur
  const s = new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0, 200, 0, 0, 0, 0]);
  const ms = sekilMaskesi(s, 2, 2, false);
  esit("saydam zeminde koyu şekil -> alfa", [ms.veri[3], ms.veri[7], ms.veri[11], ms.veri[15]], [255, 0, 200, 0]);
  // Tamamen beyaz zeminde siyah nokta: otomatik ters
  const w = new Uint8ClampedArray(10 * 10 * 4).fill(255); w[0] = w[1] = w[2] = 0;
  const mw = sekilMaskesi(w, 10, 10, false);
  esit("beyaz zemin -> otomatik ters", [mw.otomatikTers, mw.veri[3], mw.veri[7]], [true, 255, 0]);
  const y = yuvarlakMaske(64);
  esit("yuvarlak: merkez dolu, köşe boş", [y[(32 * 64 + 32) * 4 + 3], y[3]], [255, 0]);
}

console.log(`\n${gecen} geçti, ${kalan} kaldı`);
process.exit(kalan ? 1 : 0);
