// Kayıtlı imza (rakip denetimi 4.9): bir kez çiz, kaydet, istediğin sayfaya koy.
// İmza görsel dosyası değil, vektör çizgi olarak ayarlarda saklanır (store.settings.imzalar):
// sayfaya kalem çizgisi olarak konur (dışa aktarmada keskin, rengi değiştirilebilir). Böylece
// varlık temizliğine (removeUnreferencedAssets) ve Geri Al korumasına girecek dosya da yok.
import { h, openModal, closeModal, toast, svgIcon, confirmDialog } from "./ui.js";
import { imzaNormalle } from "./semboller.js";

export const IMZA_SINIRI = 4;
const RENKLER = [["#1C1C1E", "Siyah"], ["#1F3A93", "Lacivert"], ["#2F6FE4", "Mavi"]];

/** Saklı imzanın küçük SVG önizlemesi. */
export function imzaOnizleme(imza, yukseklik = 56) {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${imza.w} ${imza.h}`);
  svg.setAttribute("height", String(yukseklik));
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("imza-onizleme");
  for (const c of imza.cizgiler) {
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", c.points.map(([x, y], i) => (i ? "L" : "M") + x + " " + y).join(" "));
    p.setAttribute("fill", "none");
    p.setAttribute("stroke", c.color);
    p.setAttribute("stroke-width", String(c.width));
    p.setAttribute("stroke-linecap", "round");
    p.setAttribute("stroke-linejoin", "round");
    svg.append(p);
  }
  return svg;
}

/** İmza çizme penceresi: parmak, Apple Pencil ya da fareyle. onKaydet(normal imza). */
export function imzaCizPenceresi({ onKaydet }) {
  let renk = RENKLER[0][0];
  const cizgiler = [];
  let canli = null;
  const tuval = h("canvas", { class: "imza-tuval", "aria-label": "İmza alanı: imzanı buraya çiz" });
  const kaydetDugmesi = h("button", { class: "btn primary", type: "button", disabled: true, onTap: () => {
    const imza = imzaNormalle(cizgiler);
    if (!imza) return;
    closeModal();
    onKaydet(imza);
  } }, "Kaydet");
  const ciz = () => {
    const g = tuval.getContext("2d");
    const olcek = tuval.width / (tuval._en || 1);
    g.setTransform(olcek, 0, 0, olcek, 0, 0);
    g.clearRect(0, 0, tuval._en, tuval._boy);
    // İmza çizgisi (kâğıttaki gibi).
    g.strokeStyle = "rgba(60, 60, 67, 0.28)";
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(24, tuval._boy - 46); g.lineTo(tuval._en - 24, tuval._boy - 46); g.stroke();
    g.lineCap = "round"; g.lineJoin = "round";
    for (const c of [...cizgiler, canli].filter(Boolean)) {
      g.strokeStyle = c.color;
      for (let i = 1; i < c.points.length; i++) {
        const a = c.points[i - 1], b = c.points[i];
        g.lineWidth = c.width * (0.55 + 0.9 * ((a[2] + b[2]) / 2));
        g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
      }
    }
    kaydetDugmesi.disabled = !cizgiler.length;
  };
  const boyutla = () => {
    const r = tuval.getBoundingClientRect();
    if (!r.width) return;
    const dpr = window.devicePixelRatio || 1;
    tuval._en = r.width; tuval._boy = r.height;
    tuval.width = Math.round(r.width * dpr); tuval.height = Math.round(r.height * dpr);
    ciz();
  };
  const nokta = (e) => {
    const r = tuval.getBoundingClientRect();
    const p = e.pointerType === "pen" && e.pressure > 0 ? e.pressure : 0.5;
    return [Math.round((e.clientX - r.left) * 10) / 10, Math.round((e.clientY - r.top) * 10) / 10, Math.round(p * 100) / 100];
  };
  // Apple Pencil bir kez görülünce parmak / avuç dokunuşları yok sayılır: imza atarken kâğıda dayanan
  // avuç Pencil çizgisini kesip yerine leke başlatıyordu.
  let kalemGoruldu = false;
  tuval.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (e.pointerType === "pen") kalemGoruldu = true;
    else if (kalemGoruldu && e.pointerType === "touch") return;
    // Kalem çizerken gelen ikinci işaretçi çizgiyi devralmasın.
    if (canli && canli.kalem && e.pointerType !== "pen") return;
    try { tuval.setPointerCapture(e.pointerId); } catch (_) { /* sentetik olay */ }
    canli = { id: e.pointerId, color: renk, width: 2.6, points: [nokta(e)], kalem: e.pointerType === "pen" };
    ciz();
  });
  tuval.addEventListener("pointermove", (e) => {
    if (!canli || e.pointerId !== canli.id) return;
    e.preventDefault();
    const olaylar = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const o of olaylar.length ? olaylar : [e]) {
      const p = nokta(o), son = canli.points[canli.points.length - 1];
      if (Math.hypot(p[0] - son[0], p[1] - son[1]) >= 0.8) canli.points.push(p);
    }
    ciz();
  });
  const bitir = (e) => {
    if (!canli || e.pointerId !== canli.id) return;
    if (canli.points.length === 1) { const q = canli.points[0]; canli.points.push([q[0] + 0.5, q[1] + 0.5, q[2]]); }
    cizgiler.push({ color: canli.color, width: canli.width, points: canli.points });
    canli = null;
    ciz();
  };
  tuval.addEventListener("pointerup", bitir);
  tuval.addEventListener("pointercancel", bitir);
  const renkDugmeleri = RENKLER.map(([c, ad]) => h("button", { type: "button", class: "cp-swatch imza-renk" + (c === renk ? " selected" : ""), style: { "--c": c }, "aria-label": ad, "aria-pressed": String(c === renk),
    onTap: () => {
      renk = c;
      for (const c2 of cizgiler) c2.color = c;   // imza tek renk: önceki çizgiler de
      for (const d of renkDugmeleri) { const sec = d.getAttribute("aria-label") === ad; d.classList.toggle("selected", sec); d.setAttribute("aria-pressed", String(sec)); }
      ciz();
    } }));
  openModal(h("div", { class: "dialog imza-dialog" },
    h("h3", {}, "İmza Çiz"),
    h("p", {}, "İmzanı çizginin üstüne at. Kaydedince Metin ve Ses panelinden istediğin sayfaya koyabilirsin."),
    tuval,
    h("div", { class: "imza-arac" },
      h("div", { class: "imza-renkler", role: "group", "aria-label": "Mürekkep rengi" }, ...renkDugmeleri),
      h("button", { class: "btn", type: "button", onTap: () => { cizgiler.length = 0; ciz(); } }, "Temizle")),
    h("div", { class: "dialog-buttons" },
      h("button", { class: "btn", type: "button", onTap: closeModal }, "Vazgeç"),
      kaydetDugmesi)
  ));
  requestAnimationFrame(boyutla);
}

/**
 * Kayıtlı imzalar: dokun → sayfaya koy; "Yeni imza" çizme penceresini açar; × siler.
 * ctx: { imzalar(), kaydet(liste), koy(imza) }
 */
export function imzaPenceresi(ctx) {
  const liste = ctx.imzalar();
  if (!liste.length) { yeniImza(ctx); return; }
  const kartlar = h("div", { class: "imza-kartlar" });
  const kur = () => {
    const imzalar = ctx.imzalar();
    kartlar.replaceChildren(...imzalar.map((imza, i) => h("div", { class: "imza-kart" },
      h("button", { class: "imza-koy", type: "button", "aria-label": `${i + 1}. imzayı sayfaya koy`, onTap: () => { closeModal(); ctx.koy(imza); } }, imzaOnizleme(imza)),
      h("button", { class: "imza-sil", type: "button", "aria-label": `${i + 1}. imzayı sil`, onTap: () => {
        confirmDialog("İmza silinsin mi?", "Kayıtlı imza silinir. Sayfalara konmuş imzalar yerinde kalır.", "Sil", () => {
          ctx.kaydet(ctx.imzalar().filter((x) => x !== imza));
          if (ctx.imzalar().length) imzaPenceresi(ctx);
        });
      } }, svgIcon("close", 14)))),
    imzalar.length < IMZA_SINIRI ? h("button", { class: "imza-kart imza-yeni", type: "button", onTap: () => yeniImza(ctx) }, svgIcon("plus", 22), h("span", {}, "Yeni imza")) : null);
  };
  kur();
  openModal(h("div", { class: "dialog imza-dialog" },
    h("h3", {}, "İmza"),
    h("p", {}, "Sayfaya koymak için imzaya dokun. Konan imza seçili gelir: sürükleyip büyütebilirsin."),
    kartlar,
    h("div", { class: "dialog-buttons" }, h("button", { class: "btn", type: "button", onTap: closeModal }, "Kapat"))
  ));
}

function yeniImza(ctx) {
  imzaCizPenceresi({ onKaydet: (imza) => {
    const liste = [...ctx.imzalar(), imza].slice(-IMZA_SINIRI);
    ctx.kaydet(liste);
    toast("İmza kaydedildi");
    ctx.koy(imza);
  } });
}
