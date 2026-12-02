// Defterin içindekiler paneli (··· > İçindekiler ve arama penceresinden).
//
// Üç kaynaktan liste: sayfa başlıkları (elle verilen `page.baslik`, yoksa sayfanın en üstündeki
// yazı kutusunun ilk satırı), yer işaretleri (`page.sekme`) ve PDF'in kendi içindekileri.
// Dokununca o sayfaya gidilir (dikey kaydırmada o sayfanın başına kayılır: onJump editörde selectPage).
// `page.baslik` yeni alan: eski sayfalarda yok, o zaman yazıdan bulunur ya da listede görünmez.

import { store } from "./store.js";
import { h, svgIcon, actionSheet, promptDialog, pressable } from "./ui.js";
import { pdfIcindekiler } from "./paper.js";
import { levhaAc, mdlGrup, mdlBolum } from "./levha.js";

const BASLIK_UZUNLUK = 80;

/**
 * Sayfanın yazıdan bulunan başlığı: sayfanın üst %40'ındaki en üstteki yazı kutusunun ilk dolu
 * satırı ("[ ] " yapılacak işareti atılır). Harf ya da rakam yoksa (yalnız emoji) başlık sayılmaz.
 */
export function yazidanBaslik(page) {
  const sinir = ((page && page.size && page.size.h) || 842) * 0.4;
  let enUst = null;
  for (const o of (page && page.objects) || []) {
    if (!o || o.kind !== "text" || typeof o.text !== "string" || !o.rect) continue;
    if (o.rect.y > sinir) continue;
    const satir = o.text.split("\n").map((s) => s.replace(/^\s*\[[ xX✓]?\]\s*/, "").trim()).find((s) => s);
    if (!satir || !/[\p{L}\p{N}]/u.test(satir)) continue;
    if (!enUst || o.rect.y < enUst.y) enUst = { y: o.rect.y, satir };
  }
  if (!enUst) return "";
  return enUst.satir.length > BASLIK_UZUNLUK ? enUst.satir.slice(0, BASLIK_UZUNLUK - 1).trimEnd() + "…" : enUst.satir;
}

/**
 * İçindekiler listesi (DOM yok).
 * basliklar: [{ pageId, no, baslik, kaynak: "elle" | "yazi" }]
 * yerIsaretleri: [{ pageId, no, ad, renk }]
 */
export function icindekilerListesi(notebook, sekmeTurleri) {
  const sayfalar = (notebook && notebook.pages) || [];
  const turler = sekmeTurleri && sekmeTurleri.length ? sekmeTurleri : [{ renk: "#F2649A", ad: "" }];
  const basliklar = [];
  const yerIsaretleri = [];
  sayfalar.forEach((p, i) => {
    const no = i + 1;
    const elle = typeof p.baslik === "string" ? p.baslik.trim() : "";
    if (elle) basliklar.push({ pageId: p.id, no, baslik: elle, kaynak: "elle" });
    else {
      const yazi = yazidanBaslik(p);
      if (yazi) basliklar.push({ pageId: p.id, no, baslik: yazi, kaynak: "yazi" });
    }
    if (p.sekme) {
      const t = turler[Math.min(turler.length - 1, Math.max(0, p.sekme.tur | 0))] || turler[0];
      yerIsaretleri.push({ pageId: p.id, no, ad: (p.sekme.ad || t.ad || "").trim(), renk: t.renk });
    }
  });
  return { basliklar, yerIsaretleri };
}

/** Sayfanın elle başlığını yazar (boşsa kaldırır). */
export function sayfaBasligiYaz(notebookId, pageId, metin) {
  const v = String(metin || "").replace(/\s+/g, " ").trim().slice(0, BASLIK_UZUNLUK);
  store.updatePage(notebookId, pageId, (p) => { if (v) p.baslik = v; else delete p.baslik; });
}

/**
 * @param {object} o - { notebook, sekmeTurleri, mevcutSayfa, onJump(pageId) }
 */
export function icindekilerAc({ notebook, sekmeTurleri, mevcutSayfa, onJump }) {
  const nbId = notebook.id;
  const nb = () => store.notebook(nbId) || notebook;
  const govde = h("div", { class: "ic-govde" });
  let kapat = () => {};
  let pdfIptal = false;
  const git = (pageId) => { pdfIptal = true; kapat(); onJump(pageId); };

  const satir = ({ pageId, rozet, ust, alt, girinti = 0, uzun }) => {
    const el = h("button", { class: "mdl-satir ic-satir" + (pageId === mevcutSayfa ? " mevcut" : ""), type: "button",
      "aria-current": pageId === mevcutSayfa ? "page" : null },
    rozet,
    h("span", { class: "mdl-satir-metin" }, h("span", { class: "mdl-satir-ust" }, ust), alt ? h("span", { class: "mdl-satir-alt" }, alt) : null),
    svgIcon("forward", 16));
    if (girinti) el.style.paddingLeft = 16 + girinti * 18 + "px";
    // Kısa dokunuş: sayfaya git. Uzun basma: başlığı değiştir / kaldır.
    pressable(el, { onTap: () => git(pageId), onLong: uzun || null });
    return el;
  };
  const noRozeti = (no) => h("span", { class: "ic-no" }, String(no));
  const sekmeRozeti = (renk) => h("span", { class: "ic-sekme", style: { "--renk": renk } });

  const basligiDuzenle = (pageId, simdiki) => promptDialog("Sayfa başlığı", "Ör. 3. Ünite: Hücre", simdiki || "", (v) => { sayfaBasligiYaz(nbId, pageId, v); ciz(); });
  const baslikMenusu = (b) => () => actionSheet(`${b.no}. sayfa`, [
    { title: b.kaynak === "elle" ? "Başlığı Değiştir" : "Başlık Ver", icon: "edit", onSelect: () => basligiDuzenle(b.pageId, b.kaynak === "elle" ? b.baslik : "") },
    b.kaynak === "elle" ? { title: "Başlığı Kaldır", icon: "trash", destructive: true, onSelect: () => { sayfaBasligiYaz(nbId, b.pageId, ""); ciz(); } } : null
  ]);

  // ---- bu sayfa: başlık girişi ----
  function buSayfa() {
    const sayfalar = nb().pages;
    const i = sayfalar.findIndex((p) => p.id === mevcutSayfa);
    if (i < 0) return null;
    const p = sayfalar[i];
    const giris = h("input", { type: "text", class: "mdl-giris", maxlength: String(BASLIK_UZUNLUK), placeholder: yazidanBaslik(p) || "Bu sayfaya başlık ver", value: p.baslik || "",
      "aria-label": `${i + 1}. sayfanın başlığı`, enterkeyhint: "done", autocomplete: "off" });
    const kaydet = () => { if ((p.baslik || "") !== giris.value.trim()) { sayfaBasligiYaz(nbId, p.id, giris.value); ciz(false); } };
    giris.addEventListener("change", kaydet);
    giris.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); giris.blur(); } });
    return [mdlBolum(`Bu sayfa · ${i + 1}. sayfa`), mdlGrup(h("label", { class: "mdl-giris-satir" }, h("span", {}, "Başlık"), giris))];
  }

  // Başlık kutusu yazarken yeniden kurulmasın (klavye kapanmasın): yalnız ilk çizimde ve elle istenince.
  let ustParca = [];
  function ciz(girisDahil = true) {
    const { basliklar, yerIsaretleri } = icindekilerListesi(nb(), sekmeTurleri);
    if (girisDahil) ustParca = buSayfa() || [];
    const parcalar = [...ustParca];
    if (basliklar.length) {
      parcalar.push(mdlBolum("Başlıklar"), mdlGrup(basliklar.map((b) => satir({
        pageId: b.pageId, rozet: noRozeti(b.no), ust: b.baslik,
        alt: b.kaynak === "yazi" ? "Sayfadaki yazıdan" : null, uzun: baslikMenusu(b)
      }))));
    }
    if (yerIsaretleri.length) {
      parcalar.push(mdlBolum("Yer işaretleri"), mdlGrup(yerIsaretleri.map((y) => satir({
        pageId: y.pageId, rozet: sekmeRozeti(y.renk), ust: y.ad || `${y.no}. sayfa`, alt: y.ad ? `${y.no}. sayfa` : null
      }))));
    }
    const pdfKutusu = h("div", { class: "ic-pdf" });
    parcalar.push(pdfKutusu);
    if (!basliklar.length && !yerIsaretleri.length) {
      parcalar.push(h("p", { class: "mdl-not ic-bos" },
        "Henüz başlık yok. Yukarıdaki kutuya bu sayfanın başlığını yaz ya da sayfanın üstüne bir yazı kutusu koy; üst çubuktaki yer işareti düğmesiyle taktığın işaretler de burada listelenir."));
    }
    parcalar.push(h("p", { class: "mdl-not" }, "Dokun: o sayfaya git. Başlığa basılı tut: değiştir ya da kaldır."));
    govde.replaceChildren(...parcalar);
    pdfIcindekileri(pdfKutusu);
  }

  async function pdfIcindekileri(kutu) {
    const sayfalar = nb().pages;
    const pdfler = [...new Set(sayfalar.filter((p) => p.pdf).map((p) => p.pdf.asset))];
    for (const asset of pdfler) {
      const ogeler = await pdfIcindekiler(asset).catch(() => []);
      if (pdfIptal || !kutu.isConnected || !ogeler.length) continue;
      const satirlar = ogeler.map((o) => {
        const sayfa = sayfalar.find((p) => p.pdf && p.pdf.asset === asset && p.pdf.index === o.index);
        if (!sayfa) return null;
        return satir({ pageId: sayfa.id, rozet: noRozeti(sayfalar.indexOf(sayfa) + 1), ust: o.baslik, girinti: Math.min(4, o.derinlik || 0) });
      }).filter(Boolean);
      if (satirlar.length) kutu.append(mdlBolum("PDF içindekiler"), mdlGrup(satirlar));
    }
  }

  ciz();
  kapat = levhaAc({ baslik: "İçindekiler", alt: nb().title, yer: "sol", sinif: "ic-levha", govde, onKapat: () => { pdfIptal = true; } });
  // Mevcut sayfanın satırı görünsün.
  requestAnimationFrame(() => {
    const m = govde.querySelector(".ic-satir.mevcut:not(:first-child)") || null;
    if (m && m.scrollIntoView) m.scrollIntoView({ block: "nearest" });
  });
  return kapat;
}
