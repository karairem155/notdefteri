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
import { h, svgIcon, toast } from "./ui.js";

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
      oynatici.cubuk = h("div", { class: "ses-cubuk", role: "group", "aria-label": "Sesli not oynatıcısı" }, dugme, cizgi, sure, hiz, kapat);
      oynatici.cubuk._ogeler = { dugme, sure, cizgi, hiz };
      c.editorBody().append(oynatici.cubuk);
    }
    clearInterval(oynatici.zamanlayici);
    const guncelle = () => {
      if (!oynatici.cubuk) return;
      const { dugme, sure, cizgi } = oynatici.cubuk._ogeler;
      const toplam = isFinite(a.duration) ? a.duration : ((sesNesnesi(oynatici.id) || {}).duration || 0);
      sure.textContent = `${c.formatDuration(Math.floor(a.currentTime))} / ${c.formatDuration(Math.round(toplam))}`;
      if (toplam && document.activeElement !== cizgi) cizgi.value = String(Math.round((a.currentTime / toplam) * 1000));
      dugme.classList.toggle("caliyor", !a.paused);
      stage.querySelectorAll(".placed[data-ses]").forEach((el) => el.classList.toggle("playing", el.dataset.ses === oynatici.id && !a.paused));
      inkleriCiz();
    };
    guncelle();
    oynatici.zamanlayici = setInterval(guncelle, 200);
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
        const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
        if (!blob.size) { toast("Kayıt boş kaldı"); return; }
        const asset = await store.importAsset(blob, "sesli-not." + (blob.type.includes("mp4") ? "m4a" : "webm"));
        const page = c.selectedPage();
        const object = { id: rec._kimlik, kind: "audio", asset, rect: c.centeredRect(page, 190, 48), rotation: 0, z: c.maxZ(page) + 1, duration: Math.round((Date.now() - startedAt) / 1000) };
        c.nesneAdimi(page.id);
        store.updatePage(notebookId, page.id, (p) => { p.objects.push(object); });
        c.touchPage(page);
        c.renderStage();
        const esli = c.nb().pages.some((p) => (p.strokes || []).some((st) => st.ses === object.id));
        toast(esli ? "Sesli not eklendi: kayıt sırasında yazdığın bir çizgiye parmakla dokun, o an çalsın" : "Sesli not sayfaya eklendi");
      };
      rec.start();
      c.kayitAyarla(rec);
      c.renderBench();
      toast("Kayıt başladı; durdurmak için mikrofona tekrar dokun");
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
  }

  return { oynatici, sesNesnesi, inkleriCiz, sesHizi, hizYazisi, sesHiziDegistir, sesiCal, sesiKapat, baslat, strokeEtiketi, soluk, toggleAudioNote, sesleYaz, kapat };
}
