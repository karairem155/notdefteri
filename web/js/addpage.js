// Sayfa Ekle (11-SayfaEkle.png): Şablonlarım / Desenler / PDF'ten sekmeleri, "Ekleneceği yer" seçimi.
// Ayrıca tek başına şablon seçici (Sayfalar ekranındaki "Şablonu değiştir").
import { store, PAPER_STYLES, PAGE_SIZES, pageSizeKey, uid } from "./store.js";
import { h, svgIcon, openModal, closeModal, actionSheet, promptDialog, toast, pickFile } from "./ui.js";
import { drawPaper, pdfPageSizes } from "./paper.js";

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

/** Boyut listesi — hem sayfa eklerken hem boyut değiştirirken aynı liste. */
function sizeSelect(value, label = "Sayfa boyutu") {
  const option = ([k, v]) => h("option", { value: k }, v.note ? `${v.title} · ${v.note}` : v.title);
  const el = h("select", { class: "select", "aria-label": label },
    h("optgroup", { label: "Dikey" }, ...Object.entries(PAGE_SIZES).filter(([, v]) => !v.landscape).map(option)),
    h("optgroup", { label: "Yatay" }, ...Object.entries(PAGE_SIZES).filter(([, v]) => v.landscape).map(option)));
  el.value = value;
  return el;
}

/**
 * Var olan sayfanın ölçüsünü değiştirme sayfası.
 *
 * İçerik kırpılmıyor: yeni ölçüye oranı korunarak sığdırılıyor
 * (store.resizePage). Hem Sayfalar ızgarasından hem editörden açılıyor.
 */
export function openPageSizeSheet(notebookId, page, onDone) {
  let hepsi = false;
  const secim = sizeSelect(pageSizeKey(page.size) || store.settings.pageSize);
  const anahtar = h("button", { class: "toggle", type: "button", role: "switch", "aria-checked": "false", "aria-label": "Bütün sayfalara uygula",
    onTap: () => { hepsi = !hepsi; anahtar.classList.toggle("on", hepsi); anahtar.setAttribute("aria-checked", String(hepsi)); } });

  const uygula = () => {
    const size = PAGE_SIZES[secim.value];
    closeModal();
    if (!size) return;
    const atlanan = store.resizePage(notebookId, page.id, size, hepsi);
    if (atlanan) toast(`${atlanan} PDF sayfası kendi ölçüsünde kaldı`);
    if (onDone) onDone();
  };

  openModal(h("div", { class: "sheet-page" },
    h("div", { class: "sheet-head" },
      h("button", { class: "btn ghost", type: "button", onTap: closeModal }, "İptal"),
      h("span", {}, "Sayfa Boyutu"),
      h("button", { class: "btn ghost", type: "button", onTap: uygula }, "Uygula")),
    h("div", { class: "sheet-body" },
      h("div", { class: "sheet-colorbar" }, h("span", {}, "Yeni boyut"), secim),
      h("div", { class: "sheet-colorbar" }, h("span", {}, "Bütün sayfalara uygula"), anahtar),
      h("div", { class: "note" }, "Yazılar, nesneler ve örtüler kırpılmaz: oranı korunarak yeni ölçüye sığdırılır, artan boşluk iki yana eşit dağıtılır. PDF'ten gelen sayfalar kendi ölçüsünde kalır."))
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
    size: (current && pageSizeKey(current.size)) || store.settings.pageSize
  };
  let tab = state.selection.startsWith("custom:") || store.settings.templates.length ? "mine" : "patterns";

  const gridHost = h("div");
  const note = h("div", { class: "note" });
  const tabs = h("div", { class: "segmented" });
  const addButton = h("button", { class: "btn ghost", type: "button", onTap: add }, "Ekle");

  function rerender() {
    tabs.replaceChildren(
      ...[["mine", "Şablonlarım"], ["patterns", "Desenler"], ["pdf", "PDF'ten"]].map(([key, title]) =>
        h("button", { type: "button", class: tab === key ? "active" : "", onTap: () => { tab = key; rerender(); } }, title))
    );
    addButton.hidden = tab === "pdf";
    addButton.disabled = !state.selection;
    if (tab === "pdf") {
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

  const boyutSecimi = sizeSelect(state.size);
  boyutSecimi.addEventListener("change", (e) => { state.size = e.target.value; });

  function add() {
    if (!state.selection) return;
    const size = PAGE_SIZES[state.size] || PAGE_SIZES[store.settings.pageSize];
    const id = store.addPage(notebookId, state.insertIndex, state.selection, { size });
    if (id && state.bg) store.setPageColor(notebookId, id, state.bg, false);
    closeModal();
    if (id && onAdded) onAdded(id);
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
      h("div", { class: "sheet-colorbar" }, h("span", {}, "Sayfa boyutu"), boyutSecimi),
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
