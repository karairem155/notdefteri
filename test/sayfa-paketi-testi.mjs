// Şablon ve sayfa paketi (P5) testi: özel ölçü, şablon çizgi ayarı, başka deftere kopyala/taşı,
// kenar boşluğu (web/js/sayfaislem.js), planlayıcı (web/js/planlayici.js) ve şablon parçaları
// (web/js/paper.js; ekranda SVG ve tuvalde aynı listeden çiziliyor).
// Çalıştır (repo kökünden):  node test/sayfa-paketi-testi.mjs
// Hepsi ✓ olmalı.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const kok = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const oku = (ad) => fs.readFileSync(path.join(kok, "web", "js", ad), "utf8");
const dataUrl = (src) => "data:text/javascript;base64," + Buffer.from(src).toString("base64");
const islemUrl = dataUrl(oku("sayfaislem.js"));
const planUrl = dataUrl(oku("planlayici.js"));
const S = await import(islemUrl);
const PL = await import(planUrl);
// paper.js: store / görünüm / ink içe aktarımları saf testte yok; yerlerine boş taslaklar.
const paperSrc = oku("paper.js")
  .replace(/^import \{ store \} from "\.\/store\.js";$/m, "const store = {};")
  .replace(/^import \{ koyuKagit \} from "\.\/gorunum\.js";$/m, "const koyuKagit = () => null;")
  .replace(/^import \{ ekranRenkTazele \} from "\.\/ink\.js";$/m, "const ekranRenkTazele = () => {};")
  .replace('from "./planlayici.js"', `from "${planUrl}"`)
  .replace('from "./sayfaislem.js"', `from "${islemUrl}"`);
const PA = await import(dataUrl(paperSrc));
// Şablon adları store.js'teki PAPER_STYLES'tan (store.js veritabanına bağlı, metinden okunuyor).
const storeSrc = oku("store.js");
const stilBlok = storeSrc.slice(storeSrc.indexOf("export const PAPER_STYLES"), storeSrc.indexOf("};", storeSrc.indexOf("export const PAPER_STYLES")));
const STILLER = [...stilBlok.matchAll(/^\s+(\w+): "/gm)].map((m) => m[1]);

let hata = 0;
const dene = (ad, kosul) => { console.log((kosul ? "✓ " : "✗ ") + ad); if (!kosul) hata++; };
let sayac = 0;
const uid = () => "id" + (++sayac);

// ── 3.7 özel sayfa ölçüsü ──
const a4 = S.olcuNoktaya(210, 297, "mm");
dene("210 × 297 mm = A4 (595 × 842)", a4 && a4.w === 595 && a4.h === 842);
const a4cm = S.olcuNoktaya("21", "29,7", "cm");
dene("21 × 29,7 cm (virgüllü) = A4", a4cm && a4cm.w === 595 && a4cm.h === 842);
dene("A5 148 × 210 mm = 420 × 595", (() => { const s = S.olcuNoktaya(148, 210); return s.w === 420 && s.h === 595; })());
dene("50 mm altı reddedilir", S.olcuNoktaya(40, 200) === null);
dene("600 mm üstü reddedilir", S.olcuNoktaya(200, 700) === null);
dene("sayı olmayan reddedilir", S.olcuNoktaya("abc", 200) === null && S.olcuNoktaya(200, 200, "inç") === null);
const geri = S.noktadanOlcu({ w: 595, h: 842 }, "mm");
dene("595 × 842 → 210 × 297 mm", geri.en === 210 && geri.boy === 297);
const geriCm = S.noktadanOlcu({ w: 595, h: 842 }, "cm");
dene("595 × 842 → 21 × 29,7 cm", geriCm.en === 21 && geriCm.boy === 29.7);
const gidip = S.olcuNoktaya(S.noktadanOlcu({ w: 700, h: 433 }, "mm").en, S.noktadanOlcu({ w: 700, h: 433 }, "mm").boy, "mm");
dene("nokta → mm → nokta en çok 2 nokta sapar", Math.abs(gidip.w - 700) <= 2 && Math.abs(gidip.h - 433) <= 2);

// ── 3.5 çizgi ayarı ──
dene("varsayılan ayar kaydedilmez (null)", S.cizgiAyari({ aralik: 1, kalinlik: 1 }) === null && S.cizgiAyari(null) === null && S.cizgiAyari({ renk: "" }) === null);
const ay = S.cizgiAyari({ aralik: 9, kalinlik: 0.1, renk: "#7fa7d9" });
dene("aralık/kalınlık sınırlanır, renk büyük harf", ay.aralik === 2.5 && ay.kalinlik === 0.5 && ay.renk === "#7FA7D9");
dene("geçersiz renk atılır", S.cizgiAyari({ aralik: 1.5, renk: "mavi" }).renk === undefined);

// ── 4.4 kopya ve bağlantılar ──
const kaynakSayfa = {
  id: "p1", paper: "ruled", templateAsset: "sablonA", pdf: { asset: "pdfA", index: 3 }, size: { w: 595, h: 842 }, bg: "#FBF6E9", cizgi: { aralik: 0.75, kalinlik: 1 },
  strokes: [{ id: "s1", points: [[10, 10, 0.5], [20, 20, 0.5]], width: 3 }],
  objects: [{ id: "o1", kind: "photo", asset: "foto1", rect: { x: 1, y: 2, w: 3, h: 4 }, grup: "g1" }, { id: "o2", kind: "audio", asset: "ses1", rect: { x: 5, y: 5, w: 5, h: 5 }, grup: "g1" },
    { id: "o3", kind: "link", rect: { x: 0, y: 0, w: 24, h: 24 }, baglanti: { tur: "sayfa", defter: "nA", sayfa: "p9" } }],
  covers: [{ id: "c1", rect: { x: 0, y: 0, w: 10, h: 10 } }]
};
const kopya = S.sayfaKopyasi(kaynakSayfa, uid);
const kimlikler = [kopya.id, ...kopya.strokes.map((s) => s.id), ...kopya.objects.map((o) => o.id), ...kopya.covers.map((c) => c.id)];
dene("kopyada bütün kimlikler yeni ve tekil", kimlikler.every((k) => k.startsWith("id")) && new Set(kimlikler).size === kimlikler.length);
dene("kopyada varlık başvuruları aynı (şablon, PDF, fotoğraf, ses)", JSON.stringify(S.sayfaVarliklari(kopya)) === JSON.stringify(["sablonA", "pdfA", "foto1", "ses1"]));
dene("kopyada grup birlikte yeni kimliğe geçer", kopya.objects[0].grup === kopya.objects[1].grup && kopya.objects[0].grup !== "g1");
dene("kopyada çizgi ayarı, renk, PDF sırası korunur", kopya.cizgi.aralik === 0.75 && kopya.bg === "#FBF6E9" && kopya.pdf.index === 3);
dene("kaynak sayfa değişmez", kaynakSayfa.id === "p1" && kaynakSayfa.objects[0].id === "o1" && kaynakSayfa.objects[0].grup === "g1");
kopya.strokes[0].points[0][0] = 999;
dene("kopya derin (noktalar paylaşılmıyor)", kaynakSayfa.strokes[0].points[0][0] === 10);
const defter = { pages: [{ objects: [{ baglanti: { tur: "sayfa", defter: "nA", sayfa: "p1" } }, { baglanti: { tur: "sayfa", defter: "nA", sayfa: "p2" } }, { baglanti: { tur: "web", url: "x" } }] }] };
dene("taşınan sayfaya giden bağlantı yeni deftere döner, ötekiler değişmez",
  S.baglantilariYonlendir(defter, "nA", "nB", "p1") === 1 && defter.pages[0].objects[0].baglanti.defter === "nB" && defter.pages[0].objects[1].baglanti.defter === "nA");

// ── 3.8 kenar boşluğu ──
const pdfSayfa = structuredClone(kaynakSayfa);
S.kenarUygula(pdfSayfa, { sag: 297 });
dene("sağa not alanı: sayfa 892 geniş, PDF 0,0,595,842'de", pdfSayfa.size.w === 892 && pdfSayfa.size.h === 842 && JSON.stringify(pdfSayfa.pdf.alan) === JSON.stringify({ x: 0, y: 0, w: 595, h: 842 }));
dene("sağa eklenince yazı yerinde", pdfSayfa.strokes[0].points[0][0] === 10);
S.kenarUygula(pdfSayfa, { sol: 100, sag: 297, ust: 20 });
dene("sola 100 + üste 20: yazı, nesne, örtü birlikte kayar", pdfSayfa.strokes[0].points[0][0] === 110 && pdfSayfa.strokes[0].points[0][1] === 30 && pdfSayfa.objects[0].rect.x === 101 && pdfSayfa.covers[0].rect.y === 20);
dene("basınç gibi ek nokta değerleri korunur", pdfSayfa.strokes[0].points[0][2] === 0.5);
dene("arka alan kenarların içinde", JSON.stringify(S.arkaAlan(pdfSayfa)) === JSON.stringify({ x: 100, y: 20, w: 595, h: 842 }) && S.kenarVar(pdfSayfa));
S.kenarUygula(pdfSayfa, {});
dene("boşluk kaldırılınca her şey ilk hâline döner", pdfSayfa.size.w === 595 && pdfSayfa.size.h === 842 && !pdfSayfa.kenar && !pdfSayfa.pdf.alan
  && pdfSayfa.strokes[0].points[0][0] === 10 && pdfSayfa.objects[0].rect.x === 1 && !S.kenarVar(pdfSayfa));

// ── İnceleyici 7: kopyada sesli yazı ve kendine bağlantı ──
const sesliSayfa = {
  id: "pS", paper: "ruled", size: { w: 595, h: 842 },
  strokes: [{ id: "s1", points: [[1, 1, 1]], ses: "a1", t: 1200 }, { id: "s2", points: [[2, 2, 1]], ses: "baskaSayfadakiSes", t: 50 }, { id: "s3", points: [[3, 3, 1]] }],
  objects: [{ id: "a1", kind: "audio", asset: "sesA", rect: { x: 0, y: 0, w: 190, h: 48 } },
    { id: "l1", kind: "link", rect: { x: 0, y: 0, w: 24, h: 24 }, baglanti: { tur: "sayfa", defter: "nA", sayfa: "pS" } },
    { id: "l2", kind: "link", rect: { x: 0, y: 0, w: 24, h: 24 }, baglanti: { tur: "sayfa", defter: "nA", sayfa: "pDiger" } }],
  covers: []
};
const sesKopya = S.sayfaKopyasi(sesliSayfa, uid, { hedefDefter: "nB" });
const yeniSes = sesKopya.objects.find((o) => o.kind === "audio");
dene("kopyada sesli yazı yeni ses nesnesini gösterir", yeniSes.id !== "a1" && sesKopya.strokes[0].ses === yeniSes.id && sesKopya.strokes[0].t === 1200);
dene("başka sayfadaki sese bağlı yazı ve sessiz yazı değişmez", sesKopya.strokes[1].ses === "baskaSayfadakiSes" && sesKopya.strokes[2].ses === undefined);
dene("sayfanın kendine bağlantısı kopyaya ve hedef deftere döner", sesKopya.objects[1].baglanti.sayfa === sesKopya.id && sesKopya.objects[1].baglanti.defter === "nB");
dene("başka sayfaya bağlantı kaynağı göstermeye devam eder", sesKopya.objects[2].baglanti.sayfa === "pDiger" && sesKopya.objects[2].baglanti.defter === "nA");
dene("kaynakta sesli yazı ve bağlantı değişmez", sesliSayfa.strokes[0].ses === "a1" && sesliSayfa.objects[1].baglanti.sayfa === "pS");
dene("hedef defter verilmeden kendine bağlantının defteri değişmez", S.sayfaKopyasi(sesliSayfa, uid).objects[1].baglanti.defter === "nA");

// ── Taşınan sayfanın bilgi kartı verisi ──
const kaynakNb = { kartlar: {
  elle: [{ id: "e1", soru: "s", cevap: "c", pageId: "pT" }, { id: "e2", soru: "s2", cevap: "c2", pageId: "pX" }, { id: "e3", soru: "s3", cevap: "c3", pageId: null }],
  durum: { "o:pT:c1": { aralik: 6 }, "o:pX:c9": { aralik: 1 }, "e:e1": { aralik: 3 }, "e:e2": { aralik: 2 } },
  haric: ["o:pT:c2", "o:pX:c8"] } };
const hedefNb = { kartlar: { elle: [], durum: { "o:pZ:c0": { aralik: 1 } }, haric: [] } };
const tasinan = S.kartVerisiniTasi(kaynakNb, hedefNb, "pT");
dene("taşınan sayfanın örtü ilerlemesi, çıkarılan örtüsü ve elle kartı hedefe geçer",
  tasinan === 3 && hedefNb.kartlar.durum["o:pT:c1"].aralik === 6 && hedefNb.kartlar.haric.includes("o:pT:c2") && hedefNb.kartlar.elle.some((e) => e.id === "e1") && hedefNb.kartlar.durum["e:e1"].aralik === 3);
dene("kaynakta yalnız öteki sayfaların kartları kalır",
  !kaynakNb.kartlar.durum["o:pT:c1"] && !kaynakNb.kartlar.durum["e:e1"] && kaynakNb.kartlar.durum["o:pX:c9"] && kaynakNb.kartlar.durum["e:e2"]
  && JSON.stringify(kaynakNb.kartlar.haric) === JSON.stringify(["o:pX:c8"]) && kaynakNb.kartlar.elle.map((e) => e.id).join() === "e2,e3");
dene("hedefin kendi ilerlemesi korunur", hedefNb.kartlar.durum["o:pZ:c0"].aralik === 1);
dene("kart verisi olmayan defterde sorun çıkmaz", S.kartVerisiniTasi({}, { pages: [] }, "pT") === 0);
const bosHedef = {};
S.kartVerisiniTasi({ kartlar: { durum: { "o:pQ:c": { aralik: 1 } } } }, bosHedef, "pQ");
dene("kart verisi olmayan hedefte yapı kurulur", bosHedef.kartlar.durum["o:pQ:c"].aralik === 1 && Array.isArray(bosHedef.kartlar.elle) && Array.isArray(bosHedef.kartlar.haric));

// ── İnceleyici 6: kenar boşluğu yalnız PDF / şablon görselli sayfaya ──
const desenli = { id: "pD", paper: "ruled", size: { w: 595, h: 842 }, strokes: [], objects: [], covers: [] };
dene("PDF ve şablon görselli sayfaya kenar uygulanabilir",
  S.kenarUygulanabilir({ ...desenli, pdf: { asset: "x", index: 0 } }, { sag: 100 }) && S.kenarUygulanabilir({ ...desenli, templateAsset: "t" }, { sol: 40 }));
dene("desenli sayfaya kenar uygulanmaz", !S.kenarUygulanabilir(desenli, { sag: 100 }) && !S.kenarUygulanabilir(desenli, {}));
const eskiDesenli = { ...desenli, kenar: { sol: 40, sag: 0, ust: 20, alt: 0 } };
dene("eski sürümde desenli sayfaya eklenmiş boşluk yalnız kaldırılabilir", S.kenarUygulanabilir(eskiDesenli, {}) && !S.kenarUygulanabilir(eskiDesenli, { sol: 60 }));
dene("aynı boşluk değişiklik sayılmaz (yuvarlanmış)", S.kenarAyni(eskiDesenli, { sol: 40.3, ust: 19.8 }) && !S.kenarAyni(eskiDesenli, { sol: 41, ust: 20 }) && S.kenarAyni(desenli, {}));

// store.kenarAyarla / duplicatePage / sayfayiDeftereAktar / sessizYaz: veritabanı ve sürüm taslakla.
const yazilan = [], surumler = [];
const storeTest = oku("store.js")
  .replace(/^import \{ db \} from "\.\/db\.js";$/m, "const db = globalThis.__db;")
  .replace(/^import \{ surumAl, surumVarliklari, surumleriSil \} from "\.\/surum\.js";$/m, "const { surumAl, surumVarliklari, surumleriSil } = globalThis.__surum;")
  .replace('from "./sayfaislem.js"', `from "${islemUrl}"`)
  .replace('from "./planlayici.js"', `from "${planUrl}"`);
globalThis.__db = { put: async (depo, kayit) => { yazilan.push({ depo, kayit: JSON.parse(JSON.stringify(kayit)) }); }, getAll: async () => [], get: async () => null, delete: async () => {}, setSetting: async () => {} };
globalThis.__surum = { surumAl: async (nb, o) => { surumler.push({ veri: JSON.parse(JSON.stringify(nb)), ...o }); return true; }, surumVarliklari: async () => new Set(), surumleriSil: async () => {} };
const { store: ST } = await import(dataUrl(storeTest));
const sayfaYap = (id, ek = {}) => ({ id, paper: "ruled", templateAsset: null, pdf: null, size: { w: 595, h: 842 }, strokes: [{ id: id + "s", points: [[10, 10, 1]] }], objects: [], covers: [], ...ek });
const nbK = { id: "nK", title: "K", updatedAt: 1, pages: [sayfaYap("k1", { pdf: { asset: "pdf", index: 0 } }), sayfaYap("k2"), sayfaYap("k3", { templateAsset: "sbl" }), sayfaYap("k4", { plan: { tur: "ay" } })] };
ST.notebooks = [nbK];
let sonuc = ST.kenarAyarla("nK", "k1", { sag: 200 }, true);
dene("bütün sayfalara kenar: PDF ve şablon görselli 2 sayfa, desenli 2 sayfa atlanır", sonuc.uygulanan === 2 && sonuc.atlanan === 2);
dene("desenli sayfalarda yazı ve ölçü yerinde", nbK.pages[1].size.w === 595 && !nbK.pages[1].kenar && nbK.pages[3].size.w === 595 && nbK.pages[1].strokes[0].points[0][0] === 10);
dene("PDF ve şablon görselli sayfalar genişler", nbK.pages[0].size.w === 795 && nbK.pages[2].size.w === 795);
dene("kenardan önce sürüm alınır (zorla, değişiklikten önceki hâl)", surumler.length === 1 && surumler[0].zorla === true && surumler[0].veri.pages[0].size.w === 595);
sonuc = ST.kenarAyarla("nK", "k1", { sag: 200 }, true);
dene("değişmeyen boşlukta sürüm ve kayıt yok", sonuc.uygulanan === 0 && surumler.length === 1);
sonuc = ST.kenarAyarla("nK", "k2", { sag: 200 }, false);
dene("tek desenli sayfaya kenar: hiçbir şey değişmez", sonuc.uygulanan === 0 && sonuc.atlanan === 1 && nbK.pages[1].size.w === 595);

// duplicatePage: sesli yazı yeni sesi gösterir
const nbD = { id: "nD", title: "D", updatedAt: 1, pages: [structuredClone(sesliSayfa)] };
ST.notebooks.push(nbD);
const kopyaId = ST.duplicatePage("nD", "pS");
const dk = nbD.pages.find((p) => p.id === kopyaId);
dene("Sayfayı Çoğalt: sesli yazı kopyadaki sesi gösterir", dk && dk.strokes[0].ses === dk.objects.find((o) => o.kind === "audio").id && dk.strokes[0].ses !== "a1");
dene("Sayfayı Çoğalt: kendine bağlantı kopyaya, defter aynı", dk.objects[1].baglanti.sayfa === dk.id && dk.objects[1].baglanti.defter === "nD");

// sayfayiDeftereAktar (taşı): kart verisi sayfayla gider
const nbA = { id: "nA2", title: "A", updatedAt: 1, pages: [sayfaYap("t1", { covers: [{ id: "c1", rect: { x: 0, y: 0, w: 10, h: 10 } }] }), sayfaYap("t2")],
  kartlar: { elle: [{ id: "e1", soru: "s", cevap: "c", pageId: "t1" }], durum: { "o:t1:c1": { aralik: 6 }, "o:t2:c5": { aralik: 2 }, "e:e1": { aralik: 3 } }, haric: [] } };
const nbB = { id: "nB2", title: "B", updatedAt: 1, pages: [sayfaYap("u1")] };
ST.notebooks.push(nbA, nbB);
const tasinanId = ST.sayfayiDeftereAktar("nA2", "t1", "nB2", { tasi: true });
dene("taşınan sayfa hedefte, kimliği aynı", tasinanId === "t1" && nbB.pages.some((p) => p.id === "t1") && !nbA.pages.some((p) => p.id === "t1"));
dene("taşınan sayfanın kart ilerlemesi hedefte, kaynakta yalnız kalan sayfanınki",
  nbB.kartlar && nbB.kartlar.durum["o:t1:c1"].aralik === 6 && nbB.kartlar.durum["e:e1"] && nbB.kartlar.elle.length === 1
  && !nbA.kartlar.durum["o:t1:c1"] && nbA.kartlar.durum["o:t2:c5"] && nbA.kartlar.elle.length === 0);
const kopyaAktar = ST.sayfayiDeftereAktar("nD", "pS", "nB2", { tasi: false });
const ak = nbB.pages.find((p) => p.id === kopyaAktar);
dene("başka deftere kopya: sesli yazı ve kendine bağlantı kopyayı gösterir", ak && ak.strokes[0].ses === ak.objects[0].id && ak.objects[1].baglanti.sayfa === ak.id && ak.objects[1].baglanti.defter === "nB2");

// sessizYaz: updatedAt değişmez, sürüm alınmaz, yine diske yazılır
const nbS = { id: "nS", title: "S", updatedAt: 111, pages: [sayfaYap("s1")] };
ST.notebooks.push(nbS);
let degisimSayisi = 0;
ST.addEventListener("change", () => { degisimSayisi++; });
const surumOnce = surumler.length, yaziOnce = yazilan.length;
ST.sessizYaz("nS", (n) => { n.kartlar = { elle: [], durum: { "o:s1:c": { aralik: 1 } }, haric: [] }; });
dene("puan kaydı defterin düzenlenme tarihini değiştirmez, change yaymaz", nbS.updatedAt === 111 && degisimSayisi === 0);
await new Promise((r) => setTimeout(r, 650));
dene("puan kaydı 500 ms içinde diske yazılır, sürüm alınmaz",
  (() => { const nS = yazilan.slice(yaziOnce).filter((y) => y.kayit.id === "nS"); return nS.length === 1 && nS[0].kayit.kartlar.durum["o:s1:c"] && nS[0].kayit.updatedAt === 111; })()
  && surumler.slice(surumOnce).every((s) => s.veri.id !== "nS"));
ST.sessizYaz("nS", (n) => { n.kartlar.durum["o:s1:c"].aralik = 2; });
await ST.flush();
dene("arka plana geçince (flush) bekleyen puan kaydı yazılır", yazilan.at(-1).kayit.kartlar.durum["o:s1:c"].aralik === 2);
for (const t of ST.saveTimers.values()) clearTimeout(t);

// ── 3.6 planlayıcı ──
const t = (s) => PL.tarihCoz(s);
dene("ISO hafta: 4 Oca 2027 = 1", PL.isoHafta(t("2027-01-04")) === 1);
dene("ISO hafta: 28 Ara 2026 = 53", PL.isoHafta(t("2026-12-28")) === 53);
dene("ISO hafta: 3 Oca 2021 = 53 (2020'nin)", PL.isoHafta(t("2021-01-03")) === 53);
dene("ISO hafta: 30 Ara 2024 = 1 (2025'in)", PL.isoHafta(t("2024-12-30")) === 1);
dene("Şubat 2027 pazartesi başlar, 4 satır", PL.ayHaftalari(2027, 1).length === 4 && PL.tarihMetni(PL.ayHaftalari(2027, 1)[0]) === "2027-02-01");
dene("Mart 2026: 6 satır (pazar başlar)", PL.ayHaftalari(2026, 2).length === 6);
const boyut = { w: 595, h: 842 };
const yil = PL.planlayiciSayfalari({ yil: 2027, ay: 0, aySayisi: 12, haftalik: true, yilSayfasi: true, size: boyut, defter: "nP", uid });
const kimlik = new Map(yil.map((p) => [p.id, p]));
const turSay = (tur) => yil.filter((p) => p.plan.tur === tur).length;
dene("2027 tam yıl: 1 özet + 12 ay + 53 hafta = 66 sayfa", yil.length === 66 && turSay("yil") === 1 && turSay("ay") === 12 && turSay("hafta") === 53);
dene("sayfa sayısı önizleme işleviyle aynı", PL.planlayiciSayfaSayisi({ yil: 2027, ay: 0, aySayisi: 12, haftalik: true, yilSayfasi: true }) === 66);
const haftalar = yil.filter((p) => p.plan.tur === "hafta").map((p) => p.plan.pazartesi);
dene("haftalar tekrarsız ve sıralı", new Set(haftalar).size === haftalar.length && haftalar.every((h, i) => i === 0 || h > haftalar[i - 1]));
const baglar = yil.flatMap((p) => p.objects.map((o) => ({ p, o })));
dene("bütün bağlantılar bu planlayıcıdaki bir sayfaya gider", baglar.length > 0 && baglar.every(({ o }) => o.kind === "link" && o.baglanti.defter === "nP" && kimlik.has(o.baglanti.sayfa)));
dene("bağlantı kutuları sayfanın içinde", baglar.every(({ p, o }) => o.rect.x >= 0 && o.rect.y >= 0 && o.rect.x + o.rect.w <= p.size.w && o.rect.y + o.rect.h <= p.size.h));
const aySayfalari = yil.filter((p) => p.plan.tur === "ay");
dene("her ayın her takvim satırı bir haftaya bağlı", aySayfalari.every((p) => {
  const satir = PL.ayHaftalari(p.plan.yil, p.plan.ay).length;
  return p.objects.filter((o) => kimlik.get(o.baglanti.sayfa).plan.tur === "hafta").length === satir;
}));
dene("her ay yıl özetine bağlı, özet 12 aya", aySayfalari.every((p) => p.objects.some((o) => kimlik.get(o.baglanti.sayfa).plan.tur === "yil")) && yil[0].objects.length === 12);
const haftaSayfalari = yil.filter((p) => p.plan.tur === "hafta");
dene("ilk haftada önceki yok, son haftada sonraki yok, arada ikisi de", haftaSayfalari[0].objects.length === 2 && haftaSayfalari.at(-1).objects.length === 2 && haftaSayfalari[10].objects.length === 3);
dene("hafta → ay bağlantısı o haftanın ayına", haftaSayfalari.every((p) => p.objects.some((o) => { const h = kimlik.get(o.baglanti.sayfa); return h.plan.tur === "ay" && h.plan.ay === p.plan.ayAy && h.plan.yil === p.plan.ayYil; })));
dene("ay satırındaki hafta, o satırın pazartesisi", aySayfalari.every((p) => {
  const pzt = PL.ayHaftalari(p.plan.yil, p.plan.ay).map(PL.tarihMetni);
  return p.objects.filter((o) => kimlik.get(o.baglanti.sayfa).plan.tur === "hafta").every((o, i) => kimlik.get(o.baglanti.sayfa).plan.pazartesi === pzt[i]);
}));
dene("sıra: özet, sonra her ay ve kendi haftaları", yil[0].plan.tur === "yil" && yil[1].plan.tur === "ay" && yil[2].plan.tur === "hafta" && yil[2].plan.pazartesi === "2026-12-28");
const tekAy = PL.planlayiciSayfalari({ yil: 2027, ay: 1, aySayisi: 1, haftalik: true, yilSayfasi: true, size: boyut, defter: "n", uid });
dene("tek ay: özet yok, 1 ay + 4 hafta", tekAy.length === 5 && !tekAy.some((p) => p.plan.tur === "yil") && !tekAy[0].plan.yilVar);
const haftasiz = PL.planlayiciSayfalari({ yil: 2027, ay: 10, aySayisi: 3, haftalik: false, yilSayfasi: true, size: boyut, defter: "n", uid });
dene("haftasız 3 ay (Kas–Oca): 1 özet + 3 ay, yıl geçişi doğru", haftasiz.length === 4 && haftasiz[3].plan.yil === 2028 && haftasiz[3].plan.ay === 0 && haftasiz[1].objects.length === 1);
const sinirIci = (P, w, h, pay = 1) => P.every((p) => {
  if (p.c) return Math.min(p.c[0], p.c[2]) >= -pay && Math.max(p.c[0], p.c[2]) <= w + pay && Math.min(p.c[1], p.c[3]) >= -pay && Math.max(p.c[1], p.c[3]) <= h + pay;
  if (p.r) return p.r[0] >= -pay && p.r[1] >= -pay && p.r[0] + p.r[2] <= w + pay && p.r[1] + p.r[3] <= h + pay;
  if (p.y) return p.y[0] >= 0 && p.y[0] <= w && p.y[1] >= 0 && p.y[1] <= h;
  if (p.o) return p.o[0] >= 0 && p.o[0] <= w && p.o[1] >= 0 && p.o[1] <= h;
  return true;
});
dene("planlayıcı çizimi A4, A5 ve yatayda sayfanın içinde", [boyut, { w: 420, h: 595 }, { w: 842, h: 595 }].every(({ w, h }) =>
  yil.slice(0, 16).every((p) => { const P = PL.planParcalari(p.plan, w, h); return P.length > 10 && sinirIci(P, w, h); })));

// ── şablon parçaları (paper.js) ──
const yeni = ["kanban", "gunluk", "toplanti", "storyboard", "harcama"];
dene("PAPER_STYLES'ta 19 şablon, yeniler dahil", STILLER.length === 19 && yeni.every((s) => STILLER.includes(s)));
dene("yeni şablonlar karmaşık listesinde (SVG + tuval)", yeni.every((s) => PA.KARMASIK_SABLONLAR.has(s)));
for (const [w, h, ad] of [[595, 842, "A4"], [420, 595, "A5"], [842, 595, "A4 yatay"], [612, 1008, "Legal"]]) {
  dene(`her şablon ${ad}'da sayfanın içinde`, STILLER.filter((s) => PA.KARMASIK_SABLONLAR.has(s)).every((s) => sinirIci(PA.sablonParcaListesi(s, w, h), w, h)));
}
dene("yeni şablonların her biri dolu (en az 20 parça)", yeni.every((s) => PA.sablonParcaListesi(s).length >= 20));
const cizgiSay = (s, ayar) => PA.sablonParcaListesi(s, 595, 842, { cizgi: ayar }).filter((p) => p.c).length;
dene("çizgili: aralık 0,5 → çizgi sayısı iki kat (26 → 52)", cizgiSay("ruled", { aralik: 0.5 }) === 52 && cizgiSay("ruled", { aralik: 1.0001 }) === 26);
dene("dar çizgili: aralık 2 → yarı (35 → 17)", cizgiSay("narrow", null) === 35 && cizgiSay("narrow", { aralik: 2 }) === 17);
dene("milimetrik: aralık 1'de eski çizimle aynı (100 + 141 çizgi)", cizgiSay("mm", null) === 100 + 141);
const cizgili = PA.sablonParcaListesi("ruled", 595, 842, { cizgi: { aralik: 1.5 } }).filter((p) => p.c);
dene("çizgili parçaları CSS degradesinin yerinde (48·n − 0,5)", cizgili.every((p, i) => Math.abs(p.c[1] - (48 * (i + 1) - 0.5)) < 1e-9));
dene("çizgi ayarı yokken çizgili/kareli/noktalı CSS degradesi kalır", ["ruled", "grid", "dotted"].every((s) => PA.paperCss(s, null, { w: 595, h: 842 }).backgroundImage.includes("gradient")));
const svgCoz = (css) => decodeURIComponent(css.backgroundImage.slice('url("data:image/svg+xml;charset=utf-8,'.length, -2));
const svg = svgCoz(PA.paperCss("ruled", null, { w: 595, h: 842 }, { cizgi: { aralik: 1, kalinlik: 2, renk: "#7FA7D9" } }));
dene("çizgi ayarlı çizgili SVG: renk ve 2 kat kalınlık", svg.includes('stroke="#7FA7D9"') && svg.includes('stroke-width="2"'));
const parca = PA.sablonParcaListesi("cornell");
const gruplar = new Set(parca.filter((p) => p.c).map((p) => `${p.k}|${p.a}|${p.kesik ? p.kesik.join(",") : ""}`)).size;
const svgC = svgCoz(PA.paperCss("cornell", null, { w: 595, h: 842 }));
dene("SVG, parça listesiyle birebir (yol = çizgi grubu, yazı = yazı)", (svgC.match(/<path /g) || []).length === gruplar && (svgC.match(/<text /g) || []).length === parca.filter((p) => p.y).length);
const koyuSvg = svgCoz(PA.paperCss("ruled", "#2A2C34", { w: 595, h: 842 }, { cizgi: { renk: "#1C1C1E" } }));
dene("koyu kâğıtta koyu çizgi rengi açılır (kaybolmasın)", koyuSvg.includes('stroke="rgb(142,142,143)"'));
const planSvg = svgCoz(PA.paperCss("plan", null, { w: 595, h: 842 }, { plan: { tur: "ay", yil: 2027, ay: 2 } }));
dene("planlayıcı ay sayfası SVG'de Mart ve 31", planSvg.includes(">Mart<") && planSvg.includes(">31<"));
dene("bitiş yönlü yazı SVG'de text-anchor=end", svgCoz(PA.paperCss("harcama", null, { w: 595, h: 842 })).includes('text-anchor="end"'));
dene("SVG önbelleği farklı ayarı ayrı tutar", PA.paperCss("narrow", null, { w: 595, h: 842 }, { cizgi: { aralik: 2 } }).backgroundImage !== PA.paperCss("narrow", null, { w: 595, h: 842 }).backgroundImage);

console.log(hata ? `\n${hata} hata` : "\nHepsi geçti");
process.exit(hata ? 1 : 0);
