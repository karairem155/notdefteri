// Ses: sesli not kaydı, oynatıcı çubuğu, oynatma hızı, yazıyla eşleşme (stroke.ses) ve Sesle yaz.
//
// editor.js'ten taşındı (davranış aynı). Editörün durumuna ctx üzerinden erişiyor; kayıt ve
// dikte nesneleri (recording, dinleyici) editörde duruyor, çünkü alt çubuk ve şerit onları okuyor.
//
// Sesle eşli not: kayıt sürerken yazılan çizgiler kaydın o anına bağlı (stroke.ses, stroke.t).
// Çalarken kaydın henüz gelmediği yerlerde yazılanlar soluk görünüyor, ses ilerledikçe
// koyulaşıyor; böylece "o sırada ne yazmışım" görülüyor. Kayıt sırasında yazılmış bir çizgiye
// parmakla dokununca ses o andan çalıyor (dokunuş editor.js'te, sesiCal'ı çağırıyor).

import { uid } from "./store.js";
import { h, svgIcon, toast, pickFile, popoverMenu } from "./ui.js";
import { dosyalariPaylas } from "./export.js";

// ---------- saf yardımcılar (test/ses-testi.mjs bunları kesip deniyor) ----------

const SES_UZANTILARI = { m4a: "audio/mp4", mp4: "audio/mp4", aac: "audio/aac", mp3: "audio/mpeg", wav: "audio/wav", caf: "audio/x-caf", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg", webm: "audio/webm", flac: "audio/flac", aif: "audio/aiff", aiff: "audio/aiff" };

/** İçe aktarılacak dosya ses mi? Tür boş gelebiliyor (iOS Dosyalar): uzantıya da bakılır. { tur, uzanti } ya da null. */
export function sesTuruBul(ad, tur) {
  const uzanti = (/\.([a-z0-9]+)$/i.exec(ad || "") || [])[1];
  const kucuk = uzanti ? uzanti.toLowerCase() : "";
  if (tur && /^audio\//i.test(tur)) return { tur, uzanti: kucuk || uzantiBul(tur) };
  // video/mp4 olarak gelen .m4a da ses sayılır; başka video değil.
  if (kucuk && SES_UZANTILARI[kucuk] && (!tur || tur === "application/octet-stream" || (tur === "video/mp4" && kucuk === "m4a"))) return { tur: SES_UZANTILARI[kucuk], uzanti: kucuk };
  return null;
}

/** Ses türünden dosya uzantısı (paylaşılan dosyanın adı için). */
export function uzantiBul(tur) {
  const t = (tur || "").toLowerCase();
  if (t.includes("mp4") || t.includes("m4a") || t.includes("aac")) return "m4a";
  if (t.includes("mpeg") || t.includes("mp3")) return "mp3";
  if (t.includes("wav")) return "wav";
  if (t.includes("ogg")) return "ogg";
  if (t.includes("flac")) return "flac";
  if (t.includes("aiff")) return "aiff";
  if (t.includes("caf")) return "caf";
  return "webm";
}

/** Paylaşılan dosyanın adı: içe aktarılan dosya kendi adıyla, kayıt "Sesli not 2026-12-03 14.05". */
export function paylasimAdi(nesne, tur, tarih = new Date()) {
  const uz = uzantiBul(tur);
  if (nesne && nesne.ad) {
    const kok = String(nesne.ad).replace(/\.[a-z0-9]+$/i, "").replace(/[\\/:*?"<>|]+/g, " ").trim() || "Ses";
    return kok + "." + uz;
  }
  const iki = (n) => String(n).padStart(2, "0");
  return `Sesli not ${tarih.getFullYear()}-${iki(tarih.getMonth() + 1)}-${iki(tarih.getDate())} ${iki(tarih.getHours())}.${iki(tarih.getMinutes())}.${uz}`;
}

/** Sesli okuma için metni cümlelere böler (iOS uzun metni yarıda kesiyor); her parça en çok `enCok` harf. */
export function metniParcala(metin, enCok = 180) {
  const temiz = String(metin || "").replace(/\[[ xX✓]\]\s*/g, "").replace(/\s+/g, " ").trim();
  if (!temiz) return [];
  const cumleler = temiz.match(/[^.!?…;:]+[.!?…;:]*\s*/g) || [temiz];
  const parcalar = [];
  let birikim = "";
  const at = (s) => { const t = s.trim(); if (t) parcalar.push(t); };
  for (const c of cumleler) {
    if (c.length > enCok) {
      at(birikim); birikim = "";
      // Uzun cümle: kelime sınırından bölünür.
      let kalan = c;
      while (kalan.length > enCok) {
        let kes = kalan.lastIndexOf(" ", enCok);
        if (kes < enCok / 3) kes = enCok;
        at(kalan.slice(0, kes)); kalan = kalan.slice(kes);
      }
      birikim = kalan;
    } else if ((birikim + c).length > enCok) { at(birikim); birikim = c; }
    else birikim += c;
  }
  at(birikim);
  return parcalar;
}

/** Sesler: Türkçe olanlar başta (cihazın kendi sesi önce), sonra öbürleri ada göre. */
export function sesleriSirala(sesler) {
  const tr = (v) => /^tr(-|_|$)/i.test(v.lang || "");
  return [...(sesler || [])].sort((a, b) => (tr(b) - tr(a)) || ((b.localService ? 1 : 0) - (a.localService ? 1 : 0)) || String(a.name).localeCompare(String(b.name), "tr"));
}

/** Transkriptte o anki satır: başlangıcı `ms`'yi geçmemiş son parça (yoksa -1). */
export function etkinSatir(transkript, ms) {
  let bulunan = -1;
  for (let i = 0; i < (transkript || []).length; i++) { if (transkript[i].t <= ms) bulunan = i; else break; }
  return bulunan;
}

/** Konuşma tanıma sonuçlarını zamanlı parçalara işler. Durum: { parcalar, gecici:{t,metin}|null }. */
export function tanimaSonucuIsle(durum, sonuclar, baslangic, simdi) {
  let gecici = "";
  for (const r of sonuclar) {
    const metin = String(r.metin || "").trim();
    if (!durum.gecici) durum.gecici = { t: Math.max(0, simdi - baslangic), metin: "" };
    if (r.kesin) {
      if (metin) durum.parcalar.push({ t: durum.gecici.t, metin });
      durum.gecici = null;
    } else gecici += (gecici ? " " : "") + metin;
  }
  if (gecici) { if (!durum.gecici) durum.gecici = { t: Math.max(0, simdi - baslangic), metin: "" }; durum.gecici.metin = gecici; }
  return durum;
}

/** Konuşma tanıma bu tarayıcıda var mı (iPad Safari: webkitSpeechRecognition). */
export function tanimaVar() { return !!(window.SpeechRecognition || window.webkitSpeechRecognition); }

// ---------- sesli okuma (speechSynthesis) ----------

const OKUMA_HIZLARI = [0.75, 1, 1.25, 1.5, 2];
let okuma = null;   // { parcalar, sira, cubuk, store, bitti }

function okumaHizi(store) { const v = Number(store.settings.okumaHizi); return OKUMA_HIZLARI.includes(v) ? v : 1; }
function okumaSesleri() { try { return sesleriSirala(window.speechSynthesis.getVoices()); } catch (_) { return []; } }
function okumaSesi(store) {
  const sesler = okumaSesleri();
  const kayitli = store.settings.okumaSesi && sesler.find((v) => v.voiceURI === store.settings.okumaSesi);
  return kayitli || sesler.find((v) => /^tr(-|_|$)/i.test(v.lang || "")) || null;
}

/** Okuma çubuğunu kapatır, konuşmayı keser. */
export function okumayiDurdur() {
  if (!okuma) return;
  okuma.bitti = true;
  try { window.speechSynthesis.cancel(); } catch (_) { /* yok */ }
  if (okuma.cubuk) okuma.cubuk.remove();
  okuma = null;
}

function okumaParcasi() {
  if (!okuma || okuma.bitti) return;
  const o = okuma;
  if (o.sira >= o.parcalar.length) { okumayiDurdur(); return; }
  const soz = new SpeechSynthesisUtterance(o.parcalar[o.sira]);
  const ses = okumaSesi(o.store);
  if (ses) { soz.voice = ses; soz.lang = ses.lang; } else soz.lang = "tr-TR";
  soz.rate = okumaHizi(o.store);
  const benim = (o.nesil = (o.nesil || 0) + 1);
  soz.onend = () => { if (okuma !== o || o.nesil !== benim || o.bitti) return; o.sira++; okumaCubuguGuncelle(); okumaParcasi(); };
  // Kendi kesmelerimiz (durdur, hız/ses değişimi) yukarıdaki denetimde eleniyor: buraya gelen
  // interrupted/canceled dışarıdan (sistem, başka ses) — çubuk takılı kalmasın, sessizce kapanır.
  soz.onerror = (e) => { if (okuma !== o || o.nesil !== benim || o.bitti) return; if (e.error !== "interrupted" && e.error !== "canceled") toast("Sesli okuma durdu"); okumayiDurdur(); };
  window.speechSynthesis.speak(soz);
  okumaCubuguGuncelle();
}

/** Hız ya da ses değişince bulunulan cümleden yeniden başlar. */
function okumayiYenidenBaslat() {
  if (!okuma) return;
  okuma.nesil = (okuma.nesil || 0) + 1;
  try { window.speechSynthesis.cancel(); } catch (_) { /* yok */ }
  setTimeout(okumaParcasi, 60);
}

function okumaCubuguGuncelle() {
  if (!okuma || !okuma.cubuk) return;
  const { durum, hiz, sesAd } = okuma.cubuk._ogeler;
  durum.textContent = `${Math.min(okuma.sira + 1, okuma.parcalar.length)} / ${okuma.parcalar.length}`;
  hiz.textContent = String(okumaHizi(okuma.store)).replace(".", ",") + "×";
  const ses = okumaSesi(okuma.store);
  sesAd.textContent = ses ? ses.name.replace(/\s*\(.*\)$/, "") : "Türkçe";
}

/**
 * Metni Türkçe sesle okur (cihazın speechSynthesis'i). Ekranın altında küçük bir çubuk:
 * cümle sırası, ses seçimi, hız (0,75–2×), durdur. Hız ve ses ayarda hatırlanır.
 */
export function sesliOku(metin, store) {
  if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") { toast("Bu cihazda sesli okuma yok"); return false; }
  const parcalar = metniParcala(metin);
  if (!parcalar.length) { toast("Okunacak metin yok"); return false; }
  okumayiDurdur();
  okuma = { parcalar, sira: 0, store, bitti: false, nesil: 0 };
  const durum = h("span", { class: "ses-okuma-durum" }, "");
  const hiz = h("button", { class: "ses-okuma-hiz", type: "button", "aria-label": "Okuma hızı (dokununca değişir)", onTap: () => {
    store.setSetting("okumaHizi", OKUMA_HIZLARI[(OKUMA_HIZLARI.indexOf(okumaHizi(store)) + 1) % OKUMA_HIZLARI.length]);
    okumaCubuguGuncelle(); okumayiYenidenBaslat();
  } }, "1×");
  const sesAd = h("span", { class: "ses-okuma-ad" }, "");
  const sesDugme = h("button", { class: "ses-okuma-ses", type: "button", "aria-label": "Okuyan sesi seç", onTap: () => {
    const sesler = okumaSesleri();
    if (!sesler.length) { toast("Cihazda seçilecek ses bulunamadı"); return; }
    const secili = okumaSesi(store);
    const trler = sesler.filter((v) => /^tr(-|_|$)/i.test(v.lang || ""));
    const digerleri = sesler.filter((v) => !/^tr(-|_|$)/i.test(v.lang || ""));
    const satir = (v) => ({ title: v.name + (secili && secili.voiceURI === v.voiceURI ? "  ✓" : ""), onSelect: () => { store.setSetting("okumaSesi", v.voiceURI); okumaCubuguGuncelle(); okumayiYenidenBaslat(); } });
    popoverMenu(sesDugme.getBoundingClientRect(), [
      trler.length ? { bolum: "Türkçe" } : null, ...trler.map(satir),
      digerleri.length ? { bolum: "Diğer diller" } : null, ...digerleri.slice(0, 40).map(satir)
    ], { title: "Okuyan ses" });
  } }, svgIcon("audio", 16), sesAd);
  const kapat = h("button", { class: "ses-okuma-kapat", type: "button", "aria-label": "Sesli okumayı durdur", onTap: okumayiDurdur }, svgIcon("close", 16));
  okuma.cubuk = h("div", { class: "ses-okuma", role: "group", "aria-label": "Sesli okuma" },
    h("span", { class: "ses-okuma-simge", "aria-hidden": "true" }, svgIcon("wave", 18)),
    h("span", { class: "ses-okuma-metin" }, h("b", {}, "Sesli okunuyor"), durum), sesDugme, hiz, kapat);
  okuma.cubuk._ogeler = { durum, hiz, sesAd };
  document.body.append(okuma.cubuk);
  try { window.speechSynthesis.cancel(); } catch (_) { /* yok */ }
  // iOS'ta sesler geç geliyor: gelince ad güncellenir.
  try { window.speechSynthesis.addEventListener("voiceschanged", okumaCubuguGuncelle, { once: true }); } catch (_) { /* eski */ }
  okumaParcasi();
  return true;
}

/**
 * @param {object} c - editör bağlamı:
 *   store, notebookId, nb(), inks (Map), stage(), editorBody(), selectedPage(), centeredRect(page,w,h), maxZ(page),
 *   nesneAdimi(pageId), adimiGeriCek(pageId, adim), touchPage(page), renderStage(), renderBench(), renderBanner(),
 *   addText(todo), yaziTipi, yaziRengi(), formatDuration(sn),
 *   kayit() / kayitAyarla(rec)        — sesli not kaydı (MediaRecorder) editörde
 *   dinleyici() / dinleyiciAyarla(t)  — Sesle yaz konuşma tanıması editörde
 */
export function sesKur(c) {
  const { store, notebookId } = c;
  const oynatici = { audio: new Audio(), id: null, zamanlayici: 0, cubuk: null };
  oynatici.audio.preload = "auto";
  // Kaydedilip/içe aktarılıp sayfaya henüz konmamış ses dosyaları: o arada çalışan temizlik silmesin.
  const bekleyenVarliklar = new Set();
  const varlikKorumasiniBirak = store.varlikKoru(() => bekleyenVarliklar);
  /** Dosyayı varlık olarak kaydeder; sayfaya konana dek korunur (bitince `birak()` çağrılır). */
  async function varlikKaydet(blob, ad) {
    const asset = await store.importAsset(blob, ad);
    bekleyenVarliklar.add(asset);
    return { asset, birak: () => bekleyenVarliklar.delete(asset) };
  }

  function sesNesnesi(id) {
    for (const p of c.nb().pages) { const o = (p.objects || []).find((x) => x.id === id && x.kind === "audio"); if (o) return o; }
    return null;
  }

  function inkleriCiz() { for (const ink of c.inks.values()) ink.redraw(); }

  // Oynatma hızı: 0,5× / 1× / 1,5× / 2×, dokundukça döner; son seçilen ayarda (sesHizi) hatırlanır.
  const HIZLAR = [0.5, 1, 1.5, 2];
  function sesHizi() { const v = Number(store.settings.sesHizi); return HIZLAR.includes(v) ? v : 1; }
  function hizYazisi(v) { return String(v).replace(".", ",") + "×"; }
  function hiziUygula() {
    const v = sesHizi();
    oynatici.audio.defaultPlaybackRate = v;
    oynatici.audio.playbackRate = v;
    for (const el of c.stage().querySelectorAll(".ses-hiz")) el.textContent = hizYazisi(v);
    if (oynatici.cubuk) oynatici.cubuk._ogeler.hiz.textContent = hizYazisi(v);
  }
  function sesHiziDegistir() {
    store.setSetting("sesHizi", HIZLAR[(HIZLAR.indexOf(sesHizi()) + 1) % HIZLAR.length]);
    hiziUygula();
  }

  async function sesiCal(id, saniye = 0) {
    const nesne = sesNesnesi(id);
    if (!nesne) { toast("Bu çizginin ses kaydı silinmiş"); return; }
    if (oynatici.id !== id) {
      const url = await store.assetURL(nesne.asset);
      if (!url) { toast("Ses dosyası bulunamadı"); return; }
      oynatici.audio.src = url;
      oynatici.id = id;
    }
    const baslat = () => {
      try { oynatici.audio.currentTime = Math.max(0, saniye); } catch (_) { /* meta gelmediyse baştan */ }
      hiziUygula();   // yeni kaynak yüklenince hız 1'e dönüyor
      oynatici.audio.play().catch(() => toast("Ses çalınamadı"));
    };
    if (oynatici.audio.readyState >= 1) baslat(); else oynatici.audio.addEventListener("loadedmetadata", baslat, { once: true });
    oynaticiCubugu();
  }

  function sesiKapat() {
    oynatici.audio.pause();
    oynatici.id = null;
    clearInterval(oynatici.zamanlayici);
    if (oynatici.cubuk) { oynatici.cubuk.remove(); oynatici.cubuk = null; }
    transkriptAcKapa(false);
    c.stage().querySelectorAll(".placed.audio.playing").forEach((el) => el.classList.remove("playing"));
    inkleriCiz();
  }

  function oynaticiCubugu() {
    const a = oynatici.audio;
    const stage = c.stage();
    if (!oynatici.cubuk) {
      const dugme = h("button", { class: "ses-cal", type: "button", "aria-label": "Çal / durdur", onTap: () => { if (a.paused) a.play().catch(() => {}); else a.pause(); } }, svgIcon("play", 18));
      const sure = h("span", { class: "ses-sure" }, "0:00");
      const cizgi = h("input", { type: "range", class: "ses-cizgi", min: "0", max: "1000", value: "0", "aria-label": "Kayıtta ilerle" });
      cizgi.addEventListener("input", () => { if (a.duration && isFinite(a.duration)) a.currentTime = (cizgi.value / 1000) * a.duration; inkleriCiz(); });
      const kapat = h("button", { class: "ses-kapat", type: "button", "aria-label": "Oynatıcıyı kapat", onTap: sesiKapat }, svgIcon("close", 16));
      const hiz = h("button", { class: "ses-hiz-cubuk", type: "button", "aria-label": "Oynatma hızı (dokununca değişir)", onTap: sesHiziDegistir }, hizYazisi(sesHizi()));
      // Kaydın yazıya dökülmüş hâli (varsa) ve dosya olarak paylaşma.
      const yazi = h("button", { class: "ses-cubuk-ek ses-yazi-dugme", type: "button", "aria-label": "Kaydın yazısı", "aria-pressed": "false", onTap: () => transkriptAcKapa() }, svgIcon("list", 17));
      const paylas = h("button", { class: "ses-cubuk-ek", type: "button", "aria-label": "Kaydı dosya olarak paylaş", onTap: () => sesiPaylas(oynatici.id) }, svgIcon("share", 17));
      oynatici.cubuk = h("div", { class: "ses-cubuk", role: "group", "aria-label": "Sesli not oynatıcısı" }, dugme, cizgi, sure, hiz, yazi, paylas, kapat);
      oynatici.cubuk._ogeler = { dugme, sure, cizgi, hiz, yazi, paylas };
      c.editorBody().append(oynatici.cubuk);
    }
    // Başka kayda geçilince yazı düğmesi ve listesi o kayda göre.
    const simdiki = sesNesnesi(oynatici.id);
    const yaziVar = !!(simdiki && Array.isArray(simdiki.transkript) && simdiki.transkript.length);
    oynatici.cubuk._ogeler.yazi.hidden = !yaziVar;
    if (oynatici.liste && (oynatici.liste._id !== oynatici.id || !yaziVar)) transkriptAcKapa(false);
    clearInterval(oynatici.zamanlayici);
    const guncelle = () => {
      if (!oynatici.cubuk) return;
      const { dugme, sure, cizgi } = oynatici.cubuk._ogeler;
      const toplam = isFinite(a.duration) ? a.duration : ((sesNesnesi(oynatici.id) || {}).duration || 0);
      sure.textContent = `${c.formatDuration(Math.floor(a.currentTime))} / ${c.formatDuration(Math.round(toplam))}`;
      if (toplam && document.activeElement !== cizgi) cizgi.value = String(Math.round((a.currentTime / toplam) * 1000));
      dugme.classList.toggle("caliyor", !a.paused);
      transkriptVurgula();
      stage.querySelectorAll(".placed[data-ses]").forEach((el) => el.classList.toggle("playing", el.dataset.ses === oynatici.id && !a.paused));
      inkleriCiz();
    };
    guncelle();
    oynatici.zamanlayici = setInterval(guncelle, 200);
  }

  // ---------- kaydın yazısı (transkript) listesi ----------
  // Oynatıcının üstünde açılan liste: her satır kaydın bir anı; dokununca ses oradan çalar,
  // çalarken o anki satır vurgulanır.

  function transkriptAcKapa(ac = !oynatici.liste) {
    if (oynatici.liste) { oynatici.liste.remove(); oynatici.liste = null; }
    if (oynatici.cubuk) {
      oynatici.cubuk._ogeler.yazi.setAttribute("aria-pressed", String(!!ac));
      oynatici.cubuk.classList.toggle("yazi-acik", !!ac);
    }
    if (!ac || !oynatici.cubuk) return;
    const nesne = sesNesnesi(oynatici.id);
    const parcalar = (nesne && nesne.transkript) || [];
    if (!parcalar.length) return;
    const satirlar = parcalar.map((p, i) => h("button", { class: "ses-yazi-satir", type: "button", "data-i": String(i), onTap: () => {
      const a = oynatici.audio;
      try { a.currentTime = Math.max(0, p.t / 1000 - 0.3); } catch (_) { /* meta yok */ }
      if (a.paused) a.play().catch(() => {});
      transkriptVurgula(true);
      inkleriCiz();
    } }, h("span", { class: "ses-yazi-an" }, c.formatDuration(Math.floor(p.t / 1000))), h("span", { class: "ses-yazi-metin" }, p.metin)));
    oynatici.liste = h("div", { class: "ses-yazi", role: "list", "aria-label": "Kaydın yazısı" },
      h("div", { class: "ses-yazi-baslik" }, "Kaydın yazısı", h("span", {}, `${parcalar.length} bölüm`)),
      h("div", { class: "ses-yazi-govde" }, ...satirlar));
    oynatici.liste._id = oynatici.id;
    oynatici.liste._son = -2;
    c.editorBody().append(oynatici.liste);
    transkriptVurgula(true);
  }

  function transkriptVurgula(kaydir = false) {
    const liste = oynatici.liste;
    if (!liste) return;
    const nesne = sesNesnesi(oynatici.id);
    const i = etkinSatir((nesne && nesne.transkript) || [], oynatici.audio.currentTime * 1000 + 400);
    if (i === liste._son && !kaydir) return;
    liste._son = i;
    for (const el of liste.querySelectorAll(".ses-yazi-satir")) el.classList.toggle("etkin", Number(el.dataset.i) === i);
    const el = liste.querySelector(".ses-yazi-satir.etkin");
    if (el) { const g = liste.querySelector(".ses-yazi-govde"); g.scrollTop = Math.max(0, el.offsetTop - g.clientHeight / 2 + el.offsetHeight / 2); }
  }

  /** Kaydı dosya olarak paylaşır (iPad: paylaşım sayfası; yoksa indirilir). */
  async function sesiPaylas(id) {
    const nesne = sesNesnesi(id);
    if (!nesne) { toast("Ses kaydı bulunamadı"); return; }
    const blob = await store.assetBlob(nesne.asset);
    if (!blob) { toast("Ses dosyası bulunamadı"); return; }
    const tur = (blob.type || "audio/mp4").split(";")[0];
    const dosya = new File([blob], paylasimAdi(nesne, tur), { type: tur });
    await dosyalariPaylas([dosya], "Sesli not");
  }

  /** Dosyanın süresi (saniye); okunamazsa 0. */
  function sesSuresi(blob) {
    return new Promise((resolve) => {
      const a = new Audio();
      const url = URL.createObjectURL(blob);
      let bitti = false;
      const son = (sn) => { if (bitti) return; bitti = true; URL.revokeObjectURL(url); resolve(isFinite(sn) && sn > 0 ? Math.round(sn) : 0); };
      a.preload = "metadata";
      a.onloadedmetadata = () => son(a.duration);
      a.onerror = () => son(0);
      setTimeout(() => son(0), 5000);
      a.src = url;
    });
  }

  /** Ses dosyası içe aktarma (m4a, mp3, wav…): sayfaya oynatılabilir ses notu olarak düşer. */
  async function sesDosyasiEkle(verilen = null) {
    const dosya = verilen || await pickFile("file-audio");
    if (!dosya) return;
    const bulunan = sesTuruBul(dosya.name, dosya.type);
    if (!bulunan) { toast("Bu dosya bir ses dosyası değil"); return; }
    // Türü boş gelen dosyaya uzantıdan tür verilir: oynatıcı ve paylaşım doğru türü görsün.
    const blob = dosya.type === bulunan.tur ? dosya : new Blob([dosya], { type: bulunan.tur });
    const sure = await sesSuresi(blob);
    const sinama = document.createElement("audio");
    if (!sure && sinama.canPlayType && !sinama.canPlayType(bulunan.tur)) { toast("Bu ses biçimi bu cihazda çalınamıyor"); return; }
    const { asset, birak } = await varlikKaydet(blob, dosya.name || ("ses." + bulunan.uzanti));
    try {
      const page = c.selectedPage();
      const object = { id: uid(), kind: "audio", asset, rect: c.centeredRect(page, 190, 48), rotation: 0, z: c.maxZ(page) + 1, duration: sure, ad: dosya.name || "" };
      c.nesneAdimi(page.id);
      store.updatePage(notebookId, page.id, (p) => { p.objects.push(object); });
      c.touchPage(page);
      c.renderStage();
      toast("Ses dosyası sayfaya eklendi");
    } finally { birak(); }
  }

  // ---------- kayıtta canlı yazı (konuşma tanıma) ----------
  // Ayar açıksa (sesTranskript) kayıt sürerken konuşulanlar zamanlarıyla yazıya dökülür ve
  // ses notunda (object.transkript = [{ t: ms, metin }]) saklanır. Tanıma yoksa ayar gizli.

  function canliKart() {
    if (!canli) return;
    if (!canli.kart) {
      canli.metin = h("div", { class: "ses-canli-metin" }, "");
      canli.sure = h("span", { class: "ses-canli-sure" }, "0:00");
      canli.kart = h("div", { class: "ses-canli", role: "status", "aria-live": "polite" },
        h("div", { class: "ses-canli-ust" }, h("span", { class: "ses-canli-nokta", "aria-hidden": "true" }), h("b", {}, "Kayıt ve canlı yazı"), canli.sure), canli.metin);
      c.editorBody().append(canli.kart);
    }
    const d = canli.durum;
    const son = d.parcalar.slice(-2).map((p) => p.metin).join(" ");
    const metin = (son + (d.gecici && d.gecici.metin ? " " + d.gecici.metin : "")).trim();
    canli.metin.textContent = metin || "Dinleniyor… konuştukça yazı burada görünür";
    canli.metin.classList.toggle("bos", !metin);
    canli.sure.textContent = c.formatDuration(Math.floor((Date.now() - canli.baslangic) / 1000));
  }

  let canli = null;   // { tanima, durum, baslangic, kart, durdu, zamanlayici }
  function canliYaziBaslat(rec) {
    const Tanima = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Tanima || !store.settings.sesTranskript || c.dinleyici()) return;
    canli = { durum: { parcalar: [], gecici: null }, baslangic: rec._baslangic, durdu: false, kart: null };
    const o = canli;
    const kur = () => {
      const t = new Tanima();
      t.lang = "tr-TR";
      t.continuous = true;
      t.interimResults = true;
      t.onresult = (e) => {
        const sonuclar = [];
        for (let i = e.resultIndex; i < e.results.length; i++) sonuclar.push({ metin: e.results[i][0].transcript, kesin: e.results[i].isFinal });
        tanimaSonucuIsle(o.durum, sonuclar, o.baslangic, Date.now());
        canliKart();
      };
      t.onerror = (e) => {
        if (e.error === "not-allowed" || e.error === "service-not-allowed") {
          o.durdu = true;
          toast("Canlı yazı kullanılamıyor; ses kaydı sürüyor");
        } else if (e.error === "audio-capture") {
          // Mikrofonu alamadı: kayıt da aynı mikrofondan, sürdüğünü söylemek yanlış olabilir.
          o.durdu = true;
          toast("Canlı yazı mikrofona ulaşamadı; ses kaydı da sessiz kalmış olabilir");
        }
      };
      // Tanıma sessizlikte kendiliğinden bitiyor: kayıt sürdükçe yeniden başlatılır.
      // Ağ hatasında hızlı bir başlat-bit döngüsüne girmesin: 10 sn'de 6'dan çok yeniden başlarsa bırakılır.
      t.onend = () => {
        if (o.bitti) { o.bitti(); return; }
        if (o.durdu || canli !== o) return;
        const simdi = Date.now();
        o.yeniden = (o.yeniden || []).filter((z) => simdi - z < 10000);
        o.yeniden.push(simdi);
        if (o.yeniden.length > 6) { o.durdu = true; toast("Canlı yazı durdu; ses kaydı sürüyor"); return; }
        setTimeout(() => { if (!o.durdu && canli === o) { try { kur(); } catch (_) { o.durdu = true; } } }, 250);
      };
      o.tanima = t;
      t.start();
    };
    try { kur(); } catch (_) { canli = null; return; }
    // Tanıma mikrofonu kayıttan alırsa (iOS) kaydın ses izi susar ya da biter: canlı yazı durur,
    // kullanıcıya dürüstçe söylenir (kayıt sürüyor gibi görünüp sessiz kalmasın).
    const iz = rec.stream && rec.stream.getAudioTracks ? rec.stream.getAudioTracks()[0] : null;
    if (iz && iz.addEventListener) {
      const kesildi = (tur) => {
        if (canli !== o || o.durdu) return;
        o.durdu = true;
        try { o.tanima.abort(); } catch (_) { /* yok */ }
        if (o.metin) { o.metin.textContent = "Canlı yazı durdu"; o.metin.classList.add("bos"); }
        toast(tur === "ended" ? "Mikrofon kesildi: ses kaydı durdu; kaydı bitirmek için mikrofona dokun" : "Mikrofon sustu: canlı yazı durdu, ses kaydı sessiz kalabilir");
      };
      iz.addEventListener("mute", () => kesildi("mute"));
      iz.addEventListener("ended", () => kesildi("ended"));
    }
    canliKart();
    o.zamanlayici = setInterval(canliKart, 500);
  }

  /** Kayıt bitince: tanıma durur, son sonuçlar (en çok 1,5 sn) beklenir, parçalar döner. */
  function canliYaziBitir() {
    const o = canli;
    if (!o) return Promise.resolve(null);
    canli = null;
    clearInterval(o.zamanlayici);
    if (o.kart) o.kart.remove();
    return new Promise((resolve) => {
      let tamam = false;
      const son = () => {
        if (tamam) return; tamam = true;
        if (o.durum.gecici && o.durum.gecici.metin) o.durum.parcalar.push({ t: o.durum.gecici.t, metin: o.durum.gecici.metin.trim() });
        resolve(o.durum.parcalar);
      };
      o.bitti = son;
      o.durdu = true;
      try { o.tanima.stop(); } catch (_) { son(); }
      setTimeout(son, 1500);
    });
  }

  /** Editör kurulup sahne hazır olunca (eski yerinde) bir kez çağrılır. */
  function baslat() {
    try { oynatici.audio.preservesPitch = true; } catch (_) { /* eski tarayıcı */ }
    hiziUygula();
    oynatici.audio.addEventListener("ended", () => { c.stage().querySelectorAll(".placed.audio.playing").forEach((el) => el.classList.remove("playing")); inkleriCiz(); });
  }

  /** Mürekkep tuvali: kayıt sürerken çizgiye kaydın kimliği ve o anki milisaniyesi. */
  function strokeEtiketi() {
    const recording = c.kayit();
    return recording && recording.state === "recording" ? { ses: recording._kimlik, t: Date.now() - recording._baslangic } : null;
  }
  /** Mürekkep tuvali: çalan kaydın henüz gelmediği anda yazılmış çizgi soluk. */
  function soluk(stroke) {
    return !!(oynatici.id && stroke.ses === oynatici.id && stroke.t > oynatici.audio.currentTime * 1000);
  }

  /** Sesli not: mikrofona dokun → kayıt; tekrar dokun → sayfaya oynatılabilir bir not düşer. */
  async function toggleAudioNote() {
    const recording = c.kayit();
    if (recording) { recording.stop(); return; }
    if (!navigator.mediaDevices || !window.MediaRecorder) { toast("Bu tarayıcıda ses kaydı desteklenmiyor"); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks = [];
      const startedAt = Date.now();
      // Kayıt sürerken yazılan her çizgi bu kimlik ve kaydın o anki saniyesiyle işaretleniyor.
      rec._kimlik = uid();
      rec._baslangic = startedAt;
      rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        c.kayitAyarla(null);
        c.renderBench();
        const sure = Math.round((Date.now() - startedAt) / 1000);
        const transkript = await canliYaziBitir();
        const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
        if (!blob.size) { toast("Kayıt boş kaldı"); return; }
        const { asset, birak } = await varlikKaydet(blob, "sesli-not." + (blob.type.includes("mp4") ? "m4a" : "webm"));
        const page = c.selectedPage();
        const object = { id: rec._kimlik, kind: "audio", asset, rect: c.centeredRect(page, 190, 48), rotation: 0, z: c.maxZ(page) + 1, duration: sure };
        if (transkript && transkript.length) object.transkript = transkript;
        c.nesneAdimi(page.id);
        store.updatePage(notebookId, page.id, (p) => { p.objects.push(object); });
        birak();
        c.touchPage(page);
        c.renderStage();
        const esli = c.nb().pages.some((p) => (p.strokes || []).some((st) => st.ses === object.id));
        toast(esli ? "Sesli not eklendi: kayıt sırasında yazdığın bir çizgiye parmakla dokun, o an çalsın" : "Sesli not sayfaya eklendi");
      };
      rec.start();
      c.kayitAyarla(rec);
      c.renderBench();
      canliYaziBaslat(rec);
      toast(canli ? "Kayıt başladı, konuşulanlar yazıya dökülüyor; durdurmak için mikrofona tekrar dokun" : "Kayıt başladı; durdurmak için mikrofona tekrar dokun");
    } catch (error) {
      toast("Mikrofon açılamadı: " + error.message);
    }
  }

  /**
   * Sesle yaz: konuştukça yeni bir yazı kutusuna yazılıyor (Safari'nin konuşma tanıması, Türkçe).
   * Desteklenmiyorsa klavyedeki mikrofon düğmesine yönlendiriyor.
   */
  function sesleYaz() {
    const Tanima = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (c.dinleyici()) { c.dinleyici().stop(); return; }
    // Kayıtta canlı yazı aynı konuşma tanımasını kullanıyor: ikisi birden açılmaz.
    if (canli) { toast("Kayıtta canlı yazı sürerken Sesle yaz açılamıyor"); return; }
    if (!Tanima) {
      toast("Bu cihazda doğrudan dikte yok: yazı kutusu açtım, klavyedeki mikrofon düğmesiyle konuşabilirsin");
      c.addText(false);
      return;
    }
    const page = c.selectedPage();
    const object = { id: uid(), kind: "text", todo: false, text: "", font: c.yaziTipi, size: 24, color: c.yaziRengi(), rect: c.centeredRect(page, 320, 120), rotation: 0, z: c.maxZ(page) + 1 };
    // Dikte oturumu tek geri-al adımı: kutunun eklenmesi; ara sonuçlar adım değil.
    const adim = c.nesneAdimi(page.id);
    store.updatePage(notebookId, page.id, (p) => { p.objects.push(object); });
    c.renderStage();
    const tanima = new Tanima();
    tanima.lang = "tr-TR";
    tanima.continuous = true;
    tanima.interimResults = true;
    let kesin = "";
    const yaz = (metin) => {
      store.updatePage(notebookId, page.id, (p) => { const o = p.objects.find((x) => x.id === object.id); if (o) o.text = metin; });
      object.text = metin;
      c.touchPage(page);
      c.renderStage();
    };
    tanima.onresult = (e) => {
      let gecici = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const parca = e.results[i][0].transcript;
        if (e.results[i].isFinal) kesin += (kesin && !kesin.endsWith(" ") ? " " : "") + parca.trim();
        else gecici += parca;
      }
      yaz((kesin + (gecici ? " " + gecici : "")).trim());
    };
    const bitir = () => {
      c.dinleyiciAyarla(null);
      c.renderBanner();
      c.renderBench();
      if (!object.text.trim()) {
        // Boş kutu kalkıyor; adım hâlâ en üstteyse o da gider (yoksa Geri Al hiçbir şey yapmayan bir adım bulurdu).
        store.updatePage(notebookId, page.id, (p) => { p.objects = p.objects.filter((x) => x.id !== object.id); });
        c.adimiGeriCek(page.id, adim);
        c.renderStage();
        toast("Ses duyulmadı");
      }
    };
    tanima.onend = bitir;
    tanima.onerror = (e) => { toast(e.error === "not-allowed" ? "Mikrofon izni verilmedi" : "Dikte durdu: " + e.error); };
    try { tanima.start(); } catch (e) {
      store.updatePage(notebookId, page.id, (p) => { p.objects = p.objects.filter((x) => x.id !== object.id); });
      c.adimiGeriCek(page.id, adim);
      c.renderStage();
      toast("Dikte başlatılamadı");
      return;
    }
    c.dinleyiciAyarla(tanima);
    c.renderBanner();
    c.renderBench();
  }

  /** Editör kapanırken. */
  function kapat() {
    clearInterval(oynatici.zamanlayici);
    oynatici.audio.pause();
    const recording = c.kayit();
    if (recording) { try { recording.stop(); } catch (_) { /* yok sayılır */ } }
    transkriptAcKapa(false);
    okumayiDurdur();
    // Varlık koruması kaydın kendi onstop'u bitene dek sürsün (durdurulan kayıt hâlâ sayfaya yazılıyor).
    setTimeout(varlikKorumasiniBirak, 4000);
  }

  return { oynatici, sesNesnesi, inkleriCiz, sesHizi, hizYazisi, sesHiziDegistir, sesiCal, sesiKapat, baslat, strokeEtiketi, soluk, toggleAudioNote, sesleYaz, kapat,
    sesDosyasiEkle, sesiPaylas, sesliOku: (metin) => sesliOku(metin, store) };
}
