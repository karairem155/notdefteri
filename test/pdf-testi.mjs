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

console.log(hata ? `\n${hata} hata` : "\nHepsi geçti");
process.exit(hata ? 1 : 0);
