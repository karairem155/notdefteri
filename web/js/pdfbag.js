// PDF paketi (P4): PDF içi bağlantılar (4.2 / 11.4 Etsy planlayıcıları), PDF metninden
// Vurgula / Altını Çiz / Üstünü Çiz (4.1) ve PDF form alanlarını doldurma (4.9).
//
// Bu modül hiçbir şey içe aktarmıyor: DOM yardımcıları (h, svgIcon, toast) editörden `ctx` ile geliyor.
// Böylece node testleri saf işlevleri doğrudan yükleyebiliyor (test/pdf-testi.mjs).
//
// Bağlantıya dokunma: kalem yazarken bağlantı alanına (Etsy planlayıcısında bütün takvim günleri
// bağlantı) dokunduğu için kalemin dokunuşu bağlantıyı AÇMAZ, nokta koyar. Bağlantı parmakla dokununca
// (parmak "Sayfa çevirir" ayarındayken) ya da Okuma modunda kalemle/parmakla/fareyle dokununca açılır.
// Avuç koruması: kalem basılıyken ya da kalkalı kısa süre olmuşken parmak dokunuşu açmaz (editör izin'i).

export const DOKUNUS_SURE = 450;   // ms: bundan uzun basış dokunuş sayılmaz
export const DOKUNUS_YOL = 10;     // ekran pikseli: bundan çok kayan parmak kaydırıyor demektir

// ---------- saf işlevler (testli) ----------

/** Noktayı içeren bağlantı; iç içe bağlantılarda en küçüğü (en özel olanı). pay: kenar toleransı. */
export function baglantiBul(baglar, x, y, pay = 0) {
  let en = null;
  for (const b of baglar || []) {
    if (x < b.x - pay || x > b.x + b.w + pay || y < b.y - pay || y > b.y + b.h + pay) continue;
    if (!en || b.w * b.h < en.w * en.h) en = b;
  }
  return en;
}

/**
 * PDF sayfa sırası → defterdeki sayfa kimliği. Aynı PDF dosyasından (asset) gelen sayfalar aranır;
 * PDF iki kez eklendiyse şimdiki sayfaya en yakın olanı. Sayfa silinmişse null.
 */
export function hedefSayfa(sayfalar, asset, pdfIndex, simdikiIndex = 0) {
  let en = null, enUzak = Infinity;
  sayfalar.forEach((p, i) => {
    if (!p.pdf || p.pdf.asset !== asset || p.pdf.index !== pdfIndex) return;
    const d = Math.abs(i - simdikiIndex);
    if (d < enUzak) { en = p.id; enUzak = d; }
  });
  return en;
}

/** PDF adlı eylemi (NextPage / PrevPage / FirstPage / LastPage) → defterdeki sayfa sırası; bilinmiyorsa null. */
export function eylemSirasi(eylem, simdikiIndex, sayfaSayisi) {
  const i = eylem === "NextPage" ? simdikiIndex + 1 : eylem === "PrevPage" ? simdikiIndex - 1
    : eylem === "FirstPage" ? 0 : eylem === "LastPage" ? sayfaSayisi - 1 : null;
  return i != null && i >= 0 && i < sayfaSayisi ? i : null;
}

/**
 * Seçilen metin parçalarını satırlara toplar. parca: { x0, x1, y, h, taban } (sayfa koordinatı; y yazının
 * üstü, taban yazının taban çizgisi). Aynı taban çizgisinde ve arası boşluk kadar olan parçalar tek satır.
 */
export function satirlaraBirlestir(parcalar) {
  const sirali = [...parcalar].filter((p) => p.x1 - p.x0 > 0.5 && p.h > 0).sort((a, b) => a.taban - b.taban || a.x0 - b.x0);
  const satirlar = [];
  for (const p of sirali) {
    const son = satirlar[satirlar.length - 1];
    if (son && Math.abs(son.taban - p.taban) < Math.max(1.5, Math.min(son.h, p.h) * 0.35) && p.x0 - son.x1 < Math.max(son.h, p.h) * 1.6) {
      son.x0 = Math.min(son.x0, p.x0);
      son.x1 = Math.max(son.x1, p.x1);
      son.y = Math.min(son.y, p.y);
      son.h = Math.max(son.h, p.h);
    } else {
      satirlar.push({ ...p });
    }
  }
  return satirlar;
}

/** "#RRGGBB" rengi siyaha doğru koyulaştırır (sarı altı çizgisi beyaz kâğıtta okunmuyordu). */
export function koyulastir(hex, oran = 0.3) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim());
  if (!m) return "#1C1C1E";
  const n = parseInt(m[1], 16);
  const k = (v) => Math.round(v * (1 - oran)).toString(16).padStart(2, "0");
  return ("#" + k((n >> 16) & 255) + k((n >> 8) & 255) + k(n & 255)).toUpperCase();
}

const yuvarla = (v) => Math.round(v * 10) / 10;

/**
 * Satırlara oturan işaret çizgileri (ink.js çizgi biçiminde). tur: "vurgu" | "alti" | "ustu".
 * Fosforlu bant yazının kutusunu kaplar (ink.js fosforluyu width × 2.4 kalınlıkta çiziyor); alt ve üst
 * çizgi kalem çizgisi, taban çizgisine / x yüksekliğinin ortasına oturur.
 */
export function isaretCizgileri(satirlar, tur, renk, uid) {
  return satirlar.map((s) => {
    const nokta = (x, y) => [yuvarla(x), yuvarla(y), 0.5];
    if (tur === "vurgu") {
      const yc = s.y + s.h / 2;
      return { id: uid(), tool: "highlighter", color: renk, width: yuvarla(Math.max(1, s.h * 1.02 / 2.4)), pressure: false, points: [nokta(s.x0, yc), nokta(s.x1, yc)] };
    }
    const kalinlik = Math.max(1, Math.min(3, s.h * 0.075));
    const y = tur === "alti" ? s.taban + Math.max(1, s.h * 0.1) : s.taban - s.h * 0.27;
    return { id: uid(), tool: "pen", color: koyulastir(renk), width: yuvarla(kalinlik), pressure: false, points: [nokta(s.x0, y), nokta(s.x1, y)] };
  });
}

/**
 * Form alanının değeri sayfada sıradan bir yazı nesnesi olarak durur (dışa aktarma, önizleme, koyu sayfa,
 * Geri Al kendiliğinden çalışır). Yazı nesnesinin iç boşluğu 6/8 px (app.css .text-content): kutu ona göre büyür.
 */
export function formYaziKutusu(alan, cokSatir = false) {
  const boy = cokSatir ? Math.max(9, Math.min(16, alan.h * 0.3)) : Math.max(8, Math.min(18, alan.h * 0.7));
  const yuk = cokSatir ? alan.h + 12 : boy * 1.25 + 12;
  const y = cokSatir ? alan.y - 6 : alan.y + alan.h / 2 - yuk / 2;
  // Yazı alanın sol kenarından 4 birim içeride başlasın (iç boşluk 8): çerçeveye yapışmasın.
  return { size: yuvarla(boy), rect: { x: yuvarla(alan.x - 4), y: yuvarla(y), w: yuvarla(alan.w + 8), h: yuvarla(yuk) } };
}

/** Onay kutusu / radyo düğmesinin işareti: alanın ortasında "✓" (radyoda "●"). */
export function formIsaretKutusu(alan) {
  const boy = Math.max(8, Math.min(alan.w, alan.h) * 0.9);
  const yuk = boy * 1.25 + 12;
  return { size: yuvarla(boy), rect: { x: yuvarla(alan.x + alan.w / 2 - boy * 0.45 - 8), y: yuvarla(alan.y + alan.h / 2 - yuk / 2), w: yuvarla(boy + 16), h: yuvarla(yuk) } };
}

/**
 * Form alanının sayfadaki kimliği (yazı nesnesinin formAlani'si). Radyo düğmeleri adıyla gruplanır
 * (gruptan yalnız biri seçili); öteki alanlar ad + PDF açıklama kimliğiyle ayrılır: aynı sayfada aynı
 * adlı iki metin alanı birbirinin değerini silmesin. nid PDF'in kendi kimliği ("12R"): kenar boşluğu
 * ya da ölçek değişince de aynı kalır.
 */
export function formAlanKimligi(alan) {
  if (alan.radyo || !alan.nid) return alan.ad;
  return alan.ad + "#" + alan.nid;
}

/**
 * PDF'te önceden doldurulmuş alanın başlangıç metni ("" = boş). Onay kutusu "✓", seçili radyo "●";
 * seçim listesinde dışa değer görünen ada çevrilir. Arka plan form alanları olmadan çizildiği için
 * bu değerler sayfaya yazı nesnesi olarak bir kez aktarılır.
 */
export function formIlkMetni(alan) {
  const d = alan.deger;
  if (alan.tur === "kutu") {
    const v = d == null ? "" : String(d);
    if (!v || v === "Off") return "";
    if (alan.radyo) return alan.disa && v === String(alan.disa) ? "●" : "";
    return !alan.disa || v === String(alan.disa) ? "✓" : "";
  }
  const goster = (v) => {
    const i = (alan.secenekDegerleri || []).indexOf(String(v));
    return i >= 0 && alan.secenekler && alan.secenekler[i] != null ? String(alan.secenekler[i]) : String(v);
  };
  if (Array.isArray(d)) return d.filter((v) => v != null && String(v) !== "").map(goster).join(", ");
  return d == null ? "" : (alan.tur === "metin" ? String(d) : goster(d)).replace(/\s+$/, "");
}

// ---------- PDF metin katmanı ----------

/** Seçilebilir metin katmanı: her span'a PDF parçası (konum, taban çizgisi) bağlanır. */
export function metinKatmaniKur(textLayer, items, h, olcek) {
  for (const item of items) {
    const span = h("span", { style: { left: item.x + "px", top: item.y + "px", fontSize: item.h + "px" } }, item.str + (item.eol ? "\n" : ""));
    span._oge = item;
    textLayer.append(span);
    requestAnimationFrame(() => { const w = span.getBoundingClientRect().width / (olcek() || 1); if (w > 0 && item.w > 0) span.style.transform = `scaleX(${item.w / w})`; });
  }
}

/**
 * Seçimin (Range) PDF metin katmanındaki parçaları, sayfa yığınına göre: [{ stack, parcalar }].
 * x uçları seçilen karakterlerin ekrandaki yerinden, y ve taban çizgisi PDF parçasından gelir
 * (ekrandaki satır kutusu yazı tipine göre değişiyor; PDF'in kendi ölçüsü satıra oturuyor).
 */
export function secimParcalari(range) {
  if (!range || range.collapsed) return [];
  const kok = range.commonAncestorContainer.nodeType === 1 ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement;
  if (!kok) return [];
  const adaylar = kok.matches && kok.matches(".layer-text span") ? [kok] : [...kok.querySelectorAll(".layer-text span")];
  const yiginlar = new Map();
  for (const span of adaylar) {
    const it = span._oge;
    const dugum = span.firstChild;
    if (!it || !dugum || dugum.nodeType !== 3 || !range.intersectsNode(dugum)) continue;
    const metin = dugum.nodeValue;
    let bas = range.startContainer === dugum ? range.startOffset : 0;
    let son = range.endContainer === dugum ? range.endOffset : metin.length;
    while (bas < son && /\s/.test(metin[bas])) bas++;
    while (son > bas && /\s/.test(metin[son - 1])) son--;
    if (son <= bas) continue;
    const stack = span.closest(".page-stack");
    if (!stack) continue;
    const alt = document.createRange();
    alt.setStart(dugum, bas);
    alt.setEnd(dugum, son);
    const r = alt.getBoundingClientRect();
    const sr = stack.getBoundingClientRect();
    // Yığının kendi genişliği sayfa genişliği (style.width); ekrandaki genişliğe oranı yakınlaştırmayı çözer.
    const k = (parseFloat(stack.style.width) || sr.width) / (sr.width || 1);
    if (!r.width) continue;
    if (!yiginlar.has(stack)) yiginlar.set(stack, []);
    yiginlar.get(stack).push({ x0: (r.left - sr.left) * k, x1: (r.right - sr.left) * k, y: it.y, h: it.h, taban: it.y + it.h * 0.8 });
  }
  return [...yiginlar].map(([stack, parcalar]) => ({ stack, parcalar }));
}

/** Metin seçme kipinden çıkınca kapsayıcının (editör sahnesi) PDF metnindeki seçim bırakılır. */
export function metinSeciminiBirak(kapsayici) {
  const sel = typeof window !== "undefined" ? window.getSelection() : null;
  if (!sel || !sel.rangeCount || sel.isCollapsed) return;
  const n = sel.anchorNode;
  const el = n && (n.nodeType === 1 ? n : n.parentElement);
  if (el && el.closest(".layer-text") && kapsayici.contains(el)) sel.removeAllRanges();
}

// ---------- seçimden işaretleme çubuğu (4.1) ----------

function renkOku(renkler) {
  try { const r = localStorage.getItem("notdefteri.pdfIsaretRengi"); if (r && renkler.some(([, c]) => c === r)) return r; } catch (_) { /* özel kip */ }
  return renkler[0][1];
}

/**
 * PDF metni seçilince ekranın altında küçük cam çubuk: renk + Vurgula / Altını Çiz / Üstünü Çiz.
 * ctx: { h, toast, renkler, aktif(), kapsar(el), altSinir() → çubuğun inebileceği en alt y,
 *        uygula(tur, renk, range) → eklenen çizgi sayısı }
 * Temizleme işlevi döner.
 */
export function isaretCubuguBagla(ctx) {
  const { h } = ctx;
  let renk = renkOku(ctx.renkler);
  let sonAralik = null;
  let zaman = 0;
  const bar = h("div", { class: "pdf-isaret-bar", role: "toolbar", "aria-label": "Seçili metni işaretle", hidden: true });
  const renkler = h("div", { class: "pdf-isaret-renkler" });
  const renkleriCiz = () => (bar.style.setProperty("--isaret", renk), renkler.replaceChildren(...ctx.renkler.map(([ad, c]) => {
    const b = h("button", { type: "button", class: "pdf-isaret-renk" + (c === renk ? " secili" : ""), "aria-label": ad, "aria-pressed": String(c === renk), style: { "--renk": c } });
    b.addEventListener("click", () => { renk = c; try { localStorage.setItem("notdefteri.pdfIsaretRengi", c); } catch (_) { /* özel kip */ } renkleriCiz(); });
    return b;
  })));
  const eylem = (tur, ad, ikon) => {
    const b = h("button", { type: "button", class: "pdf-isaret-eylem", "data-tur": tur, "aria-label": ad }, ikon, h("span", {}, ad));
    b.addEventListener("click", () => {
      const aralik = sonAralik;
      if (!aralik) { ctx.toast("Önce metni seç"); return; }
      const sayi = ctx.uygula(tur, renk, aralik);
      if (!sayi) { ctx.toast("Seçimde işaretlenecek metin yok"); return; }
      const sel = window.getSelection();
      if (sel) sel.removeAllRanges();
      gizle();
      ctx.toast((tur === "vurgu" ? "Vurgulandı" : tur === "alti" ? "Altı çizildi" : "Üstü çizildi") + " · geri almak için ⟲");
    });
    return b;
  };
  // Örnek harf: düğmenin kendisi ne yaptığını gösteriyor (vurgulu / altı çizili / üstü çizili "A").
  const ornek = (cls) => h("span", { class: "pdf-isaret-ornek " + cls, "aria-hidden": "true" }, "A");
  renkleriCiz();
  bar.append(renkler, h("span", { class: "pdf-isaret-ayrac", "aria-hidden": "true" }),
    eylem("vurgu", "Vurgula", ornek("vurgu")), eylem("alti", "Altını Çiz", ornek("alti")), eylem("ustu", "Üstünü Çiz", ornek("ustu")));
  // Düğmeye basmak seçimi bozmasın (iOS dokunuşta seçimi kaldırabiliyor): aralık zaten saklı.
  bar.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); });
  bar.addEventListener("mousedown", (e) => e.preventDefault());
  document.body.append(bar);

  function gizle() { bar.hidden = true; sonAralik = null; }
  function yerlestir() {
    if (!sonAralik) return;
    const r = sonAralik.getBoundingClientRect();
    if (!r.width && !r.height) { gizle(); return; }
    bar.hidden = false;
    const gw = bar.offsetWidth || 360, gh = bar.offsetHeight || 48;
    const ekranH = window.innerHeight, ekranW = window.innerWidth;
    // Çubuk ekranın altında, kalem kutusunun üstünde durur: seçimin hemen altına konunca sonraki satırı
    // örtüyordu, üstüne konunca iOS'un kendi Kopyala/Ara balonuyla çakışıyordu. Seçim oraya kadar
    // iniyorsa seçimin üstüne çıkar.
    const tezgah = ctx.altSinir ? ctx.altSinir() : ekranH;
    let top = Math.min(ekranH, tezgah) - gh - 12;
    if (r.bottom > top - 8) top = Math.max(12, r.top - gh - 14);
    const left = Math.min(Math.max(12, ekranW / 2 - gw / 2), Math.max(12, ekranW - gw - 12));
    bar.style.top = top + "px";
    bar.style.left = left + "px";
  }
  const degisti = () => {
    clearTimeout(zaman);
    zaman = setTimeout(() => {
      if (!ctx.aktif()) { gizle(); return; }
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount || sel.isCollapsed) { gizle(); return; }
      const aralik = sel.getRangeAt(0);
      const dugum = aralik.commonAncestorContainer;
      const el = dugum.nodeType === 1 ? dugum : dugum.parentElement;
      // Yan yana iki editörde her biri yalnız kendi sayfalarındaki seçime çubuk açar.
      if (!el || !el.closest(".layer-text") || (ctx.kapsar && !ctx.kapsar(el))) { gizle(); return; }
      sonAralik = aralik.cloneRange();
      yerlestir();
    }, 180);
  };
  document.addEventListener("selectionchange", degisti);
  const kaydirinca = () => { if (!bar.hidden) yerlestir(); };
  window.addEventListener("resize", kaydirinca);
  document.addEventListener("scroll", kaydirinca, true);
  return {
    gizle,
    kaldir: () => {
      clearTimeout(zaman);
      document.removeEventListener("selectionchange", degisti);
      window.removeEventListener("resize", kaydirinca);
      document.removeEventListener("scroll", kaydirinca, true);
      bar.remove();
    }
  };
}

// ---------- PDF içi bağlantılar (4.2 / 11.4) ----------

// Parmakla dokununca bağlantı hemen açılmaz: çift dokunuş (yakınlaştırma) ikinci dokunuşla gelir, ilk
// dokunuş sayfayı değiştirirse yakınlaştırma yanlış sayfada olur. Açma ertelenir; arada yeni bir dokunuş
// gelirse iptal edilir ve o ikinci dokunuş da bağlantı açmaz. Bütün yığınlar için tek bekleyen açma.
let bekleyenAcma = null;          // { zaman, dinleyici }
let ciftDokunusOlayi = null;      // bekleyen açmayı iptal eden (çift dokunuşun ikinci) pointerdown
function bekleyenAcmayiBirak() {
  if (!bekleyenAcma) return;
  clearTimeout(bekleyenAcma.zaman);
  window.removeEventListener("pointerdown", bekleyenAcma.dinleyici, true);
  bekleyenAcma = null;
}

/**
 * Sayfa yığınına PDF bağlantılarını bağlar. Bağlantı DOM'da düğme değil: yazma alanını kapatmasın diye
 * dokunuş yığının yakalama aşamasında ölçülüyor (yerinde, kısa basış = dokunuş).
 * ctx: { notlar() → Promise<{ baglar }>, izin(e) (inişte, kalkışta ve ertelenen açmada sorulur),
 *        noktasi(e) → {x,y}, git(bag), ipucu(), yol() → iptal eşiği (ekran px; varsayılan DOKUNUS_YOL),
 *        ertele(e) → inişten sonra açmanın en erken ms'si (0: hemen) }
 */
export function pdfBaglantilariniBagla(stack, ctx) {
  let baglar = [];
  ctx.notlar().then((n) => {
    baglar = (n && n.baglar) || [];
    stack._pdfBaglar = baglar;
    if (baglar.length && ctx.ipucu) ctx.ipucu();
  }).catch(() => {});
  stack.addEventListener("pointerdown", (e) => {
    if (!baglar.length || (e.pointerType === "mouse" && e.button !== 0)) return;
    const yol = (ctx.yol && ctx.yol()) || DOKUNUS_YOL;
    // Başka bir parmak zaten basılıyken inen parmak (avuç, iki parmak) ya da çift dokunuşun ikincisi açmaz.
    const iz = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(),
      iptal: e.isPrimary === false || ciftDokunusOlayi === e || !ctx.izin(e) };
    if (iz.iptal) return;
    let bitti = false;
    const birak = () => {
      bitti = true;
      window.removeEventListener("pointermove", hareket, true);
      window.removeEventListener("pointerup", kalkti, true);
      window.removeEventListener("pointercancel", iptal, true);
      window.removeEventListener("pointerdown", ikinci, true);
    };
    const hareket = (ev) => { if (ev.pointerId === iz.id && Math.hypot(ev.clientX - iz.x, ev.clientY - iz.y) > yol) iz.iptal = true; };
    const ikinci = (ev) => { if (ev.pointerId !== iz.id) iz.iptal = true; };   // iki parmak: yakınlaştırma
    const iptal = (ev) => { if (ev.pointerId === iz.id) birak(); };
    const kalkti = (ev) => {
      if (ev.pointerId !== iz.id) return;
      birak();
      if (iz.iptal || performance.now() - iz.t > DOKUNUS_SURE) return;
      if (Math.hypot(ev.clientX - iz.x, ev.clientY - iz.y) > yol) return;
      if (!ctx.izin(e)) return;
      const t = e.target;
      if (t && t.closest && t.closest("button, a, input, textarea, select, [contenteditable='true'], .sel-bar, .placed.selected, .pdf-form-alan")) return;
      const p = ctx.noktasi(ev);
      const b = baglantiBul(baglar, p.x, p.y, 3);
      if (!b) return;
      flas(stack, b);
      const bekle = ctx.ertele ? Math.max(0, ctx.ertele(e) - (performance.now() - iz.t)) : 0;
      bekleyenAcmayiBirak();
      if (!bekle) { ctx.git(b); return; }
      const dinleyici = (ev2) => { ciftDokunusOlayi = ev2; bekleyenAcmayiBirak(); };
      bekleyenAcma = {
        dinleyici,
        zaman: setTimeout(() => { bekleyenAcmayiBirak(); if (stack.isConnected && ctx.izin(e)) ctx.git(b); }, bekle)
      };
      window.addEventListener("pointerdown", dinleyici, true);
    };
    // Bir sonraki dokunuşun izi açık kalmasın. Bu iniş olayının kendisi yakalanmasın diye bir tur sonra
    // ekleniyor; dokunuş o tura kadar bittiyse (birak çağrıldıysa) hiç eklenmez.
    setTimeout(() => { if (!bitti) window.addEventListener("pointerdown", ikinci, true); }, 0);
    window.addEventListener("pointermove", hareket, true);
    window.addEventListener("pointerup", kalkti, true);
    window.addEventListener("pointercancel", iptal, true);
  }, true);
}

/** Dokunulan bağlantı kısa bir an mavi yanar (sayfa değişmeden önce neye dokunduğu görünsün). */
function flas(stack, b) {
  const katman = stack._linkLayer || stack;
  const el = document.createElement("div");
  el.className = "pdf-bag-flas";
  el.style.cssText = `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px`;
  katman.append(el);
  setTimeout(() => el.remove(), 450);
}

// ---------- form alanları (4.9) ----------

/**
 * Form doldurma kipinde alanların üstüne dokunulabilir çerçeveler. Değerler yazı nesnesi olarak
 * saklandığı için burada yalnız "hangi alan" seçiliyor; nesneyi editör (ctx.doldur) kuruyor.
 * ctx: { h, alanlar, doldur(alan), dolu(alan) → bool, yol() → hareket eşiği (ekran px) }
 *
 * İniş yayılmaya bırakılır: alanın üstünden başlayan parmak sayfayı kaydırabilsin / çevirebilsin.
 * Alan yalnız yerinde dokunup kalkınca doldurulur; arada eşikten çok kayan parmak kaydırıyordur.
 * data-cift-yok: art arda iki onay kutusuna dokunmak çift dokunuş (yakınlaştırma) sayılmasın.
 */
export function formKatmaniKur(katman, ctx) {
  const { h } = ctx;
  katman.replaceChildren(...ctx.alanlar.map((alan) => {
    const el = h("button", { type: "button", class: "pdf-form-alan " + alan.tur + (ctx.dolu(alan) ? " dolu" : "") + (alan.salt ? " salt" : ""),
      "aria-label": (alan.tur === "kutu" ? "Onay kutusu: " : "Form alanı: ") + alan.ad, "data-cift-yok": "",
      style: { left: alan.x + "px", top: alan.y + "px", width: alan.w + "px", height: alan.h + "px" } });
    let bas = null;
    const hareket = (ev) => {
      if (bas && ev.pointerId === bas.id && Math.hypot(ev.clientX - bas.x, ev.clientY - bas.y) > ((ctx.yol && ctx.yol()) || DOKUNUS_YOL)) bas.kaydi = true;
    };
    const birak = () => {
      window.removeEventListener("pointermove", hareket, true);
      window.removeEventListener("pointerup", kalkti, true);
      window.removeEventListener("pointercancel", iptal, true);
    };
    const kalkti = (ev) => { if (bas && ev.pointerId === bas.id) birak(); };
    const iptal = (ev) => { if (bas && ev.pointerId === bas.id) { bas.kaydi = true; birak(); } };
    el.addEventListener("pointerdown", (e) => {
      birak();
      bas = { id: e.pointerId, x: e.clientX, y: e.clientY, kaydi: false };
      window.addEventListener("pointermove", hareket, true);
      window.addEventListener("pointerup", kalkti, true);
      window.addEventListener("pointercancel", iptal, true);
    });
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      // Klavyeyle (Enter / boşluk) basılan düğmede iniş yok (detail 0): o da doldurur.
      const kaydi = e.detail !== 0 && (!bas || bas.kaydi);
      bas = null;
      birak();
      if (!kaydi && !alan.salt) ctx.doldur(alan);
    });
    return el;
  }));
}
