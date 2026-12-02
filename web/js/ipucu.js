// İlk kullanım ipuçları: gizli kalan özellikleri bir kez gösteren küçük baloncuklar (iPadOS TipKit gibi).
//
// Editör açılınca ipuclariniBaslat(screen) çağrılıyor; sayfadaki öğeleri izleyip ipucunun hedefi
// görünür olunca baloncuğu onun yanında açıyor. Her ipucu bir kez çıkar: "Tamam"a, × ya da başka yere
// dokununca görüldü sayılır (store.settings.ipuclari.gorulen). Ayarlar > İpuçları'ndan yeniden açılır.
//  - Bağlamlı ipuçları (kement seçildi, seçim çubuğu çıktı, kalem panelinde buzlu uç) hemen çıkar.
//  - Duran ipuçları (kalem kutusu, Kaydır, yer işareti, ···) defter başına en çok bir tane, arada bekleyerek.

import { store } from "./store.js";
import { h, svgIcon } from "./ui.js";
import { levhaAc, mdlGrup } from "./levha.js";

/** Metinler kısa ve yalnız gerçek işlevi anlatıyor. `secici` hedef öğe, `baglam` true: kullanıcı eylemiyle çıkar. */
export const IPUCLARI = [
  { id: "kalem-kutusu", baslik: "Kalem ayarları", secici: ".kalem-kutusu .kk-kalem.tur-kalem",
    metin: "Seçili kaleme bir kez daha dokun: uç, renk ve kalınlık ayarları açılır." },
  { id: "kement", baslik: "Kement", baglam: true, secici: ".kalem-kutusu .kk-kalem.secim-dugme[aria-pressed='true']",
    metin: "Yazının çevresine daire çiz, seçilir. Çıkan çubuktaki Düzenle el yazını düz satıra dizer ve eşit boya getirir." },
  { id: "kement-duzenle", baslik: "Düzenle", baglam: true, secici: ".sel-bar .sel-item[aria-label='Düzenle']",
    metin: "El yazını tanımadan düzeltir: kelimeler aynı boya, aynı satıra ve eşit aralığa gelir. Harflerin şekli değişmez." },
  { id: "buzlu-kalem", baslik: "Buzlu uç", baglam: true, secici: ".side-panel .kp-uc[aria-label='Buzlu']", yedek: ".side-panel .kp-uclar",
    metin: "Uçların sonundaki Buzlu ile ezberlemek istediğin yazının üstüne çek: örtülür, dokununca açılır. Her örtü ··· > Bilgi Kartları'nda bir kart olur." },
  { id: "dikey-kaydirma", baslik: "Kaydır", secici: ".topbar .gorunum-anahtar [data-gorunum='kaydir']:not(.active)",
    metin: "Sayfalar alt alta dizilir; çevirmek yerine parmakla yukarı aşağı kaydırırsın." },
  { id: "yer-isareti", baslik: "Yer işareti", secici: ".topbar .yi-dugme:not(.takili)",
    metin: "Sayfaya renkli bir yer işareti tak: kenarda sekme olarak durur, dokununca bu sayfaya gelirsin." },
  { id: "daha-fazla", baslik: "Daha fazla", secici: ".topbar .icon-btn[aria-label^='Daha fazla']",
    metin: "··· menüsünde İçindekiler, Bilgi Kartları, odak modu ve sayfa ayarları var." }
];

const ACILIS_BEKLE = 1800;      // defter açıldıktan sonra duran ipucu için bekleme
const DURAN_ARALIK = 40000;     // iki duran ipucu arası en az
const DISARI_KAPAT_MS = 1400;   // baloncuk bu kadar göründükten sonra dışarı dokunuş kapatır

function ayar() {
  const a = store.settings.ipuclari;
  return { gorulen: (a && a.gorulen) || {}, kapali: !!(a && a.kapali) };
}

function ayarYaz(degisen) {
  const a = ayar();
  store.setSetting("ipuclari", { gorulen: { ...a.gorulen, ...(degisen.gorulen || {}) }, kapali: degisen.kapali == null ? a.kapali : degisen.kapali });
}

/** Ayarlar > İpuçlarını yeniden göster. */
export function ipuclariniSifirla() {
  store.setSetting("ipuclari", { gorulen: {}, kapali: false });
  sonDuran = 0;          // bekleme süresi de sıfırlansın: defter açılınca ilk ipucu hemen gelsin
}

/** İpuçları açık mı (Ayarlar'daki anahtar). */
export function ipuclariAcik() {
  return !ayar().kapali;
}

export function ipuclariniAc(acik) {
  ayarYaz({ kapali: !acik });
  if (!acik) baloncukKapat(false);
}

/** Bütün ipuçlarını bir listede gösterir (kısa eğitim). */
export function ipucuListesiAc() {
  levhaAc({ baslik: "İpuçları", alt: "Not Defteri'nde gözden kaçabilecekler", yer: "orta", sinif: "ipucu-liste",
    govde: h("div", {}, mdlGrup(IPUCLARI.map((t) => h("div", { class: "ipucu-liste-satir" }, h("b", {}, t.baslik), h("span", {}, t.metin))))) });
}

// ---------------- izleme ----------------

const ekranlar = new Set();
let gozlemci = null;
let zamanlayici = 0;
let acilis = 0;
let sonDuran = 0;
let buOturumDuran = false;
let basili = 0;
let baloncuk = null;     // { el, tip, sayac, gosterildi, izleme }

function izle() {
  clearTimeout(zamanlayici);
  zamanlayici = setTimeout(kontrol, 350);
}

// Kalem / parmak ekrandayken baloncuk açılmaz (çizgi yarıda kalmasın). Kaybolan pointerup
// sayacı kilitlemesin diye 8 sn'den eski basış sayılmaz.
const basilanlar = new Set();
const parmakBas = (e) => { basilanlar.add(e.pointerId); basili = Date.now(); };
const parmakKalk = (e) => { basilanlar.delete(e.pointerId); izle(); };
const basiliMi = () => basilanlar.size > 0 && Date.now() - basili < 8000;

/** Editör açılınca çağrılır; ekran DOM'dan çıkınca izleme kendiliğinden biter. */
export function ipuclariniBaslat(screen) {
  ekranlar.add(screen);
  acilis = Date.now();
  buOturumDuran = false;
  if (!gozlemci) {
    gozlemci = new MutationObserver(izle);
    gozlemci.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-pressed", "class", "hidden"] });
    document.addEventListener("pointerdown", parmakBas, true);
    document.addEventListener("pointerup", parmakKalk, true);
    document.addEventListener("pointercancel", parmakKalk, true);
  }
  setTimeout(izle, ACILIS_BEKLE + 50);
}

function durdur() {
  if (gozlemci) gozlemci.disconnect();
  gozlemci = null;
  document.removeEventListener("pointerdown", parmakBas, true);
  document.removeEventListener("pointerup", parmakKalk, true);
  document.removeEventListener("pointercancel", parmakKalk, true);
  clearTimeout(zamanlayici);
  baloncukKapat(false);
}

/** Öğe ekranda gerçekten görünüyor mu (gizli, sıfır boyut, ekran dışı değil). */
function gorunur(el) {
  if (!el || !el.isConnected) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return false;
  if (r.bottom < 0 || r.right < 0 || r.top > window.innerHeight || r.left > window.innerWidth) return false;
  const st = getComputedStyle(el);
  if (st.visibility === "hidden" || st.display === "none" || Number(st.opacity) <= 0.05) return false;
  // Kaydırılan bir şeridin (ör. kalem panelindeki uçlar) dışında kalmış öğe görünmez sayılır.
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
    const as = getComputedStyle(a);
    if (as.overflowX === "visible" && as.overflowY === "visible") continue;
    const ar = a.getBoundingClientRect();
    if (cx < ar.left || cx > ar.right || cy < ar.top || cy > ar.bottom) return false;
  }
  return true;
}

/** İpucunun görünen hedefi: önce asıl seçici, görünmüyorsa yedek. */
function hedefBul(t) {
  for (const s of [t.secici, t.yedek].filter(Boolean)) {
    const el = [...document.querySelectorAll(s)].find(gorunur);
    if (el) return el;
  }
  return null;
}

function kontrol() {
  for (const s of ekranlar) if (!s.isConnected) ekranlar.delete(s);
  if (!ekranlar.size) { durdur(); return; }
  if (baloncuk) { konumla(); return; }
  if (basiliMi() || document.hidden) return;
  const a = ayar();
  if (a.kapali) return;
  // Üstte pencere, menü ya da levha varken baloncuk çıkmaz; odak modunda da.
  if (document.querySelector(".modal-backdrop, .pop-menu, .mdl-perde")) return;
  if ([...ekranlar].some((s) => s.classList.contains("odak"))) return;
  const panelAcik = !!document.querySelector(".side-panel");
  for (const t of IPUCLARI) {
    if (a.gorulen[t.id]) continue;
    if (!t.baglam) {
      if (panelAcik || buOturumDuran) continue;
      if (Date.now() - acilis < ACILIS_BEKLE || Date.now() - sonDuran < DURAN_ARALIK) continue;
    }
    const hedef = hedefBul(t);
    if (!hedef) continue;
    if (!t.baglam) { buOturumDuran = true; sonDuran = Date.now(); }
    goster(t, hedef);
    return;
  }
}

// ---------------- baloncuk ----------------

function goster(tip, hedef) {
  const el = h("div", { class: "ipucu", role: "status", "aria-live": "polite" },
    h("div", { class: "ipucu-ust" }, h("b", { class: "ipucu-baslik" }, tip.baslik),
      h("button", { class: "ipucu-x", type: "button", "aria-label": "İpucunu kapat", onTap: () => baloncukKapat(true) }, svgIcon("close", 14))),
    h("div", { class: "ipucu-metin" }, tip.metin),
    h("div", { class: "ipucu-dugmeler" },
      h("button", { class: "ipucu-hepsi", type: "button", onTap: () => { ipuclariniAc(false); } }, "İpuçlarını kapat"),
      h("button", { class: "ipucu-tamam", type: "button", onTap: () => baloncukKapat(true) }, "Tamam")),
    h("span", { class: "ipucu-ok", "aria-hidden": "true" }));
  // Baloncuğun içine dokunuş editöre geçmesin.
  el.addEventListener("pointerdown", (e) => e.stopPropagation());
  document.body.append(el);
  baloncuk = { el, tip, hedef, gosterildi: Date.now() };
  konumla();
  requestAnimationFrame(() => el.classList.add("in"));
  document.addEventListener("pointerdown", disariDokunus, true);
  window.addEventListener("resize", konumla);
}

function disariDokunus(e) {
  if (!baloncuk || baloncuk.el.contains(e.target)) return;
  if (Date.now() - baloncuk.gosterildi < DISARI_KAPAT_MS) return;
  baloncukKapat(true);   // olay durdurulmuyor: dokunuş kendi işini yapar
}

function baloncukKapat(goruldu) {
  if (!baloncuk) return;
  const { el, tip } = baloncuk;
  baloncuk = null;
  document.removeEventListener("pointerdown", disariDokunus, true);
  window.removeEventListener("resize", konumla);
  el.classList.remove("in");
  setTimeout(() => el.remove(), 180);
  if (goruldu) ayarYaz({ gorulen: { [tip.id]: Date.now() } });
  izle();
}

/** Baloncuğu hedefin üstüne (yer yoksa altına) koyar; hedef kaybolduysa kapatır. */
function konumla() {
  if (!baloncuk) return;
  let { el, tip, hedef } = baloncuk;
  if (!gorunur(hedef)) {
    hedef = hedefBul(tip);
    if (!hedef) {
      // Yeterince uzun göründüyse okunmuş say; kısa süreliyse sonra yeniden çıkabilir.
      baloncukKapat(Date.now() - baloncuk.gosterildi > 2500);
      return;
    }
    baloncuk.hedef = hedef;
  }
  const r = hedef.getBoundingClientRect();
  const w = el.offsetWidth, hg = el.offsetHeight;
  const kenar = 12;
  const left = Math.min(Math.max(kenar, r.left + r.width / 2 - w / 2), window.innerWidth - w - kenar);
  let top = r.top - hg - 12;
  let alta = false;
  if (top < kenar + 20) { top = r.bottom + 12; alta = true; }
  el.style.left = Math.round(left) + "px";
  el.style.top = Math.round(Math.min(top, window.innerHeight - hg - kenar)) + "px";
  el.style.setProperty("--ok-x", Math.round(Math.min(w - 18, Math.max(18, r.left + r.width / 2 - left))) + "px");
  el.classList.toggle("alta", alta);
}
