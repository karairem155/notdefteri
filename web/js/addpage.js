// Sayfa Ekle (11-SayfaEkle.png): Şablonlarım / Desenler / PDF'ten sekmeleri, "Ekleneceği yer" seçimi.
// Ayrıca tek başına şablon seçici (Sayfalar ekranındaki "Şablonu değiştir").
import { store, PAPER_STYLES, PAGE_SIZES, pageSizeKey, uid } from "./store.js";
import { h, svgIcon, openModal, closeModal, actionSheet, promptDialog, toast, pickFile } from "./ui.js";
import { drawPaper, pdfPageSizes } from "./paper.js";
import { BIRIMLER, MM_NOKTA, OZEL_SINIR_MM, CIZGI_SINIR, olcuNoktaya, noktadanOlcu, kenarOku, kenarVar, arkaAlan, kenarIcerikli } from "./sayfaislem.js";
import { AYLAR, planlayiciSayfaSayisi } from "./planlayici.js";

/** Görseli küçültüp (en uzun kenar maxDim) blob olarak verir. */
/** Tuvalde saydam piksel var mı (kenarlardan ve ızgaradan örnekleyerek). */
function saydamMi(ctx, canvas) {
  try {
    const { width: w, height: h } = canvas;
    const adim = Math.max(1, Math.floor(Math.min(w, h) / 48));
    const veri = ctx.getImageData(0, 0, w, h).data;
    for (let y = 0; y < h; y += adim) {
      for (let x = 0; x < w; x += adim) {
        if (veri[(y * w + x) * 4 + 3] < 250) return true;
      }
    }
    return false;
  } catch (_) {
    return false;   // başka kaynaktan gelen görselde piksel okunamayabilir
  }
}

export async function shrinkImage(file, maxDim = 2000, quality = 0.9) {
  const bitmap = await createImageBitmap(file);
  const longest = Math.max(bitmap.width, bitmap.height);
  const scale = longest > maxDim ? maxDim / longest : 1;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const hasAlpha = file.type === "image/png" || file.type === "image/webp";
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, hasAlpha ? "image/png" : "image/jpeg", quality));
  // Gerçekten saydam mı: PNG olması yetmiyor, çoğu PNG dolu zeminli. Buna göre
  // görsel ya polaroid çerçeveyle ya da çerçevesiz (çıkartma) konuyor.
  return { blob, width: canvas.width, height: canvas.height, saydam: hasAlpha && saydamMi(ctx, canvas) };
}

export async function importTemplateFromFile() {
  const file = await pickFile("file-image");
  if (!file) return null;
  try {
    const { blob } = await shrinkImage(file);
    const asset = await store.importAsset(blob, file.name);
    const name = (file.name || "").replace(/\.[^.]+$/, "") || `Şablon ${store.settings.templates.length + 1}`;
    const entry = { id: uid(), name, asset };
    store.setSetting("templates", [...store.settings.templates, entry]);
    return entry;
  } catch (error) {
    toast("Görsel kaydedilemedi: " + error.message);
    return null;
  }
}

function templateCell(title, selected, preview, onSelect, onLong) {
  const cell = h("div", { class: "template-cell" + (selected ? " selected" : ""), role: "button", tabindex: "0", onTap: onSelect },
    h("div", { class: "preview" }, preview), h("div", { class: "name" }, title));
  if (onLong) cell.addEventListener("contextmenu", (e) => { e.preventDefault(); onLong(); });
  return cell;
}

function builtinPreview(style) {
  const canvas = document.createElement("canvas");
  drawPaper(canvas, style, 150, 212, undefined, { onizleme: true });
  return canvas;
}

function customPreview(asset) {
  const image = h("img", { alt: "", draggable: "false" });
  store.assetURL(asset).then((url) => { if (url) image.src = url; });
  return image;
}

/**
 * Şablon ızgarasını kurar. `state.selection` "builtin:x" | "custom:id".
 */
function buildGrid(container, tab, state, rerender) {
  const grid = h("div", { class: "template-grid" });
  if (tab === "mine") {
    grid.append(h("div", { class: "template-cell add", role: "button", tabindex: "0", onTap: async () => {
      const entry = await importTemplateFromFile();
      if (entry) { state.selection = "custom:" + entry.id; rerender(); }
    } }, h("div", { class: "preview" }, svgIcon("plus", 32)), h("div", { class: "name" }, "Şablon Ekle")));
    for (const entry of store.settings.templates) {
      const key = "custom:" + entry.id;
      grid.append(templateCell(entry.name, state.selection === key, customPreview(entry.asset), () => { state.selection = key; rerender(); }, () => templateMenu(entry, state, rerender)));
    }
  } else {
    for (const [style, title] of Object.entries(PAPER_STYLES)) {
      const key = "builtin:" + style;
      grid.append(templateCell(title, state.selection === key, builtinPreview(style), () => { state.selection = key; rerender(); }));
    }
  }
  container.replaceChildren(grid);
}

function templateMenu(entry, state, rerender) {
  actionSheet(entry.name, [
    { title: "Yeniden Adlandır", onSelect: () => promptDialog("Şablonu yeniden adlandır", "Şablon adı", entry.name, (name) => {
      store.setSetting("templates", store.settings.templates.map((t) => (t.id === entry.id ? { ...t, name } : t)));
      rerender();
    }) },
    { title: "Sil", destructive: true, onSelect: async () => {
      store.setSetting("templates", store.settings.templates.filter((t) => t.id !== entry.id));
      if (state.selection === "custom:" + entry.id) state.selection = null;
      await store.removeUnreferencedAssets();
      rerender();
    } }
  ]);
}

const SAYFA_RENKLERI = [
  ["", "Varsayılan"], ["#FFFFFF", "Beyaz"], ["#FBF6E9", "Sıcak"], ["#F6EFE0", "Kraft"],
  ["#EFF4EC", "Nane"], ["#EAF1FA", "Gökyüzü"], ["#F3EEF9", "Lavanta"], ["#FBEEF1", "Gül"], ["#2A2C34", "Gece"]
];

/** Yeni sayfanın kağıt rengi: hazır tonlardan biri. */
function pageColorRow(state, onChange) {
  const row = h("div", { class: "pc-row" });
  const build = () => {
    const ozelMi = !!state.bg && !SAYFA_RENKLERI.some(([hex]) => hex && hex.toUpperCase() === state.bg.toUpperCase());
    const girdi = h("input", { type: "color", class: "pc-input", value: state.bg || "#F2F0E6",
      onInput: (e) => { state.bg = e.target.value; },
      onChange: (e) => { state.bg = e.target.value; build(); if (onChange) onChange(); } });
    row.replaceChildren(
      ...SAYFA_RENKLERI.map(([hex, name]) =>
        h("button", {
          type: "button",
          class: "pc-dot" + ((state.bg || "") === hex ? " active" : ""),
          "aria-label": name,
          title: name,
          style: { "--c": hex || "#F2F0E6" },
          onTap: () => { state.bg = hex || null; build(); if (onChange) onChange(); }
        })),
      h("label", { class: "pc-dot pc-dot-wheel" + (ozelMi ? " active" : ""), "aria-label": "Renk seç", title: "Renk seç", style: ozelMi ? { "--c": state.bg } : {} }, girdi));
  };
  build();
  return row;
}

/** Açık/kapalı anahtarı (Ayarlar'daki gibi); `durum.deger` okunur. */
function anahtarDugmesi(etiket, baslangic, degisince) {
  const durum = { deger: !!baslangic };
  const el = h("button", { class: "toggle" + (durum.deger ? " on" : ""), type: "button", role: "switch", "aria-checked": String(durum.deger), "aria-label": etiket,
    onTap: () => { durum.deger = !durum.deger; el.classList.toggle("on", durum.deger); el.setAttribute("aria-checked", String(durum.deger)); if (degisince) degisince(durum.deger); } });
  durum.el = el;
  return durum;
}

/** mm / cm seçimi; seçim Ayarlar'da hatırlanıyor. */
function birimSecimi(birim, degisince) {
  const el = h("div", { class: "segmented olcu-birim", role: "group", "aria-label": "Ölçü birimi" });
  const ciz = () => el.replaceChildren(...Object.keys(BIRIMLER).map((k) =>
    h("button", { type: "button", class: birim === k ? "active" : "", "aria-pressed": String(birim === k), onTap: () => {
      if (birim === k) return;
      const eski = birim;
      birim = k;
      store.setSetting("olcuBirimi", k);
      ciz();
      degisince(k, eski);
    } }, BIRIMLER[k].ad)));
  ciz();
  return el;
}

const sayiYaz = (n, ondalik) => String(Math.round(n * 10 ** ondalik) / 10 ** ondalik).replace(".", ",");
const sayiOku = (s) => Number(String(s).trim().replace(",", "."));

/**
 * Boyut seçici — hem sayfa eklerken hem boyut değiştirirken aynı. Hazır ölçüler + "Özel ölçü"
 * (en × boy, mm ya da cm; 3.7). `deger()` seçilen ölçüyü { w, h } nokta olarak verir; özel ölçü
 * geçersizse null döner ve altında neden yazar.
 */
function boyutSecici(size, varsayilanAnahtar, label = "Sayfa boyutu") {
  const anahtar = size ? pageSizeKey(size) : varsayilanAnahtar;
  let birim = BIRIMLER[store.settings.olcuBirimi] ? store.settings.olcuBirimi : "mm";
  const option = ([k, v]) => h("option", { value: k }, v.note ? `${v.title} · ${v.note}` : v.title);
  const sec = h("select", { class: "select", "aria-label": label },
    h("optgroup", { label: "Dikey" }, ...Object.entries(PAGE_SIZES).filter(([, v]) => !v.landscape).map(option)),
    h("optgroup", { label: "Yatay" }, ...Object.entries(PAGE_SIZES).filter(([, v]) => v.landscape).map(option)),
    h("optgroup", { label: "Serbest" }, h("option", { value: "ozel" }, "Özel ölçü (en × boy)…")));
  sec.value = anahtar || (size ? "ozel" : store.settings.pageSize);
  const girdi = (ad) => h("input", { class: "text-input olcu-girdi", type: "text", inputmode: "decimal", autocomplete: "off", "aria-label": ad });
  const en = girdi("En"), boy = girdi("Boy");
  const uyari = h("div", { class: "olcu-uyari", role: "alert" });
  const doldur = (s) => {
    const o = noktadanOlcu(s, birim);
    en.value = sayiYaz(o.en, BIRIMLER[birim].ondalik);
    boy.value = sayiYaz(o.boy, BIRIMLER[birim].ondalik);
  };
  doldur(sec.value === "ozel" && size ? size : PAGE_SIZES[sec.value] || PAGE_SIZES.a4);
  let sonHazir = sec.value === "ozel" ? null : sec.value;
  // Sayfanın şu anki ölçüsü hazır ölçü değilse "Özel ölçü" olarak gelir. 50–600 mm dışında olabilir
  // (ör. PDF'ten gelen küçük/büyük sayfa): kutulara dokunulmadıkça o ölçü olduğu gibi kabul edilir,
  // yoksa "Ekle" sessizce hiçbir şey yapmıyordu. Var olan sayfayla aynı ölçü sınırı daha çok zorlamaz.
  const mevcut = sec.value === "ozel" && size ? { w: size.w, h: size.h } : null;
  const mevcutMu = () => {
    if (!mevcut) return false;
    const o = noktadanOlcu(mevcut, birim);
    return sayiOku(en.value) === o.en && sayiOku(boy.value) === o.boy;
  };
  const birimler = birimSecimi(birim, (yeni, eski) => {
    const s = olcuNoktaya(sayiOku(en.value), sayiOku(boy.value), eski);
    birim = yeni;
    if (s) doldur(s);
    else { // geçersiz değer: yine de çevir ki kullanıcının yazdığı kaybolmasın
      const k = BIRIMLER[eski].mm / BIRIMLER[yeni].mm;
      for (const g of [en, boy]) { const v = sayiOku(g.value); if (Number.isFinite(v)) g.value = sayiYaz(v * k, BIRIMLER[yeni].ondalik); }
    }
    denetle();
  });
  const cevir = h("button", { class: "btn small olcu-cevir", type: "button", "aria-label": "En ile boyu değiştir (yatay / dikey)", title: "Yatay / dikey",
    onTap: () => { const t = en.value; en.value = boy.value; boy.value = t; denetle(); } }, svgIcon("rotate", 16));
  const ozel = h("div", { class: "olcu-ozel" },
    h("label", { class: "olcu-alan" }, h("span", {}, "En"), en),
    h("span", { class: "olcu-carpi", "aria-hidden": "true" }, "×"),
    h("label", { class: "olcu-alan" }, h("span", {}, "Boy"), boy),
    birimler, cevir);
  function denetle() {
    if (sec.value !== "ozel" || mevcutMu()) { uyari.textContent = ""; return true; }
    const ok = !!olcuNoktaya(sayiOku(en.value), sayiOku(boy.value), birim);
    const b = BIRIMLER[birim];
    uyari.textContent = ok ? "" : `Her kenar ${sayiYaz(OZEL_SINIR_MM.enAz / b.mm, b.ondalik)} ile ${sayiYaz(OZEL_SINIR_MM.enCok / b.mm, b.ondalik)} ${b.ad} arasında olmalı.`;
    return ok;
  }
  for (const g of [en, boy]) g.addEventListener("input", denetle);
  const goster = () => { ozel.hidden = sec.value !== "ozel"; denetle(); };
  sec.addEventListener("change", () => {
    if (sec.value === "ozel") { if (sonHazir) doldur(PAGE_SIZES[sonHazir]); }
    else sonHazir = sec.value;
    goster();
  });
  goster();
  const el = h("div", { class: "olcu-secici" }, sec, ozel, uyari);
  return {
    el,
    deger() {
      if (sec.value !== "ozel") return PAGE_SIZES[sec.value] || null;
      if (mevcutMu()) return { ...mevcut };
      return denetle() ? olcuNoktaya(sayiOku(en.value), sayiOku(boy.value), birim) : null;
    }
  };
}

/**
 * Var olan sayfanın ölçüsünü değiştirme sayfası.
 *
 * İçerik kırpılmıyor: yeni ölçüye oranı korunarak sığdırılıyor
 * (store.resizePage). Hem Sayfalar ızgarasından hem editörden açılıyor.
 */
export function openPageSizeSheet(notebookId, page, onDone) {
  const secim = boyutSecici(page.size, store.settings.pageSize);
  const hepsi = anahtarDugmesi("Bütün sayfalara uygula", false);

  const uygula = () => {
    const size = secim.deger();
    if (!size) { toast("Sayfa boyutu geçersiz: özel ölçüyü düzelt ya da hazır bir ölçü seç"); return; }
    closeModal();
    const atlanan = store.resizePage(notebookId, page.id, size, hepsi.deger);
    if (atlanan) toast(`${atlanan} PDF sayfası kendi ölçüsünde kaldı`);
    if (onDone) onDone();
  };

  openModal(h("div", { class: "sheet-page" },
    h("div", { class: "sheet-head" },
      h("button", { class: "btn ghost", type: "button", onTap: closeModal }, "İptal"),
      h("span", {}, "Sayfa Boyutu"),
      h("button", { class: "btn ghost", type: "button", onTap: uygula }, "Uygula")),
    h("div", { class: "sheet-body" },
      h("div", { class: "sheet-colorbar" }, h("span", {}, "Yeni boyut"), secim.el),
      h("div", { class: "sheet-colorbar" }, h("span", {}, "Bütün sayfalara uygula"), hepsi.el),
      h("div", { class: "note" }, "Yazılar, nesneler ve örtüler kırpılmaz: oranı korunarak yeni ölçüye sığdırılır, artan boşluk iki yana eşit dağıtılır. PDF'ten gelen sayfalar kendi ölçüsünde kalır; onlara yazı alanı için Kenar Boşluğu eklenir."))
  ));
}

// ── Şablon çizgileri (3.5) ─────────────────────────────────────────────────

// Şablonun kendi aralığı (nokta): pencerede "≈ 8 mm" diye gösterilsin.
const TEMEL_ARALIK = { ruled: 32, grid: 24, dotted: 24, narrow: 24, cornell: 32, todo: 36, weekly: 24, habit: 28, primary: 64, music: 8, mm: 6, iso: 24,
  kanban: 62, gunluk: 28, toplanti: 26, storyboard: 22, harcama: 28, plan: 24 };
const CIZGI_RENKLERI = [["", "Varsayılan (gri)"], ["#7FA7D9", "Mavi"], ["#E58FA8", "Pembe"], ["#8CC5A0", "Yeşil"], ["#E5B85C", "Sarı"], ["#A493D6", "Mor"], ["#C9A66B", "Kahve"], ["#1C1C1E", "Siyah"]];

/**
 * Şablon çizgisinin aralığı, kalınlığı ve rengi. Sayfa başına saklanır (page.cizgi); "Bütün
 * sayfalara uygula" ile defterin hepsine. Önizleme ekrandaki ve dışa aktarmadaki çizimle aynı işlev.
 */
export function openCizgiSheet(notebookId, page, onDone) {
  const ilk = page.cizgi || {};
  const durum = { aralik: ilk.aralik || 1, kalinlik: ilk.kalinlik || 1, renk: ilk.renk || "" };
  const paper = page.pdf || page.templateAsset ? (kenarVar(page) ? page.paper : null) : page.paper;
  const onizlemeEn = 168, onizlemeBoy = Math.round(onizlemeEn * page.size.h / page.size.w);
  const tuval = document.createElement("canvas");
  tuval.className = "cizgi-onizleme";
  const ciz = () => drawPaper(tuval, paper || "blank", onizlemeEn, onizlemeBoy, page.bg, { onizleme: true, cizgi: durum, plan: page.plan });
  const temel = TEMEL_ARALIK[page.paper];
  const aralikYazi = h("span", { class: "cizgi-deger" });
  const kalinlikYazi = h("span", { class: "cizgi-deger" });
  const yaz = () => {
    aralikYazi.textContent = temel ? `${sayiYaz(temel * durum.aralik / MM_NOKTA, 1)} mm` : `%${Math.round(durum.aralik * 100)}`;
    kalinlikYazi.textContent = `${sayiYaz(durum.kalinlik, 2)}×`;
  };
  const kaydirici = (ad, [min, max], adim, alan) => h("input", { class: "cizgi-kaydirici", type: "range", min: String(min), max: String(max), step: String(adim), value: String(durum[alan]), "aria-label": ad,
    onInput: (e) => { durum[alan] = Number(e.target.value); yaz(); ciz(); } });
  const aralik = kaydirici("Çizgi aralığı", CIZGI_SINIR.aralik, 0.05, "aralik");
  const kalinlik = kaydirici("Çizgi kalınlığı", CIZGI_SINIR.kalinlik, 0.25, "kalinlik");
  const renkler = h("div", { class: "pc-row" });
  const renkleriCiz = () => {
    const ozelMi = !!durum.renk && !CIZGI_RENKLERI.some(([hex]) => hex && hex === durum.renk.toUpperCase());
    renkler.replaceChildren(
      ...CIZGI_RENKLERI.map(([hex, ad]) => h("button", { type: "button", class: "pc-dot cizgi-renk" + ((durum.renk || "").toUpperCase() === hex ? " active" : "") + (hex ? "" : " varsayilan"),
        "aria-label": ad, title: ad, style: { "--c": hex || "#8A8D96" }, onTap: () => { durum.renk = hex; renkleriCiz(); ciz(); } })),
      h("label", { class: "pc-dot pc-dot-wheel" + (ozelMi ? " active" : ""), "aria-label": "Renk seç", title: "Renk seç", style: ozelMi ? { "--c": durum.renk } : {} },
        h("input", { type: "color", class: "pc-input", value: durum.renk || "#7FA7D9", onInput: (e) => { durum.renk = e.target.value.toUpperCase(); ciz(); }, onChange: (e) => { durum.renk = e.target.value.toUpperCase(); renkleriCiz(); ciz(); } })));
  };
  const hepsi = anahtarDugmesi("Bütün sayfalara uygula", false);
  const sifirla = () => { durum.aralik = 1; durum.kalinlik = 1; durum.renk = ""; aralik.value = "1"; kalinlik.value = "1"; yaz(); renkleriCiz(); ciz(); };
  const uygula = () => {
    closeModal();
    store.setPageLines(notebookId, page.id, durum, hepsi.deger);
    if (hepsi.deger) toast("Çizgi ayarı bütün sayfalara uygulandı");
    if (onDone) onDone();
  };
  yaz(); renkleriCiz(); ciz();
  const not = !paper
    ? "Bu sayfanın arkasında PDF ya da şablon görseli var: çizgi ayarı yalnız desenli sayfalarda (ve kenar boşluğu eklenmiş PDF'in not alanında) görünür."
    : page.paper === "blank" ? "Boş sayfada çizgi yok: ayar, şablonu çizgili, kareli ya da noktalıya çevirince görünür."
    : "Ayar bu sayfanın şablonuna uygulanır; ekranda, önizlemelerde ve dışa aktarmada aynı görünür.";
  openModal(h("div", { class: "sheet-page" },
    h("div", { class: "sheet-head" },
      h("button", { class: "btn ghost", type: "button", onTap: closeModal }, "İptal"),
      h("span", {}, "Şablon Çizgileri"),
      h("button", { class: "btn ghost", type: "button", onTap: uygula }, "Uygula")),
    h("div", { class: "sheet-body cizgi-govde" },
      h("div", { class: "cizgi-onizleme-kutu" }, tuval),
      h("div", { class: "cizgi-ayarlar" },
        h("div", { class: "cizgi-satir" }, h("span", {}, "Aralık"), aralik, aralikYazi),
        h("div", { class: "cizgi-satir" }, h("span", {}, "Kalınlık"), kalinlik, kalinlikYazi),
        h("div", { class: "cizgi-satir renk" }, h("span", {}, "Renk"), renkler),
        h("div", { class: "sheet-colorbar" }, h("span", {}, "Bütün sayfalara uygula"), hepsi.el),
        h("button", { class: "btn small cizgi-sifirla", type: "button", onTap: sifirla }, "Varsayılana dön"),
        h("div", { class: "note" }, not)))
  ));
}

// ── Kenar boşluğu / PDF yanına not alanı (3.8) ─────────────────────────────

/**
 * Kenar boşluğu yalnız PDF ya da şablon görseli olan sayfalara eklenir (sayfaislem.kenarUygulanabilir):
 * desenli sayfada desen yeni boyda yeniden çiziliyor, kayan yazı çizgilerin arasına düşüyordu.
 * Desenli sayfada pencere açılmaz; eski sürümde eklenmiş boşluk varsa yalnız kaldırılabilir.
 * `onDone` yalnız gerçekten bir sayfa değiştiyse çağrılır (editör o zaman Geri Al geçmişini sıfırlar).
 */
export function openKenarSheet(notebookId, page, onDone) {
  if (!kenarIcerikli(page)) {
    if (!kenarVar(page)) {
      toast("Kenar boşluğu yalnız PDF ya da şablon görseli olan sayfalara eklenir");
      return;
    }
    actionSheet("Kenar Boşluğu", [
      { title: "Boşluğu Kaldır", onSelect: () => {
        const { uygulanan } = store.kenarAyarla(notebookId, page.id, {}, false);
        if (uygulanan) toast("Boşluk kaldırıldı; önceki hâli Sürüm Geçmişi'nde");
        if (uygulanan && onDone) onDone();
      } }
    ]);
    return;
  }
  let birim = BIRIMLER[store.settings.olcuBirimi] ? store.settings.olcuBirimi : "mm";
  const eski = kenarOku(page);
  const ic = arkaAlan(page);   // içerik alanı (PDF / şablonun kendi ölçüsü)
  const kenarlar = [["sol", "Sol"], ["sag", "Sağ"], ["ust", "Üst"], ["alt", "Alt"]];
  const girdiler = {};
  const deger = {};
  const yazNokta = (k, nokta) => { const b = BIRIMLER[birim]; girdiler[k].value = sayiYaz(nokta / MM_NOKTA / b.mm, b.ondalik); };
  for (const [k, ad] of kenarlar) {
    girdiler[k] = h("input", { class: "text-input olcu-girdi", type: "text", inputmode: "decimal", autocomplete: "off", "aria-label": ad + " boşluk",
      onInput: () => { const v = sayiOku(girdiler[k].value); deger[k] = Number.isFinite(v) && v > 0 ? v * BIRIMLER[birim].mm * MM_NOKTA : 0; sema(); } });
    deger[k] = eski[k];
    yazNokta(k, eski[k]);
  }
  const birimler = birimSecimi(birim, (yeni) => { birim = yeni; for (const [k] of kenarlar) yazNokta(k, deger[k]); });
  const semaKutu = h("div", { class: "kenar-sema" });
  const semaIc = h("div", { class: "kenar-sema-ic" }, page.pdf ? "PDF" : "Sayfa");
  semaKutu.append(semaIc);
  const uyari = h("div", { class: "olcu-uyari", role: "alert" });
  const sinir = OZEL_SINIR_MM.enCok * MM_NOKTA;
  function sema() {
    const W = ic.w + deger.sol + deger.sag, H = ic.h + deger.ust + deger.alt;
    const k = Math.min(150 / W, 150 / H);
    Object.assign(semaKutu.style, { width: (W * k) + "px", height: (H * k) + "px" });
    Object.assign(semaIc.style, { left: (deger.sol * k) + "px", top: (deger.ust * k) + "px", width: (ic.w * k) + "px", height: (ic.h * k) + "px" });
    uyari.textContent = W > sinir || H > sinir ? `Sayfa en çok ${OZEL_SINIR_MM.enCok} mm olabilir.` : "";
    return !uyari.textContent;
  }
  const hazir = (ad, kenar) => h("button", { class: "btn small", type: "button", onTap: () => { for (const [k] of kenarlar) { deger[k] = Math.round(kenar[k] || 0); yazNokta(k, deger[k]); } sema(); } }, ad);
  const hazirlar = h("div", { class: "kenar-hazir" },
    hazir("Sağa not alanı", { sag: ic.w * 0.5 }),
    hazir("Sola not alanı", { sol: ic.w * 0.5 }),
    hazir("Alta not alanı", { alt: ic.h * 0.4 }),
    hazir("Çevresine 15 mm", { sol: 15 * MM_NOKTA, sag: 15 * MM_NOKTA, ust: 15 * MM_NOKTA, alt: 15 * MM_NOKTA }),
    hazir("Boşluk yok", {}));
  const hepsi = anahtarDugmesi("Bütün sayfalara uygula", false);
  const uygula = () => {
    if (!sema()) return;
    closeModal();
    const { uygulanan, atlanan } = store.kenarAyarla(notebookId, page.id, deger, hepsi.deger);
    if (atlanan) toast(`Kenar boşluğu ${uygulanan} sayfaya uygulandı; desenli ${atlanan} sayfa atlandı (yazı çizgilerden kaymasın diye)`);
    else if (hepsi.deger && uygulanan) toast(`Kenar boşluğu ${uygulanan} sayfaya uygulandı`);
    if (uygulanan && onDone) onDone();
  };
  sema();
  openModal(h("div", { class: "sheet-page" },
    h("div", { class: "sheet-head" },
      h("button", { class: "btn ghost", type: "button", onTap: closeModal }, "İptal"),
      h("span", {}, "Kenar Boşluğu"),
      h("button", { class: "btn ghost", type: "button", onTap: uygula }, "Uygula")),
    h("div", { class: "sheet-body kenar-govde" },
      h("div", { class: "kenar-sol" }, semaKutu),
      h("div", { class: "kenar-sag" },
        hazirlar,
        h("div", { class: "kenar-girdiler" }, ...kenarlar.map(([k, ad]) => h("label", { class: "olcu-alan" }, h("span", {}, ad), girdiler[k])), birimler),
        uyari,
        h("div", { class: "sheet-colorbar" }, h("span", {}, "Bütün sayfalara uygula"), hepsi.el),
        h("div", { class: "note" }, (page.pdf
          ? "PDF sayfası kendi ölçüsünde kalır; eklenen boşluk sayfanın deseniyle (Şablonu Değiştir'den seçilir) not alanı olur. Yazıların PDF'le birlikte kayar, PDF'e göre yeri değişmez."
          : "Şablon görseli kendi ölçüsünde kalır, sayfa boşluk kadar büyür; yazılar, nesneler ve örtüler görselle birlikte kayar, görsele göre yerleri değişmez.") +
          " Boşluk küçülünce dışarıda kalan yazı silinmez, boşluk yeniden açılınca görünür. Bütün sayfalara uygularken desenli sayfalar atlanır." +
          " Geri Al bu değişikliği geri almaz ve defterin Geri Al geçmişi sıfırlanır; uygulamadan önce defterin bir kopyası Sürüm Geçmişi'ne alınır.")))
  ));
}

// ── Başka deftere kopyala / taşı (4.4) ─────────────────────────────────────

export function openDeftereAktarSheet(notebookId, page, tasi, onDone) {
  const digerleri = store.activeNotebooks.filter((n) => n.id !== notebookId);
  const kaynak = store.notebook(notebookId);
  const sira = kaynak.pages.findIndex((p) => p.id === page.id) + 1;
  let secili = digerleri[0] ? digerleri[0].id : null;
  let konum = "son";
  const liste = h("div", { class: "aktar-liste", role: "listbox", "aria-label": "Hedef defter" });
  const listeyiCiz = () => liste.replaceChildren(...digerleri.map((n) => h("button", {
    type: "button", role: "option", class: "aktar-defter" + (n.id === secili ? " secili" : ""), "aria-selected": String(n.id === secili),
    onTap: () => { secili = n.id; listeyiCiz(); }
  }, h("span", { class: "aktar-ad" }, n.title), h("span", { class: "aktar-alt" }, [n.folder, `${n.pages.length} sayfa`, n.kilit ? "kilitli" : null].filter(Boolean).join(" · ")))));
  const konumSec = h("div", { class: "segmented" });
  const konumCiz = () => konumSec.replaceChildren(...[["son", "Sona ekle"], ["bas", "Başa ekle"]].map(([k, ad]) =>
    h("button", { type: "button", class: konum === k ? "active" : "", onTap: () => { konum = k; konumCiz(); } }, ad)));
  listeyiCiz(); konumCiz();
  const yap = () => {
    if (!secili) return;
    const hedef = store.notebook(secili);
    const id = store.sayfayiDeftereAktar(notebookId, page.id, secili, { tasi, konum });
    closeModal();
    if (!id) { toast(tasi ? "Sayfa taşınamadı (defterde en az bir sayfa kalmalı)" : "Sayfa kopyalanamadı"); return; }
    toast(`${sira}. sayfa “${hedef.title}” defterine ${tasi ? "taşındı" : "kopyalandı"}`);
    if (onDone) onDone(id, secili);
  };
  const tasinamaz = tasi && kaynak.pages.length <= 1;
  openModal(h("div", { class: "sheet-page" },
    h("div", { class: "sheet-head" },
      h("button", { class: "btn ghost", type: "button", onTap: closeModal }, "İptal"),
      h("span", {}, tasi ? "Başka Deftere Taşı" : "Başka Deftere Kopyala"),
      h("button", { class: "btn ghost", type: "button", disabled: !secili || tasinamaz, onTap: yap }, tasi ? "Taşı" : "Kopyala")),
    h("div", { class: "sheet-body" },
      digerleri.length ? liste : h("div", { class: "note" }, "Başka defter yok. Önce kütüphaneden yeni bir defter oluştur."),
      digerleri.length ? h("div", { class: "sheet-colorbar" }, h("span", {}, "Yeri"), konumSec) : null,
      h("div", { class: "note" }, tasinamaz ? "Defterde tek sayfa var: taşınamaz, kopyalanabilir."
        : tasi ? "Sayfa bu defterden çıkar, seçtiğin deftere geçer. Yazılar, fotoğraflar, PDF ve sesli notlar onunla gider; bu sayfaya verilmiş bağlantılar yeni yerini gösterir."
        : "Sayfanın kopyası seçtiğin deftere eklenir: yazılar, fotoğraflar, PDF ve sesli notlar dahil. Bu defterdeki sayfa yerinde kalır."))
  ));
}

export function openAddPageSheet(notebookId, currentIndex, onAdded) {
  const notebook = store.notebook(notebookId);
  const pageCount = Math.max(notebook.pages.length, 1);
  const current = notebook.pages[currentIndex];
  const fallback = current ? (current.templateAsset ? ("custom:" + (store.settings.templates.find((t) => t.asset === current.templateAsset) || {}).id) : "builtin:" + current.paper) : "builtin:ruled";
  // Boyut: varsayılan olarak ŞU ANKİ sayfayla aynı — defterin ortasına başka
  // ölçüde bir sayfa düşmesi istisna olmalı, kural değil.
  const state = {
    selection: store.initialTemplate(fallback),
    insertIndex: Math.min(currentIndex + 1, pageCount),
    bg: current && current.bg ? current.bg : null,
    // Çizgi ayarı da şu anki sayfadan (rengi gibi): defterin bir bölümü sık çizgiliyse yeni sayfa da öyle.
    cizgi: current && current.cizgi ? { ...current.cizgi } : null
  };
  let tab = state.selection.startsWith("custom:") || store.settings.templates.length ? "mine" : "patterns";
  const bugun = new Date();
  const plan = { yil: bugun.getFullYear(), ay: bugun.getMonth(), aySayisi: 12, haftalik: true, yilSayfasi: true };

  const gridHost = h("div");
  const note = h("div", { class: "note" });
  const tabs = h("div", { class: "segmented" });
  const addButton = h("button", { class: "btn ghost", type: "button", onTap: add }, "Ekle");

  function rerender() {
    tabs.replaceChildren(
      ...[["mine", "Şablonlarım"], ["patterns", "Desenler"], ["plan", "Planlayıcı"], ["pdf", "PDF'ten"]].map(([key, title]) =>
        h("button", { type: "button", class: tab === key ? "active" : "", onTap: () => { tab = key; rerender(); } }, title))
    );
    addButton.hidden = tab === "pdf" || tab === "plan";
    addButton.disabled = !state.selection;
    if (tab === "plan") {
      gridHost.replaceChildren(planlayiciPaneli());
      note.textContent = "";
    } else if (tab === "pdf") {
      gridHost.replaceChildren(h("div", {},
        h("button", { class: "btn primary", type: "button", onTap: importPDF }, "PDF Seç"),
        h("div", { class: "note" }, "Seçtiğin PDF'in bütün sayfaları \"Ekleneceği yer\"den başlayarak defterine eklenir. PDF sayfası arkada durur, el yazın ayrı katmanda üstüne yazılır. Her sayfa kendi oranını korur.")
      ));
      note.textContent = "";
    } else {
      buildGrid(gridHost, tab, state, rerender);
      note.textContent = "Fotoğraflar veya Dosyalar'dan eklediğin her görsel burada şablon olarak kalır; her sayfaya ayrı şablon seçebilirsin. Boyutu aşağıdan seçersin; varsayılanı Ayarlar'da.";
    }
  }

  const positionSelect = h("select", { class: "select", "aria-label": "Ekleneceği yer", onChange: (e) => { state.insertIndex = Number(e.target.value); } },
    h("option", { value: "0" }, "Başa"),
    ...Array.from({ length: pageCount }, (_, i) => h("option", { value: String(i + 1) }, `${i + 1}. sayfadan sonra`))
  );
  positionSelect.value = String(state.insertIndex);

  // Boyut: varsayılan olarak şu anki sayfanınki (hazır ölçü değilse "Özel ölçü" seçili gelir).
  const boyutSecimi = boyutSecici(current ? current.size : null, store.settings.pageSize);

  function add() {
    if (!state.selection) return;
    const size = boyutSecimi.deger();
    if (!size) { toast("Sayfa boyutu geçersiz: özel ölçüyü düzelt ya da hazır bir ölçü seç"); return; }
    const id = store.addPage(notebookId, state.insertIndex, state.selection, { size, cizgi: state.cizgi });
    if (id && state.bg) store.setPageColor(notebookId, id, state.bg, false);
    closeModal();
    if (id && onAdded) onAdded(id);
  }

  /** Planlayıcı sekmesi (3.6): yıl, başlangıç ayı, kaç ay; haftalık sayfalar ve yıl özeti. */
  function planlayiciPaneli() {
    const kutu = h("div", { class: "plan-panel" });
    const sec = (ad, secenekler, deger, degisince) => {
      const el = h("select", { class: "select", "aria-label": ad, onChange: (e) => { degisince(e.target.value); ciz(); } },
        ...secenekler.map(([v, t]) => h("option", { value: String(v) }, t)));
      el.value = String(deger);
      return el;
    };
    const yillar = Array.from({ length: 5 }, (_, i) => bugun.getFullYear() - 1 + i);
    const yilSec = sec("Yıl", yillar.map((y) => [y, String(y)]), plan.yil, (v) => { plan.yil = Number(v); });
    const aySec = sec("Başlangıç ayı", AYLAR.map((a, i) => [i, a]), plan.ay, (v) => { plan.ay = Number(v); });
    const sureSec = sec("Kaç ay", [[1, "1 ay"], [3, "3 ay"], [6, "6 ay"], [12, "12 ay"]], plan.aySayisi, (v) => { plan.aySayisi = Number(v); });
    const haftalik = anahtarDugmesi("Haftalık sayfalar", plan.haftalik, (v) => { plan.haftalik = v; ciz(); });
    const yilOzet = anahtarDugmesi("Yıl özeti sayfası", plan.yilSayfasi, (v) => { plan.yilSayfasi = v; ciz(); });
    const onizlemeler = h("div", { class: "plan-onizleme" });
    const bilgi = h("div", { class: "note" });
    const ekle = h("button", { class: "btn primary", type: "button", onTap: planlayiciEkle }, "Planlayıcıyı Ekle");
    function ciz() {
      const adet = planlayiciSayfaSayisi(plan);
      const ornek = (baslik, p) => {
        const c = document.createElement("canvas");
        drawPaper(c, "plan", 120, 170, state.bg || undefined, { onizleme: true, plan: p });
        return h("div", { class: "template-cell plan-ornek" }, h("div", { class: "preview" }, c), h("div", { class: "name" }, baslik));
      };
      const ilkAy = new Date(Date.UTC(plan.yil, plan.ay, 1));
      const ilkPzt = new Date(ilkAy.getTime() - ((ilkAy.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10);
      const aylar = Array.from({ length: plan.aySayisi }, (_, i) => { const t = new Date(Date.UTC(plan.yil, plan.ay + i, 1)); return [t.getUTCFullYear(), t.getUTCMonth()]; });
      onizlemeler.replaceChildren(
        plan.yilSayfasi && plan.aySayisi > 1 ? ornek("Yıl özeti", { tur: "yil", aylar }) : null,
        ornek("Ay", { tur: "ay", yil: plan.yil, ay: plan.ay, yilVar: plan.yilSayfasi && plan.aySayisi > 1 }),
        plan.haftalik ? ornek("Hafta", { tur: "hafta", pazartesi: ilkPzt, ayYil: plan.yil, ayAy: plan.ay, oncekiVar: false, sonrakiVar: true }) : null);
      bilgi.textContent = `${adet} sayfa "Ekleneceği yer"den başlayarak eklenir. Sayfalar birbirine bağlı: aydaki hafta numarasına, haftadaki ay adına ve ‹ › oklarına dokununca o sayfa açılır (mavi bağlantı işaretleri).`;
    }
    function planlayiciEkle() {
      const size = boyutSecimi.deger();
      if (!size) { toast("Sayfa boyutu geçersiz: özel ölçüyü düzelt ya da hazır bir ölçü seç"); return; }
      const sonuc = store.planlayiciEkle(notebookId, state.insertIndex, { ...plan, size });
      if (sonuc && state.bg) {
        const ids = new Set(store.notebook(notebookId).pages.slice(state.insertIndex, state.insertIndex + sonuc.adet).map((p) => p.id));
        store.mutate(notebookId, (n) => { for (const p of n.pages) if (ids.has(p.id)) p.bg = state.bg; }, true);
      }
      closeModal();
      if (sonuc) toast(`Planlayıcı eklendi: ${sonuc.adet} sayfa`);
      if (sonuc && sonuc.ilk && onAdded) onAdded(sonuc.ilk);
    }
    ciz();
    kutu.append(
      h("div", { class: "plan-secimler" },
        h("label", { class: "plan-alan" }, h("span", {}, "Yıl"), yilSec),
        h("label", { class: "plan-alan" }, h("span", {}, "Başlangıç ayı"), aySec),
        h("label", { class: "plan-alan" }, h("span", {}, "Süre"), sureSec)),
      h("div", { class: "plan-secimler" },
        h("div", { class: "plan-alan yatay" }, h("span", {}, "Haftalık sayfalar"), haftalik.el),
        h("div", { class: "plan-alan yatay" }, h("span", {}, "Yıl özeti"), yilOzet.el)),
      onizlemeler, bilgi, ekle);
    return kutu;
  }

  async function importPDF() {
    const file = await pickFile("file-pdf");
    if (!file) return;
    toast("PDF açılıyor…");
    try {
      const asset = await store.importAsset(file, file.name);
      const sizes = await pdfPageSizes(asset);
      if (!sizes.length) { toast("PDF açılamadı ya da boş."); await store.removeAsset(asset); return; }
      const id = store.addPDFPages(notebookId, state.insertIndex, asset, sizes);
      closeModal();
      toast(`${sizes.length} PDF sayfası eklendi`);
      if (id && onAdded) onAdded(id);
    } catch (error) {
      toast("PDF eklenemedi: " + error.message);
    }
  }

  rerender();
  openModal(h("div", { class: "sheet-page" },
    h("div", { class: "sheet-head" },
      h("button", { class: "btn ghost", type: "button", onTap: closeModal }, "İptal"),
      h("span", {}, "Sayfa Ekle"),
      addButton),
    h("div", { class: "sheet-body" },
      h("div", { class: "sheet-toolbar" }, tabs, h("div", { style: { display: "flex", alignItems: "center", gap: "10px", color: "var(--muted)" } }, "Ekleneceği yer", positionSelect)),
      gridHost,
      h("div", { class: "sheet-colorbar" }, h("span", {}, "Sayfa boyutu"), boyutSecimi.el),
      h("div", { class: "sheet-colorbar" }, h("span", {}, "Kağıt rengi"), pageColorRow(state)),
      note)
  ), { wide: true });
}

/** Yalnızca şablon seçimi: Sayfalar ekranı ve Ayarlar için. */
export function openTemplatePicker(onSelect, initial = null, { kapsam = false } = {}) {
  const state = { selection: initial, tum: false };
  // kapsam: "Bu sayfa / Tüm sayfalar" seçimi gösterilsin (defter içinden şablon değiştirirken)
  const kapsamSec = kapsam ? h("div", { class: "segmented" }) : null;
  const kapsamCiz = () => kapsamSec && kapsamSec.replaceChildren(
    h("button", { type: "button", class: state.tum ? "" : "active", onTap: () => { state.tum = false; kapsamCiz(); } }, "Bu sayfa"),
    h("button", { type: "button", class: state.tum ? "active" : "", onTap: () => { state.tum = true; kapsamCiz(); } }, "Tüm sayfalar"));
  kapsamCiz();
  let tab = store.settings.templates.length ? "mine" : "patterns";
  const gridHost = h("div");
  const tabs = h("div", { class: "segmented" });
  function rerender() {
    tabs.replaceChildren(
      ...[["mine", "Şablonlarım"], ["patterns", "Desenler"]].map(([key, title]) =>
        h("button", { type: "button", class: tab === key ? "active" : "", onTap: () => { tab = key; rerender(); } }, title))
    );
    buildGrid(gridHost, tab, state, rerender);
  }
  rerender();
  openModal(h("div", { class: "sheet-page" },
    h("div", { class: "sheet-head" },
      h("button", { class: "btn ghost", type: "button", onTap: closeModal }, "İptal"),
      h("span", {}, "Şablon Seç"),
      h("button", { class: "btn ghost", type: "button", onTap: () => { if (state.selection) { closeModal(); onSelect(state.selection, state.tum); } } }, "Seç")),
    h("div", { class: "sheet-body" }, h("div", { class: "sheet-toolbar" }, tabs, kapsamSec), gridHost)
  ), { wide: true });
}
