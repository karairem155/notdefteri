// Yeni modüllerin ortak levhası (iPadOS sayfa/kenar çubuğu gibi): buzlu açık gri yüzey,
// içinde beyaz gruplu kartlar. İçindekiler, Bilgi Kartları ve Sayfa Yorumları bunu kullanıyor.
// Stil: css/moduller.css (.mdl-*). Koyu görünümde html[data-koyu] kuralları.

import { h, svgIcon } from "./ui.js";

let acik = null;

/**
 * Levhayı açar; kapatma işlevini döndürür.
 * @param {object} o
 * @param {string} o.baslik           - üstteki başlık
 * @param {string} [o.alt]            - başlığın altındaki ince satır (ör. defter adı)
 * @param {"sol"|"orta"} [o.yer]      - sol: soldan gelen kenar çubuğu; orta: ortada kart
 * @param {string} [o.sinif]          - levhaya eklenecek sınıf
 * @param {Node[]} [o.sag]            - başlığın sağındaki ek düğmeler
 * @param {Node} o.govde              - kaydırılan içerik
 * @param {Function} [o.onKapat]
 */
export function levhaAc({ baslik, alt = "", yer = "sol", sinif = "", sag = [], govde, onKapat }) {
  levhaKapat();
  const baslikEl = h("div", { class: "mdl-baslik-kutu" },
    h("h2", { class: "mdl-baslik" }, baslik),
    alt ? h("div", { class: "mdl-alt" }, alt) : null);
  const kapatDugme = h("button", { class: "mdl-kapat", type: "button", "aria-label": "Kapat", onTap: () => kapat() }, svgIcon("close", 16));
  const levha = h("div", { class: `mdl-levha mdl-${yer}` + (sinif ? " " + sinif : ""), role: "dialog", "aria-modal": "true", "aria-label": baslik },
    h("div", { class: "mdl-ust" }, baslikEl, h("div", { class: "mdl-ust-sag" }, ...sag, kapatDugme)),
    h("div", { class: "mdl-govde" }, govde));
  const perde = h("div", { class: "mdl-perde mdl-perde-" + yer }, levha);
  // Perdenin boş yerine dokununca kapanır; levhanın içi olayı editöre geçirmez.
  perde.addEventListener("pointerdown", (e) => { if (e.target === perde) { e.preventDefault(); perde._kapanacak = true; } });
  perde.addEventListener("pointerup", (e) => { if (e.target === perde && perde._kapanacak) kapat(); perde._kapanacak = false; });
  const tus = (e) => {
    if (e.key !== "Escape") return;
    if (document.querySelector(".modal-backdrop, .pop-menu")) return;   // üstteki pencere önce kapansın
    e.preventDefault();
    e.stopPropagation();
    kapat();
  };
  document.addEventListener("keydown", tus, true);
  // Levha document.body'de: açıkken adres değişirse (geri hareketi, kütüphaneye dönüş) perde yeni
  // ekranın üstünde kalmasın.
  const adresDegisti = () => kapat();
  window.addEventListener("hashchange", adresDegisti);
  document.body.append(perde);
  requestAnimationFrame(() => perde.classList.add("in"));
  let kapandi = false;
  function kapat() {
    if (kapandi) return;
    kapandi = true;
    document.removeEventListener("keydown", tus, true);
    window.removeEventListener("hashchange", adresDegisti);
    perde.classList.remove("in");
    perde.classList.add("cikis");
    setTimeout(() => perde.remove(), 200);
    if (acik === kapat) acik = null;
    if (onKapat) onKapat();
  }
  acik = kapat;
  return kapat;
}

/** Açık levha varsa kapatır. */
export function levhaKapat() {
  if (acik) acik();
}

/** Gruplu kart (iPad ayar listesi gibi): satırların arası ince çizgi. */
export function mdlGrup(...satirlar) {
  return h("div", { class: "mdl-grup" }, ...satirlar.flat().filter(Boolean));
}

/** Grubun üstündeki küçük gri başlık. */
export function mdlBolum(yazi, sag = null) {
  return h("div", { class: "mdl-bolum" }, h("span", {}, yazi), sag);
}
