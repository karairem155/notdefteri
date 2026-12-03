// Dışa/içe aktarma paketi (P7) saf işlevleri:
//  web/js/aktar-cozum.js — Markdown/metin → bloklar, sayfalara bölme, zip okuma, Evernote .enex, MD5
//  web/js/vektor-pdf.js  — kayıt tuvali (Canvas taklidi), vektör PDF ve SVG yazıcı
// Çalıştır (repo kökünden):  node test/aktar-testi.mjs   — hepsi ✓ olmalı.

import fs from "fs";
import path from "path";
import zlib from "zlib";
import crypto from "crypto";
import { fileURLToPath, pathToFileURL } from "url";

const kok = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const A = await import(pathToFileURL(path.join(kok, "web", "js", "aktar-cozum.js")).href);
const V = await import(pathToFileURL(path.join(kok, "web", "js", "vektor-pdf.js")).href);
const Z = await import(pathToFileURL(path.join(kok, "web", "js", "zip.js")).href);

let hata = 0;
const kontrol = (ad, kosul, ek = "") => { console.log((kosul ? "✓ " : "✗ ") + ad + (ek ? "   " + ek : "")); if (!kosul) hata++; };

for (const dosya of ["aktar-cozum.js", "vektor-pdf.js"]) {
  const src = fs.readFileSync(path.join(kok, "web", "js", dosya), "utf8");
  kontrol(`${dosya} hiçbir şey içe aktarmıyor (node testi)`, !/^\s*import\s/m.test(src));
}

// ---------- Markdown ----------
const md = `---
title: ön bilgi atlanır
---
# Başlık Bir

İlk paragraf **kalın** ve *italik* ve \`kod\` içerir,
yumuşak satır sonu boşluk olur.\\
Sert satır sonu korunur.

Alt Çizgili Başlık
------------------

- madde bir
- madde iki
  devam satırı
  - iç madde
1. sıralı
2) ikinci

- [ ] yapılacak
- [x] bitti

> alıntı satırı
> ikinci satır

\`\`\`js
const a = 1;
  girintili();
\`\`\`

| Ad | Yaş |
|----|-----|
| Ali | 30 |

![kedi](resimler/kedi.png)

***

[Bağlantı](https://example.com) ve <https://ornek.org> ve [https://a.b](https://a.b).
`;
const b = A.mdBloklari(md);
const tur = (t) => b.filter((x) => x.tur === t);
kontrol("ön bilgi atlandı", !b.some((x) => (x.metin || "").includes("ön bilgi")));
kontrol("# başlık seviye 1", b[0].tur === "baslik" && b[0].seviye === 1 && b[0].metin === "Başlık Bir");
kontrol("satır içi işaretler temizlendi", tur("paragraf")[0].metin.startsWith("İlk paragraf kalın ve italik ve kod içerir, yumuşak satır sonu boşluk olur.\nSert"), JSON.stringify(tur("paragraf")[0].metin));
kontrol("alt çizgili (setext) başlık seviye 2", b.some((x) => x.tur === "baslik" && x.seviye === 2 && x.metin === "Alt Çizgili Başlık"));
const maddeler = tur("madde");
kontrol("maddeler ve devam satırı", maddeler[1].metin === "madde iki devam satırı" && maddeler[0].isaret === "•", JSON.stringify(maddeler.map((m) => m.metin)));
kontrol("iç madde girintili", maddeler[2].metin === "iç madde" && maddeler[2].girinti === 1);
kontrol("sıralı maddeler numaralı", maddeler[3].isaret === "1." && maddeler[4].isaret === "2.");
kontrol("yapılacaklar işaretli/işaretsiz", tur("yapilacak").length === 2 && !tur("yapilacak")[0].isaretli && tur("yapilacak")[1].isaretli);
kontrol("alıntı birleşti", tur("alinti")[0].metin === "alıntı satırı\nikinci satır");
kontrol("kod bloğu girintisi korunur", tur("kod")[0].metin === "const a = 1;\n  girintili();");
kontrol("tablo satırları (ayraç satırı yok)", tur("tablo")[0].metin === "Ad  ·  Yaş\nAli  ·  30");
kontrol("görsel bloğu kaynağıyla", tur("gorsel")[0].kaynak === "resimler/kedi.png");
kontrol("yatay çizgi", tur("cizgi").length === 1);
kontrol("bağlantılar: adres parantezde, aynıysa bir kez", tur("paragraf").at(-1).metin === "Bağlantı (https://example.com) ve https://ornek.org ve https://a.b.", tur("paragraf").at(-1).metin);
kontrol("düz metin paragrafları (tek satır sonu korunur)", JSON.stringify(A.metinBloklari("a\nb\n\n\nc\r\n").map((x) => x.metin)) === JSON.stringify(["a\nb", "c"]));
kontrol("varlık çözme", A.varlikCoz("&amp;&lt;&#231;&#xE7;&nbsp;") === "&<çç ");

// ---------- satırlara bölme ----------
const olc = (t, boy = 18) => [...t].length * boy * 0.5;   // sabit genişlikli yaklaşık ölçü
const uzun = "Bu cümle oldukça uzun bir paragrafın parçasıdır ve birkaç satıra sarılması gerekir.\nYeni satır.\n\nBoş satırdan sonra çokuzunbirkelimeki_tek_satira_sigmaz_bolunmeli";
const parcalar = A.satirlaraBol(uzun, 180, (t) => olc(t));
kontrol("satırlar genişliği aşmıyor", parcalar.every((p) => olc(p.t) <= 180));
kontrol("parçalar birleşince metin aynen geri gelir", A.parcalardanMetin(parcalar) === uzun);
kontrol("uzun kelime harf harf bölündü", parcalar.some((p) => p.ayrac === ""));

// ---------- sayfalama ----------
const sayfa = { w: 595, h: 842 };
const govde = Array.from({ length: 40 }, (_, i) => `Paragraf ${i + 1}: ` + "Lorem ipsum dolor sit amet, consectetur adipiscing elit. ".repeat(3 + (i % 4))).join("\n\n");
const blok2 = [{ tur: "baslik", seviye: 1, metin: "Uzun Belge" }, ...A.metinBloklari(govde), { tur: "cizgi" }, { tur: "gorsel", asset: "x1", w: 1200, h: 900 }];
const sayfalar = A.sayfalaraBol(blok2, { sayfa, olc: (t, boy) => olc(t, boy) });
kontrol("uzun belge birden çok sayfaya bölündü", sayfalar.length >= 4, `${sayfalar.length} sayfa`);
const hepsi = sayfalar.flatMap((s) => s.objects);
kontrol("her kutu sayfanın içinde (kenar boşluğuyla)", hepsi.every((o) => o.rect.x >= 48 && o.rect.y >= 48 && o.rect.x + o.rect.w <= 595 - 48 + 0.01 && o.rect.y + o.rect.h <= 842 - 48 + 1));
kontrol("bir sayfadaki kutular üst üste binmiyor", sayfalar.every((s) => s.objects.every((o, i) => i === 0 || s.objects[i - 1].rect.y + s.objects[i - 1].rect.h <= o.rect.y + 0.01)));
const metinler = hepsi.filter((o) => o.kind === "text").map((o) => o.text);
const birlesik = metinler.slice(1).join(" ");
kontrol("bölünen paragrafların metni kaybolmadı", A.metinBloklari(govde).every((p) => birlesik.replace(/\s+/g, " ").includes(p.metin.replace(/\s+/g, " ").slice(0, 60))) && birlesik.replace(/\s+/g, "").length === govde.replace(/\s+/g, "").length - 0 || birlesik.replace(/\s+/g, "") === A.metinBloklari(govde).map((p) => p.metin).join("").replace(/\s+/g, ""));
kontrol("yazı kutusu ekran alanlarıyla (yazı tipi, boy, renk, z)", hepsi.filter((o) => o.kind === "text").every((o) => o.font && o.size > 0 && o.color && o.z > 0 && o.id));
kontrol("başlık en büyük yazı", hepsi[0].size === 30 && hepsi[0].text === "Uzun Belge");
const foto = hepsi.find((o) => o.kind === "photo");
kontrol("görsel fotoğraf nesnesi, oranı korunmuş, sayfaya sığmış", foto && Math.abs((foto.rect.w - 14) / (foto.rect.h - 25) - 1200 / 900) < 0.02 && foto.rect.w <= 595 - 96);
kontrol("yatay çizgi ince çizgi olarak", sayfalar.some((s) => s.strokes.length === 1 && s.strokes[0].points.length === 2));
// Başlık sayfanın dibinde yalnız kalmaz
const dipte = A.sayfalaraBol([...A.metinBloklari(Array(26).fill("satır satır satır").join("\n\n")), { tur: "baslik", seviye: 2, metin: "Dipteki başlık" }, { tur: "paragraf", metin: "devam" }], { sayfa, olc: (t, boy) => olc(t, boy) });
const bSayfa = dipte.findIndex((s) => s.objects.some((o) => o.text === "Dipteki başlık"));
const pSayfa = dipte.findIndex((s) => s.objects.some((o) => o.text === "devam"));
kontrol("başlık altındaki paragrafla aynı sayfada", bSayfa === pSayfa && bSayfa >= 0, `${bSayfa}/${pSayfa}`);
const todo = A.sayfalaraBol(A.mdBloklari("- [ ] süt al\n- [x] ekmek"), { sayfa, olc: (t, boy) => olc(t, boy) })[0].objects;
kontrol("yapılacaklar todo kutusu (ekrandaki onay kutulu liste)", todo.length === 2 && todo.every((o) => o.todo) && todo[0].text === "[ ] süt al" && todo[1].text === "[x] ekmek");

// ---------- zip ----------
function crc32(buf) {
  if (zlib.crc32) return zlib.crc32(buf) >>> 0;
  let c, crc = 0xffffffff;
  for (const b0 of buf) { c = (crc ^ b0) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; }
  return (crc ^ 0xffffffff) >>> 0;
}
function zipYaz(girdiler) {
  const yerel = [], merkez = [];
  let ofset = 0;
  for (const g of girdiler) {
    const ad = Buffer.from(g.ad, "utf8");
    const veri = Buffer.from(g.veri);
    const sik = g.yontem === 8 ? zlib.deflateRawSync(veri) : veri;
    const crc = crc32(veri);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(g.yontem, 8);
    h.writeUInt32LE(crc, 14); h.writeUInt32LE(sik.length, 18); h.writeUInt32LE(veri.length, 22); h.writeUInt16LE(ad.length, 26);
    yerel.push(h, ad, sik);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(g.yontem, 10);
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(sik.length, 20); c.writeUInt32LE(veri.length, 24); c.writeUInt16LE(ad.length, 28); c.writeUInt32LE(ofset, 42);
    merkez.push(c, ad);
    ofset += 30 + ad.length + sik.length;
  }
  const mBoy = merkez.reduce((t, x) => t + x.length, 0);
  const e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(girdiler.length, 8); e.writeUInt16LE(girdiler.length, 10); e.writeUInt32LE(mBoy, 12); e.writeUInt32LE(ofset, 16);
  return Buffer.concat([...yerel, ...merkez, e]);
}
const buyuk = Buffer.from("Büyük metin satırı ğüşiöç\n".repeat(20000));
const zipBayt = zipYaz([
  { ad: "notlar/", veri: "", yontem: 0 },
  { ad: "notlar/ders ğüş.md", veri: "# Ders\n\nİçerik", yontem: 8 },
  { ad: "sakli.txt", veri: "düz metin", yontem: 0 },
  { ad: "buyuk.txt", veri: buyuk, yontem: 8 },
  { ad: "__MACOSX/._ders.md", veri: "x", yontem: 0 },
  { ad: "resim.png", veri: Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]), yontem: 0 }
]);
const zipBlob = new Blob([zipBayt]);
// Ortak zip.js: File/Blob yolu (dosya belleğe alınmaz) — klasörler listelenmez.
const girdiler = await Z.zipDosyaGirdileri(zipBlob);
kontrol("zip merkezi dizini: 5 dosya (klasör listelenmez)", girdiler.length === 5);
kontrol("UTF-8 dosya adı", girdiler[0].ad === "notlar/ders ğüş.md");
kontrol("macOS çatalı atlanır", Z.zipGirdisiAtlanir(girdiler[3]) && !Z.zipGirdisiAtlanir(girdiler[0]));
kontrol("deflate girdisi açılır", (await (await Z.zipGirdiBlob(zipBlob, girdiler[0])).text()) === "# Ders\n\nİçerik");
kontrol("sıkıştırılmamış girdi açılır", (await (await Z.zipGirdiBlob(zipBlob, girdiler[1])).text()) === "düz metin");
const buyukAcik = new Uint8Array(await (await Z.zipGirdiBlob(zipBlob, girdiler[2])).arrayBuffer());
kontrol("büyük deflate girdisi (520 KB) bayt bayt aynı", Buffer.compare(Buffer.from(buyukAcik), buyuk) === 0, `${girdiler[2].sikisik} → ${buyukAcik.length} bayt`);
kontrol("görsel girdisine MIME verilir", (await Z.zipGirdiBlob(zipBlob, girdiler[4], A.gorselMime(girdiler[4].ad))).type === "image/png");
// Bellek yolu (paketler.js) aynı çözücüyü kullanır: aynı girdiler, aynı içerik.
const bellekGirdi = Z.zipGirdileri(new Uint8Array(zipBayt));
kontrol("bellek yolu = dosya yolu (eşzamanlı zipGirdileri)", JSON.stringify(bellekGirdi) === JSON.stringify(girdiler));
kontrol("bellek yolu: zipAc büyük girdi", Buffer.compare(Buffer.from(await Z.zipAc(zipBayt, bellekGirdi[2])), buyuk) === 0);
// ZIP64: dizin sonu kaydı + konum belirteci, merkez girdisinde 0x0001 ek alanı.
function zip64Yap(ad, veri) {
  const adB = Buffer.from(ad, "utf8"), v = Buffer.from(veri);
  const h = Buffer.alloc(30);
  h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(45, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt32LE(crc32(v), 14);
  h.writeUInt32LE(v.length, 18); h.writeUInt32LE(v.length, 22); h.writeUInt16LE(adB.length, 26);
  const yerel = Buffer.concat([h, adB, v]);
  const ek = Buffer.alloc(4 + 24);
  ek.writeUInt16LE(1, 0); ek.writeUInt16LE(24, 2); ek.writeBigUInt64LE(BigInt(v.length), 4); ek.writeBigUInt64LE(BigInt(v.length), 12); ek.writeBigUInt64LE(0n, 20);
  const c = Buffer.alloc(46);
  c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(45, 4); c.writeUInt16LE(45, 6); c.writeUInt16LE(0x0800, 8);
  c.writeUInt32LE(crc32(v), 16); c.writeUInt32LE(0xffffffff, 20); c.writeUInt32LE(0xffffffff, 24); c.writeUInt16LE(adB.length, 28); c.writeUInt16LE(ek.length, 30); c.writeUInt32LE(0xffffffff, 42);
  const merkez = Buffer.concat([c, adB, ek]);
  const e64 = Buffer.alloc(56);
  e64.writeUInt32LE(0x06064b50, 0); e64.writeBigUInt64LE(44n, 4); e64.writeUInt16LE(45, 12); e64.writeUInt16LE(45, 14);
  e64.writeBigUInt64LE(1n, 24); e64.writeBigUInt64LE(1n, 32); e64.writeBigUInt64LE(BigInt(merkez.length), 40); e64.writeBigUInt64LE(BigInt(yerel.length), 48);
  const konum = Buffer.alloc(20);
  konum.writeUInt32LE(0x07064b50, 0); konum.writeBigUInt64LE(BigInt(yerel.length + merkez.length), 8); konum.writeUInt32LE(1, 16);
  const e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(0xffff, 8); e.writeUInt16LE(0xffff, 10); e.writeUInt32LE(0xffffffff, 12); e.writeUInt32LE(0xffffffff, 16);
  return Buffer.concat([yerel, merkez, e64, konum, e]);
}
const z64 = zip64Yap("buyuk/veri.txt", "zip64 içeriği ğ");
const g64 = await Z.zipDosyaGirdileri(new Blob([z64]));
kontrol("ZIP64 arşivi okunuyor (dosya ve bellek yolu)", g64.length === 1 && g64[0].ad === "buyuk/veri.txt" && g64[0].boyut === Buffer.byteLength("zip64 içeriği ğ") && Z.zipGirdileri(z64).length === 1);
kontrol("ZIP64 girdisi açılıyor", (await (await Z.zipGirdiBlob(new Blob([z64]), g64[0])).text()) === "zip64 içeriği ğ");
let bozuk = "";
try { await Z.zipDosyaGirdileri(new Blob([Buffer.from("zip değil, düz metin dosyası".repeat(3))])); } catch (e) { bozuk = e.message; }
kontrol("zip olmayan dosya hata verir", bozuk === "Zip dosyası okunamadı");
kontrol("dosya türleri", A.dosyaTuru("a.ZIP") === "zip" && A.dosyaTuru("b.pdf") === "pdf" && A.dosyaTuru("c.markdown") === "md" && A.dosyaTuru("d.txt") === "metin" && A.dosyaTuru("e.HEIC") === "gorsel" && A.dosyaTuru("f.enex") === "enex" && A.dosyaTuru("g.docx") === null);

// ---------- MD5 ----------
kontrol("MD5 bilinen değerler", A.md5(new Uint8Array()) === "d41d8cd98f00b204e9800998ecf8427e" && A.md5(new TextEncoder().encode("abc")) === "900150983cd24fb0d6963f7d28e17f72");
const rastgele = crypto.randomBytes(100003);
kontrol("MD5 = Node crypto (100 KB rastgele)", A.md5(new Uint8Array(rastgele)) === crypto.createHash("md5").update(rastgele).digest("hex"));

// ---------- Evernote .enex ----------
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR42mP8z8Dwn4GBgYGJgQEKAB0gAgFr3Y4zAAAAAElFTkSuQmCC", "base64");
const pngMd5 = crypto.createHash("md5").update(png).digest("hex");
const enex = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE en-export SYSTEM "http://xml.evernote.com/pub/evernote-export4.dtd">
<en-export export-date="20261201T100000Z" application="Evernote" version="10">
<note><title>Alışveriş &amp; Plan</title><created>20261130T081500Z</created><updated>20261201T090000Z</updated>
<content><![CDATA[<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!DOCTYPE en-note SYSTEM "http://xml.evernote.com/pub/enml2.dtd">
<en-note><div>Birinci satır</div><div>İkinci <b>kalın</b> satır</div><div><br/></div><div>Yeni paragraf &amp; işaret</div>
<h2>Liste</h2><ul><li>elma</li><li>armut</li></ul><ol><li>bir</li><li>iki</li></ol>
<div><en-todo checked="true"/>süt alındı</div><div><en-todo checked="false"/>ekmek</div>
<div><en-media hash="${pngMd5}" type="image/png"/></div><hr/><table><tr><td>A</td><td>B</td></tr></table></en-note>]]></content>
<resource><data encoding="base64">
${png.toString("base64").replace(/(.{20})/g, "$1\n")}
</data><mime>image/png</mime><width>2</width><height>2</height><recognition><![CDATA[<recoIndex><item/></recoIndex>]]></recognition><resource-attributes><file-name>nokta.png</file-name></resource-attributes></resource>
</note>
<note><title>İkinci not</title><content><![CDATA[<en-note><p>Tek paragraf</p><pre>  kod
  satırı</pre></en-note>]]></content></note>
</en-export>`;
// Akışı küçük parçalarla ver: </note> parça sınırına denk gelsin.
const enexBayt = new TextEncoder().encode(enex);
const parcaliAkis = new ReadableStream({ start(c) { for (let i = 0; i < enexBayt.length; i += 37) c.enqueue(enexBayt.slice(i, i + 37)); c.close(); } });
const notlar = [];
for await (const n of A.enexNotlari(parcaliAkis)) notlar.push(n);
kontrol("enex akışı 2 not verdi (37 baytlık parçalarla)", notlar.length === 2);
const n1 = A.enexNotCoz(notlar[0]);
kontrol("not başlığı varlıkları çözülmüş", n1.baslik === "Alışveriş & Plan");
kontrol("oluşturma tarihi", n1.olusturma === Date.UTC(2026, 10, 30, 8, 15, 0));
kontrol("kaynak: mime, ad, ölçü, base64", n1.kaynaklar.length === 1 && n1.kaynaklar[0].mime === "image/png" && n1.kaynaklar[0].ad === "nokta.png" && n1.kaynaklar[0].w === 2);
const kBayt = A.base64Bayt(n1.kaynaklar[0].base64);
kontrol("kaynak baytları ve MD5 en-media hash'iyle eşleşir", Buffer.compare(Buffer.from(kBayt), png) === 0 && A.md5(kBayt) === pngMd5);
const eb = A.enmlBloklari(n1.enml);
const ebTur = (t) => eb.filter((x) => x.tur === t);
kontrol("art arda div'ler tek paragrafta satır satır", eb[0].tur === "paragraf" && eb[0].metin === "Birinci satır\nİkinci kalın satır", JSON.stringify(eb[0]));
kontrol("boş div paragrafı bitirir", eb[1].tur === "paragraf" && eb[1].metin === "Yeni paragraf & işaret");
kontrol("başlık", ebTur("baslik")[0].metin === "Liste" && ebTur("baslik")[0].seviye === 2);
kontrol("madde ve sıralı liste", ebTur("madde").map((m) => m.isaret + m.metin).join("|") === "•elma|•armut|1.bir|2.iki", ebTur("madde").map((m) => m.isaret + m.metin).join("|"));
kontrol("en-todo yapılacaklar", ebTur("yapilacak").length === 2 && ebTur("yapilacak")[0].isaretli && ebTur("yapilacak")[0].metin === "süt alındı" && !ebTur("yapilacak")[1].isaretli);
kontrol("en-media görsel bloğu hash'le", ebTur("gorsel")[0] && ebTur("gorsel")[0].hash === pngMd5);
kontrol("hr ve tablo", ebTur("cizgi").length === 1 && eb.some((x) => x.tur === "paragraf" && x.metin === "A  ·  B"));
const eb2 = A.enmlBloklari(A.enexNotCoz(notlar[1]).enml);
kontrol("ikinci not: paragraf ve pre (boşluk korunur)", eb2[0].metin === "Tek paragraf" && eb2[1].tur === "kod" && eb2[1].metin === "  kod\n  satırı", JSON.stringify(eb2));

// en-crypt: kapanmamış etiket sonsuz döngüye girmemeli. Ayrı süreçte, zaman aşımıyla (döngü testi kilitlemesin).
{
  const { spawnSync } = await import("child_process");
  const kod = `const A = await import(${JSON.stringify(pathToFileURL(path.join(kok, "web", "js", "aktar-cozum.js")).href)});
const r = [
  A.enmlBloklari('<en-note><div>önce</div><en-crypt cipher="AES">gizli<div>yok</div></en-note>'),
  A.enmlBloklari('<en-note><div>bir</div><en-crypt hint="x"/><div>iki</div></en-note>'),
  A.enmlBloklari('<en-note><div>a</div><EN-CRYPT>şifre</EN-CRYPT><div>b</div></en-note>')
];
process.stdout.write(JSON.stringify(r.map((b) => b.map((x) => x.metin).join("|"))));`;
  const c = spawnSync(process.execPath, ["--input-type=module", "-e", kod], { timeout: 5000, encoding: "utf8" });
  const zamanAsimi = c.error && c.error.code === "ETIMEDOUT";
  let sonuc = null;
  try { sonuc = JSON.parse(c.stdout); } catch {}
  kontrol("kapanmamış <en-crypt> 5 sn içinde biter, içeriği atlanır", !zamanAsimi && sonuc && sonuc[0] === "önce", zamanAsimi ? "ZAMAN AŞIMI" : (c.stderr || "").slice(0, 200) + JSON.stringify(sonuc));
  kontrol("kendinden kapanan <en-crypt/> sonrasını yutmaz", sonuc && /bir/.test(sonuc[1]) && /iki/.test(sonuc[1]), JSON.stringify(sonuc));
  kontrol("büyük harfli EN-CRYPT kapanışı bulunur", sonuc && /a/.test(sonuc[2]) && /b/.test(sonuc[2]) && !/şifre/.test(sonuc[2]), JSON.stringify(sonuc));
}

// ---------- kayıt tuvali ----------
const r = new V.KayitTuvali();
r.translate(10, 20); r.scale(2, 2);
r.beginPath(); r.moveTo(0, 0); r.lineTo(5, 0); r.fillStyle = "#ff0000"; r.globalAlpha = 0.5; r.fill();
kontrol("dönüşüm yollara uygulanır", JSON.stringify(r.ops[0].segs[1]) === JSON.stringify(["L", 20, 20]));
kontrol("renk ve saydamlık", r.ops[0].renk[0] === 1 && r.ops[0].renk[1] === 0 && r.ops[0].alfa === 0.5);
const r2 = new V.KayitTuvali();
r2.beginPath(); r2.arc(100, 100, 40, 0, Math.PI * 2); r2.fill();
const yay = r2.ops[0].segs.filter((s) => s[0] === "C");
const sapma = Math.max(...yay.map((s) => Math.abs(Math.hypot(s[5] - 100, s[6] - 100) - 40)));
// Bezier orta noktası çembere yakın mı (çeyrek yay yaklaşımı ~%0,03)
const orta = yay.map((s, i) => { const p0 = i ? yay[i - 1].slice(5) : [140, 100]; const t = 0.5, u = 0.5; return [u * u * u * p0[0] + 3 * u * u * t * s[1] + 3 * u * t * t * s[3] + t * t * t * s[5], u * u * u * p0[1] + 3 * u * u * t * s[2] + 3 * u * t * t * s[4] + t * t * t * s[6]]; });
const ortaSapma = Math.max(...orta.map((p) => Math.abs(Math.hypot(p[0] - 100, p[1] - 100) - 40)));
kontrol("tam daire 4 kübik parça, çembere oturuyor", yay.length === 4 && sapma < 1e-9 && ortaSapma < 0.02, `orta sapma ${ortaSapma.toFixed(4)}`);
const r3 = new V.KayitTuvali();
r3.beginPath(); r3.arc(0, 0, 10, 0, Math.PI / 2, true); r3.stroke();
const r3son = r3.ops[0].segs.at(-1);
kontrol("saat yönü tersine yay 270° (canvas kuralı)", r3.ops[0].segs.filter((s) => s[0] === "C").length === 3 && Math.abs(r3son[5]) < 1e-9 && Math.abs(r3son[6] - 10) < 1e-9);
const r4 = new V.KayitTuvali();
r4.lineWidth = 3; r4.setLineDash([2, 4]); r4.lineCap = "round"; r4.strokeStyle = "rgba(0, 128, 255, 0.25)"; r4.scale(2, 2);
r4.beginPath(); r4.moveTo(0, 0); r4.quadraticCurveTo(10, 10, 20, 0); r4.stroke();
kontrol("çizgi kalınlığı ve kesik desen ölçekle büyür; rgba saydamlığı", r4.ops[0].cizgi.w === 6 && r4.ops[0].cizgi.dash[1] === 8 && Math.abs(r4.ops[0].alfa - 0.25) < 1e-9 && r4.ops[0].segs[1][0] === "C");
const r5 = new V.KayitTuvali();
r5.fillText("yazı", 0, 0);
r5.fillStyle = r5.createPattern({}, "repeat"); r5.fillRect(0, 0, 5, 5);
kontrol("yazı ve desen dolgu desteksiz olarak işaretlenir", r5.desteksiz === true);
const r6 = new V.KayitTuvali();
r6.save(); r6.beginPath(); r6.rect(0, 0, 10, 10); r6.clip(); r6.fillRect(0, 0, 50, 50); r6.restore(); r6.fillRect(0, 0, 1, 1);
kontrol("kırpma yalnız save/restore içinde", r6.ops[0].kirp.length === 1 && r6.ops[1].kirp.length === 0);
const r7 = new V.KayitTuvali();
r7.beginPath(); r7.roundRect(10, 10, 100, 50, 8); r7.stroke();
const xs = r7.ops[0].segs.flatMap((s) => (s[0] === "Z" ? [] : s.slice(1).filter((_, i) => i % 2 === 0)));
kontrol("roundRect kutunun içinde kalır", Math.min(...xs) >= 10 - 1e-9 && Math.max(...xs) <= 110 + 1e-9);
kontrol("renk çözücü", JSON.stringify(Object.values(V.renkCoz("#0f08"))) === JSON.stringify([0, 1, 0, 0x88 / 255]) && V.renkCoz("rgb(255 0 0 / 50%)").a === 0.5);

// ---------- vektör PDF ----------
const isle = new V.KayitTuvali();
isle.fillStyle = "#fbfaf6"; isle.fillRect(0, 0, 595, 842);
isle.canvas = {};
isle.globalAlpha = 0.42; isle.globalCompositeOperation = "multiply"; isle.strokeStyle = "#ffe600"; isle.lineWidth = 14; isle.lineCap = "butt";
isle.beginPath(); isle.moveTo(60, 100); isle.lineTo(400, 100); isle.stroke();
isle.globalAlpha = 1; isle.globalCompositeOperation = "source-over"; isle.fillStyle = "#1c1c1e";
isle.beginPath(); isle.moveTo(60, 200); isle.bezierCurveTo(100, 150, 200, 250, 300, 200); isle.lineTo(300, 210); isle.closePath(); isle.fill();
isle.drawImage({ jpeg: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), w: 2, h: 2 }, 400, 400, 100, 100);
const pdfSayfalar = [
  { w: 595, h: 842, index: 0, ops: isle.ops, links: [{ x: 50, y: 60, w: 100, h: 20, url: "https://example.com/ğ" }, { x: 50, y: 90, w: 100, h: 20, sayfa: 1 }, { x: 0, y: 0, w: 5, h: 5, sayfa: 7 }] },
  { w: 842, h: 595, index: 1, ops: [], links: [] }
];
const parts = await V.vektorPdf(pdfSayfalar, { sikistir: async () => null });
const pdf = Buffer.concat(parts.map((p) => Buffer.from(p)));
const pdfMetin = pdf.toString("latin1");
kontrol("PDF başlığı ve sonu", pdfMetin.startsWith("%PDF-1.4") && pdfMetin.trimEnd().endsWith("%%EOF"));
kontrol("sayfa sayısı 2", /\/Type \/Pages \/Kids \[[^\]]+\] \/Count 2/.test(pdfMetin));
kontrol("yol komutları (m, l, c, f, S)", / m\n/.test(pdfMetin) && / c\n/.test(pdfMetin) && /\nf\n/.test(pdfMetin) && /\nS\n/.test(pdfMetin));
kontrol("fosforlu: ExtGState /ca 0.42 ve /BM /Multiply", /\/ca 0\.42 \/CA 0\.42 \/BM \/Multiply/.test(pdfMetin));
kontrol("JPEG görsel DCTDecode", /\/Filter \/DCTDecode/.test(pdfMetin));
kontrol("web bağlantısı URI (Türkçe harf kodlanmış)", pdfMetin.includes("/URI (https://example.com/%C4%9F)"));
kontrol("sayfa bağlantısı /Dest, olmayan sayfaya bağlantı yok", (pdfMetin.match(/\/Dest \[/g) || []).length === 1);
kontrol("yatay sayfa MediaBox", pdfMetin.includes("/MediaBox [0 0 842 595]"));
// xref tablosu: her nesnenin ofseti "n 0 obj" başlangıcını gösteriyor
const xrefYer = Number(/startxref\n(\d+)/.exec(pdfMetin)[1]);
const xrefSatir = pdfMetin.slice(xrefYer).split("\n");
const adet = Number(xrefSatir[1].split(" ")[1]);
let xrefDogru = true;
for (let i = 1; i < adet; i++) {
  const [ofs, , durum] = xrefSatir[2 + i].trim().split(" ");
  if (durum === "n" && !pdfMetin.startsWith(`${i} 0 obj`, Number(ofs))) xrefDogru = false;
}
kontrol("xref ofsetleri doğru", xrefYer > 0 && xrefDogru, `${adet} nesne`);
// Sıkıştırılmış akış (Node CompressionStream) açılınca içerik aynı
const z = await V.vektorPdf(pdfSayfalar);
const zMetin = Buffer.concat(z.map((p) => Buffer.from(p))).toString("latin1");
const akisM = /\/Filter \/FlateDecode >>\nstream\n/.exec(zMetin);
let acilan = "";
if (akisM) {
  const bas = akisM.index + akisM[0].length;
  const uz = Number(/\/Length (\d+) \/Filter \/FlateDecode >>\nstream\n$/.exec(zMetin.slice(0, bas))[1]);
  acilan = zlib.inflateSync(Buffer.from(zMetin.slice(bas, bas + uz), "latin1")).toString("latin1");
}
kontrol("FlateDecode içerik akışı zlib ile açılıyor", acilan.startsWith("1 0 0 -1 0 842 cm") && acilan.includes(" c\n"));
kontrol("sıkıştırma dosyayı küçültür", z.reduce((t, p) => t + p.length, 0) < pdf.length);

// ---------- SVG ----------
const svg = await V.vektorSvg(pdfSayfalar[0], { gorselAdresi: async () => "data:image/png;base64,AAAA" });
kontrol("SVG: viewBox, yol, çarpma karışımı, bağlantı", svg.includes('viewBox="0 0 595 842"') && svg.includes("<path d=\"M60 100L400 100\"") && svg.includes("mix-blend-mode:multiply") && svg.includes('<a href="https://example.com/ğ"'));
// ---------- PDF yazı kodlama (WinAnsi + Türkçe farkları) ----------
kontrol("Türkçe harfler sekizlik kodlanıyor", V.pdfYaziKodla("ğĞşŞıİ") === "\\215\\201\\232\\212\\220\\217");
kontrol("WinAnsi harfleri (ü ö ç) ve kaçışlar", V.pdfYaziKodla("üöç (a)\\") === "\\374\\366\\347 \\(a\\)\\\\");
kontrol("emoji yazılamaz → görüntü katmanına düşer", V.pdfYaziKodla("a😀") === null && V.pdfYazilabilir("a😀") === false && V.pdfYazilabilir("İyi\ngünler") === true);
kontrol("Differences tablosu kodlarla tutarlı", /129 \/Gbreve/.test(V.PDF_FARKLAR) && /141 \/gbreve/.test(V.PDF_FARKLAR) && /144 \/dotlessi/.test(V.PDF_FARKLAR));

kontrol("SVG: fosforlu saydamlığı ve kalınlığı", /stroke="rgb\(255,230,0\)" stroke-width="14" stroke-linecap="butt"[^>]*stroke-opacity="0.42"/.test(svg));

console.log(hata ? `\n${hata} HATA` : "\nHepsi geçti.");
process.exit(hata ? 1 : 0);
