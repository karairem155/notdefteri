// Tablo veri modelinin testi (web/js/tablo.js): satır/sütun ekle-sil, oranlar, hücre bulma, Tab sırası, sarma.
// Çalıştır (repo kökünden):  node test/tablo-testi.mjs
// Hepsi ✓ olmalı.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const kok = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const src = fs.readFileSync(path.join(kok, "web", "js", "tablo.js"), "utf8");
const T = await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));

let hata = 0;
const yakin = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
const dene = (ad, kosul) => { console.log((kosul ? "✓ " : "✗ ") + ad); if (!kosul) hata++; };
const yeni = (r, c) => { const { w, h, ...veri } = T.tabloOlustur(r, c); return { id: "t", kind: "table", ...veri, rect: { x: 10, y: 20, w, h }, rotation: 0, z: 1 }; };
const toplam = (d) => d.reduce((a, b) => a + b, 0);

// Oluşturma
const t = yeni(3, 3);
dene("3×3 oluşur", T.satirSayisi(t) === 3 && T.sutunSayisi(t) === 3 && t.cells.flat().every((x) => x === ""));
dene("oranların toplamı 1", yakin(toplam(t.colW), 1) && yakin(toplam(t.rowH), 1));
dene("sınırlar kenarda biter", yakin(T.sutunSinirlari(t).at(-1), t.rect.w) && yakin(T.satirSinirlari(t).at(-1), t.rect.h));

// Satır ekle / sil
t.cells[1][1] = "orta";
const h0 = t.rect.h, y0 = t.rect.y;
T.satirEkle(t, 1);
dene("satır eklenince 4 satır", T.satirSayisi(t) === 4);
dene("eklenen satır boş, eski hücre bir aşağı kaydı", t.cells[1].every((x) => x === "") && t.cells[2][1] === "orta");
dene("tablo aşağı uzadı, üst kenar yerinde", t.rect.h > h0 && t.rect.y === y0);
dene("satır oranları yine 1", yakin(toplam(t.rowH), 1));
const pxOnce = t.rowH.map((f) => f * t.rect.h);
dene("eski satırların piksel yüksekliği korunur", yakin(pxOnce[0], h0 / 3, 1e-6) && yakin(pxOnce[2], h0 / 3, 1e-6));
T.satirEkle(t, T.satirSayisi(t));
dene("sona satır eklenir", T.satirSayisi(t) === 5 && t.cells[4].every((x) => x === ""));
dene("satır silinir", T.satirSil(t, 1) === true && T.satirSayisi(t) === 4 && t.cells[1][1] === "orta");
dene("satır silince tablo kısalır, oranlar 1", t.rect.h < h0 * 5 / 3 && yakin(toplam(t.rowH), 1));

// Sütun ekle / sil
const w0 = t.rect.w;
T.sutunEkle(t, 0);
dene("sola sütun eklenir", T.sutunSayisi(t) === 4 && t.cells[1][2] === "orta" && t.cells.every((r) => r[0] === ""));
dene("tablo sağa genişler", t.rect.w > w0 && yakin(toplam(t.colW), 1));
dene("sütun silinir", T.sutunSil(t, 0) === true && T.sutunSayisi(t) === 3 && t.cells[1][1] === "orta" && yakin(t.rect.w, w0, 1e-6));

// Son satır/sütun silinemez
const tek = yeni(1, 1);
dene("tek satır silinmez", T.satirSil(tek, 0) === false && T.satirSayisi(tek) === 1);
dene("tek sütun silinmez", T.sutunSil(tek, 0) === false && T.sutunSayisi(tek) === 1);
dene("aralık dışı silinmez", T.satirSil(t, 9) === false && T.sutunSil(t, -1) === false);

// Boyutlandırma: oranlar sabit, sütunlar oranlı
const oranlar = t.colW.slice();
t.rect = { ...t.rect, w: t.rect.w * 2, h: t.rect.h * 2 };
const xs = T.sutunSinirlari(t);
dene("boyutlanınca sütunlar oranlı", oranlar.every((f, i) => yakin((xs[i + 1] - xs[i]) / t.rect.w, f)));

// Hücre bulma
const u = yeni(2, 3);
dene("sol üst hücre", JSON.stringify(T.hucreBul(u, 1, 1)) === '{"r":0,"c":0}');
dene("sağ alt hücre", JSON.stringify(T.hucreBul(u, u.rect.w - 1, u.rect.h - 1)) === '{"r":1,"c":2}');
dene("dışarı taşan nokta kenara sıkışır", JSON.stringify(T.hucreBul(u, u.rect.w + 50, -5)) === '{"r":0,"c":2}');

// Satırı uzat
const hOnce = u.rect.h;
dene("satır uzar", T.satiriUzat(u, 0, 80) === true && yakin(u.rowH[0] * u.rect.h, 80, 1e-6) && u.rect.h > hOnce);
dene("kısa değer satırı kısaltmaz", T.satiriUzat(u, 0, 10) === false);

// Tab sırası
dene("Tab sağa geçer", JSON.stringify(T.sonrakiHucre(u, 0, 1)) === '{"r":0,"c":2}');
dene("satır sonunda alt satıra iner", JSON.stringify(T.sonrakiHucre(u, 0, 2)) === '{"r":1,"c":0}');
dene("son hücrede null (yeni satır açılır)", T.sonrakiHucre(u, 1, 2) === null);
dene("⇧Tab geri gider", JSON.stringify(T.sonrakiHucre(u, 1, 0, true)) === '{"r":0,"c":2}');
dene("ilk hücrede ⇧Tab null", T.sonrakiHucre(u, 0, 0, true) === null);

// Bozuk veri onarımı
const bozuk = { cells: [["a"], ["b", "c", "d"]], colW: [1], rowH: null, rect: { x: 0, y: 0, w: 90, h: 40 } };
T.tabloDuzelt(bozuk);
dene("bozuk veri dikdörtgene tamamlanır", bozuk.cells.every((r) => r.length === 3) && bozuk.cells[0][0] === "a" && bozuk.cells[0][2] === "");
dene("bozuk oranlar eşitlenir", bozuk.colW.length === 3 && bozuk.rowH.length === 2 && yakin(toplam(bozuk.colW), 1));

// Sarma (1 karakter = 10 px)
const olc = (s) => s.length * 10;
dene("kelimeler satıra sarılır", JSON.stringify(T.metniSar(olc, "bir iki üç", 70)) === '["bir iki","üç"]');
dene("satır sonları korunur", JSON.stringify(T.metniSar(olc, "a\nb", 100)) === '["a","b"]');
dene("uzun kelime bölünür", JSON.stringify(T.metniSar(olc, "abcdefgh", 30)) === '["abc","def","gh"]');

// Tuvale çizim: çizim kayıtlı veriyi değiştirmez, hücre metni yazılır
const yazilan = [];
const sahte = new Proxy({}, { get: (_, k) => (k === "measureText" ? (s) => ({ width: s.length * 8 }) : k === "fillText" ? (s) => yazilan.push(s) : () => {}), set: () => true });
const cizilen = yeni(2, 2);
cizilen.cells[0][0] = "Başlık";
cizilen.cells[1][1] = "değer";
delete cizilen.rowH;
const once = JSON.stringify(cizilen);
T.tabloCiz(sahte, cizilen);
dene("çizim veriyi değiştirmez", JSON.stringify(cizilen) === once);
dene("hücre metinleri çizilir", yazilan.includes("Başlık") && yazilan.includes("değer"));

console.log(hata ? `\n${hata} test BAŞARISIZ` : "\nHepsi geçti");
process.exit(hata ? 1 : 0);
