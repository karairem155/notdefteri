// Görsel düzenleme (rakip denetimi 2.11, parça): dikdörtgen kırpma ve saydamlık penceresi.
// Kırpma görselin dosyasını değiştirmez: nesneye kirp { x, y, w, h } (0..1) yazılır, editör ve
// dışa aktarma (pagerender.js) aynı hesapla (olcu.js kirpYerlesimi) gösterir. Sıfırla ile geri döner.
import { h, openModal, closeModal } from "./ui.js";
import { kirpDuzelt } from "./olcu.js";
import { slider } from "./panels.js";

const ORANLAR = [["serbest", "Serbest", 0], ["kare", "Kare", 1], ["4:3", "4:3", 4 / 3], ["3:4", "3:4", 3 / 4], ["16:9", "16:9", 16 / 9]];

/**
 * Kırpma penceresi. url: görselin adresi; kirp: şimdiki kırpma (yoksa bütün görsel).
 * onUygula(kirp | null): null = kırpma yok (bütün görsel).
 */
export function kirpPenceresi({ url, kirp, onUygula }) {
  const img = h("img", { class: "kirp-gorsel", alt: "", draggable: "false" });
  const kutu = h("div", { class: "kirp-kutu", role: "group", "aria-label": "Kırpma alanı: sürükle; köşelerden boyutlandır" },
    ...["tl", "tm", "tr", "ml", "mr", "bl", "bm", "br"].map((c) => h("span", { class: "kirp-tutamak " + c, dataset: { tutamak: c } })),
    h("span", { class: "kirp-izgara", "aria-hidden": "true" }));
  const sahne = h("div", { class: "kirp-sahne" }, img, kutu);
  let k = kirp ? { ...kirp } : { x: 0, y: 0, w: 1, h: 1 };
  let oran = 0;   // en / boy (görsel pikselinde); 0 = serbest
  let dogal = { w: 1, h: 1 };
  const yerlestir = () => {
    kutu.style.left = k.x * 100 + "%";
    kutu.style.top = k.y * 100 + "%";
    kutu.style.width = k.w * 100 + "%";
    kutu.style.height = k.h * 100 + "%";
  };
  /** Orana uydur (merkez sabit, sığmazsa küçülür). */
  const oranaUydur = () => {
    if (!oran) return;
    const cx = k.x + k.w / 2, cy = k.y + k.h / 2;
    let w = k.w, hh = (k.w * dogal.w / oran) / dogal.h;
    if (hh > 1) { hh = 1; w = (hh * dogal.h * oran) / dogal.w; }
    if (w > 1) { w = 1; hh = (w * dogal.w / oran) / dogal.h; }
    k = { x: Math.min(Math.max(0, cx - w / 2), 1 - w), y: Math.min(Math.max(0, cy - hh / 2), 1 - hh), w, h: hh };
  };
  // Görsel yüklenmeden Uygula ve oranlar kapalı: doğal boyut (dogal) bilinmeden oran 1:1 sanılır,
  // kutu yanlış oranla yazılırdı.
  const uygulaDugmesi = h("button", { class: "btn primary", type: "button", disabled: true, onTap: () => { if (uygulaDugmesi.disabled) return; closeModal(); onUygula(kirpDuzelt(k), dogal); } }, "Uygula");
  img.addEventListener("load", () => {
    dogal = { w: img.naturalWidth || 1, h: img.naturalHeight || 1 };
    // Sahne görseli sarıyor (fit-content): kırpma yüzdeleri doğrudan görselin yüzdeleri.
    yerlestir();
    uygulaDugmesi.disabled = false;
    for (const d of oranDugmeleri) d.disabled = false;
  });
  img.src = url;
  yerlestir();

  let oturum = null;
  kutu.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    try { kutu.setPointerCapture(e.pointerId); } catch (_) { /* sentetik olay */ }
    const r = sahne.getBoundingClientRect();
    oturum = { id: e.pointerId, t: e.target.dataset ? e.target.dataset.tutamak || null : null, x: e.clientX, y: e.clientY, k: { ...k }, en: r.width || 1, boy: r.height || 1 };
  });
  kutu.addEventListener("pointermove", (e) => {
    if (!oturum || e.pointerId !== oturum.id) return;
    e.preventDefault();
    const dx = (e.clientX - oturum.x) / oturum.en, dy = (e.clientY - oturum.y) / oturum.boy;
    const b = oturum.k;
    let { x, y, w, h: hh } = b;
    if (!oturum.t) {
      x = Math.min(Math.max(0, b.x + dx), 1 - b.w);
      y = Math.min(Math.max(0, b.y + dy), 1 - b.h);
    } else {
      const t = oturum.t;
      let sol = b.x, sag = b.x + b.w, ust = b.y, alt = b.y + b.h;
      if (t.includes("l")) sol = Math.min(Math.max(0, b.x + dx), sag - 0.04);
      if (t.includes("r")) sag = Math.max(Math.min(1, sag + dx), sol + 0.04);
      if (t[0] === "t") ust = Math.min(Math.max(0, b.y + dy), alt - 0.04);
      if (t[0] === "b") alt = Math.max(Math.min(1, alt + dy), ust + 0.04);
      x = sol; y = ust; w = sag - sol; hh = alt - ust;
      if (oran) {
        // Oran sabit: genişlik esas (yalnız dikey tutamakta yükseklik).
        if (t === "tm" || t === "bm") { w = (hh * dogal.h * oran) / dogal.w; if (x + w > 1) w = 1 - x; hh = (w * dogal.w / oran) / dogal.h; }
        else { hh = (w * dogal.w / oran) / dogal.h; if (t[0] === "t") y = alt - hh; if (y < 0) { y = 0; hh = alt; w = (hh * dogal.h * oran) / dogal.w; if (t.includes("l")) x = sag - w; } if (y + hh > 1) { hh = 1 - y; w = (hh * dogal.h * oran) / dogal.w; if (t.includes("l")) x = sag - w; } }
      }
    }
    k = { x, y, w, h: hh };
    yerlestir();
  });
  const bitir = (e) => { if (oturum && e.pointerId === oturum.id) oturum = null; };
  kutu.addEventListener("pointerup", bitir);
  kutu.addEventListener("pointercancel", bitir);

  const oranDugmeleri = ORANLAR.map(([id, ad, v]) => h("button", { type: "button", class: id === "serbest" ? "active" : "", "aria-pressed": String(id === "serbest"), "data-oran": id, disabled: !img.complete || !img.naturalWidth,
    onTap: (e) => {
      if (e && e.currentTarget && e.currentTarget.disabled) return;
      oran = v;
      for (const d of oranDugmeleri) { const sec = d.dataset.oran === id; d.classList.toggle("active", sec); d.setAttribute("aria-pressed", String(sec)); }
      oranaUydur();
      yerlestir();
    } }, ad));
  openModal(h("div", { class: "dialog kirp-dialog" },
    h("h3", {}, "Kırp"),
    sahne,
    h("div", { class: "segmented kirp-oranlar", role: "group", "aria-label": "Kırpma oranı" }, ...oranDugmeleri),
    h("div", { class: "dialog-buttons" },
      h("button", { class: "btn", type: "button", onTap: closeModal }, "Vazgeç"),
      h("button", { class: "btn", type: "button", onTap: () => { k = { x: 0, y: 0, w: 1, h: 1 }; oran = 0; for (const d of oranDugmeleri) { const sec = d.dataset.oran === "serbest"; d.classList.toggle("active", sec); d.setAttribute("aria-pressed", String(sec)); } yerlestir(); } }, "Sıfırla"),
      uygulaDugmesi)
  ), { wide: true });
}

/**
 * Saydamlık penceresi: kaydırırken canlı önizleme (onCanli), Bitti'de onBitti(değer), Vazgeç'te
 * onCanli(eski) ile eski hâle döner. Değer 0,1–1.
 */
export function saydamlikPenceresi({ deger = 1, onCanli, onBitti }) {
  const eski = deger;
  let simdi = deger;
  let bitti = false;
  const yazi = h("span", { class: "sp-value" }, "%" + Math.round(simdi * 100));
  const kaydirici = slider({ min: 10, max: 100, step: 5, value: Math.round(simdi * 100), label: "Saydamlık", onInput: (v) => { simdi = v / 100; yazi.textContent = "%" + v; onCanli(simdi); } });
  openModal(h("div", { class: "dialog saydamlik-dialog" },
    h("h3", {}, "Saydamlık"),
    h("div", { class: "sp-label-row" }, h("span", {}, "Görünürlük"), yazi),
    kaydirici,
    h("div", { class: "dialog-buttons" },
      h("button", { class: "btn", type: "button", onTap: closeModal }, "Vazgeç"),
      h("button", { class: "btn primary", type: "button", onTap: () => { bitti = true; closeModal(); onBitti(simdi); } }, "Bitti"))
  ), { onClose: () => { if (!bitti) onCanli(eski); } });
}
