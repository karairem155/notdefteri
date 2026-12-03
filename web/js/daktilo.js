// Daktilo belgesi (15.3): klavyeyle yazılan, sayfalara satır satır akan metin.
//
// Belge defterin içinde: nb.daktiloBelgeleri = [{ id, metin, tarih }]. Metin yazma penceresinde yazılır;
// "Sayfalara Diz" deyince sayfa genişliğine göre satırlara sarılır ve sayfa sayfa dağıtılır. Her sayfada
// tek bir kilitli yazı nesnesi (daktilo: true) durur, sayfa `daktilo: { belge, parca, nesne, iz }` taşır
// (nesne: yazı nesnesinin kimliği, iz: dizilen parçanın izi; bkz. moduller-veri.js). Yazı nesnesi
// sıradan yazı olduğu için önizleme, arama, dışa aktarma ve yazdırma ek kod istemez; sayfanın üstüne
// kalemle de yazılabilir (çizimler yeniden dizmede yerinde kalır).
//
// Yeniden dizme: belgenin var olan sayfaları sırayla yeniden kullanılır, gerekirse sona sayfa eklenir;
// artan sayfa daktilo yazısından başka hiçbir içeriği yoksa silinir, varsa yazısı kalkar, sayfa kalır.
//
// Editörden gelen ctx: { notebookId, seciliSayfa(), sayfayaGit(id), yenile(), gecmisTemizle(ids) }

import { store, uid, newPage } from "./store.js";
import { surumAl } from "./surum.js";
import { h, toast } from "./ui.js";
import { levhaAc, mdlGrup } from "./levha.js";
import { DAKTILO, daktiloSayfalari, daktiloDiziUygula, daktiloBelgeSayfalari, daktiloSayfalardanMetin, daktiloElleDegisti } from "./moduller-veri.js";

const defter = (ctx) => store.notebook(ctx.notebookId);

/** Daktilo yazı tipiyle metin genişliği (sayfa birimi = CSS pikseli). */
function olcucu() {
  const c = document.createElement("canvas").getContext("2d");
  c.font = `${DAKTILO.boyut}px ${DAKTILO.yazi}`;
  return (t) => c.measureText(t).width;
}

/**
 * Belgeyi sayfalara dizer. Yeni belgede `sonra` sayfasının arkasına eklenir.
 * Yeniden dizme Geri Al'a girmez (birden çok sayfa değişir, sayfa eklenip silinebilir): onun yerine
 * değiştirmeden ÖNCE defterin bir kopyası Sürüm Geçmişi'ne alınır. Döner: { ilk, degisen, surum }.
 */
export function daktiloDiz(notebookId, belgeId, metin, { sonra = null, olcu = olcucu() } = {}) {
  const n = store.notebook(notebookId);
  if (!n) return { ilk: null, degisen: [], surum: false };
  // Belgenin sayfası varsa yazılar değişecek: önceki hâl Sürüm Geçmişi'ne (anlık klondan, bekletmeden).
  const surum = daktiloBelgeSayfalari(n.pages, belgeId).length > 0;
  if (surum) surumAl(structuredClone(n), { zorla: true, neden: "daktilo yeniden dizilmeden önce" }).catch(() => {});
  let sonuc = { ilk: null, degisen: [] };
  store.mutate(notebookId, (d) => {
    sonuc = daktiloDiziUygula(d, belgeId, metin, { sonra, olcu, yeniSayfa: (size) => newPage({ size }), yeniId: uid });
  }, true);
  return { ...sonuc, surum };
}

/**
 * Yazma penceresi. Seçili sayfa bir daktilo sayfasıysa onun belgesi açılır; değilse yeni belge, seçili
 * sayfanın arkasına.
 *
 * - Belge kaydı defterde yoksa (sayfa başka defterden taşındı): metin sayfalardan geri kurulur ve aynı
 *   belge kimliğiyle sürer; sayfadaki yazı yeni bir belgeyle ezilmez.
 * - Sayfalardaki yazı kilit açılıp elle değiştirildiyse uyarılır; istenirse pencereye sayfalardaki yazı alınır.
 */
export function daktiloAc(ctx) {
  const n = defter(ctx);
  if (!n) return;
  const secili = n.pages.find((p) => p.id === ctx.seciliSayfa());
  const belgeId = secili && secili.daktilo ? secili.daktilo.belge : null;
  const belge = belgeId && (n.daktiloBelgeleri || []).find((b) => b.id === belgeId);
  const sayfalardan = belgeId ? daktiloSayfalardanMetin(n.pages, belgeId) : "";
  const geriKuruldu = !!belgeId && !belge;
  const elleDegisti = !!belge && daktiloElleDegisti(n.pages, belgeId);
  const alan = h("textarea", { class: "mdl-giris daktilo-metin", rows: "16", spellcheck: "true", placeholder: "Yazmaya başla", "aria-label": "Belge metni", style: { fontFamily: DAKTILO.yazi } });
  alan.value = belge ? belge.metin : sayfalardan;
  const olcu = olcucu();
  const sayac = h("div", { class: "mdl-not daktilo-sayac", "aria-live": "polite" });
  const say = () => {
    const kelime = (alan.value.match(/\S+/g) || []).length;
    const sayfa = daktiloSayfalari(alan.value, (secili || n.pages[0]).size, olcu).length;
    sayac.textContent = `${kelime} kelime · ${sayfa} sayfa`;
  };
  alan.addEventListener("input", say);
  say();
  let uyari = null;
  if (geriKuruldu) {
    uyari = h("p", { class: "mdl-not daktilo-uyari" }, "Bu belgenin metni sayfalardaki yazıdan geri getirildi.");
  } else if (elleDegisti) {
    const al = h("button", { class: "mdl-metin-dugme", type: "button", onTap: () => { alan.value = sayfalardan; say(); uyari.replaceChildren("Sayfalardaki yazı alındı. Sayfalara Diz deyince bu metin dizilir."); } }, "Sayfalardaki yazıyı al");
    uyari = h("div", { class: "mdl-not daktilo-uyari" },
      h("p", {}, "Sayfalardaki yazı elle değiştirilmiş. Sayfalara Diz bu penceredeki metni dizer, sayfalardaki değişiklik kaybolur."),
      al);
  }
  const diz = () => {
    const id = belgeId || uid();
    const { ilk, degisen, surum } = daktiloDiz(ctx.notebookId, id, alan.value, { sonra: secili ? secili.id : null, olcu });
    kapat();
    // Değişen sayfaların Geri Al geçmişi eski yazıya dönmesin (komşu sayfalarla tutarsız metin): temizlenir.
    if (ctx.gecmisTemizle) ctx.gecmisTemizle(degisen);
    ctx.yenile();
    if (ilk && !belgeId) ctx.sayfayaGit(ilk);
    if (surum && !bildirimGoruldu()) {
      bildirimGorulduYaz();
      toast("Belge yeniden dizildi. Geri Al bunu geri almaz; önceki hâli Sürüm Geçmişi'nde.", 5200);
    } else toast(belgeId ? "Belge yeniden dizildi" : "Belge sayfalara dizildi");
  };
  alan.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); diz(); } });
  const govde = h("div", { class: "daktilo-govde" },
    uyari,
    mdlGrup(alan),
    sayac,
    h("div", { class: "mdl-dugmeler" },
      h("button", { class: "mdl-ikinci-dugme", type: "button", onTap: () => kapat() }, "Vazgeç"),
      h("button", { class: "mdl-ana-dugme", type: "button", onTap: diz }, "Sayfalara Diz")));
  const varOlan = !!belgeId;
  const kapat = levhaAc({ baslik: varOlan ? "Daktilo Belgesi" : "Yeni Daktilo Belgesi", alt: varOlan ? "Değişiklikler belgenin sayfalarına yeniden dizilir" : "Metin sayfa genişliğinde satır satır akar, sayfa dolunca yenisine geçer", yer: "orta", sinif: "daktilo-levha", govde });
  setTimeout(() => alan.focus(), 80);
}

// Yeniden dizmenin Geri Al'a girmediği bir kez söylenir (İpuçları ayarıyla aynı yerde tutulur).
function bildirimGoruldu() {
  const a = store.settings.ipuclari;
  return !!(a && a.gorulen && a.gorulen["daktilo-surum"]);
}
function bildirimGorulduYaz() {
  const a = store.settings.ipuclari || {};
  store.setSetting("ipuclari", { ...a, gorulen: { ...(a.gorulen || {}), "daktilo-surum": true }, kapali: !!a.kapali });
}
