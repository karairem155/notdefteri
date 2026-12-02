// Kütüphane kurallarının testi (web/js/kutuphane-kurallari.js): akıllı klasör eşleşmesi,
// sıralama, toplu etiketleme, son açılanlar, hızlı not adı, kısayol adresleri; ayrıca
// manifest kısayolları ve yeni dosyaların servis çalışanı listesinde olması.
// Çalıştır (repo kökünden):  node test/kutuphane-testi.mjs   — hepsi ✓ olmalı.

import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";

const kok = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const K = await import(pathToFileURL(path.join(kok, "web", "js", "kutuphane-kurallari.js")).href);

let hata = 0;
const kontrol = (ad, kosul, ek = "") => { console.log((kosul ? "✓ " : "✗ ") + ad + (ek ? "   " + ek : "")); if (!kosul) hata++; };

const GUN = 86400000;
const simdi = new Date(2026, 11, 2, 15, 0).getTime();   // 2 Ara 2026 15:00 (yerel)
const defter = (title, o = {}) => ({ id: title, title, createdAt: simdi - 10 * GUN, updatedAt: simdi - GUN, isFavourite: false, isTrashed: false, etiketler: [], ...o });

// ---- akıllı klasör ----
const okul = defter("Okul", { etiketler: ["ödev", "sınav"], updatedAt: simdi - 2 * GUN });
const ev = defter("Ev", { etiketler: ["ev"], updatedAt: simdi - 40 * GUN, isFavourite: true });
const odev = defter("Ödev", { etiketler: ["ödev"], updatedAt: simdi - 20 * GUN, createdAt: simdi - 3 * 3600000 });
const cop = defter("Çöp", { etiketler: ["ödev"], isTrashed: true });

kontrol("boş kural hiçbir deftere uymaz", !K.akilliUyar(okul, K.kuralTemizle({}), simdi));
kontrol("kuralBosMu: koşulsuz kural boş", K.kuralBosMu({ etiketler: [], tarih: null, favori: false }) && !K.kuralBosMu({ favori: true }));
const herhangi = K.kuralTemizle({ etiketler: ["ödev", "sınav"] });
kontrol("etiket (herhangi biri): ödev ya da sınav", K.akilliUyar(okul, herhangi, simdi) && K.akilliUyar(odev, herhangi, simdi) && !K.akilliUyar(ev, herhangi, simdi));
const hepsi = K.kuralTemizle({ etiketler: ["ödev", "sınav"], etiketKipi: "hepsi" });
kontrol("etiket (hepsi): yalnız ikisi birden olan", K.akilliUyar(okul, hepsi, simdi) && !K.akilliUyar(odev, hepsi, simdi));
kontrol("çöpteki defter hiçbir kurala uymaz", !K.akilliUyar(cop, herhangi, simdi));
const yedi = K.kuralTemizle({ etiketler: ["ödev"], tarih: "7" });
kontrol("tarih (son 7 gün düzenlenen) etiketle birlikte (VE)", K.akilliUyar(okul, yedi, simdi) && !K.akilliUyar(odev, yedi, simdi));
const bugunOlusan = K.kuralTemizle({ tarih: "bugun", tarihAlani: "createdAt" });
kontrol("tarih (bugün oluşturulan)", K.akilliUyar(odev, bugunOlusan, simdi) && !K.akilliUyar(okul, bugunOlusan, simdi));
kontrol("bugünün sınırı gece yarısı", K.tarihSiniri("bugun", simdi) === new Date(2026, 11, 2).getTime());
const fav = K.kuralTemizle({ favori: true });
kontrol("favori kuralı", K.akilliUyar(ev, fav, simdi) && !K.akilliUyar(okul, fav, simdi));
kontrol("favori + son 30 gün: eski favori dışarıda", !K.akilliUyar(ev, K.kuralTemizle({ favori: true, tarih: "30" }), simdi));
kontrol("kuralTemizle bilinmeyeni atar, etiketi tekilleştirir",
  JSON.stringify(K.kuralTemizle({ etiketler: ["a", "a", " "], tarih: "99", tarihAlani: "x", favori: 1, fazla: 1 })) === JSON.stringify({ etiketler: ["a"], etiketKipi: "herhangi", tarih: null, tarihAlani: "updatedAt", favori: true }));
kontrol("kural özeti", K.kuralYazisi(K.kuralTemizle({ etiketler: ["ödev", "sınav"], tarih: "7", favori: true })) === "#ödev veya #sınav · son 7 günde düzenlenen · favori", K.kuralYazisi(K.kuralTemizle({ etiketler: ["ödev", "sınav"], tarih: "7", favori: true })));
kontrol("kural özeti (hepsi, bugün oluşturulan)", K.kuralYazisi(K.kuralTemizle({ etiketler: ["a", "b"], etiketKipi: "hepsi", tarih: "bugun", tarihAlani: "createdAt" })) === "#a ve #b · bugün oluşturulan");

// ---- sıralama ----
const liste = [
  defter("zeytin", { updatedAt: 5, createdAt: 1 }),
  defter("Çanta", { updatedAt: 9, createdAt: 2 }),
  defter("ılık", { updatedAt: 1, createdAt: 9, isFavourite: true }),
  defter("Defter 10", { updatedAt: 3, createdAt: 4 }),
  defter("Defter 2", { updatedAt: 4, createdAt: 3 })
];
const adlar = (l) => l.map((n) => n.title).join(", ");
kontrol("düzenleme sırası: favori önde, sonra en yeni düzenlenen", adlar(K.defterSirala(liste, "duzenleme")) === "ılık, Çanta, zeytin, Defter 2, Defter 10", adlar(K.defterSirala(liste, "duzenleme")));
kontrol("oluşturma sırası", adlar(K.defterSirala(liste, "olusturma")) === "ılık, Defter 10, Defter 2, Çanta, zeytin", adlar(K.defterSirala(liste, "olusturma")));
kontrol("ad sırası: Türkçe harf ve sayı doğal (Defter 2 < Defter 10)", adlar(K.defterSirala(liste, "ad")) === "ılık, Çanta, Defter 2, Defter 10, zeytin", adlar(K.defterSirala(liste, "ad")));
kontrol("sıralama asıl diziyi değiştirmez", liste[0].title === "zeytin");
kontrol("klasörler: Ad'da alfabetik, öbür sıralarda kullanıcı sırası",
  K.klasorSirala(["Okul", "Ev", "İş"], "ad").join(",") === "Ev,İş,Okul" && K.klasorSirala(["Okul", "Ev"], "duzenleme").join(",") === "Okul,Ev");

// ---- toplu etiket ----
const listeler = [["a", "b"], ["a"], []];
kontrol("etiket durumu: hepsi / bazı / yok",
  K.etiketDurumu([["a"], ["a"]], "a") === "hepsi" && K.etiketDurumu(listeler, "a") === "bazi" && K.etiketDurumu(listeler, "z") === "yok" && K.etiketDurumu([], "a") === "yok");
const durumlar = { a: "yok", b: "bazi", c: "hepsi" };
kontrol("toplu etiketle: 'yok' çıkar, 'bazı' dokunulmaz, 'hepsi' eklenir",
  JSON.stringify(K.topluEtiketle(["a", "b", "x"], durumlar)) === JSON.stringify(["b", "x", "c"]) && JSON.stringify(K.topluEtiketle(undefined, durumlar)) === JSON.stringify(["c"]));
kontrol("toplu etiketle: aynı etiket iki kez eklenmez", JSON.stringify(K.topluEtiketle(["c"], durumlar)) === JSON.stringify(["c"]));

// ---- son açılanlar ----
const defterler = new Map([["1", defter("Bir")], ["2", defter("İki", { isTrashed: true })], ["3", defter("Üç")]]);
const son = K.sonAcilanDefterler([{ id: "3", zaman: 30 }, { id: "2", zaman: 50 }, { id: "9", zaman: 60 }, { id: "1", zaman: 40 }, { id: "3", zaman: 10 }, null], (id) => defterler.get(id));
kontrol("son açılanlar: çöp ve silinen atlanır, aynı defter bir kez, en yeni önce", son.map((g) => g.notebook.title).join(",") === "Bir,Üç" && son[0].zaman === 40, son.map((g) => g.notebook.title + g.zaman).join(","));
kontrol("son açılanlar: bozuk kayıt boş liste", K.sonAcilanDefterler("bozuk", () => null).length === 0);

// ---- hızlı not ve kısayollar ----
const ad = K.hizliNotAdi(new Date(2026, 11, 2, 9, 5));
kontrol("hızlı not adı: tarih ve saat", /^Hızlı not 2 Ara 09:05$/.test(ad), ad);
kontrol("adres görünümleri", K.adrestenGorunum("#/hizli-not") === "hizli-not" && K.adrestenGorunum("#/son") === "son" && K.adrestenGorunum("#/favoriler/") === "favori"
  && K.adrestenGorunum("#/") === null && K.adrestenGorunum("#/n/abc") === null && K.adrestenGorunum("") === null);

// ---- manifest, servis çalışanı, sayfa ----
const manifest = JSON.parse(fs.readFileSync(path.join(kok, "web", "manifest.webmanifest"), "utf8"));
const kisayollar = manifest.shortcuts || [];
kontrol("manifest kısayolları: Hızlı Not, Son Açılanlar, Favoriler", kisayollar.map((s) => s.url).join(" ") === "./#/hizli-not ./#/son ./#/favoriler");
kontrol("kısayol adresleri kütüphanenin tanıdığı görünümler", kisayollar.every((s) => K.adrestenGorunum(s.url.replace(/^\.\//, "")) !== null));
kontrol("kısayol simgeleri var", kisayollar.every((s) => (s.icons || []).every((i) => fs.existsSync(path.join(kok, "web", i.src)))));
const sw = fs.readFileSync(path.join(kok, "web", "sw.js"), "utf8");
kontrol("yeni dosyalar servis çalışanı listesinde", sw.includes('"./js/kutuphane-kurallari.js"') && sw.includes('"./css/kutuphane.css"'));
const html = fs.readFileSync(path.join(kok, "web", "index.html"), "utf8");
kontrol("kutuphane.css koyu.css'ten sonra yükleniyor", html.indexOf("css/kutuphane.css") > html.indexOf("css/koyu.css") && html.includes("css/kutuphane.css"));
const shell = [...sw.matchAll(/"\.\/([^"]+)"/g)].map((m) => m[1]).filter(Boolean);
const eksik = shell.filter((p) => !fs.existsSync(path.join(kok, "web", p)));
kontrol("servis çalışanı listesindeki her dosya var", eksik.length === 0, eksik.join(", "));

console.log(hata ? `\n${hata} hata` : "\nHepsi geçti");
process.exit(hata ? 1 : 0);
