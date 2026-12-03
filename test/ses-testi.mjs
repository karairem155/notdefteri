// Ses paketi (web/js/ses.js, arama.js transkript araması) testi.
// Çalıştır (repo kökünden):  node test/ses-testi.mjs
// Hepsi ✓ olmalı.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const kok = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const oku = (...p) => fs.readFileSync(path.join(kok, ...p), "utf8");
const sesSrc = oku("web", "js", "ses.js");
const aramaSrc = oku("web", "js", "arama.js");

// ses.js ve arama.js arayüz dosyalarını içe aktarıyor (DOM): saf işlevler kesilip yükleniyor.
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
const sabit = sesSrc.slice(sesSrc.indexOf("const SES_UZANTILARI"), sesSrc.indexOf("\n", sesSrc.indexOf("const SES_UZANTILARI")));
const S = new Function(sabit + "\n" + ["sesTuruBul", "uzantiBul", "paylasimAdi", "metniParcala", "sesleriSirala", "etkinSatir", "tanimaSonucuIsle"].map((a) => kes(sesSrc, a)).join("\n")
  + "\nreturn { sesTuruBul, uzantiBul, paylasimAdi, metniParcala, sesleriSirala, etkinSatir, tanimaSonucuIsle };")();
const katlaSabit = aramaSrc.slice(aramaSrc.indexOf("const KATLA"), aramaSrc.indexOf("\n", aramaSrc.indexOf("const KATLA")));
const A = new Function(katlaSabit + "\n" + kes(aramaSrc, "katla") + "\n" + kes(aramaSrc, "transkriptParcalari") + "\nreturn { katla, transkriptParcalari };")();

let hata = 0;
const dene = (ad, kosul) => { console.log((kosul ? "✓ " : "✗ ") + ad); if (!kosul) hata++; };

// ---- 5.5 içe aktarma: ses dosyası tanıma ----
dene("mp3 (audio/mpeg) ses sayılır", S.sesTuruBul("ders.mp3", "audio/mpeg")?.tur === "audio/mpeg");
dene("türü boş m4a (iOS Dosyalar) uzantıdan audio/mp4", S.sesTuruBul("Kayıt 12.m4a", "")?.tur === "audio/mp4");
dene("video/mp4 olarak gelen .m4a ses sayılır", S.sesTuruBul("not.M4A", "video/mp4")?.uzanti === "m4a");
dene("türü boş wav", S.sesTuruBul("a.wav", "")?.tur === "audio/wav");
dene("octet-stream mp3", S.sesTuruBul("a.mp3", "application/octet-stream")?.tur === "audio/mpeg");
dene("gerçek video (.mp4 video/mp4) ses değil", S.sesTuruBul("film.mp4", "video/mp4") === null);
dene("PDF ses değil", S.sesTuruBul("x.pdf", "application/pdf") === null);
dene("uzantısız, türsüz dosya ses değil", S.sesTuruBul("dosya", "") === null);

// ---- paylaşım dosya adı ----
dene("uzantı: audio/mp4 → m4a", S.uzantiBul("audio/mp4") === "m4a");
dene("uzantı: audio/webm;codecs=opus → webm", S.uzantiBul("audio/webm;codecs=opus") === "webm");
dene("uzantı: audio/mpeg → mp3", S.uzantiBul("audio/mpeg") === "mp3");
const tarih = new Date(2026, 11, 3, 9, 5);
dene("kayıt adı tarihli", S.paylasimAdi({}, "audio/mp4", tarih) === "Sesli not 2026-12-03 09.05.m4a");
dene("içe aktarılan kendi adıyla", S.paylasimAdi({ ad: "Biyoloji dersi.mp3" }, "audio/mpeg") === "Biyoloji dersi.mp3");
dene("adda yasak karakter temizlenir", S.paylasimAdi({ ad: "a/b:c.wav" }, "audio/wav") === "a b c.wav");

// ---- 13.3 sesli okuma: metni parçalama ----
dene("boş metin parça vermez", S.metniParcala("   ").length === 0);
dene("yapılacak işaretleri okunmaz", S.metniParcala("[ ] süt al\n[x] ekmek al").join(" ") === "süt al ekmek al");
const uzun = "Bu birinci cümle. ".repeat(30);
const parcalar = S.metniParcala(uzun, 180);
dene("uzun metin 180 harfi aşmayan parçalara bölünür", parcalar.length > 2 && parcalar.every((p) => p.length <= 180));
dene("bölünen metin kayıpsız", parcalar.join(" ").replace(/\s+/g, " ") === uzun.trim().replace(/\s+/g, " "));
const tekCumle = ("kelime ").repeat(80).trim();
const tp = S.metniParcala(tekCumle, 100);
dene("noktasız uzun cümle kelime sınırından bölünür", tp.every((p) => p.length <= 100) && tp.every((p) => !p.startsWith("elime")));

// ---- ses sıralaması ----
const sirali = S.sesleriSirala([{ name: "Samantha", lang: "en-US", localService: true }, { name: "Cem", lang: "tr-TR", localService: false }, { name: "Yelda", lang: "tr-TR", localService: true }]);
dene("Türkçe sesler başta, cihazdaki önce", sirali.map((v) => v.name).join(",") === "Yelda,Cem,Samantha");
dene("tr_TR biçimi de Türkçe", S.sesleriSirala([{ name: "B", lang: "en" }, { name: "A", lang: "tr_TR" }])[0].name === "A");

// ---- 5.2 canlı yazı: tanıma sonuçları ----
const d = { parcalar: [], gecici: null };
S.tanimaSonucuIsle(d, [{ metin: "foto", kesin: false }], 1000, 1500);
dene("ara sonuç geçici, zamanı ilk duyulduğu an", d.gecici && d.gecici.t === 500 && d.gecici.metin === "foto" && d.parcalar.length === 0);
S.tanimaSonucuIsle(d, [{ metin: "fotosentez ", kesin: true }], 1000, 2600);
dene("kesin sonuç parçaya geçer, zaman başlangıç anı", d.parcalar.length === 1 && d.parcalar[0].t === 500 && d.parcalar[0].metin === "fotosentez" && d.gecici === null);
S.tanimaSonucuIsle(d, [{ metin: "klorofil", kesin: true }, { metin: "yeşil", kesin: false }], 1000, 4000);
dene("bir olayda kesin + geçici", d.parcalar.length === 2 && d.parcalar[1].t === 3000 && d.gecici.metin === "yeşil");
S.tanimaSonucuIsle(d, [{ metin: "   ", kesin: true }], 1000, 5000);
dene("boş kesin sonuç parça eklemez", d.parcalar.length === 2);

// ---- transkript satırı ----
const tk = [{ t: 0, metin: "a" }, { t: 2000, metin: "b" }, { t: 5000, metin: "c" }];
dene("o anki satır", S.etkinSatir(tk, 2500) === 1 && S.etkinSatir(tk, 5000) === 2 && S.etkinSatir(tk, 0) === 0);
dene("ilk parçadan önce -1", S.etkinSatir([{ t: 800, metin: "x" }], 100) === -1);
dene("boş transkript -1", S.etkinSatir(undefined, 100) === -1);
// Satıra dokununca ses t-0,3 sn'den başlar; vurgu yine o satırda olmalı (ileriye bakış > 300 ms).
const ileri = Number((/currentTime \* 1000 \+ (\d+)\)/.exec(sesSrc) || [])[1]);
dene("satıra atlayınca vurgu o satırda (ileriye bakış > 300 ms)", ileri > 300 && S.etkinSatir(tk, 2000 - 300 + ileri) === 1);

// ---- defterde arama: transkript ----
const sayfa = { objects: [
  { kind: "audio", id: "s1", transkript: [{ t: 1200, metin: "Fotosentez" }, { t: 4000, metin: "  " }, { t: 6000, metin: "Öğrenci soruyor" }] },
  { kind: "text", text: "yazı", transkript: [{ t: 0, metin: "yok sayılır" }] },
  { kind: "audio", id: "s2" }
] };
const tpar = A.transkriptParcalari(sayfa);
dene("yalnız ses notlarının dolu bölümleri", tpar.length === 2 && tpar.every((p) => p.sesId === "s1"));
dene("Türkçe harf farkı yok sayılır (ogrenci → Öğrenci)", A.katla(tpar[1].metin).includes(A.katla("ogrenci")));
dene("sayfa nesnesiz de çalışır", A.transkriptParcalari({}).length === 0);

// ---- bağlantılar: kalıcı ayar, önbellek, sayfa ----
const storeSrc = oku("web", "js", "store.js");
const ayarlar = storeSrc.slice(storeSrc.indexOf("const DEFAULT_SETTINGS"), storeSrc.indexOf("};", storeSrc.indexOf("const DEFAULT_SETTINGS")));
for (const k of ["sesTranskript", "okumaHizi", "okumaSesi", "sesHizi"]) dene(`DEFAULT_SETTINGS'te ${k} (yoksa load() okumaz)`, new RegExp("\\b" + k + ":").test(ayarlar));
const sw = oku("web", "sw.js");
dene("sw.js SHELL: ses.js ve ses.css", sw.includes('"./js/ses.js"') && sw.includes('"./css/ses.css"'));
const html = oku("web", "index.html");
dene("index.html: ses.css ve ses dosyası seçici", html.includes('href="./css/ses.css"') && /id="file-audio"[^>]*accept="audio\/\*/.test(html));
const editorSrc = oku("web", "js", "editor.js");
dene("editor.js ses bölümünü ses.js'e bağlıyor", editorSrc.includes('from "./ses.js"') && editorSrc.includes("sesKur({") && !editorSrc.includes("new MediaRecorder("));
dene("ses.js varlık koruması kayıtlı", /store\.varlikKoru\(/.test(sesSrc));
dene("ses notu dosyası temizlikte sayılıyor (object.asset)", /for \(const object of page\.objects\) if \(object\.asset\) used\.add/.test(storeSrc));

// ---- canlı yazı ve sesli okuma dürüstlüğü ----
const canliBas = sesSrc.slice(sesSrc.indexOf("function canliYaziBaslat("), sesSrc.indexOf("function canliYaziBitir("));
dene("canlı yazı: kaydın ses izi mute/ended olunca durur ve uyarır", /getAudioTracks\(\)\[0\]/.test(canliBas) && canliBas.includes('addEventListener("mute"') && canliBas.includes('addEventListener("ended"') && /o\.tanima\.abort\(\)/.test(canliBas));
dene("canlı yazı: audio-capture hatasında \"ses kaydı sürüyor\" denmez", (() => {
  const i = canliBas.indexOf('e.error === "audio-capture"');
  return i > 0 && !canliBas.slice(i, canliBas.indexOf("}", i)).includes("ses kaydı sürüyor");
})());
const okumaParca = kes(sesSrc.replace("function okumaParcasi(", "export function okumaParcasi("), "okumaParcasi");
dene("sesli oku: dışarıdan interrupted/canceled çubuğu kapatır (takılı kalmaz)", /soz\.onerror = [^\n]*okumayiDurdur\(\); \};/.test(okumaParca) && !/"canceled"\) return;/.test(okumaParca));

console.log(hata ? `\n${hata} hata` : "\nHepsi tamam");
process.exit(hata ? 1 : 0);
