// Ezber örtüleri (sayfa.covers): buzlu şerit / buzlu post-it ve desenli ezber bandı (washi bant).
//
// Örtü verisi: { id, style: "band" | "postit", rect, rotation, tint, tintOpacity, blur, revealOnTap, desen? }
// `desen` yoksa ya da "buzlu"ysa altındaki sayfa bulanık görünür (eski davranış). Desenli bant
// ("duz", "cizgili", "puantiye", "kareli") opak renkli bant: altındaki yazı hiç görünmez.
// Ekranda CSS çiziyor (apple.css .cover-mark.washi); dışa aktarmada (pagerender.js) bu dosyadaki
// tuval çizimi kullanılıyor, ikisi aynı ölçülerle.

/** Kalem panelindeki stil seçici: [anahtar, ad]. */
export const EZBER_STILLERI = [["buzlu", "Buzlu"], ["duz", "Düz"], ["cizgili", "Çizgili"], ["puantiye", "Puantiye"], ["kareli", "Kareli"]];

/** Desenli bandın hazır renkleri (washi bant tonları). */
export const BANT_RENKLERI = ["#F4A7C0", "#F5D76E", "#8FC6F0", "#9EDCC6", "#C9B6E8", "#F2A65A", "#5B6B82"];

/** Bandın yırtık uçlu şekli (CSS'teki --tape-clip ile aynı noktalar, 0..1). */
export const BANT_SEKLI = [[1, 0], [0.975, 0.06], [1, 0.12], [0.97, 0.19], [1, 0.26], [0.978, 0.33], [1, 0.4], [0.972, 0.47], [1, 0.54], [0.976, 0.61], [1, 0.68], [0.97, 0.75], [1, 0.82], [0.977, 0.89], [1, 0.95], [0.985, 1], [0.015, 1], [0, 0.95], [0.024, 0.89], [0, 0.82], [0.028, 0.75], [0, 0.68], [0.022, 0.61], [0, 0.54], [0.029, 0.47], [0, 0.4], [0.023, 0.33], [0, 0.26], [0.027, 0.19], [0, 0.12], [0.024, 0.06], [0.012, 0]];

const DESENLER = new Set(["duz", "cizgili", "puantiye", "kareli"]);

/** Örtü desenli ezber bandı mı (buzlu değil)? */
export function desenliMi(cover) {
  return !!cover && DESENLER.has(cover.desen);
}

/** Ekrandaki örtü öğesinin sınıfları (editor.js renderCovers ve sayfa çevirme kopyası). */
export function ortuSinifi(cover) {
  const tur = cover.style === "band" ? "band" : "postit";
  return desenliMi(cover) ? `${tur} washi desen-${cover.desen}` : tur;
}

/** Örtünün kenar yolu, merkezi (0,0) olan yerel koordinatlarda. */
function ortuYolu(ctx, cover, w, h) {
  ctx.beginPath();
  if (desenliMi(cover)) {
    BANT_SEKLI.forEach(([x, y], i) => {
      const px = -w / 2 + x * w, py = -h / 2 + y * h;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath();
    return;
  }
  const r = cover.style === "band" ? Math.min(w, h) / 2 : Math.min(3, w / 2, h / 2);
  if (ctx.roundRect) { ctx.roundRect(-w / 2, -h / 2, w, h, r); return; }
  ctx.rect(-w / 2, -h / 2, w, h);
}

/**
 * Desenli bandın dolgusu (yerel koordinatlarda, kırpma çağıranda). Ölçüler CSS'tekiyle aynı:
 * çizgili 8/18, puantiye 14'lük ızgarada 2,5 yarıçap, kareli 8/16 — hepsi sayfa biriminde.
 */
export function bantDeseniCiz(ctx, desen, renk, w, h) {
  ctx.fillStyle = renk || BANT_RENKLERI[0];
  ctx.fillRect(-w / 2, -h / 2, w, h);
  if (desen === "cizgili") {
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    for (let x = 0; x < w; x += 18) ctx.fillRect(-w / 2 + x, -h / 2, Math.min(8, w - x), h);
  } else if (desen === "puantiye") {
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    for (let y = 7; y < h + 7; y += 14) {
      for (let x = 7; x < w + 7; x += 14) {
        ctx.beginPath();
        ctx.arc(-w / 2 + x, -h / 2 + y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (desen === "kareli") {
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    for (let x = 0; x < w; x += 16) ctx.fillRect(-w / 2 + x, -h / 2, Math.min(8, w - x), h);
    for (let y = 0; y < h; y += 16) ctx.fillRect(-w / 2, -h / 2 + y, w, Math.min(8, h - y));
  }
  // Washi bandın üstündeki hafif parlaklık (ekrandaki ::after ile aynı yön).
  const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  g.addColorStop(0, "rgba(255,255,255,0.35)");
  g.addColorStop(0.4, "rgba(255,255,255,0)");
  g.addColorStop(1, "rgba(0,0,0,0.06)");
  ctx.fillStyle = g;
  ctx.fillRect(-w / 2, -h / 2, w, h);
}

/**
 * Bulanık kopya: kademeli küçültüp geri büyütmek Gauss bulanıklığına yakın sonuç veriyor
 * (tuvalin `filter` özelliği her Safari'de yok). `sigma` tuval pikselinde.
 */
function bulanikKopya(kaynak, sigma) {
  const k = Math.max(1, sigma * 1.6);
  const hedefW = Math.max(1, Math.round(kaynak.width / k));
  const hedefH = Math.max(1, Math.round(kaynak.height / k));
  let c = kaynak;
  while (c.width / 2 >= hedefW && c.height / 2 >= hedefH) {
    const n = document.createElement("canvas");
    n.width = Math.max(1, Math.round(c.width / 2));
    n.height = Math.max(1, Math.round(c.height / 2));
    const g = n.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(c, 0, 0, n.width, n.height);
    c = n;
  }
  if (c.width !== hedefW || c.height !== hedefH) {
    const n = document.createElement("canvas");
    n.width = hedefW;
    n.height = hedefH;
    const g = n.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(c, 0, 0, hedefW, hedefH);
    c = n;
  }
  return c;
}

/**
 * Sayfanın örtülerini tuvale çizer (dışa aktarma): kapalı hâlleriyle, ekrandaki sırayla.
 * `canvas` o ana kadar çizilmiş sayfa (kâğıt + nesneler + mürekkep); buzlu örtü onun bulanık
 * kesitini gösteriyor. `ctx` sayfa birimine ölçekli (scale).
 */
export function ortuleriCiz(ctx, page, canvas, scale) {
  const covers = page.covers || [];
  if (!covers.length) return;
  const { w: pw, h: ph } = page.size;
  const bulaniklar = new Map();   // bulanıklık (px) -> kopya; örtü çizilmeden önceki sayfadan
  for (const cover of covers) {
    if (desenliMi(cover)) continue;
    const b = Math.max(0, Math.round(cover.blur == null ? 6 : cover.blur));
    if (!bulaniklar.has(b)) bulaniklar.set(b, b > 0 ? bulanikKopya(canvas, b * scale) : null);
  }
  // Bulanık kopya bütün örtülerden önce alındı: üst üste binen örtüler birbirinin bulanığına girmesin.
  const kaynak = bulaniklar.has(0) ? (() => { const c = document.createElement("canvas"); c.width = canvas.width; c.height = canvas.height; c.getContext("2d").drawImage(canvas, 0, 0); return c; })() : null;
  for (const cover of covers) {
    const { x, y, w, h } = cover.rect;
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate((cover.rotation || 0) * Math.PI / 180);
    if (desenliMi(cover)) {
      // Ekrandaki gibi hafif gölge, sonra bant.
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.18)";
      ctx.shadowBlur = 2 * scale;
      ctx.shadowOffsetY = 1 * scale;
      ortuYolu(ctx, cover, w, h);
      ctx.fillStyle = cover.tint || BANT_RENKLERI[0];
      ctx.fill();
      ctx.restore();
      ortuYolu(ctx, cover, w, h);
      ctx.clip();
      bantDeseniCiz(ctx, cover.desen, cover.tint, w, h);
    } else {
      ortuYolu(ctx, cover, w, h);
      ctx.clip();
      // Kırpma döndürülmüş yerel koordinatta; bulanık sayfa sayfa koordinatında çiziliyor.
      ctx.save();
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      const b = Math.max(0, Math.round(cover.blur == null ? 6 : cover.blur));
      const bulanik = bulaniklar.get(b);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bulanik || kaynak, 0, 0, pw, ph);
      ctx.restore();
      ctx.globalAlpha = Math.max(0, Math.min(1, cover.tintOpacity == null ? 0.45 : cover.tintOpacity));
      ctx.fillStyle = cover.tint || "#E9EDF3";
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
}
