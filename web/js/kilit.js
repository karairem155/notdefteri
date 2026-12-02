// Defter kilidi (web).
//
// GERÇEK ŞİFRELEME DEĞİL, yalnız gizlilik kapağı: defter açılırken kod sorulur, rafta kapağın
// altındaki ilk sayfa, aramada yazılar ve "kaldığın yerden devam"da sayfa görünmez. Defterin
// verisi IndexedDB'de ve yedek dosyasında düz durur. Kodun kendisi hiçbir yerde saklanmaz:
// tuzlu PBKDF2-SHA256 özeti (notebook.kilit) saklanır. Yedekten geri yüklenince kilit de gelir.
// Kodu unutan için kilidi açmanın yolu yok; tek çare kilitlemeden önce alınmış bir yedek.
import { store } from "./store.js";
import { h, svgIcon, openModal, closeModal, toast } from "./ui.js";

// Kodu girilmiş defterler. Bellekte ve kısa ömürlü: sayfa yenilenince, uygulama arka plana gidince
// ve kütüphaneye dönülünce boşalır (kilitleriKapat). Böylece rafta "kilitli" görünen defter kodsuz açılmaz.
const acik = new Set();
const TUR = 150000;

/** Defterde kilit var mı (bu oturumda açılmış olsa da). */
export function kilitli(notebook) {
  return !!(notebook && notebook.kilit && notebook.kilit.ozet && notebook.kilit.tuz);
}

/** Kilitsiz ya da bu oturumda kodu girilmiş. */
export function kilitAcikMi(notebook) {
  return !kilitli(notebook) || acik.has(notebook.id);
}

function b64(tampon) {
  let s = "";
  for (const b of new Uint8Array(tampon)) s += String.fromCharCode(b);
  return btoa(s);
}
function b64Coz(metin) {
  const s = atob(metin);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

async function ozetAl(kod, tuz, tur) {
  if (!globalThis.crypto || !crypto.subtle) throw new Error("Bu ortamda kilit kullanılamıyor (güvenli bağlantı gerekli).");
  const anahtar = await crypto.subtle.importKey("raw", new TextEncoder().encode(kod), "PBKDF2", false, ["deriveBits"]);
  const bitler = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: b64Coz(tuz), iterations: tur }, anahtar, 256);
  return b64(bitler);
}

async function kodDogruMu(notebook, kod) {
  const k = notebook.kilit;
  const ozet = await ozetAl(kod, k.tuz, k.tur || TUR);
  // Uzunlukları aynı iki base64 metin: sabit süreli karşılaştırma.
  if (ozet.length !== k.ozet.length) return false;
  let fark = 0;
  for (let i = 0; i < ozet.length; i++) fark |= ozet.charCodeAt(i) ^ k.ozet.charCodeAt(i);
  return fark === 0;
}

const kodGecerli = (kod) => /^\d{4,6}$/.test(kod);

function kodGirdisi(etiket) {
  return h("input", { class: "text-input kilit-girdi", type: "password", inputmode: "numeric", pattern: "[0-9]*", maxlength: "6",
    autocomplete: "off", "aria-label": etiket, placeholder: etiket });
}

/** Bütün açılmış kilitleri kapatır: bir sonraki açılışta kod yeniden sorulur. */
export function kilitleriKapat() {
  acik.clear();
}

/**
 * Kilitli defterde yıkıcı işlem (çöpe atma, kalıcı silme) ya da eski sürümleri görme için kod ister.
 * Açık sayılan kilitte de sorar ve defteri açık saymaz. Kilitsizse hemen true.
 */
export function kodIste(notebook, mesaj) {
  if (!kilitli(notebook)) return Promise.resolve(true);
  return kilitAc(notebook, { zorla: true, acikSay: false, mesaj });
}

/**
 * Defterin kilidini açar (kod sorar). Kilitsiz ya da açık sayılıyorsa hemen true.
 * secenek: { zorla: açık sayılsa da sor, acikSay: false → doğru koddan sonra açık sayma, mesaj }.
 */
export function kilitAc(notebook, { zorla = false, acikSay = true, mesaj = "" } = {}) {
  if (!kilitli(notebook) || (!zorla && kilitAcikMi(notebook))) return Promise.resolve(true);
  return new Promise((resolve) => {
    let bitti = false;
    const sonuc = (v) => { if (bitti) return; bitti = true; resolve(v); };
    const girdi = kodGirdisi("Kod");
    const ileti = h("p", { class: "kilit-ileti", role: "alert" });
    const unuttum = h("p", { class: "kilit-not", hidden: true },
      "Kodun kendisi saklanmıyor, o yüzden kurtarılamıyor. Tek yol, defteri kilitlemeden önce alınmış bir yedeği geri yüklemek (bütün veriler o yedekle değişir).");
    let deniyor = false;
    const dene = async () => {
      if (deniyor) return;
      const kod = girdi.value.trim();
      if (!kodGecerli(kod)) { ileti.textContent = "Kod 4–6 rakam."; return; }
      deniyor = true;
      try {
        if (await kodDogruMu(notebook, kod)) {
          if (acikSay) acik.add(notebook.id);
          bitti = true;
          closeModal();
          resolve(true);
          return;
        }
        ileti.textContent = "Kod yanlış.";
        girdi.value = "";
        girdi.focus();
      } catch (e) {
        ileti.textContent = e.message;
      } finally { deniyor = false; }
    };
    girdi.addEventListener("keydown", (e) => { if (e.key === "Enter") dene(); });
    const pencere = h("div", { class: "dialog kilit-pencere" },
      h("div", { class: "kilit-simge", "aria-hidden": "true" }, svgIcon("lock", 26)),
      h("h3", {}, notebook.title),
      h("p", {}, mesaj || "Bu defter kilitli. Açmak için kodu gir."),
      girdi, ileti, unuttum,
      h("div", { class: "dialog-buttons" },
        h("button", { class: "btn ghost kilit-unuttum", type: "button", onTap: () => { unuttum.hidden = !unuttum.hidden; } }, "Kodu unuttum"),
        h("button", { class: "btn", type: "button", onTap: () => { closeModal(); sonuc(false); } }, "Vazgeç"),
        h("button", { class: "btn primary", type: "button", onTap: dene }, zorla && !acikSay ? "Onayla" : "Aç")));
    openModal(pencere, { onClose: () => sonuc(false) });
    // Arka plandan dönüşteki kilit perdesinin (app.js) üstünde dursun.
    const kok = pencere.closest(".modal-backdrop");
    if (kok) kok.classList.add("kilit-ustte");
    setTimeout(() => girdi.focus(), 60);
  });
}

/** Kilit kur: kod iki kez, unutma uyarısı. */
export function kilitKur(notebookId) {
  const notebook = store.notebook(notebookId);
  if (!notebook) return;
  const kod1 = kodGirdisi("Kod (4–6 rakam)");
  const kod2 = kodGirdisi("Kodu tekrar yaz");
  const ileti = h("p", { class: "kilit-ileti", role: "alert" });
  const kaydet = async () => {
    const a = kod1.value.trim(), b = kod2.value.trim();
    if (!kodGecerli(a)) { ileti.textContent = "Kod 4–6 rakam olmalı."; return; }
    if (a !== b) { ileti.textContent = "İki kod aynı değil."; kod2.value = ""; kod2.focus(); return; }
    try {
      const tuz = b64(crypto.getRandomValues(new Uint8Array(16)));
      const ozet = await ozetAl(a, tuz, TUR);
      store.mutate(notebookId, (n) => { n.kilit = { surum: 1, tuz, ozet, tur: TUR }; }, true);
      acik.delete(notebookId);
      closeModal();
      toast("Defter kilitlendi");
    } catch (e) { ileti.textContent = e.message; }
  };
  kod2.addEventListener("keydown", (e) => { if (e.key === "Enter") kaydet(); });
  openModal(h("div", { class: "dialog kilit-pencere" },
    h("h3", {}, "Defteri Kilitle"),
    h("p", {}, `"${notebook.title}" açılırken kod sorulsun. Rafta kapağın altı, aramada yazıları görünmez.`),
    kod1, kod2, ileti,
    h("p", { class: "kilit-not uyari" }, "Kodu unutursan kilidi açmanın yolu yok: tek çare şimdi alacağın bir yedek. Bu gerçek şifreleme değil, yalnız gizlilik kapağı (bkz. Ayarlar)."),
    h("div", { class: "dialog-buttons" },
      h("button", { class: "btn", type: "button", onTap: closeModal }, "Vazgeç"),
      h("button", { class: "btn primary", type: "button", onTap: kaydet }, "Kilitle"))));
  setTimeout(() => kod1.focus(), 60);
}

/** Kilidi kaldır: kod istenir (bu oturumda açılmış olsa da). */
export async function kilitKaldir(notebookId) {
  const notebook = store.notebook(notebookId);
  if (!kilitli(notebook)) return;
  acik.delete(notebookId);   // kod yeniden sorulsun
  const ok = await kilitAc(notebook);
  if (!ok) return;
  store.mutate(notebookId, (n) => { delete n.kilit; }, true);
  toast("Kilit kaldırıldı");
}

/** Bu oturumda açılmış defteri hemen yeniden kilitler (kod yeniden sorulur). */
export function simdiKilitle(notebookId) {
  acik.delete(notebookId);
}
