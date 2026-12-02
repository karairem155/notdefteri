// Geri al / ileri al geçmişinin testi (web/js/ink.js InkCanvas + editörün sayfa başına yığını).
// Çalıştır (repo kökünden):  node test/geri-al-testi.mjs
// Hata (19 Kas, iPad): editör sahneyi her yeniden kurduğunda (sayfa çevirme, yazı kutusu, nesne
// düzenleme) InkCanvas yeniden yaratılıyor, yığın tuvalin içinde durduğu için geçmiş sıfırlanıyordu.
// Şimdi yığın dışarıdan veriliyor (options.gecmis); yeni tuval aynı geçmişle devam etmeli. Hepsi ✓ olmalı.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const kok = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
let src = fs.readFileSync(path.join(kok, "web", "js", "ink.js"), "utf8");
// Tarayıcıya bağlı içe aktarmalar (store IndexedDB açıyor) yerine küçük taklitler.
let sayac = 0;
globalThis.__inkStub = {
  uid: () => "id" + (++sayac),
  store: {},
  yaziyiCozumle: () => ({ kelimeler: [] }),
  yaziDonusumleri: () => new Map(),
  noktalariDonustur: (p) => p,
  kalemSuzgeci: null
};
src = src.replace(/^import .*$/gm, "");
src = "const { uid, store, yaziyiCozumle, yaziDonusumleri, noktalariDonustur, kalemSuzgeci } = globalThis.__inkStub;\n" + src;
globalThis.window = { devicePixelRatio: 1 };
globalThis.Path2D = class { moveTo() {} lineTo() {} quadraticCurveTo() {} bezierCurveTo() {} arc() {} closePath() {} rect() {} };
const { InkCanvas } = await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));

// Hiçbir şey yapmayan 2B bağlam ve tuval.
const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => { t[k] = v; return true; } });
const tuval = () => ({ style: {}, width: 0, height: 0, getContext: () => ctx, addEventListener() {}, getBoundingClientRect: () => ({ width: 600, height: 800 }) });

let hata = 0;
const kontrol = (ad, kosul, ek = "") => { console.log((kosul ? "✓ " : "✗ ") + ad + (ek ? "   " + ek : "")); if (!kosul) hata++; };

const sayfa = { size: { w: 600, h: 800 }, strokes: [] };
const cizgi = (y) => ({ id: "c" + y, tool: "pen", color: "#000", width: 2, points: [[100, y, 0.5], [200, y, 0.5], [300, y + 2, 0.5]] });
/** Kalemin bitiş yolu: canlı çizgi finishLive ile sayfaya eklenir (pushHistory + commit). */
const ciz = (ink, y) => { ink.live = cizgi(y); ink.finishLive(); };

// 1) Sayfa başına yığın: tuval yeniden yaratılınca (renderStage) geçmiş kalmalı.
const gecmis = { undo: [], redo: [] };
let ink = new InkCanvas(tuval(), sayfa, { gecmis });
for (let i = 1; i <= 6; i++) ciz(ink, i * 50);
kontrol("6 çizgi çizildi", sayfa.strokes.length === 6 && ink.undoStack.length === 6, `çizgi ${sayfa.strokes.length}, yığın ${ink.undoStack.length}`);

ink = new InkCanvas(tuval(), sayfa, { gecmis });   // sayfa çevirip dönme / yazı kutusu ekleme
kontrol("yeni tuvalde geri al etkin", ink.canUndo, `yığın ${ink.undoStack.length}`);
const adimlar = [];
while (ink.canUndo) { ink.undo(); adimlar.push(sayfa.strokes.length); }
kontrol("arka arkaya geri al hepsini geri alıyor", adimlar.join(",") === "5,4,3,2,1,0", adimlar.join(","));
kontrol("sonda geri al pasif, ileri al etkin", !ink.canUndo && ink.canRedo);

ink = new InkCanvas(tuval(), sayfa, { gecmis });   // arada yine sahne kuruldu
const ileri = [];
while (ink.canRedo) { ink.redo(); ileri.push(sayfa.strokes.length); }
kontrol("ileri al hepsini geri getiriyor", ileri.join(",") === "1,2,3,4,5,6", ileri.join(","));
kontrol("çizgiler aynı sırada", sayfa.strokes.map((s) => s.id).join(",") === "c50,c100,c150,c200,c250,c300");

// 2) Karışık: silgi oturumu ve kement silme de aynı yığına girer, sırayla geri alınır.
ink.eraseSession = { removed: false, snapshot: ink.snapshot() };
ink.undoStack.push(ink.eraseSession.snapshot); ink.redoStack = [];
sayfa.strokes = sayfa.strokes.filter((s) => s.id !== "c300");
ink.selection = { ids: new Set(["c50"]) };
ink.deleteSelection();
kontrol("silgi + kement silme sonrası 4 çizgi", sayfa.strokes.length === 4);
ink = new InkCanvas(tuval(), sayfa, { gecmis });
ink.undo();
kontrol("geri al: kement silmesi geri geldi", sayfa.strokes.some((s) => s.id === "c50") && sayfa.strokes.length === 5);
ink.undo();
kontrol("geri al: silinen çizgi geri geldi", sayfa.strokes.length === 6);

// 3) Yeni çizgi ileri al yığınını temizler (yeni tuvalde de).
ink.undo();
ink = new InkCanvas(tuval(), sayfa, { gecmis });
ciz(ink, 700);
kontrol("yeni çizgiden sonra ileri al yok", !ink.canRedo);

// 4) Sınır: 60 adım.
const g2 = { undo: [], redo: [] };
const s2 = { size: { w: 600, h: 800 }, strokes: [] };
const ink2 = new InkCanvas(tuval(), s2, { gecmis: g2 });
for (let i = 0; i < 75; i++) ciz(ink2, 10 + i);
kontrol("geçmiş 60 adımla sınırlı", g2.undo.length === 60, String(g2.undo.length));

// 5) Eski davranış (gecmis verilmezse): her tuvalin kendi yığını; yeniden yaratılınca boş.
const s3 = { size: { w: 600, h: 800 }, strokes: [] };
const a = new InkCanvas(tuval(), s3, {});
ciz(a, 100);
const b = new InkCanvas(tuval(), s3, {});
kontrol("gecmis verilmezse yeni tuval boş geçmişle başlar", a.canUndo && !b.canUndo);

// ---------- birleşik geçmiş (v118): bir adım mürekkep + nesneler + buzlu örtüler ----------
// Eskiden yalnız mürekkep geri alınıyordu; fotoğraf ekleme/taşıma/silme Geri Al'a girmiyordu.
const { gecmiseEkle, gecmisVarliklari, sayfaAnligi, anligiYukle } = await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));
// Editörün yaptığı: nesne değişikliğinden ÖNCE gecmiseEkle (editor.js nesneAdimi), sonra yerinde değiştir.
const ozet = (s) => `${s.strokes.length}c/${s.objects.map((o) => o.id + "@" + o.rect.x).join("+") || "-"}/${(s.covers || []).length}k`;

// 6) Karışık sıra: çiz → foto ekle → taşı (çok pointermove, tek adım) → çiz → geri al ×4.
{
  const g = { undo: [], redo: [] };
  const s = { size: { w: 600, h: 800 }, strokes: [], objects: [], covers: [] };
  let yenidenKur = 0;
  const yeni = () => new InkCanvas(tuval(), s, { gecmis: g, onNesneGeriYuklendi: () => yenidenKur++ });
  let ink = yeni();
  const durumlar = [ozet(s)];
  ciz(ink, 100); durumlar.push(ozet(s));
  gecmiseEkle(g, s);                                    // foto ekle (editör renderStage ile tuvali yeniden kurar)
  s.objects.push({ id: "foto", kind: "photo", asset: "a1", rect: { x: 50, y: 50, w: 200, h: 150 }, rotation: 0, z: 1 });
  ink = yeni(); durumlar.push(ozet(s));
  const foto = s.objects[0];
  gecmiseEkle(g, s);                                    // makeTransformable: ilk hareketten önce BİR kez
  for (let x = 51; x <= 250; x++) foto.rect = { ...foto.rect, x };   // 200 pointermove, yerinde değişiyor
  durumlar.push(ozet(s));
  ciz(ink, 400); durumlar.push(ozet(s));
  kontrol("karışık: 4 adım (taşıma 200 harekette tek adım)", g.undo.length === 4, `yığın ${g.undo.length}`);
  ink = yeni();
  const geri = [];
  for (let i = 0; i < 4; i++) { ink.undo(); geri.push(ozet(s)); }
  const beklenen = durumlar.slice(0, 4).reverse();
  kontrol("karışık: geri al ×4 kullanıcının sırasının tersi", geri.join(" | ") === beklenen.join(" | "), geri.join(" | "));
  kontrol("karışık: nesne katmanı yalnız nesne değişince yeniden kuruldu", yenidenKur === 2, `${yenidenKur} kez`);
  const ileri = [];
  for (let i = 0; i < 4; i++) { ink.redo(); ileri.push(ozet(s)); }
  kontrol("karışık: ileri al ×4 aynı sırayla geri getiriyor", ileri.join(" | ") === durumlar.slice(1).join(" | "), ileri.join(" | "));
  // Geçmişteki kopya canlı nesneden ayrı: geri alınmış hâl sonra yerinde değişse de yığındaki adım bozulmaz.
  ink.undo(); ink.undo();                               // foto x=50'ye döndü
  s.objects[0].rect.x = 999;                            // canlı nesne yerinde değişti (sürükleme)
  ink.redo();
  kontrol("adımlar canlı nesneden bağımsız (structuredClone)", s.objects[0].rect.x === 250, `x=${s.objects[0].rect.x}`);
}

// 7) Silinen fotoğraf geri gelir; buzlu örtü de; tuvalsiz sayfada da (InkCanvas yok) adım alınır.
{
  const g = { undo: [], redo: [] };
  const s = { size: { w: 600, h: 800 }, strokes: [cizgi(10)], objects: [{ id: "f", kind: "photo", asset: "a2", rect: { x: 1, y: 1, w: 10, h: 10 } }], covers: [] };
  gecmiseEkle(g, s); s.objects = s.objects.filter((o) => o.id !== "f");          // Sil (tuval yokken)
  kontrol("geçmişteki görseller listeleniyor (silinen foto)", gecmisVarliklari(g).has("a2"));
  gecmiseEkle(g, s); s.covers.push({ id: "k", style: "band", rect: { x: 0, y: 0, w: 50, h: 10 }, rotation: 0 });
  const ink = new InkCanvas(tuval(), s, { gecmis: g });
  ink.undo();
  kontrol("buzlu şerit geri alındı", s.covers.length === 0 && s.objects.length === 0);
  ink.undo();
  kontrol("silinen fotoğraf geri geldi (asset aynı)", s.objects.length === 1 && s.objects[0].asset === "a2");
  kontrol("mürekkep dokunulmadı", s.strokes.length === 1);
}

// 8) Eski biçim (düz çizgi dizisi) girdisi okunuyor; nesnelere dokunmuyor.
{
  const s = { size: { w: 600, h: 800 }, strokes: [cizgi(1), cizgi(2)], objects: [{ id: "o", rect: { x: 5 } }], covers: [] };
  const g = { undo: [[cizgi(1)]], redo: [] };
  const ink = new InkCanvas(tuval(), s, { gecmis: g });
  ink.undo();
  kontrol("eski düz dizi adımı geri alınıyor", s.strokes.length === 1 && s.objects.length === 1);
  ink.redo();
  kontrol("eski adımdan ileri al", s.strokes.length === 2 && s.objects.length === 1);
  kontrol("anlık biçimi", Array.isArray(sayfaAnligi(s).strokes) && sayfaAnligi(s).objects[0] !== s.objects[0]);
  kontrol("değişmeyen nesne dizisi yerinde kalır", anligiYukle(s, sayfaAnligi(s)) === false && s.objects[0].id === "o");
}

// 9) Görsel temizliği: geçmişte duran fotoğrafın dosyası silinmez; koruma kalkınca silinir.
{
  let ssrc = fs.readFileSync(path.join(kok, "web", "js", "store.js"), "utf8");
  const dosyalar = new Map([["a2", {}], ["yetim", {}], ["sayfada", {}]]);
  globalThis.__storeStub = {
    db: { getAll: async () => [...dosyalar.keys()].map((id) => ({ id })), delete: async (_, id) => { dosyalar.delete(id); }, put: async () => {}, get: async () => null, setSetting: async () => {} },
    surumAl: async () => {}, surumVarliklari: async () => new Set(), surumleriSil: async () => {}
  };
  ssrc = ssrc.replace(/^import .*$/gm, "");
  ssrc = "const { db, surumAl, surumVarliklari, surumleriSil } = globalThis.__storeStub;\n" + ssrc;
  const { store: st } = await import("data:text/javascript;base64," + Buffer.from(ssrc).toString("base64"));
  st.notebooks = [{ id: "n", pages: [{ id: "p", size: { w: 600, h: 800 }, strokes: [], objects: [{ id: "x", asset: "sayfada" }], covers: [] }] }];
  const g = { undo: [], redo: [] };
  const s = st.notebooks[0].pages[0];
  s.objects.push({ id: "f", kind: "photo", asset: "a2", rect: { x: 0, y: 0, w: 1, h: 1 } });
  gecmiseEkle(g, s); s.objects = s.objects.filter((o) => o.id !== "f");          // fotoğraf silindi
  const birak = st.varlikKoru(() => gecmisVarliklari(g));
  await st.removeUnreferencedAssets();                                         // editör açıkken temizlik
  kontrol("temizlik: geçmişteki fotoğrafın dosyası duruyor", dosyalar.has("a2") && dosyalar.has("sayfada") && !dosyalar.has("yetim"), [...dosyalar.keys()].join(","));
  const ink = new InkCanvas(tuval(), s, { gecmis: g });
  ink.undo();
  kontrol("geri al: fotoğraf ve dosyası ikisi de yerinde", s.objects.some((o) => o.asset === "a2") && dosyalar.has("a2"));
  ink.redo();                                                                  // yine silindi
  birak();                                                                     // editör kapandı
  await st.removeUnreferencedAssets();
  kontrol("editör kapanınca yetim dosya temizleniyor", !dosyalar.has("a2") && dosyalar.has("sayfada"), [...dosyalar.keys()].join(","));
  const bozuk = st.varlikKoru(() => { throw new Error("x"); });
  dosyalar.set("yetim2", {});
  await st.removeUnreferencedAssets();
  kontrol("koruyucu hata verirse hiçbir şey silinmez", dosyalar.has("yetim2"));
  bozuk();
}

console.log(hata ? `\n${hata} hata` : "\nHepsi ✓");
process.exit(hata ? 1 : 0);
