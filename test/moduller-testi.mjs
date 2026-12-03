// P8 dalga 2 modüllerinin saf işlevleri: yorumlar (9.2), görünümler/sunum (7.8), alt sayfalar (3.10),
// çıkartma paketleri (11.6), zip okuyucu, PDF metni ve Geri Al'ın yorumları taşıması.
// Çalıştır (repo kökünden):  node test/moduller-testi.mjs
// Hepsi ✓ olmalı.

import fs from "fs";
import path from "path";
import zlib from "zlib";
import { fileURLToPath } from "url";

const kok = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const yukle = async (ad) => import("data:text/javascript;base64," + Buffer.from(fs.readFileSync(path.join(kok, "web", "js", ad), "utf8")).toString("base64"));
const M = await yukle("moduller-veri.js");
const Z = await yukle("zip.js");

let hata = 0;
const dene = (ad, kosul) => { console.log((kosul ? "✓ " : "✗ ") + ad); if (!kosul) hata++; };

// ---------- yorumlar ----------
const sayfa = { id: "p1", size: { w: 595, h: 842 }, strokes: [], objects: [], covers: [] };
dene("eski sayfa (alan yok) boş liste", M.yorumlariOku(sayfa).length === 0 && !("yorumlar" in sayfa));
const y1 = M.yorumEkle(sayfa, { x: 100.04, y: 900, metin: "  Bunu kontrol et  " }, "y1", 1000);
dene("yorum eklendi, metin kırpıldı", sayfa.yorumlar.length === 1 && y1.metin === "Bunu kontrol et");
dene("koordinat sayfaya kırpıldı (y ≤ h)", y1.y === 842 && y1.x === 100);
dene("yeni yorum çözülmemiş, tarihli", y1.cozuldu === false && y1.tarih === 1000 && y1.guncel === 1000);
M.yorumEkle(sayfa, { x: 10, y: 10, metin: "İkinci ğüşiöç" }, "y2", 2000);
M.yorumGuncelle(sayfa, "y1", { cozuldu: true }, 3000);
dene("çözüldü işareti", sayfa.yorumlar[0].cozuldu === true && sayfa.yorumlar[0].guncel === 3000);
dene("olmayan yorum güncellenmez", M.yorumGuncelle(sayfa, "yok", { metin: "x" }) === null);
dene("metin sınırı 2000", M.yorumMetni("a".repeat(2500)).length === 2000);
const defter = { title: "D", pages: [sayfa, { id: "p2", size: { w: 595, h: 842 }, objects: [] }, { id: "p3", size: { w: 595, h: 842 }, objects: [], yorumlar: [{ id: "y3", x: 1, y: 1, metin: "üç", cozuldu: false }] }] };
let l = M.yorumListesi(defter);
dene("liste sayfa sırasıyla, sayfa no ve iğne no", l.length === 3 && l[0].sayfaNo === 1 && l[0].no === 1 && l[2].sayfaNo === 3 && l[2].no === 1);
l = M.yorumListesi(defter, { cozulenler: false });
dene("çözülenler gizlenince 2", l.length === 2 && l.every((g) => !g.yorum.cozuldu));
const say = M.yorumSayisi(defter);
dene("sayım: 3 toplam, 2 açık", say.toplam === 3 && say.acik === 2);
dene("silme", M.yorumSil(sayfa, "y2") && sayfa.yorumlar.length === 1);
M.yorumSil(sayfa, "y1");
dene("son yorum silinince alan kalkar", !("yorumlar" in sayfa));
dene("boş sayfada silme false", M.yorumSil(sayfa, "y1") === false);

// ---------- Geri Al: yorumlar adımda ----------
const inkSrc = fs.readFileSync(path.join(kok, "web", "js", "ink.js"), "utf8");
const kes = (src, ad) => {
  const i = src.indexOf("export function " + ad + "(");
  if (i < 0) throw new Error(ad + " bulunamadı");
  let d = 0;
  const j = src.indexOf("{", src.indexOf(")", i));
  for (let k = j; k < src.length; k++) {
    if (src[k] === "{") d++;
    else if (src[k] === "}") { d--; if (!d) return src.slice(i + 7, k + 1); }
  }
};
const G = new Function(kes(inkSrc, "sayfaAnligi") + "\n" + kes(inkSrc, "anligiYukle") + "\nreturn { sayfaAnligi, anligiYukle };")();
const gs = { id: "g", size: { w: 595, h: 842 }, strokes: [], objects: [], covers: [] };
const once = G.sayfaAnligi(gs);
M.yorumEkle(gs, { x: 5, y: 5, metin: "geri alınacak" }, "g1");
dene("anlık yorumları saklıyor (eski hâl boş)", Array.isArray(once.yorumlar) && once.yorumlar.length === 0);
const sonra = G.sayfaAnligi(gs);
dene("Geri Al yorumu kaldırır (değişti = true, alan kalkar)", G.anligiYukle(gs, once) === true && !("yorumlar" in gs));
dene("İleri Al yorumu geri getirir", G.anligiYukle(gs, sonra) === true && gs.yorumlar.length === 1 && gs.yorumlar[0].metin === "geri alınacak");
const eskiAdim = { strokes: [], objects: [], covers: [] };   // v123 öncesi adım (yorum alanı yok)
gs.yorumlar = [{ id: "k", x: 1, y: 1, metin: "kalsın" }];
G.anligiYukle(gs, eskiAdim);
dene("eski adım yorumlara dokunmaz", gs.yorumlar.length === 1);

// ---------- görünümler ----------
dene("görünüm adı", M.gorunumAdi(4, 1.8) === "4. sayfa · %180");
dene("yakınlık sınırı", M.gorunumZoom(20) === 6 && M.gorunumZoom(0.1) === 0.5 && M.gorunumZoom("x") === 1);
const gk = M.gorunumKaydi({ id: "v1", ad: " ", sayfa: "p3", zoom: 2.34567, x: 10.123, y: 20.987 }, 3);
dene("boş ad → kendiliğinden ad, değerler yuvarlandı", gk.ad === "3. sayfa · %235" && gk.zoom === 2.346 && gk.x === 10.1 && gk.y === 21);
defter.gorunumler = [gk, { id: "v2", ad: "Eski", sayfa: "silindi", zoom: 1, x: 0, y: 0 }];
const gl = M.gorunumListesi(defter);
dene("görünüm listesi: sayfa no ve kayıp sayfa", gl[0].sayfaNo === 3 && !gl[0].kayip && gl[1].kayip);
dene("görünümü olmayan defter boş liste", M.gorunumListesi({ pages: [] }).length === 0);
dene("sunum adımı sınırda durur", M.sunumAdimi(0, -1, 3) === 0 && M.sunumAdimi(2, 1, 3) === 2 && M.sunumAdimi(1, 1, 3) === 2 && M.sunumAdimi(0, 1, 0) === -1);

// ---------- alt sayfalar ----------
const pp = [{ id: "a" }, { id: "b", ustSayfa: "a" }, { id: "c", ustSayfa: "b" }, { id: "d" }, { id: "e", ustSayfa: "a" }];
dene("soy: c, a'nın torunu", M.soyundanMi(pp, pp[2], "a") && !M.soyundanMi(pp, pp[3], "a"));
dene("yeni alt sayfa üstün ve ardışık alt sayfalarının arkasına (d'den önce)", M.altSayfaKonumu(pp, "a") === 3);
dene("alt sayfası olmayan sayfa: hemen arkası", M.altSayfaKonumu(pp, "d") === 4);
dene("olmayan üst: sona", M.altSayfaKonumu(pp, "x") === 5);
dene("doğrudan alt sayfalar (sırayla)", M.altSayfalar(pp, "a").map((p) => p.id).join() === "b,e");
const dongu = [{ id: "x", ustSayfa: "y" }, { id: "y", ustSayfa: "x" }];
dene("döngülü veri kilitlemez", M.soyundanMi(dongu, dongu[0], "z") === false);
const cs = { id: "a", size: { w: 595, h: 842 }, objects: [] };
const r0 = M.cipYeri(cs, 0), r1 = M.cipYeri(cs, 1);
dene("çip sağ üstte, ikinci altında", r0.x + r0.w === 595 - M.CIP.pay && r0.y === M.CIP.pay && r1.y === r0.y + M.CIP.h + M.CIP.aralik);
dene("çok çipte sayfanın altına taşmaz", M.cipYeri(cs, 100).y + M.CIP.h <= 842);
dene("dar sayfada çip sığar", M.cipYeri({ size: { w: 100, h: 100 } }, 0).x >= 0);
cs.objects = [{ id: "o1", kind: "link", altSayfa: "alt", baglanti: { tur: "sayfa", sayfa: "b" } }, { id: "o2", kind: "link", altSayfa: "alt", baglanti: { tur: "sayfa", sayfa: "silindi" } }, { id: "o3", kind: "link", baglanti: { tur: "sayfa", sayfa: "silindi" } }];
dene("çipler yalnız altSayfa işaretli bağlantılar", M.cipler(cs).length === 2);
dene("kopuk çip yalnız silinmiş hedefli", M.kopukCipler(cs, pp).map((o) => o.id).join() === "o2");

// ---------- paketler ----------
dene("paket görseli: png/jpg/webp/gif", ["a.png", "b/C.JPG", "x.jpeg", "y.webp", "z.gif"].every(M.paketGorselMi));
dene("değil: svg, gizli, __MACOSX, klasör", !["a.svg", ".DS_Store", "__MACOSX/._a.png", "p/__MACOSX/a.png", "klasor/", "._x.png"].some(M.paketGorselMi));
dene("tür", M.gorselTuru("A.JPG") === "image/jpeg" && M.gorselTuru("a.webp") === "image/webp" && M.gorselTuru("a") === "");
dene("paket adı zip'ten", M.paketAdi("C:\\indir\\cicek_paketi-2026.zip") === "cicek paketi 2026");
const pk = M.paketleriOku([{ id: "1", ad: "A", tur: "washi", gorseller: [{ asset: "x", w: 1, h: 1 }, null, { w: 2 }] }, null, { ad: "kimliksiz" }, { id: "2", gorseller: [] }]);
dene("bozuk paket kayıtları atılır", pk.length === 2 && pk[0].gorseller.length === 1 && pk[0].tur === "washi" && pk[1].tur === "cikartma");

// store.js: ayar anahtarları DEFAULT_SETTINGS'te ve temizlik paketleri sayıyor (load() yalnız oradakileri okur).
const storeSrc = fs.readFileSync(path.join(kok, "web", "js", "store.js"), "utf8");
const ayarlar = storeSrc.slice(storeSrc.indexOf("const DEFAULT_SETTINGS = {"), storeSrc.indexOf("};", storeSrc.indexOf("const DEFAULT_SETTINGS = {")));
dene("yeni ayarlar DEFAULT_SETTINGS'te", ["yorumCozulenler:", "disaYorumlar:", "cikartmaPaketleri:"].every((k) => ayarlar.includes(k)));
const temizlik = storeSrc.slice(storeSrc.indexOf("async removeUnreferencedAssets()"));
dene("dosya temizliği paket görsellerini kullanılıyor sayar", temizlik.slice(0, temizlik.indexOf("for (const row of rows)")).includes("this.settings.cikartmaPaketleri"));
dene("store.js yeni içe aktarma eklemedi (testler store.js'i içe aktarmasız yüklüyor)", !/from "\.\/moduller-veri\.js"/.test(storeSrc));

// ---------- zip ----------
function zipYap(girdiler) {
  const yerel = [], merkez = [];
  let ofset = 0;
  for (const { ad, veri, sikistir } of girdiler) {
    const adB = Buffer.from(ad, "utf8");
    const ham = Buffer.from(veri);
    const govde = sikistir ? zlib.deflateRawSync(ham) : ham;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(sikistir ? 8 : 0, 8);
    lh.writeUInt32LE(0, 14); lh.writeUInt32LE(govde.length, 18); lh.writeUInt32LE(ham.length, 22); lh.writeUInt16LE(adB.length, 26);
    yerel.push(lh, adB, govde);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(sikistir ? 8 : 0, 10);
    ch.writeUInt32LE(govde.length, 20); ch.writeUInt32LE(ham.length, 24); ch.writeUInt16LE(adB.length, 28); ch.writeUInt32LE(ofset, 42);
    merkez.push(ch, adB);
    ofset += 30 + adB.length + govde.length;
  }
  const md = Buffer.concat(merkez);
  const son = Buffer.alloc(22);
  son.writeUInt32LE(0x06054b50, 0); son.writeUInt16LE(girdiler.length, 8); son.writeUInt16LE(girdiler.length, 10);
  son.writeUInt32LE(md.length, 12); son.writeUInt32LE(ofset, 16);
  return new Uint8Array(Buffer.concat([...yerel, md, son]));
}
const icerik = "ğüşİöç ".repeat(200);
const zip = zipYap([
  { ad: "paket/", veri: "" },
  { ad: "paket/kalp.png", veri: icerik, sikistir: true },
  { ad: "paket/yildiz.png", veri: "duz-veri", sikistir: false },
  { ad: "__MACOSX/paket/._kalp.png", veri: "x" }
]);
const gir = Z.zipGirdileri(zip);
dene("zip: klasör girdisi atlanır, 3 dosya", gir.length === 3 && gir[0].ad === "paket/kalp.png");
dene("zip: deflate açılır (UTF-8 içerik aynı)", new TextDecoder().decode(await Z.zipAc(zip, gir[0])) === icerik);
dene("zip: saklı (sıkıştırmasız) girdi", new TextDecoder().decode(await Z.zipAc(zip, gir[1])) === "duz-veri");
dene("zip: paket süzgeci __MACOSX'i atar", gir.filter((g) => M.paketGorselMi(g.ad)).length === 2);
let zipHata = "";
try { Z.zipGirdileri(new Uint8Array([1, 2, 3, 4])); } catch (e) { zipHata = e.message; }
dene("zip değilse anlaşılır hata", zipHata === "Zip dosyası okunamadı");

// ---------- daktilo ----------
const tek = (t) => [...t].length * 10;   // eş aralıklı: her harf 10 birim
dene("satır sarma: kelime kelime", M.satirlaraBol("bir iki üç dört", 70, tek).join("|") === "bir iki|üç dört");
dene("satır sarma: uzun kelime harf harf", M.satirlaraBol("abcdefghijkl", 50, tek).join("|") === "abcde|fghij|kl");
dene("satır sarma: boş paragraf korunur", M.satirlaraBol("a\n\nb", 100, tek).join("|") === "a||b");
dene("satır sarma: hiçbir satır sınırı aşmaz", M.satirlaraBol("Türkçe ğüşiöç uzunca bir cümle, virgüllerle ve noktalarla. ".repeat(20), 123, tek).every((s) => tek(s) <= 123));
const dk = M.daktiloOlcusu({ w: 595, h: 842 });
dene("A4 daktilo ölçüsü: satır sayısı ve genişlik", dk.satir === Math.floor((842 - 96 - 12) / (15 * 1.25)) && dk.genislik === 595 - 96 - 16 - 4);
const uzun = Array.from({ length: 100 }, (_, i) => "satır " + (i + 1)).join("\n");
const ds = M.daktiloSayfalari(uzun, { w: 595, h: 842 }, tek);
dene("100 satır → sayfalara bölündü, satır kaybolmadı", ds.length === Math.ceil(100 / dk.satir) && ds.join("\n").split("\n").length === 100);
dene("her sayfa en çok sığan satır kadar", ds.every((s) => s.split("\n").length <= dk.satir));
dene("boş metin tek boş sayfa; sondaki boş satırlar sayfa açmaz", M.daktiloSayfalari("", { w: 595, h: 842 }, tek).length === 1 && M.daktiloSayfalari("a" + "\n".repeat(200), { w: 595, h: 842 }, tek).length === 1);
const dkk = M.daktiloKutusu({ w: 595, h: 842 });
dene("yazı kutusu kenar boşluğu içinde", dkk.x === 48 && dkk.y === 48 && dkk.w === 499 && dkk.h === 746);

// ---------- PDF metni ----------
dene("PDF UTF-16 metin: BOM + Türkçe", M.pdfUnicode("Ağ") === "<FEFF0041011F>");
dene("PDF metni: emoji vekil çifti", M.pdfUnicode("😀") === "<FEFFD83DDE00>");

// ---------- dosyalar SHELL'de ve CSS bağlı ----------
const sw = fs.readFileSync(path.join(kok, "web", "sw.js"), "utf8");
dene("yeni modüller sw.js SHELL'de", ["moduller-veri.js", "zip.js", "yorumlar.js", "gorunumler.js", "altsayfa.js", "paketler.js", "daktilo.js", "moduller2.css"].every((d) => sw.includes(`"./${d.endsWith(".css") ? "css" : "js"}/${d}"`)));
const html = fs.readFileSync(path.join(kok, "web", "index.html"), "utf8");
dene("moduller2.css index.html'de", html.includes('href="./css/moduller2.css"'));

console.log(hata ? `\n${hata} hata` : "\nHepsi tamam");
process.exit(hata ? 1 : 0);
