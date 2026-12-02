// Bilgi kartları (web/js/tekrar.js) ve içindekiler listesinin (web/js/icindekiler.js) testi.
// Çalıştır (repo kökünden):  node test/kartlar-testi.mjs
// Hepsi ✓ olmalı.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const kok = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const src = fs.readFileSync(path.join(kok, "web", "js", "tekrar.js"), "utf8");
const T = await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));

// icindekiler.js arayüz dosyalarını içe aktarıyor (DOM): yalnız saf iki işlev kesilip yükleniyor.
const icSrc = fs.readFileSync(path.join(kok, "web", "js", "icindekiler.js"), "utf8");
const kes = (ad) => {
  const i = icSrc.indexOf("export function " + ad + "(");
  if (i < 0) throw new Error(ad + " bulunamadı");
  let d = 0;
  const j = icSrc.indexOf("{", icSrc.indexOf(")", i));
  for (let k = j; k < icSrc.length; k++) {
    if (icSrc[k] === "{") d++;
    else if (icSrc[k] === "}") { d--; if (!d) return icSrc.slice(i + 7, k + 1); }
  }
};
const IC = new Function("const BASLIK_UZUNLUK = 80;\n" + kes("yazidanBaslik") + "\n" + kes("icindekilerListesi") + "\nreturn { yazidanBaslik, icindekilerListesi };")();

let hata = 0;
const dene = (ad, kosul) => { console.log((kosul ? "✓ " : "✗ ") + ad); if (!kosul) hata++; };
const GUN = T.GUN;
const simdi = new Date(2026, 11, 2, 15, 30).getTime();   // 2 Ara 2026 15:30 yerel
const bugunBasi = new Date(2026, 11, 2).getTime();

// ---------- SM-2 ----------
let d = T.puanla(null, 4, simdi);
dene("yeni kart İyi → 1 gün, tekrar 1", d.aralik === 1 && d.tekrar === 1);
dene("vade ertesi gün gece yarısı", d.sonraki === bugunBasi + GUN);
dene("İyi'de kolaylık değişmez (2,5)", Math.abs(d.ef - 2.5) < 1e-9);
d = T.puanla(d, 4, simdi + GUN);
dene("ikinci İyi → 6 gün", d.aralik === 6 && d.tekrar === 2);
d = T.puanla(d, 4, simdi + 7 * GUN);
dene("üçüncü İyi → 6 × 2,5 = 15 gün", d.aralik === 15 && d.tekrar === 3);
const kolay = T.puanla(d, 5, simdi + 22 * GUN);
const iyi = T.puanla(d, 4, simdi + 22 * GUN);
const zor = T.puanla(d, 3, simdi + 22 * GUN);
dene("Kolay > İyi > Zor aralığı", kolay.aralik > iyi.aralik && iyi.aralik > zor.aralik);
dene("Zor aralığı yine de büyür (15'ten fazla)", zor.aralik > 15);
dene("Kolay kolaylığı artırır, Zor düşürür", kolay.ef > d.ef && zor.ef < d.ef);
const unut = T.puanla(d, 1, simdi);
dene("Tekrar: baştan öğrenilir, aralık 0", unut.tekrar === 0 && unut.aralik === 0);
dene("Tekrar: 10 dk sonra yine sorulur", unut.sonraki === simdi + 10 * T.DAKIKA);
dene("Tekrar: kolaylık 0,2 düşer", Math.abs(unut.ef - (d.ef - 0.2)) < 1e-9);
let ef = { ef: 1.35, aralik: 3, tekrar: 3, sonraki: 0 };
for (let i = 0; i < 5; i++) ef = T.puanla(ef, 3, simdi);
dene("kolaylık 1,3'ün altına inmez", ef.ef >= 1.3);
dene("yeni kart Kolay → 3 gün", T.puanla(null, 5, simdi).aralik === 3);
dene("girdi nesnesi değiştirilmez", (() => { const g = { ef: 2.5, aralik: 6, tekrar: 2, sonraki: 1 }; T.puanla(g, 4, simdi); return g.aralik === 6 && g.tekrar === 2; })());

// ---------- süre yazısı ----------
dene("süre: 10 dk", T.sureYazisi(T.puanla(null, 1, simdi), simdi) === "10 dk");
dene("süre: 1 gün", T.sureYazisi(T.puanla(null, 4, simdi), simdi) === "1 gün");
dene("süre: haftalar ve aylar", T.sureYazisi({ aralik: 21 }, simdi) === "3 hf" && T.sureYazisi({ aralik: 90 }, simdi) === "3 ay");

// ---------- deste ----------
const nb = {
  id: "nb",
  pages: [
    { id: "p1", size: { w: 595, h: 842 }, covers: [{ id: "c1", rect: { x: 100, y: 100, w: 120, h: 28 } }, { id: "c2", rect: { x: 100, y: 200, w: 80, h: 28 }, desen: "cizgili" }], objects: [] },
    { id: "p2", size: { w: 595, h: 842 }, covers: [], objects: [] },
    { id: "p3", size: { w: 595, h: 842 }, covers: [{ id: "c3", rect: { x: 10, y: 10, w: 50, h: 20 } }], objects: [] }
  ]
};
dene("eski defter (kart verisi yok): örtüler kart olur", T.desteKur(nb).length === 3 && T.desteKur(nb).every((k) => k.tur === "ortu" && !k.durum));
dene("örtü kartı kimliği sayfa + örtü", T.desteKur(nb)[0].id === "o:p1:c1" && T.desteKur(nb)[2].sayfaNo === 3);
dene("kart verisi yokken defter değişmez", !("kartlar" in nb));
nb.kartlar = {
  elle: [{ id: "e1", soru: "Başkent?", cevap: "Ankara", pageId: "p2", t: 1 }, { id: "e2", soru: "Bağsız", cevap: "x", pageId: null, t: 2 }, { id: "e3", soru: "Silinen sayfa", cevap: "y", pageId: "yok", t: 3 }],
  durum: { "o:p1:c1": { ef: 2.5, aralik: 1, tekrar: 1, sonraki: simdi - 1000 }, "o:p3:c3": { ef: 2.5, aralik: 6, tekrar: 2, sonraki: simdi + 3 * GUN }, "o:p9:yok": { ef: 2.5, aralik: 1, tekrar: 1, sonraki: 0 } },
  haric: ["o:p1:c2"]
};
const deste = T.desteKur(nb);
dene("hariç tutulan örtü destede yok", !deste.some((k) => k.id === "o:p1:c2"));
dene("sıra: sayfa sırası, elle kart kendi sayfasının arkasında, bağsızlar sonda", deste.map((k) => k.id).join(",") === "o:p1:c1,e:e1,o:p3:c3,e:e2,e:e3");
dene("sayfası silinmiş elle kart bağsız sayılır", deste.find((k) => k.id === "e:e3").pageId === null);
dene("örtüsü silinmiş kartın durumu desteye girmez", !deste.some((k) => k.id === "o:p9:yok"));
const oz = T.desteOzeti(deste, simdi);
dene("özet: toplam 5, yeni 3, vadeli 1", oz.toplam === 5 && oz.yeni === 3 && oz.vadeli === 1);
dene("özet: en yakın vade 3 gün sonra", oz.enYakin === simdi + 3 * GUN);
const sira = T.oturumSirasi(deste, simdi);
dene("oturum: önce vadesi gelen, sonra yeniler; vadesi gelmeyen yok", sira[0].id === "o:p1:c1" && sira.length === 4 && !sira.some((k) => k.id === "o:p3:c3"));
dene("oturum: yeni kart sınırı uygulanır", T.oturumSirasi(deste, simdi, 1).length === 2);
dene("vade yazısı: yarın / 3 gün sonra", T.vadeYazisi(simdi + GUN, simdi) === "Yarın" && T.vadeYazisi(simdi + 3 * GUN, simdi) === "3 gün sonra");
const hazir = { pages: [] };
T.kartVerisiHazirla(hazir);
dene("kartVerisiHazirla boş yapıyı kurar", Array.isArray(hazir.kartlar.elle) && typeof hazir.kartlar.durum === "object" && Array.isArray(hazir.kartlar.haric));

// ---------- kırpma kutusu ----------
const size = { w: 595, h: 842 };
const k1 = T.kirpmaKutusu({ x: 200, y: 300, w: 100, h: 30 }, 0, size);
dene("kırpma örtüyü içerir", k1.x <= 200 && k1.y <= 300 && k1.x + k1.w >= 300 && k1.y + k1.h >= 330);
dene("kırpma yanlara geniş (soldaki yazı görünsün)", 200 - k1.x >= 150 && k1.x + k1.w - 300 >= 150);
const k2 = T.kirpmaKutusu({ x: 5, y: 5, w: 590, h: 40 }, 0, size);
dene("kırpma sayfadan taşmaz", k2.x >= 0 && k2.y >= 0 && k2.x + k2.w <= 595 && k2.y + k2.h <= 842);
const k3 = T.kirpmaKutusu({ x: 250, y: 400, w: 200, h: 20 }, 90, size);
dene("döndürülmüş örtüde kutu dikine büyür", k3.h > 200 + 100);

// ---------- içindekiler ----------
const metin = (y, text, extra = {}) => ({ id: "t" + y, kind: "text", text, rect: { x: 40, y, w: 300, h: 40 }, ...extra });
const defter = {
  pages: [
    { id: "a", size, objects: [metin(300, "Gövde yazısı"), metin(40, "[ ] Hücre Bölünmesi\nikinci satır")] },
    { id: "b", size, baslik: "  Elle Başlık  ", objects: [metin(20, "Bu görünmemeli")], sekme: { tur: 1, ad: "Sınav" } },
    { id: "c", size, objects: [metin(500, "Aşağıda kalan yazı")] },
    { id: "d", size, objects: [metin(30, "🌸🌸")], sekme: { tur: 0 } },
    { id: "e", size, objects: [{ id: "x", kind: "postit", rect: { x: 0, y: 0, w: 10, h: 10 } }] }
  ]
};
const turler = [{ renk: "#F2649A", ad: "" }, { renk: "#F6B73C", ad: "" }];
const { basliklar, yerIsaretleri } = IC.icindekilerListesi(defter, turler);
dene("yazıdan başlık: en üstteki kutunun ilk satırı, yapılacak işareti atılır", basliklar[0] && basliklar[0].baslik === "Hücre Bölünmesi" && basliklar[0].kaynak === "yazi" && basliklar[0].no === 1);
dene("elle başlık yazıdan önce gelir, kırpılır", basliklar[1] && basliklar[1].baslik === "Elle Başlık" && basliklar[1].kaynak === "elle");
dene("sayfanın altındaki yazı ve yalnız emoji başlık sayılmaz", basliklar.length === 2);
dene("yer işaretleri: ad ve tür rengi", yerIsaretleri.length === 2 && yerIsaretleri[0].ad === "Sınav" && yerIsaretleri[0].renk === "#F6B73C" && yerIsaretleri[1].ad === "" && yerIsaretleri[1].no === 4);
dene("uzun başlık 80 harfte kesilir", IC.yazidanBaslik({ size, objects: [metin(10, "x".repeat(200))] }).length === 80);
dene("eski sayfa (objects yok) sorun çıkarmaz", IC.icindekilerListesi({ pages: [{ id: "z", size }] }, null).basliklar.length === 0);

// ---------- puanlama defteri "düzenlenmiş" saymaz; levha adres değişince kapanır ----------
// (kartlar.js / levha.js DOM'a bağlı: kaynaktan denetlenir; store.sessizYaz'ın davranışı sayfa-paketi-testi'nde.)
const kartlarSrc = fs.readFileSync(path.join(kok, "web", "js", "kartlar.js"), "utf8");
const puanGovde = kartlarSrc.slice(kartlarSrc.indexOf("const puanVer"), kartlarSrc.indexOf("const ozet = ()"));
dene("puan ilerleme yazısıyla kaydedilir (store.mutate değil)", /ilerlemeYaz\(/.test(puanGovde) && !/veriYaz\(|store\.mutate/.test(puanGovde));
dene("ilerleme yazısı store.sessizYaz kullanır", /function ilerlemeYaz[\s\S]{0,200}store\.sessizYaz\(nbId/.test(kartlarSrc));
const levhaSrc = fs.readFileSync(path.join(kok, "web", "js", "levha.js"), "utf8");
dene("levha hashchange'te kapanır ve dinleyiciyi bırakır",
  /addEventListener\("hashchange", adresDegisti\)/.test(levhaSrc) && /removeEventListener\("hashchange", adresDegisti\)/.test(levhaSrc));

console.log(hata ? `\n${hata} hata` : "\nHepsi geçti");
process.exit(hata ? 1 : 0);
