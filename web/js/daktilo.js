// Daktilo belgesi (15.3): klavyeyle yazılan, sayfalara satır satır akan metin.
//
// Belge defterin içinde: nb.daktiloBelgeleri = [{ id, metin, tarih }]. Metin yazma penceresinde yazılır;
// "Sayfalara Diz" deyince sayfa genişliğine göre satırlara sarılır ve sayfa sayfa dağıtılır. Her sayfada
// tek bir kilitli yazı nesnesi (daktilo: true) durur, sayfa `daktilo: { belge, parca }` taşır. Yazı nesnesi
// sıradan yazı olduğu için önizleme, arama, dışa aktarma ve yazdırma ek kod istemez; sayfanın üstüne
// kalemle de yazılabilir (çizimler yeniden dizmede yerinde kalır).
//
// Yeniden dizme: belgenin var olan sayfaları sırayla yeniden kullanılır, gerekirse sona sayfa eklenir;
// artan sayfa üzerinde çizim yoksa silinir, varsa boş yazıyla kalır.
//
// Editörden gelen ctx: { notebookId, seciliSayfa(), sayfayaGit(id), yenile() }

import { store, uid, newPage } from "./store.js";
import { h, toast } from "./ui.js";
import { levhaAc, mdlGrup } from "./levha.js";
import { DAKTILO, daktiloSayfalari, daktiloKutusu } from "./moduller-veri.js";

const defter = (ctx) => store.notebook(ctx.notebookId);

/** Daktilo yazı tipiyle metin genişliği (sayfa birimi = CSS pikseli). */
function olcucu() {
  const c = document.createElement("canvas").getContext("2d");
  c.font = `${DAKTILO.boyut}px ${DAKTILO.yazi}`;
  return (t) => c.measureText(t).width;
}

function yaziNesnesi(page, metin, mevcut = null) {
  return {
    ...(mevcut || {}),
    id: mevcut ? mevcut.id : uid(),
    kind: "text", daktilo: true, kilitli: true,
    rect: daktiloKutusu(page.size), rotation: 0,
    z: mevcut ? mevcut.z : Math.max(0, ...(page.objects || []).map((o) => o.z || 0)) + 1,
    text: metin, font: DAKTILO.yazi, size: DAKTILO.boyut, color: (mevcut && mevcut.color) || "#1C1C1E"
  };
}

/**
 * Belgeyi sayfalara dizer. Yeni belgede `sonra` sayfasının arkasına eklenir. İlk sayfanın kimliği döner.
 */
export function daktiloDiz(notebookId, belgeId, metin, { sonra = null, olcu = olcucu() } = {}) {
  let ilk = null;
  store.mutate(notebookId, (n) => {
    const belgeler = Array.isArray(n.daktiloBelgeleri) ? n.daktiloBelgeleri : (n.daktiloBelgeleri = []);
    let belge = belgeler.find((b) => b.id === belgeId);
    if (!belge) { belge = { id: belgeId, metin: "", tarih: Date.now() }; belgeler.push(belge); }
    belge.metin = metin;
    belge.tarih = Date.now();
    const mevcut = n.pages.filter((p) => p.daktilo && p.daktilo.belge === belgeId);
    const ornek = mevcut[0] || n.pages.find((p) => p.id === sonra) || n.pages[0];
    const size = { w: ornek.size.w, h: ornek.size.h };
    const parcalar = daktiloSayfalari(metin, size, olcu);
    let konum = mevcut.length ? n.pages.indexOf(mevcut[mevcut.length - 1]) + 1 : (sonra ? n.pages.findIndex((p) => p.id === sonra) + 1 : n.pages.length);
    if (konum <= 0) konum = n.pages.length;
    parcalar.forEach((yazi, k) => {
      let page = mevcut[k];
      if (!page) {
        page = newPage({ size });
        page.paper = "plain";
        n.pages.splice(konum, 0, page);
        konum++;
      }
      page.daktilo = { belge: belgeId, parca: k };
      const eski = (page.objects || []).find((o) => o.daktilo);
      page.objects = (page.objects || []).filter((o) => !o.daktilo);
      page.objects.push(yaziNesnesi(page, yazi, eski));
      if (k === 0) ilk = page.id;
    });
    // Artan sayfalar: çizimsiz ve başka nesnesizse silinir, yoksa yazısı boşalır.
    for (const page of mevcut.slice(parcalar.length)) {
      const baskaNesne = (page.objects || []).some((o) => !o.daktilo);
      if (!(page.strokes || []).length && !baskaNesne && !(page.covers || []).length && n.pages.length > 1) {
        n.pages.splice(n.pages.indexOf(page), 1);
      } else {
        page.objects = (page.objects || []).filter((o) => !o.daktilo);
        delete page.daktilo;
      }
    }
  });
  return ilk;
}

/**
 * Yazma penceresi. Seçili sayfa bir daktilo sayfasıysa onun belgesi açılır; değilse yeni belge, seçili
 * sayfanın arkasına.
 */
export function daktiloAc(ctx) {
  const n = defter(ctx);
  if (!n) return;
  const secili = n.pages.find((p) => p.id === ctx.seciliSayfa());
  const belgeId = secili && secili.daktilo ? secili.daktilo.belge : null;
  const belge = belgeId && (n.daktiloBelgeleri || []).find((b) => b.id === belgeId);
  const alan = h("textarea", { class: "mdl-giris daktilo-metin", rows: "16", spellcheck: "true", placeholder: "Yazmaya başla", "aria-label": "Belge metni", style: { fontFamily: DAKTILO.yazi } });
  alan.value = belge ? belge.metin : "";
  const sayac = h("div", { class: "mdl-not daktilo-sayac", "aria-live": "polite" });
  const say = () => {
    const kelime = (alan.value.match(/\S+/g) || []).length;
    const sayfa = daktiloSayfalari(alan.value, (secili || n.pages[0]).size, olcu).length;
    sayac.textContent = `${kelime} kelime · ${sayfa} sayfa`;
  };
  const olcu = olcucu();
  alan.addEventListener("input", say);
  say();
  const diz = () => {
    const id = belgeId || uid();
    const ilk = daktiloDiz(ctx.notebookId, id, alan.value, { sonra: secili ? secili.id : null, olcu });
    kapat();
    ctx.yenile();
    if (ilk && !belgeId) ctx.sayfayaGit(ilk);
    toast(belgeId ? "Belge yeniden dizildi" : "Belge sayfalara dizildi");
  };
  alan.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); diz(); } });
  const govde = h("div", { class: "daktilo-govde" },
    mdlGrup(alan),
    sayac,
    h("div", { class: "mdl-dugmeler" },
      h("button", { class: "mdl-ikinci-dugme", type: "button", onTap: () => kapat() }, "Vazgeç"),
      h("button", { class: "mdl-ana-dugme", type: "button", onTap: diz }, "Sayfalara Diz")));
  const kapat = levhaAc({ baslik: belge ? "Daktilo Belgesi" : "Yeni Daktilo Belgesi", alt: belge ? "Değişiklikler belgenin sayfalarına yeniden dizilir" : "Metin sayfa genişliğinde satır satır akar, sayfa dolunca yenisine geçer", yer: "orta", sinif: "daktilo-levha", govde });
  setTimeout(() => alan.focus(), 80);
}
