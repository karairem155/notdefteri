// Sol kenar panelleri (tasarım ekranları): Kalem Ayarları, Silgi Ayarları, Şekiller ve Cetvel,
// Seçim, Favoriler, Renk Seçici. Editör bir `ctx` verir; paneller durumu oradan okur/yazar.
import { h, svgIcon, toast, promptDialog, actionSheet, pressable, popoverMenu, confirmDialog } from "./ui.js";
import { DESENLER, CIZGILI_UCLAR, KEMENT_TURLERI, kementSuzgeci, kaligrafiAyari } from "./ink.js";
import { EZBER_STILLERI, BANT_RENKLERI } from "./ortu.js";
import { SEMBOL_KATEGORILERI, sembolSvgYolu } from "./semboller.js";

export const WIDTH_PRESETS = [1.2, 2, 3.2, 4.8, 8];          // mm karşılığı: 0.3 0.5 0.8 1.2 2.0
export const HL_PRESETS = [6, 8, 10, 14, 20];
/** Sulu ve yağlı boya geniş fırça: hazır kalınlıklar ve kaydırıcı aralığı. */
const BOYA_PRESETS = [6, 10, 16, 24, 32];
const BOYA_ARALIK = { sulu: [3, 40], yagli: [3, 30] };

/** Fosforlunun hazır vurgu renkleri: kalem panelinde fosforlu seçiliyken ilk sırada. */
export const VURGU_RENKLERI = [["Sarı", "#FFD60A"], ["Yeşil", "#7CE35A"], ["Pembe", "#FF7EB6"], ["Mavi", "#5AC8FA"], ["Turuncu", "#FF9F3A"]];

/** Hazır tema paletleri (Renk Seçici > Paletler). */
export const HAZIR_PALETLER = [
  { id: "pastel", ad: "Pastel", renkler: ["#F7C5CC", "#F9DDB1", "#FBF3B9", "#CDEAC0", "#BFE3F2", "#C9C3EC", "#EFC3E6", "#E8E2D6"] },
  { id: "doga", ad: "Doğa", renkler: ["#2F5D3A", "#5E8C4A", "#A3B85C", "#D9C98A", "#A67C52", "#6B4F36", "#8FB7A0"] },
  { id: "okyanus", ad: "Okyanus", renkler: ["#0B3C5D", "#1F6F8B", "#2BB5B5", "#7FD1D8", "#BFE6EA", "#3B7DD8", "#1C2E4A"] },
  { id: "vintage", ad: "Vintage", renkler: ["#8C2F39", "#B5651D", "#D9A441", "#6E7F4F", "#44617B", "#7A5C7A", "#3E3A36", "#E8DCC4"] },
  { id: "neon", ad: "Neon", renkler: ["#FF2E88", "#FF8A00", "#FFE600", "#39FF14", "#00E5FF", "#7C4DFF", "#FF3B30"] }
];

/**
 * Seçilebilecek bütün paletler: Favoriler (düzenlenir), Sık Kullanılan (kendiliğinden), hazırlar ve
 * kullanıcının kaydettikleri. Her biri { key, ad, renkler, tur: "favori" | "sik" | "hazir" | "ozel" }.
 */
export function paletler(store) {
  const s = store.settings;
  return [
    { key: "favori", ad: "Favoriler", renkler: s.palette || [], tur: "favori" },
    { key: "sik", ad: "Sık Kullanılan", renkler: store.sikRenkler ? store.sikRenkler(8) : [], tur: "sik" },
    ...HAZIR_PALETLER.map((p) => ({ key: p.id, ad: p.ad, renkler: p.renkler, tur: "hazir" })),
    ...(s.ozelPaletler || []).map((p) => ({ key: "ozel:" + p.id, id: p.id, ad: p.ad, renkler: p.renkler || [], tur: "ozel" }))
  ];
}

/** Şu an seçili palet (kaydı silinmişse Favoriler). */
export function aktifPalet(store) {
  const liste = paletler(store);
  return liste.find((p) => p.key === store.settings.renkPaleti) || liste[0];
}

/** Kalınlık gösterimi: sayfa birimi / 4 ≈ mm. */
export function mm(width) {
  return (Math.round((width / 4) * 10) / 10).toFixed(1);
}

// ---------- ortak parçalar ----------

export function shell(title, onClose, ...children) {
  let icon = null;
  if (typeof title === "object") { icon = title.icon; title = title.title; }
  return h("div", { class: "side-panel", role: "dialog", "aria-label": title },
    h("div", { class: "sp-head" }, h("h2", {}, icon ? h("span", { class: "sp-title-icon" }, svgIcon(icon, 24)) : null, title), h("button", { class: "sp-close", type: "button", "aria-label": "Kapat", onTap: onClose }, svgIcon("close", 18))),
    h("div", { class: "sp-body" }, ...children.filter(Boolean)));
}

function section(text) {
  return h("div", { class: "sp-section" }, text);
}

/** iPad'deki gibi gruplu liste kartı: içindeki satırların arası ince çizgi. */
function grup(...satirlar) {
  return h("div", { class: "sp-grup" }, ...satirlar.filter(Boolean));
}

/** Kaydırıcılı satır: üstte ad ve değer, altta kaydırıcı. */
function kaydirSatiri(ad, deger, kaydirici) {
  return h("div", { class: "sp-kaydir" }, h("div", { class: "sp-label-row" }, h("span", {}, ad), deger), kaydirici);
}

/** Simge üstte, ad altta: hızlı eylem karosu. */
function karo(icon, ad, renk, onTap) {
  return h("button", { class: "sp-karo", type: "button", onTap },
    h("span", { class: "sp-karo-simge", style: { "--s": renk } }, svgIcon(icon, 26)), h("span", { class: "sp-karo-ad" }, ad));
}

/** Kalınlık örnekleri: gerçek çizgi kalınlığında kısa izler. */
function kalinlikSecici(degerler, simdiki, onPick) {
  const enKalin = Math.max(...degerler);
  return h("div", { class: "sp-kalinlik", role: "group", "aria-label": "Hazır kalınlıklar" }, ...degerler.map((v) =>
    h("button", { type: "button", class: "sp-kalinlik-dugme" + (Math.abs(v - simdiki) < 0.05 ? " active" : ""), "aria-label": mm(v) + " mm", "aria-pressed": String(Math.abs(v - simdiki) < 0.05), onTap: () => onPick(v) },
      h("span", { class: "sp-kalinlik-iz", style: { height: Math.max(1.5, 1 + (v / enKalin) * 12) + "px" } }))));
}

function labelRow(label, value) {
  return h("div", { class: "sp-label-row" }, h("span", {}, label), h("span", { class: "sp-value" }, value));
}

/** Dolu kısmın oranı CSS'e geçiyor — çubuğu kendimiz çiziyoruz (bkz. .sp-range). */
function fillRange(el) {
  const min = Number(el.min);
  const max = Number(el.max);
  const pct = max > min ? ((Number(el.value) - min) / (max - min)) * 100 : 0;
  el.style.setProperty("--p", Math.max(0, Math.min(100, pct)) + "%");
}

export function slider({ min, max, step, value, onInput, onBitti, label }) {
  const el = h("input", { type: "range", class: "sp-range", min: String(min), max: String(max), step: String(step), value: String(value), "aria-label": label,
    onInput: (e) => { fillRange(el); onInput(Number(e.target.value)); } });
  fillRange(el);
  if (onBitti) el.addEventListener("change", onBitti);   // parmak kalkınca
  return el;
}

function presetRow(values, current, onPick, fmt) {
  return h("div", { class: "sp-presets" }, ...values.map((v) =>
    h("button", { type: "button", class: "sp-preset" + (Math.abs(v - current) < 0.05 ? " active" : ""), onTap: () => onPick(v) }, fmt(v))));
}

function toggle(on, onChange) {
  const el = h("button", { class: "toggle pink" + (on ? " on" : ""), type: "button", role: "switch", "aria-checked": String(on),
    onTap: () => { on = !on; el.classList.toggle("on", on); el.setAttribute("aria-checked", String(on)); onChange(on); } });
  return el;
}

function toggleRow(title, sub, on, onChange, icon) {
  return h("div", { class: "sp-toggle-row" },
    icon ? h("div", { class: "sp-row-icon" }, svgIcon(icon, 26)) : null,
    h("div", { class: "sp-row-text" }, h("div", { class: "sp-row-title" }, title), sub ? h("div", { class: "sp-row-sub" }, sub) : null),
    toggle(on, onChange));
}

function optionCards(options, current, onPick) {
  // Altıdan fazla seçenek tek sıraya sığmıyor: üçerli iki sıra.
  return h("div", { class: "sp-cards", style: { gridTemplateColumns: `repeat(${options.length > 4 ? 3 : options.length}, 1fr)` } }, ...options.map((o) =>
    h("button", { type: "button", class: "sp-option" + (o.key === current ? " active" : ""), onTap: () => onPick(o.key) },
      h("div", { class: "sp-option-icon" }, svgIcon(o.icon, 30)),
      h("div", { class: "sp-option-title" }, o.title),
      o.sub ? h("div", { class: "sp-option-sub" }, o.sub) : null)));
}

function colorRow(label, color, onOpen) {
  return h("div", { class: "sp-color-row" },
    h("span", {}, label),
    h("span", { class: "sp-color-dot", style: { "--c": color } }),
    h("button", { class: "sp-link-btn", type: "button", onTap: onOpen }, "Renkleri aç", svgIcon("forward", 16)));
}

// ---------- Kalem Ayarları ----------

const UCLAR = [["pen", "Jel"], ["fineliner", "Fineliner"], ["dolma", "Dolma"], ["kaligrafi", "Kaligrafi"], ["firca", "Fırça"], ["sulu", "Sulu boya"], ["yagli", "Yağlı boya"], ["sim", "Sim"], ["pencil", "Kurşun"], ["highlighter", "Fosforlu"], ["desen", "Desen"], ["frosted", "Buzlu"]];
/** Yeni uçların kısa anlatımı (uç seçiliyken renklerin altında). */
const UC_ACIKLAMASI = {
  sulu: "Saydam boya: kenarı koyulaşır, katlar üst üste binince koyulaşır. Üstünden gidip gelmek yazıyı silmez, kalem durunca şekle dönmez.",
  yagli: "Opak, kenarı pürüzlü geniş fırça; kıl izi bırakır. Boyarken gidip gelmek yazıyı silmez.",
  sim: "Renkli çizgide ince parıltılar; parıltılar her açılışta ve dışa aktarmada aynı yerde."
};
const HOLD_NAMES = ["Devre dışı", "Kısa", "Varsayılan", "Uzun"];
const HOLD_VALUES = [0, 350, 600, 950];

/** Çizgi türü (düz / kesik / noktalı): kalem ve şekil panelinde aynı seçici. */
const CIZGI_TURLERI = [["duz", "Düz", ""], ["kesik", "Kesik", "5 4"], ["noktali", "Noktalı", "0.1 4.5"]];
function cizgiTuruSecici(simdiki, onPick) {
  const tur = simdiki || "duz";
  const ornek = (dizi) => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 34 8");
    svg.setAttribute("width", "34");
    svg.setAttribute("height", "8");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = `<path d="M3 4H31" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"${dizi ? ` stroke-dasharray="${dizi}"` : ""} fill="none"/>`;
    return svg;
  };
  return h("div", { class: "sp-satir" },
    h("div", { class: "sp-label-row" }, h("span", {}, "Çizgi"), h("span", { class: "sp-value" }, CIZGI_TURLERI.find(([k]) => k === tur)[1])),
    h("div", { class: "sp-seg kp-cizgi-turu", role: "group", "aria-label": "Çizgi türü" }, ...CIZGI_TURLERI.map(([k, ad, dizi]) =>
      h("button", { type: "button", class: k === tur ? "active" : "", "aria-label": ad, "aria-pressed": String(k === tur), onTap: () => onPick(k) }, ornek(dizi), h("span", {}, ad)))));
}

export function penPanel(ctx) {
  const s = ctx.store.settings;
  const body = h("div");
  /** Desen kalemi: hazır şekiller, içe aktarılan fırçalar ve "Fırça içe aktar". */
  const desenSecici = () => {
    const tool = ctx.tool();
    if (tool.tool !== "desen") return [];
    const secili = tool.desen || "kalp";
    const hucre = (deger, ad, ic) => h("button", { type: "button", class: "desen-hucre" + (secili === deger ? " secili" : ""), "aria-label": ad,
      onTap: () => { ctx.setTool({ desen: deger }); build(); } }, ic, h("span", {}, ad));
    const ornek = (ad) => {
      const c = document.createElement("canvas");
      c.width = c.height = 64;
      const g = c.getContext("2d");
      ctx.desenOrnek(g, ad, tool.color);
      return c;
    };
    const ozeller = (s.ozelFircalar || []).map((f) => {
      const img = h("img", { alt: "", draggable: "false" });
      ctx.store.assetURL(f.asset).then((u) => { if (u) img.src = u; });
      return hucre("ozel:" + f.asset, f.ad || "Fırçam", img);
    });
    return [
      section("Desen"),
      h("div", { class: "desen-izgara" }, ...DESENLER.map(([k, ad]) => hucre(k, ad, ornek(k))), ...ozeller,
        h("button", { type: "button", class: "desen-hucre ekle", onTap: async () => { await ctx.fircaIceAktar(); build(); } }, svgIcon("plus", 22), h("span", {}, "Fırça ekle"))),
      h("div", { class: "sp-row-sub", style: { marginTop: "6px" } }, "Kendi fırçanı ekle: saydam arka planlı bir PNG (damla, yıldız, el çizimi bir şekil) seç; çizgi boyunca basılır.")
    ];
  };

  /**
   * Kaligrafi ucu: uç açısı (düz kesik ucun kâğıttaki duruşu) ve kontrast (ince ile kalın yerin farkı).
   * Yeni çizgilere uygulanır; yazılmış çizgi kendi açısını taşır, ayar değişince bozulmaz.
   */
  const kaligrafiAyarlari = (onizle) => {
    if (ctx.tool().tool !== "kaligrafi") return [];
    const k = kaligrafiAyari({});
    const aciDeger = h("span", { class: "sp-value" }, Math.round(k.aci) + "°");
    const kontrastDeger = h("span", { class: "sp-value" }, "%" + Math.round(k.kontrast * 100));
    // Ucun küçük resmi: açıyla döner, kontrastla incelir.
    const uc = h("span", { class: "kg-uc-ornek", "aria-hidden": "true" });
    const ucCiz = (a) => { uc.style.transform = `rotate(${a.aci}deg)`; uc.style.height = Math.max(1.5, 18 * (1 - a.kontrast)) + "px"; };
    ucCiz(k);
    const yaz = (degisen) => {
      const yeni = { ...kaligrafiAyari({}), ...degisen };
      ctx.store.setSetting("kaligrafi", yeni);
      aciDeger.textContent = Math.round(yeni.aci) + "°";
      kontrastDeger.textContent = "%" + Math.round(yeni.kontrast * 100);
      ucCiz(yeni);
      onizle();
    };
    return [grup(
      h("div", { class: "sp-kaydir kg-satir" },
        h("div", { class: "sp-label-row" }, h("span", {}, "Uç açısı"), h("span", { class: "kg-deger" }, h("span", { class: "kg-uc-kutu" }, uc), aciDeger)),
        slider({ min: 0, max: 175, step: 5, value: Math.round(k.aci), label: "Uç açısı", onInput: (v) => yaz({ aci: v }) })),
      kaydirSatiri("Kontrast", kontrastDeger, slider({ min: 0, max: 95, step: 5, value: Math.round(k.kontrast * 100), label: "Kontrast",
        onInput: (v) => yaz({ kontrast: v / 100 }) })),
      h("div", { class: "sp-row-sub" }, "Düz kesik uç: uca dik giden çizgi kalın, uç yönünde giden ince olur. Kontrast arttıkça ince yerler incelir."))];
  };

  /** PDF'te satıra hizalama ve fosforlunun kalınlık aralığı. */
  const pdfAyarlari = () => {
    const tool = ctx.tool();
    if (["pencil", "desen", "firca", "sulu", "yagli"].includes(tool.tool)) return [];
    const acik = s.pdfHizala !== false;
    const satirlar = [toggleRow("PDF'te Satıra Hizala", tool.tool === "highlighter"
      ? "PDF metninin üstünden geçerken fosforlu satıra oturur, düz ve satır boyunda olur."
      : "PDF metninin altından geçerken çizgi satırın altına düz oturur.", acik, (v) => { ctx.store.setSetting("pdfHizala", v); build(); })];
    if (acik && tool.tool === "highlighter") {
      const [en, ek] = s.fosforluAralik || [3, 18];
      const deger = h("span", { class: "sp-value" }, `${mm(en)} – ${mm(ek)}`);
      const yaz = (a, b) => { ctx.store.setSetting("fosforluAralik", [a, b]); deger.textContent = `${mm(a)} – ${mm(b)}`; };
      satirlar.push(
        h("div", { class: "sp-label-row", style: { marginTop: "12px" } }, h("span", {}, "Satırda kalınlık aralığı"), deger),
        h("div", { class: "sp-row-sub" }, "Kalınlık yazının boyuna göre ayarlanır; bu aralığın dışına çıkmaz."),
        h("div", { class: "aralik-satir" }, h("span", {}, "En ince"),
          slider({ min: 2, max: 24, step: 0.5, value: en, label: "En ince", onInput: (v) => { const b = Math.max(v, (s.fosforluAralik || [3, 18])[1]); yaz(v, b); } })),
        h("div", { class: "aralik-satir" }, h("span", {}, "En kalın"),
          slider({ min: 2, max: 36, step: 0.5, value: ek, label: "En kalın", onInput: (v) => { const a = Math.min(v, (s.fosforluAralik || [3, 18])[0]); yaz(a, v); } })));
    }
    return satirlar;
  };
  /**
   * Renk satırı: seçili paletin renkleri (varsayılan Favoriler) + palette olmayan son renkler, tek
   * sırada (yana kayar); sonda renk çemberi Renk Seçici'yi açar. Fosforluda önce hazır vurgu renkleri.
   * Renge uzun basınca: favori ise favorilerden çıkar, değilse favorilere ekle.
   * Renk kullanmayan araçta (buzlu) gösterilmez.
   */
  const renkSatiri = (tool) => {
    const secili = (tool.color || "").toUpperCase();
    const palet = aktifPalet(ctx.store);
    const favoriler = (s.palette || []).map((c) => c.toUpperCase());
    const vurgu = tool.tool === "highlighter" ? VURGU_RENKLERI.map(([ad, c]) => [ad, c.toUpperCase()]) : [];
    const vurguKume = new Set(vurgu.map(([, c]) => c));
    const ana = palet.renkler.map((c) => c.toUpperCase()).filter((c) => !vurguKume.has(c));
    const son = (s.recentColors || []).map((c) => c.toUpperCase()).filter((c) => !ana.includes(c) && !vurguKume.has(c)).slice(0, 8);
    const renk = (c, etiket) => {
      const fav = favoriler.includes(c);
      const el = h("button", { class: "cp-swatch" + (c === secili ? " selected" : ""), type: "button", style: { "--c": c },
        "aria-label": `${etiket} ${colorName(c)} (${c}); uzun bas: ${fav ? "favorilerden çıkar" : "favorilere ekle"}`, "aria-pressed": String(c === secili) });
      pressable(el, {
        onTap: () => { ctx.setColor(c); build(); },
        onLong: () => actionSheet(colorName(c) + " · " + c, [fav
          ? { title: "Favori renklerden çıkar", destructive: true, disabled: s.palette.length <= 1, onSelect: () => { ctx.store.removePaletteColor(c); build(); ctx.rerender(); } }
          : { title: "Favori renklere ekle", onSelect: () => { ctx.store.addPaletteColor(c); build(); ctx.rerender(); } }])
      });
      return el;
    };
    const ayrac = () => h("span", { class: "kp-renk-ayrac", "aria-hidden": "true" });
    const paletSec = (e) => popoverMenu((e && e.currentTarget) || document.body, [
      ...paletler(ctx.store).map((p) => ({ title: (p.key === palet.key ? "✓ " : "") + p.ad, onSelect: () => { ctx.store.setSetting("renkPaleti", p.key); build(); } })),
      { title: "Paletleri düzenle…", onSelect: () => ctx.openColor() }
    ], { title: "Palet" });
    return h("div", { class: "kp-renk-blok" },
      h("div", { class: "sp-label-row kp-palet-satir" }, h("span", {}, tool.tool === "highlighter" ? "Vurgu rengi" : "Renk"),
        h("button", { class: "sp-metin-dugme kp-palet-dugme", type: "button", "aria-label": "Palet: " + palet.ad + "; değiştir", onTap: paletSec }, palet.ad, svgIcon("down", 14))),
      h("div", { class: "kp-renkler", role: "group", "aria-label": "Renk" },
        ...vurgu.map(([ad, c]) => renk(c, "Vurgu rengi " + ad + ":")),
        vurgu.length && (ana.length || son.length) ? ayrac() : null,
        ...ana.map((c) => renk(c, palet.tur === "favori" ? "Favori renk" : palet.ad + " paleti:")),
        son.length && ana.length ? ayrac() : null,
        ...son.map((c) => renk(c, "Son kullanılan renk")),
        h("button", { class: "cp-swatch kp-cark", type: "button", "aria-label": "Diğer renkler", onTap: () => ctx.openColor() }, svgIcon("plus", 18))));
  };

  /**
   * Buzlu kalem ayarları: Uç Tipi'nde Buzlu seçiliyken panelin içinde (ayrı pencere yok).
   * Stil: buzlu (altı bulanık görünür) ya da desenli ezber bandı (düz, çizgili, puantiye, kareli;
   * opak washi bant). İkisi de dokununca açılır.
   */
  const buzluAyarlari = () => {
    const f = ctx.buzluAyar();
    const stil = EZBER_STILLERI.some(([k]) => k === f.desen) ? f.desen : "buzlu";
    const desenli = stil !== "buzlu";
    const bantRengi = (f.bantRengi || BANT_RENKLERI[0]).toUpperCase();
    const bulanikDeger = h("span", { class: "sp-value" }, String(f.blur));
    const kalinlikDeger = h("span", { class: "sp-value" }, String(f.thickness));
    const ornek = (k) => h("span", { class: "ezber-ornek " + (k === "buzlu" ? "buzlu" : "washi desen-" + k), style: { "--tint": k === "buzlu" ? "#E9EDF3" : bantRengi }, "aria-hidden": "true" },
      k === "buzlu" ? h("span", { class: "ezber-ornek-yazi" }, "Aa") : h("span", { class: "bant-govde" }));
    const stiller = h("div", { class: "ezber-stiller", role: "group", "aria-label": "Bant stili" }, ...EZBER_STILLERI.map(([k, ad]) =>
      h("button", { type: "button", class: "ezber-stil" + (k === stil ? " secili" : ""), "aria-label": ad, "aria-pressed": String(k === stil),
        onTap: () => { if (k !== stil) { ctx.buzluAyarla({ desen: k }); build(); } } }, ornek(k), h("span", { class: "ezber-stil-ad" }, ad))));
    const bantRenkleri = BANT_RENKLERI.map((c) => c.toUpperCase());
    if (!bantRenkleri.includes(bantRengi)) bantRenkleri.unshift(bantRengi);
    const renkler = desenli ? h("div", { class: "kp-renkler", role: "group", "aria-label": "Bant rengi" },
      ...bantRenkleri.map((c) => h("button", { class: "cp-swatch" + (c === bantRengi ? " selected" : ""), type: "button", style: { "--c": c }, "aria-label": "Bant rengi " + colorName(c), "aria-pressed": String(c === bantRengi),
        onTap: () => { ctx.buzluAyarla({ bantRengi: c }); build(); } })),
      h("button", { class: "cp-swatch kp-cark", type: "button", "aria-label": "Diğer bant renkleri",
        onTap: () => ctx.openColor({ initial: bantRengi, alpha: 1, title: "Bant Rengi", onPick: (hx) => ctx.buzluAyarla({ bantRengi: hx }) }) }, svgIcon("plus", 18))) : null;
    return [
      grup(
        h("div", { class: "sp-satir" }, h("div", { class: "sp-label-row" }, h("span", {}, "Stil"), h("span", { class: "sp-value" }, EZBER_STILLERI.find(([k]) => k === stil)[1])), stiller),
        renkler ? h("div", { class: "sp-satir" }, h("div", { class: "sp-label-row" }, h("span", {}, "Bant rengi")), renkler) : null),
      grup(
        desenli ? null : kaydirSatiri("Bulanıklık", bulanikDeger, slider({ min: 1, max: 24, step: 1, value: f.blur, label: "Bulanıklık", onInput: (v) => { ctx.buzluAyarla({ blur: v }); bulanikDeger.textContent = String(v); } })),
        kaydirSatiri(desenli ? "Bant kalınlığı" : "Şerit kalınlığı", kalinlikDeger, slider({ min: 12, max: 60, step: 2, value: f.thickness, label: desenli ? "Bant kalınlığı" : "Şerit kalınlığı", onInput: (v) => { ctx.buzluAyarla({ thickness: v }); kalinlikDeger.textContent = String(v); } })),
        toggleRow("Dokununca açılsın", desenli ? "Kapalıyken bant hep örtülü kalır." : "Kapalıyken kalıcı bulanık kalır.", !!f.revealOnTap, (v) => ctx.buzluAyarla({ revealOnTap: v }))),
      h("p", { class: "sp-dipnot" }, desenli
        ? "Yazının üstüne çek: cevap desenli bir bantla örtülür, dokununca açılır. Başka bir uca dokununca buzlu kalem kapanır."
        : "Yazının üstüne çek: cevap buzlu bir şeritle örtülür. Başka bir uca dokununca buzlu kalem kapanır.")
    ];
  };

  // "Yazma ayarları" katlanır bölümü: varsayılan kapalı; panel yeniden çizilince açık/kapalı kalır.
  // Açık/kapalı hâli hatırlanıyor (her açılışta kapalı başlaması ayara üç dokunuş demekti).
  let yazmaAcik = false;
  try { yazmaAcik = localStorage.getItem("notdefteri.yazmaAyarlariAcik") === "1"; } catch (_) { /* özel kip */ }
  const build = () => {
    const tool = ctx.tool();
    const buzlu = tool.tool === "frosted";
    const hl = tool.tool === "highlighter";
    const a = tool.alpha == null ? 1 : tool.alpha;
    const widthValue = h("span", { class: "sp-value" }, mm(tool.width));
    const opacityValue = h("span", { class: "sp-value" }, "%" + Math.round(a * 100));
    const smoothing = Math.min(3, Math.max(0, s.smoothing == null ? 2 : s.smoothing));
    const SMOOTH = ["Temel", "Yumuşak", "İpek", "Akıcı"];
    const holdMs = s.shapeRecognition === false ? 0 : (s.shapeHoldMs == null ? 600 : s.shapeHoldMs);
    const holdIndex = Math.max(0, HOLD_VALUES.indexOf(holdMs));
    // Önizleme gerçek çizgi motoruyla çizilir: seçili ucun, rengin ve kalınlığın izi.
    const tuval = buzlu ? null : h("canvas", { class: "kp-onizleme", "aria-hidden": "true" });
    const onizle = () => { if (tuval) ctx.onizlemeCiz(tuval, ctx.tool()); };
    const yazmaGovde = h("div", { class: "kp-katlanir-govde", id: "kp-yazma-ayarlari", hidden: !yazmaAcik },
      grup(
        toggleRow("Basınç Hassasiyeti", "Kalem baskısına göre kalınlık ayarla.", !!s.pressureWidth, (v) => { ctx.store.setSetting("pressureWidth", v); onizle(); }),
        ...pdfAyarlari(),
        toggleRow("Daireyle Seç", "Yazının çevresine halka çizip kalemi kaldırınca yanında Seç çıkar; dokunursan halka silinir, içindekiler seçilir.", s.daireSecim !== false, (v) => ctx.store.setSetting("daireSecim", v)),
        toggleRow("Uç Önizlemesi", "Apple Pencil kâğıda değmeden üstünde gezerken ucun ineceği yeri, rengini ve boyunu gösterir (iPad Pro M2 ve sonrası). Dokununca kaybolur.", s.hoverOnizleme !== false, (v) => ctx.store.setSetting("hoverOnizleme", v)),
        // Yalnız tahmin veren tarayıcıda (Chromium); iPad Safari'de getPredictedEvents yok, satır hiç görünmez.
        typeof PointerEvent !== "undefined" && "getPredictedEvents" in PointerEvent.prototype
          ? toggleRow("Tahmini Uç", "Çizgi kalemin gideceği yere birkaç milisaniye önden uzanır, gecikme azalır. Tahmin yalnız ekranda; kaydedilen çizgi değişmez.", s.tahminiUc !== false, (v) => ctx.store.setSetting("tahminiUc", v)) : null),
      grup(
        h("div", { class: "sp-satir" },
          h("div", { class: "sp-label-row" }, h("span", {}, "Şekil için basılı tut"), h("span", { class: "sp-value" }, HOLD_NAMES[holdIndex])),
          h("div", { class: "sp-seg" }, ...HOLD_NAMES.map((name, i) => h("button", { type: "button", class: i === holdIndex ? "active" : "",
            onTap: () => { ctx.store.setSetting("shapeHoldMs", HOLD_VALUES[i]); ctx.store.setSetting("shapeRecognition", i > 0); build(); } }, name))),
          h("div", { class: "sp-row-sub" }, "Çizimin sonunda kalemi sabit tutunca çizgi düz çizgiye, kabaca çizilen şekil gerçek şekle dönüşür.")),
        h("div", { class: "sp-satir" },
          h("div", { class: "sp-label-row" }, h("span", {}, "Stabilizatör"), h("span", { class: "sp-value" }, SMOOTH[smoothing])),
          h("div", { class: "sp-seg" }, ...SMOOTH.map((name, i) => h("button", { type: "button", class: i === smoothing ? "active" : "",
            onTap: () => { ctx.store.setSetting("smoothing", i); build(); } }, name))),
          h("div", { class: "sp-row-sub" }, "El titremesini yumuşatır; yüksek seviyede çizgi daha akıcı olur."))));
    const yazmaBaslik = h("button", { class: "kp-katlanir-baslik" + (yazmaAcik ? " acik" : ""), type: "button", "aria-expanded": String(yazmaAcik), "aria-controls": "kp-yazma-ayarlari",
      onTap: () => { yazmaAcik = !yazmaAcik; try { localStorage.setItem("notdefteri.yazmaAyarlariAcik", yazmaAcik ? "1" : "0"); } catch (_) { /* özel kip */ } yazmaGovde.hidden = !yazmaAcik; yazmaBaslik.classList.toggle("acik", yazmaAcik); yazmaBaslik.setAttribute("aria-expanded", String(yazmaAcik)); if (yazmaAcik) yazmaBaslik.scrollIntoView({ block: "start", behavior: "smooth" }); } },
      h("span", {}, "Yazma ayarları"), h("span", { class: "sp-row-sub" }, "Basınç, PDF'te hizalama, daireyle seç, uç önizlemesi, şekil, stabilizatör"), svgIcon("down", 18));
    const ucSec = (k) => {
      if (k === tool.tool) return;
      if (k === "frosted") { ctx.buzlu(); build(); return; }
      // Kaligrafi ucu geniş olunca anlamlı: ince jelden gelince kalınlık iki katına (5–12) çıkar.
      // Sulu / yağlı boya geniş fırça: ince kalemden gelince kalınlık 3 katına (6–24) çıkar; boyadan ince
      // uca dönünce (kalınlık 12'yi aşıyorsa) 3'e iner (fosforlu kendi kalınlığını hatırlıyor).
      // Fosforludan kalem grubuna geçerken önce kalem grubunun hafızası geri gelir (selectTool("pen")),
      // kalınlık ondan hesaplanır: fosforlunun kalınlığı (14) kalem ucuna taşınıp Jel'in hatırladığı
      // kalınlığı 3'e eziyordu. Fosforluya geçişte fosforlu kendi hafızasını zaten getiriyor.
      let t = tool;
      if (tool.tool === "highlighter" && k !== "highlighter") {
        ctx.setTool({ tool: "pen" });
        t = ctx.tool();
        if (k === "pen" && t.width <= 12) { build(); return; }
      }
      const boya = BOYA_ARALIK[k];
      ctx.setTool(k === "desen" ? { tool: k, desen: t.desen || "kalp", width: Math.max(6, Math.min(30, t.width * 3)) }
        : k === "kaligrafi" ? { tool: k, width: t.width >= 5 && t.width <= 12 ? t.width : Math.max(5, Math.min(12, t.width * 2)) }
        : boya ? { tool: k, width: t.width >= 6 && t.width <= boya[1] ? t.width : Math.max(6, Math.min(24, t.width * 3)) }
        : k !== "highlighter" && t.width > 12 ? { tool: k, width: 3 }
        : { tool: k }); build();
    };
    // Uçlar gerçek kalem çizimleriyle, yan yana; seçili olan yukarı kalkar.
    const uclar = h("div", { class: "kp-uclar", role: "group", "aria-label": "Uç tipi" }, ...UCLAR.map(([k, ad]) =>
      h("button", { type: "button", class: "kp-uc" + (ad.includes(" ") ? " iki-sozcuk" : "") + (k === tool.tool ? " secili" : ""), "aria-label": ad, "aria-pressed": String(k === tool.tool), onTap: () => ucSec(k) },
        h("span", { class: "kp-uc-cizim" }, ctx.kalemCubugu(k, k === "frosted" ? "#7fa3c7" : k === tool.tool ? tool.color : k === "highlighter" ? "#F6D74A" : "#3A3D44")), h("span", { class: "kp-uc-ad" }, ad))));
    const benim = buzlu ? null : ctx.favoriKalem();
    const favDugme = buzlu ? null : h("button", { class: "sp-fav-dugme" + (benim ? " dolu" : ""), type: "button", "aria-pressed": String(!!benim),
      onTap: () => { if (benim) ctx.favoridenCikar(benim); else ctx.addFavorite(); build(); } }, svgIcon("star", 20), benim ? "Favorilerden çıkar" : "Favorilere ekle");
    body.replaceChildren(...[
      tuval ? h("div", { class: "kp-onizleme-kart" }, tuval) : null,
      uclar,
      ...(buzlu ? buzluAyarlari() : [
        grup(h("div", { class: "sp-satir" }, renkSatiri(tool))),
        ...desenSecici(),
        ...kaligrafiAyarlari(onizle),
        UC_ACIKLAMASI[tool.tool] ? h("p", { class: "sp-dipnot kp-uc-aciklama" }, UC_ACIKLAMASI[tool.tool]) : null,
        grup(
          h("div", { class: "sp-kaydir" },
            h("div", { class: "sp-label-row" }, h("span", {}, "Kalınlık"), widthValue),
            kalinlikSecici(hl ? HL_PRESETS : BOYA_ARALIK[tool.tool] ? BOYA_PRESETS : WIDTH_PRESETS, tool.width, (v) => { ctx.setTool({ width: v }); build(); }),
            // Sürüklerken panel yeniden kurulmaz: kaydırıcı parmağın altından kaçıyordu.
            slider({ min: hl ? 4 : tool.tool === "desen" ? 3 : BOYA_ARALIK[tool.tool] ? BOYA_ARALIK[tool.tool][0] : 0.8,
              max: hl ? 24 : tool.tool === "desen" ? 40 : BOYA_ARALIK[tool.tool] ? BOYA_ARALIK[tool.tool][1] : 12, step: 0.2, value: tool.width, label: "Kalınlık",
              onInput: (v) => { ctx.setTool({ width: v }, true); widthValue.textContent = mm(v); onizle(); }, onBitti: build })),
          kaydirSatiri("Opaklık", opacityValue, slider({ min: 10, max: 100, step: 5, value: Math.round(a * 100), label: "Opaklık",
            onInput: (v) => { ctx.setTool({ alpha: v / 100 }, true); opacityValue.textContent = "%" + v; onizle(); }, onBitti: build })),
          CIZGILI_UCLAR.has(tool.tool) ? cizgiTuruSecici(tool.cizgiTuru, (k) => { ctx.setTool({ cizgiTuru: k === "duz" ? undefined : k }); build(); }) : null,
          // Eğimle gölgele yalnız kurşunda: Apple Pencil yatırılınca grafitin yan yüzü gibi geniş, açık iz.
          hl ? toggleRow("Düz Vurgu", "Fosforlu baştan sona tek düz çizgi olur; yataya yakınsa tam yatay.", !!s.fosforluDuz, (v) => ctx.store.setSetting("fosforluDuz", v)) : null,
          tool.tool === "pencil" ? toggleRow("Eğimle Gölgele", "Apple Pencil'ı yatırınca geniş ve açık gölgeler; dik tutunca normal yazar. Fare ve parmakta etkisiz.", s.kursunEgim !== false, (v) => ctx.store.setSetting("kursunEgim", v)) : null)
      ]),
      h("div", { class: "sp-two" }, favDugme,
        h("button", { class: "sp-fav-dugme ikincil", type: "button", onTap: () => ctx.openFavorites() }, svgIcon("drag", 20), "Favorilerim")),
      buzlu ? null : h("div", { class: "kp-katlanir" }, yazmaBaslik, yazmaGovde)
    ].filter(Boolean));
    onizle();
    const seciliUc = uclar.querySelector(".kp-uc.secili");
    if (seciliUc) requestAnimationFrame(() => { uclar.scrollLeft = Math.max(0, seciliUc.offsetLeft - uclar.clientWidth / 2 + seciliUc.offsetWidth / 2); });
  };
  build();
  return shell("Kalem", ctx.close, body);
}

// ---------- Silgi Ayarları ----------

export function eraserPanel(ctx) {
  const e = { mode: "stroke", size: 12, onlyHighlighter: false, pressureSize: false, ...ctx.store.settings.eraser };
  const save = () => ctx.store.setSetting("eraser", { ...e });
  const body = h("div");
  const build = () => {
    const sizeValue = h("span", { class: "sp-value" }, e.size + " px");
    body.replaceChildren(

      optionCards([
        { key: "pixel", title: "Piksel", icon: "eraser", sub: "Tam hassasiyetle tek tek siler." },
        { key: "stroke", title: "Çizgi", icon: "wave", sub: "Dokunduğun çizgiyi tamamen siler." },
        { key: "area", title: "Alan", icon: "lassoRect", sub: "Çizdiğin kutunun içindeki her şeyi siler." }
      ], e.mode, (k) => { e.mode = k; save(); build(); }),
      grup(
        h("div", { class: "sp-kaydir" },
          h("div", { class: "sp-label-row" }, h("span", {}, "Boyut"), sizeValue),
          slider({ min: 4, max: 80, step: 1, value: e.size, label: "Silgi boyutu", onInput: (v) => { e.size = v; sizeValue.textContent = v + " px"; save(); } }),
          presetRow([6, 12, 20, 28, 48, 80], e.size, (v) => { e.size = v; save(); build(); }, (v) => String(v))),
        h("div", { class: "sp-satir" },
          h("div", { class: "sp-label-row" }, h("span", {}, "Ne silinsin")),
          h("div", { class: "sp-seg" }, ...[["hepsi", "Hepsi"], ["murekkep", "Mürekkep"], ["fosforlu", "Fosforlu"]].map(([k, ad]) => {
            const aktif = (e.hedef || (e.onlyHighlighter ? "fosforlu" : "hepsi")) === k;
            return h("button", { type: "button", class: aktif ? "active" : "", onTap: () => { e.hedef = k; e.onlyHighlighter = k === "fosforlu"; save(); build(); } }, ad);
          })),
          h("div", { class: "sp-row-sub" }, "Mürekkep: altını çizdiğin fosforluyu bozmadan yalnız yazıyı siler."))),
      grup(
        toggleRow("Basınca göre boyut", "Kalem baskısına göre silgi boyutunu ayarla.", !!e.pressureSize, (v) => { e.pressureSize = v; save(); }),
        toggleRow("Karalayarak sil", "Kalemle yazının üstünü zikzakla karalayınca silinir; silgiye geçmen gerekmez.", ctx.store.settings.karalamaSilme !== false, (v) => ctx.store.setSetting("karalamaSilme", v))),
      grup(h("button", { class: "sp-satir-dugme tehlike", type: "button", onTap: () => ctx.clearPage() }, svgIcon("trash", 20), "Sayfadaki her şeyi sil"))
    );
  };
  build();
  return shell("Silgi", ctx.close, body);
}

// ---------- Lazer işaretçi ----------

export const LAZER_RENKLERI = [["#FF3B30", "Kırmızı"], ["#34C759", "Yeşil"], ["#0A84FF", "Mavi"]];

/** Sunum/anlatım için: iz (çizilen çizgi bir saniyede söner) ya da nokta; renk. Sayfaya hiçbir şey yazılmaz. */
export function lazerPanel(ctx) {
  const body = h("div");
  const build = () => {
    const a = { kip: "iz", renk: "#FF3B30", ...ctx.store.settings.lazer };
    const kaydet = (degisen) => { ctx.store.setSetting("lazer", { ...a, ...degisen }); ctx.rerender(); build(); };
    body.replaceChildren(
      grup(
        h("div", { class: "sp-satir" },
          h("div", { class: "sp-label-row" }, h("span", {}, "Kip"), h("span", { class: "sp-value" }, a.kip === "nokta" ? "Nokta" : "İz")),
          h("div", { class: "sp-seg", role: "group", "aria-label": "Lazer kipi" }, ...[["iz", "İz"], ["nokta", "Nokta"]].map(([k, ad]) =>
            h("button", { type: "button", class: a.kip === k ? "active" : "", "aria-pressed": String(a.kip === k), onTap: () => kaydet({ kip: k }) }, ad))),
          h("div", { class: "sp-row-sub" }, a.kip === "nokta" ? "Yalnız parlayan bir nokta kalemi izler." : "Çizdiğin yer parlayan bir çizgiyle görünür, bir saniyede söner.")),
        h("div", { class: "sp-satir" },
          h("div", { class: "sp-label-row" }, h("span", {}, "Renk"), h("span", { class: "sp-value" }, (LAZER_RENKLERI.find(([c]) => c === a.renk) || [null, ""])[1])),
          h("div", { class: "kp-renkler lazer-renkler", role: "group", "aria-label": "Lazer rengi" }, ...LAZER_RENKLERI.map(([c, ad]) =>
            h("button", { type: "button", class: "cp-swatch" + (a.renk === c ? " selected" : ""), style: { "--c": c }, "aria-label": ad, "aria-pressed": String(a.renk === c), onTap: () => kaydet({ renk: c }) }))))),
      h("p", { class: "sp-dipnot" }, "Lazer sayfaya yazmaz, Geri Al'a girmez; sunum ve anlatım içindir."));
  };
  build();
  return shell({ title: "Lazer İşaretçi", icon: "lazer" }, ctx.close, body);
}

// ---------- Şekiller ve Cetvel ----------

export const SHAPES = [
  ["line", "Çizgi", "shapeLine"], ["arrow", "Ok", "shapeArrow"], ["rect", "Dikdörtgen", "shapeRect"],
  ["circle", "Daire", "shapeCircle"], ["triangle", "Üçgen", "shapeTriangle"], ["star", "Yıldız", "star"]
];

export function shapesPanel(ctx) {
  const s = ctx.store.settings;
  const body = h("div");
  const build = () => {
    const tool = ctx.tool();
    const current = tool.tool === "shape" ? tool.shape : null;
    const widthValue = h("span", { class: "sp-value" }, mm(tool.width));
    body.replaceChildren(

      h("div", { class: "sp-cards", style: { gridTemplateColumns: "repeat(3, 1fr)" } }, ...SHAPES.map(([key, title, icon]) =>
        h("button", { type: "button", class: "sp-option" + (current === key ? " active" : ""), onTap: () => { ctx.setTool({ tool: "shape", shape: key }); build(); } },
          h("div", { class: "sp-option-icon" }, svgIcon(icon, 30)), h("div", { class: "sp-option-title" }, title)))),
      grup(
        h("div", { class: "sp-kaydir" },
          h("div", { class: "sp-label-row" }, h("span", {}, "Kalınlık"), widthValue),
          kalinlikSecici(WIDTH_PRESETS, tool.width, (v) => { ctx.setTool({ width: v }); build(); }),
          slider({ min: 0.8, max: 12, step: 0.2, value: tool.width, label: "Kalınlık", onInput: (v) => { ctx.setTool({ width: v }, true); widthValue.textContent = mm(v); } })),
        // Cetvel açıkken kalemle de geçerli: cetvele kesik çizgi çekilebilir.
        cizgiTuruSecici(tool.cizgiTuru, (k) => { ctx.setTool({ cizgiTuru: k === "duz" ? undefined : k }); build(); }),
        colorRow("Renk", tool.color, () => ctx.openColor())),
      section("Cetvel"),
      grup(
        toggleRow("Cetveli Göster", "Düz çizgiler çizmek için cetvel kullanın.", ctx.ruler.active(), () => ctx.ruler.toggle()),
        toggleRow("Açı Göstergesi", null, s.rulerAngle !== false, (v) => { ctx.store.setSetting("rulerAngle", v); ctx.ruler.refresh(); }),
        toggleRow("Yapışma", "Şekiller hizalama kılavuzlarına yapışsın.", s.rulerSnap !== false, (v) => ctx.store.setSetting("rulerSnap", v)),
        // Cetvel ölçeği (2.10): cetvel boyunca çizerken uzunluk bu birimle yazılır.
        h("div", { class: "sp-label-row cetvel-birim-satiri" }, h("span", {}, "Ölçek"),
          h("div", { class: "segmented sp-segment", role: "group", "aria-label": "Cetvel birimi" },
            ...[["cm", "cm"], ["inc", "inç"]].map(([k, ad]) => {
              const secili = (s.cetvelBirim === "inc" ? "inc" : "cm") === k;
              return h("button", { type: "button", class: secili ? "active" : "", "aria-pressed": String(secili), onTap: () => { ctx.store.setSetting("cetvelBirim", k); ctx.ruler.refresh(); build(); } }, ad);
            })))),
      h("p", { class: "sp-dipnot" }, "Cetvele yaslanarak çizince çizginin uzunluğu cetvelin ortasında yazılır."),
      section("Nesneler"),
      grup(toggleRow("Hizalama Kılavuzları", "Fotoğraf ve nesneleri sürüklerken kenarlara, ortaya ve eşit aralığa yapıştır; kareli sayfada ızgaraya.", s.nesneHizala !== false, (v) => ctx.store.setSetting("nesneHizala", v))),
      ctx.sembolEkle ? sembolKitapligi(ctx) : null
    );
  };
  build();
  return shell("Şekiller ve Cetvel", ctx.close, body);
}

// Sembol kitaplığı (2.12): dokununca sembol sayfanın ortasına seçili şekil rengi ve kalınlığıyla konur.
let sonSembolKategorisi = SEMBOL_KATEGORILERI[0].id;
function sembolKitapligi(ctx) {
  const kutu = h("div", { class: "sembol-kitapligi" });
  const kur = () => {
    const kat = SEMBOL_KATEGORILERI.find((k) => k.id === sonSembolKategorisi) || SEMBOL_KATEGORILERI[0];
    kutu.replaceChildren(
      h("div", { class: "segmented sembol-kategoriler", role: "tablist", "aria-label": "Sembol türü" }, ...SEMBOL_KATEGORILERI.map((k) =>
        h("button", { type: "button", role: "tab", class: k.id === kat.id ? "active" : "", "aria-selected": String(k.id === kat.id), onTap: () => { sonSembolKategorisi = k.id; kur(); } }, k.ad))),
      h("div", { class: "sembol-izgara", role: "tabpanel", "aria-label": kat.ad }, ...kat.semboller.map((sm) => {
        const NS = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(NS, "svg");
        const pay = 6;
        svg.setAttribute("viewBox", `${-pay} ${-pay} ${sm.w + pay * 2} ${sm.h + pay * 2}`);
        svg.setAttribute("aria-hidden", "true");
        const yol = document.createElementNS(NS, "path");
        yol.setAttribute("d", sembolSvgYolu(sm));
        svg.append(yol);
        return h("button", { type: "button", class: "sembol-dugme", "aria-label": sm.ad + " ekle", title: sm.ad, onTap: () => ctx.sembolEkle(sm.id) }, svg);
      })));
  };
  kur();
  return h("div", {}, section("Sembol Kitaplığı"), kutu, h("p", { class: "sp-dipnot" }, "Sembol seçili gelir: sürükle, köşeden büyüt, rengini Seçim çubuğundan değiştir."));
}

// ---------- Seçim ----------

export function selectionPanel(ctx) {
  const row = (icon, title, sub, fn, cls = "") => h("button", { type: "button", class: "sp-action" + (cls ? " " + cls : ""), onTap: fn },
    h("div", { class: "sp-action-icon" }, svgIcon(icon, 24)), h("div", {}, h("div", { class: "sp-row-title" }, title), sub ? h("div", { class: "sp-row-sub" }, sub) : null));
  const sel = ctx.selection;
  return shell("Seçim", ctx.close, grup(
    row("move", "Taşı", "Seçilen içeriği taşı", () => toast("Kutuyu sürükle, köşeden büyüt, üstten döndür"), "active"),
    row("copy", "Kopyala", "Panoya kopyala", sel.copy),
    row("duplicate", "Çoğalt", "Seçimi çoğalt", sel.duplicate),
    row("scissors", "Kes", "Seçimi kes", sel.cut),
    row("pen", "Renk Değiştir", "Seçilen içeriğin rengini değiştir", () => ctx.openColor({ onPick: sel.recolor, title: "Seçim Rengi" })),
    row("layerUp", "Öne Al", "Bir katman öne getir", sel.front),
    row("layerDown", "Arkaya Gönder", "Bir katman arkaya gönder", sel.back),
    sel.cevirX ? row("rotate", "Yatay Çevir", "Sağı sola aynala", sel.cevirX) : null,
    sel.cevirY ? row("rotate", "Dikey Çevir", "Altı üste aynala", sel.cevirY) : null,
    sel.duzenle ? row("text", "Yazıyı Düzenle", "Boyu, satırı ve aralığı eşitle", sel.duzenle) : null,
    sel.yenidenDiz ? row("text", "Yeniden Diz", "Kelimeleri genişliğe göre satırlara akıt", sel.yenidenDiz) : null),
    grup(row("trash", "Seçimi Sil", null, sel.remove, "danger")));
}

// ---------- Kement: neler seçilsin ----------

/**
 * Kementin süzgeci: işaretli türler seçilir (Goodnotes'taki gibi). Mürekkep = kalemle yazılan her şey,
 * Fosforlu = vurgular, Şekil = şekil aracı ve basılı tutunca düzelen çizgiler, Nesne = fotoğraf,
 * çıkartma, yazı kutusu (kementte kalanlar Grupla ile birleşir). Ayar kalıcı: store.settings.kementSuzgec.
 * ctx: { store, close, nesneDuzenle?: { acik, degistir } }
 */
export function kementPanel(ctx) {
  const body = h("div");
  const ACIKLAMA = { murekkep: "Kalem, kurşun, fırça, kaligrafi, boya, sim", fosforlu: "Vurgular", sekil: "Şekil aracı ve basılı tutunca düzelen çizgiler", nesne: "Fotoğraf, çıkartma, yazı kutusu (Grupla)" };
  const build = () => {
    const suz = kementSuzgeci(ctx.store.settings.kementSuzgec);
    const hepsi = KEMENT_TURLERI.every(([k]) => suz[k]);
    const yaz = (k, v) => {
      // Ayar o anki hâlinden okunur (eski kurulumun düğmesi geç gelirse öbür türü geri açmasın).
      const yeni = { ...kementSuzgeci(ctx.store.settings.kementSuzgec), [k]: v };
      // Hepsi kapanırsa kement hiçbir şey seçmez: son açık tür kapatılamıyor.
      if (!KEMENT_TURLERI.some(([t]) => yeni[t])) { toast("En az bir tür seçili kalmalı"); build(); return; }
      ctx.store.setSetting("kementSuzgec", yeni);
      build();
    };
    body.replaceChildren(
      section("Neler seçilsin"),
      grup(...KEMENT_TURLERI.map(([k, ad]) => toggleRow(ad, ACIKLAMA[k], suz[k], (v) => yaz(k, v)))),
      hepsi ? null : h("button", { class: "sp-metin-dugme", type: "button", onTap: () => { ctx.store.setSetting("kementSuzgec", null); build(); } }, "Hepsini seç"),
      ctx.nesneDuzenle ? grup(h("button", { class: "sp-satir-dugme", type: "button", onTap: ctx.nesneDuzenle.degistir }, svgIcon("objects", 20),
        ctx.nesneDuzenle.acik() ? "Fotoğraf ve nesne düzenlemeyi bitir" : "Fotoğraf ve nesneleri düzenle (taşı, döndür, kes)")) : null,
      h("p", { class: "sp-dipnot" }, "Yazıyı seçmek için çevresine kementle daire çiz. Kapalı türler kementin içinde kalsa da seçilmez."));
  };
  build();
  return shell({ title: "Kement", icon: "lasso" }, ctx.close, body);
}

// ---------- Yazıyı düzenle ----------

/**
 * Seçilen el yazısını aynı boya, düz satıra, eşit aralığa getirir (tanıma yok; bkz. duzenle.js).
 * İkinci kip "Yeniden Diz": kelimeler verilen genişliğe göre satırlara yeniden akar (okuma sırası korunur).
 * ctx: { close, varsayilan: { boy, aralik }, satirSayisi, cizgi: null | { aralik, ofset }, onizle(ayar), uygula(),
 *        kip?: "duzenle" | "diz", diz?: { sol, alt, ust, varsayilan } (sayfa biriminde), pdfCizgi?: { aralik, ofset } }
 * Kaydırırken sayfada canlı önizlenir; Vazgeç ya da paneli kapatmak her şeyi geri koyar. Uygula tek geri-al adımı.
 */
export function yaziPanel(ctx) {
  const v = ctx.varsayilan;
  const ayar = { boy: v.boy, aralik: v.aralik, siddet: 1 };
  const dz = ctx.diz || null;
  let kip = ctx.kip === "diz" && dz ? "diz" : "duzenle";
  let genislik = dz ? dz.varsayilan : 0;
  // Yeniden dizmede PDF'in düzenli metin satırları da çizgi sayılır (Düzenle'de yalnız şablon çizgisi, eskisi gibi).
  const cizgiFor = () => (kip === "diz" ? ctx.cizgi || ctx.pdfCizgi || null : ctx.cizgi || null);
  // Varsayılan: şablon çizgisinde açık; yalnız PDF metin ızgarası varsa kapalı (basılı satırların arasına
  // yazılmış el yazısı ızgaraya oturtulunca basılı metnin üstüne binebiliyordu; kullanıcı açabilir).
  let otur = !!ctx.cizgi;
  const sigdi = h("div", { class: "sp-row-sub", style: { minHeight: "1em" } });
  const gonder = () => {
    // Önizleme kullanılan boyu döndürür: sayfaya sığmak için küçüldüyse söylenir.
    const kullanilan = ctx.onizle({ ...ayar, cizgi: otur ? cizgiFor() : null, diz: kip === "diz" ? { genislik } : null });
    sigdi.textContent = kullanilan && kullanilan < ayar.boy * 0.99 ? `Sayfaya sığsın diye %${Math.round((kullanilan / v.boy) * 100)} oldu` : "";
  };
  // Sayfa birimi (1/72 inç) → cm.
  const cm = (u) => ((u * 2.54) / 72).toFixed(1).replace(".", ",") + " cm";
  // Adım "any": %1'lik adım değeri yuvarlıyordu (%250 yerine %248, başlangıç 7.18 → 7.25).
  const boyMin = v.boy * 0.4, boyMax = v.boy * 2.5;
  const govde = h("div");
  const build = () => {
    const boyDeger = h("span", { class: "sp-value" }, "%" + Math.round((ayar.boy / v.boy) * 100));
    const aralikDeger = h("span", { class: "sp-value" }, ayar.aralik.toFixed(1) + "×");
    const siddetDeger = h("span", { class: "sp-value" }, "%" + Math.round(ayar.siddet * 100));
    const genDeger = h("span", { class: "sp-value" }, cm(genislik));
    const diz = kip === "diz";
    const cizgi = cizgiFor();
    const kipSec = (k) => { if (k === kip) return; kip = k; otur = !!ctx.cizgi; build(); gonder(); };
    govde.replaceChildren(...[
      dz ? h("div", { class: "sp-seg yazi-kip", role: "group", "aria-label": "Kip" },
        ...[["duzenle", "Düzenle"], ["diz", "Yeniden Diz"]].map(([k, ad]) => h("button", { type: "button", class: k === kip ? "active" : "", "aria-pressed": String(k === kip), onTap: () => kipSec(k) }, ad))) : null,
      h("div", { class: "sp-row-sub", style: { marginTop: dz ? "10px" : "0" } }, diz
        ? "Kelimeler verilen genişliğe göre satırlara yeniden akar; sıraları ve harflerin şekli değişmez. Boş satır bırakılan yer paragraf olarak kalır."
        : "Kelimeler aynı boya, düz satıra ve eşit aralığa gelir; harflerin şekli değişmez."),
      diz ? h("div", { class: "sp-label-row", style: { marginTop: "16px" } }, h("span", {}, "Satır genişliği"), genDeger) : null,
      diz ? slider({ min: dz.alt, max: dz.ust, step: "any", value: genislik, label: "Satır genişliği",
        onInput: (x) => { genislik = x; genDeger.textContent = cm(x); gonder(); } }) : null,
      h("div", { class: "sp-label-row", style: { marginTop: "16px" } }, h("span", {}, "Yazı boyu"), boyDeger),
      slider({ min: boyMin, max: boyMax, step: "any", value: ayar.boy, label: "Yazı boyu",
        onInput: (x) => { ayar.boy = x; boyDeger.textContent = "%" + Math.round((x / v.boy) * 100); gonder(); } }),
      sigdi,
      ctx.satirSayisi > 1 || diz ? h("div", { class: "sp-label-row", style: { marginTop: "16px" } }, h("span", {}, "Satır aralığı"), aralikDeger) : null,
      ctx.satirSayisi > 1 || diz ? slider({ min: 1.2, max: 8, step: 0.1, value: ayar.aralik, label: "Satır aralığı",
        onInput: (x) => { ayar.aralik = x; aralikDeger.textContent = x.toFixed(1) + "×"; gonder(); } }) : null,
      cizgi ? toggleRow("Çizgiye otur", diz && !ctx.cizgi ? "Satırlar PDF'in metin satırlarına oturur." : "Satırlar sayfa çizgisinin üstüne oturur.", otur, (x) => { otur = x; gonder(); }) : null,
      diz ? null : h("div", { class: "sp-label-row", style: { marginTop: "16px" } }, h("span", {}, "Düzeltme şiddeti"), siddetDeger),
      diz ? null : slider({ min: 0, max: 100, step: 5, value: Math.round(ayar.siddet * 100), label: "Düzeltme şiddeti",
        onInput: (x) => { ayar.siddet = x / 100; siddetDeger.textContent = "%" + x; gonder(); } })
    ].filter(Boolean));
  };
  build();
  const panel = shell({ title: "Yazıyı Düzenle", icon: "text" }, ctx.close, govde,
    h("div", { class: "yazi-dugmeler", style: { display: "flex", gap: "10px", marginTop: "20px" } },
      h("button", { type: "button", class: "btn", style: { flex: "1" }, onTap: ctx.close }, "Vazgeç"),
      h("button", { type: "button", class: "btn primary", style: { flex: "1" }, onTap: ctx.uygula }, "Uygula")));
  // Açılır açılmaz varsayılanla önizle: kullanıcı sonucu hemen görür.
  gonder();
  return panel;
}

// ---------- Favoriler ----------

export function favoritesPanel(ctx) {
  const body = h("div");
  const build = () => {
    const s = ctx.store.settings;
    const list = h("div", { class: "fav-list" });
    s.pens.forEach((pen, index) => {
      const selected = ctx.penMatches(pen);
      const row = h("div", { class: "fav-row" + (selected ? " selected" : ""), role: "button", tabindex: "0", "aria-label": pen.name });
      const handle = h("div", { class: "fav-drag", "aria-label": "Sırala: sürükle" }, svgIcon("drag", 20));
      const illo = h("div", { class: "fav-illo" }, ctx.penIllustration(pen));
      const dot = h("div", { class: "fav-dot", style: { "--c": pen.color } });
      const text = h("div", { class: "fav-text" }, h("div", { class: "fav-name" }, pen.name), h("div", { class: "fav-width" }, mm(pen.width)));
      const edit = h("button", { class: "fav-icon-btn", type: "button", "aria-label": "Düzenle", onTap: (e) => { e.stopPropagation(); editMenu(pen); } }, svgIcon("edit", 18));
      const del = h("button", { class: "fav-cikar", type: "button", "aria-label": pen.name + ": favoriden çıkar", disabled: s.pens.length <= 1, onTap: (e) => { e.stopPropagation(); ctx.favoridenCikar(pen); build(); } }, h("span", { "aria-hidden": "true" }));
      row.append(del, illo, dot, text, edit, handle);
      row.addEventListener("pointerup", (e) => { if (e.target.closest(".fav-icon-btn") || e.target.closest(".fav-cikar") || e.target.closest(".fav-drag")) return; ctx.applyPen(pen); build(); });
      /**
       * Sürükleyerek sıralama.
       *
       * Eskiden bırakınca `store.movePen` çağrılıyordu ve öyle bir metot yoktu;
       * sürükleme görünüyor ama sıra hiç değişmiyordu. Ayrıca sadece tutulan
       * satır kayıyordu, nereye düşeceği belli olmuyordu: diğer satırlar da
       * kayarak yer açıyor artık.
       */
      handle.addEventListener("pointerdown", (e) => {
        e.preventDefault(); e.stopPropagation();
        try { handle.setPointerCapture(e.pointerId); } catch (_) { /* sentetik */ }
        const rows = [...list.children];
        const boxes = rows.map((r) => r.getBoundingClientRect());
        const step = rows.length > 1 ? boxes[1].top - boxes[0].top : boxes[0].height + 8;
        const startY = e.clientY;
        let target = index;
        row.classList.add("dragging");

        const place = (y) => {
          // İşaretçinin üstünde kalan satır sayısı = bırakılırsa gideceği sıra.
          let over = 0;
          boxes.forEach((b, i) => { if (i !== index && y > b.top + b.height / 2) over++; });
          target = Math.max(0, Math.min(rows.length - 1, over));
          row.style.transform = `translateY(${y - startY}px)`;
          rows.forEach((r, i) => {
            if (i === index) return;
            const shift = i > index && i <= target ? -step : i < index && i >= target ? step : 0;
            r.style.transform = shift ? `translateY(${shift}px)` : "";
          });
        };

        const move = (ev) => place(ev.clientY);
        const up = (ev) => {
          handle.removeEventListener("pointermove", move); handle.removeEventListener("pointerup", up); handle.removeEventListener("pointercancel", up);
          rows.forEach((r) => { r.style.transform = ""; });
          row.classList.remove("dragging");
          // Sistem hareketi iptal ettiyse (kaydırma, çağrı) sıra değişmemeli.
          if (ev.type !== "pointercancel" && target !== index) { ctx.store.reorderPen(pen.id, target); build(); ctx.rerender(); }
        };
        handle.addEventListener("pointermove", move); handle.addEventListener("pointerup", up); handle.addEventListener("pointercancel", up);
      });
      list.append(row);
    });
    body.replaceChildren(
      list,
      h("p", { class: "sp-dipnot" }, "Kırmızı eksiyle favoriden çıkar, sağdaki tutamakla sürükleyip sırala."),
      h("button", { class: "sp-fav-dugme", type: "button", onTap: () => { ctx.addFavorite(); build(); } }, svgIcon("plus", 20), "Şu anki kalemi ekle"));
  };
  const editMenu = (pen) => {
    const s = ctx.store.settings;
    actionSheet(pen.name, [
      { title: "Yeniden Adlandır", onSelect: () => promptDialog("Kalem adı", "Ad", pen.name, (name) => { ctx.store.updatePen(pen.id, { name }); build(); ctx.rerender(); }) },
      { title: "Şu Anki Ayarlarla Güncelle", onSelect: () => {
        const t = ctx.tool();
        const uc = t.tool === "shape" ? "pen" : t.tool;
        // Silgi, kement ve buzlu kalemin rengi/ucu favori olamaz.
        if (!UCLAR.some(([k]) => k === uc) || uc === "frosted") { toast("Önce bir kalem seç"); return; }
        ctx.store.updatePen(pen.id, { tool: uc, color: t.color, width: t.width, alpha: t.alpha == null ? 1 : t.alpha, ...(uc === "desen" ? { desen: t.desen || "kalp" } : {}),
          cizgiTuru: t.cizgiTuru && t.cizgiTuru !== "duz" && CIZGILI_UCLAR.has(uc) ? t.cizgiTuru : undefined });
        build(); ctx.rerender();
      } },
      { title: pen.id === s.defaultPenId ? "✓ Varsayılan kalem" : "Varsayılan Yap", onSelect: () => { ctx.store.setSetting("defaultPenId", pen.id); build(); } }
    ]);
  };
  build();
  return shell({ title: "Favoriler", icon: "star" }, ctx.close, body);
}

// ---------- Renk Seçici ----------

export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return { r: 28, g: 28, b: 30 };
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToHex({ r, g, b }) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return ("#" + c(r) + c(g) + c(b)).toUpperCase();
}

export function rgbToHsv({ r, g, b }) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const d = max - min;
  let hue = 0;
  if (d) {
    if (max === r) hue = ((g - b) / d) % 6;
    else if (max === g) hue = (b - r) / d + 2;
    else hue = (r - g) / d + 4;
    hue *= 60;
    if (hue < 0) hue += 360;
  }
  return { h: hue, s: max ? d / max : 0, v: max };
}

export function hsvToRgb({ h: hue, s, v }) {
  const c = v * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
}

/** Türkçe renk adı (yaklaşık): ton + açıklık. */
export function colorName(hex) {
  const { h: hue, s, v } = rgbToHsv(hexToRgb(hex));
  if (v < 0.12) return "Siyah";
  if (s < 0.1) return v > 0.92 ? "Beyaz" : v > 0.6 ? "Açık Gri" : "Gri";
  if (hue >= 315 && hue < 350 && s < 0.6 && v > 0.85) return "Şeker Pembesi";
  let base;
  if (hue < 15 || hue >= 350) base = "Kırmızı";
  else if (hue < 42) base = "Turuncu";
  else if (hue < 68) base = "Sarı";
  else if (hue < 160) base = "Yeşil";
  else if (hue < 200) base = "Camgöbeği";
  else if (hue < 258) base = "Mavi";
  else if (hue < 300) base = "Mor";
  else base = "Pembe";
  if (v < 0.4) return "Koyu " + base;
  if (s < 0.45 && v > 0.8) return "Pastel " + base;
  if (s < 0.65) return "Açık " + base;
  return base;
}

export function colorPanel(ctx, opts = {}) {
  const startHex = /^#[0-9a-f]{6}$/i.test(opts.initial || ctx.tool().color) ? (opts.initial || ctx.tool().color).toUpperCase() : "#1C1C1E";
  const state = { ...rgbToHsv(hexToRgb(startHex)), alpha: opts.alpha != null ? opts.alpha : (ctx.tool().alpha == null ? 1 : ctx.tool().alpha) };
  const hex = () => rgbToHex(hsvToRgb(state));
  const bigDot = h("div", { class: "cp-big", style: { "--c": startHex } });
  const nameEl = h("div", { class: "cp-name" }, colorName(startHex));
  const sv = h("div", { class: "cp-sv", role: "slider", "aria-label": "Doygunluk ve parlaklık" }, h("div", { class: "cp-knob" }));
  const hueBar = h("div", { class: "cp-hue", role: "slider", "aria-label": "Ton" }, h("div", { class: "cp-hue-knob" }));
  const alphaValue = h("span", { class: "sp-value" }, Math.round(state.alpha * 100) + "%");
  const alphaSlider = slider({ min: 0, max: 100, step: 5, value: Math.round(state.alpha * 100), label: "Opaklık", onInput: (v) => { state.alpha = v / 100; alphaValue.textContent = v + "%"; emit(); } });
  const field = (label, value, onChange, cls = "") => {
    const input = h("input", { class: "cp-field-input", value: String(value), inputmode: cls === "hex" ? "text" : "numeric", "aria-label": label,
      onChange: (e) => onChange(e.target.value) });
    return h("label", { class: "cp-field " + cls }, h("span", {}, label), input);
  };
  const fields = h("div", { class: "cp-fields" });
  let cikarmaModu = false;
  // Paletler: Favoriler, Sık Kullanılan, hazır tema paletleri ve kullanıcının paletleri.
  const paletCipleri = h("div", { class: "cp-paletler", role: "tablist", "aria-label": "Paletler" });
  const paletBos = h("p", { class: "sp-row-sub cp-palet-bos", hidden: true });
  const paletSec = (key) => { ctx.store.setSetting("renkPaleti", key); cikarmaModu = false; paletleriCiz(); paint(); ctx.rerender(); };
  function paletleriCiz() {
    const aktif = aktifPalet(ctx.store);
    paletCipleri.replaceChildren(...paletler(ctx.store).map((p) => {
      const el = h("button", { type: "button", class: "cp-palet" + (p.key === aktif.key ? " secili" : ""), role: "tab", "aria-selected": String(p.key === aktif.key),
        "aria-label": p.ad + (p.tur === "ozel" ? "; uzun bas: yeniden adlandır, sil" : "") },
        h("span", { class: "cp-palet-noktalar", "aria-hidden": "true" }, ...p.renkler.slice(0, 4).map((c) => h("span", { style: { "--c": c } }))),
        h("span", { class: "cp-palet-ad" }, p.ad));
      pressable(el, {
        onTap: () => paletSec(p.key),
        onLong: p.tur === "ozel" ? () => actionSheet(p.ad, [
          { title: "Yeniden adlandır", onSelect: () => promptDialog("Paleti adlandır", "Palet adı", p.ad, (ad) => { if (ad && ad.trim()) { ctx.store.paletGuncelle(p.id, { ad: ad.trim().slice(0, 30) }); paletleriCiz(); } }) },
          { title: "Paleti sil", destructive: true, onSelect: () => confirmDialog("Paleti sil", `"${p.ad}" paleti silinsin mi? Renkler kalemlerden silinmez.`, "Sil", () => { ctx.store.paletSil(p.id); paletleriCiz(); paint(); ctx.rerender(); }) }
        ]) : null
      });
      return el;
    }), h("button", { type: "button", class: "cp-palet yeni", "aria-label": "Yeni palet: şu anki renkle başlar",
      onTap: () => promptDialog("Yeni palet", "Palet adı", "Paletim", (ad) => {
        const id = ctx.store.paletEkle((ad || "").trim().slice(0, 30) || "Paletim", [hex()]);
        paletSec("ozel:" + id);
        toast("Palet kaydedildi; + ile renk ekle");
      }) }, svgIcon("plus", 16), h("span", { class: "cp-palet-ad" }, "Yeni")));
    const secili = paletCipleri.querySelector(".cp-palet.secili");
    if (secili) requestAnimationFrame(() => { paletCipleri.scrollLeft = Math.max(0, secili.offsetLeft - 16); });
  }
  const favDuzenle = h("button", { class: "sp-metin-dugme", type: "button", onTap: () => { cikarmaModu = !cikarmaModu; paint(); } }, "Düzenle");
  const favKaydet = h("button", { class: "sp-fav-dugme", type: "button", onTap: () => {
    const hx = hex();
    if (ctx.store.settings.palette.some((c) => c.toUpperCase() === hx.toUpperCase())) {
      if (ctx.store.settings.palette.length <= 1) { toast("En az bir favori renk kalmalı"); return; }
      ctx.store.removePaletteColor(hx); toast("Favori renklerden çıkarıldı");
    } else { ctx.store.addPaletteColor(hx); toast("Favori renklere eklendi"); }
    paint();
  } }, svgIcon("star", 20), h("span", {}, "Favori renklere ekle"));
  const favRow = h("div", { class: "cp-swatches" });
  const recentRow = h("div", { class: "cp-swatches" });

  function paint() {
    const hx = hex();
    const rgb = hexToRgb(hx);
    bigDot.style.setProperty("--c", hx);
    nameEl.textContent = colorName(hx);
    sv.style.setProperty("--hue", rgbToHex(hsvToRgb({ h: state.h, s: 1, v: 1 })));
    sv.firstChild.style.left = (state.s * 100) + "%";
    sv.firstChild.style.top = ((1 - state.v) * 100) + "%";
    hueBar.firstChild.style.top = (state.h / 360 * 100) + "%";
    fields.replaceChildren(
      h("div", { class: "cp-hexrow" }, field("HEX", hx, (v) => { if (/^#?[0-9a-f]{6}$/i.test(v)) { Object.assign(state, rgbToHsv(hexToRgb(v.startsWith("#") ? v : "#" + v))); paint(); emit(); } }, "hex")),
      h("div", { class: "cp-rgbrow" },
        field("R", rgb.r, (v) => setRgb({ ...rgb, r: Number(v) })),
        field("G", rgb.g, (v) => setRgb({ ...rgb, g: Number(v) })),
        field("B", rgb.b, (v) => setRgb({ ...rgb, b: Number(v) }))));
    const s = ctx.store.settings;
    const palet = aktifPalet(ctx.store);
    // Favoriler ve kullanıcının paletleri düzenlenir; hazır paletler ve Sık Kullanılan değişmez.
    const duzenlenir = palet.tur === "favori" || palet.tur === "ozel";
    const enAz = palet.tur === "favori" ? 1 : 0;
    if (!duzenlenir || palet.renkler.length <= enAz) cikarmaModu = false;
    favRow.classList.toggle("cikarma", cikarmaModu);
    favDuzenle.textContent = cikarmaModu ? "Bitti" : "Düzenle";
    favDuzenle.hidden = !duzenlenir || palet.renkler.length <= enAz;
    const cikar = (c) => {
      if (palet.tur === "favori") ctx.store.removePaletteColor(c);
      else ctx.store.paletGuncelle(palet.id, { renkler: palet.renkler.filter((x) => x.toUpperCase() !== c.toUpperCase()) });
      ctx.rerender(); paletleriCiz(); paint();
    };
    const ekle = () => {
      if (palet.tur === "favori") ctx.store.addPaletteColor(hx);
      else if (!palet.renkler.some((x) => x.toUpperCase() === hx)) ctx.store.paletGuncelle(palet.id, { renkler: [...palet.renkler, hx].slice(0, 24) });
      ctx.rerender(); paletleriCiz(); paint();
    };
    favRow.replaceChildren(...[
      ...palet.renkler.map((c) => {
        if (!cikarmaModu) return swatch(c, hx);
        return h("button", { class: "cp-swatch cikar", type: "button", style: { "--c": c }, "aria-label": `${colorName(c)} (${c}) paletten çıkar`, onTap: () => cikar(c) });
      }),
      cikarmaModu || !duzenlenir ? null : h("button", { class: "cp-swatch add", type: "button", "aria-label": palet.tur === "favori" ? "Favori renklere ekle" : palet.ad + " paletine ekle", onTap: ekle }, svgIcon("plus", 16))].filter(Boolean));
    paletBos.hidden = palet.renkler.length > 0;
    paletBos.textContent = palet.tur === "sik" ? "Yazdıkça en çok kullandığın renkler burada birikir." : "Bu palet boş; + ile şu anki rengi ekle.";
    const favoride = s.palette.some((c) => c.toUpperCase() === hx.toUpperCase());
    favKaydet.classList.toggle("dolu", favoride);
    favKaydet.lastChild.textContent = favoride ? "Favorilerden çıkar" : "Favori renklere ekle";
    recentRow.replaceChildren(...(s.recentColors || []).slice(0, 8).map((c) => swatch(c, hx)));
  }
  function swatch(c, current) {
    return h("button", { class: "cp-swatch" + (c.toUpperCase() === current ? " selected" : ""), type: "button", style: { "--c": c }, "aria-label": "Renk " + c,
      onTap: () => { Object.assign(state, rgbToHsv(hexToRgb(c))); paint(); emit(); } });
  }
  function setRgb(rgb) { Object.assign(state, rgbToHsv(rgb)); paint(); emit(); }
  function emit() {
    const hx = hex();
    if (opts.onPick) opts.onPick(hx, state.alpha);
    else ctx.setColor(hx, state.alpha);
  }
  const drag = (el, fn) => {
    let active = null;
    el.addEventListener("pointerdown", (e) => { e.preventDefault(); active = e.pointerId; try { el.setPointerCapture(e.pointerId); } catch (_) { /* sentetik */ } fn(e); });
    el.addEventListener("pointermove", (e) => { if (active === e.pointerId) { e.preventDefault(); fn(e); } });
    const end = (e) => { if (active === e.pointerId) active = null; };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  };
  drag(sv, (e) => {
    const r = sv.getBoundingClientRect();
    state.s = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    state.v = 1 - Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
    paint(); emit();
  });
  drag(hueBar, (e) => {
    const r = hueBar.getBoundingClientRect();
    state.h = Math.max(0, Math.min(359.9, (e.clientY - r.top) / r.height * 360));
    paint(); emit();
  });
  paletleriCiz();
  paint();
  return shell(opts.title || "Renk Seçici", ctx.close,
    h("div", { class: "cp-head" }, bigDot, h("div", {}, h("div", { class: "sp-row-sub" }, "Seçilen Renk"), nameEl)),
    h("div", { class: "cp-pickers" }, sv, hueBar),
    h("div", { class: "sp-label-row", style: { marginTop: "16px" } }, h("span", {}, "Opaklık")),
    h("div", { class: "cp-alpha" }, alphaSlider, h("span", { class: "cp-alpha-value" }, alphaValue)),
    fields,
    h("div", { class: "sp-section-row" }, h("span", { class: "sp-section" }, "Paletler"), favDuzenle), paletCipleri, favRow, paletBos,
    section("Son Kullanılan Renkler"), recentRow,
    favKaydet);
}


// ---------- Post-it ve Sticker ----------

const POSTITS = [
  ["Sarı", "#FFE566", "plain"], ["Pembe", "#FFB8CC", "plain"], ["Mavi", "#A9D3F5", "plain"],
  ["Kareli", "#FFFFFF", "grid"], ["Çizgili", "#FFE566", "lined"], ["Mor", "#D9C8F5", "plain"],
  ["Yeşil", "#B4E6A8", "plain"], ["Yırtık", "#FFB8CC", "torn"], ["Kraft", "#C9A87A", "kraft"]
];
const FROSTED = [["Buzlu sarı", "#F6EEC2"], ["Buzlu pembe", "#F6CDD6"], ["Buzlu mavi", "#CBDFF0"], ["Buzlu gri", "#E3E3E7"], ["Buzlu yeşil", "#D2EAD0"]];
const STICKERS = ["\u2764\uFE0F", "\u2B50", "\u2728", "\u{1F60A}", "\u{1F331}", "\u2615", "\u{1F4A1}", "\u2600\uFE0F", "\u{1F338}", "\u{1F380}", "\u{1F431}", "\u{1F43E}", "\u{1F389}", "\u{1F3AF}", "\u{1F4DA}", "\u{1F4DD}", "\u{1F35C}", "\u{1F3B5}", "\u{1F4F7}", "\u{1F308}", "\u{1F340}", "\u{1F525}", "\u{1F62D}", "\u{1F914}"];
const MARKS = ["\u2705", "\u{1F6A9}", "\u{1F4CC}", "\u{1F4D6}", "\u2757", "\u2753", "\u27A1\uFE0F", "\u2B06\uFE0F", "\u274C", "\u2714\uFE0F", "\u{1F4CD}", "\u{1F511}", "\u23F0", "\u{1F4C5}", "\u{1F4B0}", "\u{1F449}"];
const TAPES = [["Sarı bant", "#F5D76E", "plain"], ["Pembe bant", "#F4A7C0", "plain"], ["Mavi bant", "#8FC6F0", "plain"], ["Çizgili", "#F4A7C0", "stripes"], ["Puantiyeli", "#F5D76E", "dots"], ["Pötikare", "#9EDCC6", "gingham"]];

export function stickerPanel(ctx) {
  let tab = "postit";
  const tabs = h("div", { class: "sp-tabs" });
  const body = h("div");
  const emojiGrid = (list) => h("div", { class: "st-grid emoji" }, ...list.map((e) =>
    h("button", { class: "st-cell", type: "button", "aria-label": "Çıkartma " + e, onTap: () => ctx.addEmoji(e) }, e)));
  const build = () => {
    tabs.replaceChildren(...[["postit", "Post-it"], ["benim", "Benim"], ["sticker", "Sticker"], ["marks", "İşaretler"], ["recent", "Sık Kullanılanlar"]].map(([k, t]) =>
      h("button", { type: "button", class: tab === k ? "active" : "", onTap: () => { tab = k; build(); } }, t)));
    if (tab === "postit") {
      body.replaceChildren(
        section("Post-it"),
        h("div", { class: "st-grid" }, ...POSTITS.map(([name, hex, style]) =>
          h("button", { class: "st-cell", type: "button", "aria-label": name + " post-it", onTap: () => ctx.addPostIt(hex, style) }, h("div", { class: "st-postit " + style, style: { "--tint": hex } })))),
        section("Buzlu post-it"),
        h("p", { class: "sp-desc" }, "Cevabın üstünü örter; dokununca açılır, tekrar dokununca kapanır."),
        h("div", { class: "st-grid" }, ...FROSTED.map(([name, hex]) =>
          h("button", { class: "st-cell", type: "button", "aria-label": name, onTap: () => ctx.addFrosted(hex) }, h("div", { class: "st-postit frosted", style: { "--tint": hex } })))),
        section("Sticker"),
        emojiGrid(STICKERS.slice(0, 16)));
    } else if (tab === "benim") {
      const liste = ctx.store.settings.myStickers || [];
      const izgara = h("div", { class: "st-grid" }, ...liste.map((giris) => {
        const resim = h("img", { class: "st-benim", alt: "", draggable: "false" });
        ctx.store.assetURL(giris.asset).then((url) => { if (url) resim.src = url; });
        const hucre = h("button", { class: "st-cell", type: "button", "aria-label": "Çıkartmam" }, resim);
        pressable(hucre, {
          onTap: () => ctx.putMySticker(giris),
          onLong: () => actionSheet("Çıkartma", [{ title: "Kitaplıktan kaldır", destructive: true, onSelect: () => { ctx.store.removeMySticker(giris.asset); build(); } }])
        });
        return hucre;
      }));
      body.replaceChildren(
        h("button", { class: "sp-primary-btn", type: "button", onTap: () => ctx.makeSticker() }, svgIcon("scissors", 18), "Fotoğraftan çıkartma yap"),
        h("p", { class: "sp-desc" }, liste.length
          ? "Dokununca sayfaya eklenir; basılı tutunca kitaplıktan kaldırırsın."
          : "Yaptığın çıkartmalar burada birikir, her defterde kullanabilirsin. Sayfadaki bir fotoğrafa dokunup \"Çıkartma yap\" da diyebilirsin."),
        izgara);
    } else if (tab === "sticker") {
      body.replaceChildren(section("Sticker"), emojiGrid(STICKERS),
        section("Kendi görselim"),
        h("button", { class: "sp-outline-btn", type: "button", onTap: () => ctx.importSticker() }, svgIcon("photo", 18), "Fotoğraflar'dan çıkartma ekle"));
    } else if (tab === "marks") {
      body.replaceChildren(section("İşaretler"), emojiGrid(MARKS),
        section("Bant"),
        h("div", { class: "st-grid" }, ...TAPES.map(([name, hex, pattern]) =>
          h("button", { class: "st-cell", type: "button", "aria-label": name, onTap: () => ctx.addTape(hex, pattern) }, h("div", { class: "tape-preview " + pattern, style: { "--tint": hex } }, h("div", { class: "tape-body" }))))));
    } else {
      const recent = ctx.store.settings.recentStickers || [];
      body.replaceChildren(section("Sık Kullanılanlar"),
        recent.length ? emojiGrid(recent) : h("p", { class: "sp-desc" }, "Kullandığın çıkartmalar burada birikir."));
    }
  };
  build();
  return shell("Post-it ve Sticker", ctx.close, tabs, body);
}


// ---------- Fotoğraf ve Dosya Ekle / Metin ----------

function navRow(icon, title, onTap, sub, renk) {
  return h("button", { class: "sp-nav-row", type: "button", onTap },
    h("span", { class: "sp-nav-icon", style: { "--s": renk || "#172a45" } }, svgIcon(icon, 20)),
    h("span", { class: "sp-nav-text" }, h("span", { class: "sp-nav-title" }, title), sub ? h("span", { class: "sp-row-sub" }, sub) : null),
    svgIcon("forward", 18));
}

export function mediaPanel(ctx) {
  const recent = ctx.recentMedia();
  const grid = h("div", { class: "sp-recent-grid" });
  for (const entry of recent.slice(0, 6)) {
    const cell = h("button", { class: "sp-recent-cell", type: "button", "aria-label": entry.name || "Son eklenen", onTap: () => ctx.insertRecent(entry) });
    if (entry.kind === "pdf") cell.append(h("div", { class: "sp-recent-doc" }, svgIcon("pdf", 26), h("span", {}, entry.name || "PDF")));
    else { const img = h("img", { alt: "", draggable: "false" }); ctx.assetURL(entry.asset).then((url) => { if (url) img.src = url; }); cell.append(img); }
    grid.append(cell);
  }
  // Üstte ekleme karoları, altta son eklenenler ve sayfadaki nesnelerle yapılacaklar.
  // (Nesneleri Düzenle 13 Kas'ta Seçim'e taşınmıştı; 23 Kas: "nereye gitti" → burada da duruyor.)
  const duzenleniyor = ctx.isEditingObjects();
  return shell("Fotoğraf ve Dosya", ctx.close,
    h("div", { class: "sp-karolar" },
      karo("photos", "Fotoğraflar", "#2f7cf6", () => ctx.importPhoto()),
      karo("camera", "Kamera", "#5b6270", () => ctx.capturePhoto()),
      karo("scan", "Belge Tara", "#e79a1c", () => ctx.capturePhoto(true)),
      karo("folder", "Dosyalar", "#1f9d8b", () => ctx.importFile())),
    h("p", { class: "sp-dipnot" }, "Dosyalar'dan seçilen PDF, sayfa olarak eklenir."),
    h("div", { class: "sp-section" }, "Sayfadakiler"),
    h("div", { class: "sp-nav" },
      navRow("objects", duzenleniyor ? "Düzenlemeyi Bitir" : "Nesneleri Düzenle", () => ctx.toggleEditing(),
        duzenleniyor ? "Fotoğraf ve nesneler yerine otursun" : "Taşı, boyutlandır, döndür, sil. Fotoğrafa basılı tutmak da açar", "#172a45"),
      navRow("scissors", "Fotoğraftan Çıkartma Yap", () => ctx.makeSticker(), "Çevresini çiz ya da şekil seç", "#f2649a"),
      ctx.hasClipboard() ? navRow("copy", "Yapıştır", () => ctx.paste(), "Kopyaladığın yazı ya da nesne", "#34a853") : null),
    h("div", { class: "sp-section-row" }, h("span", { class: "sp-section" }, "Son Eklenenler"), recent.length ? h("span", { class: "sp-row-sub" }, `${recent.length} öğe`) : null),
    recent.length ? grid : h("p", { class: "sp-dipnot" }, "Eklediğin fotoğraf ve dosyalar burada birikir."));
}

export function textPanel(ctx) {
  const kayit = ctx.isRecording();
  const dinliyor = ctx.isListening();
  return shell("Metin ve Ses", ctx.close,
    h("div", { class: "sp-karolar" },
      karo("textTool", "Yazı Kutusu", "#172a45", () => ctx.addText(false)),
      karo("check", "Yapılacaklar", "#34a853", () => ctx.addText(true)),
      karo("lassoRect", "Onay Kutusu", "#e79a1c", () => ctx.addCheckBox()),
      karo("table", "Tablo", "#0e8f8a", () => ctx.addTable()),
      karo("translate", "Çeviri", "#2f7cf6", () => ctx.openTranslate()),
      ctx.imza ? karo("imza", "İmza", "#5856d6", () => ctx.imza()) : null),
    h("div", { class: "sp-section" }, "Ses"),
    h("div", { class: "sp-nav" },
      Object.assign(navRow("audio", kayit ? "Ses Kaydını Durdur" : "Sesli Not Kaydet", () => ctx.toggleAudio(), kayit ? "Kayıt sürüyor; dokun, sayfaya eklensin" : "Sayfaya oynatılabilir not düşer", "#e5484d"), { className: "sp-nav-row" + (kayit ? " kayitta" : "") }),
      navRow("mic", dinliyor ? "Sesle Yazmayı Bitir" : "Sesle Yaz", () => ctx.sesleYaz(), "Konuş, yazı kutusuna yazılsın", "#7a5af0"),
      ctx.sesDosyasi ? navRow("download", "Ses Dosyası Ekle", () => ctx.sesDosyasi(), "m4a, mp3 ya da wav; sayfaya ses notu olarak düşer", "#0e8f8a") : null),
    // Konuşma tanıma olmayan tarayıcıda bu ayar hiç görünmez.
    ctx.tanimaVar && ctx.tanimaVar() ? grup(
      toggleRow("Kayıtta Canlı Yazı", "Kayıtta konuşulanlar zamanıyla yazıya dökülür", !!ctx.transkriptAcik(), (on) => ctx.transkriptAyarla(on))) : null);
}


/** Sayfa rengi: hazır tonlar, özel renk ve "bütün sayfalara uygula". */
export function pageColorPanel(ctx) {
  const PRESETS = [
    ["#F2F0E6", "Krem"], ["#FFFFFF", "Beyaz"], ["#FBF6E9", "Sıcak"], ["#F6EFE0", "Kraft"],
    ["#EFF4EC", "Nane"], ["#EAF1FA", "Gökyüzü"], ["#F3EEF9", "Lavanta"], ["#FBEEF1", "Gül"],
    ["#E9E7E0", "Gri"], ["#2A2C34", "Gece"]
  ];
  let all = false;
  const body = h("div");
  const build = () => {
    const current = (ctx.pageColor() || "#F2F0E6").toUpperCase();
    const cell = (hex, name) => {
      const active = hex.toUpperCase() === current;
      return h("button", { type: "button", class: "pc-cell" + (active ? " active" : ""), "aria-label": name, onTap: () => { ctx.setPageColor(hex, all); build(); } },
        h("span", { class: "pc-chip", style: { background: hex } }), h("span", { class: "pc-name" }, name));
    };
    const toggle = h("button", { class: "toggle pink" + (all ? " on" : ""), type: "button", role: "switch", "aria-checked": String(all),
      onTap: () => { all = !all; toggle.classList.toggle("on", all); toggle.setAttribute("aria-checked", String(all)); } });
    // Renk çarkı: sistemin renk seçicisi açılır, sürüklerken sayfa anında boyanır.
    const ozelDeger = h("input", { type: "color", class: "pc-input", value: current.startsWith("#") ? current : "#F2F0E6",
      onInput: (e) => ctx.setPageColor(e.target.value, all),
      onChange: (e) => { ctx.setPageColor(e.target.value, all); build(); } });
    const ozel = h("label", { class: "pc-cell pc-wheel" + (PRESETS.every(([hex]) => hex.toUpperCase() !== current) ? " active" : ""), "aria-label": "Renk seç" },
      h("span", { class: "pc-chip pc-chip-wheel" }), h("span", { class: "pc-name" }, "Renk seç"), ozelDeger);
    const kapsam = h("div", { class: "sp-seg", style: { marginBottom: "10px" } },
      h("button", { type: "button", class: all ? "" : "active", onTap: () => { all = false; build(); } }, "Bu sayfa"),
      h("button", { type: "button", class: all ? "active" : "", onTap: () => { all = true; build(); } }, "Tüm sayfalar"));
    body.replaceChildren(
      kapsam,
      h("p", { class: "sp-desc" }, all ? "Seçtiğin renk defterdeki bütün sayfalara uygulanır." : "Sayfanın kağıt rengini seç. Çizgi ve kareler renge göre uyum sağlar."),
      h("div", { class: "sp-section" }, "Hazır tonlar"),
      h("div", { class: "pc-grid" }, ...PRESETS.map(([hex, name]) => cell(hex, name)), ozel),
      h("button", { class: "sp-outline-btn", type: "button", onTap: () => { ctx.setPageColor(null, all); build(); } }, svgIcon("undoTool", 18), "Varsayılana dön")
    );
  };
  build();
  return shell({ title: "Sayfa Rengi", icon: "page" }, ctx.close, body);
}
