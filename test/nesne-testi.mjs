// P2 nesne/seçim/tuval paketinin testi: klavye kısayolları (kisayol.js), yakınlaştırma ön ayarları,
// cetvel ölçeği ve kırpma hesabı (olcu.js), sembol kitaplığı ve imza çizgileri (semboller.js),
// hizalama kılavuzları (hizalama.js) ve kalıcılık/kabuk kayıtları.
// Çalıştır (repo kökünden):  node test/nesne-testi.mjs
// Hepsi ✓ olmalı.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const kok = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const oku = (...p) => fs.readFileSync(path.join(kok, ...p), "utf8");
const yukle = (ad) => import("data:text/javascript;base64," + Buffer.from(oku("web", "js", ad)).toString("base64"));
const K = await yukle("kisayol.js");
const O = await yukle("olcu.js");
const S = await yukle("semboller.js");
const H = await yukle("hizalama.js");

let hata = 0;
const yakin = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
const dene = (ad, kosul) => { console.log((kosul ? "✓ " : "✗ ") + ad); if (!kosul) hata++; };
const tus = (o) => ({ key: "", code: "", metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...o });
const eylem = (o) => (K.kisayolBul(tus(o)) || {}).eylem || null;

// ---------- 12.15 klavye kısayolları ----------
dene("⌘Z geri al", eylem({ code: "KeyZ", key: "z", metaKey: true }) === "geriAl");
dene("⇧⌘Z ileri al", eylem({ code: "KeyZ", key: "Z", metaKey: true, shiftKey: true }) === "ileriAl");
dene("Ctrl+Z da geri al (klavye Ctrl gönderirse)", eylem({ code: "KeyZ", key: "z", ctrlKey: true }) === "geriAl");
dene("⌘Y ileri al", eylem({ code: "KeyY", key: "y", metaKey: true }) === "ileriAl");
dene("P kalem, ⌘P yazdır (ayrı)", eylem({ code: "KeyP", key: "p" }) === "kalem" && eylem({ code: "KeyP", key: "p", metaKey: true }) === "yazdir");
// Harf e.key ile (tuşun üstünde yazan): Türkçe F klavyede fiziksel KeyV "c" yazar → ⌘C kopyalar.
// Türkçe F (etiket → fiziksel kod): c KeyV, v KeyC, z KeyN, f KeyQ, a KeyF, e KeyD, j KeyZ, p KeyH, o KeyT, ğ KeyE, ı KeyR.
dene("F klavye: ⌘C kopyala, ⌘V yapıştır (yer değiştirmez)", eylem({ key: "c", code: "KeyV", metaKey: true }) === "kopyala" && eylem({ key: "v", code: "KeyC", metaKey: true }) === "yapistir");
dene("F klavye: ⌘Z geri al, ⇧⌘Z ileri al, ⌘F ara, ⌘A tümünü seç",
  eylem({ key: "z", code: "KeyN", metaKey: true }) === "geriAl" && eylem({ key: "Z", code: "KeyN", metaKey: true, shiftKey: true }) === "ileriAl" &&
  eylem({ key: "f", code: "KeyQ", metaKey: true }) === "ara" && eylem({ key: "a", code: "KeyF", metaKey: true }) === "tumunuSec");
dene("F klavye: fiziksel KeyZ (j) geri almaz, KeyN (z) ⌥ olmadan yeni sayfa açmaz",
  eylem({ key: "j", code: "KeyZ", metaKey: true }) === null && eylem({ key: "z", code: "KeyN", metaKey: true }) !== "yeniSayfa");
dene("F klavye tek tuş: e silgi, p kalem, o nesne (etikete göre)", eylem({ key: "e", code: "KeyD" }) === "silgi" && eylem({ key: "p", code: "KeyH" }) === "kalem" && eylem({ key: "o", code: "KeyT" }) === "nesne");
dene("F klavye: Türkçe harfler (ğ, ı, ş) kısayol değil, fiziksel tuşa düşmez", eylem({ key: "ğ", code: "KeyE" }) === null && eylem({ key: "ı", code: "KeyR" }) === null && eylem({ key: "ş", code: "KeyY" }) === null);
dene("Q klavye: ⌘C/⌘V/⌘Z ve E/L tek tuş", eylem({ key: "c", code: "KeyC", metaKey: true }) === "kopyala" && eylem({ key: "v", code: "KeyV", metaKey: true }) === "yapistir" &&
  eylem({ key: "z", code: "KeyZ", metaKey: true }) === "geriAl" && eylem({ key: "e", code: "KeyE" }) === "silgi" && eylem({ key: "l", code: "KeyL" }) === "kement");
dene("Q klavye: ı (KeyI) ve i (Quote) kısayol değil", eylem({ key: "ı", code: "KeyI" }) === null && eylem({ key: "i", code: "Quote" }) === null);
dene("⌥ harfi değiştirince fiziksel tuş: ⌥⌘N (\"˜\") yeni sayfa", eylem({ key: "˜", code: "KeyN", metaKey: true, altKey: true }) === "yeniSayfa");
dene("Latin dışı düzen (Rusça): ⌘я (KeyZ) geri al, с (KeyC) ⌘ ile kopyala", eylem({ key: "я", code: "KeyZ", metaKey: true }) === "geriAl" && eylem({ key: "с", code: "KeyC", metaKey: true }) === "kopyala");
dene("olayHarfi: e.key Latin → büyük harf; değilse code", K.olayHarfi({ key: "c", code: "KeyV" }) === "C" && K.olayHarfi({ key: "я", code: "KeyZ" }) === "Z" && K.olayHarfi({ key: "1", code: "Digit1" }) === null);
dene("⇧E araç seçmez", eylem({ code: "KeyE", key: "E", shiftKey: true }) === null);
dene("E silgi, L kement, H fosforlu, S şekil, R cetvel, T yazı",
  eylem({ code: "KeyE" }) === "silgi" && eylem({ code: "KeyL" }) === "kement" && eylem({ code: "KeyH" }) === "fosforlu" &&
  eylem({ code: "KeyS" }) === "sekil" && eylem({ code: "KeyR" }) === "cetvel" && eylem({ code: "KeyT" }) === "yazi");
dene("⌘C/⌘X/⌘V/⌘D/⌘A", eylem({ code: "KeyC", metaKey: true }) === "kopyala" && eylem({ code: "KeyX", metaKey: true }) === "kes" &&
  eylem({ code: "KeyV", metaKey: true }) === "yapistir" && eylem({ code: "KeyD", metaKey: true }) === "cogalt" && eylem({ code: "KeyA", metaKey: true }) === "tumunuSec");
dene("⌫ ve Delete seçimi siler, Esc bırakır", eylem({ key: "Backspace" }) === "sil" && eylem({ key: "Delete" }) === "sil" && eylem({ key: "Escape" }) === "birak");
dene("→ / PageDown sonraki, ← / PageUp önceki", eylem({ key: "ArrowRight" }) === "sonraki" && eylem({ key: "PageDown" }) === "sonraki" && eylem({ key: "ArrowLeft" }) === "onceki" && eylem({ key: "PageUp" }) === "onceki");
dene("⌘↑ ilk, ⌘↓ son sayfa", eylem({ key: "ArrowUp", metaKey: true }) === "ilk" && eylem({ key: "ArrowDown", metaKey: true }) === "son");
dene("⌥⌘N yeni sayfa", eylem({ code: "KeyN", metaKey: true, altKey: true }) === "yeniSayfa");
dene("⌘+ (⇧ ile de) ve ⌘= yakınlaştırır, ⌘- uzaklaştırır",
  eylem({ key: "+", metaKey: true, shiftKey: true }) === "yakinlastir" && eylem({ key: "=", metaKey: true }) === "yakinlastir" && eylem({ key: "-", metaKey: true }) === "uzaklastir");
dene("⌘0 sayfaya, ⌘1 gerçek boyut, ⌘2 genişlik", eylem({ code: "Digit0", metaKey: true }) === "sayfayaSigdir" && eylem({ code: "Digit1", metaKey: true }) === "gercekBoyut" && eylem({ code: "Digit2", metaKey: true }) === "genisligeSigdir");
dene("⌥⌘1–4 görünüm", ["gorunumTek", "gorunumCift", "gorunumKaydir", "gorunumDort"].every((v, i) => eylem({ code: "Digit" + (i + 1), metaKey: true, altKey: true }) === v));
dene("⌘/ kısayol listesi, ⌘F ara, ⌘. odak", eylem({ key: "/", metaKey: true }) === "kisayollar" && eylem({ code: "KeyF", metaKey: true }) === "ara" && eylem({ key: ".", metaKey: true }) === "odak");
dene("tanımsız tuş null", eylem({ code: "KeyQ", key: "q" }) === null && eylem({ code: "KeyQ", metaKey: true }) === null);
const liste = K.kisayolListesi();
const satirlar = liste.flatMap((g) => g.liste);
dene("pencere listesi 5 grup, yedek tuşlar gizli", liste.length === 5 && !satirlar.some((s) => s.tus === "Delete" || s.tus === "PageDown"));
dene("liste yazıları: ⇧⌘Z, ⌥⌘N, ⌘−, P", ["⇧⌘Z", "⌥⌘N", "⌘−", "P", "⌘0", "esc", "⌫"].every((t) => satirlar.some((s) => s.tus === t)));
dene("aynı tuş iki eyleme bağlı değil", (() => {
  const gor = new Map();
  for (const g of K.KISAYOL_GRUPLARI) for (const k of g.liste) {
    if (k.yalnizListe) continue;
    const anahtar = [k.harf || k.kod || k.tus, !!k.komut, !!k.shift, !!k.alt, !!k.tekTus].join("|");
    if (gor.has(anahtar) && gor.get(anahtar) !== k.eylem) return false;
    gor.set(anahtar, k.eylem);
  }
  return true;
})());
// ⌘ basılı tutma
{
  let gosterildi = 0, gizlendi = 0;
  const iz = K.komutTutmaIzleyicisi({ goster: () => gosterildi++, gizle: () => gizlendi++, sure: 30 });
  iz.keydown({ key: "Meta" });
  await new Promise((r) => setTimeout(r, 60));
  iz.keyup({ key: "Meta" });
  dene("⌘ tutulunca liste açılır, bırakınca kapanır", gosterildi === 1 && gizlendi === 1);
  iz.keydown({ key: "Meta" });
  iz.keydown({ key: "z" });
  await new Promise((r) => setTimeout(r, 60));
  iz.keyup({ key: "Meta" });
  dene("⌘Z basılınca liste açılmaz", gosterildi === 1 && gizlendi === 1);
  // Liste açıkken başka tuş: liste kapanır (editör o tuşu kısayol olarak işler; modal onu yutmasın).
  iz.keydown({ key: "Meta" });
  await new Promise((r) => setTimeout(r, 60));
  const acikti = iz.acikMi();
  iz.keydown({ key: "z" });
  dene("liste açıkken ⌘Z: liste hemen kapanır", acikti && !iz.acikMi() && gosterildi === 2 && gizlendi === 2);
  iz.keyup({ key: "Meta" });
  dene("sonra ⌘ bırakılınca ikinci kez kapatmaz", gizlendi === 2);
}

// ---------- 3.3 yakınlaştırma ----------
const A4 = { w: 595, h: 842 };
{
  const govde = { govdeW: 820, govdeH: 1000 };
  const fit = Math.min((820 - 12) / A4.w, (1000 - 12) / A4.h);
  const o = { fitScale: fit, sayfaW: A4.w, sayfaH: A4.h, ...govde };
  dene("gerçek boyut: ekran ölçeği 96/72", yakin(O.onAyarZoom("gercek", o) * fit, 96 / 72));
  dene("%200 = gerçek boyutun iki katı", yakin(O.onAyarZoom(200, o) * fit, 2 * 96 / 72));
  dene("genişliğe sığdır: sayfa eni gövdeye (8 pay)", yakin(O.onAyarZoom("genislik", o) * fit * A4.w, 820 - 8, 1e-6));
  dene("sayfaya sığdır: en ve boy sığar", O.onAyarZoom("sayfa", o) * fit * A4.h <= 1000 && O.onAyarZoom("sayfa", o) * fit * A4.w <= 820);
  dene("yüzde yazısı: 96/72 → %100", O.yuzdeYazisi(96 / 72) === "%100" && O.yuzdeYazisi(2 * 96 / 72) === "%200");
  dene("adımlar: 100'den sonra 110, önce 90; uçlarda durur", O.sonrakiYuzde(100, 1) === 110 && O.sonrakiYuzde(100, -1) === 90 && O.sonrakiYuzde(500, 1) === 500 && O.sonrakiYuzde(25, -1) === 25);
  dene("arada kalan yüzde bir sonrakine gider", O.sonrakiYuzde(103, 1) === 110 && O.sonrakiYuzde(103, -1) === 100);
}

// ---------- 2.10 cetvel ----------
dene("1 cm = 72/2,54 nokta", yakin(O.NOKTA_CM, 28.3464566929, 1e-6));
dene("cm cetvelinde mm çentiği", yakin(O.cetvelBirimi("cm").kucuk * 10, O.NOKTA_CM) && yakin(O.cetvelBirimi("inc").buyuk, 72));
dene("uzunluk yazısı: 10 cm, 7,4 cm, 6 mm, 2 inç",
  O.uzunlukYazisi(O.NOKTA_CM * 10) === "10 cm" && O.uzunlukYazisi(O.NOKTA_CM * 7.42) === "7,4 cm" && O.uzunlukYazisi(O.NOKTA_CM * 0.6) === "6 mm" && O.uzunlukYazisi(144, "inc") === "2 inç");
dene("cetvel yönündeki uzunluk (yatay)", yakin(O.cetveldekiUzunluk([[10, 5], [50, 7], [110, 6]], 0), 100));
dene("cetvel 30° döndürülmüşken", yakin(O.cetveldekiUzunluk([[0, 0], [Math.cos(Math.PI / 6) * 80, Math.sin(Math.PI / 6) * 80]], 30), 80, 1e-9));
const numaralar = O.cetvelNumaralari(560, "cm");
dene("560 noktalık cetvelde 0–19 cm numarası", numaralar.length === 20 && numaralar[19].yazi === "19" && yakin(numaralar[1].x, O.NOKTA_CM));

// ---------- 2.11 kırpma ----------
{
  const y = O.kirpYerlesimi(1000, 500, null, 200, 100);
  dene("kırpmasız: cover (oran aynı → tam sığar)", yakin(y.x, 0) && yakin(y.y, 0) && yakin(y.w, 200) && yakin(y.h, 100));
  const k = { x: 0.5, y: 0, w: 0.5, h: 1 };   // sağ yarı (500×500)
  const y2 = O.kirpYerlesimi(1000, 500, k, 100, 100);
  dene("sağ yarı kare kutuda: görselin solu kutunun dışında", yakin(y2.w, 200) && yakin(y2.h, 100) && yakin(y2.x, -100) && yakin(y2.y, 0));
  dene("kırpma düzeltme: bütün görsel → null", O.kirpDuzelt({ x: 0, y: 0, w: 1, h: 1 }) === null);
  const d = O.kirpDuzelt({ x: 0.9, y: -0.2, w: 0.3, h: 0.01 });
  dene("kırpma düzeltme: sınırların içine, en az %4", d && yakin(d.x + d.w, 1) && d.y === 0 && d.h >= 0.04);
}

// ---------- 2.12 sembol kitaplığı ----------
const tumu = S.SEMBOL_KATEGORILERI.flatMap((k) => k.semboller);
dene("4 kategori: oklar, akış şeması, matematik, bilim", S.SEMBOL_KATEGORILERI.map((k) => k.id).join() === "oklar,akis,matematik,bilim");
dene("en az 35 sembol, kimlikler eşsiz", tumu.length >= 35 && new Set(tumu.map((s) => s.id)).size === tumu.length);
dene("bütün noktalar sonlu ve kutunun içinde (±3)", tumu.every((s) => s.cizgiler.every((c) => c.length >= 2 && c.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y) && x >= -3 && y >= -3 && x <= s.w + 3 && y <= s.h + 3))));
dene("akış şeması kutuları kapalı (ilk nokta = son nokta)", ["surec", "karar", "giris-cikis", "hazirlik", "basla-bitir"].every((id) => { const c = S.sembolBul(id).cizgiler[0]; const a = c[0], b = c[c.length - 1]; return Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01; }));
{
  let n = 0;
  const sm = S.sembolBul("karar");
  const kutu = S.sembolKutusu(sm, { x: 300, y: 400 }, 150);
  dene("sembol kutusu: merkezde, büyük kenar 150, oran korunur", yakin(kutu.x + kutu.w / 2, 300) && yakin(kutu.y + kutu.h / 2, 400) && yakin(Math.max(kutu.w, kutu.h), 150) && yakin(kutu.w / kutu.h, sm.w / sm.h));
  const c = S.sembolCizgileri(sm, kutu, { color: "#123456", width: 2.5, alpha: 1 }, () => "s" + ++n);
  dene("sembol çizgisi şekil diliyle: pen, basınçsız, sekil, renk/kalınlık", c.length === 1 && c[0].tool === "pen" && c[0].pressure === false && c[0].sekil === true && c[0].color === "#123456" && c[0].width === 2.5 && !("alpha" in c[0]));
  const p = c[0].points;
  dene("köşeler sık noktalı (3 noktadan uzun kenar yok)", p.every((q, i) => i === 0 || Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) <= 3.01) && p.every((q) => q.length === 3));
  dene("noktalar kutunun içinde", p.every(([x, y]) => x >= kutu.x - 0.2 && x <= kutu.x + kutu.w + 0.2 && y >= kutu.y - 0.2 && y <= kutu.y + kutu.h + 0.2));
  const coklu = S.sembolCizgileri(S.sembolBul("atom"), kutu, { color: "#000", width: 2 }, () => "a" + ++n);
  dene("çok parçalı sembol ayrı çizgiler, eşsiz kimlik", coklu.length === 4 && new Set(coklu.map((x) => x.id)).size === 4);
  const svg = S.sembolSvgYolu(S.sembolBul("ok"));
  dene("panel küçük resmi SVG yolu", /^M[\d. ]+L/.test(svg) && (svg.match(/M/g) || []).length === 2);
}

// ---------- 4.9 imza ----------
{
  const ham = [
    { color: "#1F3A93", width: 2.6, points: [[100, 50, 0.3], [140, 80, 0.8], [180, 60, 0.5]] },
    { color: "#1F3A93", width: 2.6, points: [[150, 40, 0.5], [151, 41, 0.5]] },
    { color: "#000", width: 2, points: [[5, 5, 0.5]] }   // tek nokta: atılır
  ];
  const imza = S.imzaNormalle(ham);
  dene("imza normal: sol üst sıfıra çekilir, pay kalınlığın yarısı", imza && imza.cizgiler.length === 2 && yakin(imza.w, 80 + 2.6) && yakin(imza.h, 40 + 2.6) && Math.min(...imza.cizgiler.flatMap((c) => c.points.map((q) => q[0]))) === 1.3);
  dene("boş imza null", S.imzaNormalle([]) === null && S.imzaNormalle([{ points: [[1, 1, 0.5]] }]) === null);
  let n = 0;
  const kutu = { x: 200, y: 300, w: 200, h: 200 * imza.h / imza.w };
  const c = S.imzaCizgileri(imza, kutu, () => "i" + ++n);
  const k = 200 / imza.w;
  dene("imza sayfa çizgileri: kutuya sığar, basınç korunur, kalınlık ölçekle", c.length === 2 && c[0].pressure === true && c[0].points[1][2] === 0.8 && yakin(c[0].width, Math.round(2.6 * k * 100) / 100, 1e-9)
    && c.every((s) => s.points.every(([x, y]) => x >= kutu.x - 0.1 && x <= kutu.x + kutu.w + 0.1 && y >= kutu.y - 0.1 && y <= kutu.y + kutu.h + 0.1)));
  dene("ayarlarda saklanabilir (JSON gidip gelir)", JSON.stringify(JSON.parse(JSON.stringify(imza))) === JSON.stringify(imza));
}

// ---------- 2.3 hizalama ----------
{
  const sayfa = { w: 600, h: 800 };
  const diger = [{ x: 100, y: 100, w: 100, h: 50 }];
  const r1 = H.hizala({ x: 104, y: 300, w: 80, h: 40 }, diger, sayfa, { esik: 6 });
  dene("sol kenar öbür nesnenin sol kenarına yapışır", r1.x === 100 && r1.cizgiler.some((c) => c.yon === "dikey" && c.konum === 100));
  dene("kılavuz iki nesneyi kapsar (100 → 340)", r1.cizgiler.find((c) => c.yon === "dikey").bas === 100 && r1.cizgiler.find((c) => c.yon === "dikey").son === 340);
  const r2 = H.hizala({ x: 258, y: 500, w: 80, h: 40 }, [], sayfa, { esik: 6 });
  dene("sayfanın ortasına yapışır, kılavuz sayfa boyu", r2.x === 260 && r2.cizgiler[0].bas === 0 && r2.cizgiler[0].son === 800);
  const r3 = H.hizala({ x: 250, y: 500, w: 80, h: 40 }, [], sayfa, { esik: 6 });
  dene("eşik dışında yapışmaz", r3.x === 250 && r3.cizgiler.length === 0);
  const sira = [{ x: 0, y: 200, w: 100, h: 60 }, { x: 400, y: 200, w: 100, h: 60 }];
  const r4 = H.hizala({ x: 206, y: 205, w: 80, h: 40 }, sira, sayfa, { esik: 6 });
  dene("iki komşu arasında eşit aralık (x = 210)", r4.x === 210 && r4.araliklar.length === 2 && yakin(r4.araliklar[0].son - r4.araliklar[0].bas, r4.araliklar[1].son - r4.araliklar[1].bas));
  const r5 = H.hizala({ x: 47, y: 71, w: 30, h: 30 }, [], sayfa, { esik: 4, izgara: 24 });
  dene("ızgaraya yapışma (48, 72)", r5.x === 48 && r5.y === 72);
  const r6 = H.hizala({ x: 297, y: 10, w: 10, h: 10 }, [], sayfa, { esik: 4, izgara: 24 });
  dene("kılavuz ızgaradan önce gelir (orta 300 → x 295)", r6.x === 295);
  const r7 = H.hizala({ x: 101, y: 103, w: 100, h: 50 }, diger, sayfa, { esik: 6 });
  dene("iki eksende birden yapışır", r7.x === 100 && r7.y === 100 && r7.cizgiler.length === 2);
}

// ---------- kalıcılık ve kabuk ----------
const store = oku("web", "js", "store.js");
const varsayilan = store.slice(store.indexOf("const DEFAULT_SETTINGS"), store.indexOf("export function uid"));
dene("yeni ayarlar DEFAULT_SETTINGS'te (load() okusun)", ["dortSayfa:", "cetvelBirim:", "nesneHizala:", "imzalar:"].every((k) => varsayilan.includes(k)));
const sw = oku("web", "sw.js");
dene("yeni dosyalar sw.js SHELL'de", ["./css/nesne.css", "./js/kisayol.js", "./js/olcu.js", "./js/semboller.js", "./js/hizalama.js", "./js/imza.js", "./js/gorsel.js"].every((f) => sw.includes(`"${f}"`)));
dene("nesne.css index.html'de", oku("web", "index.html").includes('href="./css/nesne.css"'));
const editor = oku("web", "js", "editor.js");
dene("editör kısayolları kisayol.js'ten çözüyor", editor.includes("kisayolBul(e)") && editor.includes('removeEventListener("keyup", onKeyUp)'));
dene("kırpma ve saydamlık Geri Al adımı atıyor", /async function gorseliKirp[\s\S]{0,2000}nesneAdimi\(page\.id\)/.test(editor) && /function gorselSaydamligi[\s\S]{0,1200}nesneAdimi\(page\.id\)/.test(editor));
dene("sayfalar arası taşımada iki sayfanın adımı eşleniyor (tek Geri Al)", editor.includes("esAdimlar.set(kaynakAdim") && editor.includes("esAdimlar.set(hedefAdim") && /function geriIleri[\s\S]{0,1500}esAdimlar\.get\(ust\)/.test(editor));
dene("dikey kaydırmada ⌘± adımı genişliğe yapışmıyor", editor.includes("yapistir && Math.abs(zoom - 1) < 0.03") && editor.includes('null, tur === "genislik")'));
dene("cetvel ölçüsü kalem ucunu da sayıyor (yumuşatma gecikmesi)", /function cetvelOlcusunuBagla[\s\S]{0,1800}stack\.addEventListener\("pointerup"/.test(editor));
const pr = oku("web", "js", "pagerender.js");
dene("dışa aktarma kırpma ve saydamlığı çiziyor", pr.includes("gorselCiz(c, url, -gw / 2, -gh / 2, gw, gh, object.kirp)") && pr.includes("object.saydamlik"));
dene("saydamlık tek katmanda: nesne başına bir globalAlpha (çizim başına değil)", pr.includes("const katman = saydamKatman(ctx, object, dx, scale, w, h)") && pr.includes("if (katman) katmaniBirlestir(ctx, katman)") && !/globalAlpha = Math\.max\(0\.05, object\.saydamlik\)/.test(pr));

// ---------- 2.16 sayfalar arası taşıma: eşli Geri Al ----------
{
  const a = {}, b = {}, c = {};
  dene("eş en üstte → birlikte", H.esliGeriKarari([c, a], a) === "birlikte");
  dene("eş daha derinde → bekle (hiçbir şey alınmaz)", H.esliGeriKarari([a, c], a) === "bekle");
  dene("eş yok / yığın yok → kayıp", H.esliGeriKarari([c], a) === "kayip" && H.esliGeriKarari(null, a) === "kayip" && H.esliGeriKarari([], a) === "kayip");
  const foto = { id: "f1", kind: "photo", asset: "v1", rect: { x: 10, y: 10, w: 100, h: 100 } };
  const tasima = { nesneler: [{ nesne: foto, hedefId: "f1" }] };
  const hedef = H.tekTarafliDuzeltme([{ id: "x" }, { ...foto, rect: { x: 300, y: 5, w: 100, h: 100 } }], tasima, true);
  dene("kaynak geri aldı: hedefteki kopya kalkar (iki sayfada aynı kimlik olmaz)", hedef.length === 1 && hedef[0].id === "x");
  const kaynak = H.tekTarafliDuzeltme([{ id: "y" }], tasima, false);
  dene("hedef geri aldı: nesne kaynağa asıl hâliyle döner (varlık kaybolmaz)", kaynak.length === 2 && kaynak[1].id === "f1" && kaynak[1].asset === "v1" && kaynak[1].rect.x === 10 && kaynak[1] !== foto);
  dene("zaten varsa ikinci kez eklenmez", H.tekTarafliDuzeltme([foto], tasima, false).length === 1);
}
dene("geriIleri eşi derindeyse uyarır, tuvalsiz sayfayı yığından geri alır", /function geriIleri[\s\S]{0,3000}karar === "bekle"[\s\S]{0,400}toast\(/.test(editor) && /function yiginGeriIleri[\s\S]{0,900}anligiYukle\(p, anlik\)/.test(editor));
dene("gruplu nesne sayfalar arası bütün olarak taşınır (grup silinmez)", /function nesneyiBaskaSayfayaBirak[\s\S]{0,2500}o\.grup === tutulan\.grup/.test(editor) && !/function nesneyiBaskaSayfayaBirak[\s\S]{0,2500}delete kopya\.grup/.test(editor));
dene("dört sayfada eksik dörtlüde ileri sayfa eklemez", /function ensureNextPage[\s\S]{0,900}dortSol\(\) \+ 4 > list\.length\) return;/.test(editor));
dene("otomatik tekrar: durum değiştiren kısayollar tekrarlanmaz", editor.includes("k && e.repeat && !TEKRARLI.has(k.eylem)") && !/TEKRARLI = new Set\([^)]*yeniSayfa/.test(editor));
dene("sunum / levha açıkken değiştiricisiz tuşlar editöre gitmez", editor.includes('screen.classList.contains("sunum") || document.querySelector(".mdl-perde:not(.cikis)")'));
dene("dört sayfada tuval bütçesi dörde bölünür", editor.includes("butceBolen: () => (dortModu() ? 4 : 1)") && oku("web", "js", "ink.js").includes("PIXEL_BUDGET / bolen"));
const imzaJs = oku("web", "js", "imza.js");
dene("imza: kalem görüldükten sonra parmak/avuç yok sayılır", imzaJs.includes('kalemGoruldu && e.pointerType === "touch"'));
const gorselJs = oku("web", "js", "gorsel.js");
dene("kırp: görsel yüklenmeden Uygula kapalı", gorselJs.includes("disabled: true") && /addEventListener\("load"[\s\S]{0,300}uygulaDugmesi\.disabled = false/.test(gorselJs));
dene("yakınlaştırma rozeti backdrop-filter'sız", !/\.zoom-rozet \{[^}]*backdrop-filter/.test(oku("web", "css", "nesne.css")));

console.log(hata ? `\n${hata} hata` : "\nHepsi geçti");
process.exit(hata ? 1 : 0);
