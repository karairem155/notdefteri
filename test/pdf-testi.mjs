// PDF paketinin saf işlevleri (web/js/pdfbag.js): bağlantı bulma, PDF sayfası → defter sayfası,
// adlı eylemler, seçimden satır birleştirme, Vurgula / Altını Çiz / Üstünü Çiz çizgileri, form kutuları.
// Çalıştır (repo kökünden):  node test/pdf-testi.mjs
// Hepsi ✓ olmalı.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const kok = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const src = fs.readFileSync(path.join(kok, "web", "js", "pdfbag.js"), "utf8");
const B = await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));

let hata = 0;
const yakin = (a, b, e = 0.11) => Math.abs(a - b) <= e;
const dene = (ad, kosul) => { console.log((kosul ? "✓ " : "✗ ") + ad); if (!kosul) hata++; };

// pdfbag.js içe aktarma yapmamalı (node testi ve editörden ctx ile bağımlılık).
dene("pdfbag.js hiçbir şey içe aktarmıyor", !/^\s*import\s/m.test(src));

// ---------- baglantiBul ----------
const baglar = [
  { x: 0, y: 0, w: 595, h: 842, url: "https://tum-sayfa.example" },   // bütün sayfayı kaplayan bağlantı
  { x: 60, y: 120, w: 120, h: 22, pdfSayfa: 1 },
  { x: 200, y: 120, w: 120, h: 22, pdfSayfa: 2 }
];
dene("içindeki bağlantı bulunur", B.baglantiBul(baglar, 100, 130).pdfSayfa === 1);
dene("iç içe bağlantıda en küçüğü seçilir", B.baglantiBul(baglar, 250, 130).pdfSayfa === 2);
dene("bağlantı dışında büyük olan döner", B.baglantiBul(baglar, 400, 600).url === "https://tum-sayfa.example");
dene("hiç bağlantı yoksa null", B.baglantiBul(baglar.slice(1), 400, 600) === null);
dene("kenar toleransı (pay) işe yarar", B.baglantiBul(baglar.slice(1), 58, 130, 3) && !B.baglantiBul(baglar.slice(1), 58, 130, 0));
dene("boş liste güvenli", B.baglantiBul(null, 1, 1) === null);

// ---------- hedefSayfa ----------
const sayfalar = [
  { id: "a0", pdf: { asset: "A", index: 0 } },
  { id: "not", pdf: null },
  { id: "a1", pdf: { asset: "A", index: 1 } },
  { id: "b1", pdf: { asset: "B", index: 1 } },
  { id: "a1-ikinci", pdf: { asset: "A", index: 1 } }
];
dene("PDF sayfa sırası → aynı PDF'in defter sayfası", B.hedefSayfa(sayfalar, "A", 1, 0) === "a1");
dene("başka PDF'in aynı sıradaki sayfası seçilmez", B.hedefSayfa(sayfalar, "B", 1, 0) === "b1" && B.hedefSayfa(sayfalar, "A", 1, 0) !== "b1");
dene("PDF iki kez eklendiyse şimdikine en yakını", B.hedefSayfa(sayfalar, "A", 1, 4) === "a1-ikinci");
dene("silinmiş PDF sayfası: null", B.hedefSayfa(sayfalar, "A", 7, 0) === null);

// ---------- eylemSirasi ----------
dene("NextPage", B.eylemSirasi("NextPage", 2, 5) === 3);
dene("PrevPage", B.eylemSirasi("PrevPage", 2, 5) === 1);
dene("FirstPage / LastPage", B.eylemSirasi("FirstPage", 2, 5) === 0 && B.eylemSirasi("LastPage", 2, 5) === 4);
dene("sınır dışında null (ilk sayfada PrevPage)", B.eylemSirasi("PrevPage", 0, 5) === null && B.eylemSirasi("NextPage", 4, 5) === null);
dene("bilinmeyen eylem null", B.eylemSirasi("Print", 1, 5) === null);

// ---------- satirlaraBirlestir ----------
const parca = (x0, x1, taban, h = 13) => ({ x0, x1, y: taban - h * 0.8, h, taban });
const satirlar = B.satirlaraBirlestir([parca(150, 200, 202), parca(60, 148, 202), parca(60, 300, 222), parca(60, 90, 202.6)]);
dene("aynı taban çizgisindeki parçalar tek satır", satirlar.length === 2);
dene("birleşen satırın uçları", yakin(satirlar[0].x0, 60) && yakin(satirlar[0].x1, 200));
dene("satırlar yukarıdan aşağı sıralı", satirlar[0].taban < satirlar[1].taban);
dene("aynı satırda uzak sütun ayrı kalır (iki sütunlu PDF)", B.satirlaraBirlestir([parca(60, 250, 202), parca(320, 520, 202)]).length === 2);
dene("boş genişlikli parça atılır", B.satirlaraBirlestir([parca(60, 60.2, 202)]).length === 0);

// ---------- isaretCizgileri ----------
let n = 0;
const uid = () => "c" + (++n);
const s1 = { x0: 60, x1: 119.2, y: 191.6, h: 13, taban: 202 };
const [vurgu] = B.isaretCizgileri([s1], "vurgu", "#FFD60A", uid);
dene("vurgu fosforlu kalemle", vurgu.tool === "highlighter" && vurgu.color === "#FFD60A" && vurgu.pressure === false);
// ink.js fosforluyu width × 2.4 kalınlıkta çiziyor: bant yazının kutusunu (y .. y+h) kaplamalı.
dene("vurgu bandı satırın ortasında", yakin(vurgu.points[0][1], 191.6 + 6.5));
dene("vurgu bandının kalınlığı satır yüksekliği kadar", Math.abs(vurgu.width * 2.4 - 13) < 0.8);
dene("vurgu tam seçilen genişlikte, düz", vurgu.points[0][0] === 60 && vurgu.points[1][0] === 119.2 && vurgu.points[0][1] === vurgu.points[1][1]);
const [alti] = B.isaretCizgileri([s1], "alti", "#7CE35A", uid);
dene("altı çizgisi kalemle, taban çizgisinin hemen altında", alti.tool === "pen" && alti.points[0][1] > 202 && alti.points[0][1] < 202 + 2.5);
dene("altı çizgisi koyulaştırılmış renkte", alti.color === B.koyulastir("#7CE35A") && alti.color !== "#7CE35A");
const [ustu] = B.isaretCizgileri([s1], "ustu", "#FF7EB6", uid);
dene("üstü çizgisi x yüksekliğinin ortasında", ustu.points[0][1] < 202 && ustu.points[0][1] > 202 - 13 * 0.4);
dene("çizgi kalınlığı 1–3", alti.width >= 1 && alti.width <= 3 && B.isaretCizgileri([{ ...s1, h: 80, y: 130 }], "alti", "#000000", uid)[0].width === 3);
dene("her çizginin kimliği ayrı", new Set([vurgu.id, alti.id, ustu.id]).size === 3);
dene("çok satırlı seçim: satır başına bir çizgi", B.isaretCizgileri(satirlar, "vurgu", "#FFD60A", uid).length === 2);

// ---------- koyulastir ----------
dene("koyulaştır: sarı", B.koyulastir("#FFD60A", 0.3) === "#B39607");
dene("koyulaştır: geçersiz renk varsayılan", B.koyulastir("kirmizi") === "#1C1C1E");

// ---------- form kutuları ----------
const alan = { x: 100, y: 126, w: 200, h: 24 };
const fy = B.formYaziKutusu(alan);
dene("form yazısı alanın ortasında", yakin(fy.rect.y + fy.rect.h / 2, alan.y + alan.h / 2, 0.2));
dene("form yazısı alana sığar (boy ≤ alan yüksekliği)", fy.size * 1.25 <= alan.h + 0.5 && fy.size >= 8);
dene("form yazısı alanın solundan başlar", fy.rect.x + 8 >= alan.x && fy.rect.x + 8 <= alan.x + 6);
const cok = B.formYaziKutusu({ x: 50, y: 300, w: 300, h: 120 }, true);
dene("çok satırlı alan üstten başlar, küçük yazı", cok.rect.y === 294 && cok.size <= 16);
const ik = B.formIsaretKutusu({ x: 110, y: 180, w: 16, h: 16 });
dene("onay işareti kutunun ortasında", yakin(ik.rect.y + ik.rect.h / 2, 188, 0.2) && ik.size > 8 && ik.size <= 16);

// ---------- form alanı kimliği ve önceden doldurulmuş değerler ----------
const metinA = { ad: "Ad", nid: "12R", tur: "metin" }, metinB = { ad: "Ad", nid: "14R", tur: "metin" };
dene("aynı adlı iki metin alanının kimliği ayrı", B.formAlanKimligi(metinA) !== B.formAlanKimligi(metinB));
dene("radyo düğmeleri adıyla gruplanır", B.formAlanKimligi({ ad: "Cins", nid: "20R", radyo: true }) === "Cins" && B.formAlanKimligi({ ad: "Cins", nid: "21R", radyo: true }) === "Cins");
dene("PDF kimliği yoksa ad", B.formAlanKimligi({ ad: "Not" }) === "Not");
dene("işaretli onay kutusu ✓", B.formIlkMetni({ tur: "kutu", deger: "Yes", disa: "Yes" }) === "✓");
dene("kapalı onay kutusu boş", B.formIlkMetni({ tur: "kutu", deger: "Off", disa: "Yes" }) === "" && B.formIlkMetni({ tur: "kutu", deger: "", disa: "Yes" }) === "");
dene("başka değerdeki onay kutusu (aynı adlı kardeş) boş", B.formIlkMetni({ tur: "kutu", deger: "Iki", disa: "Bir" }) === "");
dene("seçili radyo ●, öteki boş", B.formIlkMetni({ tur: "kutu", radyo: true, deger: "B", disa: "B" }) === "●" && B.formIlkMetni({ tur: "kutu", radyo: true, deger: "B", disa: "A" }) === "");
dene("dolu metin alanı değerini verir", B.formIlkMetni({ tur: "metin", deger: "Ayşe Yılmaz" }) === "Ayşe Yılmaz" && B.formIlkMetni({ tur: "metin", deger: "" }) === "");
dene("seçim listesi dışa değeri görünen ada çevirir", B.formIlkMetni({ tur: "secim", deger: "tr", secenekler: ["Türkiye", "Almanya"], secenekDegerleri: ["tr", "de"] }) === "Türkiye");
dene("çoklu seçim virgülle", B.formIlkMetni({ tur: "liste", deger: ["tr", "de"], secenekler: ["Türkiye", "Almanya"], secenekDegerleri: ["tr", "de"] }) === "Türkiye, Almanya");

// ---------- bağlantı dokunuşu (sahte pencere ile) ----------
// Tarayıcı sırası: window yakalama → yığın yakalama. Dinleyici sayısı izlenir (sızıntı).
{
  const dinleyiciler = new Map();
  const sahte = new EventTarget();
  const ekle = sahte.addEventListener.bind(sahte), cikar = sahte.removeEventListener.bind(sahte);
  globalThis.window = sahte;
  // Gerçek kayıtlar: tür → dinleyici kümesi (hiç eklenmemiş dinleyiciyi çıkarmak sayıyı bozmasın).
  const kume = (tur) => dinleyiciler.get(tur) || dinleyiciler.set(tur, new Set()).get(tur);
  sahte.addEventListener = (tur, fn, c) => { kume(tur).add(fn); ekle(tur, fn, c); };
  sahte.removeEventListener = (tur, fn, c) => { kume(tur).delete(fn); cikar(tur, fn, c); };
  const sayi = (tur) => kume(tur).size;
  globalThis.document = { createElement: () => ({ style: {}, remove() {} }) };
  const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
  const olay = (tur, o) => Object.assign(new Event(tur), { pointerType: "touch", isPrimary: true, button: 0, clientX: 100, clientY: 130 }, o);
  const kur = (ek = {}) => {
    const stack = new EventTarget();
    stack.append = () => {}; stack.isConnected = true;
    const acilan = [];
    let izinVar = true;
    B.pdfBaglantilariniBagla(stack, { notlar: async () => ({ baglar: [{ x: 60, y: 120, w: 120, h: 22, pdfSayfa: 1 }] }), izin: () => izinVar,
      noktasi: (e) => ({ x: e.clientX, y: e.clientY }), git: (b) => acilan.push(b), ...ek });
    const bas = (o) => { const e = olay("pointerdown", o); sahte.dispatchEvent(e); stack.dispatchEvent(e); return e; };
    const kay = (o) => sahte.dispatchEvent(olay("pointermove", o));
    const kalk = (o) => sahte.dispatchEvent(olay("pointerup", o));
    return { acilan, bas, kay, kalk, izin: (v) => { izinVar = v; } };
  };
  let t = kur();
  await bekle(0);
  t.bas({ pointerId: 1 }); t.kalk({ pointerId: 1 });
  dene("dokunuş bağlantıyı açar", t.acilan.length === 1 && t.acilan[0].pdfSayfa === 1);
  await bekle(5);
  dene("dokunuş inişten hemen sonra bitince 'ikinci' dinleyicisi sızmıyor", sayi("pointerdown") === 0 && sayi("pointerup") === 0 && sayi("pointermove") === 0);
  t.bas({ pointerId: 2 }); t.kay({ pointerId: 2, clientX: 112 }); t.kalk({ pointerId: 2, clientX: 100 });
  dene("10 px'ten çok kayan parmak açmaz", t.acilan.length === 1);
  t = kur({ yol: () => 6 }); await bekle(0);
  t.bas({ pointerId: 3 }); t.kay({ pointerId: 3, clientY: 137 }); t.kalk({ pointerId: 3, clientY: 130 });
  dene("kaydırma kipi eşiği (6 px) ile kayan parmak açmaz", t.acilan.length === 0);
  t.bas({ pointerId: 4, isPrimary: false }); t.kalk({ pointerId: 4 });
  dene("başka parmak basılıyken inen parmak (avuç) açmaz", t.acilan.length === 0);
  t.izin(false); t.bas({ pointerId: 5 }); t.izin(true); t.kalk({ pointerId: 5 });
  dene("inişte izin yoksa (kalem basılı) kalkınca da açmaz", t.acilan.length === 0);
  t.bas({ pointerId: 6 }); t.izin(false); t.kalk({ pointerId: 6 }); t.izin(true);
  dene("kalkışta izin yoksa açmaz", t.acilan.length === 0);
  t = kur({ ertele: () => 120 }); await bekle(0);
  t.bas({ pointerId: 7 }); t.kalk({ pointerId: 7 });
  dene("parmak dokunuşu hemen açmaz (çift dokunuşu bekler)", t.acilan.length === 0);
  await bekle(160);
  dene("bekleme bitince açar", t.acilan.length === 1);
  t.bas({ pointerId: 8 }); t.kalk({ pointerId: 8 });
  await bekle(30);
  t.bas({ pointerId: 9 }); t.kalk({ pointerId: 9 });
  await bekle(200);
  dene("çift dokunuş: ne ilk ne ikinci dokunuş açar", t.acilan.length === 1);
  dene("bekleyen açma bitince dinleyici kalmıyor", sayi("pointerdown") === 0);
}

// ---------- kaynak denetimleri (DOM gerektiren kısımlar) ----------
const paper = fs.readFileSync(path.join(kok, "web", "js", "paper.js"), "utf8");
const notlarGovde = paper.slice(paper.indexOf("async function pdfNotlariOku"), paper.indexOf("async function pdfNotlariOku") + 1200);
dene("pdfNotlari kenar boşluğunu (pdfKutusu) hesaba katıyor", /pdfKutusu\(reference, pageSize\)/.test(notlarGovde) && /\+ kutu\.x/.test(notlarGovde) && /\+ kutu\.y/.test(notlarGovde));
dene("pdfNotlari önbellek anahtarı pdfAnahtar ve süren isteği saklıyor", /const key = pdfAnahtar\(reference, pageSize\);[\s\S]{0,160}pdfNotlar\.set\(key, is\)/.test(paper));
dene("adlı hedefler belge başına önbellekte", /adliHedefler\s*=\s*new WeakMap/.test(paper));
dene("form aktarılmış sayfa ENABLE_FORMS ile çiziliyor, öteki varsayılanla", /if \(formsuz\) secenek\.annotationMode = \(await pdfjs\(\)\)\.AnnotationMode\.ENABLE_FORMS/.test(paper) && /formsuz \? ":formsuz" : ""/.test(paper));
const ed = fs.readFileSync(path.join(kok, "web", "js", "editor.js"), "utf8");
dene("bağlantı izni avuç korumalı (yazıyor + kalemden sonra bekleme)", /yaziyor\(\) \|\| performance\.now\(\) - kalem\.son < PDF_BAG_KALEM_ARA/.test(ed));
dene("akışı durduran dokunuş bağlantı açmıyor", /akisiDurduranlar\.has\(e\)/.test(ed) && /akisiDurduranlar\.add\(e\)/.test(ed));
dene("yeni yığına kip sınıfları uygulanıyor (pageStack sonu)", /renderRuler\(stack, page\);[\s\S]{0,300}stackKipi\(stack\);\s*return stack;/.test(ed));
const ges = fs.readFileSync(path.join(kok, "web", "js", "gestures.js"), "utf8");
dene("gestures KAYDIR_START dışa veriliyor (bağlantı eşiği aynı)", /export const KAYDIR_START = 6/.test(ges));

console.log(hata ? `\n${hata} hata` : "\nHepsi geçti");
process.exit(hata ? 1 : 0);
