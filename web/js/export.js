// Dışa Aktar paneli: PDF / PNG / JPG, sayfa aralığı, kalite, arka plan.
// PDF, sayfa görsellerini (JPEG) gömen küçük bir yazıcıyla üretilir; ek kütüphane yok.
import { h, svgIcon, toast, promptDialog } from "./ui.js";
import { shell } from "./panels.js";
import { pdfUnicode } from "./moduller-veri.js";

// Yazdırma kâğıtları (mm, dikey). 300 dpi'de uzun kenar piksel ölçüsü buradan.
export const KAGITLAR = { A4: [210, 297], A5: [148, 210], Letter: [215.9, 279.4] };

/** App Store kabuğu (Capacitor/WKWebView): window.print orada çalışmıyor, PDF paylaşımına düşülür. */
function yerliKabuk() {
  try { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); } catch (_) { return false; }
}

/**
 * Dosyaları paylaşım sayfasıyla verir (iPad: Fotoğraflara Kaydet, Dosyalar, AirDrop…); paylaşım
 * yoksa indirir. Dışa Aktar ve kementle Görüntü Al aynı yolu kullanıyor.
 */
export async function dosyalariPaylas(files, baslik) {
  if (navigator.canShare && navigator.canShare({ files })) {
    try { await navigator.share({ files, title: baslik }); return; } catch (error) { if (error.name === "AbortError") return; }
  }
  for (const file of files) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 8000);
    await new Promise((r) => setTimeout(r, 250));
  }
  toast(files.length > 1 ? `${files.length} dosya kaydedildi` : "Kaydedildi");
}

/** opts.yazdir → panel Yazdır olarak açılır (··· menüsünden). */
export function exportPanel(ctx, opts = {}) {
  const state = { format: "pdf", range: "current", rangeText: "", quality: 1, background: true, ortuler: ctx.ortuler ? !!ctx.ortuler() : false, yorumlar: ctx.yorumlar ? !!ctx.yorumlar() : false, custom: null, yazdir: !!opts.yazdir, kagit: (ctx.kagit && ctx.kagit()) || "A4" };
  if (!KAGITLAR[state.kagit]) state.kagit = "A4";
  const body = h("div");
  let panel = null;
  const build = () => {
    const baslik = panel && panel.querySelector(".sp-head h2");
    if (baslik) baslik.textContent = state.yazdir ? "Yazdır" : "Dışa Aktar";
    const card = (key, title, icon) => h("button", { type: "button", class: "sp-option" + (state.format === key ? " active" : ""), onTap: () => { state.format = key; build(); } },
      h("div", { class: "sp-option-icon" }, svgIcon(icon, 28)), h("div", { class: "sp-option-title" }, title));
    const radio = (key, title, sub, onPick) => h("button", { type: "button", class: "sp-radio" + (state.range === key ? " active" : ""), onTap: onPick || (() => { state.range = key; build(); }) },
      h("span", { class: "sp-radio-dot" }), h("span", { class: "sp-radio-text" }, title, sub ? h("span", { class: "sp-row-sub" }, sub) : null), onPick ? svgIcon("forward", 16) : null);
    const seg = (values, current, onPick) => h("div", { class: "sp-seg" }, ...values.map(([v, t]) => h("button", { type: "button", class: v === current ? "active" : "", onTap: () => onPick(v) }, t)));
    // Ezber örtüleri: v120'ye kadar dışa aktarmaya hiç girmiyordu; varsayılan kapalı, seçim hatırlanır.
    const ortuSatiri = () => toggleRow("Ezber Örtülerini Dahil Et", "Buzlu ve desenli bantlar kapalı hâlleriyle çizilir.", state.ortuler, (v) => { state.ortuler = v; if (ctx.setOrtuler) ctx.setOrtuler(v); });
    // Sayfa yorumları (yorumlar.js): yalnız defterde yorum varsa sorulur; seçim hatırlanır.
    const yorumSatiri = () => (ctx.yorumVar && ctx.yorumVar()
      ? toggleRow("Yorumları Dahil Et", "PDF'te açılır not olarak, görselde numaralı iğne olarak.", state.yorumlar, (v) => { state.yorumlar = v; if (ctx.setYorumlar) ctx.setYorumlar(v); })
      : null);
    const toggleRow = (title, sub, on, onChange) => {
      const t = h("button", { class: "toggle pink" + (on ? " on" : ""), type: "button", role: "switch", "aria-checked": String(on), onTap: () => { on = !on; t.classList.toggle("on", on); t.setAttribute("aria-checked", String(on)); onChange(on); } });
      return h("div", { class: "sp-toggle-row" }, h("div", { class: "sp-row-text" }, h("div", { class: "sp-row-title" }, title), h("div", { class: "sp-row-sub" }, sub)), t);
    };
    const aralik = [
      h("div", { class: "sp-section" }, "Sayfa Aralığı"),
      h("div", { class: "sp-radios" },
        radio("current", "Bu Sayfa"),
        radio("custom", "Seçili Sayfalar", state.range === "custom" && state.rangeText ? state.rangeText : null, () => promptDialog("Sayfa aralığı", "Örn. 1-3, 5", state.rangeText || "", (v) => { state.rangeText = v; state.range = "custom"; build(); })),
        radio("all", "Tüm Defter", `${ctx.pageCount()} sayfa`))
    ];
    if (state.yazdir) {
      body.replaceChildren(
        h("p", { class: "sp-desc" }, "Sayfalar yüksek çözünürlükte, her biri ayrı kâğıda, kenar boşluğu olmadan yazdırılır (iPad'de AirPrint)."),
        ...aralik,
        h("div", { class: "sp-section" }, "Kâğıt"),
        seg(Object.keys(KAGITLAR).map((k) => [k, k]), state.kagit, (v) => { state.kagit = v; if (ctx.setKagit) ctx.setKagit(v); build(); }),
        h("div", { class: "sp-row-sub", style: { marginTop: "8px" } }, "Sayfa kâğıda oranı bozulmadan sığdırılır; yatay sayfa yatay kâğıda basılır."),
        ortuSatiri(),
        h("button", { class: "sp-primary-btn blue", type: "button", onTap: yazdir }, svgIcon("printer", 20), "Yazdır"),
        h("button", { class: "sp-outline-btn", type: "button", onTap: () => { state.yazdir = false; build(); } }, "Dışa Aktar'a dön")
      );
      return;
    }
    body.replaceChildren(
      h("p", { class: "sp-desc" }, "Notlarınızı farklı formatlarda kaydedin veya paylaşın."),
      h("div", { class: "sp-section" }, "Format"),
      h("div", { class: "sp-cards", style: { gridTemplateColumns: "repeat(3, 1fr)" } }, card("pdf", "PDF", "page"), card("png", "PNG", "photo"), card("jpg", "JPG", "photo")),
      ...aralik,
      h("div", { class: "sp-section" }, "Kalite"),
      seg([[1, "Standart"], [2, "Yüksek"], [3, "En Yüksek"]], state.quality, (v) => { state.quality = v; build(); }),
      h("div", { class: "sp-row-sub", style: { marginTop: "8px" } }, state.quality === 1 ? "Daha küçük dosya boyutu, günlük kullanım için idealdir." : state.quality === 2 ? "Baskı ve paylaşım için net görüntü." : "En ayrıntılı çıktı, büyük dosya."),
      toggleRow("Arka Planı Dahil Et", "Sayfa arka planını dışa aktar.", state.background, (v) => { state.background = v; }),
      ortuSatiri(),
      yorumSatiri(),
      toggleRow("Katmanları Birleştir", "Tüm katmanları tek katman olarak kaydet.", true, () => {}),
      h("button", { class: "sp-primary-btn blue", type: "button", onTap: run }, svgIcon("share", 20), "Dışa Aktar"),
      h("button", { class: "sp-outline-btn", type: "button", onTap: () => { state.yazdir = true; build(); } }, svgIcon("printer", 18), "Yazdır…")
    );
  };

  function pagesToExport() {
    const count = ctx.pageCount();
    if (state.range === "current") return [ctx.currentIndex()];
    if (state.range === "all") return Array.from({ length: count }, (_, i) => i);
    const out = new Set();
    for (const part of (state.rangeText || "").split(",")) {
      const m = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(part);
      if (!m) continue;
      const a = Math.max(1, Number(m[1]));
      const b = Math.min(count, Number(m[2] || m[1]));
      for (let i = a; i <= b; i++) out.add(i - 1);
    }
    return [...out].sort((x, y) => x - y);
  }

  async function run() {
    const indexes = pagesToExport();
    if (!indexes.length) { toast("Geçerli bir sayfa aralığı gir (örn. 1-3, 5)"); return; }
    toast("Hazırlanıyor…");
    try {
      const title = ctx.title().replace(/[\\/:*?"<>|]+/g, "-") || "defter";
      if (state.format === "pdf") {
        const images = [];
        for (const i of indexes) {
          const canvas = await ctx.renderPage(i, state.quality, { background: true, opaque: true, ortuler: state.ortuler });
          const dataUrl = canvas.toDataURL("image/jpeg", state.quality === 1 ? 0.82 : 0.9);
          images.push({ data: dataUrlToBytes(dataUrl), width: canvas.width, height: canvas.height, pageW: ctx.pageSize(i).w, pageH: ctx.pageSize(i).h,
            index: i, links: ctx.pageLinks ? await ctx.pageLinks(i) : [],
            notlar: state.yorumlar && ctx.sayfaYorumlari ? ctx.sayfaYorumlari(i) : [] });
        }
        const blob = buildPdf(images);
        await deliver([new File([blob], `${title}.pdf`, { type: "application/pdf" })]);
      } else {
        const files = [];
        const mime = state.format === "png" ? "image/png" : "image/jpeg";
        for (const i of indexes) {
          const canvas = await ctx.renderPage(i, state.quality, { background: state.background, opaque: state.format === "jpg", ortuler: state.ortuler, yorumlar: state.yorumlar });
          const blob = await new Promise((resolve) => canvas.toBlob(resolve, mime, 0.9));
          files.push(new File([blob], `${title}-sayfa-${i + 1}.${state.format}`, { type: mime }));
        }
        await deliver(files);
      }
    } catch (error) {
      toast("Dışa aktarılamadı: " + error.message);
    }
  }

  /**
   * Yazdır: seçili sayfalar 300 dpi'ye yakın görsellere çizilir, gizli yazdırma görünümüne konur,
   * window.print() açılır. Uygulama kabuğunda (Capacitor) print yok: aynı sayfalar PDF olarak paylaşılır.
   */
  async function yazdir() {
    const indexes = pagesToExport();
    if (!indexes.length) { toast("Geçerli bir sayfa aralığı gir (örn. 1-3, 5)"); return; }
    toast("Yazdırma hazırlanıyor…");
    try {
      const [kw, kh] = KAGITLAR[state.kagit] || KAGITLAR.A4;
      // Çok sayfada çözünürlük düşer: bütün sayfalar yazdırma görünümünde aynı anda bellekte duruyor
      // (60 sayfa × 300 dpi A4 ≈ 2,3 GB, iPad Safari sekmeyi kapatıyordu). Toplam ~100 MP, en az 120 dpi.
      const sayfaMP = (Math.max(kw, kh) / 25.4) * (Math.min(kw, kh) / 25.4) / 1e6;   // 1 dpi² başına MP
      const dpi = Math.max(120, Math.min(300, Math.sqrt(100 / (indexes.length * sayfaMP))));
      const uzunPx = Math.max(kw, kh) / 25.4 * dpi;
      const pdfeDus = yerliKabuk() || typeof window.print !== "function";
      const sayfalar = [];
      const images = [];
      for (const i of indexes) {
        const size = ctx.pageSize(i);
        // iOS tuval sınırı (~16 MP) içinde kalır; ekrandan küçük çizmez.
        const olcek = Math.max(1, Math.min(4, uzunPx / Math.max(size.w, size.h), Math.sqrt(16e6 / (size.w * size.h))));
        const canvas = await ctx.renderPage(i, olcek, { background: true, opaque: true, ortuler: state.ortuler });
        if (pdfeDus) {
          images.push({ data: dataUrlToBytes(canvas.toDataURL("image/jpeg", 0.9)), width: canvas.width, height: canvas.height, pageW: size.w, pageH: size.h });
        } else {
          const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
          sayfalar.push({ url: URL.createObjectURL(blob), yatay: size.w > size.h });
        }
        canvas.width = canvas.height = 0;   // iOS tuval belleği hemen geri dönsün
      }
      const title = ctx.title().replace(/[\\/:*?"<>|]+/g, "-") || "defter";
      if (pdfeDus) { await deliver([new File([buildPdf(images)], `${title}.pdf`, { type: "application/pdf" })]); return; }
      await yazdirmaGorunumu(sayfalar, state.kagit, title);
    } catch (error) {
      toast("Yazdırılamadı: " + error.message);
    }
  }

  function deliver(files) {
    return dosyalariPaylas(files, ctx.title());
  }

  build();
  panel = shell(state.yazdir ? "Yazdır" : "Dışa Aktar", ctx.close, body);
  return panel;
}

/**
 * Gizli yazdırma görünümü: her sayfa bir kâğıt, kenar boşluğu sıfır, kâğıt boyutu @page ile.
 * Ekranda görünmez; @media print'te uygulamanın kendisi gizlenir, yalnız bu görünüm basılır.
 * Yazdırma penceresi kapanınca (afterprint) kaldırılır.
 */
export async function yazdirmaGorunumu(sayfalar, kagit = "A4", baslik = "") {
  for (const eski of document.querySelectorAll("#yazdirma-gorunumu, #yazdirma-stili")) eski.remove();
  const [kw, kh] = KAGITLAR[kagit] || KAGITLAR.A4;
  const stil = document.createElement("style");
  stil.id = "yazdirma-stili";
  // Kâğıt yüksekliğinden yarım mm eksik: yuvarlama boş bir kâğıt daha açmasın.
  stil.textContent = `
@page { size: ${kw}mm ${kh}mm; margin: 0; }
@page yazdirmaYatay { size: ${kh}mm ${kw}mm; margin: 0; }
@media print {
  html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; width: auto !important; height: auto !important; min-height: 0 !important; overflow: visible !important; position: static !important; }
  body > *:not(#yazdirma-gorunumu) { display: none !important; }
  #yazdirma-gorunumu { display: block !important; }
  .yazdirma-sayfa { width: ${kw}mm; height: ${kh - 0.5}mm; display: flex; align-items: center; justify-content: center; overflow: hidden; break-after: page; page-break-after: always; break-inside: avoid; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .yazdirma-sayfa.yatay { page: yazdirmaYatay; width: ${kh}mm; height: ${kw - 0.5}mm; }
  .yazdirma-sayfa:last-child { break-after: auto; page-break-after: auto; }
  .yazdirma-sayfa img { display: block; max-width: 100%; max-height: 100%; width: auto; height: auto; object-fit: contain; }
}`;
  const kok = document.createElement("div");
  kok.id = "yazdirma-gorunumu";
  kok.setAttribute("aria-hidden", "true");
  const resimler = sayfalar.map((s, i) => {
    const sayfa = document.createElement("div");
    sayfa.className = "yazdirma-sayfa" + (s.yatay ? " yatay" : "");
    const img = document.createElement("img");
    img.alt = `${baslik} sayfa ${i + 1}`;
    img.src = s.url;
    sayfa.append(img);
    kok.append(sayfa);
    return img;
  });
  document.head.append(stil);
  document.body.append(kok);
  // Görseller çözülmeden print açılırsa boş kâğıt çıkabiliyor.
  // Sırayla: hepsini aynı anda çözmek belleği bir anda dolduruyordu.
  for (const img of resimler) { if (img.decode) await img.decode().catch(() => null); }
  const eskiBaslik = document.title;
  if (baslik) document.title = baslik;   // yazdırma/PDF'e kaydetmede dosya adı
  const temizle = () => {
    window.removeEventListener("afterprint", temizle);
    document.title = eskiBaslik;
    kok.remove();
    stil.remove();
    for (const s of sayfalar) URL.revokeObjectURL(s.url);
  };
  window.addEventListener("afterprint", temizle);
  window.print();
}

function dataUrlToBytes(dataUrl) {
  const b64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Sayfa başına bir JPEG görsel içeren basit PDF (PDF 1.4, DCTDecode). Sayfa boyutu: pt cinsinden sayfa ölçüsü.
 * Bağlantılar (images[i].links: { x, y, w, h, url } ya da { ..., sayfa: defterdeki sıra }) tıklanır
 * Link açıklaması olarak eklenir; sayfa bağlantısı yalnız hedef sayfa da dışa aktarılıyorsa.
 */
export function buildPdf(images) {
  const enc = new TextEncoder();
  const parts = [];
  const offsets = [];
  let length = 0;
  const push = (chunk) => { const bytes = typeof chunk === "string" ? enc.encode(chunk) : chunk; parts.push(bytes); length += bytes.length; };
  const obj = (n, body) => { offsets[n] = length; push(`${n} 0 obj\n`); if (typeof body === "string") push(body); else for (const c of body) push(c); push("\nendobj\n"); };
  push("%PDF-1.4\n%âãÏÓ\n");
  const pageObjs = images.map((_, i) => 3 + i * 3);
  // Defterdeki sayfa sırası → PDF'teki sayfa nesnesi; açıklamalar sayfalardan sonra numaralanır.
  const konum = new Map(images.map((img, i) => [img.index, i]));
  let sonraki = 3 + images.length * 3;
  const pdfMetni = (t) => String(t).replace(/[^\x20-\x7e]/g, "").replace(/[\\()]/g, (c) => "\\" + c);
  const sayi = (v) => (Math.round(v * 100) / 100).toString();
  const acik = images.map((img) => (img.links || []).map((l) => {
    const rect = `[${sayi(l.x)} ${sayi(img.pageH - l.y - l.h)} ${sayi(l.x + l.w)} ${sayi(img.pageH - l.y)}]`;
    let eylem = null;
    if (l.url) eylem = `/A << /S /URI /URI (${pdfMetni(l.url)}) >>`;
    else if (l.sayfa != null && konum.has(l.sayfa)) eylem = `/Dest [${pageObjs[konum.get(l.sayfa)]} 0 R /Fit]`;
    return eylem ? { n: sonraki++, govde: `<< /Type /Annot /Subtype /Link /Rect ${rect} /Border [0 0 0] ${eylem} >>` } : null;
  }).filter(Boolean).concat((img.notlar || []).filter((y) => y && y.metin).map((y) => {
    // Sayfa yorumu: PDF okuyucularda simgesine dokununca açılan not (Text açıklaması). Metin UTF-16.
    const x = Math.min(Math.max(y.x - 10, 0), img.pageW - 20), ust = img.pageH - Math.min(Math.max(y.y - 20, 0), img.pageH - 20);
    const renk = y.cozuldu ? "0.2 0.78 0.35" : "1 0.62 0.04";
    return { n: sonraki++, govde: `<< /Type /Annot /Subtype /Text /Rect [${sayi(x)} ${sayi(ust - 20)} ${sayi(x + 20)} ${sayi(ust)}] /Contents ${pdfUnicode(y.metin)} /Name /Comment /Open false /C [${renk}] /F 4 >>` };
  })));
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, `<< /Type /Pages /Kids [${pageObjs.map((n) => n + " 0 R").join(" ")}] /Count ${images.length} >>`);
  images.forEach((img, i) => {
    const n = pageObjs[i];
    const w = img.pageW, hgt = img.pageH;
    const content = `q ${w} 0 0 ${hgt} 0 0 cm /Im${i} Do Q`;
    const annots = acik[i].length ? ` /Annots [${acik[i].map((a) => a.n + " 0 R").join(" ")}]` : "";
    obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${hgt}] /Contents ${n + 1} 0 R /Resources << /XObject << /Im${i} ${n + 2} 0 R >> >>${annots} >>`);
    obj(n + 1, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    obj(n + 2, [`<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.data.length} >>\nstream\n`, img.data, "\nendstream"]);
  });
  for (const liste of acik) for (const a of liste) obj(a.n, a.govde);
  const count = sonraki;
  const xref = length;
  push(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let i = 1; i < count; i++) push(String(offsets[i]).padStart(10, "0") + " 00000 n \n");
  push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: "application/pdf" });
}
