// Sayfa içinde alt sayfa (3.10): bir sayfaya bağlı ek sayfalar (ör. bir konunun ekleri, uzun bir
// sorunun çözüm sayfaları).
//
// Tasarım (en sade): alt sayfa defterde SIRADAN bir sayfadır, üst sayfasının hemen arkasında durur ve
// `ustSayfa` alanında üstün kimliğini taşır. İki sayfa, uygulamanın var olan bağlantı nesneleriyle
// (kind "link", baglanti: { tur: "sayfa" }) birbirine bağlı; bu nesnelerde `altSayfa: "alt" | "ust"`
// işareti var ve editör onları sayfanın sağ üstünde küçük bir çip olarak gösterir (bağlantı rozetine
// dokununca gidilir). Böylece dışa aktarmada PDF bağlantısı, arama, önizleme, dikey kaydırma, sayfa
// kopyalama ve başka deftere taşımadaki bağlantı yönlendirmesi ek kod olmadan çalışır; eski sürüm bu
// sayfaları sıradan sayfa + bağlantı olarak görür (veri kaybı yok).
//
// Editörden gelen ctx: { notebookId, seciliSayfa(), sayfayaGit(id), yenile() }

import { store, uid, newPage, applyTemplate, templateOf } from "./store.js";
import { h, svgIcon, toast, confirmDialog } from "./ui.js";
import { levhaAc, mdlGrup, mdlBolum } from "./levha.js";
import { altSayfaKonumu, altSayfalar, cipYeri, cipler, cipleriDiz, kopukCipler } from "./moduller-veri.js";

const defter = (ctx) => store.notebook(ctx.notebookId);

function cipNesnesi(page, tur, hedef, notebookId) {
  const sira = cipler(page).length;
  const z = Math.max(0, ...(page.objects || []).map((o) => o.z || 0)) + 1;
  return { id: uid(), kind: "link", altSayfa: tur, rect: cipYeri(page, sira), rotation: 0, z, baglanti: { tur: "sayfa", defter: notebookId, sayfa: hedef } };
}

/** Üst sayfanın arkasına (varsa öteki alt sayfalarından sonra) boş bir alt sayfa ekler; kimliği döner. */
export function altSayfaEkle(notebookId, ustId) {
  let yeniId = null;
  store.mutate(notebookId, (n) => {
    const ust = n.pages.find((p) => p.id === ustId);
    if (!ust) return;
    const sayfa = newPage({ size: ust.size });
    // Üst sayfanın kâğıdı (PDF sayfasıysa çizgisiz düz kâğıt), rengi ve çizgi ayarı.
    if (!ust.pdf) applyTemplate(sayfa, templateOf(ust, store), store);
    else sayfa.paper = "plain";
    if (ust.bg) sayfa.bg = ust.bg;
    if (ust.cizgi) sayfa.cizgi = structuredClone(ust.cizgi);
    sayfa.ustSayfa = ust.id;
    sayfa.objects.push(cipNesnesi(sayfa, "ust", ust.id, n.id));
    ust.objects = ust.objects || [];
    ust.objects.push(cipNesnesi(ust, "alt", sayfa.id, n.id));
    n.pages.splice(altSayfaKonumu(n.pages, ust.id), 0, sayfa);
    yeniId = sayfa.id;
  });
  return yeniId;
}

/** Alt sayfa bağını çözer: sayfa kalır, iki yandaki çipler ve `ustSayfa` kalkar. */
export function altSayfaBaginiCoz(notebookId, altId) {
  store.mutate(notebookId, (n) => {
    const alt = n.pages.find((p) => p.id === altId);
    if (!alt) return;
    const ust = n.pages.find((p) => p.id === alt.ustSayfa);
    alt.objects = (alt.objects || []).filter((o) => !(o.kind === "link" && o.altSayfa === "ust"));
    delete alt.ustSayfa;
    if (ust) {
      ust.objects = (ust.objects || []).filter((o) => !(o.kind === "link" && o.altSayfa === "alt" && o.baglanti && o.baglanti.sayfa === altId));
      cipleriDiz(ust);
    }
  });
}

/**
 * Gerçekten var olmayan sayfalara giden çipleri ve sahipsiz `ustSayfa` alanlarını temizler; değiştiyse true.
 * Başka deftere taşınmış sayfaya giden çip (bağlantısı o defteri gösterir) o defterde aranır; sayfa
 * oradaysa çip kalır (çöpteki defter de sayılır: geri getirilebilir).
 */
export function altSayfaTemizle(notebookId) {
  const n = store.notebook(notebookId);
  if (!n) return false;
  const ids = new Set(n.pages.map((p) => p.id));
  const disVar = (defterId, sayfaId) => { const d = store.notebook(defterId); return !!d && (!Array.isArray(d.pages) || d.pages.some((p) => p.id === sayfaId)); };
  const secenek = { defterId: n.id, disVar };
  const kirli = n.pages.some((p) => kopukCipler(p, n.pages, secenek).length || (p.ustSayfa && !ids.has(p.ustSayfa)));
  if (!kirli) return false;
  store.mutate(notebookId, (d) => {
    for (const p of d.pages) {
      const kopuk = new Set(kopukCipler(p, d.pages, secenek).map((o) => o.id));
      if (kopuk.size) { p.objects = p.objects.filter((o) => !kopuk.has(o.id)); cipleriDiz(p); }
      if (p.ustSayfa && !ids.has(p.ustSayfa)) delete p.ustSayfa;
    }
  });
  return true;
}

export function altSayfalarAc(ctx) {
  if (altSayfaTemizle(ctx.notebookId)) ctx.yenile();
  const govde = h("div", { class: "altsayfa-govde" });
  let kapat = () => {};
  const git = (id) => { kapat(); ctx.sayfayaGit(id); };
  const ciz = () => {
    const n = defter(ctx);
    if (!n) return;
    const page = n.pages.find((p) => p.id === ctx.seciliSayfa());
    if (!page) return;
    const no = (id) => n.pages.findIndex((p) => p.id === id) + 1;
    const ust = page.ustSayfa ? n.pages.find((p) => p.id === page.ustSayfa) : null;
    const altlar = altSayfalar(n.pages, page.id);
    const satir = (p, alt, sag = null) => h("div", { class: "altsayfa-satir-kap" },
      h("button", { class: "mdl-satir", type: "button", onTap: () => git(p.id) },
        h("span", { class: "ic-no" }, String(no(p.id))),
        h("span", { class: "mdl-satir-metin" }, h("span", { class: "mdl-satir-ust" }, `${no(p.id)}. sayfa`), alt ? h("span", { class: "mdl-satir-alt" }, alt) : null),
        svgIcon("forward", 16)),
      sag);
    const ayir = (p) => h("button", { class: "mdl-metin-dugme altsayfa-ayir", type: "button", onTap: () => confirmDialog("Alt sayfa bağı kaldırılsın mı?", `${no(p.id)}. sayfa defterde sıradan bir sayfa olarak kalır; yalnız iki sayfa arasındaki bağlantı çipleri kalkar.`, "Bağı Kaldır", () => {
      altSayfaBaginiCoz(ctx.notebookId, p.id);
      ctx.yenile();
      ciz();
    }) }, "Ayır");
    const altSay = (p) => { const k = altSayfalar(n.pages, p.id).length; return k ? `${k} alt sayfası var` : ""; };
    govde.replaceChildren(...[
      h("button", { class: "mdl-ana-dugme", type: "button", onTap: () => {
        const id = altSayfaEkle(ctx.notebookId, page.id);
        if (!id) return;
        kapat();
        ctx.sayfayaGit(id);
        toast(`${no(id)}. sayfa, ${no(page.id)}. sayfanın alt sayfası olarak eklendi`);
      } }, svgIcon("plus", 18), "Alt Sayfa Ekle"),
      ust ? mdlBolum("Üst sayfa") : null,
      ust ? mdlGrup(satir(ust, "Bu sayfa onun alt sayfası", ayir(page))) : null,
      mdlBolum(`${no(page.id)}. sayfanın alt sayfaları`),
      altlar.length ? mdlGrup(altlar.map((p) => satir(p, altSay(p), ayir(p))))
        : h("p", { class: "mdl-not" }, "Henüz alt sayfası yok. Eklenen alt sayfa bu sayfanın hemen arkasına gelir; iki sayfanın sağ üstünde birbirine giden bağlantı çipi durur.")].filter(Boolean));
  };
  const n = defter(ctx);
  const k = n ? n.pages.findIndex((p) => p.id === ctx.seciliSayfa()) + 1 : 0;
  kapat = levhaAc({ baslik: "Alt Sayfalar", alt: n ? `${n.title} · ${k}. sayfa` : "", yer: "sol", sinif: "altsayfa-levha", govde });
  ciz();
}
