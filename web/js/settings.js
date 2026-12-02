// Ayarlar (13-Ayarlar.png): şablonlarım, kapak desenleri, renk paleti, varsayılan kalem, sayfa, yedekleme.
import { store, COVER_PRESETS, COVER_TITLES, PAGE_SIZES, PAPER_STYLES, TOOLS } from "./store.js";
import { h, svgIcon, actionSheet, promptDialog, toast, pickFile, formatPt, pressable } from "./ui.js";
import { coverElement, sameCover } from "./covers.js";
import { importTemplateFromFile, shrinkImage, openTemplatePicker } from "./addpage.js";
import { kalemCubugu, CUBUK_TURU } from "./editor.js";
import { exportBackup, importBackup } from "./backup.js";
import { navigate } from "./app.js";
import { ipuclariAcik, ipuclariniAc, ipuclariniSifirla, ipucuListesiAc } from "./ipucu.js";

export function renderSettings(root) {
  const screen = h("div", { class: "screen screen-light" });
  const body = h("div", { class: "settings-body" });
  screen.append(
    h("div", { class: "topbar" },
      h("div", { class: "topbar-side" }, h("button", { class: "back-btn", type: "button", onTap: () => navigate("#/") }, svgIcon("back", 20), "Defterlerim")),
      h("div", { class: "topbar-title" }, "Ayarlar"),
      h("div", { class: "topbar-side right" })),
    body
  );
  root.append(screen);

  function section(title, ...content) {
    return h("div", { class: "settings-section" }, h("h2", {}, title), ...content);
  }

  function render() {
    const s = store.settings;
    body.replaceChildren(h("div", { class: "settings-columns" },
      h("div", {},
        section("Görünüm", h("div", { class: "settings-rows" },
          row("Görünüm", segmented([["acik", "Açık"], ["koyu", "Koyu"], ["sistem", "Sistem"]], s.gorunum || "acik", (v) => store.setSetting("gorunum", v), "Görünüm")),
          row("Koyu sayfa", toggle(!!s.koyuSayfa, (v) => store.setSetting("koyuSayfa", v)))),
          h("div", { class: "note ayar-dipnot" },"Sistem, iPad'in açık/koyu ayarını izler. Koyu sayfa açıkken koyu görünümde açık kâğıtlar koyu, siyah ve lacivert gibi koyu mürekkepler açık gösterilir; renkli mürekkepler tonunu korur. Yalnız ekranda: defterin kendisi, dışa aktarma ve yazdırma her zaman açık sayfa ve gerçek renklerle.")),
        section("Şablonlarım", h("div", { class: "card" }, templatesRow(), h("div", { class: "note" }, "Fotoğraflar veya Dosyalar'dan eklediğin her görsel buraya şablon olarak düşer. Birine dokununca yeni sayfalar hep onunla açılır; tekrar dokununca \"son kullanılan\" kuralına dönülür."))),
        section("Kapak desenleri", h("div", { class: "card" }, coversRow(), h("div", { class: "note" }, "Yeni defter açarken bu desenlerden seçersin. Seçili olan yeni defterlerin kapağıdır."))),
        section("Yedekleme", h("div", { class: "card" },
          h("div", { class: "backup-actions" },
            h("button", { class: "btn primary", type: "button", onTap: exportBackup }, "Yedekle"),
            h("button", { class: "btn", type: "button", onTap: importBackup }, "Yedekten Geri Yükle")),
          h("div", { class: "note" }, "Bütün defterler, ayarlar ve görseller tek bir dosyaya yazılır; Dosyalar'a ya da iCloud'a kaydet. Safari yer açmak için ana ekran uygulamasının verisini silebilir, bu yüzden ara sıra yedek al."))),
        // Dürüst açıklama: kilit bir gizlilik kapağı, şifreleme değil (kilit.js).
        section("Defter kilidi", h("div", { class: "card" },
          h("div", { class: "note kilit-aciklama" },
            "Kütüphanede deftere basılı tut → Kilitle. Kilitli defter açılırken 4–6 haneli kod sorar; rafta kapağın altındaki sayfa, aramada yazıları, \"Kaldığın yerden devam\"da sayfası görünmez."),
          h("div", { class: "note kilit-aciklama" },
            h("b", {}, "Bu gerçek şifreleme değil, yalnız bir gizlilik kapağı. "),
            "Defterin içeriği bu cihazda ve yedek dosyasında şifresiz durur; cihaza erişen biri tarayıcı araçlarıyla ya da yedek dosyasından okuyabilir. Kod cihazda saklanmaz, yalnız doğrulama için karıştırılmış hâli tutulur."),
          h("div", { class: "note kilit-aciklama" },
            "Kodu unutursan kilidi açmanın yolu yok: tek çare, defteri kilitlemeden önce alınmış bir yedeği geri yüklemek. Yedekten geri yüklenen defterin kilidi korunur.")))
      ),
      h("div", {},
        section("Renk paleti", h("div", { class: "card" }, paletteRow(), h("div", { class: "note" }, "Kalem ve renk panelindeki favori renkler. Bir renge dokununca çıkarabilirsin."))),
        section("Varsayılan kalem", h("div", { class: "card" }, pensRow(), thicknessRow(), h("div", { class: "note" }, "Yeni sayfa açınca bu kalem seçili gelir. Kalınlık, seçili varsayılan kalemin kalınlığını değiştirir."))),
        section("Sayfa", h("div", { class: "settings-rows" },
          row("Masa", select([["beyaz", "Beyaz (varsayılan)"], ["marka", "Marka gri"], ["gul", "Gül"], ["pudra", "Pudra kâğıt"], ["gece", "Gece mavisi"], ["krem", "Krem keten"], ["pembe", "Pembe keçe"], ["ceviz", "Ceviz ahşap"], ["lacivert", "Lacivert cam (eski)"]], s.masa || "beyaz", (v) => { store.setSetting("masaSecildi4", true); store.setSetting("masa", v); })),
          row("Çubuk rengi", cubukRenkSecici()),
          row("Kapak görünümü", select([["cam", "Buzlu cam (ilk sayfa görünür)"], ["duz", "Düz renk"]], s.kapakGorunumu || "cam", (v) => store.setSetting("kapakGorunumu", v))),
          row("Varsayılan sayfa boyutu", select(pageSizeOptions(), s.pageSize, (v) => store.setSetting("pageSize", v))),
          row("Varsayılan görünüm", select([["single", "Tek sayfa"], ["spread", "Çift sayfa"], ["kaydir", "Dikey kaydırma (sayfalar alt alta)"]], s.surekliKaydirma ? "kaydir" : s.spreadMode ? "spread" : "single", (v) => {
            if (v !== "kaydir") store.setSetting("spreadMode", v === "spread");
            store.setSetting("surekliKaydirma", v === "kaydir");
          })),
          row("Defter sekmeleri (açık defterler, Chrome gibi)", toggle(s.defterSekmeleri !== false, (v) => store.setSetting("defterSekmeleri", v))),
          row("Yeni sayfa şablonu", h("button", { class: "btn small", type: "button", style: { color: "var(--muted)" }, onTap: newPageTemplateMenu }, newPageTemplateTitle(), " ", svgIcon("forward", 14))),
          row("Basınca duyarlı kalınlık", toggle(s.pressureWidth, (v) => store.setSetting("pressureWidth", v))),
          row("Parmak ne yapsın", select([["navigate", "Sayfa çevirir, kaydırır"], ["draw", "Çizer"], ["erase", "Siler"]], s.fingerAction, (v) => store.setSetting("fingerAction", v))),
          row("Sabit tutunca şekle dönüştür", toggle(s.shapeRecognition !== false, (v) => store.setSetting("shapeRecognition", v))),
          row("Şekil bekleme süresi", select([["0", "Devre dışı"], ["350", "Kısa"], ["600", "Varsayılan"], ["950", "Uzun"]], String(s.shapeRecognition === false ? 0 : (s.shapeHoldMs == null ? 600 : s.shapeHoldMs)), (v) => { store.setSetting("shapeHoldMs", Number(v)); store.setSetting("shapeRecognition", Number(v) > 0); })),
          row("Otomatik çeviri (PDF'te seçince ve fosforluyla çizince)", toggle(s.otoCeviri !== false, (v) => store.setSetting("otoCeviri", v))),
          row("Sayfa ve kapak sesi", toggle(s.flipSound !== false, (v) => store.setSetting("flipSound", v))),
          row("Stabilizatör", select([["0", "Temel"], ["1", "Yumuşak"], ["2", "İpek"], ["3", "Akıcı"]], String(s.smoothing == null ? 2 : s.smoothing), (v) => store.setSetting("smoothing", Number(v))))
        )),
        // İlk kullanım ipuçları (ipucu.js): kapatılabilir, görülenler sıfırlanınca yeniden çıkar.
        section("İpuçları", h("div", { class: "settings-rows" },
          row("İpuçlarını göster", toggle(ipuclariAcik(), (v) => ipuclariniAc(v))),
          h("div", { class: "settings-row ayar-ipucu-dugmeler" },
            h("button", { class: "btn", type: "button", onTap: () => { ipuclariniSifirla(); toast("İpuçları defter açınca yeniden çıkacak"); render(); } }, "İpuçlarını Yeniden Göster"),
            h("button", { class: "btn", type: "button", onTap: ipucuListesiAc }, "Bütün İpuçları"))),
          h("div", { class: "note ayar-dipnot" }, "Kement, buzlu uç, dikey kaydırma gibi gözden kaçabilecek özellikleri ilk kullanımda küçük bir baloncukla gösterir. Her ipucu bir kez çıkar.")),
        section("Uygulama", h("div", { class: "card" },
          h("div", { class: "settings-row" }, h("span", {}, "Yüklü sürüm"), h("span", { class: "app-version", style: { color: "var(--muted)" } }, "…")),
          h("div", { class: "note" }, "Güncelleme gelmediyse uygulamayı tamamen kapatıp yeniden aç. Sürüm yine eskiyse aşağıdaki düğme önbelleği temizler."),
          h("button", { class: "btn", type: "button", onTap: guncellemeyiZorla }, "Güncellemeyi Zorla")))
      )
    ));
    surumSatiri();
  }

  /** Servis çalışanını ve önbelleği silip yeniden yükler: uygulama eski sürümde takılırsa. */
  async function guncellemeyiZorla() {
    try {
      for (const kayit of await navigator.serviceWorker.getRegistrations()) await kayit.unregister();
      for (const anahtar of await caches.keys()) await caches.delete(anahtar);
      await store.flush();
    } catch (_) { /* yine de yenile */ }
    location.reload();
  }

  /** Çubuk rengi: dört hazır renk ve sistem renk seçicisiyle serbest renk. */
  function cubukRenkSecici() {
    const secili = store.settings.cubukRengi || "kagit";
    const HAZIR = [["kagit", "#f7f7f9", "Açık (buzlu cam)"], ["lacivert", "#172a45", "Lacivert"], ["grafit", "#2a2c32", "Grafit"], ["gul", "#e8c6ce", "Gül"]];
    const sec = (v) => { store.setSetting("cubukSecildi", true); store.setSetting("cubukRengi", v); render(); };
    const serbest = /^#/.test(secili);
    const girdi = h("input", { type: "color", class: "cubuk-renk-girdi", value: serbest ? secili : "#3a6ea5", "aria-label": "Serbest renk seç",
      onChange: (e) => sec(e.target.value) });
    return h("div", { class: "cubuk-renkler", role: "group", "aria-label": "Çubuk rengi" },
      ...HAZIR.map(([v, hex, ad]) => h("button", { type: "button", class: "cubuk-renk" + (secili === v ? " secili" : ""), title: ad, "aria-label": ad,
        "aria-pressed": String(secili === v), style: { "--c": hex }, onTap: () => sec(v) })),
      h("label", { class: "cubuk-renk serbest" + (serbest ? " secili" : ""), title: "Serbest renk", style: { "--c": serbest ? secili : "conic-gradient(#f2649a, #e0a92e, #2f7d5b, #3f6fd1, #7b4bb8, #f2649a)" } }, girdi));
  }

  /** Bölümlü seçim (Açık / Koyu / Sistem gibi). */
  function segmented(options, value, onChange, etiket) {
    const el = h("div", { class: "segmented ayar-bolumlu", role: "radiogroup", "aria-label": etiket || null });
    const ciz = (secili) => el.replaceChildren(...options.map(([v, t]) => h("button", { type: "button", role: "radio", class: v === secili ? "active" : "", "aria-checked": String(v === secili),
      onTap: () => { if (v === secili) return; ciz(v); onChange(v); } }, t)));
    ciz(value);
    return el;
  }

  function row(title, control) {
    return h("div", { class: "settings-row" }, h("span", {}, title), control);
  }

  /** Seçenekler: [değer, etiket] ya da { group, items } (başlıklı öbek). */
  function select(options, value, onChange) {
    const build = (o) => (o && o.group
      ? h("optgroup", { label: o.group }, ...o.items.map(([v, t]) => h("option", { value: v }, t)))
      : h("option", { value: o[0] }, o[1]));
    const el = h("select", { class: "select", onChange: (e) => onChange(e.target.value) }, ...options.map(build));
    el.value = value;
    return el;
  }

  /** Sayfa boyutu listesi: dikeyler ve yatalar ayrı öbekte, ölçüsüyle birlikte. */
  function pageSizeOptions() {
    const entries = Object.entries(PAGE_SIZES);
    const label = ([k, v]) => [k, v.note ? `${v.title} · ${v.note}` : v.title];
    return [
      { group: "Dikey", items: entries.filter(([, v]) => !v.landscape).map(label) },
      { group: "Yatay", items: entries.filter(([, v]) => v.landscape).map(label) }
    ];
  }

  function toggle(on, onChange) {
    const el = h("button", { class: "toggle" + (on ? " on" : ""), type: "button", role: "switch", "aria-checked": String(on), onTap: () => { on = !on; el.classList.toggle("on", on); el.setAttribute("aria-checked", String(on)); onChange(on); } });
    return el;
  }

  function templatesRow() {
    const scroll = h("div", { class: "hscroll" });
    for (const entry of store.settings.templates) {
      const key = "custom:" + entry.id;
      const selected = store.settings.newPageTemplate === key;
      const image = h("img", { alt: "", draggable: "false" });
      store.assetURL(entry.asset).then((url) => { if (url) image.src = url; });
      const cell = h("div", { class: "mini-template" + (selected ? " selected" : ""), role: "button", tabindex: "0",
        onTap: () => { store.setSetting("newPageTemplate", selected ? null : key); render(); } },
        h("div", { class: "preview" }, image), h("div", { class: "name" }, entry.name));
      cell.addEventListener("contextmenu", (e) => { e.preventDefault(); templateMenu(entry); });
      scroll.append(cell);
    }
    scroll.append(h("div", { class: "mini-template add", role: "button", tabindex: "0", onTap: async () => {
      const entry = await importTemplateFromFile();
      if (entry) { store.setSetting("newPageTemplate", "custom:" + entry.id); render(); }
    } }, h("div", { class: "preview" }, svgIcon("plus", 28)), h("div", { class: "name" }, "Ekle")));
    return scroll;
  }

  function templateMenu(entry) {
    actionSheet(entry.name, [
      { title: "Yeniden Adlandır", onSelect: () => promptDialog("Şablonu yeniden adlandır", "Şablon adı", entry.name, (name) => { store.setSetting("templates", store.settings.templates.map((t) => (t.id === entry.id ? { ...t, name } : t))); render(); }) },
      { title: "Sil", destructive: true, onSelect: async () => {
        store.setSetting("templates", store.settings.templates.filter((t) => t.id !== entry.id));
        if (store.settings.newPageTemplate === "custom:" + entry.id) store.setSetting("newPageTemplate", null);
        await store.removeUnreferencedAssets();
        render();
      } }
    ]);
  }

  function coversRow() {
    const scroll = h("div", { class: "hscroll" });
    const options = [...COVER_PRESETS, ...store.settings.customCovers.map((asset) => ({ pattern: "plain", color: "#DDDDDD", imageAsset: asset }))];
    for (const option of options) {
      const cell = h("div", { class: "mini-cover" + (sameCover(option, store.settings.defaultCover) ? " selected" : ""), role: "button", tabindex: "0",
        "aria-label": option.imageAsset ? "Kendi kapağım" : COVER_TITLES[option.pattern],
        onTap: () => { store.setSetting("defaultCover", option); render(); } }, coverElement(option));
      if (option.imageAsset) {
        cell.addEventListener("contextmenu", (e) => { e.preventDefault(); actionSheet("Kendi kapağım", [{ title: "Sil", destructive: true, onSelect: async () => {
          store.setSetting("customCovers", store.settings.customCovers.filter((a) => a !== option.imageAsset));
          if (store.settings.defaultCover.imageAsset === option.imageAsset) store.setSetting("defaultCover", COVER_PRESETS[5]);
          await store.removeUnreferencedAssets();
          render();
        } }]); });
      }
      scroll.append(cell);
    }
    scroll.append(h("div", { class: "mini-template add", style: { width: "112px" }, role: "button", tabindex: "0", onTap: async () => {
      const file = await pickFile("file-image");
      if (!file) return;
      try {
        const { blob } = await shrinkImage(file, 1200);
        const asset = await store.importAsset(blob, file.name);
        store.setSetting("customCovers", [...store.settings.customCovers, asset]);
        store.setSetting("defaultCover", { pattern: "plain", color: "#DDDDDD", imageAsset: asset });
        render();
      } catch (error) { toast("Kapak eklenemedi: " + error.message); }
    } }, h("div", { class: "preview", style: { width: "112px", height: "150px" } }, svgIcon("plus", 28)), h("div", { class: "name" }, "Ekle")));
    return scroll;
  }

  function paletteRow() {
    const wrap = h("div", { class: "settings-palette" });
    for (const hex of store.settings.palette) {
      const sw = h("button", { class: "swatch", type: "button", style: { "--c": hex }, "aria-label": "Renk " + hex });
      sw.addEventListener("contextmenu", (e) => e.preventDefault());
      // iPad düğmede "contextmenu" göndermiyor: uzun basma (ya da dokunma) menüyü açar.
      const cikar = () => actionSheet(hex, [{ title: "Paletten Çıkar", destructive: true, disabled: store.settings.palette.length <= 1, onSelect: () => { store.removePaletteColor(hex); render(); } }]);
      pressable(sw, { onTap: cikar, onLong: cikar });
      wrap.append(sw);
    }
    const input = h("input", { type: "color", value: "#5d58d6", "aria-label": "Palete renk ekle", onChange: (e) => { store.addPaletteColor(e.target.value); render(); } });
    wrap.append(h("div", { class: "color-input" }, input));
    return wrap;
  }

  function pensRow() {
    const scroll = h("div", { class: "hscroll", style: { alignItems: "flex-end" } });
    for (const pen of store.settings.pens) {
      const selected = pen.id === store.defaultPen.id;
      scroll.append(h("div", { class: "pen-pick" + (selected ? " selected" : ""), role: "button", tabindex: "0", onTap: () => { store.setSetting("defaultPenId", pen.id); render(); } },
        kalemCubugu(CUBUK_TURU[pen.tool] || "kalem", pen.color), h("div", { class: "name" }, pen.name)));
    }
    return scroll;
  }

  function thicknessRow() {
    const pen = store.defaultPen;
    if (!pen) return null;
    const value = h("span", { class: "value" }, formatPt(pen.width) + " pt");
    const range = h("input", { type: "range", min: "1", max: "24", step: "0.5", value: String(pen.width), style: { flex: "1", accentColor: "var(--p-vurgu, var(--accent))" },
      onInput: (e) => { const w = Number(e.target.value); value.textContent = formatPt(w) + " pt"; store.updatePen(pen.id, { width: w }); } });
    return h("div", { class: "panel-row", style: { color: "var(--muted)" } }, h("label", {}, "Kalınlık"), range, value);
  }

  /** Hangi sürümün çalıştığı görünsün: güncelleme gelmediyse buradan anlaşılır. */
  async function surumSatiri() {
    let surum = "bilinmiyor";
    try {
      const anahtarlar = (await caches.keys()).filter((k) => k.startsWith("notdefteri-v"));
      if (anahtarlar.length) surum = anahtarlar[anahtarlar.length - 1].replace("notdefteri-", "");
    } catch (_) { /* önbellek kapalı olabilir */ }
    // App Store kabuğunda (capacitor://) servis çalışanı yok: sürümü paketteki sw.js'den oku.
    if (surum === "bilinmiyor" && !/^https?:$/.test(location.protocol)) {
      try {
        const eslesme = (await (await fetch("./sw.js")).text()).match(/notdefteri-(v\d+)/);
        if (eslesme) surum = eslesme[1];
      } catch (_) { /* yoksa bilinmiyor kalsın */ }
    }
    const el = screen.querySelector(".app-version");
    if (el) el.textContent = "Sürüm " + surum;
  }

  function newPageTemplateTitle() {
    const t = store.settings.newPageTemplate;
    if (!t) return "Son kullanılan";
    const [kind, value] = t.split(":");
    if (kind === "builtin") return PAPER_STYLES[value] || "Son kullanılan";
    const entry = store.template(value);
    return entry ? entry.name : "Son kullanılan";
  }

  function newPageTemplateMenu() {
    actionSheet("Yeni sayfa şablonu", [
      { title: "Son kullanılan", onSelect: () => { store.setSetting("newPageTemplate", null); render(); } },
      { title: "Şablon seç…", onSelect: () => openTemplatePicker((template) => { store.setSetting("newPageTemplate", template); render(); }, store.settings.newPageTemplate) }
    ]);
  }

  surumSatiri();
  render();
  void TOOLS;
  return { destroy() {} };
}
