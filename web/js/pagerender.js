// Bir sayfanın tam görüntüsünü (kağıt + nesneler + mürekkep) canvas'a çizer.
// Hem dışa aktarma hem de defter önizlemeleri aynı çizimi kullanır; böylece önizleme sayfanın gerçeğidir.
import { store } from "./store.js";
import { paintPaper, drawImageURL, pdfPageImage, PDF_GENISLIK, sayfaSablonEki } from "./paper.js";
import { kirpYerlesimi } from "./olcu.js";

/** Görseli kutuya çizer; kirp varsa kırpılan bölge kutuyu doldurur (editördeki .kirp-pencere ile aynı hesap). */
function gorselCiz(ctx, url, x, y, w, h, kirp) {
  if (!kirp) return drawImageURL(ctx, url, x, y, w, h);
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      const r = kirpYerlesimi(image.width || 1, image.height || 1, kirp, w, h);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.drawImage(image, x + r.x, y + r.y, r.w, r.h);
      ctx.restore();
      resolve(true);
    };
    image.onerror = () => resolve(false);
    image.src = url;
  });
}
import { arkaAlan, kenarVar } from "./sayfaislem.js";
import { drawStroke, orderForDrawing, koyuTuvalIsaretle, vurguCarpimIsaretle, acikKagit } from "./ink.js";
import { tabloCiz } from "./tablo.js";
import { koyuKagit, koyuMurekkep } from "./gorunum.js";
import { BANT_SEKLI, bantDeseniCiz, ortuleriCiz } from "./ortu.js";
import { yorumIgneleriniCiz } from "./moduller-veri.js";

/**
 * Çift sayfada foldu geçen nesne: sahibi tek sayfa, ama komşuda da görünür.
 *
 * Sayfa çiftleri çift indisten başlıyor (editörde de öyle: 0-1, 2-3 …).
 * Dönen `dx`, komşunun nesnelerinin BU sayfanın koordinatlarına kayması.
 */
export function spillFor(pages, index) {
  const leftIndex = index - (index % 2);
  const left = pages[leftIndex];
  const right = pages[leftIndex + 1];
  if (!left || !right) return null;
  if (index === leftIndex) return { objects: right.objects || [], dx: left.size.w };
  return { objects: left.objects || [], dx: -left.size.w };
}

/** İki rengi karıştırır (CSS'teki color-mix karşılığı). */
function karistir(a, b, oran) {
  const oku = (c) => {
    const hex = String(c || "").replace("#", "");
    const tam = hex.length === 3 ? hex.split("").map((x) => x + x).join("") : hex;
    return [parseInt(tam.slice(0, 2), 16) || 0, parseInt(tam.slice(2, 4), 16) || 0, parseInt(tam.slice(4, 6), 16) || 0];
  };
  const [r1, g1, b1] = oku(a);
  const [r2, g2, b2] = oku(b);
  const m = (x, y) => Math.round(x + (y - x) * oran);
  return `rgb(${m(r1, r2)},${m(g1, g2)},${m(b1, b2)})`;
}

/**
 * Saydam fotoğraf / çıkartma için ayrı katman: nesnenin döndürülmüş kutusu + gölge payı kadar,
 * sayfayla aynı ölçek ve piksel hizasında. Saydam değilse null.
 */
function saydamKatman(ctx, object, dx, scale, sayfaW, sayfaH) {
  if (object.saydamlik == null || !(object.saydamlik < 1) || (object.kind !== "photo" && object.kind !== "sticker")) return null;
  const { x, y, w, h } = object.rect;
  const a = (object.rotation || 0) * Math.PI / 180;
  const yw = (Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a))) / 2;
  const yh = (Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a))) / 2;
  const cx = x + dx + w / 2, cy = y + h / 2;
  const pay = 48;   // gölge (bulanıklık 24 + kayma 12) taşmasın
  const x0 = Math.max(0, Math.floor((cx - yw - pay) * scale)), y0 = Math.max(0, Math.floor((cy - yh - pay) * scale));
  const x1 = Math.min(Math.round(sayfaW * scale), Math.ceil((cx + yw + pay) * scale)), y1 = Math.min(Math.round(sayfaH * scale), Math.ceil((cy + yh + pay) * scale));
  if (x1 - x0 < 1 || y1 - y0 < 1) return null;
  const tuval = document.createElement("canvas");
  tuval.width = x1 - x0;
  tuval.height = y1 - y0;
  const c = tuval.getContext("2d");
  c.setTransform(scale, 0, 0, scale, -x0, -y0);
  return { tuval, c, x0, y0, alfa: Math.max(0.05, object.saydamlik) };
}

/** Katmanı sayfaya tek seferde, nesnenin saydamlığıyla koyar. */
function katmaniBirlestir(ctx, k) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = k.alfa;
  ctx.drawImage(k.tuval, k.x0, k.y0);
  ctx.restore();
  k.tuval.width = k.tuval.height = 0;   // iOS tuval belleği hemen bırakılsın
}

export async function renderPageCanvas(page, scale, opts = {}) {
  const { w, h } = page.size;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  // Gölge ölçüleri dönüşümden etkilenmiyor, çıktı pikselinde uygulanıyor:
  // sayfa birimi cinsinden istediğimiz değerleri ölçekle çarpmak gerekiyor.
  const golge = (n) => n * scale;
  if (opts.background === false && opts.opaque) { ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, w, h); }
  let drewBackground = opts.background === false;
  // Kenar boşluğu (3.8): PDF / şablon görseli kendi kutusuna, çevresine sayfanın deseni.
  const alan = arkaAlan(page);
  const kenarli = kenarVar(page);
  const arkaGorsel = async (url) => {
    if (kenarli) paintPaper(ctx, page.paper, w, h, page.bg, sayfaSablonEki(page));
    return (await drawImageURL(ctx, url, alan.x, alan.y, alan.w, alan.h)) || kenarli;
  };
  if (opts.background === false) { /* arka plan istenmedi */ }
  else if (page.pdf) {
    // Ekranla aynı genişlik isteniyor: başka bir ölçü istenirse aynı sayfa
    // bir kez daha çizilmiş oluyor (PDF'te sayfa başına yüzlerce ms).
    const url = await pdfPageImage(page.pdf, scale <= 0.5 ? 300 : PDF_GENISLIK);
    if (url) drewBackground = await arkaGorsel(url);
  } else if (page.templateAsset) {
    const url = await store.assetURL(page.templateAsset);
    if (url) drewBackground = await arkaGorsel(url);
  }
  // Koyu sayfa yalnız ekran görselinde (sayfa çevirme, buzlu örtü): opts.ekran. Dışa aktarma,
  // yazdırma ve sayfa önizlemeleri bu seçeneği vermez; onlar her zaman açık sayfa, gerçek renk.
  const koyu = opts.ekran && opts.background !== false ? koyuKagit(page) : null;
  if (koyu && drewBackground) {
    // PDF / şablon görseli: ekrandaki gibi tersine çevrilir.
    ctx.save();
    ctx.globalCompositeOperation = "difference";
    ctx.fillStyle = "#e6e6e6";
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  if (!drewBackground) paintPaper(ctx, page.pdf || page.templateAsset ? "blank" : page.paper, w, h, koyu || page.bg, sayfaSablonEki(page));
  if (koyu) koyuTuvalIsaretle(canvas, page);
  // Kendi nesneleri + komşudan bu sayfaya taşan yarılar, birlikte sıralanıyor.
  const items = (page.objects || []).map((o) => ({ o, dx: 0 }));
  if (opts.spill) {
    for (const o of opts.spill.objects) {
      const x = o.rect.x + opts.spill.dx;
      if (x < w && x + o.rect.w > 0) items.push({ o, dx: opts.spill.dx });
    }
  }
  items.sort((a, b) => (a.o.z || 0) - (b.o.z || 0));
  // Gömülü yazı tipleri (Playpen Sans…) tuvale çizilmeden önce yüklenmeli; yoksa yedek yazı tipiyle çizilir.
  if (typeof document !== "undefined" && document.fonts && document.fonts.load) {
    const yaziTipleri = items.filter(({ o }) => o.kind === "text" && o.font).map(({ o }) => document.fonts.load(`${o.size || 24}px ${o.font}`, o.text || "a").catch(() => null));
    if (yaziTipleri.length) await Promise.all(yaziTipleri);
  }
  for (const { o: object, dx } of items) {
    // Bağlantı alanı (kementle seçilen mürekkebe bağlantı) görünmez: çizilmez.
    if (object.kind === "link") continue;
    // Görsel saydamlığı (2.11): ekrandaki CSS opacity gibi nesne bütün olarak (çerçeve, gölge, görsel
    // birlikte) bir kez saydamlaşır. Her çizime ayrı globalAlpha üst üste binen katmanları (polaroid
    // çerçevesi 3, çıkartma pulu 2 kez) ekrandan çok daha opak yapıyordu: önce ayrı katmana alfa 1.
    const katman = saydamKatman(ctx, object, dx, scale, w, h);
    const c = katman ? katman.c : ctx;
    c.save();
    c.translate(object.rect.x + dx + object.rect.w / 2, object.rect.y + object.rect.h / 2);
    c.rotate((object.rotation || 0) * Math.PI / 180);
    // Yatay/dikey çevirme (editördeki gibi): post-it ve çıkartma bütünüyle, fotoğrafta yalnız görsel.
    const sx = object.cevirX ? -1 : 1, sy = object.cevirY ? -1 : 1;
    if ((sx < 0 || sy < 0) && (object.kind === "postit" || object.kind === "sticker")) c.scale(sx, sy);
    if (object.kind === "postit") {
      // Ekrandaki .placed.postit: 160° degrade, gölge ve kıvrık köşe.
      const w = object.rect.w;
      const h = object.rect.h;
      const tint = object.tint || "#FFE566";
      c.save();
      c.shadowColor = "rgba(0,0,0,0.5)";
      c.shadowBlur = golge(22);
      c.shadowOffsetY = golge(12);
      c.fillStyle = tint;
      c.fillRect(-w / 2 + 10, -h / 2 + 10, Math.max(1, w - 20), Math.max(1, h - 20));
      c.restore();
      const L = Math.abs(w * 0.342) + Math.abs(h * 0.94);
      const g = c.createLinearGradient(-0.342 * L / 2, -0.94 * L / 2, 0.342 * L / 2, 0.94 * L / 2);
      g.addColorStop(0, karistir(tint, "#ffffff", 0.2));
      g.addColorStop(0.45, tint);
      g.addColorStop(1, karistir(tint, "#5a4a00", 0.22));
      c.fillStyle = g;
      c.fillRect(-w / 2, -h / 2, w, h);
      const k = Math.min(34, w / 3, h / 3);
      c.beginPath();
      c.moveTo(w / 2 - k, h / 2);
      c.lineTo(w / 2, h / 2 - k);
      c.lineTo(w / 2, h / 2);
      c.closePath();
      c.fillStyle = karistir(tint, "#000000", 0.25);
      c.fill();
    } else if (object.kind === "tape") {
      // Ekrandaki bantla aynı yırtık uçlu şekil.
      const w = object.rect.w;
      const h = object.rect.h;
      // Desen (çizgili / puantiyeli / pötikare) ekrandaki .placed.tape.<desen> ile aynı ölçülerle.
      c.globalAlpha = 0.82;
      c.beginPath();
      BANT_SEKLI.forEach(([x, y], i) => {
        const px = -w / 2 + x * w;
        const py = -h / 2 + y * h;
        if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
      });
      c.closePath();
      c.clip();
      bantDeseniCiz(c, { stripes: "cizgili", dots: "puantiye", gingham: "kareli" }[object.pattern] || "duz", object.tint || "#F5D76E", w, h);
      c.globalAlpha = 1;
    } else if (object.kind === "check") {
      const r = object.rect.w / 2;
      c.lineWidth = 2.5;
      c.strokeStyle = object.checked ? "#f27ab0" : "#1c1c1e";
      c.fillStyle = object.checked ? "#f27ab0" : "rgba(255,255,255,0.7)";
      c.beginPath(); c.roundRect(-r, -r, r * 2, r * 2, 8); c.fill(); c.stroke();
      if (object.checked) { c.strokeStyle = "#fff"; c.lineWidth = 3; c.beginPath(); c.moveTo(-r * 0.5, 0); c.lineTo(-r * 0.1, r * 0.4); c.lineTo(r * 0.55, -r * 0.4); c.stroke(); }
    } else if (object.kind === "table") {
      // Koyu sayfada ekrandaki tabloyla aynı: açık/koyu yer değiştirir, renk tonu kalır (eski Safari filtreyi yok sayar).
      if (koyu) c.filter = "invert(1) hue-rotate(180deg)";
      tabloCiz(c, object);
      if (koyu) c.filter = "none";
    } else if (object.kind === "text") {
      c.fillStyle = koyu ? koyuMurekkep(object.color || "#1C1C1E") : object.color || "#1C1C1E";
      c.font = `${object.size || 24}px ${object.font || "'Bradley Hand', 'Segoe Script', cursive"}`;   // editor.js ESKI_YAZI_TIPI
      c.textBaseline = "top";
      // Satır sonları korunur (ekrandaki white-space: pre-wrap gibi); eskiden bütün metin tek paragrafa akıyordu.
      const satirlar = (object.text || "").replace(/\[x\]/gi, "☑").replace(/\[ \]/g, "☐").split("\n");
      let y = -object.rect.h / 2 + 6;
      const maxW = object.rect.w - 16;
      const lh = (object.size || 24) * 1.25;
      for (const satir of satirlar) {
        // Boşluklar korunur (satır başı girintisi, kod): kelimeler tek boşlukla ayrılıp yeniden birleşir.
        let line = null;
        for (const word of satir.replace(/\t/g, "    ").split(" ")) {
          const test = line === null ? word : line + " " + word;
          if (line !== null && line.trim() && c.measureText(test).width > maxW) { c.fillText(line, -object.rect.w / 2 + 8, y); line = word; y += lh; }
          else line = test;
        }
        if (line) c.fillText(line, -object.rect.w / 2 + 8, y);
        y += lh;
      }
    } else {
      const url = await store.assetURL(object.asset);
      const w = object.rect.w;
      const h = object.rect.h;
      if (object.kind === "photo") {
        // Ekrandaki .placed.photo: beyaz polaroid çerçeve (altı daha geniş),
        // yumuşak gölge ve kıl payı iç çizgi. Eskiden görsel çerçevenin üstüne
        // tam boy çiziliyordu: çevirirken fotoğrafın çerçevesi kayboluyordu.
        const pad = 7;
        const padB = 18;
        c.save();
        c.fillStyle = "#fff";
        c.shadowColor = "rgba(0,0,0,0.5)";
        c.shadowBlur = golge(24);
        c.shadowOffsetY = golge(12);
        c.fillRect(-w / 2 + 8, -h / 2 + 8, Math.max(1, w - 16), Math.max(1, h - 16));
        c.shadowColor = "rgba(0,0,0,0.2)";
        c.shadowBlur = golge(2);
        c.shadowOffsetY = golge(1);
        c.fillRect(-w / 2, -h / 2, w, h);
        c.restore();
        const g = c.createLinearGradient(0, -h / 2, 0, h / 2);
        g.addColorStop(0, "#ffffff");
        g.addColorStop(1, "#f3f1ea");
        c.fillStyle = g;
        c.fillRect(-w / 2, -h / 2, w, h);
        if (url) {
          // Çevrilmiş fotoğraf: görsel kendi kutusunun ortasında aynalanır, çerçeve yerinde kalır.
          const gw = Math.max(1, w - pad * 2), gh = Math.max(1, h - pad - padB);
          const gx = -w / 2 + pad, gy = -h / 2 + pad;
          c.save();
          c.translate(gx + gw / 2, gy + gh / 2);
          c.scale(sx, sy);
          await gorselCiz(c, url, -gw / 2, -gh / 2, gw, gh, object.kirp);
          c.restore();
        }
        c.strokeStyle = "rgba(0,0,0,0.06)";
        c.lineWidth = 1;
        c.strokeRect(-w / 2 + 0.5, -h / 2 + 0.5, w - 1, h - 1);
      } else if (url) {
        // Çıkartma: ekranda drop-shadow var. Gölge kırpılmasın diye görsel
        // önce kendi tuvaline çiziliyor, gölgeyi o tuval bırakıyor.
        const pul = document.createElement("canvas");
        pul.width = Math.max(1, Math.round(w));
        pul.height = Math.max(1, Math.round(h));
        await gorselCiz(pul.getContext("2d"), url, 0, 0, pul.width, pul.height, object.kirp);
        c.save();
        c.shadowColor = "rgba(0,0,0,0.3)";
        c.shadowBlur = golge(10);
        c.shadowOffsetY = golge(8);
        c.drawImage(pul, -w / 2, -h / 2, w, h);
        c.shadowColor = "rgba(0,0,0,0.25)";
        c.shadowBlur = golge(2);
        c.shadowOffsetY = golge(2);
        c.drawImage(pul, -w / 2, -h / 2, w, h);
        c.restore();
      }
    }
    c.restore();
    if (katman) katmaniBirlestir(ctx, katman);
  }
  // Fosforlu açık kâğıtta çarpma (multiply) ile: altındaki PDF yazısı / nesne koyuluğunu korur.
  // Koyu kâğıtta çarpma vurguyu yok ederdi: orada eskisi gibi.
  if (!koyu && (opts.background === false || acikKagit(page))) vurguCarpimIsaretle(canvas);
  for (const stroke of orderForDrawing(page.strokes)) drawStroke(ctx, stroke);
  // Ezber örtüleri (buzlu ve desenli bant): yalnız istenince (dışa aktarma, görüntü al).
  // Buzlu örtünün kendi önizlemesi bu çizimden üretildiği için varsayılan kapalı.
  if (opts.ortuler) ortuleriCiz(ctx, page, canvas, scale);
  // Sayfa yorumları (yorumlar.js): yalnız PNG/JPG dışa aktarmada istenince, numaralı iğne olarak.
  if (opts.yorumlar) yorumIgneleriniCiz(ctx, page, { cozulenler: store.settings.yorumCozulenler !== false });
  return canvas;
}

// ---- kementle seçilen alanın görüntüsü (Görüntü Al) ----

/** Çokgenin sayfaya kırpılmış sınır kutusu (sayfa birimi, tam sayıya yuvarlanmış); çok küçükse null. */
export function alanKutusu(cokgen, size, enAz = 8) {
  if (!cokgen || cokgen.length < 3) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of cokgen) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0));
  x1 = Math.min(size.w, Math.ceil(x1)); y1 = Math.min(size.h, Math.ceil(y1));
  if (x1 - x0 < enAz || y1 - y0 < enAz) return null;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/**
 * Görüntünün piksel ölçeği: istenen (ekran netliği, en çok 3) ama tam sayfa tuvali iOS sınırının
 * (~16 MP) altında kalsın.
 */
export function alanOlcegi(size, istenen = 2) {
  return Math.max(0.5, Math.min(3, istenen, Math.sqrt(16e6 / Math.max(1, size.w * size.h))));
}

/** Tam sayfa çiziminden (ölçek `olcek`) çokgenin içini kesip ayrı tuvale koyar; dışı saydam. */
export function alanKirp(tamSayfa, cokgen, kutu, olcek) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(kutu.w * olcek));
  c.height = Math.max(1, Math.round(kutu.h * olcek));
  const g = c.getContext("2d");
  g.setTransform(olcek, 0, 0, olcek, -kutu.x * olcek, -kutu.y * olcek);
  g.beginPath();
  cokgen.forEach(([x, y], i) => { if (i === 0) g.moveTo(x, y); else g.lineTo(x, y); });
  g.closePath();
  g.clip();
  g.setTransform(1, 0, 0, 1, -kutu.x * olcek, -kutu.y * olcek);
  g.drawImage(tamSayfa, 0, 0);
  return c;
}
