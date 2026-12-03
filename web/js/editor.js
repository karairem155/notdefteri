// Editör (05-NotEditoru.png, 04-CiftSayfa.png). Lacivert masa, krem kağıt, altta koyu tezgah.
// Sayfa katmanları (alttan üste): şablon → nesneler (fotoğraf/çıkartma/post-it) → çizim → örtüler.
// Kipler: çizim / buzlu kalem (örtü katmanı çizgiyi buzlu şerit yapar) / nesne düzenleme.
import { renderPageCanvas as renderPageCanvasShared, spillFor, alanKutusu, alanOlcegi, alanKirp } from "./pagerender.js";
import { store, TOOLS, uid, COVER_PRESETS, SEKME_TURLERI } from "./store.js";
import { h, svgIcon, iconButton, openModal, closeModal, actionSheet, promptDialog, confirmDialog, toast, pickFile, pickFiles, formatPt, pressable, popoverMenu } from "./ui.js";
import { renderBackground, paintPaper, drawImageURL, pdfPageImage, pdfTextLines, pdfTextItems, pdfNotlari, PAPER_COLOR } from "./paper.js";
import { metinKatmaniKur, metinSeciminiBirak, pdfBaglantilariniBagla, isaretCubuguBagla, secimParcalari, satirlaraBirlestir, isaretCizgileri, hedefSayfa, eylemSirasi, formKatmaniKur, formYaziKutusu, formIsaretKutusu, formAlanKimligi, formIlkMetni } from "./pdfbag.js";
import { pomodoroBaslat, pomodoroAcik, pomodoroKapat, pomodoroHapi } from "./pomodoro.js";
import { InkCanvas, drawStroke, renderStrokesToDataURL, orderForDrawing, strokeHits, desenYenilemeBagla, gecmiseEkle, gecmisVarliklari, sayfaAnligi, anligiYukle, CIZGILI_UCLAR } from "./ink.js";
import { openAddPageSheet, openPageSizeSheet, shrinkImage } from "./addpage.js";
import { createCurlFlip, createCoverAnim } from "./curl.js";
import { coverBitmap, coverElement, sameCover, takeCoverOpening, openCoverFit } from "./covers.js";
import { ortuSinifi, desenliMi, EZBER_STILLERI, BANT_RENKLERI } from "./ortu.js";
import { attachEditorGestures, KAYDIR_START, DOUBLE_TAP_MS } from "./gestures.js";
import { penPanel, eraserPanel, shapesPanel, selectionPanel, kementPanel, yaziPanel, favoritesPanel, colorPanel, stickerPanel, mediaPanel, textPanel, pageColorPanel, lazerPanel, colorName, VURGU_RENKLERI } from "./panels.js";
import { exportPanel, dosyalariPaylas } from "./export.js";
import { openStickerMaker } from "./stickermaker.js";
import { ceviriGoster, ceviriKartiKapat, cevir, hedefDil, DILLER } from "./ceviri.js";
import { openNotebookSearch } from "./arama.js";
import { navigate, adresYaz } from "./app.js";
import { kilitAcikMi, kilitAc } from "./kilit.js";
import { koyuKagit } from "./gorunum.js";
import { sesKur, tanimaVar } from "./ses.js";
import { cizgiAyari } from "./sayfaislem.js";
import { tabloOlustur, tabloDuzelt, tabloIzgarasi, izgaraOlcule, hucreBul, satirEkle, satirSil, sutunEkle, sutunSil, satiriUzat, sonrakiHucre, satirSayisi, sutunSayisi, satirYuksekligi } from "./tablo.js";
// P2 nesne/seçim/tuval paketi: kısayollar, yakınlaştırma ve cetvel ölçüsü, sembol kitaplığı, hizalama.
import { kisayolBul, kisayolListesi, komutTutmaIzleyicisi } from "./kisayol.js";
import { onAyarZoom, yuzdeYazisi, sonrakiYuzde, GERCEK_OLCEK, cetvelBirimi, cetvelNumaralari, cetveldekiUzunluk, uzunlukYazisi, kirpYerlesimi } from "./olcu.js";
import { sembolBul, sembolKutusu, sembolCizgileri, imzaCizgileri } from "./semboller.js";
import { hizala, esliGeriKarari, tekTarafliDuzeltme } from "./hizalama.js";

const SVG_NS = "http://www.w3.org/2000/svg";

// Uygulama içi pano: sayfalar ve defterler arasında çizgi/nesne taşımak için (oturum boyunca).
const clipboard = { strokes: [], objects: [] };

// İlk üçü uygulamaya gömülü (web/fonts, @font-face marka.css'te): her cihazda aynı görünür, Türkçe harfleri var.
// Yeni yazı kutusu ve Sesle yaz Playpen Sans ile açılır; var olan kutular kayıtlı yazı tipini korur.
export const TEXT_FONTS = [
  ["'Playpen Sans', 'Comic Sans MS', cursive", "Playpen Sans"],
  ["'Patrick Hand', 'Segoe Print', cursive", "Patrick Hand"],
  ["Kalam, 'Segoe Script', cursive", "Kalam"],
  ["-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif", "Sistem"],
  ["'Bradley Hand', 'Segoe Script', cursive", "El yazısı"],
  ["'Noteworthy', 'Comic Sans MS', cursive", "Defter"],
  ["'Marker Felt', 'Segoe Print', fantasy", "Keçeli"],
  ["'Snell Roundhand', 'Brush Script MT', cursive", "Süslü"],
  ["'Chalkduster', 'Segoe Print', fantasy", "Tebeşir"],
  ["Georgia, 'Times New Roman', serif", "Kitap"]
];
const VARSAYILAN_YAZI_TIPI = TEXT_FONTS[0][0];
// Yazı tipi kaydedilmemiş eski kutular eskiden olduğu gibi "El yazısı" ile görünsün.
const ESKI_YAZI_TIPI = "'Bradley Hand', 'Segoe Script', cursive";

/** Metni anında çevirip kartta gösterir (eski adıyla; nesne menüsü ve panel kullanıyor). */
export function openTranslate(text, kutu = null) {
  const clean = (text || "").trim();
  if (!clean) { toast("Çevrilecek metin yok."); return; }
  ceviriGoster(clean, kutu);
}

/** Çeviri penceresi: yaz (klavye ya da Apple Pencil ile Scribble), dili seç; yazarken çevrilir. */
export function openTranslateDialog(initial = "") {
  const area = h("textarea", { class: "text-input", rows: "4", placeholder: "Çevrilecek metni buraya yaz (Apple Pencil ile de yazabilirsin)", style: { fontFamily: "'Bradley Hand', 'Segoe Script', cursive", fontSize: "20px", resize: "vertical" } }, initial);
  const select = h("select", { class: "select", "aria-label": "Hedef dil" }, ...DILLER.map(([code, name]) => h("option", { value: code }, name)));
  select.value = hedefDil();
  const sonuc = h("div", { class: "ceviri-diyalog-sonuc" });
  let zamanlayici = 0, no = 0;
  const guncelle = () => {
    clearTimeout(zamanlayici);
    zamanlayici = setTimeout(async () => {
      const metin = area.value.trim();
      const benim = ++no;
      if (!metin) { sonuc.textContent = ""; return; }
      sonuc.classList.add("yukleniyor"); sonuc.textContent = "Çevriliyor…";
      try {
        const r = await cevir(metin, select.value);
        if (benim === no) { sonuc.classList.remove("yukleniyor", "hata"); sonuc.textContent = r.metin; }
      } catch (_) {
        if (benim === no) { sonuc.classList.remove("yukleniyor"); sonuc.classList.add("hata"); sonuc.textContent = "Çeviri alınamadı. İnternet bağlantını kontrol et."; }
      }
    }, 450);
  };
  area.addEventListener("input", guncelle);
  select.addEventListener("change", () => { try { localStorage.setItem("notdefteri.translateTo", select.value); } catch (_) {} guncelle(); });
  openModal(h("div", { class: "dialog", style: { width: "min(520px, 100%)" } },
    h("h3", {}, "Çeviri"),
    h("p", {}, "Yazdıkça çevrilir. Sayfadaki el yazısını çevirmek için buraya kalemle yeniden yaz; iPad onu metne çevirir."),
    area,
    h("div", { class: "panel-row", style: { color: "var(--muted)" } }, h("label", {}, "Hedef dil"), select),
    sonuc,
    h("div", { class: "dialog-buttons" },
      h("button", { class: "btn", type: "button", onTap: closeModal }, "Kapat"),
      h("button", { class: "btn primary", type: "button", onTap: () => {
        if (!sonuc.textContent || sonuc.classList.contains("hata") || sonuc.classList.contains("yukleniyor")) return;
        navigator.clipboard.writeText(sonuc.textContent).then(() => toast("Çeviri kopyalandı")).catch(() => toast("Kopyalanamadı"));
      } }, "Çeviriyi kopyala"))
  ));
  if (initial) guncelle();
  setTimeout(() => area.focus(), 50);
}

/**
 * Defterin en son açık olan sayfası.
 *
 * Oturumla sınırlı değil: uygulama kapanıp açılsa da defter bıraktığın yerden
 * devam etsin diye kalıcı saklanıyor.
 */
function sonSayfaYaz(notebookId, pageId) {
  try {
    localStorage.setItem("notdefteri.sonSayfa." + notebookId, pageId);
    // Ana sayfadaki "Kaldığın yerden devam et" ve "Son açılanlar" için.
    const liste = JSON.parse(localStorage.getItem("notdefteri.sonAcilanlar") || "[]").filter((g) => g.id !== notebookId);
    liste.unshift({ id: notebookId, sayfa: pageId, zaman: Date.now() });
    localStorage.setItem("notdefteri.sonAcilanlar", JSON.stringify(liste.slice(0, 8)));
  } catch (_) { /* özel kip */ }
}
function sonSayfaOku(notebookId) {
  try { return localStorage.getItem("notdefteri.sonSayfa." + notebookId); } catch (_) { return null; }
}

/** Bu oturumda açılmış defterler: hızlı geçiş için (Paper'daki gibi birden çok defter). */
function openNotebooks() {
  try { return JSON.parse(sessionStorage.getItem("notdefteri.open") || "[]"); } catch (_) { return []; }
}
function rememberOpen(notebookId, pageId) {
  // Sıra açılış sırası (defter sekmeleri Chrome gibi yerinde dursun); var olanın yalnız sayfası güncellenir.
  const list = openNotebooks();
  const i = list.findIndex((o) => o.id === notebookId);
  if (i >= 0) list[i] = { id: notebookId, pageId }; else list.push({ id: notebookId, pageId });
  while (list.length > 10) list.splice(list.findIndex((o) => o.id !== notebookId), 1);
  try { sessionStorage.setItem("notdefteri.open", JSON.stringify(list)); } catch (_) { /* özel kip */ }
}

/**
 * Kalem kutusundaki dikey kalem çizimi (A yönü, Apple Notlar gibi): beyaz gövde,
 * üstte araca göre uç, gövdede renk bandı. 32×104; alt kısmı kutunun içinde kalıyor.
 */
let cubukSayac = 0;
/** Uç tipi → kalem çizimi. */
export const CUBUK_TURU = { pen: "kalem", fineliner: "fineliner", dolma: "dolma", kaligrafi: "kaligrafi", firca: "firca", sulu: "sulu", yagli: "yagli", sim: "sim", pencil: "kursun", highlighter: "fosforlu", desen: "desen", frosted: "buzlu" };
export function kalemCubugu(tur, renk = "#172A45") {
  const id = "kc" + (++cubukSayac);
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 32 104");
  svg.setAttribute("width", "32");
  svg.setAttribute("height", "104");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "kk-cizim");
  const cizgi = 'stroke="rgba(23,42,69,0.16)" stroke-width="0.6"';
  // Gövdenin yuvarlaklığı: kenarlar koyu, solda ışık.
  const defs = `<defs>
    <linearGradient id="${id}g" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stop-color="#d5d9e0"/><stop offset="0.3" stop-color="#ffffff"/><stop offset="0.62" stop-color="#f3f4f7"/><stop offset="1" stop-color="#c9ced7"/>
    </linearGradient>
    <linearGradient id="${id}a" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stop-color="#d9b98a"/><stop offset="0.35" stop-color="#f3dcb4"/><stop offset="1" stop-color="#cfa974"/>
    </linearGradient>
    <linearGradient id="${id}m" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stop-color="#a9afba"/><stop offset="0.35" stop-color="#e9ecf1"/><stop offset="1" stop-color="#9aa1ad"/>
    </linearGradient>
  </defs>`;
  const govde = (y = 38) => `<rect x="5" y="${y}" width="22" height="${110 - y}" rx="3.5" fill="url(#${id}g)" ${cizgi}/>`;
  const bant = (y = 52, op = 1) => `<rect x="5.3" y="${y}" width="21.4" height="4.5" fill="${renk}" opacity="${op}"/>`;
  const parca = {
    // İnce uçlu kalem: konik gövde, renkli uç.
    kalem: () => govde() + `<path d="M5 38 L12.8 13 H19.2 L27 38 Z" fill="url(#${id}g)" ${cizgi}/>`
      + `<path d="M12.8 13 L16 3.5 L19.2 13 Z" fill="${renk}"/>` + bant(),
    // Fosforlu: kısa yaka, eğik kesik uç.
    fosforlu: () => govde(36) + `<rect x="7.5" y="22" width="17" height="15" rx="2" fill="url(#${id}g)" ${cizgi}/>`
      + `<path d="M9.5 22.5 V12 L22.5 5 V22.5 Z" fill="${renk}" opacity="0.92"/>` + bant(50, 0.9),
    // Kurşun: ahşap koni, grafit uç.
    kursun: () => govde() + `<path d="M5 38 L16 5 L27 38 Z" fill="url(#${id}a)"/>`
      + `<path d="M5 38 q2.75 -2.6 5.5 0 q2.75 -2.6 5.5 0 q2.75 -2.6 5.5 0 q2.75 -2.6 5.5 0 Z" fill="url(#${id}g)"/>`
      + `<path d="M13.1 13.7 L16 5 L18.9 13.7 Z" fill="${renk}"/>` + bant(),
    // Fineliner: ince uzun metal uç.
    fineliner: () => govde() + `<path d="M5 38 L11.5 18 H20.5 L27 38 Z" fill="url(#${id}g)" ${cizgi}/>`
      + `<rect x="13.2" y="9" width="5.6" height="9.5" rx="1" fill="url(#${id}m)"/><rect x="15" y="3" width="2" height="6.5" rx="1" fill="${renk}"/>` + bant(),
    // Dolma kalem: koyu gövde, metal uç, ortasında yarık ve delik.
    dolma: () => `<rect x="5" y="36" width="22" height="74" rx="3.5" fill="#2b3038"/><rect x="8" y="37" width="3" height="70" rx="1.5" fill="rgba(255,255,255,0.2)"/>`
      + `<path d="M8 36 H24 L20.5 25 H11.5 Z" fill="#2b3038"/><path d="M11.2 25 H20.8 C20.4 18 17.4 10 16 3 C14.6 10 11.6 18 11.2 25 Z" fill="url(#${id}m)" ${cizgi}/>`
      + `<path d="M16 5 V17" stroke="#5c6472" stroke-width="0.8"/><circle cx="16" cy="18" r="1.4" fill="#5c6472"/><rect x="5" y="50" width="22" height="4.5" fill="${renk}"/>`,
    // Kaligrafi: koyu ahşap sap, metal bilezik, geniş düz kesik uç; kesik kenarda mürekkep.
    kaligrafi: () => `<rect x="5" y="38" width="22" height="72" rx="3.5" fill="#4a3a30"/><rect x="8" y="39" width="3" height="68" rx="1.5" fill="rgba(255,255,255,0.18)"/>`
      + `<rect x="6" y="31" width="20" height="8.5" rx="1.2" fill="url(#${id}m)" ${cizgi}/><path d="M9 31.5 L10.6 11 H21.4 L23 31.5 Z" fill="url(#${id}m)" ${cizgi}/>`
      + `<path d="M10.6 11 L11.4 5.6 H20.6 L21.4 11 Z" fill="url(#${id}m)" ${cizgi}/><rect x="11.4" y="3.4" width="9.2" height="2.6" rx="0.4" fill="${renk}"/>`
      + `<path d="M16 6 V19.5" stroke="#5c6472" stroke-width="0.8"/><circle cx="16" cy="21.3" r="1.3" fill="#5c6472"/><rect x="5" y="50" width="22" height="4.5" fill="${renk}"/>`,
    // Fırça: metal bilezik, sivrilen kıl.
    firca: () => govde(40) + `<path d="M7 40 L9 28 H23 L25 40 Z" fill="url(#${id}m)"/>`
      + `<path d="M9 28.5 C7.4 19 13.5 13 16 3 C18.5 13 24.6 19 23 28.5 Z" fill="${renk}"/><path d="M13 26 C12.4 20 14.6 15 16 9" fill="none" stroke="rgba(255,255,255,0.3)" stroke-width="1.1" stroke-linecap="round"/>` + bant(54),
    // Sulu boya: dolgun yuvarlak fırça, saydam ıslak kıl, ucunda koyu boya; yanında su damlası.
    sulu: () => govde(42) + `<path d="M7 42 L8.4 30 H23.6 L25 42 Z" fill="url(#${id}m)"/>`
      + `<path d="M8.6 30.5 C5.6 22 10.6 15 16 3.5 C21.4 15 26.4 22 23.4 30.5 Z" fill="${renk}" opacity="0.45"/>`
      + `<path d="M12.2 20 C12.6 14 14.6 9.5 16 3.5 C17.4 9.5 19.4 14 19.8 20 C17.6 21.8 14.4 21.8 12.2 20 Z" fill="${renk}" opacity="0.85"/>`
      + `<path d="M26.6 11 c1.5 2.1 2.1 3.3 2.1 4.2 a2.1 2.1 0 0 1 -4.2 0 c0 -0.9 0.6 -2.1 2.1 -4.2 Z" fill="${renk}" opacity="0.5"/>` + bant(56, 0.55),
    // Yağlı boya: ahşap sap, metal bilezik, yassı doğal kıl; ucunda kalın boya.
    yagli: () => `<rect x="5" y="40" width="22" height="70" rx="3.5" fill="#8a5a3c"/><rect x="8" y="41" width="3" height="66" rx="1.5" fill="rgba(255,255,255,0.2)"/>`
      + `<path d="M6 41 L7 27 H25 L26 41 Z" fill="url(#${id}m)" ${cizgi}/>`
      + `<path d="M7.6 27.5 L8.4 8.5 Q16 5.6 23.6 8.5 L24.4 27.5 Z" fill="#eadfca"/>`
      + `<path d="M8.3 15 L8.4 8.5 Q16 5.6 23.6 8.5 L23.7 15 Q19 17.6 15 15.6 Q11 17.4 8.3 15 Z" fill="${renk}"/>`
      + `<path d="M11.5 17 V27M14.5 16.5 V27M17.5 16.8 V27M20.5 17 V27" stroke="rgba(90,70,40,0.25)" stroke-width="0.6"/><rect x="5" y="52" width="22" height="4.5" fill="${renk}"/>`,
    // Sim kalem: konik uç, renkli uç ve bant üstünde parıltılar, ucun yanında yıldız.
    sim: () => govde() + `<path d="M5 38 L12.8 13 H19.2 L27 38 Z" fill="url(#${id}g)" ${cizgi}/>`
      + `<path d="M12.8 13 L16 3.5 L19.2 13 Z" fill="${renk}"/><rect x="5.3" y="50" width="21.4" height="7" fill="${renk}"/>`
      + `<g fill="#fff"><circle cx="9" cy="52" r="0.8"/><circle cx="14" cy="55" r="0.6"/><circle cx="18.5" cy="51.6" r="0.9"/><circle cx="23" cy="54.6" r="0.7"/><circle cx="15.6" cy="9.5" r="0.6"/></g>`
      + `<path d="M25 4 L25.8 7.2 L29 8 L25.8 8.8 L25 12 L24.2 8.8 L21 8 L24.2 7.2 Z" fill="${renk}" opacity="0.85"/>`,
    // Desen: damga başlıklı kalem, kalp.
    desen: () => govde(40) + `<rect x="7" y="31" width="18" height="10" rx="2" fill="url(#${id}m)"/>`
      + `<path d="M16 29 C5 21.5 7.5 11.5 12.4 12.2 C14.5 12.5 15.6 14.2 16 15.6 C16.4 14.2 17.5 12.5 19.6 12.2 C24.5 11.5 27 21.5 16 29 Z" fill="${renk}"/>` + bant(54),
    // Buzlu kalem: yarı saydam geniş uç, kar tanesi.
    buzlu: () => govde(38) + `<rect x="6.5" y="9" width="19" height="29" rx="4" fill="#dfeaf6" opacity="0.92" ${cizgi}/><path d="M9 12.5 V33" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity="0.85"/>`
      + `<g stroke="#7fa3c7" stroke-width="1.2" stroke-linecap="round"><path d="M16.5 17.5V29.5M11.3 20.5L21.7 26.5M11.3 26.5L21.7 20.5"/></g>`,
    // Silgi: yuvarlak pembe başlık, metal bilezik.
    silgi: () => govde(40) + `<path d="M6.5 35 V22 a9.5 9.5 0 0 1 19 0 V35 Z" fill="#f4bccb"/>`
      + `<path d="M8.5 22 a7.5 7.5 0 0 1 5 -7" fill="none" stroke="rgba(255,255,255,0.6)" stroke-width="1.6" stroke-linecap="round"/>`
      + `<rect x="5" y="34" width="22" height="7" rx="1" fill="url(#${id}m)"/>`,
    // Kement: koni ve kesik çizgili ilmek.
    kement: () => govde() + `<path d="M5 38 L12.8 13 H19.2 L27 38 Z" fill="url(#${id}g)" ${cizgi}/>`
      + `<path d="M12.8 13 L16 3.5 L19.2 13 Z" fill="#8a919e"/>`
      + `<ellipse cx="16" cy="27" rx="6.6" ry="3.6" fill="none" stroke="#6e7684" stroke-width="1.1" stroke-dasharray="2 1.7"/>`,
    // Lazer işaretçi: koyu sunum kalemi başlığı, ucunda parlayan ışık.
    lazer: () => govde(40) + `<path d="M6 41 L9 22 H23 L26 41 Z" fill="#2b3038"/><rect x="10.5" y="25" width="11" height="2.2" rx="1.1" fill="rgba(255,255,255,0.22)"/>`
      + `<circle cx="16" cy="13" r="8.5" fill="${renk}" opacity="0.18"/><circle cx="16" cy="13" r="5.4" fill="${renk}" opacity="0.35"/>`
      + `<circle cx="16" cy="13" r="3.2" fill="${renk}"/><circle cx="15.1" cy="12.1" r="1.1" fill="#fff" opacity="0.9"/>`,
    // Cetvel: düz şerit, çentikler.
    // Şekiller ve cetvel: cetvelin üstünde üçgen ve daire (yalnız cetvel çizilince "şekiller" bulunamıyordu).
    cetvel: () => `<rect x="5.5" y="16" width="21" height="94" rx="2" fill="url(#${id}g)" ${cizgi}/>`
      + `<path d="M4 15 L11.5 2.5 L19 15 Z" fill="none" stroke="#5b6472" stroke-width="1.5" stroke-linejoin="round"/><circle cx="22" cy="10" r="5" fill="none" stroke="#5b6472" stroke-width="1.5"/>`
      + `<path d="M5.5 24h6M5.5 30h3.5M5.5 36h6M5.5 42h3.5M5.5 48h6M5.5 54h3.5M5.5 60h6" stroke="#7d8594" stroke-width="0.9" stroke-linecap="round"/>`
  };
  svg.innerHTML = defs + (parca[tur] || parca.kalem)();
  return svg;
}

/**
 * Editör.
 *
 * `opts.split` verilirse defter yan yana iki bölmeden birinde duruyor: geri
 * tuşu bölmeyi kapatıyor, adres çubuğuna sayfa yazılmıyor (yan yana adresi
 * bozulmasın) ve klavye kısayolları yalnız etkin bölmede çalışıyor.
 */
export function renderEditor(root, notebookId, initialPageId, opts = {}) {
  const bolme = !!opts.split;
  const notebook = store.notebook(notebookId);
  // Adreste sayfa varsa o, yoksa en son açık olan sayfa; hiçbiri yoksa ilk sayfa.
  const hatirlanan = sonSayfaOku(notebookId);
  let selectedPageId = (initialPageId && notebook.pages.some((p) => p.id === initialPageId)) ? initialPageId
    : (hatirlanan && notebook.pages.some((p) => p.id === hatirlanan)) ? hatirlanan
    : notebook.pages[0].id;
  const defaultPen = store.defaultPen;
  let tool = { tool: defaultPen.tool, color: defaultPen.color, width: defaultPen.width, alpha: defaultPen.alpha == null ? 1 : defaultPen.alpha };
  if (defaultPen.tool === "desen") tool.desen = defaultPen.desen || "kalp";
  const toolMemory = {};         // "pen" / "highlighter" grubu için son ayarlar
  let recording = null;          // sesli not kaydı (MediaRecorder)
  let dinleyici = null;          // Sesle yaz: konuşma tanıma (alt çubuk ve şerit erken okuyor, burada tanımlı)
  let editingObjects = false;
  let selectedObjectId = null;
  let activeInk = null;
  // Geri Al'ın bağlı olduğu sayfa (en son yazılan / değişen). Dikey kaydırmada kaydırmak bunu değiştirmez;
  // tuvali sökülse de kalır, Geri Al önce o sayfaya kaydırır (bkz. geriIleri).
  let geriSayfa = null;
  let liveBand = null;
  const inks = new Map();
  // Sayfa başına geri al / ileri al yığınları (pageId -> { undo, redo }). Tuvaller renderStage'de
  // yeniden yaratılıyor; geçmiş burada durduğu için sayfa çevirip dönünce ya da yazı kutusu/nesne
  // ekleyince silinmiyor. Defterden çıkınca (editör kapanınca) biter.
  const gecmisler = new Map();
  const GECMIS_SAYFA = 30;
  // Listeye (ve 30 sayfalık sınırın sırasına) yalnız gerçekten değişen sayfa girer: dikey kaydırmada
  // ekrandan geçen her sayfa için yığın açılınca 40 sayfa kaydırmak yazılan sayfaların geçmişini siliyordu.
  const gecmisAl = (pageId, yigin = null) => {
    let g = gecmisler.get(pageId);
    if (g) gecmisler.delete(pageId);
    g = yigin || g || { undo: [], redo: [] };
    gecmisler.set(pageId, g);   // en sona: en son kullanılan
    while (gecmisler.size > GECMIS_SAYFA) gecmisler.delete(gecmisler.keys().next().value);
    return g;
  };
  /** Tuval kurulurken: varsa sayfanın yığını, yoksa listeye girmeyen boş yığın (ilk değişiklikte girer). */
  const gecmisBak = (pageId) => gecmisler.get(pageId) || { undo: [], redo: [] };
  // Geçmiş birleşik (v118): bir adım mürekkep + nesneler + buzlu örtüler (ink.js sayfaAnligi).
  // Nesne değişikliğinden ÖNCE nesneAdimi(sayfa) çağrılır; Geri Al sırası kullanıcının sırasıyla aynı.
  // Silinip geçmişte duran fotoğrafın/ses notunun dosyası editör açıkken temizlenmez (geri alınca
  // gelsin); editör kapanınca temizlik yapılır.
  const varlikKorumasiniBirak = store.varlikKoru(() => {
    const kume = new Set();
    for (const g of gecmisler.values()) gecmisVarliklari(g, kume);
    for (const ink of inks.values()) gecmisVarliklari(ink.gecmis, kume);   // listeden düşmüş ama tuvalde duran
    return kume;
  });
  /** Sayfanın geçmiş yığını: tuvali varsa onunki (aynı nesne), yoksa sayfa başına liste. */
  const gecmisYigini = (pageId) => (inks.get(pageId) ? inks.get(pageId).gecmis : gecmisAl(pageId));
  /**
   * Nesne/örtü değişikliğinden ÖNCE: sayfanın şimdiki hâli tek geri-al adımı olarak girer.
   * Geri Al düğmesi o sayfaya döner (çift sayfada en son değişen sayfa). Konan adım döner.
   */
  function nesneAdimi(pageId) {
    const page = pages().find((p) => p.id === pageId);
    if (!page) return null;
    const g = gecmisYigini(pageId);
    const adim = gecmiseEkle(g, page);
    gecmisAl(pageId, g);
    // Ekrandaki sayfaysa seçili sayfa o olur: ardından gelen renderStage Geri Al'ı yine bu sayfaya bağlar
    // (çift sayfada komşudan taşan nesne değişince de).
    if (inks.get(pageId)) { activeInk = inks.get(pageId); selectedPageId = pageId; geriSayfa = pageId; }
    renderTopbar();
    return adim;
  }
  /** Hiçbir şey değiştirmeyen adımı geri çeker (yalnız hâlâ en üstteyse). */
  function adimiGeriCek(pageId, adim) {
    const g = gecmisYigini(pageId);
    if (adim && g.undo[g.undo.length - 1] === adim) { g.undo.pop(); renderTopbar(); }
  }
  // Yazı kutusu düzenleme oturumu: her tuş değil, oturumun ilk değişikliği bir adım.
  let yaziAdimi = null;
  // Geri alınınca artan sayaç: kaldırılan yazı kutusunun geç gelen blur'u eski metni geri yazmasın.
  let geriYuklemeNesli = 0;
  // Önceki/sonraki sayfa düğmesi: çevirme animasyonu sürerken gelen ikinci basışın hedefi.
  let bekleyenHedef = null;
  // Sesle eşli not oynatıcısı (ses.js; aşağıda "sesle eşli not" bölümü); mürekkep çizimi erken eriştiği için burada.
  // Bağlam tembel: sahne ve işlevler çağrıldıkları anda okunuyor.
  const ses = sesKur({
    store, notebookId, inks, yaziTipi: VARSAYILAN_YAZI_TIPI,
    nb: () => nb(), stage: () => stage, editorBody: () => editorBody, selectedPage: () => selectedPage(),
    centeredRect: (p, w, hh) => centeredRect(p, w, hh), maxZ: (p) => maxZ(p), formatDuration: (sn) => formatDuration(sn),
    nesneAdimi: (id) => nesneAdimi(id), adimiGeriCek: (id, adim) => adimiGeriCek(id, adim), touchPage: (p) => touchPage(p),
    renderStage: () => renderStage(), renderBench: () => renderBench(), renderBanner: () => renderBanner(),
    addText: (todo) => addText(todo), yaziRengi: () => (isInking() ? tool.color : "#1C1C1E"),
    kayit: () => recording, kayitAyarla: (rec) => { recording = rec; },
    dinleyici: () => dinleyici, dinleyiciAyarla: (t) => { dinleyici = t; }
  });
  const oynatici = ses.oynatici;
  let popover = null;
  let lastPen = { ...tool };     // silgiden sonra dönülecek kalem
  let fitScale = 1;
  let zoom = 1;
  let pan = { x: 0, y: 0 };
  let flipDir = 0;
  const snapshots = new Map();   // pageId -> { version, url, pending }
  const pageVersions = new Map();
  const textLines = new Map();   // pageId -> PDF metin satırları
  let ruler = null;              // { x, y, angle, length, edgeOffset } sayfa koordinatında; null = kapalı
  let okumaModu = false;         // yazı kapalı: kalem sayfayı çevirir/kaydırır, yanlışlıkla iz kalmaz
  let textSelectMode = false;    // PDF metnini seçme (kopyala / çevir / vurgula) kipi
  let formModu = false;          // PDF form alanlarını doldurma kipi (pdfbag.js)
  let isaretCubugu = { gizle() {}, kaldir() {} };   // seçimden işaretleme çubuğu (aşağıda kurulur)
  let editingTextId = null;      // klavye/Scribble ile düzenlenen yazı nesnesi
  // Hücresi yazılan tablo { id, pageId, r, c }: o sayfada çizim katmanı dokunuşu bırakır, hücreler
  // contenteditable olur (klavye ve Apple Pencil Scribble). Dışarı dokununca biter.
  let tabloYazi = null;
  const sonTabloHucresi = new Map();   // tablo id -> son yazılan hücre { r, c } (Tablo menüsü oraya ekler)

  const screen = h("div", { class: "screen screen-dark" });
  const topbar = h("div", { class: "topbar" });
  const editorBody = h("div", { class: "editor-body" });
  const stage = h("div", { class: "spread-stage" });
  const banner = h("div", { class: "mode-banner", hidden: true });
  const bench = h("div", { class: "bench" });
  editorBody.append(stage, banner);
  // Defter sekmeleri (Chrome sekmesi gibi): üst çubuğun hemen altında; editorBody esnek olduğu için
  // şerit görününce sayfa yerleşimi (fit) kalan yüksekliğe göre yapılıyor.
  const sekmeSeridi = h("div", { class: "defter-sekmeleri", role: "tablist", "aria-label": "Açık defterler", hidden: true });
  screen.append(topbar, sekmeSeridi, editorBody, bench);
  root.append(screen);
  // Alt bar paleti: ilk kez, favori kalemlerin renkleriyle başlar; sonra kullandıkça kendi kendine sıralanır.
  if (!store.settings.paletteSeeded) {
    const seed = [...new Set(store.settings.pens.map((p) => p.color.toUpperCase()))];
    store.setSetting("paletteSeeded", true);
    if (seed.length) store.setSetting("palette", seed);
  }
  const flip = createCurlFlip(stage, buildFrames, {
    sound: () => store.settings.flipSound !== false,
    viewScale: () => fitScale * zoom,
    snapshot: flipBitmap
  });
  // Kapalı defter tek yaprak eninde: ekranda ortalansın diye sahne kayıyor,
  // açıldıkça kayma sıfıra iniyor.
  let coverShift = 0;
  let coverGap = 0;
  const coverAnim = createCoverAnim(stage, {
    viewScale: () => fitScale * zoom,
    sound: () => store.settings.flipSound !== false,
    onFrame: (e) => { coverShift = coverGap * (1 - e) * fitScale * zoom; applyTransform(); }
  });

  const nb = () => store.notebook(notebookId);
  const pages = () => nb().pages;
  const selectedIndex = () => Math.max(0, pages().findIndex((p) => p.id === selectedPageId));
  const selectedPage = () => pages()[selectedIndex()];
  // Görünüm: "tek" | "cift" | "kaydir". Dikey kaydırma ayrı ayar (surekliKaydirma); açıkken Tek/Çift
  // seçimi spreadMode'da saklı kalır, kapatınca o geri gelir. Kaydırmada sayfa yolu tek sayfanınki.
  const kaydirmaModu = () => !!store.settings.surekliKaydirma;
  // Dört sayfa (2×2, rakip denetimi 3.3): dördü de yazılabilir sayfa; çevirme yok, ok tuşu dörder gider.
  const dortModu = () => !!store.settings.dortSayfa && !kaydirmaModu();
  const spreadMode = () => !!store.settings.spreadMode && !kaydirmaModu() && !dortModu();
  const gorunum = () => (kaydirmaModu() ? "kaydir" : dortModu() ? "dort" : spreadMode() ? "cift" : "tek");
  const spreadLeft = () => selectedIndex() - (selectedIndex() % 2);
  const dortSol = () => selectedIndex() - (selectedIndex() % 4);
  const isFrosted = () => tool.tool === "frosted";

  // ---------- odak modu ----------
  //
  // Çubuklar ve favori renkler kayboluyor, sayfa ekranı dolduruyor; kalem ve
  // silgi çalışmaya devam ediyor. Köşedeki küçük düğme ya da Esc geri getiriyor.
  const odakCik = h("button", { class: "odak-cik-dugme", type: "button", "aria-label": "Odak modundan çık", onTap: () => odakModu(false) }, svgIcon("odakCik", 22));
  editorBody.append(odakCik);
  function odakModu(acik) {
    closePopover();
    screen.classList.toggle("odak", acik);
    setTimeout(fit, 0);
  }
  const odakTusu = (e) => { if (e.key === "Escape" && screen.classList.contains("odak")) odakModu(false); };
  document.addEventListener("keydown", odakTusu);

  // ---------- üst çubuk ----------

  function renderTopbar() {
    const count = pages().length;
    const left = spreadLeft();
    const d0 = dortSol();
    const counter = dortModu()
      ? `${d0 + 1}-${Math.min(d0 + 4, count)} / ${count}`
      : spreadMode()
      ? (pages()[left + 1] ? `${left + 1}-${left + 2} / ${count}` : `${left + 1} / ${count}`)
      : `${selectedIndex() + 1} / ${count}`;
    const canBack = dortModu() ? d0 > 0 : spreadMode() ? left > 0 : selectedIndex() > 0;
    const atEnd = dortModu() ? d0 + 4 >= count : spreadMode() ? left + 2 >= count : selectedIndex() >= count - 1;
    const canForward = true;   // son sayfada ileri = yeni sayfa
    const page = selectedPage();
    // A yönü (19 Kas): solda geri / sayfalar / ara, ortada defter adı (dokununca defter menüsü),
    // sağda geri al / ileri al / yer işareti / paylaş / ··· ve Tek/Çift + sayfa geçişi.
    // Odak modu ve "Sayfa ekle" ··· menüsünde (odak: ⌘. de), son sayfada ileri = yeni sayfa.
    topbar.replaceChildren(
      h("div", { class: "topbar-side" },
        h("button", { class: "back-btn", type: "button", "aria-label": bolme ? "Bölmeyi kapat" : "Defterlerim",
          onTap: bolme ? () => { flushInk(); opts.kapat(); } : kapatVeCik }, svgIcon(bolme ? "close" : "back", 24)),
        iconButton("grid", "Sayfalar: gör, sırala, sil", () => { flushInk(); navigate(`#/n/${notebookId}/pages?p=${selectedPageId}`); }, "cb-sayfalar"),
        iconButton("search", "Defterde ara, yer işaretleri ve içindekiler", aramaAc, "cb-ara")),
      h("div", { class: "topbar-title" },
        h("button", { class: "topbar-title-btn", type: "button", "aria-label": "Defter menüsü: " + nb().title, onTap: notebookMenu },
          h("span", { class: "topbar-notebook" }, nb().title), svgIcon("down", 16)),
        page.pdf && h("span", { class: "badge-pdf" }, "PDF")),
      h("div", { class: "topbar-side right" },
        Object.assign(iconButton("undoTool", "Geri al", () => geriIleri(false), "cb-geri"), { disabled: !geriYapilabilir(false) }),
        Object.assign(iconButton("redoTool", "İleri al", () => geriIleri(true), "cb-ileri"), { disabled: !geriYapilabilir(true) }),
        Object.assign(iconButton("yerIsareti", page.sekme ? "Yer işaretini düzenle" : "Yer işareti tak", sekmeMenu), { className: "icon-btn yi-dugme" + (page.sekme ? " takili" : ""), style: page.sekme ? `--yi:${(sekmeTurleri()[page.sekme.tur | 0] || {}).renk || "#f2649a"}` : "" }),
        page.pdf && Object.assign(iconButton("translate", textSelectMode ? "Metin seçmeyi bitir" : "PDF metnini seç: çevir, vurgula, altını çiz", () => { textSelectMode = !textSelectMode; if (textSelectMode) { formModu = false; toast("Metni basılı tutup seç: vurgula, altını çiz ya da çevir"); } else isaretCubugu.gizle(); applyModes(); renderTopbar(); }), { className: "icon-btn" + (textSelectMode ? " aktif-kip" : "") }),
        iconButton("export", "Dışa aktar / paylaş", openExportPanel, "cb-paylas"),
        iconButton("more", "Daha fazla: sayfa ekle, şablon, odak modu…", pageActionsMenu),
        // Tek / Çift / Kaydır: dikey ve yatayda hep görünür, sayfa geçişinin hemen yanında (dokunma alanı 44 px, bkz. marka.css).
        // Kaydır: sayfalar alt alta, parmakla dikey kaydırılır (Goodnotes / Notability'deki sürekli kaydırma).
        h("div", { class: "segmented gorunum-anahtar", role: "group", "aria-label": "Sayfa görünümü" },
          ...[["tek", "Tek", "Tek sayfa görünümü"], ["cift", "Çift", "Çift sayfa görünümü"], ["kaydir", "Kaydır", "Dikey kaydırma: sayfalar alt alta"]].map(([tur, yazi, etiket]) =>
            h("button", { type: "button", class: gorunum() === tur ? "active" : "", "aria-pressed": String(gorunum() === tur), "aria-label": etiket, "data-gorunum": tur, onTap: () => gorunumSec(tur) }, yazi))),
        h("div", { class: "pill" },
          Object.assign(iconButton("back", "Önceki sayfa", () => movePage(-1)), { disabled: !canBack }),
          h("span", {}, counter),
          Object.assign(iconButton(atEnd ? "plus" : "forward", atEnd ? "Yeni sayfa ekle" : "Sonraki sayfa", () => movePage(1)), { disabled: !canForward }))
      )
    );
  }

  function notebookMenu() {
    actionSheet(nb().title, [
      { title: "Defteri Yeniden Adlandır", onSelect: () => promptDialog("Defteri Yeniden Adlandır", "Defter adı", nb().title, (title) => { store.mutate(notebookId, (n) => { n.title = title; }); renderTopbar(); }) },
      { title: "Açık Defterler", onSelect: openNotebooksMenu },
      bolme
        ? { title: "Yan Yanayı Kapat", onSelect: () => { flushInk(); navigate(`#/n/${notebookId}`); } }
        : { title: "Yan Yana Aç", onSelect: yanYanaMenu },
      { title: "Arka Kapağı Değiştir", onSelect: arkaKapakSec },
      nb().backCover && nb().backCover.imageAsset && { title: "Arka Kapağı Konumla", onSelect: () => openCoverFit(notebookId, "backCover", renderStage) },
      { title: "Sayfalar Izgarası", onSelect: () => { flushInk(); navigate(`#/n/${notebookId}/pages?p=${selectedPageId}`); } },
      { title: "Kütüphane", onSelect: () => { flushInk(); navigate("#/"); } }
    ]);
  }

  /** İkinci defteri seç: yan yana açılacak. */
  function yanYanaMenu() {
    const hepsi = store.activeNotebooks.filter((n) => n.id !== notebookId);
    if (!hepsi.length) { toast("Yan yana açmak için ikinci bir defter gerekiyor."); return; }
    actionSheet("Yan Yana Aç", hepsi.slice(0, 12).map((n) => ({
      title: n.title,
      onSelect: () => { flushInk(); navigate(`#/s/${notebookId}/${n.id}`); }
    })));
  }

  function openNotebooksMenu() {
    const list = openNotebooks().filter((o) => store.notebook(o.id) && !store.notebook(o.id).isTrashed);
    const actions = list.map((o) => ({
      title: (o.id === notebookId ? "\u2713 " : "") + store.notebook(o.id).title,
      onSelect: () => { if (o.id !== notebookId) { flushInk(); navigate(`#/n/${o.id}/p/${o.pageId}`); } }
    }));
    actions.push({ title: "Başka defter aç…", onSelect: () => { flushInk(); navigate("#/"); } });
    if (list.length > 1) actions.push({ title: "Listeyi temizle", destructive: true, onSelect: () => { acikListeyiYaz([{ id: notebookId, pageId: selectedPageId }]); renderDefterSekmeleri(); } });
    actionSheet("Açık defterler", actions);
  }

  // ---------- defter sekmeleri (Chrome sekmeleri gibi) ----------
  //
  // Bu oturumda açılan defterler sekme: dokununca o defterin son sayfasına geçilir, × kapatır,
  // + başka defter açar. Tek defter açıkken, odak modunda ve yan yana bölmede gizli. Ayarlar'da kapatılır.

  function acikDefterler() {
    return openNotebooks().filter((o) => { const n = store.notebook(o.id); return n && !n.isTrashed; });
  }

  function acikListeyiYaz(liste) {
    try { sessionStorage.setItem("notdefteri.open", JSON.stringify(liste)); } catch (_) { /* özel kip */ }
  }

  // Şerit store "change"de de yeniden çiziliyor (ad değişti, defter çöpe atıldı): her mürekkep kaydı da
  // "change" olduğu için yalnız görünen bir şey değiştiyse (imza) kurulur.
  let sekmeImzasi = null;
  function renderDefterSekmeleri() {
    const liste = acikDefterler();
    const goster = !bolme && store.settings.defterSekmeleri !== false && liste.length > 1;
    const imza = JSON.stringify([goster, notebookId, liste.map((o) => { const n = store.notebook(o.id); return [o.id, n.title, (n.cover && n.cover.color) || n.coverColor || ""]; })]);
    if (imza === sekmeImzasi) return;
    sekmeImzasi = imza;
    sekmeSeridi.hidden = !goster;
    if (!goster) { sekmeSeridi.replaceChildren(); return; }
    sekmeSeridi.replaceChildren(
      ...liste.map((o) => {
        const n = store.notebook(o.id);
        const etkin = o.id === notebookId;
        const kapat = h("button", { class: "defter-sekme-kapat", type: "button", "aria-label": `${n.title} sekmesini kapat`,
          onTap: (e) => { e.stopPropagation(); defterSekmesiniKapat(o.id); } }, svgIcon("close", 12));
        kapat.addEventListener("pointerdown", (e) => e.stopPropagation());
        return h("div", { class: "defter-sekme" + (etkin ? " etkin" : ""), role: "tab", "aria-selected": String(etkin), tabindex: "0", title: n.title,
          onTap: () => defterSekmesineGec(o) },
          h("span", { class: "defter-sekme-renk", style: { "--renk": (n.cover && n.cover.color) || n.coverColor || "#172a45" } }),
          h("span", { class: "defter-sekme-ad" }, n.title),
          kapat);
      }),
      h("button", { class: "defter-sekme-ekle", type: "button", "aria-label": "Başka defter aç", onTap: defterSekmesiEkle }, svgIcon("plus", 16)));
    requestAnimationFrame(() => { const e = sekmeSeridi.querySelector(".etkin"); if (e && e.scrollIntoView) e.scrollIntoView({ block: "nearest", inline: "nearest" }); });
  }

  function defterSekmesineGec(o) {
    if (o.id === notebookId) return;
    const n = store.notebook(o.id);
    if (!n) return;
    flushInk();
    const sayfa = sonSayfaOku(o.id) || o.pageId;
    navigate(`#/n/${o.id}` + (sayfa && n.pages.some((p) => p.id === sayfa) ? `/p/${sayfa}` : ""));
  }

  async function defterSekmesiniKapat(id) {
    const liste = acikDefterler();
    const i = liste.findIndex((o) => o.id === id);
    const kalan = liste.filter((o) => o.id !== id);
    if (id !== notebookId) { acikListeyiYaz(kalan); renderDefterSekmeleri(); return; }
    // Açık olan kapatıldı: Chrome gibi yanındakine (yoksa kütüphaneye).
    const komsu = kalan[Math.min(Math.max(i, 0), kalan.length - 1)];
    if (!komsu) { acikListeyiYaz(kalan); kapatVeCik(); return; }
    // Komşu kilitliyse kod sekme listeden düşmeden önce sorulur: Vazgeç'te açık defter sekmesiyle yerinde kalır.
    const kn = store.notebook(komsu.id);
    if (kn && !kilitAcikMi(kn) && !(await kilitAc(kn))) { sekmeImzasi = null; renderDefterSekmeleri(); return; }
    acikListeyiYaz(kalan);
    defterSekmesineGec(komsu);
  }

  function defterSekmesiEkle() {
    const acik = new Set(acikDefterler().map((o) => o.id));
    const digerleri = store.activeNotebooks.filter((n) => !acik.has(n.id)).slice(0, 12);
    actionSheet("Defter aç", [
      ...digerleri.map((n) => ({ title: n.title, icon: "page", onSelect: () => { flushInk(); navigate(`#/n/${n.id}`); } })),
      { title: "Kütüphaneye git", icon: "books", onSelect: kapatVeCik }
    ]);
  }

  function insertAnchor() {
    return spreadMode() ? Math.min(spreadLeft() + 1, pages().length - 1) : selectedIndex();
  }

  /**
   * Görünümü değiştir: "tek" | "cift" | "kaydir". Kaydırmadan çıkınca Tek/Çift seçimi (spreadMode)
   * olduğu gibi kalır. Önce spreadMode yazılıyor: ayar olayı sahneyi bir kez, son hâliyle kursun.
   */
  function gorunumSec(tur) {
    if (gorunum() === tur) return;
    const kipDegisti = (tur === "kaydir") !== kaydirmaModu();
    if (kipDegisti) { kaydirDur(); zoom = 1; pan = { x: 0, y: 0 }; kay.hazir = false; }
    if (tur !== "kaydir" && tur !== "dort") store.setSetting("spreadMode", tur === "cift");
    store.setSetting("dortSayfa", tur === "dort");
    store.setSetting("surekliKaydirma", tur === "kaydir");
    if (cizilenGorunum !== gorunum()) renderStage();
    renderTopbar();
  }

  /** Son sayfadan ileri geçilince yeni sayfa eklenir (son kullanılan şablonla). */
  function ensureNextPage(dir) {
    if (dir !== 1 || editingObjects) return;
    const list = pages();
    const atEnd = dortModu() ? dortSol() + 4 >= list.length : spreadMode() ? spreadLeft() + 2 >= list.length : selectedIndex() >= list.length - 1;
    if (!atEnd) return;
    // Dört sayfada eksik son dörtlüde ileri hiçbir şey yapmaz: eklenen sayfa aynı dörtlüye düşer, görünüm
    // kalır, her basış boş sayfa biriktirirdi (yeni sayfa için + düğmesi var). Dolu son dörtlüde ileri
    // yeni dörtlünün ilk sayfasını ekler (aşağıda).
    if (dortModu() && dortSol() + 4 > list.length) return;
    const template = store.initialTemplate();
    store.addPage(notebookId, list.length, template);
    if (spreadMode() && pages().length % 2 === 1) store.addPage(notebookId, pages().length, template);
    renderTopbar();
  }

  function flipTargetId(dir) {
    const list = pages();
    let index;
    if (dortModu()) {
      index = Math.min(Math.max(dortSol() + dir * 4, 0), list.length - 1);
      if (index - (index % 4) === dortSol()) return null;
    } else if (spreadMode()) {
      index = Math.min(Math.max(spreadLeft() + dir * 2, 0), list.length - 1);
      if (index - (index % 2) === spreadLeft()) return null;   // aynı çift sayfa (sonda sayfa eklenmediyse)
    } else {
      index = selectedIndex() + dir;
      if (index < 0 || index >= list.length) return null;
    }
    return list[index].id;
  }

  // ekleme: false → sonda yeni sayfa açılmaz (sunum).
  function movePage(offset, { ekleme = true } = {}) {
    // Dikey kaydırmada ve dört sayfada çevirme yok: önceki / sonraki sayfaya (dörtlüye) geçilir.
    if (kaydirmaModu() || dortModu()) {
      if (ekleme) ensureNextPage(offset);
      const hedef = flipTargetId(offset);
      if (hedef) selectPage(hedef);
      return;
    }
    // Çevirme sürerken ikinci basış: hedef hâlâ eski sayfadan hesaplanıyordu, iki basış tek sayfa
    // geri gidiyordu. Önce süren çevirmenin sayfasına geçilir, sonra oradan devam edilir.
    // (Yetişme basışı sonda yeni sayfa eklemez: "+"ya yanlışlıkla iki kez dokununca boş sayfa çoğalmasın.)
    let yetisti = false;
    if (bekleyenHedef && flip.active) {
      const onceki = bekleyenHedef;
      bekleyenHedef = null;
      flip.cancel();
      selectPage(onceki);
      yetisti = true;
    }
    bekleyenHedef = null;
    if (!yetisti && ekleme) ensureNextPage(offset);
    const target = flipTargetId(offset);
    if (!target) return;
    if (editingObjects || zoomed() || flip.active || !flip.run(offset, (committed) => { if (bekleyenHedef === target) bekleyenHedef = null; if (committed) selectPage(target); })) {
      selectPage(target);
      return;
    }
    bekleyenHedef = target;
  }

  function selectPage(id) {
    // Seçim ve yazı düzenleme paneli seçili sayfanın mürekkebine bağlı: sayfa değişince kapanmalı,
    // yoksa "Uygula" değişikliği görünmeden önceki sayfaya yazıyordu (ok tuşuyla çevirince).
    if (popover && (popover.dataset.kind === "yazi" || popover.dataset.kind === "selection")) closePopover();
    flushInk();
    // Tablo yazma kipi sayfa değişince biter (Safari, kaldırılan hücre için focusout göndermiyor).
    tabloBitir(false);
    const seciliNesneVardi = selectedObjectId !== null;
    selectedPageId = id;
    selectedObjectId = null;
    rememberOpen(notebookId, id);
    sonSayfaYaz(notebookId, id);
    if (ruler) { const p = pages().find((x) => x.id === id); if (p) { ruler.x = Math.min(ruler.x, p.size.w - 40); ruler.y = Math.min(ruler.y, p.size.h - 40); } }
    if (kaydirmaModu()) {
      // Dikey kaydırma: sahne yeniden kurulmaz (kurulu tuvaller yerinde kalır), yalnız o sayfanın başına
      // kayılır (yakınsa akarak). Arama, yer işareti, sayfa ekle, ok tuşu hepsi buradan. Sayfa listesi
      // değiştiyse (ekle / sil / çoğalt / taşı) sahne yeniden kurulur, doğrudan hedef sayfada.
      if (!kay.kolon || sayfaListesiDegisti() || seciliNesneVardi) { kay.acilisHedefi = id; renderStage(); }
      else { if (ruler) refreshRulers(); renderTopbar(); renderBanner(); }
      kaydirSayfaya(id, true);
    } else renderStage();
    if (!bolme) adresYaz(`#/n/${notebookId}/p/${id}`);
  }

  /** Dikey kaydırmadaki yerleşim sayfa listesiyle hâlâ aynı mı (sıra ve ölçü). */
  function sayfaListesiDegisti() {
    const list = pages();
    if (list.length !== kay.yer.length) return true;
    return list.some((p, i) => p.id !== kay.yer[i].id || p.size.w !== kay.yer[i].w || p.size.h !== kay.yer[i].h);
  }

  // ---------- sayfa sekmeleri ----------
  //
  // Kitaplara yapıştırılan renkli bayraklar gibi: sayfaya sekme takınca
  // defterin dış kenarından taşıyor. Gerçek kitaptaki gibi önceki sayfaların
  // sekmeleri sol kenarda, sonrakilerinki sağ kenarda duruyor; açık sayfanınki
  // biraz daha dışarıda. Her türün kendi yüksekliği var, yani kenara bakınca
  // bütün "Alıntı"lar aynı hizada. Dokununca o sayfaya gidiliyor.

  const SEKME_DIS = 30;        // sayfanın dışına taşan kısım (sayfa birimi)
  const SEKME_ACIK = 42;       // açık sayfanın sekmesi daha dışarıda
  const SEKME_IC = 16;         // sayfanın üstüne yapışan kısım
  const SEKME_BOY = 50;

  const sekmeTurleri = () => (nb().sekmeTurleri && nb().sekmeTurleri.length ? nb().sekmeTurleri : SEKME_TURLERI);

  function renderSekmeler(spreadEl) {
    const list = pages();
    if (!list.some((p) => p.sekme)) return;
    if (kaydirmaModu()) { kaydirSekmeleri(spreadEl); return; }
    const turler = sekmeTurleri();
    const genis = parseFloat(spreadEl.style.width) || 0;
    const yuksek = parseFloat(spreadEl.style.height) || 0;
    const solSon = spreadMode() ? spreadLeft() : selectedIndex() - 1;        // bu ve öncesi solda
    const acik = spreadMode() ? [spreadLeft(), spreadLeft() + 1] : [selectedIndex()];
    const kenar = h("div", { class: "sekme-kenari" });
    list.forEach((page, i) => {
      if (!page.sekme) return;
      const tur = Math.min(turler.length - 1, Math.max(0, page.sekme.tur | 0));
      const solda = i <= solSon;
      const acikMi = acik.includes(i);
      const dis = acikMi ? SEKME_ACIK : SEKME_DIS;
      // Kullanıcı yerini kendisi seçtiyse o; yoksa tür bandı + aynı banttakiler
      // biraz kaysın diye küçük sapma.
      const bant = (yuksek * 0.8) / turler.length;
      const y = Number.isFinite(page.sekme.y)
        ? page.sekme.y * yuksek - SEKME_BOY / 2
        : yuksek * 0.08 + bant * (tur + 0.5) - SEKME_BOY / 2 + ((i % 4) - 1.5) * 7;
      const el = h("div", {
        class: "sekme" + (solda ? " sol" : " sag") + (acikMi ? " acik" : ""),
        style: {
          "--renk": turler[tur].renk,
          top: y + "px",
          height: SEKME_BOY + "px",
          width: (dis + SEKME_IC) + "px",
          left: solda ? -dis + "px" : (genis - SEKME_IC) + "px",
          zIndex: String(solda ? 10 + i : 10 + list.length - i)
        }
      }, h("div", { class: "sekme-dil", role: "button", tabindex: "0", "aria-label": `Yer işareti${turler[tur] && turler[tur].ad ? " " + turler[tur].ad : ""}, ${i + 1}. sayfa` }));
      sekmeSuruklenebilir(el, page, yuksek);
      kenar.append(el);
    });
    spreadEl.append(kenar);
  }

  /**
   * Sekmeyi kenar boyunca sürükleyerek yerini değiştir; dokununca o sayfaya git.
   *
   * Editörün kendi jestleri (sayfa çevirme, kaydırma) devreye girmesin diye
   * olay burada durduruluyor. Bırakınca yer, sayfa boyunun oranı olarak
   * kaydediliyor (sayfa boyutu değişse de aynı yerde kalsın).
   */
  function sekmeSuruklenebilir(el, page, yuksek) {
    const dil = el.firstChild;
    let bas = null;
    dil.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      bas = { id: e.pointerId, y: e.clientY, top: parseFloat(el.style.top) || 0, oynadi: false };
      try { dil.setPointerCapture(e.pointerId); } catch (_) { /* yine çalışır */ }
    });
    dil.addEventListener("pointermove", (e) => {
      if (!bas || e.pointerId !== bas.id) return;
      e.stopPropagation();
      e.preventDefault();
      const olcek = parseFloat(stage.dataset.scale) || 1;
      const dy = (e.clientY - bas.y) / olcek;
      if (!bas.oynadi && Math.abs(e.clientY - bas.y) < 6) return;
      bas.oynadi = true;
      el.classList.add("tasiniyor");
      const top = Math.max(-SEKME_BOY / 3, Math.min(yuksek - SEKME_BOY * 2 / 3, bas.top + dy));
      el.style.top = top + "px";
    });
    const bitir = (e) => {
      if (!bas || e.pointerId !== bas.id) return;
      e.stopPropagation();
      const b = bas;
      bas = null;
      el.classList.remove("tasiniyor");
      // Dikey kaydırmada seçili sayfanın yer işaretine dokunmak da o sayfanın başına götürür.
      if (!b.oynadi) { if (page.id !== selectedPageId || kaydirmaModu()) selectPage(page.id); return; }
      const merkez = (parseFloat(el.style.top) || 0) + SEKME_BOY / 2;
      const oran = Math.max(0, Math.min(1, merkez / yuksek));
      store.updatePage(notebookId, page.id, (p) => { if (p.sekme) p.sekme.y = oran; });
    };
    dil.addEventListener("pointerup", bitir);
    dil.addEventListener("pointercancel", (e) => { if (bas && e.pointerId === bas.id) { bas = null; el.classList.remove("tasiniyor"); renderStage(); } });
  }

  /**
   * Yer işareti (eski adı sayfa sekmesi): renge dokun, takılsın. Ad isteğe bağlı ve bu
   * sayfaya özel; arama penceresindeki listede görünür. Renkler değiştirilebilir.
   */
  function sekmeMenu() {
    const page = selectedPage();
    const turler = sekmeTurleri().map((t) => ({ ...t }));
    const govde = h("div", { class: "yi-renkler" });
    const adGirisi = h("input", { type: "text", class: "text-input", maxlength: "40", placeholder: "Ad (isteğe bağlı): ör. Bölüm 3", value: (page.sekme && page.sekme.ad) || "", "aria-label": "Yer işaretinin adı" });
    let renkDuzen = false;
    const tak = (i) => {
      const ad = adGirisi.value.trim();
      store.updatePage(notebookId, page.id, (p) => { p.sekme = { ...(p.sekme || {}), tur: i, ad }; if (!ad) delete p.sekme.ad; });
      closeModal();
      renderStage();
      renderTopbar();
    };
    const ciz = () => {
      govde.replaceChildren(...turler.map((t, i) => {
        const secili = page.sekme && (page.sekme.tur | 0) === i;
        if (renkDuzen) {
          const girdi = h("input", { type: "color", value: t.renk, "aria-label": `${i + 1}. rengi değiştir`,
            onInput: (e) => { t.renk = e.target.value; sw.style.setProperty("--renk", t.renk); } });
          const sw = h("label", { class: "yi-renk duzen", style: { "--renk": t.renk } }, girdi);
          return sw;
        }
        return h("button", { type: "button", class: "yi-renk" + (secili ? " secili" : ""), style: { "--renk": t.renk }, "aria-label": `${i + 1}. renk`, onTap: () => tak(i) });
      }));
    };
    ciz();
    const renkBtn = h("button", { class: "btn", type: "button", onTap: () => {
      if (renkDuzen) {
        store.mutate(notebookId, (n) => { n.sekmeTurleri = turler.map((t) => ({ renk: t.renk, ad: t.ad || "" })); });
        renderStage();
      }
      renkDuzen = !renkDuzen;
      renkBtn.textContent = renkDuzen ? "Renkleri Kaydet" : "Renkleri Değiştir";
      ciz();
    } }, "Renkleri Değiştir");
    openModal(h("div", { class: "dialog", style: { width: "min(400px, 100%)" } },
      h("h3", {}, page.sekme ? "Yer İşareti" : "Yer İşareti Tak"),
      h("p", {}, "Bir renge dokun: yer işareti defterin kenarından taşar, dokununca bu sayfaya gelirsin. Arama penceresinde de listelenir."),
      adGirisi,
      govde,
      h("div", { class: "dialog-actions" },
        page.sekme && h("button", { class: "btn danger", type: "button", onTap: () => {
          store.updatePage(notebookId, page.id, (p) => { delete p.sekme; });
          closeModal();
          renderStage();
          renderTopbar();
        } }, "Kaldır"),
        renkBtn,
        page.sekme && h("button", { class: "btn primary", type: "button", onTap: () => tak(page.sekme.tur | 0) }, "Tamam"))));
  }

  // ---------- P8 modülleri (yorumlar.js, gorunumler.js, altsayfa.js, paketler.js, daktilo.js): yalnız köprü ----------
  function p8Ctx() {
    return {
      notebookId, ekran: screen, govde: editorBody, kaydirmaModu, nesneAdimi,
      seciliSayfa: () => selectedPageId,
      sayfayaGit: (id) => { if (id !== selectedPageId || kaydirmaModu()) selectPage(id); },
      yenile: () => renderStage(),
      // Geri Al'a girmeyen toplu değişiklikten sonra (daktilo dizme): o sayfaların geçmişi boşalır.
      gecmisTemizle: (ids) => {
        for (const id of ids || []) {
          for (const g of [gecmisler.get(id), inks.get(id) && inks.get(id).gecmis]) if (g) { g.undo.length = 0; g.redo.length = 0; }
          gecmisler.delete(id);
          const p = pages().find((x) => x.id === id);
          if (p) invalidateSnapshot(p);
        }
        renderTopbar();
      },
      zoom: () => zoom,
      zoomAyarla: (z) => { if (kaydirmaModu()) { zoom = Math.max(KAYDIR_ZOOM[0], Math.min(KAYDIR_ZOOM[1], z)); kaydirSigdir(); } else { zoom = Math.max(0.4, Math.min(6, z)); pan = { x: 0, y: 0 }; applyTransform(); } },
      kaydir: (dx, dy) => {   // ekran pikseli
        if (kaydirmaModu() && kay.kolon) { const s = fitScale * zoom; kay.x -= dx / s; kay.y -= dy / s; kay.algila = true; kaydirUygula(); }
        else if (zoomed()) { pan = { x: pan.x + dx, y: pan.y + dy }; applyTransform(); }
      },
      sayfaDegistir: (yon, secenek) => movePage(yon, secenek),
      ekranSayfa: () => (kaydirmaModu() ? 1 : dortModu() ? 4 : spreadMode() ? 2 : 1),   // bir ekranda kaç sayfa
      // Avuç: kalem yazarken ya da kalkalı PDF_BAG_KALEM_ARA ms olmadan inen parmak (PDF bağlantısıyla aynı kural).
      avucMu: (e) => e.pointerType === "touch" && (yaziyor() || performance.now() - kalem.son < PDF_BAG_KALEM_ARA),
      odak: odakModu,
      lazerAc: () => { const yedek = { ...tool }; selectTool("lazer"); return () => { tool = yedek; renderBench(); renderTopbar(); applyModes(); }; },
      koy: (g) => panelCtx.putMySticker(g)
    };
  }
  const p8 = (dosya, islev) => { flushInk(); import(dosya).then((m) => m[islev](p8Ctx())); };
  /** Yorum iğneleri: katman varsa yenilenir; yorumu olan sayfada modül yüklenip kurulur. */
  const yorumKatmani = (stack, page) => {
    if (stack._yorumYenile) stack._yorumYenile();
    else if (page.yorumlar && page.yorumlar.length) import("./yorumlar.js").then((m) => { if (stack.isConnected) m.yorumKatmaniKur(stack, page, p8Ctx()); });
  };

  function pageActionsMenu() {
    const page = selectedPage();
    const index = selectedIndex();
    const count = pages().length;
    actionSheet(`${index + 1}. sayfa`, [
      { bolum: "Sayfa" },
      { title: "Sayfa Ekle…", icon: "plus", onSelect: () => openAddPageSheet(notebookId, insertAnchor(), (id) => selectPage(id)) },
      { title: page.sekme ? "Yer İşaretini Düzenle" : "Yer İşareti Tak", icon: "yerIsareti", onSelect: sekmeMenu },
      // P8 (9.2, 3.10, 15.3): yorumlar, alt sayfalar ve daktilo belgesi kendi dosyalarında (köprü: p8Ctx).
      { title: "Yorum Ekle", icon: "note", onSelect: () => p8("./yorumlar.js", "yorumEkleKipi") },
      { title: "Alt Sayfalar", icon: "page", onSelect: () => p8("./altsayfa.js", "altSayfalarAc") },
      { title: "Daktilo Belgesi", icon: "text", onSelect: () => p8("./daktilo.js", "daktiloAc") },
      { title: "Şablonu Değiştir", icon: "grid", onSelect: () => import("./addpage.js").then((m) => m.openTemplatePicker((t, tum) => {
        if (tum) { for (const p of pages()) if (!p.pdf) store.setTemplate(notebookId, p.id, t); toast("Şablon bütün sayfalara uygulandı"); }
        else store.setTemplate(notebookId, page.id, t);
        renderStage();
      }, null, { kapsam: pages().length > 1 })) },
      { title: "Sayfa Rengi", icon: "palette", onSelect: openPageColorPanel },
      { title: "Sayfa Boyutu", icon: "lassoRect", onSelect: () => openPageSizeSheet(notebookId, page, () => { gecmisler.clear(); invalidateSnapshot(page); renderStage(); }) },
      // P5 (3.5, 3.8): çizgi aralığı/kalınlığı/rengi ve kenar boşluğu (PDF yanına not alanı); pencereler addpage.js'te.
      { title: "Şablon Çizgileri", icon: "grid", onSelect: () => import("./addpage.js").then((m) => m.openCizgiSheet(notebookId, page, () => { for (const p of pages()) invalidateSnapshot(p); repaintBackgrounds(); })) },
      { title: "Kenar Boşluğu", icon: "lassoRect", onSelect: () => import("./addpage.js").then((m) => m.openKenarSheet(notebookId, page, () => { gecmisler.clear(); for (const p of pages()) { invalidateSnapshot(p); textLines.delete(p.id); } renderStage(); })) },
      { title: "Sayfayı Çoğalt", icon: "duplicate", onSelect: () => { const id = store.duplicatePage(notebookId, page.id); if (id) selectPage(id); } },
      { title: "Sayfayı Öne Taşı", icon: "back", disabled: index === 0, onSelect: () => { store.movePage(notebookId, page.id, index - 1); renderStage(); if (kaydirmaModu()) kaydirSayfaya(page.id, true); } },
      { title: "Sayfayı Arkaya Taşı", icon: "forward", disabled: index >= count - 1, onSelect: () => { store.movePage(notebookId, page.id, index + 1); renderStage(); if (kaydirmaModu()) kaydirSayfaya(page.id, true); } },
      { title: "Sayfayı Sil", icon: "trash", destructive: true, disabled: count <= 1, onSelect: () => confirmDialog(kaydirmaModu() ? `${index + 1}. sayfa silinsin mi?` : "Bu sayfa silinsin mi?", "Sayfa ve üzerindeki yazılar silinir. Defterde en az bir sayfa kalmalı.", "Sayfayı Sil", () => {
        const oldIndex = index;
        if (store.deletePage(notebookId, page.id)) {
          const remaining = pages();
          selectPage(remaining[Math.min(oldIndex, remaining.length - 1)].id);
        }
      }) },
      page.pdf ? { title: formModu ? "Form Doldurmayı Bitir" : "PDF Formunu Doldur", icon: "text", onSelect: () => formModunuAyarla(!formModu) } : null,
      // Başka yerde olanlar burada tekrar edilmiyor: Çeviri (Metin ve Ses), PDF metni seç (üst çubuk),
      // Tek/Çift (üst çubuk), Açık Defterler ve Yeniden Adlandır (defter adına dokununca açılan menü).
      { bolum: "Görünüm" },
      { title: okumaModu ? "Okuma Modunu Kapat" : "Okuma Modu", icon: "books", onSelect: () => okumaModunuAyarla(!okumaModu) },
      { title: "Odak Modu", icon: "odak", onSelect: () => odakModu(true) },
      { title: "Yakınlaştırma…", icon: "yakinlastir", onSelect: yakinlastirmaMenusu },
      { title: dortModu() ? "Dört Sayfayı Kapat" : "Dört Sayfa (2×2)", icon: "grid", onSelect: () => gorunumSec(dortModu() ? (store.settings.spreadMode ? "cift" : "tek") : "dort") },
      // Sürekli kaydırma üst çubukta da var (Tek | Çift | Kaydır); dar bölmede tek yol bu satır.
      { title: kaydirmaModu() ? "Dikey Kaydırmayı Kapat" : "Dikey Kaydırma (sayfalar alt alta)", icon: "kaydir",
        onSelect: () => gorunumSec(kaydirmaModu() ? (store.settings.spreadMode ? "cift" : "tek") : "kaydir") },
      pomodoroAcik()
        ? { title: "Çalışma Zamanlayıcısını Kapat", icon: "clock", onSelect: () => { pomodoroKapat(); pomoTemizle(); pomoTemizle = () => {}; } }
        : { title: "Çalışma Zamanlayıcısı (Pomodoro)", icon: "clock", onSelect: () => { pomodoroBaslat(); pomoTemizle(); pomoTemizle = pomodoroHapi(screen); } },
      // Yan yana bölmede dar ekranda üst çubuktaki Tek/Çift gizli: orada tek yol bu satır.
      bolme ? { title: spreadMode() ? "Tek Sayfa Görünümü" : "Çift Sayfa Görünümü", icon: "books", onSelect: () => gorunumSec(spreadMode() ? "tek" : "cift") } : null,
      // Dar bölmede üst çubuktan kalkan düğmeler burada (bkz. apple.css, @container bolme).
      bolme ? { title: "Defterde Ara", icon: "search", onSelect: aramaAc } : null,
      bolme ? { title: "Sayfalar Izgarası", icon: "grid", onSelect: () => { flushInk(); navigate(`#/n/${notebookId}/pages?p=${selectedPageId}`); } } : null,
      bolme ? { title: "Dışa Aktar / Paylaş", icon: "export", onSelect: openExportPanel } : null,
      bolme ? { title: "Geri Al", icon: "undoTool", disabled: !geriYapilabilir(false), onSelect: () => geriIleri(false) } : null,
      bolme ? { title: "İleri Al", icon: "redoTool", disabled: !geriYapilabilir(true), onSelect: () => geriIleri(true) } : null,
      { bolum: "Defter" },
      // Yeni modüller (P8): içindekiler paneli ve bilgi kartları kendi dosyalarında.
      { title: "İçindekiler", icon: "list", onSelect: () => { flushInk(); import("./icindekiler.js").then((m) => m.icindekilerAc({ notebook: nb(), sekmeTurleri: sekmeTurleri(), mevcutSayfa: selectedPageId, onJump: (id) => { if (id !== selectedPageId || kaydirmaModu()) selectPage(id); } })); } },
      { title: "Bilgi Kartları", icon: "note", onSelect: () => { flushInk(); import("./kartlar.js").then((m) => m.kartlarAc({ notebook: nb(), mevcutSayfa: selectedPageId, onJump: (id) => { if (id !== selectedPageId || kaydirmaModu()) selectPage(id); } })); } },
      { title: "Yorumlar", icon: "list", onSelect: () => p8("./yorumlar.js", "yorumlarAc") },
      { title: "Görünümler ve Sunum", icon: "play", onSelect: () => p8("./gorunumler.js", "gorunumlerAc") },
      { title: "Çıkartma Paketleri", icon: "postit", onSelect: () => p8("./paketler.js", "paketlerAc") },
      { title: "Yazdır…", icon: "printer", onSelect: () => openExportPanel({ yazdir: true }) },
      { title: "Yedekle", icon: "export", onSelect: () => import("./backup.js").then((m) => m.exportBackup()) },
      { title: "Ayarlar", icon: "gear", onSelect: () => { flushInk(); navigate("#/settings"); } },
      { title: "Klavye Kısayolları", icon: "klavye", onSelect: () => kisayolPenceresi() },
      { title: "Tanılama (çizim netliği)", icon: "search", onSelect: cizimTanilama }
    ]);
  }

  // ---------- sahne ----------

  function renderStage() {
    // Eski tuvallerin belleği hemen geri dönsün (iOS toplam tuval sınırı): hızlı çevirmede iki kurulum birikmesin.
    for (const ink of inks.values()) {
      ink.canvas.remove();
      ink.canvas.width = ink.canvas.height = 0;
      if (ink.vurgu) ink.vurgu.width = ink.vurgu.height = 0;
    }
    inks.clear();
    activeInk = null;
    stage.replaceChildren();
    const list = pages();
    if (!list.some((p) => p.id === selectedPageId)) selectedPageId = list[0].id;
    cizilenGorunum = gorunum();
    editorBody.classList.toggle("kaydirma", kaydirmaModu());
    if (kaydirmaModu()) {
      kaydirSahnesi();
      activeInk = inks.get(selectedPageId) || inks.values().next().value || null;
      renderTopbar();
      renderBanner();
      return;
    }
    // Sayfa sayfa görünüm: kaydırma durumu bırakılır (geri dönünce seçili sayfadan başlar).
    kaydirDur();
    kay.kolon = null;
    kay.monte.clear();
    kay.hazir = false;
    clearTimeout(kay.hareketZ);
    kay.hareketZ = 0;
    editorBody.classList.remove("kayiyor");
    let content;
    if (dortModu()) {
      // 2×2: dördü de gerçek, yazılabilir sayfa (pageStack). Hücre en büyük sayfanın ölçüsünde.
      const grup = list.slice(dortSol(), dortSol() + 4);
      const hw = Math.max(...grup.map((p) => p.size.w)), hh = Math.max(...grup.map((p) => p.size.h));
      const ARA = 28;
      content = h("div", { class: "spread dort", style: { width: (hw * 2 + ARA) + "px", height: (hh * 2 + ARA) + "px", "--dort-ara": ARA + "px", "--dort-w": hw + "px", "--dort-h": hh + "px" } },
        ...[0, 1, 2, 3].map((i) => h("div", { class: "dort-hucre" }, grup[i] ? pageStack(grup[i]) : null)));
      stage.append(content);
      activeInk = inks.get(selectedPageId) || inks.values().next().value || null;
      fit();
      renderTopbar();
      renderBanner();
      return;
    }
    if (spreadMode()) {
      const left = list[spreadLeft()];
      const right = list[spreadLeft() + 1];
      const leftSize = (left || right).size;
      const rightSize = (right || left).size;
      content = h("div", { class: "spread double", style: { width: (leftSize.w + rightSize.w) + "px", height: Math.max(leftSize.h, rightSize.h) + "px" } },
        h("div", { class: "back-sheets" }),
        left ? pageStack(left) : emptyPage(leftSize),
        right ? pageStack(right) : emptyPage(rightSize),
        h("div", { class: "spine" }));
    } else {
      const page = selectedPage();
      content = h("div", { class: "spread", style: { width: page.size.w + "px", height: page.size.h + "px" } }, h("div", { class: "back-sheets" }), pageStack(page));
    }
    stage.append(content);
    renderSekmeler(content);
    activeInk = inks.get(selectedPageId) || inks.values().next().value || null;
    fit();
    prewarmFlip();
    renderTopbar();
    renderBanner();
  }

  function fit() {
    if (kaydirmaModu()) { kaydirSigdir(); return; }
    const spread = stage.querySelector(".spread");
    if (!spread) return;
    const w = parseFloat(spread.style.width);
    const hgt = parseFloat(spread.style.height);
    const margin = spread.classList.contains("double") || spread.classList.contains("dort") ? 26 : 12;   // tek sayfa köşelere kadar otursun
    // Sekmeler sayfanın dışına taşıyor: varsa iki yana o kadar pay (dört sayfada sekme çizilmiyor).
    const sekmePay = !dortModu() && pages().some((p) => p.sekme) ? SEKME_DIS * 2 + 8 : 0;
    fitScale = Math.max(0.1, Math.min((editorBody.clientWidth - margin) / (w + sekmePay), (editorBody.clientHeight - margin) / hgt));
    stage.style.width = w + "px";
    stage.style.height = hgt + "px";
    applyTransform();
  }

  /** Yakınlaştırma sayfanın ortasına göre; kaydırma ekran pikseli cinsinden. */
  let resolutionTimer = 0;
  function zoomed() { return Math.abs(zoom - 1) > 0.02; }

  /** Sayfayı ekran genişliğine oturtan yakınlaştırma (çift dokunuş bunu açar). */
  function fillWidthZoom() {
    const spread = stage.querySelector(".spread");
    if (!spread) return 1;
    const w = parseFloat(spread.style.width) * fitScale;
    return Math.max(1, Math.min(6, (editorBody.clientWidth - 8) / Math.max(1, w)));
  }

  // ---------- yakınlaştırma ön ayarları (rakip denetimi 3.3) ----------
  //
  // Sayfaya sığdır, genişliğe sığdır, gerçek boyut (%100 = PDF okuyucuların tanımı, olcu.js) ve yüzdeler.
  // Yakınlaştırınca üstte kısa süre yüzde rozeti çıkar; ona dokununca bu menü açılır.
  const zoomRozet = h("button", { class: "zoom-rozet", type: "button", hidden: true, "aria-label": "Yakınlaştırma ön ayarları", onTap: () => yakinlastirmaMenusu() });
  editorBody.append(zoomRozet);
  let zoomRozetZ = 0, sonRozetOlcek = 0;
  function zoomRozeti(zorla = false) {
    const s = fitScale * zoom;
    if (!zorla && Math.abs(s - sonRozetOlcek) < 0.002) return;
    sonRozetOlcek = s;
    zoomRozet.textContent = yuzdeYazisi(s);
    zoomRozet.hidden = false;
    clearTimeout(zoomRozetZ);
    zoomRozetZ = setTimeout(() => { zoomRozet.hidden = true; }, 1600);
  }

  /** tur: "sayfa" | "genislik" | "gercek" | yüzde (gerçek boyutun). */
  function zoomOnAyar(tur, ortala = false) {
    if (kaydirmaModu()) {
      if (!kay.kolon) return;
      const page = selectedPage();
      const z = tur === "genislik" ? 1 : onAyarZoom(tur, { fitScale, sayfaW: page.size.w, sayfaH: page.size.h, govdeW: editorBody.clientWidth, govdeH: editorBody.clientHeight, pay: 16 });
      const r = editorBody.getBoundingClientRect();
      kaydirZoomNokta(z, { x: r.left + r.width / 2, y: r.top + r.height / 2 }, null, tur === "genislik");
      if (!ortala && (tur === "sayfa" || tur === "genislik")) kaydirSayfaya(page.id, false);
      zoomRozeti(true);
      return;
    }
    const spread = stage.querySelector(".spread");
    if (!spread) return;
    const w = parseFloat(spread.style.width), hh = parseFloat(spread.style.height);
    const s0 = fitScale * zoom;
    const z = tur === "sayfa" ? 1 : onAyarZoom(tur, { fitScale, sayfaW: w, sayfaH: hh, govdeW: editorBody.clientWidth, govdeH: editorBody.clientHeight });
    zoom = Math.max(0.4, Math.min(6, z));
    const s = fitScale * zoom;
    if (ortala) pan = { x: pan.x * s / s0, y: pan.y * s / s0 };
    else {
      // Sayfa ekrandan uzunsa başı görünsün (genişliğe sığınca ortası değil üstü).
      const fazla = hh * s - editorBody.clientHeight;
      pan = { x: 0, y: fazla > 0 ? fazla / 2 + 8 : 0 };
    }
    applyTransform();
    zoomRozeti(true);
  }

  /** ⌘+ / ⌘−: bir sonraki yüzde adımı, ekranın ortası yerinde. */
  function zoomAdim(yon) {
    const simdi = fitScale * zoom / GERCEK_OLCEK * 100;
    zoomOnAyar(sonrakiYuzde(simdi, yon), true);
  }

  function yakinlastirmaMenusu() {
    actionSheet("Yakınlaştırma · " + yuzdeYazisi(fitScale * zoom), [
      { title: "Sayfaya Sığdır", icon: "odak", onSelect: () => zoomOnAyar("sayfa") },
      { title: "Genişliğe Sığdır", icon: "kaydir", onSelect: () => zoomOnAyar("genislik") },
      { title: "Gerçek Boyut (%100)", icon: "page", onSelect: () => zoomOnAyar("gercek") },
      { title: "%150", icon: "yakinlastir", onSelect: () => zoomOnAyar(150) },
      { title: "%200", icon: "yakinlastir", onSelect: () => zoomOnAyar(200) },
      { bolum: "Görünüm" },
      { title: dortModu() ? "Dört Sayfayı Kapat" : "Dört Sayfa (2×2)", icon: "grid", onSelect: () => gorunumSec(dortModu() ? (store.settings.spreadMode ? "cift" : "tek") : "dort") }
    ]);
  }

  function applyTransform() {
    if (kaydirmaModu() && kay.kolon) { kaydirUygula(); return; }
    if (!zoomed()) { zoom = 1; pan = { x: 0, y: 0 }; }
    stage.style.transform = `translate(${pan.x + coverShift}px, ${pan.y}px) scale(${fitScale * zoom})`;
    stage.dataset.scale = String(fitScale * zoom);
    // Bağlantı rozeti ekranda hep aynı boyda kalsın (dokunma alanı küçülmesin): CSS ters ölçek.
    stage.style.setProperty("--sahne-olcek", String(fitScale * zoom));
    // Yakınlaştırma bitince mürekkep tuvalleri yeni ölçekte keskin çizilir.
    clearTimeout(resolutionTimer);
    resolutionTimer = setTimeout(() => { for (const ink of inks.values()) ink.setResolution(fitScale * zoom); }, 160);
  }

  // ---------- dikey sürekli kaydırma ----------
  //
  // Goodnotes / Notability'deki gibi: sayfalar alt alta, parmakla dikey kaydırılır, çevirme yok.
  // Sahne (.spread-stage) bütün sütunu taşır; kaydırma ve yakınlaştırma yalnız sahnenin transform'u.
  // Tarayıcının kendi kaydırması kullanılmıyor: iPad Safari'de Apple Pencil da kaydırıyor, editörün
  // touch-action: none düzeni ve kalem yolu olduğu gibi kalıyor (iOS'ta preserve-3d de yok).
  // Her sayfanın yerinde ucuz bir kâğıt yer tutucusu durur; tuvalli gerçek sayfa (pageStack) yalnız
  // görünen ve yakınındaki sayfalara kurulur, uzaklaşınca sökülür: 100 sayfalık defterde de 2-4 tuval.
  // Geri Al yığınları sayfa başına (gecmisler) olduğu için sökülüp yeniden kurulan sayfa geçmişini korur.
  const KAYDIR_ARALIK = 28;    // sayfalar arası boşluk (sayfa birimi)
  const KAYDIR_KENAR = 24;     // sütunun üst payı
  const KAYDIR_SON = 150;      // son sayfanın altı: "Sayfa ekle" düğmesi
  const KAYDIR_ZOOM = [0.5, 5];
  const kay = {
    y: 0, x: 0,                // görünümün sol üst köşesi, sütun biriminde (x ortalanınca eksi)
    W: 0, H: 0,                // sütunun ölçüsü
    gorH: 0,                   // görünümün yüksekliği, sütun biriminde
    bw: 0, bh: 0,              // editör gövdesinin ekran ölçüsü (kaydirSigdir'de okunur)
    hareketZ: 0,
    yer: [],                   // [{ id, top, w, h }] sayfa sırasıyla
    kolon: null,
    monte: new Map(),          // pageId -> kurulu page-stack
    hazir: false,              // ilk konum verildi mi (açılışta seçili sayfanın başı)
    algila: false,             // kullanıcı kaydırdı: görünen sayfa yeniden bulunacak
    akis: 0, anim: 0, animYedek: 0, kare: 0,
    hedefId: null,             // sayfaya giden kayma sürerken seçili sayfa değişmesin
    pinch: null,
    sonOlcek: 0,
    kayitZamanlayici: 0,
    acilisHedefi: null,        // sahne kurulurken doğrudan gidilecek sayfa (uzak atlama: önce eski yer kurulmasın)
    sonEkleme: 0               // "Sayfa ekle"ye çift dokunuş iki sayfa eklemesin
  };
  let cizilenGorunum = null;

  function kaydirYerlesim() {
    let y = KAYDIR_KENAR, W = 0;
    kay.yer = pages().map((p) => {
      const r = { id: p.id, top: y, w: p.size.w, h: p.size.h };
      y += p.size.h + KAYDIR_ARALIK;
      W = Math.max(W, p.size.w);
      return r;
    });
    kay.W = W;
    kay.H = y - KAYDIR_ARALIK + KAYDIR_SON;
  }

  function kaydirSahnesi() {
    kaydirYerlesim();
    const list = pages();
    const kolon = h("div", { class: "spread surekli", style: { width: kay.W + "px", height: kay.H + "px" } });
    kay.yer.forEach((r, i) => {
      const p = list[i];
      kolon.append(h("div", { class: "surekli-yer", "aria-hidden": "true", style: {
        left: (kay.W - r.w) / 2 + "px", top: r.top + "px", width: r.w + "px", height: r.h + "px",
        background: yerRengi(p) } }));
    });
    const son = kay.yer[kay.yer.length - 1];
    kolon.append(h("button", { class: "surekli-ekle", type: "button", "aria-label": "Sona yeni sayfa ekle",
      style: { top: (son.top + son.h + 36) + "px", left: (kay.W / 2 - 110) + "px" }, onTap: kaydirSonaEkle },
      svgIcon("plus", 22), h("span", {}, "Sayfa ekle")));
    stage.append(kolon);
    kay.kolon = kolon;
    kay.monte.clear();
    renderSekmeler(kolon);
    const ilk = !kay.hazir;
    kaydirSigdir();
    // İlk açılışta seçili sayfanın başı; uzak bir sayfaya gidilirken (sona ekle, sil, çoğalt) doğrudan
    // oraya: yoksa önce eski konumun çevresi kurulup hemen sökülüyordu.
    const hedefId = ilk ? selectedPageId : kay.acilisHedefi;
    kay.acilisHedefi = null;
    const r = hedefId ? kay.yer.find((x) => x.id === hedefId) : null;
    if (ilk) geriSayfa = selectedPageId;
    if (ilk || (r && Math.abs(r.top - kay.y) * fitScale * zoom > kay.bh * 2.5)) {
      kay.y = r ? r.top - 12 / (fitScale * zoom) : 0;
      kay.hazir = true;
      kaydirUygula();
    }
    kaydirMonte();
  }

  /** Yer tutucunun rengi: sayfanın ekrandaki kâğıt rengi (koyu sayfa açıkken koyu; PDF koyu gri). */
  function yerRengi(p) {
    const koyu = koyuKagit(p);
    if (p.pdf) return koyu ? "#111" : "#fff";
    return koyu || p.bg || PAPER_COLOR;
  }

  function kaydirSonaEkle() {
    const simdi = performance.now();
    if (simdi - kay.sonEkleme < 900) return;
    kay.sonEkleme = simdi;
    if (editingObjects) setEditing(false);
    flushInk();
    const id = store.addPage(notebookId, pages().length, store.initialTemplate());
    if (id) selectPage(id);
  }

  /** Sayfa ekran enine oturur; döndürünce / bölme genişleyince görünümün ortası yerinde kalır. */
  function kaydirSigdir() {
    if (!kay.kolon) return;
    // Ölçü yalnız burada okunur (sığdırma / yeniden boyutlanma): kaydırırken her karede okumak
    // az önce yazılan transform yüzünden zorunlu yerleşim hesabı yaptırıyordu.
    const bw = kay.bw = editorBody.clientWidth, bh = kay.bh = editorBody.clientHeight;
    const sekmePay = pages().some((p) => p.sekme) ? SEKME_DIS * 2 + 8 : 0;
    const merkez = kay.y + kay.gorH / 2;
    fitScale = Math.max(0.1, Math.min((bw - 16) / (kay.W + sekmePay), 2.4));
    stage.style.width = kay.W + "px";
    stage.style.height = kay.H + "px";
    if (kay.hazir && kay.gorH) kay.y = merkez - bh / (fitScale * zoom) / 2;
    kaydirUygula();
  }

  function kaydirUygula() {
    const s = fitScale * zoom;
    const gorW = kay.bw / s;
    const gorH = kay.bh / s;
    kay.gorH = gorH;
    kay.y = Math.min(Math.max(kay.y, 0), Math.max(0, kay.H - gorH));
    kay.x = kay.W <= gorW ? -(gorW - kay.W) / 2 : Math.min(Math.max(kay.x, 0), kay.W - gorW);
    // Ekran pikseline yuvarlanır: kesirli kaymada tuval ve yazı bulanıklaşmasın.
    const dpr = window.devicePixelRatio || 1;
    const tx = Math.round(-kay.x * s * dpr) / dpr;
    const ty = Math.round(-kay.y * s * dpr) / dpr;
    stage.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
    stage.dataset.scale = String(s);
    stage.style.setProperty("--sahne-olcek", String(s));
    // Kayarken sahne kendi katmanında (will-change, bkz. apple.css): her kare yalnız birleştirilsin,
    // yeniden boyanmasın. Durunca kalkar ki yakınlaştırılmış hâl yeni ölçekte keskin çizilsin.
    if (!kay.hareketZ) editorBody.classList.add("kayiyor");
    clearTimeout(kay.hareketZ);
    kay.hareketZ = setTimeout(() => { kay.hareketZ = 0; editorBody.classList.remove("kayiyor"); }, 200);
    if (Math.abs(s - kay.sonOlcek) > 0.0005) {
      kay.sonOlcek = s;
      clearTimeout(resolutionTimer);
      resolutionTimer = setTimeout(() => { for (const ink of inks.values()) ink.setResolution(fitScale * zoom); }, 160);
    }
    if (!kay.kare) kay.kare = requestAnimationFrame(kaydirGuncelle);
  }

  function kaydirGuncelle() {
    kay.kare = 0;
    if (!kaydirmaModu() || !kay.kolon) return;
    kaydirMonte();
    if (kay.algila && !kay.hedefId) { kay.algila = false; kaydirSayfasiniBul(); }
  }

  /** Görünen sayfaları ve bir buçuk ekran çevresini kurar, iki ekrandan uzaktakileri söker. */
  function kaydirMonte() {
    if (!kay.kolon) return;
    const gorH = kay.gorH || kay.bh / (fitScale * zoom);
    const ust = kay.y, alt = kay.y + gorH;
    const yakin = gorH * 0.6, uzak = gorH * 2;
    for (const r of kay.yer) {
      const kurulu = kay.monte.has(r.id);
      if (!kurulu && r.top + r.h > ust - yakin && r.top < alt + yakin) {
        const page = pages().find((p) => p.id === r.id);
        if (page) kaydirKur(page, r);
      } else if (kurulu && (r.top + r.h < ust - uzak || r.top > alt + uzak) && sokulebilir(r.id)) {
        kaydirSok(r.id);
      }
    }
  }

  function kaydirKur(page, r) {
    const stack = pageStack(page);
    stack.style.position = "absolute";
    stack.style.left = (kay.W - r.w) / 2 + "px";
    stack.style.top = r.top + "px";
    kay.kolon.append(stack);
    kay.monte.set(page.id, stack);
    stackKipi(stack);
    const ink = inks.get(page.id);
    if (ink) ink.setResolution(fitScale * zoom);
  }

  /** Seçili sayfa, yazılan / seçimi süren sayfa ve açık panelin bağlı olduğu sayfa sökülmez. */
  function sokulebilir(id) {
    if (id === selectedPageId) return false;
    const ink = inks.get(id);
    if (ink && (yaziyor(ink) || ink.live || ink.selection || ink.lasso)) return false;
    if (ink && popover && popover._ink === ink) return false;
    // Klavyeyle yazılan yazı kutusu ve hücresi yazılan tablo: sökülünce odak ve yazılan metin kaybolur.
    if (tabloYazi && tabloYazi.pageId === id) return false;
    if (editingTextId) {
      const page = pages().find((p) => p.id === id);
      if (page && (page.objects || []).some((o) => o.id === editingTextId)) return false;
    }
    return true;
  }

  // Avuç koruması: Apple Pencil kâğıttayken parmak (avuç) kaydırmaz, yakınlaştırmaz. Kalem olayları
  // gövdeden izlenir; son olaydan 1 sn sonra basılı sayılmaz (kaybolan pointerup kaydırmayı kilitlemesin).
  const YAZI_ZAMANASIMI = 1000;
  const kalem = { basili: false, son: 0 };
  /** Bu tuval (ya da herhangi biri) şu an yazılıyor mu: kalem ya da çizen parmak. */
  function yaziyor(ink = null) {
    const t = performance.now();
    const bak = (k) => k.activePointer !== null && t - (k.sonOlay || 0) < YAZI_ZAMANASIMI;
    if (ink) return bak(ink);
    for (const k of inks.values()) if (bak(k)) return true;
    return kalemBasili();
  }
  /** Apple Pencil kâğıtta mı (avuç koruması yalnız buna bakar: parmakla çizerken iki parmak yine kaydırır). */
  function kalemBasili() {
    return kalem.basili && performance.now() - kalem.son < YAZI_ZAMANASIMI;
  }
  const kalemIzle = (e) => {
    if (e.pointerType !== "pen") return;
    if (e.type === "pointerdown") kalem.basili = true;
    else if (e.type === "pointerup" || e.type === "pointercancel") kalem.basili = false;
    kalem.son = performance.now();
  };
  for (const tur of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) editorBody.addEventListener(tur, kalemIzle, true);

  function kaydirSok(id) {
    const stack = kay.monte.get(id);
    kay.monte.delete(id);
    const ink = inks.get(id);
    if (ink) {
      ink.canvas.remove();
      // Tuval belleği hemen geri dönsün (iOS toplam tuval sınırı; renderStage'deki gibi).
      ink.canvas.width = ink.canvas.height = 0;
      if (ink.vurgu) ink.vurgu.width = ink.vurgu.height = 0;
      inks.delete(id);
      // Geri Al sayfası (geriSayfa) kalır: Geri Al'a basınca önce o sayfaya kayılıp yeniden kurulur.
      if (activeInk === ink) activeInk = null;
    }
    if (stack) stack.remove();
  }

  /** Ekranda en çok görünen sayfa seçili sayfa olur: sayaç, Geri Al, cetvel ve adres ona geçer. */
  function kaydirSayfasiniBul() {
    const ust = kay.y, alt = kay.y + kay.gorH;
    let en = null, enGor = 0;
    for (const r of kay.yer) {
      if (r.top > alt) break;
      const gor = Math.min(alt, r.top + r.h) - Math.max(ust, r.top);
      if (gor > enGor + 0.5) { en = r; enGor = gor; }
    }
    if (!en || en.id === selectedPageId) return;
    // Kalem (ya da çizen parmak) bir sayfaya yazarken seçili sayfa yerinde kalır.
    if (yaziyor()) return;
    // Yalnız sayaç, cetvel ve adres görünen sayfaya geçer; Geri Al son yazılan sayfada kalır (geriSayfa).
    selectedPageId = en.id;
    if (ruler) refreshRulers();
    renderTopbar();
    clearTimeout(kay.kayitZamanlayici);
    kay.kayitZamanlayici = setTimeout(() => {
      rememberOpen(notebookId, selectedPageId);
      sonSayfaYaz(notebookId, selectedPageId);
      if (!bolme) adresYaz(`#/n/${notebookId}/p/${selectedPageId}`);
    }, 400);
  }

  /** O sayfanın başına kay; yakınsa akarak, uzaksa doğrudan. */
  function kaydirSayfaya(id, animasyon = false) {
    const r = kay.yer.find((x) => x.id === id);
    if (!r || !kay.kolon) return;
    kaydirDur();
    const s = fitScale * zoom;
    const gorH = kay.bh / s;
    const hedef = Math.min(Math.max(r.top - 12 / s, 0), Math.max(0, kay.H - gorH));
    // Hedef sayfa hemen kurulur: Geri Al ve araçlar kayma bitmeden o sayfaya bağlı olsun.
    if (!kay.monte.has(id)) { const page = pages().find((p) => p.id === id); if (page) kaydirKur(page, r); }
    if (geriSayfa === id && inks.get(id)) activeInk = inks.get(id);
    renderTopbar();
    const bas = kay.y;
    if (!animasyon || Math.abs(hedef - bas) * s > kay.bh * 2.5) {
      kay.y = hedef;
      kaydirUygula();
      kaydirMonte();
      return;
    }
    kay.hedefId = id;
    const t0 = performance.now(), sure = 380;
    const bitir = () => { kay.anim = 0; kay.hedefId = null; kay.y = hedef; kaydirUygula(); kaydirMonte(); };
    const adim = (t) => {
      const u = Math.min(1, Math.max(0, (t - t0) / sure));
      kay.y = bas + (hedef - bas) * (1 - Math.pow(1 - u, 3));
      kaydirUygula();
      if (u < 1) kay.anim = requestAnimationFrame(adim);
      else { clearTimeout(kay.animYedek); bitir(); }
    };
    kay.anim = requestAnimationFrame(adim);
    // Kare çizilmeyen (arka plandaki) sekmede de kayma yarıda kalmasın.
    kay.animYedek = setTimeout(() => { if (kay.anim) { cancelAnimationFrame(kay.anim); bitir(); } }, sure + 300);
  }

  function kaydirDur() {
    if (kay.akis) { cancelAnimationFrame(kay.akis); kay.akis = 0; }
    if (kay.anim) { cancelAnimationFrame(kay.anim); kay.anim = 0; }
    clearTimeout(kay.animYedek);
    kay.hedefId = null;
  }

  /** Geri Al / İleri Al yığını. Dikey kaydırmada son yazılan sayfanınki (tuvali sökülmüş olsa da). */
  function geriYigini() {
    if (kaydirmaModu() && kay.kolon && geriSayfa) {
      const ink = inks.get(geriSayfa);
      if (ink) return ink.gecmis;
      if (pages().some((p) => p.id === geriSayfa)) return gecmisler.get(geriSayfa) || null;
    }
    return activeInk ? activeInk.gecmis : null;
  }
  function geriYapilabilir(ileri) {
    const g = geriYigini();
    return !!(g && (ileri ? g.redo : g.undo).length);
  }
  /** Geri Al (ileri: İleri Al). Dikey kaydırmada sayfa görünmüyorsa önce oraya kayılır, sonra geri alınır. */
  function geriIleri(ileri) {
    if (!geriYapilabilir(ileri)) return;
    if (kaydirmaModu() && kay.kolon && geriSayfa && pages().some((p) => p.id === geriSayfa)) {
      const id = geriSayfa;
      if (!inks.get(id) || !gorunenAralik(id)) { kaydirSayfaya(id, false); kay.algila = true; }
      if (inks.get(id)) activeInk = inks.get(id);
    }
    if (!activeInk) return;
    const biz = activeInk;
    // Yazı düzenlerken Geri Al yalnız düzenlemeden vazgeçer (ink.undo); eşli adıma dokunma.
    if (biz.yaziOturum) { if (ileri) biz.redo(); else biz.undo(); return; }
    // Sayfalar arası taşıma (2.16) iki sayfanın yığınına birer adım koyar; eşli adım iki sayfada BİRLİKTE
    // geri / ileri alınır. Değişmez: taşınan nesne her an tam bir sayfada (yoksa ya iki sayfada aynı
    // kimlikle durur ya da hiçbirinde durmaz, editör kapanınca dosyası kalıcı silinirdi).
    const g0 = biz.gecmis;
    const ust = (ileri ? g0.redo : g0.undo).at(-1);
    const es = ust && esAdimlar.get(ust);
    const bizSayfa = biz.page && biz.page.id;
    if (!es || !bizSayfa) { if (ileri) biz.redo(); else biz.undo(); return; }
    const esSayfa = pages().find((p) => p.id === es.pageId);
    // Öbür sayfanın yığını: tuvali sökülmüş olsa da (dikey kaydırma, sayfa çevirme) liste üzerinden.
    const esG = esSayfa && (inks.get(es.pageId) ? inks.get(es.pageId).gecmis : gecmisler.get(es.pageId));
    const esYigin = esG && (ileri ? esG.redo : esG.undo);
    const sira = (s) => pages().findIndex((p) => p.id === s) + 1;
    const karar = esliGeriKarari(esYigin, es.adim);
    if (karar === "bekle") {
      // Eşi öbür sayfada daha derinde: yalnız bir tarafı almak nesneyi ikilerdi / yok ederdi.
      toast(ileri ? `Önce ${sira(es.pageId)}. sayfadaki değişikliği ileri al` : `Önce ${sira(es.pageId)}. sayfadaki değişikliği geri al`);
      return;
    }
    if (karar === "kayip") {
      // Eşi artık yok (öbür sayfa silindi, geçmişi sınırdan düştü ya da yeni değişiklik ileri al'ı sildi).
      if (ileri) {
        // Taşımayı tek tarafta yinelemek nesneyi yok ederdi: bu dal artık yinelenemez.
        g0.redo.length = 0;
        renderTopbar();
        toast("Taşıma yinelenemez: öbür sayfa değişti");
        return;
      }
      biz.undo();
      tekTarafliDuzelt(es, bizSayfa);
      // Bu geri almanın ileri al adımı eşsiz: tek başına yinelenirse nesne yine yok olurdu.
      g0.redo.pop();
      activeInk = biz; geriSayfa = bizSayfa;
      renderTopbar();
      return;
    }
    if (ileri) biz.redo(); else biz.undo();
    yiginGeriIleri(es.pageId, ileri);
    // Öbür tuvalin onChange'i Geri Al'ı ona bağladı; bu sayfada kalsın.
    activeInk = biz; geriSayfa = bizSayfa;
    const yeniBiz = (ileri ? g0.undo : g0.redo).at(-1);
    const yeniEs = (ileri ? esG.undo : esG.redo).at(-1);
    if (yeniBiz && yeniEs) {
      esAdimlar.set(yeniBiz, { ...es, adim: yeniEs });
      esAdimlar.set(yeniEs, { ...es, pageId: bizSayfa, adim: yeniBiz });
    }
    renderTopbar();
  }
  /** Bir sayfada tek adım geri / ileri: tuvali varsa onunla, yoksa yalnız yığın + store üzerinden. */
  function yiginGeriIleri(pageId, ileri) {
    const ink = inks.get(pageId);
    if (ink) {
      // Öbür sayfada yazı düzenleniyorsa ink.undo yalnız düzenlemeden vazgeçerdi: önce bitir.
      if (ink.yaziOturum) ink.yaziDuzenleVazgec();
      if (ileri) ink.redo(); else ink.undo();
      return;
    }
    const g = gecmisler.get(pageId);
    if (!g) return;
    const kaynak = ileri ? g.redo : g.undo, hedef = ileri ? g.undo : g.redo;
    if (!kaynak.length) return;
    const anlik = kaynak.pop();
    store.updatePage(notebookId, pageId, (p) => { hedef.push(sayfaAnligi(p)); anligiYukle(p, anlik); });
    const page = pages().find((p) => p.id === pageId);
    if (page) nesneKatmaniniYenile(page);
  }
  /**
   * Eşi kaybolmuş taşıma adımı tek tarafta geri alındıktan sonra öbür sayfayı düzeltir (geçmişsiz):
   * kaynak sayfa geri aldıysa nesne hedeften kalkar; hedef geri aldıysa nesne kaynağa eski hâliyle döner.
   */
  function tekTarafliDuzelt(es, bizSayfa) {
    const t = es.tasima;
    if (!t) return;
    const kaynakGeriAldi = bizSayfa === t.kaynakId;
    const obur = pages().find((p) => p.id === (kaynakGeriAldi ? t.hedefId : t.kaynakId));
    if (!obur) return;
    store.updatePage(notebookId, obur.id, (p) => { p.objects = tekTarafliDuzeltme(p.objects, t, kaynakGeriAldi); });
    nesneKatmaniniYenile(obur);
  }
  /**
   * Eşli geri-al adımları (sayfalar arası taşıma): adım → { pageId, adim, tasima } (öbür sayfadaki eşi;
   * tasima: { kaynakId, hedefId, nesneler: [{ nesne (kaynaktaki asıl hâli), hedefId }] }).
   */
  const esAdimlar = new WeakMap();

  /** Parmağı izle (ekran pikseli): içerik parmakla birlikte gider. */
  function kaydirKaydir(dx, dy) {
    const s = fitScale * zoom;
    kay.y -= dy / s;
    kay.x -= dx / s;
    kay.algila = true;
    kaydirUygula();
  }

  /** Bırakınca hızıyla akar, iOS'taki gibi yavaşlar (ms başına 0,998). Hız: ekran px / ms. */
  function kaydirAkit(vx, vy) {
    kaydirDur();
    let hx = -vx, hy = -vy;
    if (Math.hypot(hx, hy) < 0.12) return;
    let onceki = performance.now();
    const adim = (t) => {
      const dt = Math.min(48, Math.max(0, t - onceki));
      onceki = t;
      const s = fitScale * zoom;
      const y0 = kay.y, x0 = kay.x;
      kay.y += hy * dt / s;
      kay.x += hx * dt / s;
      kay.algila = true;
      kaydirUygula();
      // Kenara dayanan eksende akış biter.
      if (kay.y === y0 && dt > 0) hy = 0;
      if (kay.x === x0 && dt > 0) hx = 0;
      const k = Math.pow(0.998, dt);
      hx *= k; hy *= k;
      if (Math.hypot(hx, hy) < 0.02) { kay.akis = 0; return; }
      kay.akis = requestAnimationFrame(adim);
    };
    kay.akis = requestAnimationFrame(adim);
  }

  /** Ekrandaki bir noktayı sabit tutarak yakınlaştır (çimdik, çift dokunuş, ⌃ + tekerlek). */
  function kaydirZoomNokta(z, istemci, cekirdek = null, yapistir = true) {
    const r = editorBody.getBoundingClientRect();
    const s0 = fitScale * zoom;
    const mx = istemci.x - r.left, my = istemci.y - r.top;
    const nokta = cekirdek || { x: kay.x + mx / s0, y: kay.y + my / s0 };
    zoom = Math.max(KAYDIR_ZOOM[0], Math.min(KAYDIR_ZOOM[1], z));
    // Kıstırmada genişliğe sığdırmaya yapışır; ön ayar / ⌘± adımı (yapistir false) tam yüzdeye gider
    // (yoksa %101'lik genişlikten ⌘- ile %100'e inmek 1'e geri yapışıp hiç uzaklaştırmıyordu).
    if (yapistir && Math.abs(zoom - 1) < 0.03) zoom = 1;
    const s = fitScale * zoom;
    kay.x = nokta.x - mx / s;
    kay.y = nokta.y - my / s;
    kay.algila = true;
    kaydirUygula();
    zoomRozeti();
  }

  /** Tek parmak kaydırsın mı: parmak çizer/siler ayarında tuvale inen parmak yazıyor, kaydırmıyor. */
  function kaydirTekParmak(e) {
    // Kalem yazarken avuç / ikinci parmak sayfayı kaydırmasın.
    if (yaziyor()) return false;
    if (e.pointerType !== "touch") return true;
    const t = e.target;
    if (!t || !t.closest) return true;
    // Düğmeye ("Sayfa ekle", yer işareti dili) inen parmak ne kaydırır ne çift dokunuşla yakınlaşır.
    // Form doldurma çerçevesi düğme ama üstünden başlayan parmak kaydırabilir (dokunup kalkınca doldurur).
    if (t.closest("button:not(.pdf-form-alan), .sekme-dil")) return false;
    if (isFrosted() && !store.settings.pencilOnly && t.closest(".layer-covers.capture")) return false;
    if (textSelectMode && t.closest(".layer-text")) return false;
    if (store.settings.fingerAction === "navigate" || okumaModu) return true;
    return !t.closest(".layer-ink:not(.disabled)");
  }

  const kaydirmaJestleri = {
    aktif: () => kaydirmaModu() && !!kay.kolon,
    engel: () => kalemBasili(),
    dur: () => kaydirDur(),
    tekParmak: (e) => kaydirTekParmak(e),
    surukle: (dx, dy) => kaydirKaydir(dx, dy),
    birak: (vx, vy) => kaydirAkit(vx, vy),
    pinchBasla: (mid) => {
      if (kalemBasili()) { kay.pinch = null; return; }
      const r = editorBody.getBoundingClientRect();
      const s = fitScale * zoom;
      kay.pinch = { zoom0: zoom, nokta: { x: kay.x + (mid.x - r.left) / s, y: kay.y + (mid.y - r.top) / s } };
    },
    pinch: (oran, mid) => { if (kay.pinch) kaydirZoomNokta(kay.pinch.zoom0 * oran, mid, kay.pinch.nokta); },
    pinchBitti: () => { kay.pinch = null; },
    ciftDokunus: (p) => kaydirZoomNokta(Math.abs(zoom - 1) > 0.02 ? 1 : 2, p)
  };

  // Fare tekerleği / dokunmatik yüzey: kaydırır; ⌃ (ya da yüzeyde iki parmak açma) yakınlaştırır.
  const onTekerlek = (e) => {
    if (!kaydirmaModu() || !kay.kolon) return;
    e.preventDefault();
    kaydirDur();
    if (e.ctrlKey) { kaydirZoomNokta(zoom * Math.exp(-e.deltaY * 0.01), { x: e.clientX, y: e.clientY }); return; }
    const birim = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? kay.bh : 1;
    kaydirKaydir(-e.deltaX * birim, -e.deltaY * birim);
  };
  editorBody.addEventListener("wheel", onTekerlek, { passive: false });
  // Akan sayfaya kalemle de dokununca durur: kâğıt kalemin altından kaymasın. Akışı durduran dokunuş
  // yalnız durdurur: altındaki PDF bağlantısını açmaz (akarken dokunan parmak bağlantıyı hedeflemiyor).
  const akisiDurduranlar = new WeakSet();
  const kaydirmayiDurdur = (e) => { if (kay.akis || kay.anim) { akisiDurduranlar.add(e); kaydirDur(); } };
  editorBody.addEventListener("pointerdown", kaydirmayiDurdur, true);
  // Gövde overflow: hidden ama sütun ondan çok uzun: ekran dışındaki yazı kutusuna odaklanmak
  // (focus / scrollIntoView) gövdeyi tarayıcı eliyle kaydırıp transform'la kaydırmayı kaydırıyordu.
  // Tarayıcının kaydırması sıfırlanır, kaydırma yalnız kay.y.
  const onGovdeKaydi = () => {
    if (!kaydirmaModu() || (!editorBody.scrollTop && !editorBody.scrollLeft)) return;
    editorBody.scrollTop = 0;
    editorBody.scrollLeft = 0;
  };
  editorBody.addEventListener("scroll", onGovdeKaydi);

  /** Sayfanın ekranda görünen dikey aralığı (sayfa biriminde); dikey kaydırmada yeni nesne oraya konur. */
  function gorunenAralik(id) {
    if (!kaydirmaModu() || !kay.kolon) return null;
    const r = kay.yer.find((x) => x.id === id);
    if (!r) return null;
    const ust = Math.max(kay.y, r.top), alt = Math.min(kay.y + kay.gorH, r.top + r.h);
    return alt > ust ? { ust: ust - r.top, alt: alt - r.top } : null;
  }

  /** Bir ekranın bir kısmı kadar kay (klavyede ↑ ↓). */
  function kaydirAdim(yon) {
    kaydirDur();
    kay.y += yon * kay.gorH * 0.2;
    kay.algila = true;
    kaydirUygula();
  }

  /** Dikey kaydırmada yer işaretleri her sayfanın sağ kenarında, o sayfanın yüksekliğinde. */
  function kaydirSekmeleri(kolon) {
    const turler = sekmeTurleri();
    const list = pages();
    list.forEach((page, i) => {
      const r = kay.yer[i];
      if (!page.sekme || !r) return;
      const tur = Math.min(turler.length - 1, Math.max(0, page.sekme.tur | 0));
      const bant = (r.h * 0.8) / turler.length;
      const y = Number.isFinite(page.sekme.y)
        ? page.sekme.y * r.h - SEKME_BOY / 2
        : r.h * 0.08 + bant * (tur + 0.5) - SEKME_BOY / 2;
      const kenar = h("div", { class: "sekme-kenari", style: { left: (kay.W - r.w) / 2 + "px", top: r.top + "px", width: r.w + "px", height: r.h + "px" } });
      const el = h("div", {
        class: "sekme sag",
        style: { "--renk": turler[tur].renk, top: y + "px", height: SEKME_BOY + "px", width: (SEKME_DIS + SEKME_IC) + "px", left: (r.w - SEKME_IC) + "px", zIndex: "10" }
      }, h("div", { class: "sekme-dil", role: "button", tabindex: "0", "aria-label": `Yer işareti${turler[tur] && turler[tur].ad ? " " + turler[tur].ad : ""}, ${i + 1}. sayfa` }));
      sekmeSuruklenebilir(el, page, r.h);
      kenar.append(el);
      kolon.append(kenar);
    });
  }

  /**
   * Defterin sonundaki arka kapağı seç.
   *
   * Ayrı seçilebiliyor: ön kapak pembe olup arkası düz olabilir. Seçilmemişse
   * ön kapağın aynısı kullanılıyor.
   */
  function arkaKapakSec() {
    const secenekler = [...COVER_PRESETS, ...store.settings.customCovers.map((asset) => ({ pattern: "plain", color: "#DDDDDD", imageAsset: asset }))];
    const grid = h("div", { class: "hscroll", style: { flexWrap: "wrap", gap: "18px" } });
    const sec = (kapak) => {
      store.mutate(notebookId, (n) => { n.backCover = kapak; });
      closeModal();
      renderStage();
    };
    grid.append(h("div", { class: "mini-cover ayni" + (nb().backCover ? "" : " selected"), role: "button", tabindex: "0", "aria-label": "Ön kapakla aynı",
      onTap: () => sec(null) }, coverElement(nb().cover), h("span", {}, "Ön kapakla aynı")));
    for (const secenek of secenekler) {
      grid.append(h("div", { class: "mini-cover" + (sameCover(secenek, nb().backCover) ? " selected" : ""), role: "button", tabindex: "0",
        onTap: () => sec(secenek) }, coverElement(secenek)));
    }
    grid.append(h("div", { class: "mini-cover", role: "button", tabindex: "0", "aria-label": "Kendi görselini ekle",
      style: { display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: "8px", border: "1.5px dashed rgba(93,88,214,0.6)", color: "var(--accent)", fontSize: "14px", fontWeight: "600" },
      onTap: async () => {
        const file = await pickFile("file-image");
        if (!file) return;
        try {
          const { blob } = await shrinkImage(file, 1200);
          const asset = await store.importAsset(blob, file.name);
          store.setSetting("customCovers", [...store.settings.customCovers, asset]);
          sec({ pattern: "plain", color: "#DDDDDD", imageAsset: asset });
          setTimeout(() => openCoverFit(notebookId, "backCover", renderStage), 250);
        } catch (error) { toast("Kapak eklenemedi: " + error.message); }
      } }, svgIcon("plus", 26), "Kendi görselim"));
    openModal(h("div", { class: "dialog", style: { width: "min(760px, 100%)" } },
      h("h3", {}, "Arka Kapak"),
      h("p", {}, "Defterin sonunda duran kapak."),
      grid));
  }

  /**
   * Defterin sonu.
   *
   * Son açılımın boş yarısında "Sayfa ekle" yazıyordu; orası aslında kitabın
   * bittiği yer, yani arka kapak. Sayfa eklemek üst çubuktaki + ile.
   */
  function emptyPage(size) {
    // Arka kapak ayrı seçilebiliyor; seçilmemişse ön kapağın aynısı.
    const kapak = nb().backCover || nb().cover || { color: nb().coverColor || "#F4A7C0", pattern: "plain" };
    // page-stack sınıfı VERİLMİYOR: editör o sınıftaki her öğede mürekkep
    // katmanları arıyor, arka kapakta yok.
    const el = h("div", { class: "back-cover", style: { width: size.w + "px", height: size.h + "px" }, role: "button", tabindex: "0" },
      coverElement(kapak));
    pressable(el, { onTap: arkaKapakSec, onLong: arkaKapakSec });
    return el;
  }

  function toPageCoords(e, stackEl, page) {
    const rect = stackEl.getBoundingClientRect();
    return { x: (e.clientX - rect.left) * page.size.w / rect.width, y: (e.clientY - rect.top) * page.size.h / rect.height };
  }

  /** Yalnızca kağıt katmanını yeniden çizer (renk değişince tuvaller korunur). */
  function repaintBackgrounds() {
    for (const el of stage.querySelectorAll(".page-stack")) {
      const page = pages().find((p) => p.id === el.dataset.pageId);
      if (!page) continue;
      renderBackground(el.querySelector(".page-bg"), page);
      // Kâğıt açık/koyu değişmiş olabilir: fosforlu karışımı ve koyu sayfa mürekkep eşlemesi yeniden.
      const ink = !el.classList.contains("static") && inks.get(page.id);
      if (ink) ink.redraw();
    }
  }

  function pageStack(page) {
    const stack = h("div", { class: "page-stack", style: { width: page.size.w + "px", height: page.size.h + "px" } });
    stack.dataset.pageId = page.id;
    const bg = h("div", { class: "page-bg" });
    renderBackground(bg, page);
    const objectsLayer = h("div", { class: "layer-objects" });
    const canvas = h("canvas", { class: "layer-ink", "aria-label": "Çizim alanı" });
    // Fosforlu ayrı tuvalde, mürekkebin altında: CSS çarpma (multiply) karışımıyla PDF yazısı koyu kalır.
    const vurguCanvas = h("canvas", { class: "layer-vurgu", "aria-hidden": "true" });
    const coversLayer = h("div", { class: "layer-covers" });
    const selectLayer = h("div", { class: "layer-select" });
    const textLayer = h("div", { class: "layer-text" + (textSelectMode ? " active" : "") });
    // Bağlantı rozetleri çizimin üstünde: kalemle de dokunulabilsin (nesne katmanı çizimin altında).
    const linkLayer = h("div", { class: "layer-baglanti" });
    stack._linkLayer = linkLayer;
    // PDF form alanları (yalnız Form doldurma kipinde görünür; değerler yazı nesnesi olarak saklanır).
    const formLayer = h("div", { class: "layer-form" });
    stack.append(bg, objectsLayer, vurguCanvas, canvas, selectLayer, coversLayer, textLayer, linkLayer, formLayer);
    if (page.pdf && !textLines.has(page.id)) {
      pdfTextLines(page.pdf, page.size).then((lines) => textLines.set(page.id, lines)).catch(() => textLines.set(page.id, []));
    }
    if (page.pdf) {
      pdfTextItems(page.pdf, page.size).then((items) => metinKatmaniKur(textLayer, items, h, () => fitScale * zoom)).catch(() => {});
      pdfSayfaBagla(stack, page, formLayer);
    }
    const ink = new InkCanvas(canvas, page, {
      gecmis: gecmisBak(page.id),
      vurguTuvali: vurguCanvas,
      fosforluDuz: () => !!store.settings.fosforluDuz,
      ilkOlcek: () => (kaydirmaModu() ? fitScale * zoom : 1),
      getTool: () => tool,
      pencilOnly: () => store.settings.pencilOnly,
      pressureWidth: () => store.settings.pressureWidth,
      fingerAction: () => store.settings.fingerAction,
      eraser: () => store.settings.eraser,
      shapeRecognition: () => store.settings.shapeRecognition !== false,
      holdDelay: () => (store.settings.shapeRecognition === false ? 0 : (store.settings.shapeHoldMs == null ? 600 : store.settings.shapeHoldMs)),
      rulerSnap: () => store.settings.rulerSnap !== false,
      smoothing: () => (store.settings.smoothing == null ? 2 : store.settings.smoothing),
      ruler: () => (ruler && selectedPageId === page.id ? ruler : null),
      textLines: () => (store.settings.pdfHizala === false ? null : textLines.get(page.id) || null),
      highlightRange: () => store.settings.fosforluAralik || [3, 18],
      onTextStroke: (satir) => fosforluCevir(page, stack, satir),
      karalamaSilme: () => store.settings.karalamaSilme !== false,
      daireSecim: () => store.settings.daireSecim !== false,
      kursunEgim: () => store.settings.kursunEgim !== false,
      lazer: () => store.settings.lazer,
      onKaralamaSildi: (sayi) => toast(`Karalama ${sayi} çizgiyi sildi · Geri almak için ⟲`),
      strokeEtiketi: () => ses.strokeEtiketi(),
      soluk: (stroke) => ses.soluk(stroke),
      onSelection: (bounds) => { const kement = ink.sonKement; ink.sonKement = null; renderSelection(stack, page, bounds, kement); },
      onEraseEnd: () => { if (tool.tool === "eraser" && lastPen) { tool = { ...lastPen }; renderBench(); renderTopbar(); applyModes(); } },
      toPageCoords: (e) => toPageCoords(e, stack, page),
      neighborFor: (dir) => {
        if (!spreadMode()) return null;
        const list = pages();
        const index = list.findIndex((p) => p.id === page.id);
        const left = index - (index % 2);
        const otherIndex = index + dir;
        if (otherIndex < left || otherIndex > left + 1 || !list[otherIndex]) return null;
        const other = list[otherIndex];
        const ink = inks.get(other.id);
        if (!ink) return null;
        return { ink, offset: dir === 1 ? -page.size.w : other.size.w };
      },
      onNesneGeriYuklendi: () => nesneleriYenidenKur(page, stack),
      butceBolen: () => (dortModu() ? 4 : 1),
      onChange: () => { activeInk = ink; geriSayfa = page.id; gecmisAl(page.id, ink.gecmis); if (isInking()) store.noteColorUsed(tool.color); store.mutate(notebookId, () => {}); renderTopbar(); invalidateSnapshot(page); refreshFrost(stack, page); }
    });
    inks.set(page.id, ink);
    // Dikey kaydırmada sayfayı kaydırmak için inen parmak o sayfayı seçmez (sayaç ve Geri Al görünen sayfada kalır).
    const kaydiranParmak = (e) => kaydirmaModu() && e.pointerType === "touch" && !editingObjects && (store.settings.fingerAction === "navigate" || okumaModu);
    canvas.addEventListener("pointerdown", (e) => {
      const eskiCubuk = selectLayer.querySelector(".kement-goruntu-bar");
      if (eskiCubuk) eskiCubuk.remove();
      if (kaydiranParmak(e)) return;
      activeInk = ink;
      geriSayfa = page.id;
      if (selectedPageId !== page.id) { selectedPageId = page.id; adresYaz(`#/n/${notebookId}/p/${page.id}`); }
      renderTopbar();
    });
    // Çift sayfada örtü/nesne katmanına dokununca da o sayfa "seçili" olur (post-it oraya gider).
    stack.addEventListener("pointerdown", (e) => { if (!kaydiranParmak(e) && selectedPageId !== page.id) { selectedPageId = page.id; renderTopbar(); } }, true);
    renderObjects(objectsLayer, page, stack);
    renderCovers(coversLayer, page, stack);
    stack._layers = { objectsLayer, coversLayer, canvas, selectLayer, textLayer, linkLayer, formLayer };
    stack._pageId = page.id;
    renderRuler(stack, page);
    yorumKatmani(stack, page);
    cetvelOlcusunuBagla(stack, page, ink);
    // Geçerli kipler (form doldurma, metin seçme, okuma, nesne düzenleme) yeni kurulan yığına da: sayfa
    // sayfa görünümde çevirince form katmanı görünmüyor, tuval devre dışı kalmıyordu.
    stackKipi(stack);
    return stack;
  }

  // ---------- kement seçimi (kutuya alıp taşı / büyüt / döndür) ----------

  function renderSelection(stack, page, bounds, kement = null) {
    const layer = stack._layers.selectLayer;
    layer.replaceChildren();
    // Kement nesneleri de kapsadıysa (merkezi içinde kalan en az iki nesne): "Grupla" sunulur.
    // Grup yalnız nesnelerden oluşur; çizgiler gruba girmez.
    const kementtekiler = kement ? nesnelerKementte(page, kement) : [];
    if (!bounds) {
      if (popover && popover.dataset.kind === "selection") closePopover();
      if (kementtekiler.length >= 2) layer.append(grupCubugu(page, kementtekiler, kement));
      // Mürekkep yok ama kement bir alanı çevirdi (PDF, fotoğraf, yazı kutusu): yalnız Görüntü Al.
      else if (kement && alanKutusu(kement, page.size, 30)) layer.append(goruntuCubugu(page, kement));
      return;
    }
    const ink = inks.get(page.id);
    const item = { id: "selection", rect: { ...bounds }, rotation: 0 };
    const start = { rect: { ...bounds } };
    const box = h("div", { class: "selection-box" });
    placeItem(box, item);
    let editing = false;
    // Mürekkebe bağlı bağlantılar seçimle birlikte taşınır (aynı Geri Al adımında: beginSelectionEdit
    // nesneleri de anlığa alıyor, bağlantılar ondan sonra yerinde değişiyor).
    const baglar = secimBaglantilari(ink).map((o) => ({ o, rect: { ...o.rect }, rotation: o.rotation || 0 }));
    makeTransformable(box, item, stack, page, () => {
      ink.commit();
      editing = false;
      if (baglar.length) nesneKatmaniniYenile(page);
      renderSelection(stack, page, ink.selectionBounds());
    }, null, (rect, rotation) => {
      if (!editing) { ink.beginSelectionEdit(); editing = true; }
      const donusum = {
        dx: (rect.x + rect.w / 2) - (start.rect.x + start.rect.w / 2),
        dy: (rect.y + rect.h / 2) - (start.rect.y + start.rect.h / 2),
        scale: rect.w / start.rect.w,
        rotate: rotation,
        center: { x: start.rect.x + start.rect.w / 2, y: start.rect.y + start.rect.h / 2 }
      };
      ink.applySelectionTransform(donusum);
      for (const b of baglar) baglantiyiDonustur(b, donusum);
    });
    addHandles(box);
    layer.append(box, selectionBar(ink, stack, page, bounds, kementtekiler, kement));
    if (popover && popover.dataset.kind === "selection") closePopover();
  }

  /** Seçimin üstünde küçük cam çubuk: taşı/kopyala/çoğalt/kes/renk/öne/arkaya/sil. Sayfayı kaplamaz. */
  function selectionBar(ink, stack, page, bounds, kementtekiler = [], kement = null) {
    const acts = selectionActions(ink);
    const item = (icon, label, fn, cls = "") => h("button", { type: "button", class: "sel-item" + (cls ? " " + cls : ""), "aria-label": label, onTap: (e) => { e.stopPropagation(); fn(); } }, svgIcon(icon, 18), h("span", {}, label));
    const bar = h("div", { class: "sel-bar", style: { left: Math.min(Math.max(bounds.x + bounds.w / 2, 215), Math.max(page.size.w - 215, 215)) + "px", top: Math.max(bounds.y - 14, 70) + "px" } },
      item("copy", "Kopyala", acts.copy), item("duplicate", "Çoğalt", acts.duplicate), item("scissors", "Kes", acts.cut),
      item("pen", "Renk", () => openColorPanel({ onPick: acts.recolor, title: "Seçim Rengi" })),
      item("layerUp", "Öne", acts.front), item("layerDown", "Arkaya", acts.back),
      item("text", "Düzenle", acts.duzenle),
      item("rotate", "Çevir", (e) => popoverMenu(bar.querySelector(".sel-cevir") || bar, [
        { title: "Yatay Çevir", icon: "rotate", onSelect: acts.cevirX },
        { title: "Dikey Çevir", icon: "rotate", onSelect: acts.cevirY }]), "sel-cevir"),
      item("link", "Bağlantı", () => kementBaglantisi(ink, page, ink.selectionBounds() || bounds)),
      kementtekiler.length >= 2 ? item("objects", "Grupla", () => grupla(page, kementtekiler)) : null,
      // Kementin çevirdiği alan (yoksa seçimin kutusu); çizgiler taşındıysa güncel kutu.
      item("camera", "Görüntü", () => kementGoruntusu(page, kement, ink.selectionBounds() || bounds)),
      item("trash", "Sil", acts.remove, "danger"));
    bar.addEventListener("pointerdown", (e) => e.stopPropagation());
    cubuguSigdir(bar, page, bounds);
    return bar;
  }

  /** Çubuk sayfanın kenarından taşmasın (sayfa taşanı kesiyor): gerçek genişliğine göre ortala. */
  function cubuguSigdir(bar, page, kutu) {
    requestAnimationFrame(() => {
      const yari = bar.offsetWidth / 2 + 6;
      if (!yari || yari * 2 > page.size.w) return;
      bar.style.left = Math.min(Math.max(kutu.x + kutu.w / 2, yari), page.size.w - yari) + "px";
    });
  }

  /** Mürekkep seçilmeden kementle çevrilen alan: Görüntü Al ve Kapat. */
  function goruntuCubugu(page, kement) {
    const kutu = alanKutusu(kement, page.size);
    const item = (icon, label, fn) => h("button", { type: "button", class: "sel-item", "aria-label": label, onTap: (e) => { e.stopPropagation(); fn(); } }, svgIcon(icon, 18), h("span", {}, label));
    const bar = h("div", { class: "sel-bar kement-goruntu-bar", style: { left: (kutu.x + kutu.w / 2) + "px", top: Math.max(kutu.y - 14, 70) + "px" } },
      item("camera", "Görüntü Al", () => { bar.remove(); kementGoruntusu(page, kement, null); }),
      item("close", "Kapat", () => bar.remove()));
    bar.addEventListener("pointerdown", (e) => e.stopPropagation());
    cubuguSigdir(bar, page, kutu);
    return bar;
  }

  /**
   * Görüntü Al: kementin çevirdiği alan (kâğıt + nesneler + mürekkep + ezber örtüleri) PNG olarak.
   * Kâğıt arka planı isteğe bağlı (kapalıyken saydam). Panoya kopyala, paylaş / kaydet ya da sayfaya
   * çıkartma olarak ekle. Çizim dışa aktarmanın yolu (renderPageCanvas), kırpma kementin şekliyle.
   */
  async function kementGoruntusu(page, kement, kutuYedek) {
    flushInk();
    const cokgen = kement && kement.length >= 3 ? kement.map((q) => [q[0], q[1]])
      : kutuYedek ? [[kutuYedek.x, kutuYedek.y], [kutuYedek.x + kutuYedek.w, kutuYedek.y], [kutuYedek.x + kutuYedek.w, kutuYedek.y + kutuYedek.h], [kutuYedek.x, kutuYedek.y + kutuYedek.h]] : null;
    const kutu = cokgen ? alanKutusu(cokgen, page.size) : null;
    if (!kutu) { toast("Görüntü için daha büyük bir alan çevir"); return; }
    const durum = { arkaPlan: true, blob: null, url: null, sira: 0 };
    const onizleme = h("img", { class: "goruntu-onizleme", alt: "Seçilen alanın görüntüsü", draggable: "false" });
    const cerceve = h("div", { class: "goruntu-cerceve yukleniyor" }, onizleme);
    const bilgi = h("div", { class: "sp-row-sub goruntu-bilgi" }, "Hazırlanıyor…");
    const uret = async () => {
      const sira = ++durum.sira;
      durum.blob = null;
      cerceve.classList.add("yukleniyor");
      const olcek = alanOlcegi(page.size, Math.max(2, Math.min(3, window.devicePixelRatio || 2)));
      const tam = await renderPageCanvas(page, olcek, { background: durum.arkaPlan, opaque: false, ortuler: true });
      const kesit = alanKirp(tam, cokgen, kutu, olcek);
      tam.width = tam.height = 0;   // iOS tuval belleği hemen geri dönsün
      const blob = await new Promise((r) => kesit.toBlob(r, "image/png"));
      if (sira !== durum.sira) return;
      if (!blob) { bilgi.textContent = "Görüntü hazırlanamadı"; return; }
      durum.blob = blob;
      if (durum.url) URL.revokeObjectURL(durum.url);
      durum.url = URL.createObjectURL(blob);
      onizleme.src = durum.url;
      cerceve.classList.remove("yukleniyor");
      cerceve.classList.toggle("saydam", !durum.arkaPlan);
      bilgi.textContent = `${kesit.width} × ${kesit.height} piksel · PNG`;
    };
    let acik = true;
    const anahtar = h("button", { class: "toggle pink on", type: "button", role: "switch", "aria-checked": "true", "aria-label": "Kâğıt arka planı",
      onTap: () => { durum.arkaPlan = !durum.arkaPlan; anahtar.classList.toggle("on", durum.arkaPlan); anahtar.setAttribute("aria-checked", String(durum.arkaPlan)); uret(); } });
    const dosyaAdi = () => `${(nb().title || "defter").replace(/[\\/:*?"<>|]+/g, "-")}-goruntu.png`;
    const kopyala = async () => {
      if (!durum.blob) return;
      try {
        if (!navigator.clipboard || !navigator.clipboard.write || typeof ClipboardItem === "undefined") throw new Error("pano yok");
        await navigator.clipboard.write([new ClipboardItem({ "image/png": durum.blob })]);
        toast("Görüntü panoya kopyalandı");
      } catch (_) {
        toast("Panoya kopyalanamadı; Paylaş ile kaydedebilirsin");
      }
    };
    const paylas = () => { if (durum.blob) dosyalariPaylas([new File([durum.blob], dosyaAdi(), { type: "image/png" })], nb().title || "Görüntü"); };
    const sayfayaEkle = async () => {
      if (!durum.blob) return;
      let asset = null;
      // Görsel kaydedildikten sayfaya konana kadar temizlik onu silmesin.
      const korumayiBirak = store.varlikKoru(() => (asset ? [asset] : []));
      let sticker = null;
      try {
        // Kement görüntüsü 2-3 kat ölçekte çiziliyor: sayfaya konan kopya diğer görseller gibi küçültülür.
        const { blob: kucuk } = await shrinkImage(durum.blob, 1600);
        asset = await store.importAsset(kucuk || durum.blob, "goruntu.png");
        const w = kutu.w, yuk = kutu.h;
        sticker = { id: uid(), kind: "sticker", asset, rect: { x: Math.max(0, Math.min(kutu.x + 24, page.size.w - w)), y: Math.max(0, Math.min(kutu.y + 24, page.size.h - yuk)), w, h: yuk }, rotation: 0, z: maxZ(page) + 1 };
        nesneAdimi(page.id);
        store.updatePage(notebookId, page.id, (p) => { p.objects.push(sticker); });
      } catch (error) {
        toast("Eklenemedi: " + (error && error.message ? error.message : "hata"));
        return;
      } finally { korumayiBirak(); }
      acik = false;
      closeModal();
      const ink = inks.get(page.id);
      if (ink) ink.clearSelection();
      touchPage(page);
      selectedObjectId = sticker.id;
      setEditing(true);
      toast("Görüntü sayfaya eklendi");
    };
    // Başka sayfaya / deftere gönder: görüntü oraya çıkartma olarak konur, üstünde kaynağa götüren bağlantı (4.11).
    const baskaSayfaya = () => {
      if (!durum.blob) return;
      const blob = durum.blob;
      baglantiPenceresi(null, (hedef) => kementGoruntusuGonder(page, kutu, blob, hedef), null,
        { baslik: "Görüntüyü Gönder", webYok: true, dugme: "Gönder", bosSayfa: "Sayfa no (boş: ilk sayfa)", varsayilanSayfa: pages().findIndex((p) => p.id === page.id) + 2 });
    };
    const eylem = (icon, ad, fn, ana = false) => h("button", { class: "goruntu-eylem" + (ana ? " ana" : ""), type: "button", onTap: fn }, svgIcon(icon, 22), h("span", {}, ad));
    openModal(h("div", { class: "dialog goruntu-pencere", style: { width: "100%" } },
      h("h3", {}, "Görüntü Al"),
      cerceve, bilgi,
      h("div", { class: "sp-toggle-row goruntu-secenek" },
        h("div", { class: "sp-row-text" }, h("div", { class: "sp-row-title" }, "Kâğıt arka planı"), h("div", { class: "sp-row-sub" }, "Kapalıyken yalnız yazı ve nesneler, saydam zeminle.")),
        anahtar),
      h("div", { class: "goruntu-eylemler" },
        eylem("copy", "Kopyala", kopyala, true),
        eylem("share", "Paylaş / Kaydet", paylas),
        eylem("photo", "Sayfaya Ekle", sayfayaEkle),
        eylem("forward", "Başka Sayfaya", baskaSayfaya)),
      h("div", { class: "dialog-buttons" }, h("button", { class: "btn", type: "button", onTap: closeModal }, "Kapat"))),
    { onClose: () => { acik = false; durum.sira++; setTimeout(() => { if (durum.url) URL.revokeObjectURL(durum.url); }, 1000); } });
    try { await uret(); } catch (error) { if (acik) bilgi.textContent = "Görüntü hazırlanamadı: " + error.message; }
  }

  /**
   * Kement görüntüsünü başka sayfaya (bu defter ya da başka defter) çıkartma olarak koyar. Çıkartmanın
   * bağlantısı kaynağa döner: üstündeki mavi işarete dokununca görüntünün alındığı sayfa açılır.
   * Bu defterdeki sayfada Geri Al'a girer; başka defterdeki sayfa o defterin geçmişinde değil.
   */
  async function kementGoruntusuGonder(kaynak, kutu, blob, hedef) {
    const n = store.notebook(hedef.defter);
    const hedefSayfa = n && (n.pages.find((p) => p.id === hedef.sayfa) || n.pages[0]);
    if (!hedefSayfa) { toast("Hedef sayfa bulunamadı"); return; }
    let asset = null;
    const korumayiBirak = store.varlikKoru(() => (asset ? [asset] : []));
    let sticker = null;
    try {
      const { blob: kucuk } = await shrinkImage(blob, 1600);
      asset = await store.importAsset(kucuk || blob, "goruntu.png");
      // Hedef sayfa daha küçükse sığacak kadar küçült; sayfanın ortasına koy.
      const olcek = Math.min(1, (hedefSayfa.size.w - 48) / kutu.w, (hedefSayfa.size.h - 48) / kutu.h);
      const w = Math.round(kutu.w * olcek), yuk = Math.round(kutu.h * olcek);
      sticker = { id: uid(), kind: "sticker", asset, rect: { x: Math.round((hedefSayfa.size.w - w) / 2), y: Math.round((hedefSayfa.size.h - yuk) / 2), w, h: yuk }, rotation: 0, z: maxZ(hedefSayfa) + 1 };
      if (hedefSayfa.id !== kaynak.id) sticker.baglanti = { tur: "sayfa", defter: notebookId, sayfa: kaynak.id };
      if (n.id === notebookId) nesneAdimi(hedefSayfa.id);
      store.updatePage(n.id, hedefSayfa.id, (p) => { (p.objects || (p.objects = [])).push(sticker); });
    } catch (error) {
      toast("Gönderilemedi: " + (error && error.message ? error.message : "hata"));
      return;
    } finally { korumayiBirak(); }
    const ink = inks.get(kaynak.id);
    if (ink) ink.clearSelection();
    const sira = n.pages.findIndex((p) => p.id === hedefSayfa.id) + 1;
    if (n.id === notebookId) {
      const st = stackFor(hedefSayfa.id);
      if (st && st._layers) nesneKatmaniniYenile(hedefSayfa); else touchPage(hedefSayfa);
      toast(`Görüntü ${sira}. sayfaya gönderildi` + (sticker.baglanti ? " · mavi işaret buraya döner" : ""), 3600);
    } else {
      toast(`Görüntü "${n.title}" defterinin ${sira}. sayfasına gönderildi · mavi işaret buraya döner`, 3600);
    }
  }

  function selectionActions(ink) {
    // Bağlantılar panoya çizgilerle birlikte girer (Yapıştır çizgilerle aynı kaydırmayla koyar).
    const kopyala = () => { clipboard.strokes = ink.selectedStrokes().map((s) => structuredClone(s)); clipboard.objects = secimBaglantilari(ink).map((o) => structuredClone(o)); };
    return {
      copy: () => { kopyala(); toast("Kopyalandı: sayfada parmağını basılı tut, Yapıştır çıkar"); renderBench(); },
      duplicate: () => {
        const baglar = secimBaglantilari(ink);
        ink.duplicateSelection();
        if (!baglar.length) return;
        baglantilariEkle(ink.page, baglar, 24, 24);
        // Seçim çubuğu kopyalar eklenmeden kuruldu: kopyanın bağlantıları da taşınsın diye yeniden kur.
        const st = stackFor(ink.page.id);
        if (st && st._layers) renderSelection(st, ink.page, ink.selectionBounds());
      },
      cut: () => { kopyala(); secimiSil(ink); toast("Kesildi; Yapıştır ile başka yere koy"); renderBench(); },
      recolor: (hex) => ink.recolorSelection(hex),
      front: () => { ink.bringSelectionFront(); toast("Öne alındı"); },
      back: () => { ink.sendSelectionBack(); toast("Arkaya gönderildi"); },
      duzenle: () => openYaziPanel(ink),
      yenidenDiz: () => openYaziPanel(ink, false, "diz"),
      cevirX: () => secimiCevir(ink, "x"),
      cevirY: () => secimiCevir(ink, "y"),
      remove: () => secimiSil(ink)
    };
  }

  /** Kement seçimini aynalar (mürekkep + bağlı bağlantılar); tek Geri Al adımı (ink.flipSelection). */
  function secimiCevir(ink, eksen) {
    const baglar = secimBaglantilari(ink);
    const m = ink.flipSelection(eksen);
    if (!m) return;
    if (!baglar.length) return;
    for (const o of baglar) {
      if (eksen === "x") o.rect.x = 2 * m.x - o.rect.x - o.rect.w;
      else o.rect.y = 2 * m.y - o.rect.y - o.rect.h;
    }
    nesneKatmaniniYenile(ink.page);
  }

  // ---------- mürekkebe bağlı bağlantılar ----------
  // kementBaglantisi seçimin kutusunu kaplayan görünmez "link" nesnesi ekliyor. Mürekkep kementle
  // taşınınca / silinince / kopyalanınca bağlantı geride kalıyordu. Kutusu seçimin kutusunun içinde
  // kalan bağlantı mürekkebe ait sayılır. Değişiklik ink'in kendi adımından SONRA yapılıyor: o adım
  // nesneleri de anlığa aldığı için Geri Al ikisini birlikte geri getirir (tek adım).

  function secimBaglantilari(ink) {
    const b = ink.selectionBounds();
    const page = ink.page;
    if (!b || !page || !page.objects) return [];
    // Bağlantı en az 24×24 kuruluyor (kementBaglantisi): küçük seçimde kutu sağa/aşağı taşar.
    const pay = 6;
    const x1 = b.x + Math.max(24, b.w), y1 = b.y + Math.max(24, b.h);
    return page.objects.filter((o) => o.kind === "link" && o.rect &&
      o.rect.x >= b.x - pay && o.rect.y >= b.y - pay && o.rect.x + o.rect.w <= x1 + pay && o.rect.y + o.rect.h <= y1 + pay);
  }

  /** Taşı / büyüt / döndür: bağlantının merkezi seçimle aynı dönüşümden geçer, boyu ölçekle büyür. */
  function baglantiyiDonustur(b, { dx, dy, scale, rotate, center }) {
    const rad = rotate * Math.PI / 180;
    const px = (b.rect.x + b.rect.w / 2 - center.x) * scale, py = (b.rect.y + b.rect.h / 2 - center.y) * scale;
    const cx = px * Math.cos(rad) - py * Math.sin(rad) + center.x + dx;
    const cy = px * Math.sin(rad) + py * Math.cos(rad) + center.y + dy;
    const w = b.rect.w * scale, h = b.rect.h * scale;
    b.o.rect = { x: cx - w / 2, y: cy - h / 2, w, h };
    b.o.rotation = b.rotation + rotate;
  }

  /** Seçimi (mürekkep + bağlı bağlantılar) siler; tek Geri Al adımı. */
  function secimiSil(ink) {
    const ids = new Set(secimBaglantilari(ink).map((o) => o.id));
    ink.deleteSelection();
    if (!ids.size) return;
    store.updatePage(notebookId, ink.page.id, (p) => { p.objects = p.objects.filter((o) => !ids.has(o.id)); });
    nesneKatmaniniYenile(ink.page);
  }

  /** Bağlantıların kopyalarını kaydırarak ekler (Çoğalt / Yapıştır); adımı çağıran açmış olmalı. */
  function baglantilariEkle(page, baglar, dx, dy) {
    const kopyalar = baglar.map((o) => {
      const c = structuredClone(o);
      c.id = uid(); delete c.grup; delete c.kilitli; delete c.daktilo;
      c.rect = { ...o.rect, x: o.rect.x + dx, y: o.rect.y + dy };
      c.z = maxZ(page) + 1;
      return c;
    });
    store.updatePage(notebookId, page.id, (p) => { (p.objects || (p.objects = [])).push(...kopyalar); });
    nesneKatmaniniYenile(page);
  }

  /** Kementin içinde (merkezi çokgende) kalan nesneler: yalnız sayfanın kendi nesneleri. */
  function nesnelerKementte(page, cokgen) {
    if (!cokgen || cokgen.length < 3) return [];
    // Kement > Neler seçilsin: "Nesne" kapalıysa kement nesneleri almaz (ink.js kementSuzgeci).
    if (store.settings.kementSuzgec && store.settings.kementSuzgec.nesne === false) return [];
    const icinde = (x, y) => {
      let ic = false;
      for (let i = 0, j = cokgen.length - 1; i < cokgen.length; j = i++) {
        const [xi, yi] = cokgen[i], [xj, yj] = cokgen[j];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-9) + xi) ic = !ic;
      }
      return ic;
    };
    return (page.objects || []).filter((o) => icinde(o.rect.x + o.rect.w / 2, o.rect.y + o.rect.h / 2));
  }

  /** Kement yalnız nesneleri aldıysa: küçük çubuk, "Grupla" (hepsi aynı gruptaysa "Grubu çöz"). */
  function grupCubugu(page, nesneler, kement = null) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity;
    for (const o of nesneler) { x0 = Math.min(x0, o.rect.x); y0 = Math.min(y0, o.rect.y); x1 = Math.max(x1, o.rect.x + o.rect.w); }
    const ayniGrup = nesneler[0].grup && nesneler.every((o) => o.grup === nesneler[0].grup);
    const item = (icon, label, fn) => h("button", { type: "button", class: "sel-item", "aria-label": label, onTap: (e) => { e.stopPropagation(); fn(); } }, svgIcon(icon, 18), h("span", {}, label));
    const bar = h("div", { class: "sel-bar grup-bar", style: { left: Math.min(Math.max((x0 + x1) / 2, 130), Math.max(page.size.w - 130, 130)) + "px", top: Math.max(y0 - 14, 70) + "px" } },
      h("span", { class: "sel-bilgi" }, `${nesneler.length} nesne`),
      ayniGrup
        ? item("objects", "Grubu çöz", () => { bar.remove(); grubuCoz(page, nesneler[0].grup); })
        : item("objects", "Grupla", () => { bar.remove(); grupla(page, nesneler); }),
      kement ? item("camera", "Görüntü", () => { bar.remove(); kementGoruntusu(page, kement, null); }) : null,
      item("close", "Kapat", () => bar.remove()));
    bar.addEventListener("pointerdown", (e) => e.stopPropagation());
    return bar;
  }

  function grupla(page, nesneler) {
    const ids = new Set(nesneler.map((o) => o.id));
    const g = uid();
    nesneAdimi(page.id);
    store.updatePage(notebookId, page.id, (p) => { for (const o of p.objects) if (ids.has(o.id)) o.grup = g; });
    nesneKatmaniniYenile(page);
    toast(`${ids.size} nesne gruplandı · düzenleme kipinde birlikte taşınır`);
  }

  function grubuCoz(page, g) {
    nesneAdimi(page.id);
    store.updatePage(notebookId, page.id, (p) => { for (const o of p.objects) if (o.grup === g) delete o.grup; });
    nesneKatmaniniYenile(page);
    toast("Grup çözüldü");
  }

  /** Seçili mürekkep için bağlantı: seçimin kutusunu kaplayan görünmez bağlantı nesnesi (kind "link"). */
  function kementBaglantisi(ink, page, bounds) {
    if (!bounds) return;
    baglantiPenceresi(null, (hedef) => {
      const object = { id: uid(), kind: "link", rect: { x: bounds.x, y: bounds.y, w: Math.max(24, bounds.w), h: Math.max(24, bounds.h) }, rotation: 0, z: maxZ(page) + 1, baglanti: hedef };
      nesneAdimi(page.id);
      store.updatePage(notebookId, page.id, (p) => { p.objects.push(object); });
      ink.clearSelection();
      nesneKatmaniniYenile(page);
      toast("Bağlantı eklendi. Mavi işarete dokununca açılır.");
    });
  }

  // ---------- bağlantılar (sayfa / defter / web) ----------
  //
  // object.baglanti = { tur: "sayfa", defter, sayfa } ya da { tur: "web", url }. Sayfa KİMLİĞİYLE tutulur:
  // sayfa taşınsa da bağlantı aynı sayfaya gider; numara her gösterimde yeniden hesaplanır.

  function webAdresi(metin) {
    let s = (metin || "").trim();
    if (!s) return null;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = "https://" + s;
    try {
      const u = new URL(s);
      if (!/^https?:$/.test(u.protocol) || !(u.hostname.includes(".") || u.hostname === "localhost")) return null;
      return u.href;
    } catch (_) { return null; }
  }

  function baglantiEtiketi(b) {
    if (!b) return "";
    if (b.tur === "web") { try { return new URL(b.url).host; } catch (_) { return b.url || ""; } }
    const n = store.notebook(b.defter);
    if (!n || n.isTrashed) return "silinmiş defter";
    const i = b.sayfa ? n.pages.findIndex((p) => p.id === b.sayfa) : -1;
    const sayfa = i >= 0 ? `${i + 1}. sayfa` : (b.sayfa ? "silinmiş sayfa" : "baştan");
    return b.defter === notebookId ? sayfa : `${n.title} · ${sayfa}`;
  }

  function baglantiyaGit(b) {
    if (!b) return;
    if (b.tur === "web") {
      const url = webAdresi(b.url);
      if (!url) { toast("Bağlantının adresi geçersiz"); return; }
      confirmDialog("Web sayfası açılsın mı?", url, "Aç", () => { window.open(url, "_blank", "noopener,noreferrer"); }, false);
      return;
    }
    const n = store.notebook(b.defter);
    if (!n || n.isTrashed) { toast("Bağlantının defteri artık yok"); return; }
    const sayfaVar = !!b.sayfa && n.pages.some((p) => p.id === b.sayfa);
    if (b.sayfa && !sayfaVar) toast("Bağlantının sayfası silinmiş");
    if (b.defter === notebookId) {
      const hedef = sayfaVar ? b.sayfa : null;
      if (hedef && (hedef !== selectedPageId || kaydirmaModu())) selectPage(hedef);
      return;
    }
    flushInk();
    navigate(`#/n/${b.defter}` + (sayfaVar ? `/p/${b.sayfa}` : ""));
  }

  /**
   * Bağlantı penceresi: bu defterde sayfa no, başka defter (+ sayfa) ya da web adresi.
   * secenek (kement görüntüsünü gönderirken): { baslik, dugme, webYok, bosSayfa, varsayilanSayfa }.
   */
  function baglantiPenceresi(mevcut, kaydet, kaldir = null, secenek = {}) {
    const digerleri = store.activeNotebooks.filter((n) => n.id !== notebookId);
    let tur = !mevcut ? "sayfa" : mevcut.tur === "web" ? "web" : mevcut.defter === notebookId ? "sayfa" : "defter";
    if (tur === "defter" && !digerleri.some((n) => n.id === mevcut.defter)) tur = "sayfa";
    const sayiGirdisi = (ph) => h("input", { class: "text-input", type: "number", inputmode: "numeric", min: "1", placeholder: ph, autocomplete: "off" });
    const sayfaNo = sayiGirdisi(`Sayfa no (1–${pages().length})`);
    if (secenek.varsayilanSayfa >= 1 && secenek.varsayilanSayfa <= pages().length) sayfaNo.value = String(secenek.varsayilanSayfa);
    const defterSec = h("select", { class: "select baglanti-defter", "aria-label": "Defter" }, ...digerleri.map((n) => h("option", { value: n.id }, n.title)));
    const defterSayfa = sayiGirdisi(secenek.bosSayfa || "Sayfa no (boş: kaldığı yer)");
    const webGirdi = h("input", { class: "text-input", type: "url", inputmode: "url", placeholder: "ornek.com/sayfa", autocomplete: "off", spellcheck: "false" });
    if (mevcut && mevcut.tur === "web") webGirdi.value = mevcut.url || "";
    else if (mevcut && mevcut.defter === notebookId) { const i = pages().findIndex((p) => p.id === mevcut.sayfa); if (i >= 0) sayfaNo.value = String(i + 1); }
    else if (mevcut && mevcut.defter) {
      defterSec.value = mevcut.defter;
      const n = store.notebook(mevcut.defter);
      const i = n ? n.pages.findIndex((p) => p.id === mevcut.sayfa) : -1;
      if (i >= 0) defterSayfa.value = String(i + 1);
    }
    const govde = h("div", { class: "baglanti-govde" });
    const ileti = h("p", { class: "kilit-ileti", role: "alert" });
    const seg = h("div", { class: "segmented baglanti-tur", role: "group", "aria-label": "Bağlantı türü" });
    const ciz = () => {
      seg.replaceChildren(...[["sayfa", "Bu defter"], ["defter", "Başka defter"], ["web", "Web"]].filter(([k]) => !(secenek.webYok && k === "web")).map(([k, ad]) =>
        h("button", { type: "button", class: tur === k ? "active" : "", "aria-pressed": String(tur === k), disabled: k === "defter" && !digerleri.length,
          onTap: () => { tur = k; ileti.textContent = ""; ciz(); } }, ad)));
      govde.replaceChildren(...(tur === "sayfa" ? [sayfaNo]
        : tur === "defter" ? [defterSec, defterSayfa]
        : [webGirdi, h("p", { class: "kilit-not" }, "Dokununca önce sorulur, sonra yeni sekmede açılır.")]));
    };
    const tamam = () => {
      let hedef = null;
      if (tur === "sayfa") {
        const k = parseInt(sayfaNo.value, 10);
        if (!(k >= 1 && k <= pages().length)) { ileti.textContent = `1 ile ${pages().length} arasında bir sayfa no yaz.`; return; }
        hedef = { tur: "sayfa", defter: notebookId, sayfa: pages()[k - 1].id };
      } else if (tur === "defter") {
        const n = store.notebook(defterSec.value);
        if (!n) { ileti.textContent = "Bir defter seç."; return; }
        const k = defterSayfa.value.trim() ? parseInt(defterSayfa.value, 10) : 0;
        if (defterSayfa.value.trim() && !(k >= 1 && k <= n.pages.length)) { ileti.textContent = `Bu defterde 1–${n.pages.length} arası sayfa var.`; return; }
        hedef = { tur: "sayfa", defter: n.id, sayfa: k ? n.pages[k - 1].id : null };
      } else {
        const url = webAdresi(webGirdi.value);
        if (!url) { ileti.textContent = "Geçerli bir web adresi yaz (ör. ornek.com)."; return; }
        hedef = { tur: "web", url };
      }
      closeModal();
      kaydet(hedef);
    };
    for (const g of [sayfaNo, defterSayfa, webGirdi]) g.addEventListener("keydown", (e) => { if (e.key === "Enter") tamam(); });
    ciz();
    openModal(h("div", { class: "dialog baglanti-pencere", style: { width: "100%" } },
      h("h3", {}, secenek.baslik || (mevcut ? "Bağlantıyı Düzenle" : "Bağlantı Ekle")),
      seg, govde, ileti,
      h("div", { class: "dialog-buttons" },
        kaldir ? h("button", { class: "btn danger", type: "button", onTap: () => { closeModal(); kaldir(); } }, "Kaldır") : null,
        h("button", { class: "btn", type: "button", onTap: closeModal }, "Vazgeç"),
        h("button", { class: "btn primary", type: "button", onTap: tamam }, secenek.dugme || "Kaydet"))));
    setTimeout(() => { const g = govde.querySelector("input"); if (g) g.focus(); }, 60);
  }

  /** Bağlantılı nesnenin sağ üst köşesindeki rozet (döndürülmüşse döndürülmüş köşede). */
  function baglantiRozeti(object, dx) {
    const a = (object.rotation || 0) * Math.PI / 180;
    const cx = object.rect.x + dx + object.rect.w / 2, cy = object.rect.y + object.rect.h / 2;
    const ox = object.rect.w / 2, oy = -object.rect.h / 2;
    const b = object.baglanti;
    const rozet = h("button", { class: "baglanti-rozet" + (b.tur === "web" ? " web" : ""), type: "button", title: baglantiEtiketi(b), "aria-label": "Bağlantı: " + baglantiEtiketi(b),
      style: { left: (cx + ox * Math.cos(a) - oy * Math.sin(a)) + "px", top: (cy + ox * Math.sin(a) + oy * Math.cos(a)) + "px" },
      onTap: (e) => { e.stopPropagation(); if (!editingObjects) baglantiyaGit(b); } }, svgIcon("link", 15));
    rozet.dataset.obj = object.id;
    rozet.addEventListener("pointerdown", (e) => e.stopPropagation());
    return rozet;
  }

  /** Dışa aktarma (PDF) için sayfadaki bağlantı alanları: web adresi ya da bu defterde sayfa sırası. */
  function baglantiAlanlari(page) {
    const list = pages();
    const out = [];
    for (const o of page.objects || []) {
      const b = o.baglanti;
      if (!b) continue;
      const a = (o.rotation || 0) * Math.PI / 180, c = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a));
      const w = o.rect.w * c + o.rect.h * sn, hh = o.rect.w * sn + o.rect.h * c;
      const cx = o.rect.x + o.rect.w / 2, cy = o.rect.y + o.rect.h / 2;
      const x0 = Math.max(0, cx - w / 2), y0 = Math.max(0, cy - hh / 2), x1 = Math.min(page.size.w, cx + w / 2), y1 = Math.min(page.size.h, cy + hh / 2);
      if (x1 - x0 < 2 || y1 - y0 < 2) continue;
      const alan = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      if (b.tur === "web") { const url = webAdresi(b.url); if (url) out.push({ ...alan, url }); }
      else if (b.defter === notebookId) { const k = list.findIndex((p) => p.id === b.sayfa); if (k >= 0) out.push({ ...alan, sayfa: k }); }
    }
    return out;
  }

  // ---------- PDF paketi: PDF içi bağlantılar, seçimden işaretleme, form doldurma (pdfbag.js) ----------

  /** Dışa aktarma: sayfanın kendi bağlantıları + PDF'in kendi bağlantıları (iç bağlantı defterdeki sıraya çevrilir). */
  async function disaBaglantiAlanlari(page) {
    const out = baglantiAlanlari(page);
    if (!page.pdf) return out;
    let notlar;
    try { notlar = await pdfNotlari(page.pdf, page.size); } catch (_) { return out; }
    const list = pages();
    const simdiki = list.findIndex((p) => p.id === page.id);
    for (const b of notlar.baglar) {
      const x0 = Math.max(0, b.x), y0 = Math.max(0, b.y), x1 = Math.min(page.size.w, b.x + b.w), y1 = Math.min(page.size.h, b.y + b.h);
      if (x1 - x0 < 2 || y1 - y0 < 2) continue;
      const alan = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      if (b.url) { const url = webAdresi(b.url); if (url) out.push({ ...alan, url }); continue; }
      const id = b.pdfSayfa != null ? hedefSayfa(list, page.pdf.asset, b.pdfSayfa, simdiki) : null;
      const k = id ? list.findIndex((p) => p.id === id) : b.eylem ? eylemSirasi(b.eylem, simdiki, list.length) : null;
      if (k != null && k >= 0) out.push({ ...alan, sayfa: k });
    }
    return out;
  }

  /** PDF sayfasının bağlantılarını (dokununca açılır) ve form alanlarını yığına bağlar. */
  function pdfSayfaBagla(stack, page, formLayer) {
    const notlar = () => pdfNotlari(page.pdf, page.size);
    pdfBaglantilariniBagla(stack, {
      notlar,
      izin: (e) => pdfBagIzni(e),
      noktasi: (e) => toPageCoords(e, stack, page),
      git: (b) => pdfBagaGit(b, page.id),
      ipucu: pdfBagIpucu,
      // Kaydırma kipinde parmak 6 px kayınca kaydırma başlıyor (gestures.js): bağlantı da o eşikte bırakılır.
      yol: () => (kaydirmaModu() ? KAYDIR_START : 0),
      // Parmak dokunuşu çift dokunuş (yakınlaştırma) penceresi bitene kadar bekler; ikinci dokunuş iptal eder.
      ertele: (e) => (e.pointerType === "touch" ? DOUBLE_TAP_MS + 20 : 0)
    });
    notlar().then((n) => {
      formLayer._alanlar = n.alanlar;
      if (!n.alanlar.length) return;
      formIlkDegerleriniAktar(page.id, n.alanlar);
      formAlanlariniCiz(stack, page.id);
    }).catch(() => {});
  }

  /**
   * PDF bağlantısı bu dokunuşla açılabilir mi. Kalem yazarken bağlantı açılmasın: parmak (Sayfa çevirir
   * ayarında) ya da Okuma modunda her dokunuş; fare avuç değil, Okuma modunda tıklayınca açar.
   * Avuç koruması: kalem kâğıttayken, bir tuval yazılırken ya da kalem kalkalı PDF_BAG_KALEM_ARA ms
   * olmadan inen parmak açmaz (yazarken kâğıda değen avuç Etsy planlayıcısında gün bağlantısına basıyordu).
   * Akan kaydırmayı durduran dokunuş da açmaz.
   */
  const PDF_BAG_KALEM_ARA = 600;
  function pdfBagIzni(e) {
    if (editingObjects || textSelectMode || formModu || flip.active || akisiDurduranlar.has(e)) return false;
    if (e.pointerType === "touch") {
      if (yaziyor() || performance.now() - kalem.son < PDF_BAG_KALEM_ARA) return false;
      return okumaModu || store.settings.fingerAction === "navigate";
    }
    return okumaModu;
  }

  /** PDF bağlantısını izler: dış adres önce sorulur, iç bağlantı aynı PDF'ten gelen defter sayfasına gider. */
  function pdfBagaGit(b, kaynakId) {
    if (b.url) {
      if (/^(mailto|tel):/i.test(b.url)) {
        confirmDialog(/^mailto:/i.test(b.url) ? "E-posta yazılsın mı?" : "Aransın mı?", b.url.replace(/^(mailto|tel):/i, ""), "Aç", () => { window.open(b.url, "_blank", "noopener"); }, false);
        return;
      }
      baglantiyaGit({ tur: "web", url: b.url });
      return;
    }
    const list = pages();
    const simdiki = list.findIndex((p) => p.id === kaynakId);
    const kaynak = list[simdiki];
    let hedef = null;
    if (b.pdfSayfa != null && kaynak && kaynak.pdf) hedef = hedefSayfa(list, kaynak.pdf.asset, b.pdfSayfa, simdiki);
    else if (b.eylem) { const i = eylemSirasi(b.eylem, simdiki, list.length); if (i != null) hedef = list[i].id; }
    if (!hedef) { toast(b.pdfSayfa != null ? "Bağlantının gittiği PDF sayfası bu defterde yok" : "Bu bağlantı açılamıyor"); return; }
    if (hedef !== selectedPageId || kaydirmaModu()) selectPage(hedef);
  }

  /** İlk bağlantılı PDF'te bir kez: nasıl açılacağını söyle. */
  function pdfBagIpucu() {
    try { if (localStorage.getItem("notdefteri.pdfBagIpucu")) return; localStorage.setItem("notdefteri.pdfBagIpucu", "1"); } catch (_) { return; }
    // Dokunmatik olmayan ekranda (fare) bağlantı Okuma modunda tıklayınca açılır.
    const dokunmatik = typeof navigator !== "undefined" && navigator.maxTouchPoints > 0;
    toast(!dokunmatik ? "Bu PDF'te bağlantılar var: Okuma modunda tıklayınca açılır"
      : store.settings.fingerAction === "navigate" ? "Bu PDF'te bağlantılar var: açmak için parmağınla dokun"
      : "Bu PDF'te bağlantılar var: Okuma modunda dokununca açılır", 4200);
  }

  // Seçimden işaretleme (4.1): PDF metni seçilince altında renk + Vurgula / Altını Çiz / Üstünü Çiz.
  // Çizgiler sıradan mürekkep (fosforlu layer-vurgu'da, kalem çizgisi mürekkepte): silgi, kement, Geri Al çalışır.
  isaretCubugu = isaretCubuguBagla({
    h, toast,
    renkler: VURGU_RENKLERI.map(([ad, c]) => [ad, c.toUpperCase()]),
    aktif: () => textSelectMode,
    kapsar: (el) => stage.contains(el),
    altSinir: () => { const r = bench.getBoundingClientRect(); return r.height && r.top > 0 ? r.top : editorBody.getBoundingClientRect().bottom; },
    uygula: (tur, renk, aralik) => {
      let sayi = 0;
      for (const { stack, parcalar } of secimParcalari(aralik)) {
        if (!stage.contains(stack) || stack.classList.contains("static")) continue;
        const ink = inks.get(stack._pageId);
        if (!ink) continue;
        const cizgiler = isaretCizgileri(satirlaraBirlestir(parcalar), tur, renk, uid);
        if (!cizgiler.length) continue;
        ink.pushHistory();
        ink.page.strokes.push(...cizgiler);
        ink.redraw();
        ink.commit();
        sayi += cizgiler.length;
      }
      return sayi;
    }
  });

  // ---------- PDF formu (4.9) ----------
  // Alan değeri sayfada yazı nesnesi (kind "text", formAlani: alan adı) olarak durur: dışa aktarma,
  // önizleme, koyu sayfa ve Geri Al ayrıca bir şey yapmadan çalışıyor.

  function formModunuAyarla(acik) {
    formModu = acik;
    if (acik) { textSelectMode = false; isaretCubugu.gizle(); if (editingObjects) setEditing(false); if (okumaModu) okumaModu = false; }
    closePopover();
    applyModes();
    renderTopbar();
    if (acik) {
      const st = stackFor(selectedPageId);
      const alanlar = st && st._layers && st._layers.formLayer._alanlar;
      if (alanlar && !alanlar.length) toast("Bu sayfada doldurulacak form alanı yok");
    }
  }

  const formNesneleri = (page, alan) => { const k = formAlanKimligi(alan); return (page.objects || []).filter((o) => o.formAlani === k); };

  /** Form değeri yazı nesnesi (onay kutusunda işaret, metinde alanın içine oturan yazı). */
  function formNesnesi(p, alan, metin) {
    const isaret = alan.tur === "kutu";
    const { size, rect } = isaret ? formIsaretKutusu(alan) : formYaziKutusu(alan, alan.cokSatir);
    const o = { id: uid(), kind: "text", text: metin, font: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif", size, color: "#1C1C1E", rect, rotation: 0, z: maxZ(p) + 1, formAlani: formAlanKimligi(alan) };
    if (isaret && alan.radyo) o.formDeger = alan.disa;
    return o;
  }

  /**
   * PDF'te önceden doldurulmuş değerler ilk açılışta bir kez yazı nesnesine aktarılır ve sayfa
   * (page.pdf.formAktarildi) bundan sonra form alanları olmadan çizilir (paper.js pdfPageImage).
   * Böylece değiştirilen değer eskisinin üstüne binmiyor, basılı onay kutusu ilk dokunuşta kalkıyor.
   * Geri Al adımı değil: kullanıcının yaptığı bir değişiklik yok, görünüm aynı kalıyor.
   */
  function formIlkDegerleriniAktar(pageId, alanlar) {
    const page = pages().find((p) => p.id === pageId);
    if (!page || !page.pdf || page.pdf.formAktarildi) return;
    let aktarildi = false;
    store.updatePage(notebookId, pageId, (p) => {
      if (!p.pdf || p.pdf.formAktarildi) return;
      p.objects = p.objects || [];
      const kimlikler = new Set(p.objects.map((o) => o.formAlani).filter(Boolean));
      for (const alan of alanlar) {
        const metin = formIlkMetni(alan);
        if (!metin || kimlikler.has(formAlanKimligi(alan))) continue;
        if (alan.tur === "kutu" && alan.radyo) kimlikler.add(formAlanKimligi(alan));
        p.objects.push(formNesnesi(p, alan, metin));
      }
      p.pdf.formAktarildi = true;
      aktarildi = true;
    });
    if (!aktarildi) return;
    const guncel = pages().find((p) => p.id === pageId);
    nesneKatmaniniYenile(guncel);
    // Arka plan yeniden: bu kez form alanları olmadan (değerler artık yazı nesnesi).
    for (const st of stage.querySelectorAll(".page-stack")) {
      if (st._pageId !== pageId) continue;
      const bg = st.querySelector(".page-bg");
      if (bg) renderBackground(bg, guncel);
    }
    invalidateSnapshot(guncel);
  }

  function formAlanlariniCiz(stack, pageId) {
    const page = pages().find((p) => p.id === pageId);
    const katman = stack._layers ? stack._layers.formLayer : stack.querySelector(".layer-form");
    if (!page || !katman || !katman._alanlar) return;
    formKatmaniKur(katman, {
      h, alanlar: katman._alanlar,
      yol: () => (kaydirmaModu() ? KAYDIR_START : 0),
      dolu: (alan) => formNesneleri(page, alan).some((o) => alan.tur !== "kutu" || !alan.radyo || o.formDeger === alan.disa),
      doldur: (alan) => formAlaniDoldur(pageId, alan)
    });
  }

  function formAlaniDoldur(pageId, alan) {
    const page = pages().find((p) => p.id === pageId);
    if (!page) return;
    const mevcut = formNesneleri(page, alan);
    const yaz = (metin) => {
      nesneAdimi(page.id);
      const kimlik = formAlanKimligi(alan);
      store.updatePage(notebookId, page.id, (p) => {
        p.objects = (p.objects || []).filter((o) => o.formAlani !== kimlik);
        if (metin) p.objects.push(formNesnesi(p, alan, metin));
      });
      nesneKatmaniniYenile(page);
      const st = stackFor(page.id);
      if (st) formAlanlariniCiz(st, page.id);
    };
    if (alan.tur === "kutu") {
      // Onay kutusu: dokununca işaretlenir / kalkar. Radyo: aynı adlı gruptan yalnız biri (yaz grubu temizliyor).
      const secili = mevcut.some((o) => !alan.radyo || o.formDeger === alan.disa);
      yaz(secili ? "" : alan.radyo ? "●" : "✓");
      return;
    }
    const simdiki = mevcut.length ? mevcut[0].text : (Array.isArray(alan.deger) ? alan.deger.join(", ") : String(alan.deger || ""));
    if (alan.tur === "secim" || alan.tur === "liste") {
      if (alan.secenekler.length) {
        actionSheet(alan.ad, [
          ...alan.secenekler.map((s) => ({ title: s + (s === simdiki ? "  ✓" : ""), onSelect: () => yaz(s) })),
          mevcut.length ? { title: "Temizle", destructive: true, onSelect: () => yaz("") } : null
        ].filter(Boolean));
        return;
      }
    }
    const girdi = alan.cokSatir
      ? h("textarea", { class: "text-input pdf-form-girdi", rows: "4", autocomplete: "off" })
      : h("input", { class: "text-input pdf-form-girdi", type: "text", autocomplete: "off" });
    girdi.value = simdiki;
    if (alan.enFazla) girdi.maxLength = alan.enFazla;
    const kaydet = () => { const v = girdi.value.replace(/\s+$/, ""); closeModal(); yaz(v); };
    if (!alan.cokSatir) girdi.addEventListener("keydown", (e) => { if (e.key === "Enter") kaydet(); });
    openModal(h("div", { class: "dialog pdf-form-pencere", style: { width: "100%" } },
      h("h3", {}, alan.ad),
      girdi,
      h("div", { class: "dialog-buttons" },
        mevcut.length ? h("button", { class: "btn danger", type: "button", onTap: () => { closeModal(); yaz(""); } }, "Temizle") : null,
        h("button", { class: "btn", type: "button", onTap: closeModal }, "Vazgeç"),
        h("button", { class: "btn primary", type: "button", onTap: kaydet }, "Kaydet"))));
    setTimeout(() => { girdi.focus(); }, 60);
  }

  /**
   * Yazıyı düzenle: seçilen el yazısını aynı boya, düz satıra, eşit aralığa getirir (duzenle.js).
   * Panel açıkken sayfada canlı önizlenir (veriye yazılmadan); Uygula tek geri-al adımı, Vazgeç/kapatma
   * önizlemeyi bırakır. Panel, yazıyı örtmeyecek köşede açılır (panel dışına dokunmak Vazgeç sayılıyor,
   * yazı panelin altında kalırsa kullanıcı sonucu göremiyordu).
   */
  function openYaziPanel(ink, ertelendi = false, kip = "duzenle") {
    // Büyük seçimde çözümleme iPad'de belirgin sürebilir (1200 çizgi masaüstünde ~0.2 sn): önce haber ver.
    if (!ertelendi && ink.selectedStrokes().length > 400) { toast("Yazı hazırlanıyor…"); setTimeout(() => openYaziPanel(ink, true, kip), 30); return; }
    const stack = ink.canvas.closest(".page-stack");
    const page = ink.page;
    const cozum = ink.yaziDuzenleBaslat();
    if (!cozum) { toast("Seçimde düzenlenecek el yazısı yok"); return; }
    // Seçim kutusu eski yerini gösterir: önizleme sırasında gizle, bitince yeniden kur.
    if (stack && stack._layers) stack._layers.selectLayer.replaceChildren();
    // Mürekkebe bağlı bağlantılar yazının yeni kutusuna taşınır (önizleme sayfaya dokunmadığından önce ölçülür).
    const onceKutu = ink.selectionBounds();
    const baglar = secimBaglantilari(ink).map((o) => ({ o, rect: { ...o.rect } }));
    let bitti = false;
    const el = yaziPanel({
      close: () => closePopover(),
      varsayilan: cozum.varsayilan,
      satirSayisi: cozum.satirlar.length,
      cizgi: sayfaCizgisi(page),
      // Yeniden Diz (aynı panelde ikinci kip): genişlik aralığı ve PDF metin satırlarının ızgarası.
      kip, diz: cozum.diz, pdfCizgi: cozum.pdfCizgi,
      onizle: (ayar) => ink.yaziDuzenleOnizle(ayar),
      uygula: () => {
        bitti = true;
        // Her bağlantı en çok örttüğü kelimenin dönüşümüyle taşınır (plan Uygula'da kapanıyor: önce ölçülür).
        // Yeniden Diz'de kelimeler satır değiştirdiği için eski→yeni seçim kutusu oranı bağlantıyı başka
        // kelimenin üstüne koyuyordu.
        const yeniYerler = baglar.length ? ink.yaziBaglantiYerleri(baglar.map((b) => b.rect)) : null;
        ink.yaziDuzenleUygula();
        const sonraKutu = ink.selectionBounds();
        if (baglar.length && (yeniYerler || (onceKutu && sonraKutu))) {
          // Plan yoksa (önizleme hiç çalışmadıysa) eski yol: eski kutudan yeni kutuya oranla
          // (yaziDuzenleUygula'nın adımında: Geri Al tek adım).
          const kx = onceKutu && sonraKutu ? sonraKutu.w / Math.max(1, onceKutu.w) : 1, ky = onceKutu && sonraKutu ? sonraKutu.h / Math.max(1, onceKutu.h) : 1;
          baglar.forEach(({ o, rect }, i) => {
            o.rect = yeniYerler ? yeniYerler[i]
              : { x: sonraKutu.x + (rect.x - onceKutu.x) * kx, y: sonraKutu.y + (rect.y - onceKutu.y) * ky, w: Math.max(24, rect.w * kx), h: Math.max(24, rect.h * ky) };
          });
          store.mutate(notebookId, () => {});
          nesneKatmaniniYenile(page);
        }
        closePopover();
      }
    });
    // Kapanış işi panel takılmadan önce bağlanıyor: arada bir hata olsa da önizleme ekranda kalmasın.
    el._onClose = () => {
      if (!bitti) { bitti = true; ink.yaziDuzenleVazgec(); }
      if (stack && stack._layers) renderSelection(stack, page, ink.selectionBounds());
    };
    // Ekran dönünce / boyut değişince yeniden yerleşsin (yoksa panel ekran dışında kalabiliyordu).
    el._yerlestir = () => yaziPaneliniYerlestir(el, ink, stack, page);
    mountPanel(el, "yazi");
    el._yerlestir();
  }

  /** Paneli dört köşeden yazıyla (önce + önizleme) en az örtüşenine koyar; eşitlikte her zamanki sol alt. */
  function yaziPaneliniYerlestir(el, ink, stack, page) {
    if (!stack) return;
    const a = ink.selectionBounds(), b = ink.yaziOnizlemeKutusu();
    const kutular = [a, b].filter(Boolean);
    if (!kutular.length) return;
    const r = stack.getBoundingClientRect();
    const k = r.width / page.size.w;
    const x0 = r.left + Math.min(...kutular.map((q) => q.x)) * k, x1 = r.left + Math.max(...kutular.map((q) => q.x + q.w)) * k;
    const y0 = r.top + Math.min(...kutular.map((q) => q.y)) * k, y1 = r.top + Math.max(...kutular.map((q) => q.y + q.h)) * k;
    const pr = el.getBoundingClientRect();
    const ust = Math.max(0, ...[...document.querySelectorAll(".topbar")].map((t) => t.getBoundingClientRect().bottom)) + 12;
    const altlar = [...document.querySelectorAll(".bench")].map((t) => t.getBoundingClientRect()).filter((q) => q.height > 0 && q.top > innerHeight / 2).map((q) => q.top);
    const alt = (altlar.length ? Math.min(...altlar) : innerHeight - 100) - 12;
    const solX = 34, sagX = Math.max(solX, innerWidth - 34 - pr.width);
    const ustY = ust, altY = Math.max(ust, alt - pr.height);
    const adaylar = [[solX, altY], [sagX, altY], [solX, ustY], [sagX, ustY]];
    const ortusme = ([x, y]) => Math.max(0, Math.min(x + pr.width, x1) - Math.max(x, x0)) * Math.max(0, Math.min(y + pr.height, y1) - Math.max(y, y0));
    let en = adaylar[0], enO = ortusme(en);
    for (const c of adaylar.slice(1)) { const o = ortusme(c); if (o < enO - 1) { en = c; enO = o; } }
    Object.assign(el.style, { left: en[0] + "px", top: en[1] + "px", right: "auto", bottom: "auto" });
    el.dataset.ortusme = String(Math.round(enO));
  }

  /** Yerleşik çizgili/kareli kâğıdın yatay çizgileri (paper.js: çizgi y = aralık·n − 0.5). Şablon/PDF: yok. */
  function sayfaCizgisi(page) {
    if (page.pdf || page.templateAsset) return null;
    // Sayfanın çizgi aralığı ayarı (Sayfa > Çizgi, aralık çarpanı) da sayılır: paper.js çizgileri 32·s'de çiziyor.
    const s = (cizgiAyari(page.cizgi) || {}).aralik || 1;
    if (page.paper === "ruled") return { aralik: 32 * s, ofset: -0.5 };
    if (page.paper === "narrow") return { aralik: 24 * s, ofset: s === 1 ? -0.5 : 0 };
    if (page.paper === "grid") return { aralik: 24 * s, ofset: -0.5 };
    return null;
  }

  // ---------- cetvel ----------

  function renderRuler(stack, page) {
    for (const old of stack.querySelectorAll(".ruler")) old.remove();
    if (!ruler || selectedPageId !== page.id) return;
    // Gerçek ölçek (2.10): sayfa birimi 72 dpi nokta; cm'de milimetre, inçte 1/8 çentik (olcu.js).
    const birimAdi = store.settings.cetvelBirim === "inc" ? "inc" : "cm";
    const birim = cetvelBirimi(birimAdi);
    const el = h("div", { class: "ruler olcekli", style: { width: ruler.length + "px", "--cetvel-kucuk": birim.kucuk + "px", "--cetvel-orta": birim.orta + "px", "--cetvel-buyuk": birim.buyuk + "px" }, "aria-label": "Cetvel (" + birim.ad.toLocaleLowerCase("tr") + ")" });
    for (const n of cetvelNumaralari(ruler.length, birimAdi)) el.append(h("span", { class: "ruler-num", style: { left: n.x + "px" } }, n.yazi));
    el.append(h("span", { class: "ruler-birim" }, birim.kisa));
    // Cetvel boyunca çizerken uzunluk bu rozette (açı rozetinin yerinde) görünür.
    el.append(h("div", { class: "ruler-olcu", "aria-live": "polite" }));
    const angleBadge = store.settings.rulerAngle !== false ? h("div", { class: "ruler-angle" }) : null;
    const place = () => {
      el.style.left = (ruler.x - ruler.length / 2) + "px";
      el.style.top = ruler.y + "px";
      el.style.transform = `rotate(${ruler.angle}deg)`;
      if (angleBadge) angleBadge.textContent = Math.round(((ruler.angle % 360) + 360) % 360) + "°";
    };
    place();
    const move = h("div", { class: "ruler-grip move", role: "button", "aria-label": "Cetveli taşı" }, svgIcon("move", 18));
    const rotate = h("div", { class: "ruler-grip rotate", role: "button", "aria-label": "Cetveli döndür" }, svgIcon("rotate", 18));
    grip(move, stack, page, (p, session) => { ruler.x = session.base.x + (p.x - session.start.x); ruler.y = session.base.y + (p.y - session.start.y); place(); });
    grip(rotate, stack, page, (p) => { ruler.angle = Math.atan2(p.y - ruler.y, p.x - ruler.x) * 180 / Math.PI; place(); });
    el.append(move, rotate);
    if (angleBadge) el.append(angleBadge);
    stack.append(el);
  }

  /** Cetvele yaslanarak çizilen çizginin uzunluğu canlı olarak cetvelin rozetinde (2.10). */
  function cetvelOlcusunuBagla(stack, page, ink) {
    let kare = 0, sonZ = 0, uc = null;
    // Kalemin ucu (ham konum) da ölçüye girer: yumuşatma canlı çizgiyi birkaç nokta geriden getiriyor,
    // yalnız canlı noktalarla rozet kalem dururken eksik (ör. 10 cm yerine 9,4 cm) kalıyordu.
    const guncelle = () => {
      kare = 0;
      const el = stack.querySelector(".ruler");
      if (!el || !ruler) return;
      const rozet = el.querySelector(".ruler-olcu");
      if (!rozet) return;
      if (ink.live && ink.rulerLine && ink.live.points.length > 1) {
        const uz = cetveldekiUzunluk(uc ? [...ink.live.points, uc] : ink.live.points, ruler.angle);
        rozet.textContent = uzunlukYazisi(uz, store.settings.cetvelBirim === "inc" ? "inc" : "cm");
        el.classList.add("olcuyor");
        clearTimeout(sonZ);
        sonZ = setTimeout(() => { el.classList.remove("olcuyor"); }, 2600);
      }
    };
    const ucuAl = (e) => { const p = toPageCoords(e, stack, page); uc = [p.x, p.y]; };
    stack.addEventListener("pointermove", (e) => { if (!ruler) return; ucuAl(e); if (!kare) kare = requestAnimationFrame(guncelle); }, true);
    // Kalkışta (kalem motoru çizgiyi kapatmadan önce, yakalama evresinde) son ölçü yazılır.
    stack.addEventListener("pointerup", (e) => { if (!ruler) return; ucuAl(e); if (kare) { cancelAnimationFrame(kare); } guncelle(); uc = null; }, true);
  }

  function refreshRulers() {
    for (const stack of stage.querySelectorAll(".page-stack:not(.static)")) {
      const page = pages().find((p) => p.id === stack._pageId);
      if (page) renderRuler(stack, page);
    }
  }

  function grip(el, stack, page, onMove) {
    let session = null;
    el.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch (_) { /* sentetik olay */ }
      session = { id: e.pointerId, start: toPageCoords(e, stack, page), base: { x: ruler.x, y: ruler.y } };
    });
    el.addEventListener("pointermove", (e) => { if (session && e.pointerId === session.id) { e.preventDefault(); onMove(toPageCoords(e, stack, page), session); } });
    const end = (e) => { if (session && e.pointerId === session.id) session = null; };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  }

  function toggleRuler() {
    if (ruler) { ruler = null; }
    else {
      const page = selectedPage();
      // Dikey kaydırmada sayfanın ortası ekran dışında olabilir: cetvel görünen kısmın ortasına.
      const gor = gorunenAralik(page.id);
      ruler = { x: page.size.w / 2, y: gor ? (gor.ust + gor.alt) / 2 : page.size.h / 2, angle: 0, length: Math.min(page.size.w * 0.9, 560), edgeOffset: -22 };
    }
    for (const stack of stage.querySelectorAll(".page-stack:not(.static)")) {
      const page = pages().find((p) => p.id === stack._pageId);
      if (page) renderRuler(stack, page);
    }
    renderBench();
  }

  /** Etkileşimsiz sayfa kopyası: sayfa çevirme yaprağı için. */
  function staticPage(page) {
    const stack = h("div", { class: "page-stack static", style: { width: page.size.w + "px", height: page.size.h + "px" } });
    const bg = h("div", { class: "page-bg" });
    renderBackground(bg, page);
    const objectsLayer = h("div", { class: "layer-objects" });
    const wasEditing = editingObjects;
    editingObjects = false;
    renderObjects(objectsLayer, page, stack);
    editingObjects = wasEditing;
    const ink = h("img", { class: "layer-ink-img", alt: "", draggable: "false" });
    if (page.strokes.length) ink.src = renderStrokesToDataURL(page, page.size.w * 2, { ekran: true });
    const coversLayer = h("div", { class: "layer-covers static" });
    for (const cover of page.covers) {
      const el = h("div", { class: `cover-mark static ${ortuSinifi(cover)}`, style: { "--tint": cover.tint, "--tint-opacity": String(cover.tintOpacity), "--blur": cover.blur + "px" } });
      el.append(h("div", { class: desenliMi(cover) ? "bant-govde" : "frost-tint" }));
      placeItem(el, cover);
      coversLayer.append(el);
    }
    stack.append(bg, objectsLayer, ink, coversLayer);
    return stack;
  }

  function paperFace(size) {
    return h("div", { style: { width: size.w + "px", height: size.h + "px", background: PAPER_COLOR } });
  }

  /** Çevrilecek yaprağı kurar (docs/tasarim/03-KapakAcilis.png ruhunda). dir: 1 ileri, -1 geri. */
  /**
   * Çevirme dokusu: sayfanın tam görüntüsü (kağıt + nesneler + mürekkep).
   *
   * Sayfa sürümüne göre önbelleklenir; çizim değişmediyse ikinci çevirmede
   * yeniden üretilmez. Çözünürlük ekrandaki boyuta göre, boşuna büyük bitmap
   * tutulmasın diye 2 katıyla sınırlı.
   */
  const flipBitmaps = new Map();
  async function flipBitmap(page) {
    if (!page) return null;
    const version = pageVersions.get(page.id) || 0;
    const hit = flipBitmaps.get(page.id);
    if (hit && hit.version === version) return hit.bitmap;
    const scale = Math.min(2, Math.max(0.6, fitScale * zoom * (window.devicePixelRatio || 1)));
    const bitmap = await renderPageCanvas(page, scale, { background: true, opaque: true, ekran: true });
    flipBitmaps.set(page.id, { version, bitmap });
    if (flipBitmaps.size > 8) flipBitmaps.delete(flipBitmaps.keys().next().value);
    return bitmap;
  }

  /**
   * Kapağı aç (dir = 1) ya da kapat (dir = -1).
   *
   * Kapalı defter tek sayfa eninde ve ortada durur; kapak menteşeden dönünce
   * cilt yerine kayar ve sayfalar ortaya çıkar. Çift sayfada kapak sağdaki
   * yaprağın üstünde kapalıdır, açılınca soldakinin altına yatar; tek sayfada
   * sayfanın üstünden kalkıp sola çıkar.
   */
  async function playCover(dir) {
    // Dikey kaydırmada ve dört sayfada kapak animasyonu yok: sahne tek yaprak değil.
    if (kaydirmaModu() || dortModu()) return false;
    const list = pages();
    const spread = spreadMode();
    const leftPage = spread ? list[spreadLeft()] : selectedPage();
    const rightPage = spread ? list[spreadLeft() + 1] : null;
    const host = stage.querySelector(".spread");
    if (!host || !(leftPage || rightPage)) return false;
    const pair = spread && leftPage && rightPage;
    const main = pair ? rightPage : (leftPage || rightPage);
    const spineX = pair ? leftPage.size.w : 0;
    const spreadW = parseFloat(host.style.width) || main.size.w;
    const spreadH = parseFloat(host.style.height) || main.size.h;
    const leafW = main.size.w;
    const leafH = main.size.h;
    // Kapalı defter tek yaprak: ortalamak için sahne bu kadar kayacak.
    coverGap = spreadW / 2 - (spineX + leafW / 2);
    // Sayfalar açılış boyunca gizli: tuval devralıyor.
    host.classList.add("opening-cover");
    try {
      const res = Math.min(2, Math.max(0.6, fitScale * zoom * (window.devicePixelRatio || 1)));
      const kapak = nb().cover || (nb().coverColor ? { color: nb().coverColor, pattern: "plain" } : null);
      // Dokular hazır olmazsa animasyon beklemiyor: ağır bir PDF sayfası
      // yüzünden defterden çıkamamak olmaz.
      const [front, under, other] = await Promise.race([
        Promise.all([
          coverBitmap(kapak, leafW * res, leafH * res, { notebook: nb() }),
          flipBitmap(main),
          pair ? flipBitmap(leftPage) : null
        ]),
        // Kapanışta daha az beklenir: dokunuştan sonra uzun boşluk "takıldı" hissi veriyordu.
        new Promise((resolve) => setTimeout(() => resolve([null, null, null]), dir < 0 ? 600 : 1500))
      ]);
      return await coverAnim.play({
        spreadW, spreadH,
        // Kapak cildin soluna taşıyor; orada sayfa yoksa tuval o kadar uzuyor.
        // Sağda da pay var: kapalı defterin sayfa bloğu kapağın dışına taşıyor.
        padX: Math.max(0, leafW - spineX),
        padR: 16,
        leafW, leafH, y0: 0, spineX,
        front, under, other
      }, dir);
    } finally {
      if (!coverAnim.active) {
        host.classList.remove("opening-cover");
        coverShift = 0;
        applyTransform();
      }
    }
  }

  /** Geri tuşu: önce kapak kapanıyor, sonra kütüphaneye dönülüyor. */
  let cikiliyor = false;
  function kapatVeCik() {
    if (cikiliyor) return;
    cikiliyor = true;
    flushInk();
    closePopover();
    sesiKapat();
    // Dokunur dokunmaz çubuklar çekiliyor: kapak dokuları hazırlanırken de bir şey oluyor.
    screen.classList.add("kapaniyor");
    // Kapak oturduktan sonra kapalı defter hafifçe uzaklaşıp sönüyor, kütüphane yumuşakça geliyor.
    // Eskiden kapak en hızlı anında duruyor ve ekran birden kütüphaneye kesiyordu.
    let gitti = false;
    const don = () => {
      if (gitti) return;
      gitti = true;
      screen.classList.add("ayriliyor");
      try { sessionStorage.setItem("notdefteri.kutuphaneGiris", "1"); } catch (_) { /* özel kip */ }
      setTimeout(() => navigate("#/"), 240);
    };
    playCover(-1).then((oldu) => setTimeout(don, oldu ? 150 : 0), don);
  }

  /**
   * Çevirme dokularını boş zamanda hazırla.
   *
   * İlk çevirmede dört sayfanın görüntüsü üretiliyor; hazır değilse kıvrım
   * birkaç yüz milisaniye sonra başlıyor ve dokunuş "takılmış" gibi hissettiriyor.
   * Sayfa değişince sıradaki ve önceki yaprak sessizce hazırlanıyor.
   */
  let prewarmTimer = 0;
  function prewarmFlip() {
    clearTimeout(prewarmTimer);
    prewarmTimer = setTimeout(() => {
      const hazirla = (frames) => {
        if (!frames) return;
        for (const page of [frames.front, frames.back, frames.under, frames.other]) {
          if (page) void flipBitmap(page);
        }
      };
      hazirla(buildFrames(1));
      hazirla(buildFrames(-1));
    }, 350);
  }

  /**
   * Çevrilecek yaprağın yerleşimi ve hangi sayfaların göründüğü.
   *
   * side = +1 → yaprak cildin sağında, sola çevriliyor; -1 → tersi.
   * reverse = geriye çevirmede yaprak kapalı başlar, açılarak yerine oturur.
   */
  function buildFrames(dir) {
    const list = pages();
    if (spreadMode()) {
      const left = spreadLeft();
      const leftPage = list[left];
      const rightPage = list[left + 1];
      if (!leftPage) return null;
      // Son açılımda sağ yarı boş olabilir (orada "Sayfa ekle" duruyor).
      // Eskiden burada null dönüyordu: yaprak sağda olmadığı için GERİ çevirme
      // de hiç başlamıyordu — son sayfada sayfa geri çevrilmemesinin sebebi.
      const rightSize = (rightPage || leftPage).size;
      const spreadW = leftPage.size.w + rightSize.w;
      const spreadH = Math.max(leftPage.size.h, rightSize.h);
      if (dir === 1) {
        const nextLeft = list[left + 2];
        if (!nextLeft || !rightPage) return null;
        return {
          spreadW, spreadH, spineX: leftPage.size.w, y0: 0, side: 1, corner: "bottom",
          leafW: rightPage.size.w, leafH: rightPage.size.h,
          otherW: leftPage.size.w, otherH: leftPage.size.h,
          // Yerinde duran yarı ekranda zaten duruyor: tuval oraya dokunmuyor.
          crease: true, liveFront: true,
          front: rightPage, back: nextLeft, under: list[left + 3] || null, other: leftPage
        };
      }
      const prevRight = list[left - 1];
      if (!prevRight) return null;
      return {
        spreadW, spreadH, spineX: leftPage.size.w, y0: 0, side: -1, corner: "bottom",
        leafW: leftPage.size.w, leafH: leftPage.size.h,
        otherW: rightSize.w, otherH: rightSize.h,
        crease: true, liveFront: true,
        front: leftPage, back: prevRight, under: list[left - 2] || null, other: rightPage || null
      };
    }
    const index = selectedIndex();
    const current = list[index];
    if (!current) return null;
    // Tek sayfada yaprak cildin soluna taşıyor: tuvale o kadar pay veriliyor.
    // Arka yüz GİDİLECEK sayfa: kâğıt dönerken varacağın sayfa görünüyor,
    // altından da aynısı çıkıyor — yani çevirme boyunca hedef sayfa ortada.
    if (dir === 1) {
      const next = list[index + 1];
      if (!next) return null;
      return {
        spreadW: current.size.w, spreadH: current.size.h, padX: current.size.w,
        spineX: 0, y0: 0, side: 1, corner: "bottom",
        leafW: current.size.w, leafH: current.size.h,
        liveFront: true,
        front: current, back: next, under: next, other: null
      };
    }
    const prev = list[index - 1];
    if (!prev) return null;
    // Geriye: yaprak kapalı başlıyor (üstünde şu anki sayfa), açılınca önceki
    // sayfa yerine oturuyor.
    return {
      spreadW: current.size.w, spreadH: current.size.h, padX: current.size.w,
      spineX: 0, y0: 0, side: 1, corner: "bottom",
      leafW: prev.size.w, leafH: prev.size.h, reverse: true,
      // Geri çevirmede altta kalan ZATEN ekrandaki sayfa; üstteki yaprak ise
      // önceki sayfa, yani yerinde duran kısım ekrandakinden farklı.
      liveUnder: true,
      front: prev, back: current, under: current, other: null
    };
  }

  function buildSheet(dir) {
    const list = pages();
    if (spreadMode()) {
      const left = spreadLeft();
      if (dir === 1) {
        const curRight = list[left + 1];
        const nextLeft = list[left + 2];
        const nextRight = list[left + 3];
        if (!curRight || !nextLeft) return null;
        const leftW = list[left].size.w;
        return { x: leftW, y: 0, width: curRight.size.w, height: curRight.size.h, origin: "left",
          front: staticPage(curRight), back: staticPage(nextLeft),
          under: nextRight ? staticPage(nextRight) : paperFace(curRight.size), underX: leftW, underY: 0, startAngle: 0, endAngle: -180 };
      }
      const curLeft = list[left];
      const prevLeft = list[left - 2];
      const prevRight = list[left - 1];
      if (!curLeft || !prevLeft) return null;
      return { x: 0, y: 0, width: curLeft.size.w, height: curLeft.size.h, origin: "right",
        front: staticPage(curLeft), back: staticPage(prevRight),
        under: staticPage(prevLeft), underX: 0, underY: 0, startAngle: 0, endAngle: 180 };
    }
    const index = selectedIndex();
    const current = list[index];
    if (dir === 1) {
      const next = list[index + 1];
      if (!next) return null;
      return { x: 0, y: 0, width: current.size.w, height: current.size.h, origin: "left",
        front: staticPage(current), back: paperFace(current.size), under: staticPage(next), underX: 0, underY: 0, startAngle: 0, endAngle: -180 };
    }
    const prev = list[index - 1];
    if (!prev) return null;
    return { x: 0, y: 0, width: prev.size.w, height: prev.size.h, origin: "left",
      front: staticPage(prev), back: paperFace(prev.size), under: null, startAngle: -180, endAngle: 0 };
  }

  function refreshLayers() {
    for (const stack of stage.querySelectorAll(".page-stack")) {
      const page = pages().find((p) => p.size && stack._pageId === p.id) || null;
      void page;
    }
    // Basit yol: sahneyi katman katman yeniden kurmak yerine bütün sahneyi kur (çizim tuvali korunmaz ama veri store'da).
    renderStage();
  }

  /** Tek sayfa yığınına geçerli kipleri uygular (dikey kaydırmada sonradan kurulan sayfa için de). */
  function stackKipi(stack) {
    if (!stack._layers) return;
    const { objectsLayer, coversLayer, canvas } = stack._layers;
    objectsLayer.classList.toggle("editing", editingObjects);
    canvas.classList.toggle("disabled", editingObjects || isFrosted() || textSelectMode || okumaModu || formModu);
    coversLayer.classList.toggle("capture", isFrosted() && !editingObjects);
    if (stack._layers.textLayer) stack._layers.textLayer.classList.toggle("active", textSelectMode);
    if (stack._layers.formLayer) stack._layers.formLayer.classList.toggle("active", formModu && !editingObjects);
  }

  function applyModes() {
    for (const stack of stage.querySelectorAll(".page-stack")) stackKipi(stack);
    if (!textSelectMode) { isaretCubugu.gizle(); metinSeciminiBirak(stage); }
    screen.classList.toggle("okuma", okumaModu);
    renderBanner();
  }

  function okumaModunuAyarla(acik) {
    okumaModu = acik;
    if (acik) { textSelectMode = false; formModu = false; if (editingObjects) setEditing(false); }
    closePopover();
    applyModes();
    renderTopbar();
  }

  function renderBanner() {
    if (typeof dinleyici !== "undefined" && dinleyici) {
      banner.hidden = false;
      banner.replaceChildren(svgIcon("audio", 16), h("span", {}, "Dinliyorum… konuş, yazıya dönüşsün"),
        h("button", { class: "btn small primary", type: "button", onTap: () => dinleyici && dinleyici.stop() }, "Bitti"));
    } else if (okumaModu) {
      banner.hidden = false;
      banner.replaceChildren(svgIcon("books", 16), h("span", {}, "Okuma modu: yazı kapalı"),
        h("button", { class: "btn small primary", type: "button", onTap: () => okumaModunuAyarla(false) }, "Yazmaya dön"));
    } else if (editingObjects) {
      banner.hidden = false;
      banner.replaceChildren(
        h("span", {}, selectedObjectId ? "Sürükle, köşeden büyüt, üstten döndür" : "Nesne düzenleme: bir nesneye dokun"),
        h("button", { class: "btn small primary", type: "button", onTap: () => setEditing(false) }, "Bitti"));
    } else if (formModu) {
      banner.hidden = false;
      banner.replaceChildren(h("span", {}, "Form doldurma: bir alana dokun"),
        h("button", { class: "btn small primary", type: "button", onTap: () => formModunuAyarla(false) }, "Bitti"));
    } else if (textSelectMode) {
      banner.hidden = false;
      banner.replaceChildren(h("span", {}, "Basılı tutup metni seç, sonra:"),
        h("button", { class: "btn small banner-ikincil", type: "button", onTap: () => { const t = getSelectionText(); if (!t) { toast("Önce metni seç."); return; } navigator.clipboard.writeText(t).then(() => toast("Kopyalandı")).catch(() => toast("Kopyalanamadı")); } }, "Kopyala"),
        h("button", { class: "btn small banner-ikincil", type: "button", onTap: () => { const t = getSelectionText(); if (!t) { openTranslateDialog(""); return; } ceviriGoster(t, secimKutusu()); } }, "Çevir"),
        h("button", { class: "btn small banner-ikincil", type: "button", onTap: () => { const t = getSelectionText(); if (!t) { toast("Önce metni seç."); return; } ses.sesliOku(t); } }, "Sesli Oku"),
        h("button", { class: "btn small primary", type: "button", onTap: () => { textSelectMode = false; isaretCubugu.gizle(); applyModes(); renderTopbar(); } }, "Bitti"));
    } else if (isFrosted()) {
      banner.hidden = false;
      banner.replaceChildren(svgIcon("hand", 16), h("span", {}, "Buzlu kalem: yazının üstüne çek"));
    } else {
      banner.hidden = true;
    }
  }

  function getSelectionText() {
    const sel = window.getSelection();
    return sel ? sel.toString().trim() : "";
  }

  function secimKutusu() {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return null;
    const r = sel.getRangeAt(0).getBoundingClientRect();
    return r.width || r.height ? r : null;
  }

  // ---------- anında çeviri ----------
  //
  // PDF metni seçilince (ya da fosforlu bir satırın üstünden geçince) çeviri kendiliğinden
  // yanında açılıyor. Ayarlar > Otomatik çeviri ile kapatılabiliyor.
  const otoCeviri = () => store.settings.otoCeviri !== false;
  let secimZamanlayici = 0;
  const onSecimDegisti = () => {
    if (!textSelectMode || !otoCeviri()) return;
    clearTimeout(secimZamanlayici);
    secimZamanlayici = setTimeout(() => {
      const sel = window.getSelection();
      const t = getSelectionText();
      if (!t || t.length < 2 || !sel.anchorNode) return;
      const kapsayan = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
      if (!kapsayan || !kapsayan.closest(".layer-text")) return;
      ceviriGoster(t, secimKutusu());
    }, 650);
  };
  document.addEventListener("selectionchange", onSecimDegisti);

  /** Fosforlu bir PDF satırının üstünden geçti: o aralıktaki metni çevir (aynı dildeyse sessiz). */
  async function fosforluCevir(page, stack, satir) {
    if (!otoCeviri() || !page.pdf) return;
    let ogeler;
    try { ogeler = await pdfTextItems(page.pdf, page.size); } catch (_) { return; }
    const secilen = ogeler.filter((o) => o.str && o.y <= satir.y && o.y + o.h >= satir.y && o.x + o.w > satir.x0 && o.x < satir.x1)
      .sort((a, b) => a.x - b.x);
    // Parçanın yalnız fosforun geçtiği kısmını al (karakter genişliği ortalama varsayılır).
    const metin = secilen.map((o) => {
      if (o.w <= 0) return o.str;
      let bas = Math.max(0, Math.round((satir.x0 - o.x) / o.w * o.str.length));
      let son = Math.min(o.str.length, Math.round((satir.x1 - o.x) / o.w * o.str.length));
      // Yarım kalan kelimeleri tamamla: "cre zar" değil "Hücre zarı".
      while (bas > 0 && !/\s/.test(o.str[bas - 1])) bas--;
      while (son < o.str.length && !/\s/.test(o.str[son])) son++;
      return o.str.slice(bas, son);
    }).join(" ").replace(/\s+/g, " ").trim();
    if (metin.length < 2) return;
    const kutu = stack._layers.canvas.getBoundingClientRect();
    const k = kutu.width / page.size.w;
    const ekran = { left: kutu.left + satir.x0 * k, width: (satir.x1 - satir.x0) * k, top: kutu.top + (satir.y - 10) * k, bottom: kutu.top + (satir.y + 10) * k };
    ceviriGoster(metin, ekran, { sessizAyniDil: true });
  }

  function setEditing(on) {
    if (tabloYazi) tabloBitir(false);
    editingObjects = on;
    if (!on) { selectedObjectId = null; editingTextId = null; }
    renderStage();
    applyModes();
    renderBench();
  }

  // ---------- nesneler (fotoğraf / çıkartma / post-it) ----------

  /** Geri Al / İleri Al nesneleri ya da örtüleri değiştirdi: katmanlar baştan, artık olmayan seçim bırakılır. */
  function nesneleriYenidenKur(page, stack) {
    geriYuklemeNesli++;
    yaziAdimi = null;
    const varMi = (id) => pages().some((p) => (p.objects || []).some((o) => o.id === id) || (p.covers || []).some((c) => c.id === id));
    if (selectedObjectId && !varMi(selectedObjectId)) selectedObjectId = null;
    editingTextId = null;   // açık düzenleme metni eski hâli tutuyor; geri alınan metnin üstüne yazmasın
    tabloYazi = null;       // tablo hücresi de öyle
    if (oynatici.id && !varMi(oynatici.id)) sesiKapat();
    if (stack._layers) {
      renderObjects(stack._layers.objectsLayer, page, stack);
      renderCovers(stack._layers.coversLayer, page, stack);
      // Form çerçevelerinin "dolu" görünümü geri alınan değere göre.
      if (stack._layers.formLayer && stack._layers.formLayer._alanlar) formAlanlariniCiz(stack, page.id);
      yorumKatmani(stack, page);   // Geri Al yorumları da geri getirir
    }
    refreshNeighbour(page);
    touchPage(page);
    renderBanner();
  }

  function renderObjects(layer, page, stack) {
    layer.replaceChildren();
    layer.classList.toggle("editing", editingObjects);
    const baglantiKatmani = stack._linkLayer || null;
    if (baglantiKatmani) { baglantiKatmani.replaceChildren(); baglantiKatmani.classList.toggle("editing", editingObjects); }
    if (!stack.classList.contains("static")) stack.classList.toggle("tablo-yaziyor", !!(tabloYazi && tabloYazi.pageId === page.id));
    // Kendi nesneleri + komşu sayfadan foldu geçip buraya taşanlar.
    //
    // Taşan yarı da TAM nesne: seçiliyor, tutamakları görünüyor, buradan
    // taşınıp boyutlandırılıyor. Önce yalnız görüntüydü ve sağ sayfaya geçen
    // görsel orada tutulamıyordu. Nesne yine tek sayfanın; düzenleme sahibinin
    // koordinatlarında yapılıyor (makeTransformable'a sahibin katmanı gidiyor).
    const near = spreadNeighbour(page);
    const nearStack = near ? stackFor(near.page.id) : null;
    const items = page.objects.map((o) => ({ object: o, owner: page, ownerStack: stack, dx: 0 }));
    if (near) {
      for (const o of near.page.objects || []) {
        if (spillsInto(o, near.into, page.size)) items.push({ object: o, owner: near.page, ownerStack: nearStack || stack, dx: near.into });
      }
    }
    items.sort((a, b) => (a.object.z || 0) - (b.object.z || 0));
    // Seçili nesnenin grubu: düzenleme kipinde grup üyeleri kesik çizgiyle belli olur.
    const seciliGrup = editingObjects && selectedObjectId ? (items.find((it) => it.object.id === selectedObjectId) || { object: {} }).object.grup : null;
    for (const { object, owner, ownerStack, dx } of items) {
      const grupta = !!(seciliGrup && object.grup === seciliGrup && object.id !== selectedObjectId);
      const el = h("div", { class: `placed ${object.kind}` + (object.kind === "postit" && object.style ? " " + object.style : "") + (object.id === selectedObjectId ? " selected" : "") + (object.id === editingTextId ? " editing" : "") + (object.kilitli ? " kilitli" : "") + (grupta ? " grupta" : ""), style: { "--tint": object.tint || "#FFE566" } });
      el.dataset.obj = object.id;
      if (object.kind === "postit") { if (object.cevirX) el.classList.add("cevir-x"); if (object.cevirY) el.classList.add("cevir-y"); }
      const gr = grupHareketi(object, owner);
      if (object.baglanti && baglantiKatmani && menuBurada(object, dx, page)) baglantiKatmani.append(baglantiRozeti(object, dx));
      if (object.kind === "tape") {
        el.classList.add(object.pattern || "plain");
        el.append(h("div", { class: "tape-body" }));
      } else if (object.kind === "text") {
        el.style.setProperty("--font", object.font || ESKI_YAZI_TIPI);
        el.style.setProperty("--size", (object.size || 22) + "px");
        el.style.setProperty("--text-color", object.color || "#1C1C1E");
        if (object.todo && object.id !== editingTextId) {
          // Yapılacaklar listesi: her satırın başında dokununca işaretlenen kutu.
          el.classList.add("todo");
          const list = h("div", { class: "text-content todo-list" });
          (object.text || "").split("\n").forEach((line, i) => {
            const m = /^\[( |x)\]\s?(.*)$/i.exec(line);
            const checked = m ? m[1].toLowerCase() === "x" : false;
            const label = m ? m[2] : line;
            const box = h("button", { class: "todo-box" + (checked ? " checked" : ""), type: "button", "aria-label": checked ? "İşareti kaldır" : "İşaretle",
              onTap: (e) => { e.stopPropagation(); toggleTodoLine(object, owner, i); renderObjects(layer, page, stack); } }, svgIcon("check", 14));
            box.addEventListener("pointerdown", (e) => e.stopPropagation());
            list.append(h("div", { class: "todo-row" + (checked ? " done" : "") }, box, h("span", {}, label)));
          });
          el.append(list);
          placeItem(el, object, dx);
          if (editingObjects) {
            makeTransformable(el, object, ownerStack, owner, (rect, rotation) => {
              store.updatePage(notebookId, owner.id, (p) => { const o = p.objects.find((x) => x.id === object.id); if (o) { o.rect = rect; o.rotation = rotation; } });
              placeItem(el, object, dx);
              syncAll(object, owner);
              touchPage(owner);
            }, () => { selectedObjectId = object.id; renderObjects(layer, page, stack); refreshNeighbour(page); renderCovers(stack._layers.coversLayer, page, stack); renderBanner(); },
            gr.canli, gr.baslangic, { nesne: true });
            if (object.id === selectedObjectId) { nesneTutamaklari(el, object); if (menuBurada(object, dx, page)) layer.append(objectMenu(object, owner, textActions(object, owner, ownerStack, layer), () => { touchPage(owner); renderObjects(layer, page, stack); renderBanner(); }, dx)); }
          }
          layer.append(el);
          continue;
        }
        const content = h("div", { class: "text-content", contenteditable: dx === 0 && object.id === editingTextId ? "true" : "false", spellcheck: "false" }, object.text || "");
        const nesil = geriYuklemeNesli;
        content.addEventListener("input", () => {
          // Düzenleme oturumunun ilk değişikliği tek geri-al adımı (metin daha değişmeden alınır).
          if (yaziAdimi !== object.id) { nesneAdimi(owner.id); yaziAdimi = object.id; }
          object.text = content.textContent;
        });
        if (object.todo) content.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); document.execCommand("insertText", false, "\n[ ] "); } });
        content.addEventListener("blur", () => {
          if (yaziAdimi === object.id) yaziAdimi = null;
          if (nesil !== geriYuklemeNesli) return;   // geri alındı: bu kutu artık eski hâl, yazma
          store.updatePage(notebookId, owner.id, (p) => { const o = p.objects.find((x) => x.id === object.id); if (o) o.text = content.textContent; });
          touchPage(owner);
          if (editingTextId === object.id) { editingTextId = null; renderObjects(layer, page, stack); }
        });
        content.addEventListener("pointerdown", (e) => { if (object.id === editingTextId) e.stopPropagation(); });
        el.append(content);
        if (object.id === editingTextId) setTimeout(() => { content.focus(); }, 30);
      } else if (object.kind === "table") {
        tabloDuzelt(object);
        const yaziyor = dx === 0 && !editingObjects && !!tabloYazi && tabloYazi.id === object.id && !(stack && stack.classList.contains("static"));
        el.classList.toggle("yaziyor", yaziyor);
        const izgara = tabloIzgarasi(object, yaziyor);
        el.append(izgara);
        if (yaziyor) {
          tabloHucreleriniBagla(el, izgara, object, owner);
          layer.append(tabloCubugu(object, owner, page));
        }
        if (editingObjects) {
          // Seçili tabloda hücreye kıpırdamadan dokunmak o hücreyi yazmaya açar.
          let bas = null;
          el.addEventListener("pointerdown", (e) => {
            const hucre = e.target.closest && e.target.closest(".tablo-hucre");
            bas = hucre && object.id === selectedObjectId ? { r: Number(hucre.dataset.r), c: Number(hucre.dataset.c), x: e.clientX, y: e.clientY } : null;
          }, true);
          el.addEventListener("pointerup", (e) => {
            const b = bas;
            bas = null;
            if (b && Math.hypot(e.clientX - b.x, e.clientY - b.y) < 8) tabloYaz(object.id, owner.id, b.r, b.c);
          });
        }
      } else if (object.kind === "check") {
        const box = h("button", { class: "todo-box" + (object.checked ? " checked" : ""), type: "button", "aria-label": object.checked ? "İşareti kaldır" : "İşaretle",
          onTap: (e) => { e.stopPropagation(); nesneAdimi(owner.id); store.updatePage(notebookId, owner.id, (p) => { const o = p.objects.find((x) => x.id === object.id); if (o) o.checked = !o.checked; }); touchPage(owner); renderObjects(layer, page, stack); } }, svgIcon("check", 20));
        if (!editingObjects) box.addEventListener("pointerdown", (e) => e.stopPropagation());
        el.append(box);
      } else if (object.kind === "audio") {
        if (oynatici.id === object.id && !oynatici.audio.paused) el.classList.add("playing");
        el.dataset.ses = object.id;
        const play = h("button", { class: "audio-play", type: "button", "aria-label": "Sesli notu çal / durdur", onTap: (e) => {
          e.stopPropagation();
          if (oynatici.id === object.id && !oynatici.audio.paused) oynatici.audio.pause();
          else sesiCal(object.id, oynatici.id === object.id ? oynatici.audio.currentTime : 0);
        } }, svgIcon("play", 16));
        const hiz = h("button", { class: "ses-hiz", type: "button", "aria-label": "Oynatma hızı (dokununca değişir)", onTap: (e) => { e.stopPropagation(); sesHiziDegistir(); } }, hizYazisi(sesHizi()));
        el.append(play, h("div", { class: "audio-wave" }, ...Array.from({ length: 16 }, () => h("i"))), h("span", { class: "audio-time" }, formatDuration(object.duration || 0)), hiz);
      } else if (object.kind === "link") {
        // Kementle seçilen mürekkebe bağlantı: görünmez alan (düzenleme kipinde kesik çizgili kutu).
        // Alt / üst sayfa bağlantısı (altsayfa.js) küçük bir çip olarak görünür; rozetine dokununca gidilir.
        if (object.altSayfa) el.append(h("span", { class: "altsayfa-cip" }, h("b", {}, object.altSayfa === "ust" ? "Üst sayfa" : "Alt sayfa"), " · " + baglantiEtiketi(object.baglanti)));
      } else if (object.kind !== "postit" && object.kind !== "tape" && object.kind !== "table") {
        const image = h("img", { alt: "", draggable: "false" });
        // Yatay/dikey çevirme: fotoğrafta yalnız görsel (polaroid çerçevesi yerinde), çıkartmada hepsi.
        if (object.cevirX || object.cevirY) image.style.transform = `scale(${object.cevirX ? -1 : 1}, ${object.cevirY ? -1 : 1})`;
        store.assetURL(object.asset).then((url) => { if (url) image.src = url; });
        if (object.kirp) {
          // Kırpılmış görsel (2.11): kutuyu kırpılan bölge doldurur; yer yüzde olarak (boyutlandırma oranı korur).
          const pencere = h("div", { class: "kirp-pencere" }, image);
          image.classList.add("kirpik");
          // Çevirme kırpılan bölgeyi aynalasın (görselin tamamını değil).
          if (image.style.transform) { pencere.style.transform = image.style.transform; image.style.transform = ""; }
          image.addEventListener("load", () => {
            const kw = Math.max(1, object.rect.w - (object.kind === "photo" ? 14 : 0)), kh = Math.max(1, object.rect.h - (object.kind === "photo" ? 25 : 0));
            const y = kirpYerlesimi(image.naturalWidth || 1, image.naturalHeight || 1, object.kirp, kw, kh);
            Object.assign(image.style, { left: y.x / kw * 100 + "%", top: y.y / kh * 100 + "%", width: y.w / kw * 100 + "%", height: y.h / kh * 100 + "%" });
          }, { once: true });
          el.append(pencere);
        } else el.append(image);
        if (object.saydamlik != null && object.saydamlik < 1) el.style.opacity = String(object.saydamlik);
      }
      placeItem(el, object, dx);
      if (editingObjects) {
        makeTransformable(el, object, ownerStack, owner, (rect, rotation) => {
          store.updatePage(notebookId, owner.id, (p) => { const o = p.objects.find((x) => x.id === object.id); if (o) { o.rect = rect; o.rotation = rotation; } });
          placeItem(el, object, dx);
          syncAll(object, owner);
          touchPage(owner);
        }, () => { selectedObjectId = object.id; renderObjects(layer, page, stack); refreshNeighbour(page); renderCovers(stack._layers.coversLayer, page, stack); renderBanner(); },
        gr.canli, gr.baslangic, { nesne: true });
        if (object.id === selectedObjectId) {
          nesneTutamaklari(el, object);
          if (menuBurada(object, dx, page)) layer.append(objectMenu(object, owner, textActions(object, owner, ownerStack, layer), () => { touchPage(owner); renderObjects(layer, page, stack); refreshNeighbour(page); renderBanner(); }, dx));
        }
      }
      layer.append(el);
    }
    if (editingObjects) {
      layer.addEventListener("pointerdown", (e) => { if (e.target === layer) { selectedObjectId = null; renderObjects(layer, page, stack); refreshNeighbour(page); renderCovers(stack._layers.coversLayer, page, stack); renderBanner(); } });
    }
  }

  /** Seçili nesnenin tutamakları; kilitliyse tutamak yerine küçük kilit. */
  function nesneTutamaklari(el, object) {
    if (object.kilitli) el.append(h("span", { class: "nesne-kilit", "aria-label": "Kilitli" }, svgIcon("lock", 14)));
    else addHandles(el)
  }

  /**
   * Gruplu nesne düzenleme kipinde sürüklenince grubun öbür üyeleri de aynı kadar kayar
   * (boyutlandırma ve döndürme yalnız tutulan nesneye). Kilitli üyeler yerinde kalır.
   * Üyeler sayfanın veri nesneleri: yerinde değişir, kayıt sürükleyenin updatePage'iyle gider.
   */
  function grupHareketi(object, owner) {
    let bas = null;
    return {
      baslangic: () => {
        const adim = nesneAdimi(owner.id);
        bas = object.grup ? { rect: { ...object.rect }, uyeler: (owner.objects || []).filter((o) => o.grup === object.grup && o.id !== object.id && !o.kilitli).map((o) => ({ o, rect: { ...o.rect } })) } : null;
        return adim;
      },
      canli: (rect) => {
        if (bas && bas.uyeler.length && Math.abs(rect.w - bas.rect.w) < 0.01 && Math.abs(rect.h - bas.rect.h) < 0.01) {
          const ddx = rect.x - bas.rect.x, ddy = rect.y - bas.rect.y;
          for (const { o, rect: r } of bas.uyeler) { o.rect = { ...r, x: r.x + ddx, y: r.y + ddy }; syncAll(o, owner); }
        }
        syncAll(object, owner);
      }
    };
  }

  function nesneGuncelle(page, object, fn) {
    store.updatePage(notebookId, page.id, (p) => { const o = p.objects.find((x) => x.id === object.id); if (o) fn(o); });
  }

  /** Nesne katmanını (ve çift sayfada komşuyu) baştan kurar. */
  function nesneKatmaniniYenile(page) {
    const st = stackFor(page.id);
    if (st && st._layers) renderObjects(st._layers.objectsLayer, page, st);
    refreshNeighbour(page);
    touchPage(page);
    renderBanner();
  }

  /** Nesne menüsündeki "Daha": bağlantı, kilit, çevirme, grup. */
  function nesneDahaMenusu(object, page, actions) {
    const yap = (fn) => () => { fn(); nesneKatmaniniYenile(page); };
    actionSheet(object.baglanti ? "Bağlantı: " + baglantiEtiketi(object.baglanti) : "Nesne", [
      { title: object.baglanti ? "Bağlantıyı Düzenle…" : "Bağlantı Ekle…", icon: "link", onSelect: actions.baglanti },
      object.baglanti ? { title: "Bağlantıya Git", icon: "forward", onSelect: actions.git } : null,
      { title: "Kilitle", icon: "lock", onSelect: yap(actions.kilit) },
      actions.saydamlik ? { title: "Saydamlık…", icon: "saydam", onSelect: actions.saydamlik } : null,
      actions.cevirX ? { title: "Yatay Çevir", icon: "rotate", onSelect: yap(actions.cevirX) } : null,
      actions.cevirY ? { title: "Dikey Çevir", icon: "rotate", onSelect: yap(actions.cevirY) } : null,
      actions.grupCoz ? { title: "Grubu Çöz", icon: "objects", onSelect: yap(actions.grupCoz) } : null
    ]);
  }

  /**
   * Görseli kırp (2.11): dosyaya dokunulmaz, nesneye kirp yazılır. Kırpılan bölge sayfada aynı
   * büyüklükte kalır (kutu kırpılan parçanın oranına küçülür, merkez yerinde). Tek Geri Al adımı.
   */
  async function gorseliKirp(object, page) {
    const url = await store.assetURL(object.asset);
    if (!url) { toast("Görsel bulunamadı"); return; }
    const { kirpPenceresi } = await import("./gorsel.js");
    kirpPenceresi({ url, kirp: object.kirp || null, onUygula: (kirp, dogal) => {
      const eski = object.kirp || { x: 0, y: 0, w: 1, h: 1 };
      const yeni = kirp || { x: 0, y: 0, w: 1, h: 1 };
      if (["x", "y", "w", "h"].every((k) => Math.abs(eski[k] - yeni[k]) < 1e-4)) return;
      const pad = object.kind === "photo" ? { w: 14, h: 25 } : { w: 0, h: 0 };
      const kw = Math.max(1, object.rect.w - pad.w), kh = Math.max(1, object.rect.h - pad.h);
      // Ekrandaki ölçek (nokta / görsel pikseli) korunur: eski görünen bölgenin "cover" ölçeği.
      const olcek = Math.max(kw / (eski.w * dogal.w), kh / (eski.h * dogal.h));
      let w = yeni.w * dogal.w * olcek, hh = yeni.h * dogal.h * olcek;
      // Sayfaya sığmayacak kadar büyürse oranı koruyarak küçült.
      const sigdir = Math.min(1, (page.size.w * 0.95 - pad.w) / w, (page.size.h * 0.95 - pad.h) / hh);
      w *= sigdir; hh *= sigdir;
      const cx = object.rect.x + object.rect.w / 2, cy = object.rect.y + object.rect.h / 2;
      const rw = Math.max(24, w + pad.w), rh = Math.max(24, hh + pad.h);
      nesneAdimi(page.id);
      nesneGuncelle(page, object, (o) => {
        if (kirp) o.kirp = kirp; else delete o.kirp;
        o.rect = { x: cx - rw / 2, y: cy - rh / 2, w: rw, h: rh };
      });
      nesneKatmaniniYenile(page);
    } });
  }

  /** Saydamlık (2.11): kaydırırken canlı, Bitti'de tek Geri Al adımı. Fotoğrafın çerçevesi de saydamlaşır. */
  function gorselSaydamligi(object, page) {
    import("./gorsel.js").then(({ saydamlikPenceresi }) => {
      const eller = () => [...stage.querySelectorAll(`.placed[data-obj="${object.id}"]`)];
      saydamlikPenceresi({
        deger: object.saydamlik == null ? 1 : object.saydamlik,
        onCanli: (v) => { for (const el of eller()) el.style.opacity = v >= 1 ? "" : String(v); },
        onBitti: (v) => {
          const eski = object.saydamlik == null ? 1 : object.saydamlik;
          if (Math.abs(eski - v) < 0.001) return;
          nesneAdimi(page.id);
          nesneGuncelle(page, object, (o) => { if (v >= 1) delete o.saydamlik; else o.saydamlik = Math.round(v * 100) / 100; });
          nesneKatmaniniYenile(page);
        }
      });
    });
  }

  /** Kullanılmayan görselleri siler; panodaki nesnenin görseli henüz sayfada olmayabilir, o varken beklenir. */
  function varlikTemizle() {
    if (!clipboard.objects.some((o) => o.asset)) store.removeUnreferencedAssets();
  }

  function textActions(object, page, stack, layer) {
    return {
            edit: object.kind === "text" ? () => { editingTextId = object.id; }
              : object.kind === "table" ? () => setTimeout(() => tabloYaz(object.id, page.id, 0, 0), 0) : null,
            tablo: object.kind === "table" ? () => tabloMenusu(object.id, page.id) : null,
            todo: object.kind === "text" ? () => toggleTodoMode(object, page) : null,
            cut: (object.kind === "photo" || object.kind === "sticker") ? () => cikartmaYapNesneden(object, page) : null,
            kirp: (object.kind === "photo" || object.kind === "sticker") && object.asset ? () => gorseliKirp(object, page) : null,
            saydamlik: (object.kind === "photo" || object.kind === "sticker") ? () => gorselSaydamligi(object, page) : null,
            // Çerçeve: polaroid kenarlı fotoğraf ile çerçevesiz görsel arasında
            // gidip gelmek için. Saydam PNG'ler otomatik çerçevesiz geliyor ama
            // tahmin tutmazsa buradan değiştiriliyor.
            cerceve: (object.kind === "photo" || object.kind === "sticker")
              ? () => { nesneAdimi(page.id); store.updatePage(notebookId, page.id, (p) => {
                const o = p.objects.find((x) => x.id === object.id);
                if (o) o.kind = o.kind === "photo" ? "sticker" : "photo";
              }); }
              : null,
            // Çift sayfada: görseli iki sayfaya birden yayar (kullanıcının istediği "tek
            // görsel, iki sayfa"). Nesne yine tek sayfanın; öbür yarısı komşuda çiziliyor.
            spread: spreadMode() && object.kind !== "text" && object.kind !== "check" && object.kind !== "audio" && object.kind !== "table"
              ? () => spreadObject(object, page)
              : null,
            font: object.kind === "text" ? () => textStyleMenu(object, page) : null,
            translate: object.kind === "text" ? () => openTranslate(object.text, stack.querySelector(`[data-id="${object.id}"]`)?.getBoundingClientRect() || null) : null,
            oku: object.kind === "text" ? () => ses.sesliOku(object.text) : null,
            rotate: () => { nesneAdimi(page.id); store.updatePage(notebookId, page.id, (p) => { const o = p.objects.find((x) => x.id === object.id); if (o) o.rotation = (o.rotation + 90) % 360; }); },
            duplicate: () => { clipboard.objects = [structuredClone(object)]; clipboard.strokes = []; toast("Kopyalandı: sayfada parmağını basılı tut, Yapıştır çıkar"); renderBench(); },
            front: () => { nesneAdimi(page.id); store.updatePage(notebookId, page.id, (p) => { const o = p.objects.find((x) => x.id === object.id); if (o) o.z = maxZ(p) + 1; }); },
            baglanti: () => baglantiPenceresi(object.baglanti || null,
              (hedef) => { nesneAdimi(page.id); nesneGuncelle(page, object, (o) => { o.baglanti = hedef; }); nesneKatmaniniYenile(page); },
              object.baglanti ? () => { nesneAdimi(page.id); nesneGuncelle(page, object, (o) => { delete o.baglanti; }); nesneKatmaniniYenile(page); } : null),
            git: object.baglanti ? () => { const b = object.baglanti; setEditing(false); baglantiyaGit(b); } : null,
            kilit: () => { nesneAdimi(page.id); nesneGuncelle(page, object, (o) => { if (o.kilitli) delete o.kilitli; else o.kilitli = true; }); },
            cevirX: (object.kind === "photo" || object.kind === "sticker" || object.kind === "postit") ? () => { nesneAdimi(page.id); nesneGuncelle(page, object, (o) => { if (o.cevirX) delete o.cevirX; else o.cevirX = true; }); } : null,
            cevirY: (object.kind === "photo" || object.kind === "sticker" || object.kind === "postit") ? () => { nesneAdimi(page.id); nesneGuncelle(page, object, (o) => { if (o.cevirY) delete o.cevirY; else o.cevirY = true; }); } : null,
            grupCoz: object.grup ? () => grubuCoz(page, object.grup) : null,
            remove: () => { nesneAdimi(page.id); store.updatePage(notebookId, page.id, (p) => { p.objects = p.objects.filter((x) => x.id !== object.id); }); selectedObjectId = null; varlikTemizle(); }
    };
  }

  /** Nesneyi iki sayfaya yayar: oranı bozmadan açılan alanın tamamına. */
  function spreadObject(object, page) {
    const list = pages();
    const left = list[spreadLeft()];
    const right = list[spreadLeft() + 1];
    if (!left || !right) return;
    const total = left.size.w + right.size.w;
    const ratio = object.rect.h / Math.max(1, object.rect.w);
    let w = total;
    let hgt = w * ratio;
    if (hgt > page.size.h) { hgt = page.size.h; w = hgt / Math.max(0.01, ratio); }
    const base = page.id === left.id ? 0 : -left.size.w;
    const rect = { x: base + (total - w) / 2, y: Math.max(0, (page.size.h - hgt) / 2), w, h: hgt };
    nesneAdimi(page.id);
    store.updatePage(notebookId, page.id, (p) => { const o = p.objects.find((x) => x.id === object.id); if (o) { o.rect = rect; o.rotation = 0; } });
    object.rect = rect;
    object.rotation = 0;
    touchPage(page);
    refreshNeighbour(page);
  }

  /** Bir satırın onay kutusunu değiştirir: "[ ] " ↔ "[x] ". */
  function toggleTodoLine(object, page, index) {
    nesneAdimi(page.id);
    const lines = (object.text || "").split("\n");
    const line = lines[index] || "";
    if (/^\[x\]/i.test(line)) lines[index] = "[ ]" + line.slice(3);
    else if (/^\[ \]/.test(line)) lines[index] = "[x]" + line.slice(3);
    else lines[index] = "[x] " + line;
    object.text = lines.join("\n");
    store.updatePage(notebookId, page.id, (p) => { const o = p.objects.find((x) => x.id === object.id); if (o) o.text = object.text; });
    touchPage(page);
  }

  /** Yazı kutusunu yapılacaklar listesine çevirir (ya da geri): satır başlarına kutu ekler/kaldırır. */
  function toggleTodoMode(object, page) {
    nesneAdimi(page.id);
    const on = !object.todo;
    const lines = (object.text || "").split("\n").map((line) => on
      ? (/^\[( |x)\]/i.test(line) ? line : "[ ] " + line)
      : line.replace(/^\[( |x)\]\s?/i, ""));
    object.todo = on;
    object.text = lines.join("\n");
    store.updatePage(notebookId, page.id, (p) => { const o = p.objects.find((x) => x.id === object.id); if (o) { o.todo = on; o.text = object.text; } });
    touchPage(page);
  }

  function maxZ(page) {
    return page.objects.reduce((m, o) => Math.max(m, o.z || 0), 0);
  }

  // ---------- sayfa anlık görüntüsü (buzlu örtülerin altındaki bulanık resim) ----------

  function invalidateSnapshot(page) {
    pageVersions.set(page.id, (pageVersions.get(page.id) || 0) + 1);
  }

  /** Sayfayı (şablon + nesneler + çizim) tek görsele çevirir; örtüler bu görselin bulanık kesitini gösterir. */
  async function pageSnapshot(page) {
    const version = pageVersions.get(page.id) || 0;
    const cached = snapshots.get(page.id);
    if (cached && cached.version === version) return cached.url;
    if (cached && cached.pending && cached.pendingVersion === version) return cached.pending;
    const pending = (async () => {
      const canvas = await renderPageCanvas(page, 1, { background: true, opaque: true, ekran: true });
      const url = canvas.toDataURL("image/jpeg", 0.85);
      snapshots.set(page.id, { version, url });
      return url;
    })();
    snapshots.set(page.id, { version: -1, url: cached ? cached.url : null, pending, pendingVersion: version });
    return pending;
  }

  /** Sayfayı tuvale çizer: arka plan, nesneler, mürekkep. scale: piksel çarpanı; background=false → şeffaf/beyaz. */
  function renderPageCanvas(page, scale, opts = {}) {
    const list = pages();
    const index = list.findIndex((p) => p.id === page.id);
    const spill = index >= 0 ? spillFor(list, index) : null;
    return renderPageCanvasShared(page, scale, spill ? { ...opts, spill } : opts);
  }

  function refreshFrost(stack, page) {
    if (!page.covers.length) return;
    pageSnapshot(page).then((url) => {
      for (const inner of stack.querySelectorAll(".frost-inner")) inner.style.backgroundImage = `url("${url}")`;
    });
  }

  function placeItem(el, item, dx = 0) {
    el.style.left = (item.rect.x + dx) + "px";
    el.style.top = item.rect.y + "px";
    el.style.width = item.rect.w + "px";
    el.style.height = item.rect.h + "px";
    // Çevirme öğeye uygulanmaz: post-it'te yalnız zemin (CSS .cevir-x/.cevir-y), fotoğraf/çıkartmada görsel
    // (renderObjects). Öğe aynalansaydı üstündeki tutamaklar ve kilit simgesi de ters dönerdi.
    el.style.transform = `rotate(${item.rotation || 0}deg)`;
  }

  /**
   * Çift sayfada komşu sayfa ve iki yönlü kaydırma.
   *
   * `into` → komşunun nesneleri BU sayfada nereye düşer
   * `out`  → bu sayfanın nesneleri KOMŞUDA nereye düşer
   *
   * Nesne tek sayfaya ait kalıyor; komşudaki yarı yalnız görüntü. Böylece
   * kayıt biçimi değişmiyor, dışa aktarma da aynı hesabı kullanıyor
   * (pagerender.js → spillFor).
   */
  function spreadNeighbour(page) {
    if (!spreadMode()) return null;
    const list = pages();
    const left = list[spreadLeft()];
    const right = list[spreadLeft() + 1];
    if (!left || !right || left.id === right.id) return null;
    if (page.id === left.id) return { page: right, into: left.size.w, out: -left.size.w };
    if (page.id === right.id) return { page: left, into: -left.size.w, out: left.size.w };
    return null;
  }

  function stackFor(pageId) {
    for (const stack of stage.querySelectorAll(".page-stack")) if (stack.dataset.pageId === pageId) return stack;
    return null;
  }

  /** Nesnenin `dx` kadar kaydırılmış hâli sayfanın içine giriyor mu. */
  function spillsInto(object, dx, size) {
    const x = object.rect.x + dx;
    const pad = Math.max(object.rect.w, object.rect.h);   // döndürülmüş nesneye pay
    return x < size.w + pad && x + object.rect.w > -pad && object.kind !== "check" && object.kind !== "audio";
  }

  /** Nesnenin merkezi bu sayfada mı — menü orada çizilsin diye. */
  function menuBurada(object, dx, page) {
    const cx = object.rect.x + object.rect.w / 2 + dx;
    return cx >= 0 && cx <= page.size.w;
  }

  /**
   * Nesneyi bütün katmanlarda yeni yerine koyar (sürüklerken).
   *
   * Foldu yeni geçtiyse ya da tamamen çıktıysa komşu katman baştan kuruluyor:
   * taşan yarı orada ya yeni yaratılmalı ya da kaldırılmalı.
   */
  function syncAll(object, ownerPage) {
    const near = spreadNeighbour(ownerPage);
    for (const st of stage.querySelectorAll(".page-stack")) {
      const layer = st._layers && st._layers.objectsLayer;
      if (!layer) continue;
      const el = layer.querySelector(`[data-obj="${object.id}"]`);
      if (!el) continue;
      placeItem(el, object, st.dataset.pageId === ownerPage.id ? 0 : (near ? near.out : 0));
    }
    if (!near) return;
    const nearStack = stackFor(near.page.id);
    const nearLayer = nearStack && nearStack._layers ? nearStack._layers.objectsLayer : null;
    if (!nearLayer) return;
    const simdiVar = !!nearLayer.querySelector(`[data-obj="${object.id}"]`);
    const olmali = spillsInto(object, near.out, near.page.size);
    if (simdiVar !== olmali) renderObjects(nearLayer, near.page, nearStack);
  }

  /** Komşu sayfanın nesne katmanını baştan kurar (taşan yarılar da yenilensin). */
  function refreshNeighbour(page) {
    const near = spreadNeighbour(page);
    if (!near) return;
    const stack = stackFor(near.page.id);
    if (stack && stack._layers) renderObjects(stack._layers.objectsLayer, near.page, stack);
  }

  function addHandles(el) {
    el.append(
      h("div", { class: "handle-stem" }),
      h("div", { class: "handle rotate", dataset: { handle: "rotate" }, "aria-label": "Döndürme kolu" }),
      ...["tl", "tr", "bl", "br", "tm", "bm", "ml", "mr"].map((c) => h("div", { class: "handle " + c, dataset: { handle: "resize" }, "aria-label": "Boyut tutamağı" }))
    );
  }

  /** Sürükle → taşı, köşe → ölçekle (merkez sabit), üstteki yuvarlak → döndür. Hepsi sayfa koordinatında. */
  /** onBaslangic: jestin ilk hareketinde, nesne değişmeden önce bir kez (geri al adımı; her pointermove değil). */
  /** secenek (nesneler için): { nesne: true } → sürüklerken hizalama kılavuzları (2.3) ve başka sayfaya bırakma (2.16). */
  function makeTransformable(el, item, stack, page, onTransform, onSelect, onLive, onBaslangic, secenek = null) {
    let session = null;
    el.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.stopPropagation();
      e.preventDefault();
      const handle = e.target.dataset && e.target.dataset.handle;
      const start = toPageCoords(e, stack, page);
      const center = { x: item.rect.x + item.rect.w / 2, y: item.rect.y + item.rect.h / 2 };
      session = { pointerId: e.pointerId, handle, start, center, rect: { ...item.rect }, rotation: item.rotation || 0, moved: false };
      if (secenek && secenek.nesne && !handle) session.hiza = hizalamaHazirla(item, stack, page);
      try { el.setPointerCapture(e.pointerId); } catch (_) { /* sentetik olay */ }
    });
    el.addEventListener("pointermove", (e) => {
      if (!session || e.pointerId !== session.pointerId) return;
      e.preventDefault();
      // Kilitli nesne: seçilir (menüde "Kilidi aç"), ama taşınmaz / boyutlanmaz / döndürülmez.
      if (item.kilitli) return;
      const p = toPageCoords(e, stack, page);
      if (!session.moved && onBaslangic) session.adim = onBaslangic();
      session.moved = true;
      if (session.handle === "rotate") {
        const a0 = Math.atan2(session.start.y - session.center.y, session.start.x - session.center.x);
        const a1 = Math.atan2(p.y - session.center.y, p.x - session.center.x);
        item.rotation = session.rotation + (a1 - a0) * 180 / Math.PI;
      } else if (session.handle === "resize") {
        const d0 = Math.max(1, Math.hypot(session.start.x - session.center.x, session.start.y - session.center.y));
        const d1 = Math.max(1, Math.hypot(p.x - session.center.x, p.y - session.center.y));
        const f = Math.max(0.1, d1 / d0);
        const w = Math.max(24, session.rect.w * f);
        const hh = Math.max(24, session.rect.h * f);
        item.rect = { x: session.center.x - w / 2, y: session.center.y - hh / 2, w, h: hh };
      } else {
        item.rect = { ...session.rect, x: session.rect.x + (p.x - session.start.x), y: session.rect.y + (p.y - session.start.y) };
        if (session.hiza) {
          const sonuc = hizala(item.rect, session.hiza.digerleri, page.size, session.hiza.secenek);
          item.rect = { ...item.rect, x: sonuc.x, y: sonuc.y };
          kilavuzCiz(stack, sonuc);
        }
        // Dikey kaydırmada ve dört sayfada nesne sayfanın dışına çıkabilsin (başka sayfaya bırakılacak).
        if (secenek && secenek.nesne && !spreadMode() && !stack.classList.contains("nesne-tasiniyor")) stack.classList.add("nesne-tasiniyor");
      }
      placeItem(el, item);
      if (onLive) onLive(item.rect, item.rotation || 0);
    });
    const end = (e) => {
      if (!session || e.pointerId !== session.pointerId) return;
      const moved = session.moved;
      const bas = session;
      session = null;
      // Yerinde kıpırdayan dokunuş (hiçbir şey değişmedi): boş geri-al adımı bırakma.
      // `page` burada nesnenin sahibi (komşudan taşan nesnede owner): onBaslangic da nesneAdimi(owner.id) ile
      // aynı yığına koyuyor.
      const r = item.rect, r0 = bas.rect;
      if (bas.adim && r.x === r0.x && r.y === r0.y && r.w === r0.w && r.h === r0.h && (item.rotation || 0) === bas.rotation) adimiGeriCek(page.id, bas.adim);
      if (bas.hiza) kilavuzCiz(stack, null);
      stack.classList.remove("nesne-tasiniyor");
      if (moved) onTransform(item.rect, item.rotation || 0);
      if (moved && !bas.handle && secenek && secenek.nesne && e.type === "pointerup" && nesneyiBaskaSayfayaBirak(item, page, stack, e)) return;
      // Seçim jestin sonunda yapılır; ortasında katmanı yeniden kurmak sürüklemeyi keserdi.
      if (onSelect && (item.id !== selectedObjectId || moved)) onSelect();
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  }

  // ---------- hizalama kılavuzları (2.3) ve sayfalar arası sürükleme (2.16) ----------

  /** Sürükleme başında bir kez: öbür nesnelerin kutuları, eşik (ekranda 7 px) ve kareli sayfada ızgara. */
  function hizalamaHazirla(item, stack, page) {
    if (store.settings.nesneHizala === false) return null;
    const genislik = stack.getBoundingClientRect().width || page.size.w;
    const olcek = genislik / page.size.w;
    const digerleri = (page.objects || []).filter((o) => o.id !== item.id && o.rect && o.kind !== "link" && !(item.grup && o.grup === item.grup)).map((o) => o.rect);
    const izgara = page.paper === "grid" && !page.pdf && !page.templateAsset ? 24 * ((page.cizgi && page.cizgi.aralik) || 1) : 0;
    return { digerleri, secenek: { esik: 7 / olcek, izgara } };
  }

  /** Kılavuz çizgileri ve eşit aralık işaretleri (sonuc null: temizle). Sayfa biriminde, kalınlık ekranda 1 px. */
  function kilavuzCiz(stack, sonuc) {
    let katman = stack.querySelector(":scope > .hiza-katman");
    if (!sonuc || (!sonuc.cizgiler.length && !sonuc.araliklar.length)) { if (katman) katman.replaceChildren(); return; }
    if (!katman) { katman = h("div", { class: "hiza-katman", "aria-hidden": "true" }); stack.append(katman); }
    const parca = [];
    for (const c of sonuc.cizgiler) {
      parca.push(h("div", { class: "hiza-cizgi " + c.yon, style: c.yon === "dikey"
        ? { left: c.konum + "px", top: c.bas + "px", height: (c.son - c.bas) + "px" }
        : { top: c.konum + "px", left: c.bas + "px", width: (c.son - c.bas) + "px" } }));
    }
    for (const a of sonuc.araliklar) {
      parca.push(h("div", { class: "hiza-aralik " + (a.yon === "x" ? "yatay" : "dikey"), style: a.yon === "x"
        ? { left: a.bas + "px", top: a.konum + "px", width: Math.max(0, a.son - a.bas) + "px" }
        : { top: a.bas + "px", left: a.konum + "px", height: Math.max(0, a.son - a.bas) + "px" } }));
    }
    katman.replaceChildren(...parca);
  }

  /**
   * Sürüklenen nesnenin merkezi kendi sayfasından çıkıp başka bir sayfanın üstünde bırakıldıysa nesne
   * o sayfaya geçer (dikey kaydırma, dört sayfa ve çift sayfa). Geçtiyse true.
   * Geri Al iki sayfanın ayrı yığınında; adımlar eşlenir (esAdimlar), tek Geri Al ikisini birlikte geri alır.
   */
  function nesneyiBaskaSayfayaBirak(item, owner, ownerStack, e) {
    if (item.kilitli) return false;
    const cx = item.rect.x + item.rect.w / 2, cy = item.rect.y + item.rect.h / 2;
    if (cx >= 0 && cx <= owner.size.w && cy >= 0 && cy <= owner.size.h) return false;
    const r = ownerStack.getBoundingClientRect();
    const ekranX = r.left + cx * r.width / owner.size.w, ekranY = r.top + cy * r.height / owner.size.h;
    const hedefStack = (document.elementsFromPoint ? document.elementsFromPoint(ekranX, ekranY) : [])
      .map((el) => el.closest && el.closest(".page-stack:not(.static)"))
      .find((st) => st && st.dataset.pageId && st.dataset.pageId !== owner.id);
    if (!hedefStack) return false;
    const hedef = pages().find((p) => p.id === hedefStack.dataset.pageId);
    if (!hedef) return false;
    const kaynakYigin = gecmisYigini(owner.id);
    const kaynakAdim = kaynakYigin.undo.at(-1);
    // Eşli Geri Al kurulamıyorsa taşıma yok (tek taraflı Geri Al nesneyi ikiler ya da yok eder).
    if (!kaynakAdim || Array.isArray(kaynakAdim)) return false;
    const m = toPageCoords({ clientX: ekranX, clientY: ekranY }, hedefStack, hedef);
    const kaynakNesneler = pages().find((p) => p.id === owner.id).objects || [];
    const tutulan = kaynakNesneler.find((o) => o.id === item.id) || item;
    // Gruplu nesne: sürüklerken birlikte kayan üyeler (kilitsizler) de aynı farkla hedefe geçer, grup korunur.
    const tasinan = tutulan.grup ? kaynakNesneler.filter((o) => o.id === tutulan.id || (o.grup === tutulan.grup && !o.kilitli)) : [tutulan];
    const ddx = m.x - tutulan.rect.w / 2 - tutulan.rect.x, ddy = m.y - tutulan.rect.h / 2 - tutulan.rect.y;
    const hedefIdler = new Set((hedef.objects || []).map((o) => o.id));
    let z = maxZ(hedef);
    const kopyalar = [...tasinan].sort((a, b) => (a.z || 0) - (b.z || 0)).map((o) => {
      const k = structuredClone(o);
      // Hedefte aynı kimlik zaten varsa (bozuk eski veri) yeni kimlik: kimliğe göre silme ikisini birden almasın.
      if (hedefIdler.has(k.id)) k.id = uid();
      k.rect = { ...k.rect, x: k.rect.x + ddx, y: k.rect.y + ddy };
      k.z = ++z;
      return { asil: o, k };
    });
    const hedefAdim = nesneAdimi(hedef.id);
    if (!hedefAdim) return false;
    const asilHal = (id) => ((kaynakAdim.objects || []).find((o) => o.id === id));
    const tasima = { kaynakId: owner.id, hedefId: hedef.id, nesneler: kopyalar.map(({ asil, k }) => ({ nesne: structuredClone(asilHal(asil.id) || asil), hedefId: k.id })) };
    esAdimlar.set(kaynakAdim, { pageId: hedef.id, adim: hedefAdim, tasima });
    esAdimlar.set(hedefAdim, { pageId: owner.id, adim: kaynakAdim, tasima });
    store.updatePage(notebookId, hedef.id, (p) => { p.objects = p.objects || []; for (const { k } of kopyalar) p.objects.push(k); });
    // Kaynağın adımı sürükleme başında atıldı (onBaslangic): Geri Al önce oraya dönsün.
    const kalkan = new Set(tasinan.map((o) => o.id));
    store.updatePage(notebookId, owner.id, (p) => { p.objects = p.objects.filter((o) => !kalkan.has(o.id)); });
    if (inks.get(owner.id)) { activeInk = inks.get(owner.id); geriSayfa = owner.id; }
    selectedObjectId = kopyalar.find(({ asil }) => asil.id === tutulan.id).k.id;
    selectedPageId = hedef.id;
    nesneKatmaniniYenile(owner);
    nesneKatmaniniYenile(hedef);
    renderTopbar();
    const sira = pages().findIndex((p) => p.id === hedef.id) + 1;
    toast(kopyalar.length > 1 ? `Grup (${kopyalar.length} nesne) ${sira}. sayfaya taşındı` : `Nesne ${sira}. sayfaya taşındı`);
    return true;
  }

  function objectMenu(item, page, actions, rerender, dx = 0) {
    const x = Math.min(Math.max(item.rect.x + item.rect.w / 2 + dx, 150), Math.max(page.size.w - 150, 150));
    const y = Math.max(item.rect.y - 12, 60);
    const btn = (title, icon, fn, cls = "", yenile = true) => h("button", { type: "button", class: cls, onTap: (e) => { e.stopPropagation(); fn(); if (yenile) rerender(); } }, svgIcon(icon, 16), title);
    // Kilitli nesne: yalnız kilidi açma, bağlantı ve kopyalama.
    if (item.kilitli) {
      const kmenu = h("div", { class: "object-menu", style: { left: x + "px", top: y + "px", maxWidth: (page.size.w - 16) + "px" } },
        btn("Kilidi aç", "lock", actions.kilit), h("div", { class: "sep" }),
        actions.git ? [btn("Bağlantıya git", "link", actions.git, "", false), h("div", { class: "sep" })] : null,
        btn("Kopyala", "copy", actions.duplicate));
      kmenu.addEventListener("pointerdown", (e) => e.stopPropagation());
      requestAnimationFrame(() => {
        const yari = kmenu.offsetWidth / 2;
        if (yari) kmenu.style.left = Math.min(Math.max(x, yari + 8), page.size.w - yari - 8) + "px";
        if (kmenu.offsetHeight) kmenu.style.top = Math.max(y, kmenu.offsetHeight + 8) + "px";
      });
      return kmenu;
    }
    const menu = h("div", { class: "object-menu", style: { left: x + "px", top: y + "px", maxWidth: (page.size.w - 16) + "px" } },
      actions.edit && btn(item.kind === "table" ? "Hücreleri yaz" : "Düzenle", "pen", actions.edit), actions.edit && h("div", { class: "sep" }),
      actions.tablo && btn("Tablo", "table", actions.tablo), actions.tablo && h("div", { class: "sep" }),
      actions.todo && btn(item.todo ? "Kutuları kaldır" : "Onay kutuları", "check", actions.todo), actions.todo && h("div", { class: "sep" }),
      actions.kirp && btn("Kırp", "kirp", actions.kirp, "", false), actions.kirp && h("div", { class: "sep" }),
      actions.cut && btn("Çıkartma yap", "scissors", actions.cut), actions.cut && h("div", { class: "sep" }),
      actions.cerceve && btn(item.kind === "photo" ? "Çerçevesiz" : "Çerçeveli", "photo", actions.cerceve), actions.cerceve && h("div", { class: "sep" }),
      actions.spread && btn("İki sayfayı kapla", "books", actions.spread), actions.spread && h("div", { class: "sep" }),
      actions.font && btn("Yazı tipi", "note", actions.font), actions.font && h("div", { class: "sep" }),
      actions.translate && btn("Çevir", "share", actions.translate), actions.translate && h("div", { class: "sep" }),
      actions.oku && btn("Sesli Oku", "wave", actions.oku, "", false), actions.oku && h("div", { class: "sep" }),
      btn("Döndür", "rotate", actions.rotate), h("div", { class: "sep" }),
      btn("Kopyala", "copy", actions.duplicate), h("div", { class: "sep" }),
      btn("Öne al", "front", actions.front), h("div", { class: "sep" }),
      btn(item.baglanti ? "Bağlantı…" : "Daha…", item.baglanti ? "link" : "more", () => nesneDahaMenusu(item, page, actions), "", false), h("div", { class: "sep" }),
      btn("Sil", "trash", actions.remove, "danger"));
    menu.addEventListener("pointerdown", (e) => e.stopPropagation());
    // Sayfa menüyü kırpıyor: ölçülüp sayfanın içine çekiliyor (iki satıra inebilir).
    requestAnimationFrame(() => {
      const yari = menu.offsetWidth / 2;
      if (yari) menu.style.left = Math.min(Math.max(x, yari + 8), page.size.w - yari - 8) + "px";
      if (menu.offsetHeight) menu.style.top = Math.max(y, menu.offsetHeight + 8) + "px";
    });
    return menu;
  }

  function touchPage(page) {
    invalidateSnapshot(page);
    for (const stack of stage.querySelectorAll(".page-stack")) {
      if (stack._pageId === page.id) refreshFrost(stack, page);
    }
  }

  // ---------- fotoğraftan çıkartma ----------

  /** Sayfadaki fotoğraftan: çıkartma kitaplığa da giriyor, fotoğrafın üstüne biraz kayarak konuyor. */
  async function cikartmaYapNesneden(object, page) {
    try {
      const url = await store.assetURL(object.asset);
      if (!url) throw new Error("görsel bulunamadı");
      const sonuc = await openStickerMaker(url);
      if (!sonuc) return;
      const asset = await store.importAsset(sonuc.blob, "cikartma.png");
      store.addMySticker({ asset, w: sonuc.w, h: sonuc.h });
      // Görsel nesnede "cover" ile yerleşiyor: kesilen parça sayfada aynı yerde dursun.
      const inset = object.kind === "photo" ? 6 : 0;   // fotoğrafın beyaz çerçevesi
      const alanW = object.rect.w - inset * 2;
      const alanH = object.rect.h - inset * 2;
      const olcek = Math.max(alanW / sonuc.gorselW, alanH / sonuc.gorselH);
      const offX = inset + (alanW - sonuc.gorselW * olcek) / 2;
      const offY = inset + (alanH - sonuc.gorselH * olcek) / 2;
      const yerelX = offX + (sonuc.kutu.x + sonuc.kutu.w / 2) * olcek - object.rect.w / 2;
      const yerelY = offY + (sonuc.kutu.y + sonuc.kutu.h / 2) * olcek - object.rect.h / 2;
      const aci = (object.rotation || 0) * Math.PI / 180;
      const cx = object.rect.x + object.rect.w / 2 + yerelX * Math.cos(aci) - yerelY * Math.sin(aci);
      const cy = object.rect.y + object.rect.h / 2 + yerelX * Math.sin(aci) + yerelY * Math.cos(aci);
      // Fotoğraf sayfada küçükse çıkartma da minicik kalmasın.
      const buyut = Math.max(1, 110 / Math.max(sonuc.kutu.w * olcek, sonuc.kutu.h * olcek));
      const w = sonuc.kutu.w * olcek * buyut;
      const yuk = sonuc.kutu.h * olcek * buyut;
      const sticker = { id: uid(), kind: "sticker", asset, rect: { x: cx - w / 2 + 18, y: cy - yuk / 2 + 18, w, h: yuk }, rotation: object.rotation || 0, z: maxZ(page) + 1 };
      nesneAdimi(page.id);
      store.updatePage(notebookId, page.id, (p) => { p.objects.push(sticker); });
      touchPage(page);
      selectedObjectId = sticker.id;
      setEditing(true);
      toast("Çıkartma hazır, Çıkartmalar > Benim'e de eklendi");
    } catch (error) {
      toast("Çıkartma yapılamadı: " + error.message);
    }
  }

  /** Paneldeki düğmeden: Fotoğraflar'dan bir görsel seçilip çıkartma yapılıyor. */
  async function cikartmaYapFotograftan() {
    const file = await pickFile("file-image");
    if (!file) return;
    let url = null;
    try {
      const shrunk = await shrinkImage(file, 1600);
      url = URL.createObjectURL(shrunk.blob);
      const sonuc = await openStickerMaker(url);
      if (!sonuc) return;
      const asset = await store.importAsset(sonuc.blob, "cikartma.png");
      store.addMySticker({ asset, w: sonuc.w, h: sonuc.h });
      closePopover();
      await importImage("sticker", null, asset);
    } catch (error) {
      toast("Çıkartma yapılamadı: " + error.message);
    } finally {
      if (url) URL.revokeObjectURL(url);
    }
  }

  function centeredRect(page, w, hh) {
    const count = page.objects.length + page.covers.length;
    const shift = (count % 5) * 18;
    // Dikey kaydırmada sayfanın ortası ekran dışında olabilir: nesne sayfanın görünen kısmının ortasına.
    const gor = gorunenAralik(page.id);
    const cy = gor ? (gor.ust + gor.alt) / 2 : page.size.h / 2;
    const y = Math.min(Math.max(cy - hh / 2 + shift, 0), Math.max(0, page.size.h - hh));
    return { x: (page.size.w - w) / 2 + shift, y: gor ? y : (page.size.h - hh) / 2 + shift, w, h: hh };
  }

  /**
   * Birden çok fotoğrafı tek seferde koyar.
   *
   * Sayfaya ızgara halinde diziliyorlar: hepsi ortaya konursa üst üste binip
   * tek tek ayıklamak gerekiyor.
   */
  async function importImages(kind) {
    const files = await pickFiles("file-image");
    if (!files.length) return;
    if (files.length === 1) { await importImage(kind, files[0]); return; }
    const page = selectedPage();
    const sutun = Math.ceil(Math.sqrt(files.length));
    const satir = Math.ceil(files.length / sutun);
    const pay = 24;
    const hucreW = (page.size.w - pay * (sutun + 1)) / sutun;
    const hucreH = (page.size.h - pay * (satir + 1)) / satir;
    let sira = 0;
    let topluAdim = null;
    for (const file of files) {
      try {
        const shrunk = await shrinkImage(file, 1600);
        const asset = await store.importAsset(shrunk.blob, file.name);
        const tur = (kind === "photo" && shrunk.saydam) ? "sticker" : kind;
        if (tur === "photo") store.noteMedia({ asset, name: file.name, kind: "image" });
        const oran = shrunk.width > 0 ? shrunk.height / shrunk.width : 1;
        let w = hucreW;
        let hh = w * oran;
        if (hh > hucreH) { hh = hucreH; w = hh / oran; }
        const sx = sira % sutun;
        const sy = Math.floor(sira / sutun);
        const object = {
          id: uid(), kind: tur, asset,
          rect: {
            x: Math.round(pay + sx * (hucreW + pay) + (hucreW - w) / 2),
            y: Math.round(pay + sy * (hucreH + pay) + (hucreH - hh) / 2),
            w: Math.round(w), h: Math.round(hh)
          },
          rotation: 0, z: maxZ(page) + 1 + sira
        };
        // Bütün görseller tek geri-al adımı; arada başka bir adım girdiyse (ör. çizgi) yeni adım.
        const yigin = (inks.get(page.id) ? inks.get(page.id).gecmis : gecmisBak(page.id)).undo;
        if (!topluAdim || yigin[yigin.length - 1] !== topluAdim) topluAdim = nesneAdimi(page.id);
        store.updatePage(notebookId, page.id, (p) => { p.objects.push(object); });
        sira++;
      } catch (error) {
        toast("Bir görsel eklenemedi: " + error.message);
      }
    }
    touchPage(page);
    selectedObjectId = null;
    setEditing(true);
    toast(sira + " görsel eklendi");
  }

  async function importImage(kind, givenFile = null, givenAsset = null) {
    const file = givenFile || (givenAsset ? null : await pickFile("file-image"));
    if (!file && !givenAsset) return;
    const page = selectedPage();
    try {
      let asset = givenAsset;
      let width = 0, height = 0;
      if (!asset) {
        const shrunk = await shrinkImage(file, 1600);
        width = shrunk.width; height = shrunk.height;
        asset = await store.importAsset(shrunk.blob, file.name);
        // Saydam PNG çerçevesiz konuyor: polaroid çerçeve şeffaf görselde
        // beyaz bir kutu gibi duruyor.
        if (kind === "photo" && shrunk.saydam) kind = "sticker";
        if (kind === "photo") store.noteMedia({ asset, name: file.name, kind: "image" });
      } else {
        const url = await store.assetURL(asset);
        if (url) { const im = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = url; }); width = im.width; height = im.height; }
      }
      const maxW = kind === "sticker" ? 180 : 300;
      const maxH = kind === "sticker" ? 180 : 380;
      let w = maxW;
      let hh = width > 0 ? maxW * height / width : maxW;
      if (hh > maxH) { w = maxH * w / hh; hh = maxH; }
      const object = { id: uid(), kind, asset, rect: centeredRect(page, w, hh), rotation: 0, z: maxZ(page) + 1 };
      nesneAdimi(page.id);
      store.updatePage(notebookId, page.id, (p) => { p.objects.push(object); });
      touchPage(page);
      selectedObjectId = object.id;
      setEditing(true);
    } catch (error) {
      toast("Görsel eklenemedi: " + error.message);
    }
  }

  /** Geçici dosya seçici: kamera (capture) ya da görsel+PDF. */
  function pickTemp(accept, capture) {
    return new Promise((resolve) => {
      const input = h("input", { type: "file", accept });
      if (capture) input.setAttribute("capture", "environment");
      input.style.position = "fixed"; input.style.opacity = "0"; input.style.pointerEvents = "none";
      input.addEventListener("change", () => { resolve(input.files[0] || null); input.remove(); });
      document.body.append(input);
      input.click();
      setTimeout(() => { if (input.isConnected) input.remove(); }, 120000);
    });
  }

  async function importFile() {
    const file = await pickTemp("image/*,application/pdf,.pdf", false);
    if (!file) return;
    if (/pdf$/i.test(file.type) || /[.]pdf$/i.test(file.name)) {
      toast("PDF açılıyor…");
      try {
        const asset = await store.importAsset(file, file.name);
        const { pdfPageSizes } = await import("./paper.js");
        const sizes = await pdfPageSizes(asset);
        if (!sizes.length) { toast("PDF açılamadı ya da boş."); await store.removeAsset(asset); return; }
        const id = store.addPDFPages(notebookId, selectedIndex() + 1, asset, sizes);
        store.noteMedia({ asset, name: file.name, kind: "pdf" });
        if (id) selectPage(id); else renderStage();
        toast(`${sizes.length} PDF sayfası eklendi`);
      } catch (error) { toast("PDF eklenemedi: " + error.message); }
      return;
    }
    importImage("photo", file);
  }

  function openMediaPanel() {
    mountPanel(mediaPanel({
      close: () => closePopover(),
      recentMedia: () => store.settings.recentMedia || [],
      assetURL: (id) => store.assetURL(id),
      insertRecent: (entry) => { closePopover(); if (entry.kind === "pdf") toast("PDF sayfaları için Dosyalar'dan yeniden seç"); else importImage("photo", null, entry.asset); },
      importPhoto: () => { closePopover(); importImages("photo"); },
      capturePhoto: async () => { closePopover(); const file = await pickTemp("image/*", true); if (file) importImage("photo", file); },
      importFile: () => { closePopover(); importFile(); },
      // Eskiden verilmiyordu: "Fotoğraftan Çıkartma Yap" satırı hata veriyordu (ctx.makeSticker yok).
      makeSticker: () => { closePopover(); cikartmaYapFotograftan(); },
      isEditingObjects: () => editingObjects,
      toggleEditing: () => { closePopover(); setEditing(!editingObjects); },
      hasClipboard: () => !!(clipboard.strokes.length || clipboard.objects.length),
      paste: () => { closePopover(); pasteClipboard(); }
    }), "media");
    renderBench();
  }

  /** Metin ve Ses: yazı kutusu, yapılacaklar, onay kutusu, çeviri + sesli not ve sesle yaz. */
  function openTextPanel() {
    mountPanel(textPanel({
      close: () => closePopover(),
      addText: (todo) => { closePopover(); addText(todo); },
      sesleYaz: () => { closePopover(); sesleYaz(); },
      isListening: () => !!dinleyici,
      addCheckBox: () => { closePopover(); addCheckBox(); },
      addTable: () => { closePopover(); tabloEkleSecici(); },
      openTranslate: () => { closePopover(); openTranslateDialog(getSelectionText()); },
      isRecording: () => !!recording,
      toggleAudio: () => { closePopover(); toggleAudioNote(); },
      sesDosyasi: () => { closePopover(); ses.sesDosyasiEkle(); },
      tanimaVar: () => tanimaVar(),
      transkriptAcik: () => !!store.settings.sesTranskript,
      transkriptAyarla: (on) => store.setSetting("sesTranskript", !!on),
      imza: () => imzaAc()
    }), "text");
    renderBench();
  }

  function addCheckBox() {
    const page = selectedPage();
    const object = { id: uid(), kind: "check", checked: false, rect: centeredRect(page, 38, 38), rotation: 0, z: maxZ(page) + 1 };
    nesneAdimi(page.id);
    store.updatePage(notebookId, page.id, (p) => { p.objects.push(object); });
    touchPage(page);
    selectedObjectId = object.id;
    setEditing(true);
    toast("Kutuyu yazının yanına sürükle, sonra Bitti");
  }

  // ---------- tablo ----------
  //
  // Hücreler düz metin. Yazarken (tabloYazi) o sayfanın çizim katmanı dokunuşu bırakır, tablonun
  // hücreleri contenteditable olur: parmak/fare ile dokunulan hücreye klavye, Apple Pencil ile
  // Scribble yazılır. Tablonun dışına dokununca yazma biter (o dokunuş çizmez). Bir yazma oturumu
  // tek Geri Al adımı; satır/sütun ekleyip silmek ayrı adımlar.

  function tabloEkleSecici() {
    const SATIR = 8, SUTUN = 6;
    const etiket = h("div", { class: "tablo-secici-etiket" });
    const izgara = h("div", { class: "tablo-secici", style: { gridTemplateColumns: `repeat(${SUTUN}, 1fr)` } });
    const kutular = [];
    const vurgula = (r, c) => {
      for (const k of kutular) k.el.classList.toggle("on", k.r <= r && k.c <= c);
      etiket.textContent = `${r + 1} satır × ${c + 1} sütun`;
    };
    for (let r = 0; r < SATIR; r++) for (let c = 0; c < SUTUN; c++) {
      const el = h("button", { type: "button", class: "tablo-secici-kutu", "aria-label": `${r + 1} satır, ${c + 1} sütun`, onTap: () => { closeModal(); tabloEkle(r + 1, c + 1); } });
      el.addEventListener("pointerenter", () => vurgula(r, c));
      kutular.push({ el, r, c });
      izgara.append(el);
    }
    vurgula(2, 2);
    const hazir = h("div", { class: "tablo-hazir" }, ...[[2, 2], [3, 3], [4, 3], [5, 4]].map(([r, c]) =>
      h("button", { class: "btn", type: "button", onTap: () => { closeModal(); tabloEkle(r, c); } }, `${r} × ${c}`)));
    openModal(h("div", { class: "dialog tablo-dialog" },
      h("h3", {}, "Tablo ekle"),
      h("div", { class: "note" }, "Hızlı seç ya da ızgaradan satır × sütun seç. Hücreye dokununca yazarsın; Apple Pencil ile Scribble da çalışır."),
      hazir, izgara, etiket,
      h("div", { class: "dialog-buttons" }, h("button", { class: "btn", type: "button", onTap: closeModal }, "Vazgeç"))
    ), { dark: true });
  }

  function tabloEkle(satir, sutun) {
    const page = selectedPage();
    const { w, h: yuk, ...veri } = tabloOlustur(satir, sutun);
    const genislik = Math.min(w, page.size.w - 48);
    const rect = centeredRect(page, genislik, yuk);
    rect.x = Math.max(8, Math.min(rect.x, page.size.w - genislik - 8));
    rect.y = Math.max(8, Math.min(rect.y, page.size.h - yuk - 8));
    const object = { id: uid(), kind: "table", ...veri, rect, rotation: 0, z: maxZ(page) + 1 };
    nesneAdimi(page.id);
    store.updatePage(notebookId, page.id, (p) => { p.objects.push(object); });
    touchPage(page);
    tabloYaz(object.id, page.id, 0, 0);
  }

  function tabloBul(id, pageId) {
    const page = pages().find((p) => p.id === pageId);
    const o = page && (page.objects || []).find((x) => x.id === id && x.kind === "table");
    return o ? { page, o: tabloDuzelt(o) } : null;
  }

  function tabloKatmaniniYenile(pageId) {
    const page = pages().find((p) => p.id === pageId);
    const st = stackFor(pageId);
    if (page && st && st._layers) renderObjects(st._layers.objectsLayer, page, st);
    if (page) refreshNeighbour(page);
  }

  /** Dokunulan noktadaki tablo ve hücresi (en üstteki nesne tabloysa). */
  function tabloNoktada(e) {
    const stackEl = e.target && e.target.closest && e.target.closest(".page-stack");
    if (!stackEl || stackEl.classList.contains("static")) return null;
    const page = pages().find((p) => p.id === stackEl.dataset.pageId);
    if (!page) return null;
    const n = toPageCoords(e, stackEl, page);
    const v = noktadakiNesne(page, n);
    if (!v || v.nesne.kind !== "table") return null;
    const o = tabloDuzelt(v.nesne);
    const cx = o.rect.x + v.dx + o.rect.w / 2, cy = o.rect.y + o.rect.h / 2;
    const a = -(o.rotation || 0) * Math.PI / 180;
    const ux = n.x - cx, uy = n.y - cy;
    const lx = ux * Math.cos(a) - uy * Math.sin(a) + o.rect.w / 2;
    const ly = ux * Math.sin(a) + uy * Math.cos(a) + o.rect.h / 2;
    return { nesne: o, sayfa: v.sayfa, ...hucreBul(o, lx, ly) };
  }

  /** Tablonun hücresini yazmaya açar (klavye/Scribble). */
  function tabloYaz(id, pageId, r = 0, c = 0) {
    if (tabloYazi && tabloYazi.id !== id) tabloBitir(false);
    if (editingObjects) setEditing(false);
    const bulunan = tabloBul(id, pageId);
    if (!bulunan) return;
    const { o } = bulunan;
    r = Math.max(0, Math.min(satirSayisi(o) - 1, r));
    c = Math.max(0, Math.min(sutunSayisi(o) - 1, c));
    tabloYazi = { id, pageId, r, c };
    sonTabloHucresi.set(id, { r, c });
    if (selectedPageId !== pageId && stackFor(pageId)) { selectedPageId = pageId; renderTopbar(); }
    tabloKatmaniniYenile(pageId);
    hucreyeOdaklan(id, r, c);
  }

  function hucreyeOdaklan(id, r, c) {
    const hucre = stage.querySelector(`.placed.table.yaziyor[data-obj="${id}"] .tablo-hucre[data-r="${r}"][data-c="${c}"]`);
    if (!hucre) return;
    // Sahne ölçekli ve kaydırılamaz: odak sahneyi kaydırmasın.
    try { hucre.focus({ preventScroll: true }); } catch (_) { hucre.focus(); }
    const sec = window.getSelection && window.getSelection();
    if (sec) {
      const aralik = document.createRange();
      aralik.selectNodeContents(hucre);
      aralik.collapse(false);
      sec.removeAllRanges();
      sec.addRange(aralik);
    }
  }

  /** Yazmayı bitirir: hücreler kaydedilir, çizim katmanı dokunuşu yeniden alır. */
  function tabloBitir(yenile = true) {
    const y = tabloYazi;
    if (!y) return;
    tabloYazi = null;
    if (yaziAdimi === y.id) yaziAdimi = null;
    const aktif = document.activeElement;
    if (aktif && aktif.closest && aktif.closest(".tablo-hucre")) aktif.blur();
    const page = pages().find((p) => p.id === y.pageId);
    if (!page) return;
    store.updatePage(notebookId, page.id, () => {});   // hücreler yerinde değişti: kaydet
    touchPage(page);
    if (yenile) tabloKatmaniniYenile(page.id);
  }

  const hucreMetni = (hucre) => (hucre.innerText || "").replace(/\r/g, "").replace(/\n$/, "");

  function tabloHucreleriniBagla(el, izgara, object, owner) {
    const nesil = geriYuklemeNesli;
    const konum = (hucre) => ({ r: Number(hucre.dataset.r), c: Number(hucre.dataset.c) });
    izgara.addEventListener("focusin", (e) => {
      const hucre = e.target.closest && e.target.closest(".tablo-hucre");
      if (!hucre || !tabloYazi || tabloYazi.id !== object.id) return;
      const { r, c } = konum(hucre);
      tabloYazi.r = r; tabloYazi.c = c;
      sonTabloHucresi.set(object.id, { r, c });
    });
    izgara.addEventListener("input", (e) => {
      const hucre = e.target.closest && e.target.closest(".tablo-hucre");
      if (!hucre || nesil !== geriYuklemeNesli || !tabloYazi || tabloYazi.id !== object.id) return;
      // Oturumun ilk değişikliği tek geri-al adımı (metin daha değişmeden alınır).
      if (yaziAdimi !== object.id) { nesneAdimi(owner.id); yaziAdimi = object.id; }
      const { r, c } = konum(hucre);
      if (object.cells[r]) object.cells[r][c] = hucreMetni(hucre);
      // Metin hücreye sığmıyorsa satır uzar (tablo aşağı doğru büyür).
      const tasma = hucre.scrollHeight - hucre.clientHeight;
      if (tasma > 1 && satiriUzat(object, r, object.rowH[r] * object.rect.h + tasma)) {
        izgaraOlcule(izgara, object);
        placeItem(el, object, 0);
        syncAll(object, owner);
      }
      store.updatePage(notebookId, owner.id, () => {});
    });
    izgara.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.preventDefault(); tabloBitir(); return; }
      if (e.key !== "Tab") return;
      e.preventDefault();
      const hucre = e.target.closest && e.target.closest(".tablo-hucre");
      if (!hucre || !tabloYazi) return;
      const { r, c } = konum(hucre);
      const hedef = sonrakiHucre(object, r, c, e.shiftKey);
      if (hedef) { tabloYazi.r = hedef.r; tabloYazi.c = hedef.c; hucreyeOdaklan(object.id, hedef.r, hedef.c); return; }
      // Son hücrede Tab: alta yeni satır (Pages/Numbers gibi).
      if (!e.shiftKey) tabloYapisi(object.id, owner.id, (t) => { satirEkle(t, satirSayisi(t)); }, { r: r + 1, c: 0 });
    });
    izgara.addEventListener("focusout", () => {
      // Odak başka hücreye ya da tablo çubuğuna geçiyorsa yazma sürer.
      setTimeout(() => {
        if (!tabloYazi || tabloYazi.id !== object.id) return;
        const aktif = document.activeElement;
        if (aktif && aktif.closest && aktif.closest(".placed.table.yaziyor, .tablo-cubuk")) return;
        tabloBitir();
      }, 0);
    });
  }

  /**
   * Satır/sütun ekle-sil, başlık, renk, boyut: tek geri-al adımı. Yazılıyorsa odak `odak` hücresine
   * (verilmezse aynı hücreye) döner.
   */
  function tabloYapisi(id, pageId, degistir, odak = null) {
    const bulunan = tabloBul(id, pageId);
    if (!bulunan) return false;
    const adim = nesneAdimi(pageId);
    if (yaziAdimi === id) yaziAdimi = null;   // sonraki yazı kendi adımı olsun
    let sonuc;
    store.updatePage(notebookId, pageId, (p) => {
      const t = p.objects.find((x) => x.id === id);
      if (!t) return;
      const once = { ...tabloDuzelt(t).rect };
      sonuc = degistir(t);
      if (sonuc !== false) tabloyuSigdir(t, once, p.size);
    });
    if (sonuc === false) { adimiGeriCek(pageId, adim); return false; }
    const { o, page } = tabloBul(id, pageId);
    const sinirla = (k) => ({ r: Math.max(0, Math.min(satirSayisi(o) - 1, k.r)), c: Math.max(0, Math.min(sutunSayisi(o) - 1, k.c)) });
    const son = sonTabloHucresi.get(id);
    if (son) sonTabloHucresi.set(id, sinirla(odak || son));
    if (tabloYazi && tabloYazi.id === id) Object.assign(tabloYazi, sinirla(odak || tabloYazi));
    touchPage(page);
    tabloKatmaniniYenile(pageId);
    if (tabloYazi && tabloYazi.id === id) hucreyeOdaklan(id, tabloYazi.r, tabloYazi.c);
    return true;
  }

  /**
   * Satır/sütun eklenince sayfadan taşan tablo içeri çekilir (önceden sayfanın içindeyse; çift sayfaya
   * bilerek uzatılmış tabloya dokunulmaz). Sayfadan geniş olursa sütunlar oranlı daralır.
   */
  function tabloyuSigdir(t, once, size) {
    const r = { ...t.rect };
    if (r.w > once.w && once.x + once.w <= size.w + 0.5 && r.x + r.w > size.w) {
      if (r.w > size.w - 16) r.w = size.w - 16;
      r.x = Math.max(8, size.w - r.w - 8);
    }
    if (r.h > once.h && once.y + once.h <= size.h + 0.5 && r.y + r.h > size.h) r.y = Math.max(8, size.h - r.h - 8);
    t.rect = r;
  }

  /** Yazarken tablonun üstündeki küçük çubuk: satır/sütun ekle, Tablo menüsü, Bitti. */
  function tabloCubugu(object, owner, page) {
    const x = Math.min(Math.max(object.rect.x + object.rect.w / 2, 150), Math.max(page.size.w - 150, 150));
    const y = Math.max(object.rect.y - 10, 56);
    const btn = (ad, icon, fn) => h("button", { type: "button", onTap: (e) => { e.stopPropagation(); fn(); } }, svgIcon(icon, 16), ad);
    const sep = () => h("div", { class: "sep" });
    const hucre = () => tabloYazi || sonTabloHucresi.get(object.id) || { r: 0, c: 0 };
    const cubuk = h("div", { class: "object-menu tablo-cubuk", role: "toolbar", "aria-label": "Tablo", style: { left: x + "px", top: y + "px" } },
      btn("Satır", "plus", () => { const { r, c } = hucre(); tabloYapisi(object.id, owner.id, (t) => { satirEkle(t, r + 1); }, { r: r + 1, c }); }), sep(),
      btn("Sütun", "plus", () => { const { r, c } = hucre(); tabloYapisi(object.id, owner.id, (t) => { sutunEkle(t, c + 1); }, { r, c: c + 1 }); }), sep(),
      btn("Tablo", "table", () => { tabloBitir(); tabloMenusu(object.id, owner.id); }), sep(),
      btn("Bitti", "check", () => tabloBitir()));
    // Düğmeye basmak hücrenin odağını almasın (klavye kapanıp açılmasın).
    cubuk.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); });
    requestAnimationFrame(() => {
      const yari = cubuk.offsetWidth / 2;
      if (yari) cubuk.style.left = Math.min(Math.max(x, yari + 8), page.size.w - yari - 8) + "px";
      if (cubuk.offsetHeight) cubuk.style.top = Math.max(y, cubuk.offsetHeight + 8) + "px";
    });
    return cubuk;
  }

  const KENAR_RENKLERI = ["#8E99AB", "#172A45", "#1C1C1E", "#2F7CF6", "#34A853", "#E5484D"];
  const BASLIK_RENKLERI = ["#E8EEF7", "#FFF4CC", "#E3F4E6", "#FBE4EA", "#EDE7FB", "#FFFFFF"];

  /** Tablo menüsü: satır/sütun ekle-sil (son yazılan hücreye göre), başlık, renkler, yazı boyutu. */
  function tabloMenusu(id, pageId) {
    if (!tabloBul(id, pageId)) return;
    const govde = h("div");
    const uygula = (fn, odak) => { tabloYapisi(id, pageId, fn, odak); kur(); };
    const kur = () => {
      const bulunan = tabloBul(id, pageId);
      if (!bulunan) { closeModal(); return; }
      const t = bulunan.o;
      const sat = satirSayisi(t), sut = sutunSayisi(t);
      const hc = sonTabloHucresi.get(id) || { r: 0, c: 0 };
      const r = Math.min(hc.r, sat - 1), c = Math.min(hc.c, sut - 1);
      const dugme = (ad, fn, kapali = false, tehlike = false) => h("button", { class: "btn" + (tehlike ? " danger" : ""), type: "button", disabled: kapali, onTap: () => { if (!kapali) fn(); } }, ad);
      const renkler = (liste, simdiki, onPick, etiket) => h("div", { class: "tablo-renkler", role: "group", "aria-label": etiket },
        ...liste.map((renk) => h("button", { type: "button", class: "swatch" + (String(simdiki).toUpperCase() === renk ? " selected" : ""), style: { "--c": renk }, "aria-label": renk, onTap: () => onPick(renk) })),
        h("div", { class: "color-input" }, h("input", { type: "color", value: /^#[0-9a-f]{6}$/i.test(simdiki || "") ? simdiki : "#8e99ab", "aria-label": etiket + " (özel)", onChange: (e) => onPick(e.target.value.toUpperCase()) })));
      const baslikAnahtar = h("button", { class: "toggle pink" + (t.header ? " on" : ""), type: "button", role: "switch", "aria-checked": String(!!t.header), "aria-label": "Başlık satırı",
        onTap: () => uygula((x) => { x.header = !x.header; }) });
      const boyutDeger = h("span", { class: "value" }, (t.size || 16) + " px");
      govde.replaceChildren(
        h("div", { class: "tablo-bolum" }, `Satır (seçili: ${r + 1}. satır)`),
        h("div", { class: "tablo-dugmeler" },
          dugme("Üste ekle", () => uygula((x) => { satirEkle(x, r); }, { r: r + 1, c })),
          dugme("Alta ekle", () => uygula((x) => { satirEkle(x, r + 1); }, { r: r + 1, c })),
          dugme("Satırı sil", () => uygula((x) => satirSil(x, r), { r: Math.max(0, r - 1), c }), sat <= 1, true)),
        h("div", { class: "tablo-bolum" }, `Sütun (seçili: ${c + 1}. sütun)`),
        h("div", { class: "tablo-dugmeler" },
          dugme("Sola ekle", () => uygula((x) => { sutunEkle(x, c); }, { r, c: c + 1 })),
          dugme("Sağa ekle", () => uygula((x) => { sutunEkle(x, c + 1); }, { r, c: c + 1 })),
          dugme("Sütunu sil", () => uygula((x) => sutunSil(x, c), { r, c: Math.max(0, c - 1) }), sut <= 1, true)),
        h("div", { class: "panel-row" }, h("label", {}, "Başlık satırı"), h("div", { style: { flex: "1" } }), baslikAnahtar),
        h("div", { class: "tablo-bolum" }, "Kenarlık rengi"),
        renkler(KENAR_RENKLERI, t.border, (renk) => uygula((x) => { x.border = renk; }), "Kenarlık rengi"),
        h("div", { class: "tablo-bolum" }, "Başlık zemini"),
        renkler(BASLIK_RENKLERI, t.headerBg, (renk) => uygula((x) => { x.headerBg = renk; x.header = true; }), "Başlık zemini"),
        h("div", { class: "panel-row" }, h("label", {}, "Yazı boyutu"), h("input", { type: "range", min: "10", max: "40", step: "1", value: String(t.size || 16), "aria-label": "Yazı boyutu",
          onInput: (e) => { boyutDeger.textContent = e.target.value + " px"; },
          onChange: (e) => uygula((x) => {
            x.size = Number(e.target.value);
            const en = satirYuksekligi(x.size);
            for (let i = 0; i < satirSayisi(x); i++) satiriUzat(x, i, en);
          }) }), boyutDeger)
      );
    };
    kur();
    openModal(h("div", { class: "dialog tablo-dialog" },
      h("h3", {}, "Tablo"),
      govde,
      h("div", { class: "dialog-buttons" }, h("button", { class: "btn primary", type: "button", onTap: closeModal }, "Tamam"))
    ), { dark: true });
  }

  // Tablo yazılırken dışarı dokunuş yazmayı bitirir; fareyle tabloya tıklamak hücreyi açar
  // (parmak dokunuşu aşağıda, sesDokunusBit içinde).
  stage.addEventListener("pointerdown", (e) => {
    if (tabloYazi) {
      if (e.target.closest && e.target.closest(".placed.table.yaziyor, .tablo-cubuk")) return;
      tabloBitir();
    }
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    if (editingObjects || textSelectMode || okumaModu || flip.active || isFrosted() || tool.tool === "eraser" || tool.tool === "lasso") return;
    const tablo = tabloNoktada(e);
    if (!tablo) return;
    e.preventDefault();
    e.stopPropagation();
    tabloYaz(tablo.nesne.id, tablo.sayfa.id, tablo.r, tablo.c);
  }, true);

  /** Sesle yaz (ses.js): konuştukça yeni bir yazı kutusuna yazılıyor. */
  function sesleYaz() { ses.sesleYaz(); }

  function addText(todo = false) {
    const page = selectedPage();
    const object = { id: uid(), kind: "text", todo, text: todo ? "[ ] " : "", font: VARSAYILAN_YAZI_TIPI, size: 24, color: isInking() ? tool.color : "#1C1C1E", rect: centeredRect(page, 260, todo ? 140 : 90), rotation: 0, z: maxZ(page) + 1 };
    nesneAdimi(page.id);
    store.updatePage(notebookId, page.id, (p) => { p.objects.push(object); });
    selectedObjectId = object.id;
    editingTextId = object.id;
    setEditing(true);
  }

  function textStyleMenu(object, page) {
    const apply = (change) => {
      nesneAdimi(page.id);
      store.updatePage(notebookId, page.id, (p) => { const o = p.objects.find((x) => x.id === object.id); if (o) Object.assign(o, change); });
      Object.assign(object, change);
      touchPage(page);
      renderStage();
      setEditing(true);
      selectedObjectId = object.id;
      renderStage();
    };
    const fonts = h("div", { class: "fav-grid" });
    for (const [family, name] of TEXT_FONTS) {
      fonts.append(h("button", { class: "fav-cell" + (object.font === family ? " selected" : ""), type: "button", style: { fontFamily: family, fontSize: "20px" }, onTap: () => apply({ font: family }) }, name));
    }
    const sizeValue = h("span", { class: "value" }, (object.size || 24) + " px");
    openModal(h("div", { class: "dialog" },
      h("h3", {}, "Yazı tipi"),
      h("div", { class: "note" }, "Yazıyı Apple Pencil ile kutuya yazarsan iPad (Scribble) onu metne çevirir."),
      fonts,
      h("div", { class: "panel-row" }, h("label", {}, "Boyut"), h("input", { type: "range", min: "12", max: "72", step: "2", value: String(object.size || 24), "aria-label": "Yazı boyutu",
        onInput: (e) => { sizeValue.textContent = e.target.value + " px"; }, onChange: (e) => apply({ size: Number(e.target.value) }) }), sizeValue),
      h("div", { class: "panel-row" }, h("label", {}, "Renk"), h("div", { class: "color-input" }, h("input", { type: "color", value: /^#[0-9a-f]{6}$/i.test(object.color || "") ? object.color : "#1c1c1e", "aria-label": "Yazı rengi", onChange: (e) => apply({ color: e.target.value.toUpperCase() }) }))),
      h("div", { class: "dialog-buttons" }, h("button", { class: "btn primary", type: "button", onTap: closeModal }, "Tamam"))
    ), { dark: true });
  }

  /** Panodaki çizgileri/nesneleri seçili sayfanın ortasına yapıştırır. */
  /** konum: { page, x, y } verilirse kopya o noktaya ortalanır (basılı tutup Yapıştır). */
  function pasteClipboard(konum = null) {
    // Kalem kutusundaki Yapıştır düğmesi (onTap) olay nesnesini veriyor: konum sanılıp yapıştırma sessizce düşüyordu.
    if (konum && !konum.page) konum = null;
    const page = konum ? konum.page : selectedPage();
    if (clipboard.strokes.length) {
      const ink = inks.get(page.id);
      if (!ink) return;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const s of clipboard.strokes) for (const p of s.points) { minX = Math.min(minX, p[0]); minY = Math.min(minY, p[1]); maxX = Math.max(maxX, p[0]); maxY = Math.max(maxY, p[1]); }
      const dx = (konum ? konum.x : page.size.w / 2) - (minX + maxX) / 2;
      const dy = (konum ? konum.y : page.size.h / 2) - (minY + maxY) / 2;
      // Basınç ve (kurşunda) eğim olduğu gibi kalır: yalnız x, y kayar.
      const copies = clipboard.strokes.map((s) => ({ ...s, id: uid(), points: s.points.map((q) => { const r = q.slice(); r[0] = Math.round((q[0] + dx) * 10) / 10; r[1] = Math.round((q[1] + dy) * 10) / 10; return r; }) }));
      // Mürekkeple kopyalanan bağlantılar aynı kaydırmayla (aynı Geri Al adımında) gelir.
      const baglar = clipboard.objects.filter((o) => o.kind === "link");
      cizgileriKoy(page, copies, () => { if (baglar.length) baglantilariEkle(page, baglar, dx, dy); });
    } else if (clipboard.objects.length) {
      const copies = clipboard.objects.map((o) => {
        const c = structuredClone(o); c.id = uid(); delete c.grup; delete c.kilitli; delete c.daktilo;
        c.rect = konum ? { x: konum.x - o.rect.w / 2, y: konum.y - o.rect.h / 2, w: o.rect.w, h: o.rect.h } : centeredRect(page, o.rect.w, o.rect.h);
        c.z = maxZ(page) + 1; return c;
      });
      nesneAdimi(page.id);
      store.updatePage(notebookId, page.id, (p) => { p.objects.push(...copies); });
      touchPage(page);
      selectedObjectId = copies[copies.length - 1].id;
      setEditing(true);
    }
  }

  /**
   * Hazır çizgileri sayfaya koyar ve kement seçimi yapar (Yapıştır, sembol kitaplığı, imza):
   * tek Geri Al adımı, kalem kutusunda Seçim aracı, seçim çubuğu açık.
   */
  function cizgileriKoy(page, copies, sonra = null) {
    const ink = inks.get(page.id);
    if (!ink || !copies.length) return false;
    if (editingObjects) setEditing(false);
    const ink2 = inks.get(page.id) || ink;   // setEditing sahneyi yeniden kurar
    ink2.pushHistory();
    page.strokes.push(...copies);
    ink2.selection = { ids: new Set(copies.map((c) => c.id)) };
    ink2.redraw();
    ink2.commit();
    if (sonra) sonra();
    activeInk = ink2;
    tool.tool = "lasso";
    renderBench();
    applyModes();
    const st = stackFor(page.id);
    if (st) renderSelection(st, page, ink2.selectionBounds());
    return true;
  }

  /** Görünen yerin ortası (dikey kaydırmada sayfanın ortası ekran dışında olabilir). */
  function koymaMerkezi(page) {
    const gor = kaydirmaModu() ? gorunenAralik(page.id) : null;
    return { x: page.size.w / 2, y: gor ? (gor.ust + gor.alt) / 2 : page.size.h / 2 };
  }

  /** Sembol kitaplığından (2.12): şekil aracının rengi ve kalınlığıyla, seçili gelir. */
  function sembolEkle(id) {
    const sm = sembolBul(id);
    const page = selectedPage();
    if (!sm || !page) return;
    closePopover();
    const genislik = tool.width > 10 ? 3 : tool.width;
    const kutu = sembolKutusu(sm, koymaMerkezi(page), sm.id === "baglayici" ? 60 : 150);
    cizgileriKoy(page, sembolCizgileri(sm, kutu, { color: tool.color || "#1C1C1E", width: genislik, alpha: tool.tool === "highlighter" ? 1 : tool.alpha }, uid));
  }

  /** Kayıtlı imza (4.9): ayarlarda vektör olarak duruyor; sayfaya 200 nokta enle, seçili gelir. */
  function imzaAc() {
    closePopover();
    import("./imza.js").then((m) => m.imzaPenceresi({
      imzalar: () => (Array.isArray(store.settings.imzalar) ? store.settings.imzalar : []),
      kaydet: (liste) => store.setSetting("imzalar", liste),
      koy: (imza) => {
        const page = selectedPage();
        if (!page) return;
        const m2 = koymaMerkezi(page);
        const en = Math.min(200, page.size.w * 0.4), boy = en * imza.h / imza.w;
        cizgileriKoy(page, imzaCizgileri(imza, { x: m2.x - en / 2, y: m2.y - boy / 2, w: en, h: boy }, uid));
      }
    }));
  }

  function addPlainPostIt(tint, style = "plain") {
    const page = selectedPage();
    const object = { id: uid(), kind: "postit", tint, style, rect: centeredRect(page, 200, 170), rotation: Math.round((Math.random() * 6 - 3) * 10) / 10, z: maxZ(page) + 1 };
    nesneAdimi(page.id);
    store.updatePage(notebookId, page.id, (p) => { p.objects.push(object); });
    touchPage(page);
    selectedObjectId = object.id;
    setEditing(true);
  }

  function addTape(tint, pattern) {
    const page = selectedPage();
    const object = { id: uid(), kind: "tape", tint, pattern, assetName: "", rect: centeredRect(page, 220, 34), rotation: Math.round((Math.random() * 16 - 8) * 10) / 10, z: maxZ(page) + 1 };
    nesneAdimi(page.id);
    store.updatePage(notebookId, page.id, (p) => { p.objects.push(object); });
    touchPage(page);
    selectedObjectId = object.id;
    setEditing(true);
  }

  function addEmojiSticker(emoji) {
    store.noteSticker(emoji);
    const page = selectedPage();
    const object = { id: uid(), kind: "text", text: emoji, font: "-apple-system, 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif", size: 64, color: "#000000", rect: centeredRect(page, 96, 96), rotation: Math.round((Math.random() * 20 - 10) * 10) / 10, z: maxZ(page) + 1 };
    nesneAdimi(page.id);
    store.updatePage(notebookId, page.id, (p) => { p.objects.push(object); });
    touchPage(page);
    selectedObjectId = object.id;
    setEditing(true);
  }

  function addFrostedPostIt(tint) {
    const page = selectedPage();
    const cover = { id: uid(), style: "postit", rect: centeredRect(page, 220, 150), rotation: 0, tint, tintOpacity: 0.55, blur: store.settings.frosted.blur, revealOnTap: true };
    nesneAdimi(page.id);
    store.updatePage(notebookId, page.id, (p) => { p.covers.push(cover); });
    selectedObjectId = cover.id;
    setEditing(true);
  }

  // ---------- örtüler (buzlu şerit / buzlu post-it) ----------

  function renderCovers(layer, page, stack) {
    layer.replaceChildren();
    layer.classList.toggle("capture", isFrosted() && !editingObjects);
    for (const cover of page.covers) {
      const el = h("div", { class: `cover-mark ${ortuSinifi(cover)}` + (cover.id === selectedObjectId && editingObjects ? " selected" : "") + (layer.classList.contains("static") ? " static" : ""),
        style: { "--tint": cover.tint, "--tint-opacity": String(cover.tintOpacity), "--blur": cover.blur + "px" },
        role: "button", "aria-label": "Cevap gizli, açmak için dokun" });
      // Desenli ezber bandı opak washi bant: altındaki sayfanın bulanık kesitine gerek yok.
      if (desenliMi(cover)) el.append(h("div", { class: "bant-govde" }));
      else el.append(frostInner(cover, page), h("div", { class: "frost-tint" }));
      el._coverId = cover.id;
      placeItem(el, cover);
      if (editingObjects) {
        makeTransformable(el, cover, stack, page, (rect, rotation) => {
          store.updatePage(notebookId, page.id, (p) => { const c = p.covers.find((x) => x.id === cover.id); if (c) { c.rect = rect; c.rotation = rotation; } });
          placeItem(el, cover);
          const inner = el.querySelector(".frost-inner");
          if (inner) inner.replaceWith(frostInner(cover, page));
        }, () => { selectedObjectId = cover.id; renderCovers(layer, page, stack); renderObjects(stack._layers.objectsLayer, page, stack); renderBanner(); },
        null, () => nesneAdimi(page.id));
        if (cover.id === selectedObjectId) {
          addHandles(el);
          layer.append(objectMenu(cover, page, {
            rotate: () => { nesneAdimi(page.id); store.updatePage(notebookId, page.id, (p) => { const c = p.covers.find((x) => x.id === cover.id); if (c) c.rotation = (c.rotation + 90) % 360; }); },
            duplicate: () => { nesneAdimi(page.id); store.updatePage(notebookId, page.id, (p) => { const c = p.covers.find((x) => x.id === cover.id); if (!c) return; const copy = structuredClone(c); copy.id = uid(); copy.rect = { ...c.rect, x: c.rect.x + 24, y: c.rect.y + 24 }; p.covers.push(copy); selectedObjectId = copy.id; }); },
            front: () => { nesneAdimi(page.id); store.updatePage(notebookId, page.id, (p) => { const i = p.covers.findIndex((x) => x.id === cover.id); if (i >= 0) p.covers.push(p.covers.splice(i, 1)[0]); }); },
            remove: () => { nesneAdimi(page.id); store.updatePage(notebookId, page.id, (p) => { p.covers = p.covers.filter((x) => x.id !== cover.id); }); selectedObjectId = null; }
          }, () => { renderCovers(layer, page, stack); renderBanner(); }));
        }
      } else {
        pressable(el, {
          onTap: () => {
            if (!cover.revealOnTap) return;
            el.classList.toggle("revealed");
            el.setAttribute("aria-label", el.classList.contains("revealed") ? "Cevap açık" : "Cevap gizli, açmak için dokun");
          },
          onLong: () => coverMenu(cover, page)
        });
        el.addEventListener("pointerdown", (e) => e.stopPropagation());
      }
      layer.append(el);
    }
    if (page.covers.some((c) => !desenliMi(c))) refreshFrost(stack, page);
    if (!editingObjects) attachBandGesture(layer, page, stack);
    else layer.addEventListener("pointerdown", (e) => { if (e.target === layer) { selectedObjectId = null; renderCovers(layer, page, stack); renderObjects(stack._layers.objectsLayer, page, stack); renderBanner(); } });
  }

  /** Örtünün altındaki bulanık sayfa kesiti: sayfa görseli örtünün içine ters kaydırılıp ters döndürülür. */
  function frostInner(cover, page) {
    const inner = h("div", { class: "frost-inner" });
    inner.style.width = page.size.w + "px";
    inner.style.height = page.size.h + "px";
    inner.style.left = -cover.rect.x + "px";
    inner.style.top = -cover.rect.y + "px";
    inner.style.transformOrigin = `${cover.rect.x + cover.rect.w / 2}px ${cover.rect.y + cover.rect.h / 2}px`;
    inner.style.transform = `rotate(${-(cover.rotation || 0)}deg)`;
    const cached = snapshots.get(page.id);
    if (cached && cached.url) inner.style.backgroundImage = `url("${cached.url}")`;
    else inner.style.backgroundColor = PAPER_COLOR;
    return inner;
  }

  /** Uzun basınca: örtüyü sil ya da düzenleme kipine geç. */
  function coverMenu(cover, page) {
    const desenli = desenliMi(cover);
    actionSheet(desenli ? "Ezber bandı" : cover.style === "band" ? "Buzlu şerit" : "Buzlu post-it", [
      desenli ? null : { title: "Bulanıklığı Ayarla", onSelect: () => coverBlurDialog(cover, page) },
      cover.style === "band" ? { title: "Stili Değiştir", onSelect: () => ortuStiliMenusu(cover, page) } : null,
      desenli ? { title: "Rengi Değiştir", onSelect: () => ortuRengiMenusu(cover, page) } : null,
      { title: "Taşı / Düzenle", onSelect: () => { selectedObjectId = cover.id; setEditing(true); } },
      { title: "Sil", destructive: true, onSelect: () => {
        nesneAdimi(page.id);
        store.updatePage(notebookId, page.id, (p) => { p.covers = p.covers.filter((c) => c.id !== cover.id); });
        renderStage();
      } }
    ]);
  }

  /** Şeridin stili: buzlu ya da desenli ezber bandı (aynı yer, aynı boy; tek geri-al adımı). */
  function ortuStiliMenusu(cover, page) {
    const simdiki = desenliMi(cover) ? cover.desen : "buzlu";
    actionSheet("Stil", EZBER_STILLERI.map(([k, ad]) => ({ title: (k === simdiki ? "✓ " : "") + ad, onSelect: () => {
      if (k === simdiki) return;
      nesneAdimi(page.id);
      store.updatePage(notebookId, page.id, (p) => {
        const c = p.covers.find((x) => x.id === cover.id);
        if (!c) return;
        if (k === "buzlu") { delete c.desen; c.tint = "#E9EDF3"; c.tintOpacity = 0.45; if (c.blur == null) c.blur = store.settings.frosted.blur; }
        else { if (!desenliMi(c)) { c.tint = store.settings.frosted.bantRengi || BANT_RENKLERI[0]; c.tintOpacity = 1; } c.desen = k; }
      });
      renderStage();
    } })));
  }

  /** Desenli bandın rengi: hazır bant renkleri. */
  function ortuRengiMenusu(cover, page) {
    actionSheet("Bant rengi", BANT_RENKLERI.map((c) => ({ title: ((cover.tint || "").toUpperCase() === c.toUpperCase() ? "✓ " : "") + colorName(c), onSelect: () => {
      nesneAdimi(page.id);
      store.updatePage(notebookId, page.id, (p) => { const x = p.covers.find((o) => o.id === cover.id); if (x) x.tint = c; });
      renderStage();
    } })));
  }

  /** Tek bir örtünün bulanıklığı ve renk yoğunluğu; canlı olarak uygulanır. */
  function coverBlurDialog(cover, page) {
    // Pencere açıkken kaydırıcıyla yapılanlar tek geri-al adımı (değer değişmeden, ilk oynatışta alınır).
    let adimAlindi = false;
    const adimAl = () => { if (!adimAlindi) { nesneAdimi(page.id); adimAlindi = true; } };
    const apply = () => {
      store.updatePage(notebookId, page.id, (p) => { const c = p.covers.find((x) => x.id === cover.id); if (c) { c.blur = cover.blur; c.tintOpacity = cover.tintOpacity; } });
      for (const el of stage.querySelectorAll(".cover-mark")) {
        if (el._coverId === cover.id) { el.style.setProperty("--blur", cover.blur + "px"); el.style.setProperty("--tint-opacity", String(cover.tintOpacity)); }
      }
    };
    const blurValue = h("span", { class: "value" }, cover.blur + " px");
    const tintValue = h("span", { class: "value" }, Math.round(cover.tintOpacity * 100) + "%");
    openModal(h("div", { class: "dialog" },
      h("h3", {}, "Bulanıklık"),
      h("div", { class: "panel-row" }, h("label", {}, "Bulanıklık"), h("input", { type: "range", min: "0", max: "30", step: "1", value: String(cover.blur), "aria-label": "Bulanıklık",
        onInput: (e) => { adimAl(); cover.blur = Number(e.target.value); blurValue.textContent = cover.blur + " px"; apply(); } }), blurValue),
      h("div", { class: "panel-row" }, h("label", {}, "Renk yoğunluğu"), h("input", { type: "range", min: "0", max: "100", step: "5", value: String(Math.round(cover.tintOpacity * 100)), "aria-label": "Renk yoğunluğu",
        onInput: (e) => { adimAl(); cover.tintOpacity = Number(e.target.value) / 100; tintValue.textContent = e.target.value + "%"; apply(); } }), tintValue),
      h("div", { class: "note" }, "0 px bulanıklık: altı tamamen görünür; renk yoğunluğu %100: altı hiç görünmez."),
      h("div", { class: "dialog-buttons" }, h("button", { class: "btn primary", type: "button", onTap: closeModal }, "Tamam"))
    ), { dark: true });
  }

  function attachBandGesture(layer, sayfa, yigin) {
    // renderCovers her çizimde buraya geliyor: dinleyiciler katmana bir kez bağlanıyor, sayfa ve yığın
    // her seferinde güncelleniyor. (Eskiden her çizimde yeni dinleyici ekleniyordu: ikinci şerit iki,
    // üçüncüsü dört kez kaydediliyordu.)
    layer._bant = { page: sayfa, stack: yigin };
    if (layer._bantBagli) return;
    layer._bantBagli = true;
    let session = null;
    const settings = () => store.settings.frosted;
    const bandFor = (a, b) => {
      const dx = b.x - a.x, dy = b.y - a.y;
      const length = Math.hypot(dx, dy);
      if (length < 8) return null;
      const t = settings().thickness;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const band = { id: uid(), style: "band", rect: { x: mid.x - (length + t) / 2, y: mid.y - t / 2, w: length + t, h: t }, rotation: Math.atan2(dy, dx) * 180 / Math.PI, tint: "#E9EDF3", tintOpacity: 0.45, blur: settings().blur, revealOnTap: settings().revealOnTap };
      // Desenli ezber bandı (Kalem > Buzlu > Stil): opak washi bant, seçilen bant renginde.
      const desen = settings().desen;
      if (desen && desen !== "buzlu" && EZBER_STILLERI.some(([k]) => k === desen)) Object.assign(band, { desen, tint: settings().bantRengi || BANT_RENKLERI[0], tintOpacity: 1 });
      return band;
    };
    layer.addEventListener("pointerdown", (e) => {
      if (!isFrosted() || editingObjects || e.target !== layer) return;
      if (e.pointerType === "touch" && store.settings.pencilOnly) return;
      const { page, stack } = layer._bant;
      e.preventDefault();
      try { layer.setPointerCapture(e.pointerId); } catch (_) { /* sentetik olay */ }
      session = { pointerId: e.pointerId, start: toPageCoords(e, stack, page) };
      const ornek = bandFor({ x: 0, y: 0 }, { x: 100, y: 0 });
      liveBand = desenliMi(ornek)
        ? h("div", { class: "live-band washi desen-" + ornek.desen, style: { "--tint": ornek.tint } }, h("div", { class: "bant-govde" }))
        : h("div", { class: "live-band" });
      layer.append(liveBand);
    });
    layer.addEventListener("pointermove", (e) => {
      if (!session || e.pointerId !== session.pointerId) return;
      const { page, stack } = layer._bant;
      const band = bandFor(session.start, toPageCoords(e, stack, page));
      if (band && liveBand) placeItem(liveBand, band);
    });
    const end = (e) => {
      if (!session || e.pointerId !== session.pointerId) return;
      const { page, stack } = layer._bant;
      const band = bandFor(session.start, toPageCoords(e, stack, page));
      session = null;
      if (liveBand) { liveBand.remove(); liveBand = null; }
      if (band) {
        nesneAdimi(page.id);
        store.updatePage(notebookId, page.id, (p) => { p.covers.push(band); });
        renderCovers(layer, page, stack);
      }
    };
    layer.addEventListener("pointerup", end);
    layer.addEventListener("pointercancel", end);
  }

  // ---------- tezgah ----------

  function penMatches(pen) {
    return pen.tool === tool.tool && pen.color.toUpperCase() === (tool.color || "").toUpperCase() && Math.abs(pen.width - tool.width) < 0.01
      && Math.abs((pen.alpha == null ? 1 : pen.alpha) - (tool.alpha == null ? 1 : tool.alpha)) < 0.01
      && (pen.tool !== "desen" || (pen.desen || "kalp") === (tool.desen || "kalp"))
      && cizgiTuruOf(pen) === cizgiTuruOf(tool);
  }

  /** Kesik/noktalı yalnız destekleyen uçlarda sayılır; ötekiler (fırça, desen) hep düz. */
  function cizgiTuruOf(t) {
    return t.cizgiTuru && t.cizgiTuru !== "duz" && CIZGILI_UCLAR.has(t.tool) ? t.cizgiTuru : "duz";
  }

  const YAZAN_UCLAR = new Set(["pen", "pencil", "fineliner", "dolma", "kaligrafi", "firca", "sulu", "yagli", "sim", "desen"]);
  function isInking() {
    return YAZAN_UCLAR.has(tool.tool) || tool.tool === "highlighter";
  }

  function usesColor() {
    return isInking() || tool.tool === "shape";
  }

  /** Kalem düğmesinin yandığı uçlar: yazan uçlar + buzlu kalem (Uç Tipi'nde "Buzlu"). */
  function isPenTool() {
    return YAZAN_UCLAR.has(tool.tool) || tool.tool === "frosted";
  }

  function groupOf(name) {
    return name === "highlighter" ? "highlighter" : "pen";
  }

  /** Araç seçimi: kalem/fosforlu grupları kendi kalınlık ve rengini hatırlar. */
  function selectTool(name) {
    if (isInking()) toolMemory[groupOf(tool.tool)] = { ...tool };
    if (name === "pen" || name === "highlighter") {
      const saved = toolMemory[groupOf(name)];
      if (saved) tool = { ...saved };
      else tool = { tool: name, color: tool.color, width: name === "highlighter" ? 14 : (tool.width > 10 ? 3 : tool.width), alpha: 1 };
      if (name === "pen" && tool.tool === "highlighter") tool.tool = "pen";
      lastPen = { ...tool };
    } else if (name === "shape") {
      tool.tool = "shape";
      tool.shape = tool.shape || "line";
      if (tool.width > 10) tool.width = 3;
    } else {
      tool.tool = name;
    }
    if (name !== "lasso") clearSelections();
    if (editingObjects && name !== "image") setEditing(false);
    renderBench();
    renderTopbar();
    applyModes();
  }

  // ---------- kalem kutusu (A yönü, 19 Kas) ----------
  //
  // Apple Notlar'daki gibi yüzen kapsül: solda gerçek uç şekilli kalemler (kalem,
  // fosforlu, kurşun, silgi, kement, cetvel), ince ayraç, favori renkler ve "+",
  // sağda ince simgelerle fotoğraf, metin ve ses, çıkartmalar, yapıştır, gizle.
  // Seçili kalem yukarı kalkar; seçiliye tekrar dokununca ayar paneli açılır.
  let sonKalemUcu = "pen";        // kalem çubuğunun hatırladığı uç (jel, fineliner, dolma, fırça, desen, buzlu)
  let oncekiCubuklar = new Set(); // kalkma geçişi için bir önceki çizimde seçili çubuklar (cetvel+kalem gibi iki tane olabilir)
  let kutuGenisligi = "";          // "", "dar" ya da "cok-dar": değişince kutu yeniden kuruluyor

  /** Kutunun sığacağı genişlik sınıfı: yan yana bölmede renkler ve ikincil simgeler toplanıyor. */
  function kutuSinifi() {
    const en = bench.clientWidth || screen.clientWidth || window.innerWidth;
    return en < 300 ? "en-dar" : en < 440 ? "cok-dar" : en < 640 ? "dar" : "";
  }

  /** Kalem grubundan bir uç: silgi/kement/fosforludaysak önce kalem grubunun hafızasına dönülür. */
  function kalemUcuSec(uc) {
    if (!isPenTool()) selectTool("pen");
    if (tool.tool !== uc) panelCtx.setTool({ tool: uc });
  }

  /** Favori kalem noktası: dokun → o kalem; seçiliye dokun → ayarlar; uzun bas → çıkar, taşı, adlandır. */
  function favoriNoktasi(pen) {
    const s = store.settings;
    const secili = penMatches(pen);
    const el = h("button", { class: "kk-renk kk-favori uc-" + pen.tool + (secili ? " secili" : ""), type: "button", style: { "--c": pen.color, "--k": String(Math.max(5, Math.min(22, 4 + pen.width * (pen.tool === "highlighter" ? 0.9 : 2.1)))) + "px" },
      "aria-label": `${pen.name}${secili ? ", seçili; tekrar dokun: ayarlar" : ""}; uzun bas: favoriden çıkar, taşı`, "aria-pressed": String(secili) },
      // Aynı renkte iki favori varsa kalınlık izi ayırt ettirir; yoksa düz renk.
      s.pens.some((o) => o.id !== pen.id && o.color.toUpperCase() === pen.color.toUpperCase()) ? h("span", { class: "kk-favori-iz" }) : null);
    pressable(el, { onTap: () => { if (secili) openPenPanel(); else panelCtx.applyPen(pen); }, onLong: () => favoriMenusu(pen, el) });
    el.addEventListener("contextmenu", (e) => { e.preventDefault(); });
    return el;
  }

  function renderBench() {
    const s = store.settings;
    const collapsed = !!s.benchCollapsed;
    if (collapsed) {
      // Kutu tamamen gizli: yalnızca geri getiren küçük tutamak kalır.
      const peek = h("button", { class: "bench-peek", type: "button", "aria-label": "Kalem kutusunu göster",
        onTap: () => { store.setSetting("benchCollapsed", false); renderBench(); } }, svgIcon("up", 22));
      // Kutu gizliyken de favori kalemler tek dokunuşla (eski favori çubuğu gibi); dar bölmede yalnız tutamak.
      const darGizli = (bench.clientWidth || screen.clientWidth || window.innerWidth) < 440;
      bench.replaceChildren(darGizli ? peek : h("div", { class: "kk-gizli" }, h("div", { class: "kk-renkler", role: "group", "aria-label": "Favori kalemler" }, ...s.pens.map(favoriNoktasi)), peek));
      oncekiCubuklar = new Set();
      renderTopbar();
      fit();
      setTimeout(fit, 80);
      return;
    }
    if ((YAZAN_UCLAR.has(tool.tool) && tool.tool !== "pencil") || tool.tool === "frosted") sonKalemUcu = tool.tool;
    const kalemSecili = isPenTool() && tool.tool !== "pencil";
    const hafiza = toolMemory.pen && toolMemory.pen.tool !== "pencil" ? toolMemory.pen : null;
    const kalemRengi = kalemSecili ? tool.color : (hafiza ? hafiza.color : (lastPen && lastPen.tool !== "highlighter" ? lastPen.color : "#172A45"));
    const fosforluRengi = tool.tool === "highlighter" ? tool.color : ((toolMemory.highlighter && toolMemory.highlighter.color) || "#F6D74A");
    const secimHedefi = (e) => (e && e.currentTarget) || bench.querySelector(".kk-kalem.secim-dugme");
    const cubuklar = [
      { tur: "kalem", cizim: CUBUK_TURU[kalemSecili ? tool.tool : sonKalemUcu], ad: "Kalem", secili: kalemSecili, renk: kalemRengi,
        onTap: () => { if (kalemSecili) openPenPanel(); else kalemUcuSec(sonKalemUcu); } },
      { tur: "fosforlu", ad: "Fosforlu kalem", secili: tool.tool === "highlighter", renk: fosforluRengi,
        onTap: () => { if (tool.tool === "highlighter") openPenPanel(); else selectTool("highlighter"); } },
      { tur: "kursun", ad: "Kurşun kalem", secili: tool.tool === "pencil", renk: tool.tool === "pencil" ? tool.color : "#3A3D44",
        onTap: () => { if (tool.tool === "pencil") openPenPanel(); else kalemUcuSec("pencil"); } },
      { tur: "silgi", ad: "Silgi", secili: tool.tool === "eraser",
        onTap: () => { if (tool.tool === "eraser") openEraserPanel(); else selectTool("eraser"); } },
      { tur: "kement", ad: "Seçim (kement); tekrar dokun: fotoğraf ve nesneleri düzenle", secili: tool.tool === "lasso" || editingObjects, ek: "secim-dugme",
        onTap: (e) => {
          if (tool.tool !== "lasso" && editingObjects) { secimMenusu(secimHedefi(e)); return; }
          if (tool.tool !== "lasso") { selectTool("lasso"); return; }
          if (activeInk && activeInk.selectionBounds()) { const stack = stage.querySelector(".page-stack:not(.static)"); openSelectionPanel(activeInk, stack, pages().find((p) => inks.get(p.id) === activeInk)); return; }
          mountPanel(kementPanel({ store, close: () => closePopover(), nesneDuzenle: { acik: () => editingObjects, degistir: () => { closePopover(); setEditing(!editingObjects); } } }), "kement");
        } },
      // Lazer işaretçi: sunum/anlatım; iz ya da nokta sayfaya yazılmaz. Tekrar dokun: kip ve renk.
      { tur: "lazer", ad: "Lazer işaretçi", secili: tool.tool === "lazer", renk: (s.lazer && s.lazer.renk) || "#FF3B30",
        onTap: () => { if (tool.tool === "lazer") openLazerPanel(); else selectTool("lazer"); } },
      { tur: "cetvel", ad: "Şekiller ve cetvel", secili: tool.tool === "shape" || !!ruler,
        onTap: () => { if (tool.tool !== "shape" && !ruler) selectTool("shape"); openShapesPanel(); } }
    ];
    kutuGenisligi = kutuSinifi();
    const dar = kutuGenisligi !== "";
    const enDar = kutuGenisligi === "en-dar";
    const cokDar = kutuGenisligi === "cok-dar" || enDar;
    // Çok dar bölmede yalnız kalem, silgi, kement ve seçili çubuk kutuda; en darda yalnız seçili
    // çubuk (renkler de) kalıyor. Ötekiler "···" menüsünde.
    const ANA = new Set(["kalem", "silgi", "kement"]);
    const enDarCubuk = cubuklar.filter((c) => c.secili).slice(0, 1);
    const kutudaki = enDar ? (enDarCubuk.length ? enDarCubuk : cubuklar.slice(0, 1)) : cokDar ? cubuklar.filter((c) => ANA.has(c.tur) || c.secili) : cubuklar;
    const menudeki = cubuklar.filter((c) => !kutudaki.includes(c));
    const seciliCubuklar = new Set(cubuklar.filter((c) => c.secili).map((c) => c.tur));
    const gecis = [];
    const kalemler = h("div", { class: "kk-kalemler" }, ...kutudaki.map((c) => {
      const el = h("button", { class: "kk-kalem tur-" + c.tur + (c.ek ? " " + c.ek : ""), type: "button",
        "aria-label": c.secili && c.tur !== "kement" ? c.ad + ", seçili; tekrar dokun: ayarlar" : c.ad, "aria-pressed": String(c.secili), onTap: c.onTap },
        kalemCubugu(c.cizim || c.tur, c.renk));
      // Yeni seçilen kalem eski yerinden kalksın, bırakılan insin (kutu her çizimde yeniden kuruluyor).
      const yeni = c.secili && !oncekiCubuklar.has(c.tur);
      const birakilan = !c.secili && oncekiCubuklar.has(c.tur);
      if (c.secili && !yeni) el.classList.add("secili");
      if (birakilan) el.classList.add("secili");
      if (yeni || birakilan) gecis.push([el, c.secili]);
      return el;
    }));
    oncekiCubuklar = seciliCubuklar;

    const secRenk = usesColor() ? (tool.color || "").toUpperCase() : null;
    // Favori kalemler (19 Kas'ta renk noktasına dönmüştü, 23 Kas: "favoriler yeri değişmiş, çıkarma yok"):
    // dokun → o kalem (uç + renk + kalınlık); seçiliye tekrar dokun → ayarlar; uzun bas → çıkar, taşı, adlandır.
    const favori = favoriNoktasi;
    const arti = (etiket) => h("button", { class: "kk-arti", type: "button", "aria-label": etiket, onTap: (e) => {
      const benim = panelCtx.favoriKalem();
      popoverMenu((e && e.currentTarget) || bench.querySelector(".kk-arti"), [
        usesColor() && !benim ? { title: "Bu kalemi favorilere ekle", icon: "star", onSelect: addCurrentToFavorites } : null,
        benim ? { title: "Bu kalemi favoriden çıkar", icon: "star", destructive: true, disabled: s.pens.length <= 1, onSelect: () => favoridenCikar(benim) } : null,
        { title: "Renkler", icon: "palette", onSelect: () => openColorPanel() },
        { title: "Favorileri düzenle", icon: "drag", onSelect: openFavoritesPanel }
      ]);
    } }, svgIcon("plus", 16));
    const simdiki = () => h("button", { class: "kk-renk simdiki" + (secRenk ? " secili" : ""), type: "button", style: { "--c": secRenk || "#1C1C1E" }, "aria-label": "Şu anki renk; dokun: renkler", onTap: () => openColorPanel() });
    const favoriSecili = s.pens.some((p) => penMatches(p));
    const renkler = dar
      // Dar bölmede şerit sığmıyor: seçili renk tek düğme, dokununca renk paneli.
      ? h("div", { class: "kk-renkler", role: "group", "aria-label": "Renk" },
        secRenk ? simdiki() : null,
        cokDar && secRenk ? null : arti("Favoriler ve renkler"))
      : h("div", { class: "kk-renkler", role: "group", "aria-label": "Favori kalemler" },
        ...s.pens.map(favori),
        secRenk && !favoriSecili ? simdiki() : null,
        arti("Favorilere ekle, renkler"));

    const ek = (icon, label, active, onTap, sinif = "") => h("button", { class: "kk-ek" + (active ? " aktif" : "") + (sinif ? " " + sinif : ""), type: "button",
      "aria-label": label, title: label, "aria-pressed": String(!!active), onTap }, svgIcon(icon, 22));
    const yapistirVar = !!(clipboard.strokes.length || clipboard.objects.length);
    const metinAcik = !!(popover && popover.dataset.kind === "text") || !!recording || !!dinleyici;
    // Sesli not kaydı sürerken Metin ve Ses simgesi kırmızı yanar (kayıt oradan durdurulur); dar kutuda da dışarıda kalır.
    const metinDugmesi = () => ek("textTool", "Metin ve ses: yazı kutusu, yapılacaklar, onay kutusu, çeviri, sesli not, sesle yaz", metinAcik, openTextPanel, recording ? "recording" : "");
    const gizle = ek("down", "Kalem kutusunu gizle", false, () => { store.setSetting("benchCollapsed", true); renderBench(); }, "kk-gizle");
    const kayitta = !!recording || !!dinleyici;
    const ekler = dar
      ? h("div", { class: "kk-ekler" },
        kayitta ? metinDugmesi() : null,
        ek("more", "Daha fazla: fotoğraf, metin ve ses, çıkartmalar" + (yapistirVar ? ", yapıştır" : ""), !!(popover && ["media", "text", "stickers", "shapes"].includes(popover.dataset.kind)), (e) => {
          popoverMenu((e && e.currentTarget) || bench.querySelector(".kk-daha"), [
            enDar ? { title: "Renkler", icon: "palette", onSelect: () => openColorPanel() } : null,
            dar ? { title: "Favori Kalemler", icon: "star", onSelect: openFavoritesPanel } : null,
            ...menudeki.map((c) => ({ title: { fosforlu: "Fosforlu Kalem", kursun: "Kurşun Kalem", cetvel: "Şekiller ve Cetvel", lazer: "Lazer İşaretçi" }[c.tur] || c.ad, icon: { fosforlu: "highlighter", kursun: "tipPencil", cetvel: "shapesTool", lazer: "lazer" }[c.tur] || "pen", onSelect: () => c.onTap() })),
            { title: "Fotoğraf ve Dosya", icon: "mediaTool", onSelect: openMediaPanel },
            kayitta ? null : { title: "Metin ve Ses", icon: "textTool", onSelect: openTextPanel },
            { title: "Çıkartmalar", icon: "stickersTool", onSelect: openStickerPanel },
            yapistirVar ? { title: "Yapıştır", icon: "copy", onSelect: pasteClipboard } : null
          ]);
        }, "kk-daha"),
        gizle)
      : h("div", { class: "kk-ekler" },
        ek("mediaTool", "Fotoğraf ve dosya: fotoğraflar, kamera, belge tara, dosyalar", !!(popover && popover.dataset.kind === "media"), openMediaPanel),
        metinDugmesi(),
        ek("stickersTool", "Post-it ve çıkartmalar", !!(popover && popover.dataset.kind === "stickers"), openStickerPanel),
        yapistirVar ? ek("copy", "Yapıştır", false, pasteClipboard) : null,
        gizle);

    const kutu = h("div", { class: "kalem-kutusu" + (dar ? " " + kutuGenisligi : ""), role: "toolbar", "aria-label": "Kalem kutusu" },
      kalemler, h("span", { class: "kk-ayrac", "aria-hidden": "true" }), enDar ? null : renkler, enDar ? null : h("span", { class: "kk-ayrac", "aria-hidden": "true" }), ekler);
    const kaydirma = bench.querySelector(".kk-renkler");
    const eskiKaydirma = kaydirma ? kaydirma.scrollLeft : 0;
    bench.replaceChildren(kutu);
    renkler.scrollLeft = eskiKaydirma;
    if (gecis.length) {
      void kutu.offsetWidth;      // ilk hâl çizilsin, sonra sınıf değişsin: geçiş görünür
      for (const [el, secili] of gecis) el.classList.toggle("secili", secili);
    }
    renderTopbar();
    fit();                        // kutu yüksekliği değişti: sayfa yeniden ekrana otursun
    setTimeout(fit, 80);          // yazı tipi/güvenli alan geç oturursa ikinci ölçüm
  }

  /** Seçim aracı seçiliyken, seçim yokken Seçim'e tekrar dokununca: nesne düzenleme ve kısa ipucu. */
  function secimMenusu(anchor) {
    if (!anchor) return;
    popoverMenu(anchor, [
      editingObjects
        ? { title: "Fotoğraf ve nesne düzenlemeyi bitir", icon: "objects", onSelect: () => setEditing(false) }
        : { title: "Fotoğraf ve nesneleri düzenle (taşı, döndür, kes)", icon: "objects", onSelect: () => setEditing(true) }
    ], { title: "Yazıyı seçmek için çevresine daire çiz" });
  }

  function formatDuration(seconds) {
    const s = Math.max(0, Math.round(seconds));
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }

  // ---------- sesle eşli not ----------
  //
  // Kayıt sürerken yazılan çizgiler kaydın o anına bağlı (stroke.ses, stroke.t).
  // Çalarken kaydın henüz gelmediği yerlerde yazılanlar soluk görünüyor, ses
  // ilerledikçe koyulaşıyor; böylece "o sırada ne yazmışım" görülüyor. Kayıt
  // sırasında yazılmış bir çizgiye parmakla dokununca ses o andan çalıyor.

  // Kayıt, oynatıcı, hız ve Sesle yaz ses.js'te (sesKur); burada editörün kullandığı ince bağlar.
  function sesNesnesi(id) { return ses.sesNesnesi(id); }
  function inkleriCiz() { ses.inkleriCiz(); }
  desenYenilemeBagla(inkleriCiz);
  function sesHizi() { return ses.sesHizi(); }
  function hizYazisi(v) { return ses.hizYazisi(v); }
  function sesHiziDegistir() { ses.sesHiziDegistir(); }
  function sesiCal(id, saniye = 0) { return ses.sesiCal(id, saniye); }
  function sesiKapat() { ses.sesiKapat(); }
  ses.baslat();

  // Parmakla kısa dokunuş: kayıt sırasında yazılmış çizgiye denk gelirse ses o andan çalar.
  let sesDokunus = null;
  const sesDokunusBasla = (e) => {
    if (e.pointerType === "pen" || !e.isPrimary) { sesDokunus = null; return; }
    sesDokunus = { x: e.clientX, y: e.clientY, t: Date.now() };
  };
  const sesDokunusBit = (e) => {
    const d = sesDokunus;
    sesDokunus = null;
    if (!d || e.pointerType === "pen" || Date.now() - d.t > 350 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) return;
    if (editingObjects || textSelectMode || flip.active) return;
    const stackEl = e.target && e.target.closest && e.target.closest(".page-stack");
    if (!stackEl) return;
    // Çizim katmanı nesnelerin üstünde: yapılacak/onay kutusu ve ses notu parmağın dokunuşunu
    // hiç almıyordu. Dokunulan noktadaki düğme burada çalıştırılıyor.
    if (e.pointerType === "touch" && store.settings.fingerAction === "navigate" && !okumaModu && !e.target.closest(".placed")) {
      const pay = 8;
      const dugme = [...stackEl.querySelectorAll(".layer-objects .todo-box, .layer-objects .placed.audio, .layer-objects .placed.audio .ses-hiz")].reverse().find((el) => {
        const r = el.getBoundingClientRect();
        // Hız düğmesinin solunda süre yazısı var: payı oraya taşmasın (süreye dokunmak hızı değiştiriyordu).
        const sol = el.classList.contains("ses-hiz") ? 0 : pay;
        return e.clientX >= r.left - sol && e.clientX <= r.right + pay && e.clientY >= r.top - pay && e.clientY <= r.bottom + pay;
      });
      if (dugme) { (dugme.querySelector(".audio-play") || dugme).click(); return; }
      // Tablo: dokunulan hücre yazmaya açılır (klavye ya da Scribble).
      const tablo = tabloNoktada(e);
      if (tablo) { tabloYaz(tablo.nesne.id, tablo.sayfa.id, tablo.r, tablo.c); return; }
    }
    // Bağlantılı nesneye / bağlantı alanına parmakla dokunuş: hedefe git (rozet kendi dokunuşunu alıyor).
    if (e.pointerType === "touch" && (store.settings.fingerAction === "navigate" || okumaModu) && !(e.target.closest && e.target.closest(".baglanti-rozet"))) {
      const bPage = pages().find((p) => p.id === stackEl.dataset.pageId);
      const vur = bPage ? noktadakiNesne(bPage, toPageCoords(e, stackEl, bPage)) : null;
      if (vur && vur.nesne.baglanti) { baglantiyaGit(vur.nesne.baglanti); return; }
    }
    const page = pages().find((p) => p.id === stackEl.dataset.pageId);
    if (!page || !(page.strokes || []).some((st) => st.ses)) return;
    const n = toPageCoords(e, stackEl, page);
    const yaricap = 14 * page.size.w / Math.max(1, stackEl.getBoundingClientRect().width) + 4;
    const vurulan = page.strokes.filter((st) => st.ses && strokeHits(st, [n.x, n.y], yaricap + st.width / 2)).sort((a, b) => a.t - b.t)[0];
    if (!vurulan) return;
    sesiCal(vurulan.ses, vurulan.t / 1000 - 1.5);
  };
  stage.addEventListener("pointerdown", sesDokunusBasla, true);

  /** Sayfanın o noktasındaki en üstteki nesne ve sahibi (çift sayfada komşudan taşan yarı dahil); ses notu ve onay kutusu hariç. */
  function noktadakiNesne(page, n) {
    const adaylar = (page.objects || []).map((o) => ({ nesne: o, sayfa: page, dx: 0 }));
    const komsu = spreadNeighbour(page);
    if (komsu) for (const o of komsu.page.objects || []) if (spillsInto(o, komsu.into, page.size)) adaylar.push({ nesne: o, sayfa: komsu.page, dx: komsu.into });
    // Eşit katmanda sonradan çizilen üstte.
    adaylar.reverse().sort((a, b) => (b.nesne.z || 0) - (a.nesne.z || 0));
    const bulunan = adaylar.find(({ nesne: o, dx }) => {
      const cx = o.rect.x + dx + o.rect.w / 2, cy = o.rect.y + o.rect.h / 2;
      const a = -(o.rotation || 0) * Math.PI / 180;
      const ux = n.x - cx, uy = n.y - cy;
      const x = ux * Math.cos(a) - uy * Math.sin(a), y = ux * Math.sin(a) + uy * Math.cos(a);
      return Math.abs(x) <= o.rect.w / 2 && Math.abs(y) <= o.rect.h / 2;
    });
    // En üstte ses notu ya da onay kutusu varsa kendi dokunuşu geçerli.
    return bulunan && bulunan.nesne.kind !== "audio" && bulunan.nesne.kind !== "check" ? bulunan : null;
  }

  // Kalem ekrandayken ya da az önce yazarken avuç menü açmasın.
  let sonKalemAni = 0;
  const kalemAni = (e) => { if (e.pointerType === "pen") { sonKalemAni = Date.now(); yapistirIptal(); } };
  for (const tur of ["pointerdown", "pointermove", "pointerup"]) stage.addEventListener(tur, kalemAni, true);
  const basiliTutmaUygun = () => !editingObjects && !textSelectMode && !okumaModu && !flip.active && !isFrosted()
    && store.settings.fingerAction === "navigate" && Date.now() - sonKalemAni > 1500;

  // Nesneye basılı tutunca düzenleme menüsü; boş yerde panoda bir şey varsa parmağı sayfada 0,55 sn tutmak menüyü açar,
  // kopya tam o noktaya konur (iPad'in kendi metin menüsü gibi).
  let yapistirZamanlayici = 0, yapistirBasi = null;
  const yapistirIptal = () => { clearTimeout(yapistirZamanlayici); yapistirBasi = null; };
  stage.addEventListener("pointerdown", (e) => {
    yapistirIptal();
    // Yalnız parmak: fare ve "parmak çizer/siler" ayarında aynı basış çizgi de bırakıyordu.
    if (e.pointerType !== "touch" || !e.isPrimary || !basiliTutmaUygun()) return;
    const stackEl = e.target && e.target.closest && e.target.closest(".page-stack");
    if (!stackEl) return;
    // Kendi basılı tutması ya da dokunuşu olanlar: buzlu şerit, yapılacak kutusu, ses notu, onay kutusu, cetvel, seçim kutusu.
    if (e.target.closest(".cover-mark, .todo-box, .placed.audio, .placed.check, .placed.table.yaziyor, .tablo-cubuk, .ruler, .layer-select > *, .baglanti-rozet, .pdf-form-alan")) return;
    const basPage = pages().find((p) => p.id === stackEl.dataset.pageId);
    const nesne = basPage ? noktadakiNesne(basPage, toPageCoords(e, stackEl, basPage)) : null;
    if (!nesne && !clipboard.strokes.length && !clipboard.objects.length) return;
    yapistirBasi = { x: e.clientX, y: e.clientY, stackEl };
    yapistirZamanlayici = setTimeout(() => {
      const bas = yapistirBasi;
      yapistirBasi = null;
      if (!bas || !basiliTutmaUygun()) return;
      const page = pages().find((p) => p.id === bas.stackEl.dataset.pageId);
      if (!page) return;
      const n = toPageCoords({ clientX: bas.x, clientY: bas.y }, bas.stackEl, page);
      const vurulan = noktadakiNesne(page, n);
      const hedef = vurulan && vurulan.nesne, sahip = vurulan && vurulan.sayfa;
      const yapistir = clipboard.strokes.length || clipboard.objects.length
        ? { title: "Yapıştır", icon: "copy", onSelect: () => { if (page.id !== selectedPageId) selectedPageId = page.id; pasteClipboard({ page, x: n.x, y: n.y }); } } : null;
      if (!hedef && !yapistir) return;
      popoverMenu({ left: bas.x - 1, top: bas.y - 1, right: bas.x + 1, bottom: bas.y + 1, width: 2, height: 2 }, [
        hedef ? { title: "Düzenle", icon: "objects", onSelect: () => { if (sahip.id !== selectedPageId) selectedPageId = sahip.id; selectedObjectId = hedef.id; setEditing(true); } } : null,
        hedef && (hedef.kind === "photo" || hedef.kind === "sticker") ? { title: "Çıkartma Yap", icon: "scissors", onSelect: () => cikartmaYapNesneden(hedef, sahip) } : null,
        // Onay sorulmuyor: silme artık Geri Al'a giriyor (görseli de geri gelir; dosyası editör kapanana dek korunur).
        hedef && !hedef.kilitli ? { title: "Sil", icon: "trash", destructive: true, onSelect: () => {
          nesneAdimi(sahip.id);
          store.updatePage(notebookId, sahip.id, (p) => { p.objects = p.objects.filter((x) => x.id !== hedef.id); });
          varlikTemizle(); touchPage(sahip); renderStage();
          toast("Silindi · Geri almak için ⟲");
        } } : null,
        yapistir
      ]);
    }, 550);
  }, true);
  stage.addEventListener("pointermove", (e) => { if (yapistirBasi && Math.hypot(e.clientX - yapistirBasi.x, e.clientY - yapistirBasi.y) > 10) yapistirIptal(); }, true);
  stage.addEventListener("pointerup", yapistirIptal, true);
  stage.addEventListener("pointercancel", yapistirIptal, true);
  stage.addEventListener("pointerup", sesDokunusBit, true);

  /** Sesli not (ses.js): mikrofona dokun → kayıt; tekrar dokun → sayfaya oynatılabilir bir not düşer. */
  function toggleAudioNote() { return ses.toggleAudioNote(); }

  // ---------- paneller (tasarım: sol kenar kartları) ----------

  const panelCtx = {
    store,
    tool: () => tool,
    // Buzlu kalem Kalem panelinin Uç Tipi'nde: panel açık kalır, ayarları panelin içinde görünür.
    buzlu: () => { if (!isFrosted()) selectTool("frosted"); },
    buzluAyar: () => ({ ...store.settings.frosted }),
    buzluAyarla: (degisen) => store.setSetting("frosted", { ...store.settings.frosted, ...degisen }),
    desenOrnek: (g, ad, renk) => {
      // 64×64 önizleme: kısa yatay çizgi boyunca desen
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, 64, 64);
      drawStroke(g, { tool: "desen", desen: ad, color: renk || "#172a45", width: ad === "yaprak" ? 22 : 19, points: [[32, 32, 0.5], [32.2, 32, 0.5]] });
    },
    fircaIceAktar: async () => {
      const file = await pickFile("file-firca");
      if (!file) return;
      // Procreate fırçası (.brush / .brushset): şekil saydam beyaz PNG olarak gelir, kalem rengine boyanır.
      if (/\.(brush|brushset|zip)$/i.test(file.name || "")) {
        try {
          const { procreateOku } = await import("./procreate.js");
          const liste = await procreateOku(file);
          const eklenen = [];
          // Döngü sürerken (her dosya bir await) başka yerden gelen temizlik, ayarlara henüz yazılmamış
          // fırça PNG'lerini silmesin: ayara yazılana kadar korunuyor.
          const korumayiBirak = store.varlikKoru(() => eklenen.map((f) => f.asset));
          try {
            for (const f of liste) {
              const asset = await store.importAsset(f.sekil, "firca.png");
              eklenen.push({ asset, ad: f.ad || "Procreate fırçası", boyanir: true, aralik: f.ayar.aralik, opaklik: f.ayar.opaklik, basincBoy: f.ayar.basincBoy, kaynak: "procreate" });
            }
            if (eklenen.length) store.setSetting("ozelFircalar", [...(store.settings.ozelFircalar || []), ...eklenen]);
          } finally { korumayiBirak(); }
          if (!eklenen.length) { toast("Dosyada fırça bulunamadı"); return; }
          panelCtx.setTool({ tool: "desen", desen: "ozel:" + eklenen[0].asset });
          toast(eklenen.length > 1 ? `${eklenen.length} Procreate fırçası eklendi` : `"${eklenen[0].ad}" eklendi`);
        } catch (e) { toast(e.message || "Fırça açılamadı"); }
        return;
      }
      if (!/^image\//.test(file.type || "") && !/\.(png|jpe?g|webp|gif|heic)$/i.test(file.name || "")) { toast("Görsel (PNG) ya da Procreate fırçası (.brush) seç"); return; }
      try {
        const { shrinkImage } = await import("./addpage.js");
        const { blob, saydam } = await shrinkImage(file, 256, 0.92);
        const asset = await store.importAsset(blob, "firca.png");
        store.setSetting("ozelFircalar", [...(store.settings.ozelFircalar || []), { asset, ad: "Fırçam " + ((store.settings.ozelFircalar || []).length + 1) }]);
        panelCtx.setTool({ tool: "desen", desen: "ozel:" + asset });
        toast(saydam ? "Fırça eklendi" : "Fırça eklendi. İpucu: saydam arka planlı PNG daha güzel durur");
      } catch (e) { toast("Fırça eklenemedi: " + e.message); }
    },
    sesleYaz: () => { closePopover(); sesleYaz(); },
    setTool: (patch) => {
      if (patch.tool && patch.tool !== tool.tool) {
        const name = patch.tool;
        const oncekiDesen = tool.tool === "desen";
        delete patch.tool;
        selectTool(name);
        // Kalem grubunun hafızası son ucu (dolma, desen…) geri getiriyordu: seçilen uç neyse o olsun.
        if (tool.tool !== name && name !== "frosted") tool.tool = name;
        if (oncekiDesen && name !== "desen" && !("width" in patch) && tool.width > 12) tool.width = 3;
      }
      Object.assign(tool, patch);
      if (isInking()) { lastPen = { ...tool }; toolMemory[groupOf(tool.tool)] = { ...tool }; }
      renderBench();
      applyModes();
    },
    setColor: (hex, alpha) => {
      // Renk kullanmayan araçtaysak (silgi, kement, buzlu) son kullanılan kalem grubuna dön:
      // "pen" sabitiyle fosforlu ya da dolma kalem kayboluyordu.
      if (!usesColor()) selectTool(lastPen && lastPen.tool === "highlighter" ? "highlighter" : "pen");
      tool.color = hex;
      if (alpha != null) tool.alpha = alpha;
      if (isInking()) { lastPen = { ...tool }; toolMemory[groupOf(tool.tool)] = { ...tool }; }
      renderBench();
    },
    openColor: (opts) => openColorPanel(opts),
    openFavorites: () => openFavoritesPanel(),
    addFavorite: () => addCurrentToFavorites(),
    applyPen: (pen) => {
      if (isInking()) toolMemory[groupOf(tool.tool)] = { ...tool };
      if (editingObjects) setEditing(false);
      tool = { tool: pen.tool, color: pen.color, width: pen.width, alpha: pen.alpha == null ? 1 : pen.alpha };
      if (pen.tool === "desen") tool.desen = pen.desen || "kalp";
      if (cizgiTuruOf(pen) !== "duz") tool.cizgiTuru = pen.cizgiTuru;
      lastPen = { ...tool };
      toolMemory[groupOf(pen.tool)] = { ...tool }; clearSelections(); renderBench(); renderTopbar(); applyModes();
    },
    penMatches,
    favoriKalem: () => store.settings.pens.find((p) => penMatches(p)) || null,
    favoridenCikar: (pen) => favoridenCikar(pen),
    kalemCubugu: (uc, renk) => kalemCubugu(CUBUK_TURU[uc] || "kalem", renk),
    onizlemeCiz: (tuval, t) => kalemOnizle(tuval, t),
    penIllustration: (pen) => kalemCubugu(CUBUK_TURU[pen.tool] || "kalem", pen.color),
    ruler: { active: () => !!ruler, toggle: () => toggleRuler(), refresh: () => refreshRulers() },
    sembolEkle: (id) => sembolEkle(id),
    selection: null,
    clearPage: () => confirmDialog("Sayfadaki her şey silinsin mi?", "Bu sayfadaki bütün çizgiler silinir; Geri al ile geri getirilebilir.", "Sil", () => { const ink = inks.get(selectedPageId); if (ink) ink.clearPage(); }),
    rerender: () => renderBench(),
    close: () => closePopover(),
    addPostIt: (hex, style) => addPlainPostIt(hex, style),
    addFrosted: (hex) => addFrostedPostIt(hex),
    addTape: (hex, pattern) => addTape(hex, pattern),
    addEmoji: (e) => addEmojiSticker(e),
    importSticker: () => importImages("sticker"),
    makeSticker: () => cikartmaYapFotograftan(),
    putMySticker: (entry) => { closePopover(); importImage("sticker", null, entry.asset); }
  };

  function mountPanel(el, kind) {
    closePopover();
    el.dataset.kind = kind;
    popover = el;
    screen.append(el);
  }

  /** Çizim tuvalinin ekrana göre çözünürlüğünü gösterir: netlik sorununu ölçmek için. */
  function cizimTanilama() {
    const page = selectedPage();
    const canvas = stage.querySelector(".page-stack:not(.static) .layer-ink");
    const dpr = window.devicePixelRatio || 1;
    const olcek = fitScale * zoom;
    const gereken = dpr * olcek;
    const mevcut = canvas ? canvas.width / page.size.w : 0;
    const oran = gereken ? mevcut / gereken : 0;
    const satir = (etiket, deger) => h("div", { class: "settings-row" }, h("span", {}, etiket), h("span", { style: { color: "var(--muted)" } }, deger));
    openModal(h("div", { class: "sheet-page" },
      h("div", { class: "sheet-head" }, h("span", {}, "Çizim netliği"), h("button", { class: "btn ghost", type: "button", onTap: closeModal }, "Kapat")),
      h("div", { class: "sheet-body" },
        h("div", { class: "settings-rows" },
          satir("Ekran yoğunluğu (dpr)", String(dpr)),
          satir("Sayfa ölçüsü", `${page.size.w} x ${page.size.h}`),
          satir("Görüntü ölçeği", olcek.toFixed(3)),
          satir("Tuval", canvas ? `${canvas.width} x ${canvas.height}` : "yok"),
          satir("Gereken / mevcut", `${gereken.toFixed(2)} / ${mevcut.toFixed(2)}`),
          satir("Netlik oranı", oran.toFixed(2) + (oran >= 0.98 ? " (tam)" : " (dusuk)")),
          satir("Basınç", String(!!store.settings.pressureWidth)),
          satir("Stabilizatör", String(store.settings.smoothing == null ? 2 : store.settings.smoothing))),
        h("div", { class: "note" }, "Bu ekranın fotoğrafını gönder: netlik sorununun nerede olduğunu buradan görebiliriz."))
    ), { wide: false });
  }

  function openPageColorPanel() {
    mountPanel(pageColorPanel({
      close: () => closePopover(),
      pageColor: () => selectedPage().bg || null,
      setPageColor: (color, all) => { store.setPageColor(notebookId, selectedPage().id, color, all); repaintBackgrounds(); },
      openCustom: (all) => openColorPanel({
        title: "Sayfa Rengi",
        initial: selectedPage().bg || "#F2F0E6",
        alpha: 1,
        onPick: (hex) => { store.setPageColor(notebookId, selectedPage().id, hex, all); repaintBackgrounds(); }
      })
    }), "pagecolor");
  }

  function openPenPanel() { if (!isInking() && !isFrosted()) selectTool("pen"); mountPanel(penPanel(panelCtx), "pen"); }
  function openEraserPanel() { mountPanel(eraserPanel(panelCtx), "eraser"); }
  function openShapesPanel() { mountPanel(shapesPanel(panelCtx), "shapes"); }
  function openLazerPanel() { mountPanel(lazerPanel(panelCtx), "lazer"); }
  function openFavoritesPanel() { mountPanel(favoritesPanel(panelCtx), "favorites"); }
  function openColorPanel(opts) { mountPanel(colorPanel(panelCtx, opts || {}), "color"); }
  function openSelectionPanel(ink, stack, page) {
    panelCtx.selection = selectionActions(ink);
    const el = selectionPanel(panelCtx);
    mountPanel(el, "selection");
    el._ink = ink;
  }

  function addCurrentToFavorites() {
    if (!usesColor()) { toast("Önce bir kalem seç"); return; }
    const uc = tool.tool === "shape" ? "pen" : tool.tool;
    const cizgi = cizgiTuruOf({ tool: uc, cizgiTuru: tool.cizgiTuru });
    const eklendi = store.addPen({ tool: uc, color: tool.color, width: tool.width, alpha: tool.alpha == null ? 1 : tool.alpha, ...(uc === "desen" ? { desen: tool.desen || "kalp" } : {}), ...(cizgi !== "duz" ? { cizgiTuru: cizgi } : {}), name: autoPenName() });
    toast(eklendi ? "Favorilere eklendi" : "Bu kalem zaten favorilerde");
    renderBench();
    renderTopbar();
  }

  function favoridenCikar(pen) {
    if (store.settings.pens.length <= 1) { toast("En az bir favori kalem kalmalı"); return false; }
    store.removePen(pen.id);
    toast("Favorilerden çıkarıldı");
    renderBench();
    return true;
  }

  /** Favori kaleme uzun basınca: çıkar, taşı, adlandır, güncelle. */
  function favoriMenusu(pen, anchor) {
    const liste = store.settings.pens;
    const index = liste.findIndex((p) => p.id === pen.id);
    const tasi = (yer) => { store.reorderPen(pen.id, yer); renderBench(); };
    popoverMenu(anchor, [
      { title: "Kalem Ayarları", icon: "gear", onSelect: () => { panelCtx.applyPen(pen); openPenPanel(); } },
      { title: "Yeniden Adlandır", icon: "edit", onSelect: () => promptDialog("Kalem adı", "Ad", pen.name, (name) => { store.updatePen(pen.id, { name }); renderBench(); }) },
      { title: "Sola Taşı", icon: "back", disabled: index <= 0, onSelect: () => tasi(index - 1) },
      { title: "Sağa Taşı", icon: "forward", disabled: index >= liste.length - 1, onSelect: () => tasi(index + 1) },
      { title: pen.id === store.settings.defaultPenId ? "Varsayılan kalem" : "Varsayılan Yap", icon: "check", disabled: pen.id === store.settings.defaultPenId, onSelect: () => { store.setSetting("defaultPenId", pen.id); renderBench(); } },
      { title: "Favoriden Çıkar", icon: "trash", destructive: true, disabled: liste.length <= 1, onSelect: () => favoridenCikar(pen) }
    ], { title: pen.name });
  }

  /** Kalem panelindeki önizleme: gerçek çizgi motoruyla, o ucun izini gösterir. */
  function kalemOnizle(tuval, t) {
    const w = 320, yuk = 72, k = 2;
    tuval.width = w * k; tuval.height = yuk * k;
    const g = tuval.getContext("2d");
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, w, yuk);
    const pts = [];
    for (let i = 0; i <= 90; i++) {
      const u = i / 90;
      // İnce başlar, ortada basar, ince biter: basınca duyarlı uçlar farkını gösterir.
      pts.push([26 + u * 268, 36 + Math.sin(u * Math.PI * 2.6) * 16 * (1 - u * 0.35), 0.18 + 0.72 * Math.sin(u * Math.PI)]);
    }
    const uc = t.tool === "shape" ? "pen" : t.tool;
    const cizgi = cizgiTuruOf({ tool: uc, cizgiTuru: t.cizgiTuru });
    drawStroke(g, { tool: uc, color: t.color, width: uc === "highlighter" ? Math.min(26, t.width) : t.width, alpha: t.alpha == null ? 1 : t.alpha, desen: t.desen, pressure: !!store.settings.pressureWidth, points: pts, ...(cizgi !== "duz" ? { cizgiTuru: cizgi } : {}) });
  }

  /** Otomatik ad: araç + kalınlık; aynı ad varsa numara eklenir. Uzun basıp değiştirilebilir. */
  function autoPenName() {
    const base = `${(TOOLS[tool.tool === "shape" ? "pen" : tool.tool] || TOOLS.pen).title} ${formatPt(tool.width)}`;
    const names = new Set(store.settings.pens.map((p) => p.name));
    if (!names.has(base)) return base;
    let n = 2;
    while (names.has(`${base} (${n})`)) n++;
    return `${base} (${n})`;
  }

  function clearSelections() {
    for (const ink of inks.values()) ink.clearSelection();
    for (const bar of stage.querySelectorAll(".grup-bar")) bar.remove();
  }

  // ---------- kalem paneli (07-KalemPaneli.png) ----------

  function closePopover() {
    if (popover) {
      const el = popover;
      const kind = el.dataset.kind;
      el.remove();
      popover = null;
      if (el._onClose) el._onClose();
      if (kind === "stickers" || kind === "media" || kind === "text") renderBench();
    }
  }

  // Panel açıkken başka bir yere dokununca kapanır (Kapat'a basmak gerekmez).
  const onOutsidePointer = (e) => {
    if (!popover) return;
    if (popover.contains(e.target)) return;
    if (e.target.closest && e.target.closest(".modal-backdrop, .pop-menu, .pop-backdrop")) return;
    if (popover.dataset.kind === "selection" && e.target.closest && e.target.closest(".layer-select")) return;
    // Paneli kapatmak için yapılan dokunuş sayfaya geçmesin (kalem çizmesin, nesne seçilmesin).
    const inBench = e.target.closest && (e.target.closest(".bench") || e.target.closest(".topbar"));
    if (inBench) {
      // Düğmenin kendi işi bitene kadar bekle: panel hemen kapanırsa dokunulan düğme DOM'dan silinir.
      const open = popover;
      document.addEventListener("pointerup", () => {
        setTimeout(() => { if (popover === open) closePopover(); }, 0);
      }, { once: true, capture: true });
      return;
    }
    closePopover();
    e.stopPropagation();
    e.preventDefault();
  };
  document.addEventListener("pointerdown", onOutsidePointer, true);

  function renderBenchKeepPopover() {
    renderBench();
    applyModes();
  }

  // ---------- çıkartma / post-it paneli (08-CikartmaPaneli.png) ----------

  function openStickerPanel() {
    mountPanel(stickerPanel(panelCtx), "stickers");
    renderBench();
  }

  function openExportPanel(secenek = {}) {
    if (tabloYazi) tabloBitir();
    mountPanel(exportPanel({
      close: () => closePopover(),
      title: () => nb().title,
      pageCount: () => pages().length,
      currentIndex: () => selectedIndex(),
      pageSize: (i) => pages()[i].size,
      renderPage: (i, scale, opts) => { flushInk(); return renderPageCanvas(pages()[i], scale, opts); },
      page: (i) => { flushInk(); return pages()[i]; },
      pdfTuru: () => store.settings.disaPdfTuru,
      setPdfTuru: (v) => store.setSetting("disaPdfTuru", v),
      pageLinks: (i) => disaBaglantiAlanlari(pages()[i]),
      kagit: () => store.settings.yazdirmaKagidi || "A4",
      setKagit: (v) => store.setSetting("yazdirmaKagidi", v),
      ortuler: () => !!store.settings.disaOrtuler,
      setOrtuler: (v) => store.setSetting("disaOrtuler", v),
      yorumVar: () => pages().some((p) => p.yorumlar && p.yorumlar.length),
      yorumlar: () => !!store.settings.disaYorumlar,
      setYorumlar: (v) => store.setSetting("disaYorumlar", v),
      sayfaYorumlari: (i) => pages()[i].yorumlar || []
    }, { yazdir: secenek.yazdir === true }), "export");
  }

  function toHex6(color) {
    return /^#[0-9a-f]{6}$/i.test(color) ? color : "#1c1c1e";
  }

  // ---------- yaşam döngüsü ----------

  function flushInk() {
    store.flush();
  }

  const resizeObserver = new ResizeObserver(() => fit());
  resizeObserver.observe(editorBody);
  const kutuGozlemci = new ResizeObserver(() => { if (!store.settings.benchCollapsed && kutuSinifi() !== kutuGenisligi) renderBench(); });
  kutuGozlemci.observe(bench);
  let fitTimer = 0;
  const onWindowResize = () => {
    clearTimeout(fitTimer);
    fitTimer = setTimeout(() => { fit(); if (popover && popover._yerlestir) requestAnimationFrame(() => popover && popover._yerlestir && popover._yerlestir()); }, 80);
  };
  window.addEventListener("resize", onWindowResize);
  window.addEventListener("orientationchange", onWindowResize);
  attachEditorGestures(editorBody, {
    acceptsMouse: (e) => !e.target.closest(".page-stack") && !e.target.closest(".mode-banner"),
    getZoom: () => zoom,
    getPan: () => pan,
    setZoom: (z, p) => { zoom = z; pan = p; applyTransform(); zoomRozeti(); },
    beginFlip: (dir, at) => {
      if (editingObjects || flip.active || coverAnim.active || dortModu()) return false;
      ensureNextPage(dir);
      if (!flipTargetId(dir)) return false;
      flipDir = dir;
      return flip.begin(dir, at);
    },
    fillWidthZoom,
    flipWidth: () => flip.sheetWidth * fitScale * zoom,
    dragFlip: (x, y) => flip.follow(x, y),
    endFlip: (commit) => {
      const target = flipTargetId(flipDir);
      flip.finish(commit, (committed) => { if (committed && target) selectPage(target); });
    },
    kaydirma: kaydirmaJestleri
  });
  const onSettings = (e) => {
    if (e.detail && ["pens", "palette", "defaultPenId", "benchCollapsed", "favDock"].includes(e.detail.key)) renderBenchKeepPopover();
    if (e.detail && e.detail.key === "defterSekmeleri") renderDefterSekmeleri();
    // Görünüm başka yerden değişti (yan yanadaki öbür bölme, Ayarlar): sahne yeni görünümle kurulur.
    if (e.detail && (e.detail.key === "spreadMode" || e.detail.key === "surekliKaydirma" || e.detail.key === "dortSayfa") && cizilenGorunum !== gorunum()) {
      kaydirDur(); zoom = 1; pan = { x: 0, y: 0 }; kay.hazir = false;
      renderStage();
    }
  };
  store.addEventListener("settings", onSettings);
  const onStoreChange = () => renderDefterSekmeleri();
  store.addEventListener("change", onStoreChange);
  function aramaAc() {
    flushInk();
    closePopover();
    openNotebookSearch({ notebook: nb(), sekmeTurleri: sekmeTurleri(), mevcutSayfa: selectedPageId, onJump: (id) => { if (id !== selectedPageId || kaydirmaModu()) selectPage(id); }, onSes: (sesId, sn) => sesiCal(sesId, Math.max(0, sn - 0.3)) });
  }

  // ---------- klavye kısayolları (rakip denetimi 12.15; liste kisayol.js'te) ----------
  //
  // iPad klavyesi ya da Magic Keyboard ile. Yazı kutusunda / tablo hücresinde yazarken yalnız ⌘Z
  // (düzenlemeyi bırakır), ⌘F ve ⌘. çalışır; tek harfli araç tuşları ve ⌫ yazıya gider.

  /** Düzenleme kipinde seçili nesne ve sahibi sayfa (yoksa null). */
  function seciliNesne() {
    if (!editingObjects || !selectedObjectId) return null;
    for (const p of pages()) {
      const o = (p.objects || []).find((x) => x.id === selectedObjectId);
      if (o) return { object: o, page: p };
    }
    return null;
  }
  const kementSecimi = () => (activeInk && activeInk.selectionBounds() ? activeInk : null);

  function nesneEylemleri(s) {
    const st = stackFor(s.page.id);
    return textActions(s.object, s.page, st, st && st._layers ? st._layers.objectsLayer : null);
  }

  /** Nesneyi yerinde çoğaltır (⌘D): kopya 24 nokta sağ altta, seçili gelir. */
  function nesneCogalt(s) {
    const c = structuredClone(s.object);
    c.id = uid(); delete c.grup; delete c.kilitli; delete c.daktilo;
    c.rect = { ...c.rect, x: c.rect.x + 24, y: c.rect.y + 24 };
    c.z = maxZ(s.page) + 1;
    nesneAdimi(s.page.id);
    store.updatePage(notebookId, s.page.id, (p) => { p.objects.push(c); });
    selectedObjectId = c.id;
    nesneKatmaniniYenile(s.page);
  }

  /** ⌘A: sayfadaki bütün çizgiler kement seçimine. */
  function tumunuSec() {
    const page = selectedPage();
    const ink = inks.get(page.id);
    if (!ink) return;
    if (!page.strokes.length) { toast("Bu sayfada seçilecek çizgi yok"); return; }
    if (editingObjects) setEditing(false);
    const ink2 = inks.get(page.id) || ink;
    tool.tool = "lasso";
    ink2.selection = { ids: new Set(page.strokes.map((s) => s.id)) };
    ink2.redraw();
    activeInk = ink2;
    renderBench();
    applyModes();
    const st = stackFor(page.id);
    if (st) renderSelection(st, page, ink2.selectionBounds());
  }

  // Ok tuşuyla kaydırma: art arda basışlar (0,8 sn içinde) tek Geri Al adımı.
  let sonKaydirma = { id: null, zaman: 0 };
  function okIleKaydir(dx, dy) {
    const s = seciliNesne();
    const simdi = Date.now();
    if (s) {
      if (s.object.kilitli) return true;
      const ayni = sonKaydirma.id === s.object.id && simdi - sonKaydirma.zaman < 800;
      if (!ayni) nesneAdimi(s.page.id);
      sonKaydirma = { id: s.object.id, zaman: simdi };
      nesneGuncelle(s.page, s.object, (o) => { o.rect = { ...o.rect, x: o.rect.x + dx, y: o.rect.y + dy }; });
      const guncel = s.page.objects.find((o) => o.id === s.object.id);
      if (guncel) syncAll(guncel, s.page);
      touchPage(s.page);
      return true;
    }
    const ink = kementSecimi();
    if (ink && !secimBaglantilari(ink).length) {
      const ayni = sonKaydirma.id === "kement" && simdi - sonKaydirma.zaman < 800;
      if (!ayni) ink.beginSelectionEdit();
      ink.editBase = null;
      sonKaydirma = { id: "kement", zaman: simdi };
      const b = ink.selectionBounds();
      ink.transformSelection({ dx, dy, center: { x: b.x, y: b.y } });
      ink.commit();
      const st = stackFor(ink.page.id);
      if (st) renderSelection(st, ink.page, ink.selectionBounds());
      return true;
    }
    return false;
  }

  /** Klavye Kısayolları penceresi (··· menüsü, ⌘/ ya da ⌘ basılı tutunca). */
  let kisayolAcik = false;
  function kisayolPenceresi(tutarak = false) {
    if (kisayolAcik) return;
    kisayolAcik = true;
    openModal(h("div", { class: "dialog kisayol-dialog" + (tutarak ? " tutarak" : "") },
      h("h3", {}, "Klavye Kısayolları"),
      h("div", { class: "kisayol-gruplar" }, ...kisayolListesi().map((g) => h("section", { class: "kisayol-grup" },
        h("h4", {}, g.ad),
        h("div", { class: "sp-grup" }, ...g.liste.map((k) => h("div", { class: "kisayol-satir" }, h("span", {}, k.ad), h("kbd", {}, k.tus))))))),
      h("p", { class: "kisayol-dip" }, "Harf tuşları yazı yazmıyorken çalışır. ⌘ tuşunu bir saniye basılı tutunca da bu liste açılır."),
      tutarak ? null : h("div", { class: "dialog-buttons" }, h("button", { class: "btn primary", type: "button", onTap: closeModal }, "Tamam"))
    ), { wide: true, onClose: () => { kisayolAcik = false; } });
  }
  const komutTutma = komutTutmaIzleyicisi({
    goster: () => { if (!document.querySelector(".modal-backdrop") && !(bolme && !screen.parentElement?.classList.contains("aktif"))) kisayolPenceresi(true); },
    gizle: () => { if (kisayolAcik && document.querySelector(".kisayol-dialog.tutarak")) closeModal(); }
  });
  const onKeyUp = (e) => komutTutma.keyup(e);
  const onPencereBlur = () => komutTutma.birak();

  /** Eylemi yapar; tarayıcının kendi davranışı sürsün diye false dönebilir (ör. boş panoya ⌘V). */
  function kisayolCalistir(eylem, e) {
    const s = seciliNesne();
    switch (eylem) {
      case "geriAl":
        if (popover && popover.dataset.kind === "yazi") { closePopover(); return true; }
        geriIleri(false); return true;
      case "ileriAl": geriIleri(true); return true;
      case "ara": aramaAc(); return true;
      case "odak": odakModu(!screen.classList.contains("odak")); return true;
      case "yazdir": flushInk(); openExportPanel({ yazdir: true }); return true;
      case "kisayollar": kisayolPenceresi(); return true;
      case "kopyala": {
        const ink = kementSecimi();
        if (ink) { selectionActions(ink).copy(); return true; }
        if (s) { nesneEylemleri(s).duplicate(); return true; }
        return false;   // PDF metni seçiliyse tarayıcı kopyalasın
      }
      case "kes": {
        const ink = kementSecimi();
        if (ink) { selectionActions(ink).cut(); return true; }
        if (s && !s.object.kilitli) { const a = nesneEylemleri(s); a.duplicate(); a.remove(); nesneKatmaniniYenile(s.page); return true; }
        return false;
      }
      case "yapistir":
        if (!clipboard.strokes.length && !clipboard.objects.length) return false;
        pasteClipboard(); return true;
      case "cogalt": {
        const ink = kementSecimi();
        if (ink) { selectionActions(ink).duplicate(); return true; }
        if (s) { nesneCogalt(s); return true; }
        return true;   // tarayıcının yer imi kısayolu açılmasın
      }
      case "tumunuSec": tumunuSec(); return true;
      case "sil": {
        const ink = kementSecimi();
        if (ink) { secimiSil(ink); return true; }
        if (s && !s.object.kilitli) { nesneEylemleri(s).remove(); nesneKatmaniniYenile(s.page); return true; }
        return false;
      }
      case "birak":
        if (popover) { closePopover(); return true; }
        if (kementSecimi()) { clearSelections(); return true; }
        if (editingObjects) { setEditing(false); return true; }
        return false;
      case "kalem": kalemUcuSec(sonKalemUcu); return true;
      case "fosforlu": selectTool("highlighter"); return true;
      case "kursun": kalemUcuSec("pencil"); return true;
      case "silgi": selectTool("eraser"); return true;
      case "kement": selectTool("lasso"); return true;
      case "nesne": setEditing(!editingObjects); return true;
      case "sekil": selectTool("shape"); return true;
      case "cetvel": toggleRuler(); return true;
      case "yazi": addText(false); return true;
      case "lazer": selectTool("lazer"); return true;
      case "sonraki":
        if (e.repeat) return true;
        movePage(1); return true;
      case "onceki":
        if (e.repeat) return true;
        movePage(-1); return true;
      case "ilk": if (selectedIndex() > 0 || kaydirmaModu()) selectPage(pages()[0].id); return true;
      case "son": selectPage(pages()[pages().length - 1].id); return true;
      case "yeniSayfa": {
        const id = store.addPage(notebookId, selectedIndex() + 1, store.initialTemplate());
        if (id) { selectPage(id); toast("Yeni sayfa eklendi"); }
        return true;
      }
      case "yakinlastir": zoomAdim(1); return true;
      case "uzaklastir": zoomAdim(-1); return true;
      case "sayfayaSigdir": zoomOnAyar("sayfa"); return true;
      case "gercekBoyut": zoomOnAyar("gercek"); return true;
      case "genisligeSigdir": zoomOnAyar("genislik"); return true;
      case "gorunumTek": gorunumSec("tek"); return true;
      case "gorunumCift": gorunumSec("cift"); return true;
      case "gorunumKaydir": gorunumSec("kaydir"); return true;
      case "gorunumDort": gorunumSec("dort"); return true;
      default: return false;
    }
  }

  // Yazarken de çalışanlar: geri al (düzenlemeyi bırakır), ara, odak.
  const YAZARKEN = new Set(["ara", "odak"]);
  // Basılı tutunca (otomatik tekrar) sürmesi anlamlı olanlar; öbürleri (yeni sayfa, yazı kutusu, cetvel,
  // nesne kipi, görünüm, yapıştır...) tek basışta bir kez çalışır.
  const TEKRARLI = new Set(["geriAl", "ileriAl", "yakinlastir", "uzaklastir", "sil", "birak", "sonraki", "onceki"]);
  const onKey = (e) => {
    // Önce: ⌘ basılı tutulup açılan liste başka tuşla kapanır, o tuş aşağıda kısayol olarak işlenir.
    komutTutma.keydown(e);
    // Yan yanada klavye yalnız son dokunulan bölmeye gidiyor.
    if (bolme && !screen.parentElement?.classList.contains("aktif")) return;
    const yaziyor = e.target && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
    const komut = e.metaKey || e.ctrlKey;
    const k = kisayolBul(e);
    if (yaziyor) {
      if (k && YAZARKEN.has(k.eylem)) { e.preventDefault(); kisayolCalistir(k.eylem, e); }
      return;
    }
    // Açık pencere (modal) varken yalnız ⌘ kısayolları değil, hiçbiri: pencere kendi tuşlarını alır.
    if (document.querySelector(".modal-backdrop")) return;
    // Sunum ya da levha (modül paneli) açıkken değiştiricisiz tuşlar (araç harfleri, ⌫, oklar) alttaki
    // editöre gitmesin; sunum okları kendi dinleyicisinde.
    if (!komut && (screen.classList.contains("sunum") || document.querySelector(".mdl-perde:not(.cikis)"))) return;
    if (k && e.repeat && !TEKRARLI.has(k.eylem)) { e.preventDefault(); return; }
    // Dikey kaydırmada ↑ ↓ kaydırır (basılı tutunca sürer); seçili nesne / kement seçimi varsa okla kayar.
    if (!komut && !e.altKey && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
      const adim = e.shiftKey ? 10 : 1;
      const d = { ArrowUp: [0, -adim], ArrowDown: [0, adim], ArrowLeft: [-adim, 0], ArrowRight: [adim, 0] }[e.key];
      if ((seciliNesne() || kementSecimi()) && okIleKaydir(d[0], d[1])) { e.preventDefault(); return; }
      if (e.shiftKey) return;
      if (kaydirmaModu() && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); kaydirAdim(e.key === "ArrowUp" ? -1 : 1); return; }
    }
    if (!k) return;
    if (kisayolCalistir(k.eylem, e)) e.preventDefault();
  };
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onPencereBlur);

  rememberOpen(notebookId, selectedPageId);
  sonSayfaYaz(notebookId, selectedPageId);
  renderDefterSekmeleri();
  renderStage();
  // İlk kullanım ipuçları (ipucu.js): ekran DOM'dan çıkınca kendiliğinden durur.
  import("./ipucu.js").then((m) => m.ipuclariniBaslat(screen)).catch(() => {});
  renderBench();
  applyModes();
  // Çalışma zamanlayıcısı sürüyorsa hapı geri koy (defterden çıkıp girince kaybolmasın).
  let pomoTemizle = pomodoroAcik() ? pomodoroHapi(screen) : () => {};
  // Kütüphaneden girildiyse defter kapalı duruyor, kapağı burada açılıyor.
  if (takeCoverOpening(notebookId)) playCover(1);

  return {
    /** Görünüm (açık/koyu) değişti: editörü baştan kurmadan kâğıtları ve mürekkebi yeniden çiz.
     *  Geri Al geçmişi, ses kaydı ve yakınlaştırma yerinde kalır. */
    gorunumYenile() {
      flushInk();
      tabloBitir(false);
      renderStage();
    },
    destroy() {
      pomoTemizle();
      clearTimeout(fitTimer);
      kaydirDur();
      cancelAnimationFrame(kay.kare);
      clearTimeout(kay.hareketZ);
      // Kaydırarak gelinen sayfa (kaydı henüz yazılmadıysa) hatırlansın: deftere dönünce oradan açılsın.
      clearTimeout(kay.kayitZamanlayici);
      if (kaydirmaModu()) { rememberOpen(notebookId, selectedPageId); sonSayfaYaz(notebookId, selectedPageId); }
      editorBody.removeEventListener("wheel", onTekerlek);
      editorBody.removeEventListener("pointerdown", kaydirmayiDurdur, true);
      editorBody.removeEventListener("scroll", onGovdeKaydi);
      for (const tur of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) editorBody.removeEventListener(tur, kalemIzle, true);
      window.removeEventListener("resize", onWindowResize);
      window.removeEventListener("orientationchange", onWindowResize);
      resizeObserver.disconnect();
      kutuGozlemci.disconnect();
      store.removeEventListener("settings", onSettings);
      store.removeEventListener("change", onStoreChange);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onPencereBlur);
      komutTutma.birak();
      clearTimeout(zoomRozetZ);
      document.removeEventListener("keydown", odakTusu);
      document.removeEventListener("selectionchange", onSecimDegisti);
      isaretCubugu.kaldir();
      ses.kapat();
      clearTimeout(secimZamanlayici);
      ceviriKartiKapat();
      document.removeEventListener("pointerdown", onOutsidePointer, true);
      closePopover();
      flip.cancel();
      coverAnim.cancel();
      flushInk();
      // Geri Al geçmişi bitti: yalnız geçmişte duran (silinmiş) görsellerin dosyaları artık temizlenebilir.
      varlikKorumasiniBirak();
      varlikTemizle();
    }
  };
}
