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
{
  const e1 = M.sunumEkrani(4, 6, 2), e2 = M.sunumEkrani(4, 5, 4), e3 = M.sunumEkrani(2, 6, 2), e4 = M.sunumEkrani(5, 6, 1);
  dene("sunum ekranı: çift sayfada son çift (5-6) sonraki yok", e1.ekran === 2 && e1.toplam === 3 && !e1.sonrakiVar && e1.oncekiVar);
  dene("sunum ekranı: dört sayfada 5 sayfa = 2 ekran, sonda sonraki yok", e2.ekran === 1 && e2.toplam === 2 && !e2.sonrakiVar);
  dene("sunum ekranı: ortada iki yön de var; tekte son sayfa sınır", e3.sonrakiVar && e3.oncekiVar && !e4.sonrakiVar && e4.toplam === 6);
  const gsrc = fs.readFileSync(path.join(kok, "web", "js", "gorunumler.js"), "utf8");
  dene("sunum sayfa eklemeden çevirir, odak kipini eski hâline döndürür", gsrc.includes("{ ekleme: false }") && gsrc.includes("if (!odaktaydi) ctx.odak(false)") && !/ctx\.odak\(false\);/.test(gsrc.replace("if (!odaktaydi) ctx.odak(false);", "")));
  const esrc = fs.readFileSync(path.join(kok, "web", "js", "editor.js"), "utf8");
  dene("editör: movePage ekleme seçeneği iki yolda da ensureNextPage'i atlıyor", /function movePage\(offset, \{ ekleme = true \} = \{\}\)/.test(esrc) && esrc.includes("if (ekleme) ensureNextPage(offset);") && esrc.includes("if (!yetisti && ekleme) ensureNextPage(offset);"));
}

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
{
  // Alt sayfa başka deftere taşındı: üstteki çipin bağlantısı o deftere çevrilmiş (baglantilariYonlendir).
  const ust = { id: "u", size: { w: 595, h: 842 }, objects: [
    { id: "t1", kind: "link", altSayfa: "alt", baglanti: { tur: "sayfa", defter: "nB", sayfa: "tasinan" } },
    { id: "t2", kind: "link", altSayfa: "alt", baglanti: { tur: "sayfa", defter: "nB", sayfa: "orada-yok" } },
    { id: "t3", kind: "link", altSayfa: "alt", baglanti: { tur: "sayfa", defter: "nA", sayfa: "silindi" } }] };
  const disVar = (d, s) => d === "nB" && s === "tasinan";
  dene("başka deftere taşınmış geçerli çip kopuk sayılmaz; gerçekten olmayan hedefler kopuk", M.kopukCipler(ust, [ust], { defterId: "nA", disVar }).map((o) => o.id).join() === "t2,t3");
  dene("dış defter denetimi verilmezse başka defterin çipi silinmez", M.kopukCipler(ust, [ust], { defterId: "nA" }).map((o) => o.id).join() === "t3");
}

// ---------- paketler ----------
dene("paket görseli: png/jpg/webp/gif", ["a.png", "b/C.JPG", "x.jpeg", "y.webp", "z.gif"].every(M.paketGorselMi));
dene("değil: svg, gizli, __MACOSX, klasör", !["a.svg", ".DS_Store", "__MACOSX/._a.png", "p/__MACOSX/a.png", "klasor/", "._x.png"].some(M.paketGorselMi));
dene("tür", M.gorselTuru("A.JPG") === "image/jpeg" && M.gorselTuru("a.webp") === "image/webp" && M.gorselTuru("a") === "");
dene("paket adı zip'ten", M.paketAdi("C:\\indir\\cicek_paketi-2026.zip") === "cicek paketi 2026");
const pk = M.paketleriOku([{ id: "1", ad: "A", tur: "washi", gorseller: [{ asset: "x", w: 1, h: 1 }, null, { w: 2 }] }, null, { ad: "kimliksiz" }, { id: "2", gorseller: [] }]);
dene("bozuk paket kayıtları atılır", pk.length === 2 && pk[0].gorseller.length === 1 && pk[0].tur === "washi" && pk[1].tur === "cikartma");
{
  const psrc = fs.readFileSync(path.join(kok, "web", "js", "paketler.js"), "utf8");
  dene("paket zip'i dilimli okunuyor (arrayBuffer yok), sınırlar açmadan önce", psrc.includes("zipDosyaGirdileri(f)") && psrc.includes("zipGirdiBlob(f, g") && !psrc.includes("arrayBuffer()") && /g\.boyut <= PAKET_DOSYA_EN_COK/.test(psrc) && psrc.includes("slice(0, PAKET_EN_COK - out.length)"));
  const isrc = fs.readFileSync(path.join(kok, "web", "js", "ice-aktar.js"), "utf8");
  dene("içe aktarma Durdur: yarım kalan geri sarılıp tamamlananlar yazılıyor", isrc.includes("hedef.varliklar.splice(k.varlik)") && isrc.includes("hedef.pages.length = Math.min(hedef.pages.length, k.sayfa)") && /iptal: true/.test(isrc) && !isrc.includes("\"Durduruldu: yarım kalan dosya eklenmedi.\""));
  const xsrc = fs.readFileSync(path.join(kok, "web", "js", "export.js"), "utf8");
  const olcekKod = xsrc.slice(xsrc.indexOf("export function vektorGorselOlcegi"), xsrc.indexOf("}", xsrc.indexOf("return resimli")) + 1);
  const vektorGorselOlcegi = new Function(olcekKod.replace("export ", "") + "\nreturn vektorGorselOlcegi;")();
  dene("keskin PDF Standart: resim katmanı 1 (resimli sayfada 1,5), Yüksek 2,5, En Yüksek 3", vektorGorselOlcegi({ objects: [] }, 1) === 1 && vektorGorselOlcegi({ pdf: { asset: "a" } }, 1) === 1.5 && vektorGorselOlcegi({ objects: [{ asset: "f" }] }, 1) === 1.5 && vektorGorselOlcegi({}, 2) === 2.5 && vektorGorselOlcegi({}, 3) === 3);
  dene("dışa aktarma: varsayılan PDF türü görüntü, teknik terim yok", /disaPdfTuru: "goruntu"/.test(fs.readFileSync(path.join(kok, "web", "js", "store.js"), "utf8")) && xsrc.includes('=== "vektor" ? "vektor" : "goruntu"') && !/küçük dosya\)|yol olarak|görüntü katmanını|"Vektör/.test(xsrc));
}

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

// daktilo dizme (daktiloDiziUygula): artan sayfa yalnız daktilodan başka içeriği yoksa silinir.
{
  let sayac = 0;
  const yeniId = () => "id" + (++sayac);
  const yeniSayfa = (size) => ({ id: yeniId(), paper: "ruled", templateAsset: null, pdf: null, size: { ...size }, strokes: [], objects: [], covers: [] });
  const A4 = { w: 595, h: 842 };
  const secenek = { olcu: tek, yeniSayfa, yeniId };
  const nb = { id: "nD", pages: [{ id: "bas", paper: "ruled", size: A4, strokes: [], objects: [], covers: [] }] };
  const satirlar = (k) => Array.from({ length: k }, (_, i) => "satır " + (i + 1)).join("\n");
  const d1 = M.daktiloDiziUygula(nb, "B", satirlar(dk.satir * 6), { ...secenek, sonra: "bas" });
  const bs = () => M.daktiloBelgeSayfalari(nb.pages, "B");
  dene("dizme: 6 sayfa, ilk sayfa döner", bs().length === 6 && d1.ilk === bs()[0].id && nb.pages[1].id === d1.ilk);
  dene("sayfa nesne kimliği ve iz taşıyor", bs().every((p) => { const o = M.daktiloNesnesi(p, "B"); return o && p.daktilo.nesne === o.id && p.daktilo.iz === M.daktiloIzi(o.text); }));
  const [s2, s3, s4, s5, s6] = bs().slice(1);
  s2.yorumlar = [{ id: "y", x: 1, y: 1, metin: "not" }];
  s3.sekme = { tur: 2, ad: "Yer" };
  s4.objects.push({ id: "foto", kind: "photo", asset: "a", rect: { x: 0, y: 0, w: 10, h: 10 } });
  nb.pages[0].objects.push({ id: "bag", kind: "link", rect: { x: 0, y: 0, w: 1, h: 1 }, baglanti: { tur: "sayfa", defter: "nD", sayfa: s5.id } });
  const s6Id = s6.id, s2Id = s2.id;
  const once = nb.pages.length;
  const d2 = M.daktiloDiziUygula(nb, "B", "kısa", secenek);
  dene("yeniden dizme: tek parça kaldı", bs().length === 1 && M.daktiloNesnesi(bs()[0], "B").text === "kısa");
  dene("yorumlu, yer işaretli, fotoğraflı, bağlantı hedefi sayfalar silinmedi", [s2, s3, s4, s5].every((p) => nb.pages.includes(p)) && !s2.daktilo && !s2.objects.some((o) => o.daktilo));
  dene("yalnız daktilo yazısı olan artan sayfa silindi", !nb.pages.some((p) => p.id === s6Id) && nb.pages.length === once - 1);
  dene("değişen sayfalar listelendi (Geri Al temizliği için)", d2.degisen.includes(s2Id) && d2.degisen.includes(s6Id) && d2.degisen.includes(bs()[0].id));
  dene("fotoğraf yerinde kaldı", s4.objects.some((o) => o.id === "foto"));
  // Kopya daktilo nesnesi (işaret silinmeden yapıştırılmış eski veri) ezilmez: yalnız kimliği eşleşen değişir.
  const bp = bs()[0];
  bp.objects.push({ id: "kopya", kind: "text", daktilo: true, text: "elle kopya", rect: { x: 0, y: 0, w: 1, h: 1 } });
  M.daktiloDiziUygula(nb, "B", "yeni metin", secenek);
  dene("aynı sayfadaki başka daktilo nesnesi dokunulmadan kaldı", bp.objects.find((o) => o.id === "kopya").text === "elle kopya" && M.daktiloNesnesi(bp, "B").text === "yeni metin");
  dene("elle değişiklik yok → uyarı yok", M.daktiloElleDegisti(nb.pages, "B") === false);
  M.daktiloNesnesi(bp, "B").text = "yeni metin (düzeltildi)";
  dene("kilit açılıp metin değişti → fark edilir", M.daktiloElleDegisti(nb.pages, "B") === true);
  dene("metin sayfalardan geri kurulur", M.daktiloSayfalardanMetin(nb.pages, "B") === "yeni metin (düzeltildi)");
  // Belge kaydı yok (sayfa başka deftere taşındı): metin sayfalardan, parça sırasıyla.
  const tasinan = [{ id: "t2", daktilo: { belge: "X", parca: 1, nesne: "o2" }, objects: [{ id: "o2", daktilo: true, text: "iki" }] }, { id: "t1", daktilo: { belge: "X", parca: 0, nesne: "o1" }, objects: [{ id: "o1", daktilo: true, text: "bir" }] }];
  dene("taşınan belge: sayfalardan sırayla geri kuruldu", M.daktiloSayfalardanMetin(tasinan, "X") === "bir\niki");
  const eskiSayfa = { id: "e", daktilo: { belge: "Y", parca: 0 }, objects: [{ id: "x", kind: "text", daktilo: true, text: "eski" }] };
  dene("eski dizme (nesne kimliği/iz yok): ilk daktilo nesnesi, değişti sayılmaz", M.daktiloNesnesi(eskiSayfa, "Y").id === "x" && M.daktiloElleDegisti([eskiSayfa], "Y") === false);
  dene("boşluk ölçütü: bilinmeyen dolu alan içerik sayılır", !M.daktiloSayfasiBosMu({ id: "q", paper: "plain", size: A4, strokes: [], objects: [], covers: [], kenar: { sol: 10 } }, { pages: [] }, "B")
    && M.daktiloSayfasiBosMu({ id: "q", paper: "plain", size: A4, strokes: [], objects: [], covers: [], yorumlar: [] }, { pages: [] }, "B"));
  dene("alt sayfası ya da elle kartı olan sayfa boş sayılmaz", !M.daktiloSayfasiBosMu({ id: "q", paper: "plain", size: A4, objects: [] }, { pages: [{ id: "c", ustSayfa: "q" }] }, "B")
    && !M.daktiloSayfasiBosMu({ id: "q", paper: "plain", size: A4, objects: [] }, { pages: [], kartlar: { elle: [{ id: "k", pageId: "q" }] } }, "B"));
}

// Kopyalarda daktilo işareti kalmaz (sayfa kopyası ve nesne kopyaları).
{
  const S = await yukle("sayfaislem.js");
  let k = 0;
  const kopya = S.sayfaKopyasi({ id: "p", daktilo: { belge: "B", parca: 0, nesne: "o" }, strokes: [], objects: [{ id: "o", kind: "text", daktilo: true, kilitli: true, text: "a" }], covers: [] }, () => "k" + (++k));
  dene("sayfa kopyası: sayfa ve nesne daktilo işareti silindi, yazı kaldı", !("daktilo" in kopya) && !("daktilo" in kopya.objects[0]) && kopya.objects[0].text === "a");
  const ed = fs.readFileSync(path.join(kok, "web", "js", "editor.js"), "utf8");
  const kilitSilen = ed.match(/delete c\.kilitli;[^\n]*/g) || [];
  dene("editör nesne kopyaları (3 yer) daktilo işaretini siliyor", kilitSilen.length === 3 && kilitSilen.every((s) => s.includes("delete c.daktilo")));
  const silinen = [{ id: "u", objects: [{ id: "c1", kind: "link", altSayfa: "alt", baglanti: { tur: "sayfa", defter: "n", sayfa: "x" } }, { id: "c2", kind: "link", altSayfa: "alt", baglanti: { tur: "sayfa", defter: "baska", sayfa: "x" } }] }, { id: "c", ustSayfa: "x", objects: [{ id: "c3", kind: "link", altSayfa: "ust", baglanti: { tur: "sayfa", defter: "n", sayfa: "x" } }] }];
  dene("sayfa silinince: çocuğun ustSayfa'sı ve bu defterdeki çipler kalkar, başka defterin çipi kalır", S.silinenSayfaBaglariniTemizle(silinen, "x", "n") === 2 && !("ustSayfa" in silinen[1]) && !silinen[1].objects.length && silinen[0].objects.map((o) => o.id).join() === "c2");
  dene("store.deletePage alt sayfa bağlarını temizliyor", /deletePage\(notebookId, pageId\) \{[\s\S]{0,400}silinenSayfaBaglariniTemizle\(n\.pages, pageId, n\.id\)/.test(fs.readFileSync(path.join(kok, "web", "js", "store.js"), "utf8")));
}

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
