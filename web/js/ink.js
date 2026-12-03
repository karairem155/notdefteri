// Çizim motoru. PencilKit yerine: Pointer Events + canvas.
// - Kalınlık varsayılan olarak sabittir; "Basınca duyarlı kalınlık" ayarı açılırsa Apple Pencil basıncı yansır.
// - Noktalar hafifçe yumuşatılır, çizgi tek parça eğri olarak çizilir: titreme ve üst üste binme olmaz.
// - Parmak: ayara göre sayfa çevirir, çizer ya da siler. Kalem her zaman çizer.
// - Silgi: "çizgi" kipinde dokunulan çizgi bütünüyle, "normal" kipinde yalnız dokunulan parça silinir.
// - Kement: seçilen çizgiler taşınır, büyütülür, döndürülür, kopyalanır, silinir.
// - Cetvel: cetvel açıkken kenarına yakın başlayan çizgi cetvele yapışır.
// - Şekil düzeltme: çizgiyi bitirmeden parmağı/kalemi kısa süre sabit tutunca çizgi/daire/dikdörtgen olur.
// - PDF metni: fosforlu ya da altı çizme, PDF'teki satıra hizalanır (options.textLines).
// - Geri al / ileri al sayfa başına tutulur.
import { uid, store } from "./store.js";
import { yaziyiCozumle, yaziDonusumleri, noktalariDonustur, dizGenislikAraligi } from "./duzenle.js";
// Stabilizatör (Temel, Yumuşak, İpek, Akıcı): hıza uyarlanan süzgeç, zaman damgasına bağlı.
// Sabit τ'lu üstel süzgeç küçük harfleri içeriden kesip küçültüyordu; ayrıntı yumusatma.js'te.
import { kalemSuzgeci } from "./yumusatma.js";

const HISTORY_LIMIT = 60;
const MIN_STEP = 1.2;        // bu kadar ilerlemeyen nokta atlanır (sayfa px, 1x görünümde)
const DUZ_YATAY_EGIM = Math.tan(6 * Math.PI / 180);   // düz vurgu bu eğimden azsa tam yatay
const PIXEL_BUDGET = 14e6;   // bir sayfa tuvali için en çok piksel (bellek sınırı)
const MAX_SIDE = 4000;       // iOS'ta bir tuvalin kenarı 4096'yı aşamaz; aşarsa tuval boş kalır
const HOLD_MS = 600;         // şekil düzeltme için sabit tutma süresi
const HOLD_TOLERANCE = 10;   // kalem ucu ekranda bu kadar pikselden az kıpırdıyorsa "duruyor" sayılır
// Lazer işaretçi: iz kalem kalkınca LAZER_BEKLE ms durur, LAZER_SOLMA ms'de tamamen kaybolur.
// Ayrı bir üst tuvale çizilir; sayfaya, geri al yığınına ve kayda hiç girmez.
const LAZER_BEKLE = 600;
const LAZER_SOLMA = 1050;
// Daireyle seç: halka kapatılıp kalem kalkınca "Seç" düğmesi bu kadar ms görünür.
const HALKA_SURE = 2600;
// "Seç"e inen dokunuş ekranda bu kadar pikselden fazla kayarsa seçim değil çizgi sayılır.
const HALKA_DOKUNUS = 8;
const HALKA_UCLARI = new Set(["pen", "fineliner", "dolma", "firca", "pencil", "kaligrafi", "sim"]);
// Kesik/noktalı çizgi seçeneği olan uçlar (şekil aracı "pen" olarak çizer).
export const CIZGILI_UCLAR = new Set(["pen", "fineliner", "dolma", "pencil", "highlighter"]);
// Havadaki Apple Pencil'ın uç önizlemesi (hover) bu araçlarda gösterilir; bu kadar ms hareketsiz kalırsa söner.
const HOVER_UCLARI = new Set(["pen", "fineliner", "dolma", "firca", "pencil", "kaligrafi", "sulu", "sim", "yagli", "highlighter", "desen", "shape", "eraser"]);
const HOVER_SURE = 2500;

/** Kullanıcı ayarları (testlerde store boş olabilir). */
function ayarlar() {
  return (store && store.settings) || {};
}

// ---- kement süzgeci (seçimi türe göre süz) ----
// Kement yalnız işaretli türleri seçer. "nesne" editörde: kementteki fotoğraf/çıkartma/yazı kutusu (Grupla).
export const KEMENT_TURLERI = [["murekkep", "Mürekkep"], ["fosforlu", "Fosforlu"], ["sekil", "Şekil"], ["nesne", "Nesne"]];
/** Ayar yoksa (ya da eksikse) her tür seçilir. */
export function kementSuzgeci(ayar) {
  const a = ayar || {};
  return { murekkep: a.murekkep !== false, fosforlu: a.fosforlu !== false, sekil: a.sekil !== false, nesne: a.nesne !== false };
}
/** Çizginin kement türü: fosforlu (kendi katmanında), şekil (şekil aracı / basılı tutunca düzelen) ya da mürekkep. */
export function secimTuru(stroke) {
  if (stroke.tool === "highlighter") return "fosforlu";
  return stroke.sekil ? "sekil" : "murekkep";
}

export class InkCanvas {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} page - store'daki sayfa nesnesi (strokes dizisi yerinde değişir)
   * @param {object} options - { getTool, fingerAction, pressureWidth, eraser, shapeRecognition, ruler, textLines, onChange, toPageCoords, neighborFor, onSelection }
   */
  constructor(canvas, page, options) {
    this.canvas = canvas;
    this.page = page;
    this.options = options;
    this.ctx = canvas.getContext("2d");
    // Fosforlu ayrı tuvalde (varsa): mürekkep tuvalinin altında, CSS ile çarpma (multiply) karışımlı.
    // Böylece altındaki PDF yazısı ve nesneler (yazı kutusu) koyuluğunu korur, renk yalnız zemine geçer.
    this.vurgu = options.vurguTuvali || null;
    this.vctx = this.vurgu ? this.vurgu.getContext("2d") : null;
    // Geri al / ileri al yığınları dışarıdan verilebilir (options.gecmis): editör sahneyi her yeniden
    // kurduğunda (sayfa çevirme, yazı kutusu, nesne düzenleme) tuval yeniden yaratılıyor; yığın
    // tuvalin içinde dururken geçmiş her seferinde sıfırlanıyordu ("2 kez basınca geri gitmiyor").
    this.gecmis = options.gecmis || { undo: [], redo: [] };
    this.live = null;
    this.activePointer = null;
    this.selection = null;       // { ids: Set }
    this.lasso = null;           // canlı kement noktaları
    this.setup();
    this.redraw();
    this.bind();
  }

  setup() {
    // İlk ekran ölçeği verilebilir (options.ilkOlcek): dikey kaydırmada sayfa kaydırırken kuruluyor,
    // 1x kurup hemen setResolution'la büyütmek tuvali iki kez ayırıp iki kez çiziyordu.
    const ilk = this.options.ilkOlcek ? Number(this.options.ilkOlcek()) : 1;
    this.viewScale = ilk > 0 ? Math.max(0.2, ilk) : 1;
    if (this.viewScale !== 1) this.minStep = Math.max(0.15, Math.min(MIN_STEP, 1 / this.viewScale));
    this.applyCanvasSize();
  }

  /**
   * Tuvali ekrandaki gerçek boyutuna kurar ve üstteki büyütmeyi kendi üzerinde iptal eder.
   * Böylece tarayıcı tuvali büyütülmüş katmandan yeniden örneklemez; çizgi ekran pikseli kadar nettir.
   */
  applyCanvasSize() {
    const { w, h } = this.page.size;
    const view = Math.max(0.2, this.viewScale || 1);
    const dprRaw = window.devicePixelRatio || 1;
    const cssW = w * view;
    const cssH = h * view;
    // Aynı anda birden çok tam tuval (dört sayfa) varsa bütçe bölünür (options.butceBolen): yakınlaşınca
    // dört tuval 4 × 14 MP olup iPad'in tuval belleğini aşmasın.
    const bolen = Math.max(1, (this.options.butceBolen && this.options.butceBolen()) || 1);
    const budget = Math.sqrt(PIXEL_BUDGET / bolen / Math.max(1, cssW * cssH));
    const side = Math.min(MAX_SIDE / cssW, MAX_SIDE / cssH);
    const dpr = Math.max(0.5, Math.min(dprRaw, budget, side));
    const width = Math.round(cssW * dpr);
    const height = Math.round(cssH * dpr);
    // Yerleşim her zaman güncellenir; tuval yalnızca boyutu değiştiyse yeniden çizilir.
    this.canvas.style.width = cssW + "px";
    this.canvas.style.height = cssH + "px";
    this.canvas.style.transformOrigin = "top left";
    this.canvas.style.transform = Math.abs(view - 1) < 0.001 ? "none" : `scale(${1 / view})`;
    this.dpr = view * dpr;      // sayfa biriminden tuval pikseline ölçek
    if (this.vurgu) {
      const v = this.vurgu.style;
      v.width = this.canvas.style.width; v.height = this.canvas.style.height;
      v.transformOrigin = "top left"; v.transform = this.canvas.style.transform;
      // Boyut yalnız sayfada fosforlu varken verilir (vurguBoyutu): ikinci tam boy tuval iPad'de onlarca MB.
      this.vurguHedef = [width, height];
      this.vurguBoyutu();
    }
    if (this.canvas.width === width && this.canvas.height === height) return false;
    this.canvas.width = width;
    this.canvas.height = height;
    return true;
  }

  bind() {
    const c = this.canvas;
    c.style.touchAction = "none";
    // Dokunuş (kalem kâğıda değdi ya da parmak) uç önizlemesini hemen kaldırır.
    c.addEventListener("pointerdown", (e) => { this.hoverGizle(); this.onDown(e); });
    c.addEventListener("pointermove", (e) => this.onMove(e));
    c.addEventListener("pointerup", (e) => this.onUp(e));
    c.addEventListener("pointercancel", (e) => this.onUp(e));
    // Yakalama pointerup'sız kaybolursa (iOS, sistem jesti) kalem takılı kalmasın: çizgi bitirilir.
    // Bitiş noktası son gerçek olaydan alınır (bu olayın konumu güvenilir değil).
    c.addEventListener("lostpointercapture", (e) => {
      if (e.pointerId !== this.activePointer) return;
      this.onUp(this.sonHareket && this.sonHareket.pointerId === e.pointerId ? this.sonHareket : e);
    });
    c.addEventListener("pointerleave", (e) => {
      this.hoverGizle();
      if (this.live) this.onUp(e);
      // Fareyle / Pencil'ın havada gezinmesiyle gösterilen lazer noktası tuvalden çıkınca söner.
      if (this.lazerUc && this.lazerUc.havada) { this.lazerUc.bitis = performance.now(); this.lazerCiz(); }
    });
  }

  fingerAction() {
    return this.options.fingerAction ? this.options.fingerAction() : "navigate";
  }

  accepts(e) {
    if (e.pointerType === "touch" && this.fingerAction() === "navigate") return false;
    if (e.pointerType === "mouse" && e.buttons !== 1) return false;
    return true;
  }

  /** Bu dokunuş için etkin araç: parmak silgi ayarındaysa parmak siler, kalem çizer. */
  toolFor(e) {
    const tool = this.options.getTool();
    if (e.pointerType === "touch" && this.fingerAction() === "erase" && tool.tool !== "lasso" && tool.tool !== "lazer") return { ...tool, tool: "eraser" };
    return tool;
  }

  /**
   * Sayfa noktası [x, y, basınç] ya da kurşun kalem eğimle gölgelerken [x, y, basınç, eğim].
   * Eğim: kalemin kâğıtla açısı (radyan; π/2 dik, 0 yatık). Yalnız Apple Pencil'da ve
   * yalnız onDown'da egimKaydet açıldıysa yazılır; fare ve parmakta hiç yoktur.
   */
  rawPoint(e) {
    const p = this.options.toPageCoords(e);
    const pressure = e.pointerType === "pen" ? Math.max(0.05, e.pressure || 0.5) : 0.5;
    if (this.egimKaydet && e.pointerType === "pen") {
      const a = egimAcisi(e);
      if (a != null) return [p.x, p.y, pressure, a];
    }
    return [p.x, p.y, pressure];
  }

  onDown(e) {
    if (!this.accepts(e) || this.activePointer !== null) return;
    const tool = this.toolFor(e);
    if (!tool || tool.tool === "frosted") return;
    // Yeni dokunuş "Seç" önerisini kapatır: yazmaya devam eden kullanıcının önünde durmasın.
    if (this.halka) this.halkaKapat();
    // Daireyle yapılan seçim kalem aracındayken duruyor: seçimin dışına dokunmak yalnız seçimi bırakır.
    if (this.selection && this.halkaSecimi && tool.tool !== "lasso") {
      this.halkaSecimi = false;
      e.preventDefault();
      this.clearSelection();
      return;
    }
    this.activePointer = e.pointerId;
    this.sonOlay = performance.now();   // editör "yazıyor mu"yu buna bakarak zaman aşımına uğratır
    this.sonHareket = e;
    this.activeTool = tool.tool;
    try { this.canvas.setPointerCapture(e.pointerId); } catch (_) { /* sentetik olaylarda yakalama olmayabilir */ }
    e.preventDefault();
    this.egimKaydet = tool.tool === "pencil" && e.pointerType === "pen" && !!(this.options.kursunEgim && this.options.kursunEgim());
    const p = this.rawPoint(e);
    if (tool.tool === "lazer") { this.lazerBasla(p); return; }
    if (tool.tool === "eraser") {
      const prefs = this.options.eraser ? this.options.eraser() : {};
      if (prefs.mode === "area") { this.areaErase = [p[0], p[1]]; this.lasso = [[p[0], p[1]]]; this.redrawWithLive(); return; }
      this.eraseAt(p, true);
      return;
    }
    if (tool.tool === "shape") {
      this.shapeStart = [p[0], p[1]];
      this.shapeKind = tool.shape || "line";
      this.strokeStyle = { tool: "pen", color: tool.color, width: tool.width, pressure: false, alpha: tool.alpha == null ? 1 : tool.alpha };
      if (tool.cizgiTuru && tool.cizgiTuru !== "duz") this.strokeStyle.cizgiTuru = tool.cizgiTuru;
      this.rulerLine = null;
      this.textLine = null;
      this.liveTarget = this;
      this.startExternalLive(this.strokeStyle, round(p));
      // Hazır şekil: noktaları biz üretiyoruz, bitişte sadeleştirme dokunmasın.
      // Sadeleştirme kenarlardaki ara noktaları atıyor, kalan 4 köşeyi de çizim
      // yumuşatması yuvarlıyordu: dikdörtgen bırakınca şişip bozuluyordu.
      if (this.live) this.live.shape = true;
      return;
    }
    if (tool.tool === "lasso") {
      this.clearSelection();
      this.lasso = [[p[0], p[1]]];
      this.redrawWithLive();
      return;
    }
    const usePressure = this.options.pressureWidth ? this.options.pressureWidth() : false;
    this.strokeStyle = { tool: tool.tool, color: tool.color, width: tool.width, pressure: usePressure, alpha: tool.alpha == null ? 1 : tool.alpha };
    // Desen kalemi: seçilen desen çizgiye yazılmıyordu, her çizgi varsayılan kalple basılıyordu.
    if (tool.tool === "desen") this.strokeStyle.desen = tool.desen || "kalp";
    // Kaligrafi: uç açısı ve kontrast çizgiye yazılır; ayar sonradan değişince eski yazı değişmesin.
    if (tool.tool === "kaligrafi") { const k = kaligrafiAyari({}); this.strokeStyle.ucAci = k.aci; this.strokeStyle.kontrast = k.kontrast; }
    // Kesik / noktalı: yalnız destekleyen uçlarda (fırça ve desene geçince eski seçim taşınmasın).
    if (tool.cizgiTuru && tool.cizgiTuru !== "duz" && CIZGILI_UCLAR.has(tool.tool)) this.strokeStyle.cizgiTuru = tool.cizgiTuru;
    this.suzgec = kalemSuzgeci(this.options.smoothing ? this.options.smoothing() : 2, p[0], p[1], e.timeStamp || performance.now(), this.viewScale || 1);
    this.rulerLine = this.rulerFor(p);
    this.textLine = this.rulerLine ? null : this.textLineFor(p, tool);
    // Düz vurgu: fosforlu baştan sona tek düz çizgi (uçları düz, temiz dikdörtgen). Cetvel ve
    // PDF satırı zaten düzlüyor; onlar öncelikli.
    if (tool.tool === "highlighter" && !this.rulerLine && !this.textLine && this.options.fosforluDuz && this.options.fosforluDuz()) this.strokeStyle.duz = true;
    this.liveTarget = this;
    this.startExternalLive(this.strokeStyle, round(this.snap(p)));
    this.armHold([e.clientX, e.clientY]);
  }

  onMove(e) {
    if (e.pointerId !== this.activePointer) {
      // Lazer nokta kipinde fare ya da havada gezen Pencil (hover) da noktayı taşır.
      if (this.activePointer === null && e.pointerType !== "touch" && !e.buttons) {
        const t = this.options.getTool();
        // Havadaki Apple Pencil (hover, iPad Pro M2+): ucun nereye ineceğini, rengini ve boyunu gösteren halka.
        if (e.pointerType === "pen") this.hoverGoster(e, t);
        if (t && t.tool === "lazer" && this.lazerAyar().kip === "nokta") {
          const p = this.rawPoint(e);
          this.lazerUc = { x: p[0], y: p[1], bitis: null, havada: true };
          this.lazerCiz();
        } else if (this.lazerUc && this.lazerUc.havada && this.lazerUc.bitis == null) {
          this.lazerUc.bitis = performance.now();
          this.lazerCiz();
        }
      }
      return;
    }
    e.preventDefault();
    this.sonOlay = performance.now();
    this.sonHareket = e;
    if (this.activeTool === "lazer") {
      const coalesced = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      for (const ev of (coalesced && coalesced.length ? coalesced : [e])) this.lazerEkle(this.rawPoint(ev));
      return;
    }
    if (this.activeTool === "eraser") {
      if (this.areaErase) {
        const p = this.rawPoint(e);
        const [x0, y0] = this.areaErase;
        this.lasso = [[x0, y0], [p[0], y0], [p[0], p[1]], [x0, p[1]]];
        this.redrawWithLive();
        return;
      }
      this.eraseAt(this.rawPoint(e), false);
      return;
    }
    if (this.activeTool === "shape") {
      if (!this.live) return;
      const p = this.rawPoint(e);
      const snap = this.options.rulerSnap ? this.options.rulerSnap() !== false : true;
      this.live.points = shapePoints(this.shapeKind, this.shapeStart, [p[0], p[1]], snap);
      this.live.shape = true;
      this.redrawWithLive();
      return;
    }
    if (this.activeTool === "lasso") {
      const p = this.rawPoint(e);
      const last = this.lasso[this.lasso.length - 1];
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= 2) { this.lasso.push([p[0], p[1]]); this.redrawWithLive(); }
      return;
    }
    if (!this.liveTarget) return;
    // Birleştirilmiş olaylar boş dönerse (bazı tarayıcılar / sentetik olaylar) olayın kendisi kullanılır.
    const coalesced = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    const events = coalesced && coalesced.length ? coalesced : [e];
    const touched = new Set();
    for (const ev of events) {
      const raw = this.rawPoint(ev);
      // Stabilizatör (zamana göre): yavaşken titreme alınır, yazı hızında harf boyu korunur.
      const [fx, fy] = this.suzgec ? this.suzgec.ekle(raw[0], raw[1], ev.timeStamp || performance.now()) : raw;
      const snapped = this.snap(raw.length > 3 ? [fx, fy, raw[2], raw[3]] : [fx, fy, raw[2]]);
      const sx = snapped[0];
      const sy = snapped[1];
      // Çift sayfada çizgi ciltten öbür sayfaya geçer: orada yeni bir çizgi olarak devam eder.
      let target = this;
      let offset = 0;
      if (this.options.neighborFor && (sx < 0 || sx > this.page.size.w)) {
        const nb = this.options.neighborFor(sx < 0 ? -1 : 1);
        if (nb) { target = nb.ink; offset = nb.offset; }
      }
      if (target !== this.liveTarget) {
        this.liveTarget.finishLive();
        this.liveTarget = target;
        target.startExternalLive(this.strokeStyle, round([sx + offset, sy, raw[2], raw[3]]));
        touched.add(target);
        continue;
      }
      if (target.addLivePoint(round([sx + offset, sy, raw[2], raw[3]]))) touched.add(target);
    }
    const sonOlay = events[events.length - 1];
    this.rearmHoldIfMoved([sonOlay.clientX, sonOlay.clientY]);
    // Tahmini uç (yalnız ekranda): yeni nokta eklenmese de tahmin değiştiyse yeniden çizilir.
    if (this.tahminGuncelle(e)) touched.add(this);
    for (const t of touched) t.redrawWithLive();
  }

  /**
   * Düşük gecikme (P1 1.14): tarayıcının tahmin ettiği sonraki kalem konumları (getPredictedEvents)
   * canlı çizginin ucuna YALNIZ ÇİZİMDE eklenir (live.tahmin); kayda, geri al'a, karalama/şekil
   * algısına girmez, bir sonraki gerçek olayda atılır. Tahmin de stabilizatörün bir kopyasından geçer
   * (uç süzülmüş çizgiden kopmasın) ve ekranda en çok ~24 px ileri gider (keskin dönüşte taşma kısa
   * kalsın). Safari'de getPredictedEvents yok: sessizce kapalı. Desen (damga), düz vurgu ve şekil hariç.
   * Döndürür: yeniden çizim gerekiyor mu (tahmin vardı ya da oldu).
   */
  tahminGuncelle(e) {
    const live = this.liveTarget === this ? this.live : null;
    if (!live) return false;
    const vardi = !!live.tahmin;
    live.tahmin = null;
    if (!e || typeof e.getPredictedEvents !== "function" || ayarlar().tahminiUc === false) return vardi;
    if (live.shape || live.duz || live.tool === "desen" || !live.points.length) return vardi;
    let tahminler;
    try { tahminler = e.getPredictedEvents(); } catch (_) { tahminler = null; }
    if (!tahminler || !tahminler.length) return vardi;
    const pts = live.points;
    const son = pts[pts.length - 1];
    const suz = this.suzgec && this.suzgec.kopya ? this.suzgec.kopya() : null;
    const sinir = 24 / Math.max(0.2, this.viewScale || 1);
    const adim = this.minStep || MIN_STEP;
    const out = [];
    let onc = son;
    for (const ev of tahminler) {
      const raw = this.rawPoint(ev);
      const [fx, fy] = suz ? suz.ekle(raw[0], raw[1], ev.timeStamp || performance.now()) : raw;
      // Basınç ve eğim son gerçek noktadan (tahmin olayının basıncı güvenilir değil).
      const q = round(this.snap(son[3] != null ? [fx, fy, son[2], son[3]] : [fx, fy, son[2]]));
      if (Math.hypot(q[0] - son[0], q[1] - son[1]) > sinir) break;
      if (Math.hypot(q[0] - onc[0], q[1] - onc[1]) < adim) continue;
      out.push(q);
      onc = q;
    }
    live.tahmin = out.length ? out : null;
    return vardi || !!live.tahmin;
  }

  onUp(e) {
    if (e.pointerId !== this.activePointer) return;
    this.activePointer = null;
    this.disarmHold();
    try { this.canvas.releasePointerCapture(e.pointerId); } catch (_) { /* yok sayılır */ }
    if (this.activeTool === "lazer") { this.lazerBitir(); return; }
    if (this.activeTool === "eraser") {
      if (this.areaErase) {
        this.areaErase = null;
        this.finishLasso(true);
        if (this.selection) this.deleteSelection();
        if (this.options.onEraseEnd && e.pointerType !== "touch") this.options.onEraseEnd();
        return;
      }
      if (this.eraseSession && this.eraseSession.removed) this.commit();
      this.eraseSession = null;
      if (this.options.onEraseEnd && e.pointerType !== "touch") this.options.onEraseEnd();
      return;
    }
    if (this.activeTool === "lasso") {
      this.finishLasso(false, true);
      return;
    }
    if (!this.liveTarget) return;
    // Kalem kalkınca süzgecin gerisinde kalan uç gerçek uca yetiştirilir.
    if (this.suzgec && this.liveTarget === this && this.live && !this.live.shape) {
      const son = this.rawPoint(e);
      const uc = this.snap([son[0], son[1], son[2]]);
      // Kalkış olayında basınç 0 gelir (rawPoint 0.5 yapar): yetişme noktaları son gerçek basıncı alsın,
      // yoksa hafif biten harfin ucu kalınlaşır.
      const pts = this.live.points;
      const basinc = pts.length && pts[pts.length - 1][2] != null ? pts[pts.length - 1][2] : son[2];
      // Eğim de son gerçek değerden (kalkış olayının eğimi kalem kâğıttan ayrılırken bozuk gelebilir).
      const egim = pts.length ? pts[pts.length - 1][3] : undefined;
      // Yetişme noktaları da cetvele / PDF satırına oturur: süzgecin iç konumu yapıştırılmamış, uçta
      // fosforlu satırdan kayıyordu.
      for (const [x, y] of this.suzgec.ucaYetis(uc[0], uc[1])) this.addLivePoint(round(this.snap([x, y, basinc, egim])));
      // addLivePoint MIN_STEP'ten yakın noktayı atlıyor: uç 1.2 birime kadar geride kalıyordu.
      // Eski süzgeçte kalan seviyede (İpek, gamma 0) v109'la birebir kalsın diye eklenmiyor.
      if (this.suzgec.ayar.gamma) {
        const sonNokta = pts[pts.length - 1], ucNokta = round([uc[0], uc[1], basinc, egim]);
        if (Math.hypot(ucNokta[0] - sonNokta[0], ucNokta[1] - sonNokta[1]) > 0.15) pts.push(ucNokta);
      }
    }
    this.suzgec = null;
    const satir = this.textLine;
    const noktalar = this.liveTarget.live ? this.liveTarget.live.points : null;
    this.liveTarget.finishLive();
    this.liveTarget = null;
    if (satir && this.activeTool === "highlighter" && noktalar && noktalar.length > 1 && this.options.onTextStroke) {
      const xs = noktalar.map((q) => q[0]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs);
      if (x1 - x0 > 8) this.options.onTextStroke({ y: satir.y, x0, x1 });
    }
  }

  // ---- cetvel ve PDF satırı ----

  rulerFor(p) {
    const ruler = this.options.ruler ? this.options.ruler() : null;
    if (!ruler) return null;
    if (this.options.rulerSnap && this.options.rulerSnap() === false) return null;
    // Cetvelin çizim kenarı: merkezden geçen, açısı ruler.angle olan doğru; kenara 40 px'e kadar yakınlık yapışır.
    const angle = ruler.angle * Math.PI / 180;
    const dir = { x: Math.cos(angle), y: Math.sin(angle) };
    const normal = { x: -dir.y, y: dir.x };
    const edge = { x: ruler.x + normal.x * ruler.edgeOffset, y: ruler.y + normal.y * ruler.edgeOffset };
    const dist = Math.abs((p[0] - edge.x) * normal.x + (p[1] - edge.y) * normal.y);
    if (dist > 40) return null;
    return { edge, dir };
  }

  /** PDF sayfasında fosforlu: satırın ortasına, kalem: satırın altına hizalanır. */
  textLineFor(p, tool) {
    if (!this.options.textLines || !["highlighter", "pen", "fineliner", "dolma", "kaligrafi", "sim"].includes(tool.tool)) return null;
    const lines = this.options.textLines();
    if (!lines || !lines.length) return null;
    let best = null;
    for (const line of lines) {
      if (p[0] < line.x - 6 || p[0] > line.x + line.w + 6) continue;
      const y = tool.tool === "highlighter" ? line.y + line.h / 2 : line.y + line.h * 0.95;
      const d = Math.abs(p[1] - y);
      if (d < line.h * 0.9 && (!best || d < best.d)) best = { d, y, line };
    }
    if (!best) return null;
    // Fosforlu kalınlığı satır yüksekliğinden geliyor; kullanıcının seçtiği aralığın dışına çıkmıyor.
    let width = null;
    if (tool.tool === "highlighter") {
      const [en, ek] = this.options.highlightRange ? this.options.highlightRange() : [3, 18];
      width = Math.min(Math.max(best.line.h / 5.76, Math.min(en, ek)), Math.max(en, ek));
    }
    return { y: best.y, x0: best.line.x, x1: best.line.x + best.line.w, width };
  }

  /** Cetvele / PDF satırına yapıştırır; basınç ve (varsa) eğim olduğu gibi kalır. */
  snap(p) {
    if (this.rulerLine) {
      const { edge, dir } = this.rulerLine;
      const t = (p[0] - edge.x) * dir.x + (p[1] - edge.y) * dir.y;
      const q = p.slice();
      q[0] = edge.x + dir.x * t; q[1] = edge.y + dir.y * t;
      return q;
    }
    if (this.textLine) {
      const q = p.slice();
      q[0] = Math.min(Math.max(p[0], this.textLine.x0), this.textLine.x1); q[1] = this.textLine.y;
      return q;
    }
    return p;
  }

  // ---- şekil düzeltme (sabit tutunca) ----

  /**
   * Kalem gerçekten ilerlediyse sayacı sıfırlar; el titremesi şekle dönüşmeyi engellemez.
   * Ölçü kalemin ekrandaki gerçek konumu: yumuşatılmış nokta kalem durduktan sonra
   * da bir süre kayıyordu ve sayfa küçükken sayfa birimi ekranda çok daralıyordu;
   * ikisi birlikte sayacı sürekli sıfırlayıp düzleşmeyi engelliyordu.
   */
  rearmHoldIfMoved(ekran) {
    if (!this.holdOrigin) { this.armHold(ekran); return; }
    if (Math.hypot(ekran[0] - this.holdOrigin[0], ekran[1] - this.holdOrigin[1]) > HOLD_TOLERANCE) this.armHold(ekran);
  }

  armHold(ekran) {
    this.disarmHold();
    const delay = this.options.holdDelay ? Number(this.options.holdDelay()) : HOLD_MS;
    if (!delay) return;
    if (!(this.options.shapeRecognition && this.options.shapeRecognition())) return;
    if (this.rulerLine || this.textLine) return;
    if (this.strokeStyle && this.strokeStyle.duz) return;
    // Boyarken fırça sık sık durur: sulu / yağlı boya şekle dönüşmez.
    if (this.strokeStyle && BOYA_UCLARI.has(this.strokeStyle.tool)) return;
    if (this.liveTarget && this.liveTarget.live && this.liveTarget.live.shape) return;
    this.holdOrigin = ekran ? [ekran[0], ekran[1]] : null;
    this.holdTimer = setTimeout(() => {
      this.holdTimer = null;
      const target = this.liveTarget;
      if (!target || !target.live || target.live.points.length < 6) return;
      // El yazısı harfi şekil sanılmasın: çizgi ekranda en az ~70 px boyunda olmalı.
      // (Yavaş yazarken kalem bir harfte yarım saniye durunca harf düzeltiliyordu.)
      const ekranGen = target.canvas.getBoundingClientRect().width || 1;
      const kutu = bounds(target.live.points);
      const ekranBoy = Math.hypot(kutu.maxX - kutu.minX, kutu.maxY - kutu.minY) * ekranGen / target.page.size.w;
      if (ekranBoy < 70) return;
      // Kalem dururken eli titrer: uçta yığılan noktalar çizginin boyunu şişiriyor ve
      // düz çizgi bile "düz değil" sayılıyordu. Uçtaki yığın tek noktaya (ortalamasına) iniyor.
      const genislik = target.canvas.getBoundingClientRect().width;
      const yaricap = HOLD_TOLERANCE * (genislik ? target.page.size.w / genislik : 1);
      const ham = target.live.points;
      const uc = ham[ham.length - 1];
      let bas = ham.length - 1;
      while (bas > 1 && Math.hypot(ham[bas - 1][0] - uc[0], ham[bas - 1][1] - uc[1]) < yaricap) bas--;
      const yigin = ham.slice(bas);
      const orta = [yigin.reduce((t, q) => t + q[0], 0) / yigin.length, yigin.reduce((t, q) => t + q[1], 0) / yigin.length, uc[2]];
      const raw = ham.slice(0, bas).concat([orta]);
      const handle = raw[raw.length - 1];
      const shape = recognizeShape(raw);
      if (!shape) return;
      const box = bounds(shape);
      const anchor = shape.length === 2
        ? [shape[0][0], shape[0][1]]
        : [Math.abs(handle[0] - box.minX) > Math.abs(handle[0] - box.maxX) ? box.minX : box.maxX,
           Math.abs(handle[1] - box.minY) > Math.abs(handle[1] - box.maxY) ? box.minY : box.maxY];
      target.live.points = shape;
      target.live.shape = true;
      target.live.shapeBase = shape.map((q) => q.slice());
      target.live.shapeHandle = [handle[0], handle[1]];
      target.live.shapeAnchor = anchor;
      target.live.shapeUniform = !!shape.uniform;
      target.redrawWithLive();
      if (navigator.vibrate) navigator.vibrate(10);
    }, delay);
  }

  disarmHold() {
    if (this.holdTimer) { clearTimeout(this.holdTimer); this.holdTimer = null; }
    this.holdOrigin = null;
  }

  // ---- canlı çizgi (kendi tuvali ya da komşu sayfadan devralınan) ----

  startExternalLive(style, firstPoint) {
    const width = this.textLine && this.textLine.width ? this.textLine.width : style.width;
    this.live = { id: uid(), tool: style.tool, color: style.color, width, pressure: style.pressure, points: [firstPoint] };
    if (style.alpha != null && style.alpha < 1) this.live.alpha = style.alpha;
    if (style.desen) this.live.desen = style.desen;
    if (style.ucAci != null) { this.live.ucAci = style.ucAci; this.live.kontrast = style.kontrast; }
    if (style.cizgiTuru) this.live.cizgiTuru = style.cizgiTuru;
    if (style.duz) this.live.duz = true;
  }

  /** Nokta ekler; eklendiyse true. Şekle dönüştürülmüş çizgiye nokta eklenince serbest çizime dönülür. */
  addLivePoint(p) {
    if (!this.live) return false;
    if (this.live.shape && this.live.shapeBase) {
      // Şekle dönüşmüş çizgi: kalem hâlâ basılıyken sürüklemek şekli büyütür/küçültür.
      const { shapeBase, shapeAnchor: a, shapeHandle: hd } = this.live;
      if (Math.hypot(p[0] - hd[0], p[1] - hd[1]) < 1.5) return false;
      if (shapeBase.length === 2) { this.live.points = [shapeBase[0], [p[0], p[1], shapeBase[0][2]]]; return true; }
      const dx = hd[0] - a[0];
      const dy = hd[1] - a[1];
      let sx = Math.abs(dx) > 10 ? (p[0] - a[0]) / dx : 1;
      let sy = Math.abs(dy) > 10 ? (p[1] - a[1]) / dy : 1;
      if (this.live.shapeUniform) { const u = (Math.abs(sx) + Math.abs(sy)) / 2; sx = Math.sign(sx || 1) * u; sy = Math.sign(sy || 1) * u; }
      this.live.points = shapeBase.map((q) => [a[0] + (q[0] - a[0]) * sx, a[1] + (q[1] - a[1]) * sy, q[2]]);
      return true;
    }
    if (this.live.duz) {
      // Düz vurgu: ilk nokta ile kalemin şimdiki yeri; neredeyse yataysa (±6°) tam yatay.
      const a = this.live.points[0];
      const q = p.slice();
      if (Math.abs(q[1] - a[1]) <= Math.abs(q[0] - a[0]) * DUZ_YATAY_EGIM) q[1] = a[1];
      const b = this.live.points[1];
      if (b && Math.hypot(q[0] - b[0], q[1] - b[1]) < 0.3) return false;
      this.live.points = [a, q];
      return true;
    }
    const last = this.live.points[this.live.points.length - 1];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) < (this.minStep || MIN_STEP)) return false;
    this.live.points.push(p);
    return true;
  }

  finishLive() {
    if (!this.live) return;
    const stroke = this.live;
    this.live = null;
    // Karalayarak silme: yazının üstü zikzakla karalanınca altındaki çizgiler ve karalama silinir.
    // Eğimle gölgeleyen kurşun bilerek gidip gelir (tarama): karalama sayılsaydı alttaki eskizi silerdi.
    // Sulu ve yağlı boya da öyle: bir alanı boyamak gidip gelmektir, altındaki yazı silinmemeli.
    if (!stroke.shape && stroke.tool !== "highlighter" && !BOYA_UCLARI.has(stroke.tool) && !egimliKursun(stroke) && this.options.karalamaSilme && this.options.karalamaSilme() && karalamaMi(stroke.points, stroke.width)) {
      const kutu = kutuBul(stroke.points, stroke.width);
      // Kutunun içinde kalmak yetmiyor: noktaların yarısı karalamanın çizgisine yakın olmalı.
      // Böylece bir şeklin içini tararken şeklin kenarı silinmiyor.
      const yakin = Math.max(14, stroke.width * 4);
      const silinecek = this.page.strokes.filter((s) => s.tool !== "highlighter" && kapsamaOrani(s, kutu) >= 0.55 && yakinlikOrani(s, stroke.points, yakin) >= 0.4);
      if (silinecek.length) {
        const ids = new Set(silinecek.map((s) => s.id));
        this.pushHistory();
        this.page.strokes = this.page.strokes.filter((s) => !ids.has(s.id));
        this.redraw();
        this.commit();
        if (this.options.onKaralamaSildi) this.options.onKaralamaSildi(ids.size);
        return;
      }
    }
    // Örnekleme titremesini at: çizginin biçimi değişmez, görüntü temizlenir.
    // Sim, yağlı ve sulu boyanın deseni / kalınlığı noktalara bağlı: sadeleştirilmez (bkz. SADELESTIRILMEZ).
    if (!stroke.shape && !SADELESTIRILMEZ.has(stroke.tool) && stroke.points.length > 8 && stroke.points.length < 4000) {
      const eps = Math.max(0.12, 0.35 / Math.max(1, this.viewScale || 1));   // yakınken daha az sadeleştir
      stroke.points = simplify(stroke.points, eps);
    }
    // Şekil aracından ya da basılı-tut düzeltmesinden çıkan çizgi kalıcı olarak işaretlenir: "pen" diye
    // kaydedildiği için Yazıyı düzenle onu yazı sanıp ölçekliyordu (duzenle.js sekil'i dışarıda bırakır).
    if (stroke.shape) stroke.sekil = true;
    delete stroke.duz;
    delete stroke.tahmin;
    delete stroke.shape;
    delete stroke.shapeBase;
    delete stroke.shapeHandle;
    delete stroke.shapeAnchor;
    delete stroke.shapeUniform;
    if (stroke.points.length === 1) {
      const q = stroke.points[0].slice();
      q[0] += 0.4; q[1] += 0.4;
      stroke.points.push(q);
    }
    // Ses kaydı sürüyorsa çizgi kaydın o anına bağlanır (sesle eşli not).
    if (this.options.strokeEtiketi) { const etiket = this.options.strokeEtiketi(); if (etiket) Object.assign(stroke, etiket); }
    this.pushHistory();
    this.page.strokes.push(stroke);
    this.redraw();
    this.commit();
    // Daireyle seç: halka normal mürekkep olarak kaydedildi; içinde çizgi varsa yanında "Seç" önerilir.
    // Şekle dönüşmüş (basılı tutulmuş) çizgi ve karalama buraya gelmez (karalama yukarıda döndü).
    if (!stroke.sekil && HALKA_UCLARI.has(stroke.tool) && this.options.daireSecim && this.options.daireSecim()) this.halkaDene(stroke);
  }

  // ---- daireyle seç (Goodnotes gibi) ----

  /** Kapalı halkanın içinde başka çizgi varsa çizginin ucunun yanında kısa süre "Seç" düğmesi gösterir. */
  halkaDene(stroke) {
    const genislik = this.canvas.getBoundingClientRect().width;
    if (!genislik) return;
    const ekranOlcek = genislik / this.page.size.w;
    const ids = halkaIcindekiler(stroke, this.page.strokes, ekranOlcek);
    if (!ids) return;
    this.halkaDugmesi(stroke, ekranOlcek);
  }

  halkaDugmesi(stroke, ekranOlcek) {
    this.halkaKapat();
    const stack = this.canvas.parentElement;
    if (!stack || typeof document === "undefined") return;
    const ters = 1 / Math.max(0.05, ekranOlcek);
    const { x, y } = halkaDugmeYeri(stroke.points, this.page.size, ters);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "halka-sec";
    btn.setAttribute("aria-label", "Halkanın içini seç");
    btn.textContent = "Seç";
    Object.assign(btn.style, { left: x + "px", top: y + "px", transform: `scale(${ters})` });
    // Seçim yalnız yerinde dokunup kaldırınca (pointerup) olur. Kalem düğmenin üstüne inip kayarsa
    // bu bir çizgidir: düğme kapanır ve dokunuş tuvale aktarılır (çizgi yutulmaz).
    let bas = null;
    btn.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      if (e.pointerType === "mouse" && e.button !== 0) return;
      bas = { e, x: e.clientX, y: e.clientY };
      try { btn.setPointerCapture(e.pointerId); } catch (_) { /* sentetik olay */ }
    });
    btn.addEventListener("pointermove", (e) => {
      if (!bas || e.pointerId !== bas.e.pointerId) return;
      e.stopPropagation();
      if (Math.hypot(e.clientX - bas.x, e.clientY - bas.y) <= HALKA_DOKUNUS) return;
      const ilk = bas.e;
      bas = null;
      this.halkaKapat();
      this.onDown(ilk);
      this.onMove(e);
    });
    btn.addEventListener("pointerup", (e) => {
      if (!bas || e.pointerId !== bas.e.pointerId) return;
      e.preventDefault();
      e.stopPropagation();
      bas = null;
      this.halkaSec();
    });
    btn.addEventListener("pointercancel", () => { bas = null; });
    // Klavye (Enter/Boşluk) için; dokunuşta pointerup zaten seçti, halka kapandığı için ikinci kez çalışmaz.
    btn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); if (e.detail === 0) this.halkaSec(); });
    stack.append(btn);
    this.halka = { btn, id: stroke.id, polygon: stroke.points.map((q) => [q[0], q[1]]), zamanlayici: setTimeout(() => this.halkaKapat(), HALKA_SURE) };
  }

  halkaKapat() {
    const hk = this.halka;
    if (!hk) return;
    this.halka = null;
    clearTimeout(hk.zamanlayici);
    hk.btn.remove();
  }

  /**
   * "Seç"e dokunuldu: halka silinir, içindekiler kement gibi seçilir. Silme ayrı bir Geri Al adımı:
   * yanlışlıkla seçildiyse Geri Al önce halkayı geri getirir, ikinci Geri Al halkayı kaldırır.
   */
  halkaSec() {
    const hk = this.halka;
    if (!hk) return;
    this.halkaKapat();
    if (!this.page.strokes.some((s) => s.id === hk.id)) return;
    this.pushHistory();
    this.page.strokes = this.page.strokes.filter((s) => s.id !== hk.id);
    this.commit();
    this.lasso = hk.polygon;
    this.finishLasso();
    this.halkaSecimi = !!this.selection;
  }

  // ---- silgi ----

  eraseAt(point, starting) {
    if (starting) this.eraseSession = { removed: false, snapshot: this.snapshot() };
    const prefs = this.options.eraser ? this.options.eraser() : { mode: "stroke", size: 12 };
    const radius = (prefs.size || 12) * (prefs.pressureSize ? 0.4 + (point[2] || 0.5) * 1.2 : 1);
    // Ne silinsin: hepsi, yalnız mürekkep (fosforluya dokunmaz) ya da yalnız fosforlu.
    const hedef = prefs.hedef || (prefs.onlyHighlighter ? "fosforlu" : "hepsi");
    const skip = (stroke) => (hedef === "fosforlu" && stroke.tool !== "highlighter") || (hedef === "murekkep" && stroke.tool === "highlighter");
    const before = this.page.strokes;
    let after;
    if (prefs.mode === "pixel") {
      after = [];
      for (const stroke of before) {
        const r = radius + cizgiYariGenisligi(stroke);
        if (skip(stroke) || !strokeHits(stroke, point, r)) { after.push(stroke); continue; }
        for (const piece of cutStroke(stroke, point, r)) after.push(piece);
      }
    } else {
      after = before.filter((stroke) => skip(stroke) || !strokeHits(stroke, point, radius + cizgiYariGenisligi(stroke)));
    }
    if (after.length !== before.length || after.some((s, i) => s !== before[i])) {
      if (!this.eraseSession.removed) {
        this.undoStack.push(this.eraseSession.snapshot);
        if (this.undoStack.length > HISTORY_LIMIT) this.undoStack.shift();
        this.redoStack = [];
      }
      this.eraseSession.removed = true;
      this.page.strokes = after;
      this.redraw();
    }
  }

  // ---- kement seçimi ----

  /**
   * Kementi bitirir. suz: kement aracından geliyorsa seçim türe göre süzülür (Kement > Neler seçilsin).
   * Alanla silgi (silent) ve daireyle seç süzülmez: silgi kendi "Ne silinsin" ayarına, halka yazıya bakar.
   */
  finishLasso(silent = false, suz = false) {
    const polygon = this.lasso;
    this.lasso = null;
    if (!polygon || polygon.length < 3) { this.redraw(); return; }
    const ids = new Set();
    const turler = suz ? kementSuzgeci(this.options.kementSuzgeci ? this.options.kementSuzgeci() : ayarlar().kementSuzgec) : null;
    for (const stroke of this.page.strokes) {
      if (turler && !turler[secimTuru(stroke)]) continue;
      let inside = 0;
      for (const p of stroke.points) if (pointInPolygon(p, polygon)) inside++;
      if (inside >= Math.max(1, stroke.points.length * 0.5)) ids.add(stroke.id);
    }
    if (ids.size) this.selection = { ids };
    this.redraw();
    // Editör kementin kapsadığı nesneleri de bulsun (gruplama): yalnız saklanıyor, seçimi değiştirmiyor.
    if (!silent) this.sonKement = polygon;
    if (this.options.onSelection && !silent) this.options.onSelection(this.selectionBounds());
  }

  selectedStrokes() {
    if (!this.selection) return [];
    return this.page.strokes.filter((s) => this.selection.ids.has(s.id));
  }

  selectionBounds() {
    const strokes = this.selectedStrokes();
    if (!strokes.length) return null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    // Pay 10; geniş boya ve sim parıltıları (yıldızlar) bundan çok taşabiliyor: onlarda görünen kenar + 2.
    let pad = 10;
    for (const s of strokes) {
      for (const p of s.points) {
        minX = Math.min(minX, p[0]); minY = Math.min(minY, p[1]); maxX = Math.max(maxX, p[0]); maxY = Math.max(maxY, p[1]);
      }
      if (s.tool === "sim") pad = Math.max(pad, simTasmasi(s) + 2);
      else if (s.tool === "sulu" || s.tool === "yagli") pad = Math.max(pad, boyaYariGenisligi(s) + 2);
    }
    return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 };
  }

  clearSelection() {
    this.halkaSecimi = false;
    if (!this.selection) return;
    this.selection = null;
    this.redraw();
    if (this.options.onSelection) this.options.onSelection(null);
  }

  /** Seçimi dönüştürür: önce ölçek ve döndürme merkez etrafında, sonra taşıma. */
  transformSelection({ dx = 0, dy = 0, scale = 1, rotate = 0, center }) {
    const strokes = this.selectedStrokes();
    if (!strokes.length) return;
    const rad = rotate * Math.PI / 180;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    for (const stroke of strokes) {
      stroke.points = stroke.points.map((q) => {
        let px = q[0] - center.x, py = q[1] - center.y;
        px *= scale; py *= scale;
        const rx = px * cos - py * sin;
        const ry = px * sin + py * cos;
        // Basınç ve (kurşunda) eğim olduğu gibi kalır.
        const r = q.slice();
        r[0] = Math.round((rx + center.x + dx) * 10) / 10;
        r[1] = Math.round((ry + center.y + dy) * 10) / 10;
        return r;
      });
      if (scale !== 1) stroke.width = Math.max(0.5, Math.round(stroke.width * scale * 10) / 10);
    }
    this.redraw();
  }

  /**
   * Seçimi aynalar: "x" yatay (sağ-sol), "y" dikey (alt-üst). Seçimin kutusu yerinde kalır (merkezine
   * göre çevrilir). Tek Geri Al adımı; çizgiler kopyalanır (geçmişteki anlık yerinde değişmesin).
   * Aynanın merkezini döndürür (editör bağlı bağlantıları aynı eksende çevirsin) ya da seçim yoksa null.
   */
  flipSelection(eksen) {
    const strokes = this.selectedStrokes();
    if (!strokes.length) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of strokes) for (const p of s.points) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
    const merkez = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
    this.pushHistory();
    const ids = this.selection.ids;
    this.page.strokes = this.page.strokes.map((s) => (ids.has(s.id) ? aynala(s, eksen, merkez.x, merkez.y) : s));
    this.redraw();
    this.commit();
    if (this.options.onSelection) this.options.onSelection(this.selectionBounds());
    return merkez;
  }

  // ---- havadaki kalem: uç önizlemesi (hover) ----
  // Apple Pencil kâğıda değmeden üstünde gezerken (iPad Pro M2+, pointerType "pen", buttons 0) ucun
  // ineceği yerde seçili ucun boyunda, renginde bir iz gösterilir. Sayfaya ve kayda hiç girmez:
  // tuvalin kardeşi olan tek bir DOM öğesi, yalnız transform'u değişir (çizimi yavaşlatmaz).

  hoverGoster(e, tool) {
    const a = ayarlar();
    if (a.hoverOnizleme === false || !tool || !HOVER_UCLARI.has(tool.tool) || typeof document === "undefined") { this.hoverGizle(); return; }
    const stack = this.canvas.parentElement;
    if (!stack || !this.options.toPageCoords) return;
    let el = this.hoverEl;
    if (!el || !el.isConnected) {
      el = document.createElement("div");
      el.className = "kalem-hover";
      el.setAttribute("aria-hidden", "true");
      stack.append(el);
      this.hoverEl = el;
      this.hoverAnahtar = null;
    }
    // Ekran ölçeği yalnız önizleme yeniden görününce okunur (her harekette yerleşim okumasın).
    if (!this.hoverAcik || !this.hoverOlcek) {
      const gen = this.canvas.getBoundingClientRect().width;
      this.hoverOlcek = gen ? gen / this.page.size.w : 1;
    }
    const silgi = tool.tool === "eraser" ? (this.options.eraser ? this.options.eraser() : null) || {} : null;
    const kal = tool.tool === "kaligrafi" ? kaligrafiAyari({}) : null;
    const anahtar = [tool.tool, tool.color, tool.width, tool.alpha, silgi && silgi.size, kal && kal.aci, kal && kal.kontrast, this.hoverOlcek].join("|");
    if (anahtar !== this.hoverAnahtar) {
      this.hoverAnahtar = anahtar;
      const g = hoverGorunumu(tool, this.hoverOlcek, silgi, kal);
      Object.assign(el.style, g.stil);
      el.dataset.uc = tool.tool;
      el.dataset.donus = g.donus ? String(g.donus) : "";
    }
    const p = this.options.toPageCoords(e);
    el.style.transform = `translate(${Math.round(p.x * 10) / 10}px, ${Math.round(p.y * 10) / 10}px)` + (el.dataset.donus ? ` rotate(${el.dataset.donus}deg)` : "");
    if (!this.hoverAcik) { el.classList.add("gorunur"); this.hoverAcik = true; }
    clearTimeout(this.hoverZaman);
    this.hoverZaman = setTimeout(() => this.hoverGizle(), HOVER_SURE);
  }

  hoverGizle() {
    clearTimeout(this.hoverZaman);
    if (!this.hoverAcik) return;
    this.hoverAcik = false;
    if (this.hoverEl) this.hoverEl.classList.remove("gorunur");
  }

  beginSelectionEdit() {
    this.pushHistory();
    // Geri al'ın çalışması için çizgiler kopyalanır; yerinde değişen noktalar eski kopyaya dokunmaz.
    this.page.strokes = this.page.strokes.map((s) => (this.selection && this.selection.ids.has(s.id) ? { ...s, points: s.points.slice() } : s));
    this.editBase = new Map(this.selectedStrokes().map((s) => [s.id, { points: s.points.map((p) => p.slice()), width: s.width }]));
  }

  /** Düzenleme başındaki hâle göre toplam dönüşümü uygular (canlı sürükleme için). */
  applySelectionTransform(transform) {
    if (!this.editBase) this.beginSelectionEdit();
    for (const stroke of this.selectedStrokes()) {
      const base = this.editBase.get(stroke.id);
      if (!base) continue;
      stroke.points = base.points.map((p) => p.slice());
      stroke.width = base.width;
    }
    this.transformSelection(transform);
  }

  // ---- yazıyı düzenle (kelimeleri aynı boya, düz satıra, eşit aralığa getir; bkz. duzenle.js) ----

  /**
   * Seçimi çözümler ve düzenlemeyi başlatır. Yazı yoksa null.
   * Önizleme sayfanın verisine DOKUNMAZ: dönüşmüş noktalar yalnız çizimde kullanılır (yaziOturum.onizleme).
   * Böylece önizleme sırasında dolan kayıt zamanlayıcısı ya da sayfa değişimi reddedilecek düzenlemeyi
   * IndexedDB'ye / sürüm geçmişine yazamaz; Vazgeç'in geri yükleyeceği bir şey de kalmaz.
   */
  yaziDuzenleBaslat() {
    const strokes = this.selectedStrokes();
    if (!strokes.length) return null;
    const cozum = yaziyiCozumle(strokes);
    if (!cozum.kelimeler.length) return null;
    // Yeniden Diz için genişlik aralığı ve (PDF'te) metin satırlarının düzenli ızgarası.
    cozum.diz = dizGenislikAraligi(cozum, this.page.size.w);
    cozum.pdfCizgi = this.pdfSatirIzgarasi();
    this.yaziOturum = { cozum, onizleme: null, plan: null };
    return cozum;
  }

  /**
   * PDF metin satırlarının düzenli aralığı { aralik, ofset } ya da null. Satır tabanı (y + 0.95·h,
   * kalemin PDF satırına oturduğu yer) aralıklarının ortancası; aralıklar ortancadan %15'ten çok
   * sapıyorsa (başlık, sütun, düzensiz metin) ızgara yok sayılır. En az 4 satır gerekir.
   * Yalnız metin katmanı: PDF'e çizilmiş çizgiler (planlayıcı satırları) metin değil, görülmez.
   */
  pdfSatirIzgarasi() {
    const satirlar = this.options.textLines ? this.options.textLines() : null;
    if (!satirlar || satirlar.length < 4) return null;
    const tabanlar = [];
    for (const l of satirlar.map((q) => ({ y: q.y + q.h * 0.95, h: q.h })).sort((a, b) => a.y - b.y)) {
      const son = tabanlar[tabanlar.length - 1];
      if (son && l.y - son.y < l.h * 0.3) continue;   // aynı satırın parçaları (sütunlar)
      tabanlar.push(l);
    }
    if (tabanlar.length < 4) return null;
    const farklar = [];
    for (let i = 1; i < tabanlar.length; i++) farklar.push(tabanlar[i].y - tabanlar[i - 1].y);
    const sirali = farklar.slice().sort((a, b) => a - b);
    const d = sirali[Math.floor(sirali.length / 2)];
    if (!(d > 2)) return null;
    const duzenli = farklar.filter((f) => Math.abs(f - d) <= d * 0.15).length;
    if (duzenli < Math.max(3, farklar.length * 0.7)) return null;
    const ofset = ((tabanlar[0].y % d) + d) % d;
    return { aralik: Math.round(d * 100) / 100, ofset: Math.round(ofset * 100) / 100 };
  }

  /** Canlı önizleme. ayar.sayfa verilmezse sonuç bu sayfaya sığdırılır. Kullanılan boyu döndürür. */
  yaziDuzenleOnizle(ayar) {
    const o = this.yaziOturum;
    if (!o) return null;
    const plan = yaziDonusumleri(o.cozum, { sayfa: this.page.size, ...ayar });
    const onizleme = new Map();
    for (const stroke of this.selectedStrokes()) {
      const d = plan.get(stroke.id);
      if (d) onizleme.set(stroke.id, noktalariDonustur(stroke.points, d));
    }
    o.plan = plan;
    o.onizleme = onizleme;
    this.redraw();
    return plan.boy;
  }

  /** Önizlemedeki yazının kutusu (sayfa biriminde); panelin yerini seçmek için. */
  yaziOnizlemeKutusu() {
    const o = this.yaziOturum;
    if (!o || !o.onizleme) return this.selectionBounds();
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const s of this.selectedStrokes()) for (const p of o.onizleme.get(s.id) || s.points) {
      minX = Math.min(minX, p[0]); minY = Math.min(minY, p[1]); maxX = Math.max(maxX, p[0]); maxY = Math.max(maxY, p[1]);
    }
    return minX === Infinity ? null : { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }

  /**
   * Mürekkebe bağlı bağlantı kutularının (sayfa biriminde {x,y,w,h}) önizlemedeki plana göre yeni yerleri;
   * plan yoksa null. Uygula'dan ÖNCE çağrılır (oturum orada kapanır). Her kutu, en çok örttüğü kelimenin
   * dönüşümüyle taşınır (örtmüyorsa en yakın kelimeninkiyle): merkez kelimeyle aynı yere gider, boyu
   * kelimenin ölçeğiyle büyür (en az 24). Yeniden Diz'de kelimeler satır değiştirdiği için eski→yeni seçim
   * kutusu oranı bağlantıyı yazının alakasız bir yerine koyuyordu.
   */
  yaziBaglantiYerleri(kutular) {
    const o = this.yaziOturum;
    if (!o || !o.plan || !kutular || !kutular.length) return null;
    const kelimeler = new Map();   // plan kelime başına tek dönüşüm nesnesi paylaşıyor: d -> kelimenin eski kutusu
    for (const s of this.selectedStrokes()) {
      const d = o.plan.get(s.id);
      if (!d) continue;
      let k = kelimeler.get(d);
      if (!k) kelimeler.set(d, (k = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }));
      for (const p of s.points) {
        if (p[0] < k.x0) k.x0 = p[0];
        if (p[0] > k.x1) k.x1 = p[0];
        if (p[1] < k.y0) k.y0 = p[1];
        if (p[1] > k.y1) k.y1 = p[1];
      }
    }
    if (!kelimeler.size) return null;
    return kutular.map((r) => {
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      let enAlan = 0, enOrten = null, enUzak = Infinity, enYakin = null;
      for (const [d, k] of kelimeler) {
        const alan = Math.max(0, Math.min(r.x + r.w, k.x1) - Math.max(r.x, k.x0)) * Math.max(0, Math.min(r.y + r.h, k.y1) - Math.max(r.y, k.y0));
        if (alan > enAlan) { enAlan = alan; enOrten = d; }
        const uzak = Math.hypot(Math.max(k.x0 - cx, 0, cx - k.x1), Math.max(k.y0 - cy, 0, cy - k.y1));
        if (uzak < enUzak) { enUzak = uzak; enYakin = d; }
      }
      const d = enOrten || enYakin;
      const [q] = noktalariDonustur([[cx, cy]], d);
      const s = d.s == null ? 1 : d.s;
      const w = Math.max(24, r.w * s), h = Math.max(24, r.h * s);
      return { x: q[0] - w / 2, y: q[1] - h / 2, w, h };
    });
  }

  /** Uygula: tek geri-al adımı. Kalınlık (width) değişmez: yazı kalemle aynı kalınlıkta kalır. */
  yaziDuzenleUygula() {
    const o = this.yaziOturum;
    if (!o) return;
    this.yaziOturum = null;
    if (o.onizleme && o.onizleme.size) {
      this.pushHistory();
      this.page.strokes = this.page.strokes.map((s) => (o.onizleme.has(s.id) ? { ...s, points: o.onizleme.get(s.id) } : s));
    }
    this.redraw();
    this.commit();
    if (this.options.onSelection) this.options.onSelection(this.selectionBounds());
  }

  /** Vazgeç: yalnız önizleme bırakılır; sayfa verisi ve geri-al yığını hiç değişmemişti. */
  yaziDuzenleVazgec() {
    if (!this.yaziOturum) return;
    this.yaziOturum = null;
    this.redraw();
  }

  deleteSelection() {
    if (!this.selection) return;
    this.pushHistory();
    this.page.strokes = this.page.strokes.filter((s) => !this.selection.ids.has(s.id));
    this.selection = null;
    this.redraw();
    this.commit();
    if (this.options.onSelection) this.options.onSelection(null);
  }

  duplicateSelection() {
    const strokes = this.selectedStrokes();
    if (!strokes.length) return;
    this.pushHistory();
    const copies = strokes.map((s) => ({ ...s, id: uid(), points: s.points.map((q) => { const r = q.slice(); r[0] += 24; r[1] += 24; return r; }) }));
    this.page.strokes.push(...copies);
    this.selection = { ids: new Set(copies.map((c) => c.id)) };
    this.redraw();
    this.commit();
    if (this.options.onSelection) this.options.onSelection(this.selectionBounds());
  }

  recolorSelection(hex) {
    const strokes = this.selectedStrokes();
    if (!strokes.length) return;
    this.pushHistory();
    this.page.strokes = this.page.strokes.map((s) => (this.selection.ids.has(s.id) ? { ...s, color: hex } : s));
    this.redraw();
    this.commit();
  }

  bringSelectionFront() {
    const strokes = this.selectedStrokes();
    if (!strokes.length) return;
    this.pushHistory();
    this.page.strokes = this.page.strokes.filter((s) => !this.selection.ids.has(s.id)).concat(strokes);
    this.redraw();
    this.commit();
  }

  sendSelectionBack() {
    const strokes = this.selectedStrokes();
    if (!strokes.length) return;
    this.pushHistory();
    this.page.strokes = strokes.concat(this.page.strokes.filter((s) => !this.selection.ids.has(s.id)));
    this.redraw();
    this.commit();
  }

  clearPage() {
    if (!this.page.strokes.length) return;
    this.pushHistory();
    this.page.strokes = [];
    this.selection = null;
    this.redraw();
    this.commit();
    if (this.options.onSelection) this.options.onSelection(null);
  }

  // ---- geri al / ileri al ----

  get undoStack() { return this.gecmis.undo; }
  set undoStack(v) { this.gecmis.undo = v; }
  get redoStack() { return this.gecmis.redo; }
  set redoStack(v) { this.gecmis.redo = v; }

  /** Tek geri-al adımı: mürekkep + nesneler + buzlu örtüler (bkz. sayfaAnligi). */
  snapshot() {
    return sayfaAnligi(this.page);
  }

  pushHistory() {
    return gecmiseEkle(this.gecmis, this.page);
  }

  get canUndo() { return this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }

  undo() {
    if (this.yaziOturum) { this.yaziDuzenleVazgec(); return; }
    if (!this.canUndo) return;
    this.redoStack.push(this.snapshot());
    this.geriYukle(this.undoStack.pop());
  }

  redo() {
    if (this.yaziOturum) { this.yaziDuzenleVazgec(); return; }
    if (!this.canRedo) return;
    this.undoStack.push(this.snapshot());
    this.geriYukle(this.redoStack.pop());
  }

  /** Geçmişteki adımı sayfaya koyar; nesneler/örtüler değiştiyse editör katmanları yeniden kursun. */
  geriYukle(anlik) {
    const nesneDegisti = anligiYukle(this.page, anlik);
    this.selection = null;
    if (this.options.onSelection) this.options.onSelection(null);
    this.redraw();
    if (nesneDegisti && this.options.onNesneGeriYuklendi) this.options.onNesneGeriYuklendi();
    this.commit();
  }

  commit() {
    this.editBase = null;
    if (this.options.onChange) this.options.onChange();
  }

  // ---- çizim ----

  /** Tuval çözünürlüğü: yakınlaştırınca çizgiler bulanıklaşmasın diye ekran ölçeğine uyar (en çok 3x). */
  /** Ekrandaki gerçek ölçeğe göre tuval çözünürlüğü: yakınlaşınca yazı keskin kalır. */
  setResolution(scale) {
    const view = Math.max(0.2, scale || 1);
    if (Math.abs(view - (this.viewScale || 1)) < 0.02) return;
    this.viewScale = view;
    this.hoverOlcek = 0;   // uç önizlemesi ekran ölçeğini yeniden okusun
    // Yakınlaşınca daha sık nokta al: 1 ekran pikselinden kısa adımlar atlanmasın.
    this.minStep = Math.max(0.15, Math.min(MIN_STEP, 1 / view));
    if (this.applyCanvasSize()) this.redraw();
  }

  redraw() {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.page.size.w, this.page.size.h);
    const vctx = this.vurguBoyutu() ? this.vctx : null;
    if (vctx) {
      vctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      vctx.clearRect(0, 0, this.page.size.w, this.page.size.h);
      this.vurguKarisimi();
    }
    const selected = this.selection ? this.selection.ids : null;
    // Fosforlu çizgiler yazının altında kalsın diye önce çizilir.
    // Sesli tekrar: kaydın henüz gelmediği anlarda yazılan çizgiler soluk çiziliyor.
    const soluk = this.options.soluk || null;
    // Yazıyı düzenle önizlemesi: veriye yazılmadan, dönüşmüş noktalarla çizilir.
    const onizleme = this.yaziOturum && this.yaziOturum.onizleme;
    const liste = onizleme ? this.page.strokes.map((s) => (onizleme.has(s.id) ? { ...s, points: onizleme.get(s.id) } : s)) : this.page.strokes;
    for (const stroke of orderForDrawing(liste)) {
      const hedef = vctx && stroke.tool === "highlighter" ? vctx : ctx;
      if (selected && selected.has(stroke.id)) drawHighlight(hedef, stroke);
      if (soluk && stroke.ses && soluk(stroke)) drawStroke(hedef, { ...stroke, alpha: (stroke.alpha == null ? 1 : stroke.alpha) * 0.16 });
      else drawStroke(hedef, stroke);
    }
  }

  /**
   * Fosforlu tuvalinin karışımı: açık kâğıtta çarpma (yazı koyu kalır), koyu kâğıtta (koyu sayfa ya da
   * koyu renkli kâğıt) normal — çarpma koyu zeminde vurguyu görünmez yapardı.
   */
  /** Fosforlu tuvali yalnız sayfada (ya da canlı çizgide) fosforlu varken tam boy; yoksa 0×0. Gerekiyorsa true. */
  vurguBoyutu() {
    const v = this.vurgu;
    if (!v || !this.vurguHedef) return false;
    const gerekli = (this.live && this.live.tool === "highlighter") || this.page.strokes.some((s) => s.tool === "highlighter");
    const [w, h] = gerekli ? this.vurguHedef : [0, 0];
    if (v.width !== w || v.height !== h) { v.width = w; v.height = h; }
    return gerekli;
  }

  vurguKarisimi() {
    const v = this.vurgu;
    if (!v || !v.classList) return;
    const bg = v.parentElement ? v.parentElement.querySelector(":scope > .page-bg") : null;
    const koyu = !!(bg && bg.classList.contains("koyu-kagit")) || !acikKagit(this.page);
    if (v.classList.contains("duz-karisim") !== koyu) v.classList.toggle("duz-karisim", koyu);
  }

  /** Canlı çizgi tek parça çizildiği için her harekette baştan çizilir; sayfa çizimleri az olduğundan ucuzdur. */
  redrawWithLive() {
    this.redraw();
    if (this.live) {
      const hedef = this.vctx && this.live.tool === "highlighter" && this.vurgu.width ? this.vctx : this.ctx;
      const tahmin = this.live.shape ? null : this.live.tahmin;   // şekle dönmüş çizgiye tahmin eklenmez
      if (tahmin && tahmin.length) {
        // Tahmini uç aynı diziye geçici eklenip çizilir (tek yol: saydam uçta üst üste binme yok),
        // hemen geri alınır. tahminSayisi: artımlı kaligrafi önbelleği tahmini kalıcı parçaya katmasın.
        const pts = this.live.points, n = pts.length;
        this.live.tahminSayisi = tahmin.length;
        for (const q of tahmin) pts.push(q);
        try { drawStroke(hedef, this.live); } finally { pts.length = n; delete this.live.tahminSayisi; }
      } else drawStroke(hedef, this.live);
    }
    if (this.lasso && this.lasso.length > 1) {
      const ctx = this.ctx;
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#5d58d6";
      ctx.fillStyle = "rgba(93,88,214,0.08)";
      ctx.beginPath();
      ctx.moveTo(this.lasso[0][0], this.lasso[0][1]);
      for (const p of this.lasso) ctx.lineTo(p[0], p[1]);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // ---- lazer işaretçi (sunum / anlatım) ----
  // Sayfanın verisine, geri al yığınına ve kayda hiç dokunmaz: yalnız mürekkep tuvalinin üstündeki
  // ayrı, dokunulmaz bir tuvale çizilir ve kendiliğinden söner.

  lazerAyar() {
    const a = this.options.lazer ? this.options.lazer() : null;
    return { kip: a && a.kip === "nokta" ? "nokta" : "iz", renk: (a && a.renk) || "#FF3B30" };
  }

  lazerBasla(p) {
    const { kip } = this.lazerAyar();
    this.lazerUc = { x: p[0], y: p[1], bitis: null, havada: false };
    if (kip === "iz") {
      this.lazerIz = { noktalar: [[p[0], p[1]]], bitis: null };
      (this.lazerIzler || (this.lazerIzler = [])).push(this.lazerIz);
    }
    this.lazerCiz();
  }

  lazerEkle(p) {
    if (!this.lazerUc) return;
    this.lazerUc.x = p[0];
    this.lazerUc.y = p[1];
    if (this.lazerIz) {
      const n = this.lazerIz.noktalar;
      const son = n[n.length - 1];
      if (Math.hypot(p[0] - son[0], p[1] - son[1]) >= (this.minStep || MIN_STEP)) n.push([p[0], p[1]]);
    }
    this.lazerCiz();
  }

  lazerBitir() {
    const t = performance.now();
    if (this.lazerIz) { this.lazerIz.bitis = t; this.lazerIz = null; }
    if (this.lazerUc) this.lazerUc.bitis = t;
    this.lazerCiz();
  }

  /**
   * Mürekkep tuvalinin üstündeki lazer tuvali (ilk kullanımda kurulur, mürekkep tuvaliyle aynı yerde).
   * Çözünürlüğü CSS pikseli kadar (dpr 1): parlayan iz için Retina çözünürlüğü gerekmiyor, büyütülmüş
   * sayfada tam boy ikinci bir tuval onlarca MB tutuyordu. Sönünce boyutu 0'a iner (bellek bırakılır).
   */
  lazerTuvali() {
    if (typeof document === "undefined") return null;
    let c = this.lazerCanvas;
    if (!c || !c.isConnected) {
      c = document.createElement("canvas");
      c.className = "layer-lazer";
      c.setAttribute("aria-hidden", "true");
      if (!this.canvas.parentElement) return null;
      this.canvas.after(c);
      this.lazerCanvas = c;
    }
    const s = this.canvas.style;
    const oran = Math.min(1, (parseFloat(s.width) || this.canvas.width) / Math.max(1, this.canvas.width));
    const w = Math.max(1, Math.round(this.canvas.width * oran)), h = Math.max(1, Math.round(this.canvas.height * oran));
    this.lazerOlcek = this.dpr * oran;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    if (c.style.width !== s.width) c.style.width = s.width;
    if (c.style.height !== s.height) c.style.height = s.height;
    if (c.style.transform !== s.transform) { c.style.transform = s.transform; c.style.transformOrigin = "top left"; }
    return c;
  }

  /** Bir kare çizer; sönmemiş bir şey kaldıysa bir sonraki kareyi ister. */
  lazerCiz() {
    if (this.lazerKare) return;
    const kare = () => {
      this.lazerKare = 0;
      const c = this.lazerTuvali();
      if (!c) return;
      const g = c.getContext("2d");
      const now = performance.now();
      const solma = (bitis, bekle, sure) => (bitis == null ? 1 : Math.max(0, 1 - Math.max(0, now - bitis - bekle) / (sure - bekle)));
      this.lazerIzler = (this.lazerIzler || []).filter((iz) => solma(iz.bitis, LAZER_BEKLE, LAZER_SOLMA) > 0);
      if (this.lazerUc && solma(this.lazerUc.bitis, this.lazerUc.havada ? 0 : 150, this.lazerUc.havada ? 250 : 450) <= 0) this.lazerUc = null;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      const olcek = this.lazerOlcek || this.dpr;
      g.setTransform(olcek, 0, 0, olcek, 0, 0);
      const { renk } = this.lazerAyar();
      // Parlama: gölge bulanıklığı tuval pikselinde, dönüşümden etkilenmez; ölçekle çarpılır.
      const parla = (bulanik) => { g.shadowColor = renk; g.shadowBlur = bulanik * olcek; };
      g.lineCap = "round";
      g.lineJoin = "round";
      for (const iz of this.lazerIzler) {
        if (iz.noktalar.length < 2) continue;
        g.globalAlpha = solma(iz.bitis, LAZER_BEKLE, LAZER_SOLMA);
        parla(10);
        g.strokeStyle = renk;
        g.lineWidth = 4.5;
        tracePath(g, iz.noktalar);
        g.stroke();
        g.shadowBlur = 0;
        g.strokeStyle = "rgba(255,255,255,0.85)";
        g.lineWidth = 1.6;
        g.stroke();
      }
      if (this.lazerUc) {
        const u = this.lazerUc;
        g.globalAlpha = solma(u.bitis, u.havada ? 0 : 150, u.havada ? 250 : 450);
        parla(16);
        g.fillStyle = renk;
        g.beginPath();
        g.arc(u.x, u.y, 6, 0, Math.PI * 2);
        g.fill();
        g.shadowBlur = 0;
        g.fillStyle = "rgba(255,255,255,0.9)";
        g.beginPath();
        g.arc(u.x, u.y, 2.4, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
      g.shadowBlur = 0;
      // Basılıyken iz ya da uç duruyorsa yeni hareket çizdirir; yalnız sönme sürerken kare kare ilerlenir.
      const soniyor = this.lazerIzler.some((iz) => iz.bitis != null) || (this.lazerUc && this.lazerUc.bitis != null);
      if (soniyor) this.lazerKare = requestAnimationFrame(kare);
      // Her şey söndü: tuvalin piksellerini bırak (sonraki kullanımda lazerTuvali yeniden boyutlandırır).
      else if (!this.lazerIzler.length && !this.lazerUc) { c.width = 0; c.height = 0; }
    };
    this.lazerKare = requestAnimationFrame(kare);
  }
}

// ---- birleşik geri al adımı (v118) ----
// Bir adım sayfanın üç katmanını birden tutar: mürekkep, nesneler (yazı kutusu, fotoğraf, çıkartma,
// post-it, bant, onay kutusu, ses notu) ve buzlu örtüler. Eskiden yalnız mürekkep tutuluyordu;
// fotoğraf taşımak ya da silmek Geri Al'a girmiyordu. Çizgiler paylaşılır (yerinde değişmezler,
// düzenleme önce kopyalar: beginSelectionEdit); nesneler kopyalanır, çünkü sürüklerken ve yazarken
// yerinde değişiyorlar. Görsellerin dosyası (blob) kopyalanmaz: yalnız kimliği durur, temizlikten
// editör korur (store.varlikKoru).

/** Sayfanın şimdiki hâli, geri al yığınına konacak biçimde. */
export function sayfaAnligi(page) {
  return {
    strokes: (page.strokes || []).slice(),
    objects: structuredClone(page.objects || []),
    covers: structuredClone(page.covers || []),
    // Sayfa yorumları (yorumlar.js): Geri Al yorum eklemeyi / silmeyi / taşımayı da geri alsın.
    yorumlar: structuredClone(page.yorumlar || [])
  };
}

/**
 * Adımı sayfaya geri yükler. Nesne ya da örtü değiştiyse true döner (editör katmanları yeniden kursun).
 * Değişmediyse sayfadaki nesne dizileri olduğu gibi kalır: açık pencereler (yazı tipi, bulanıklık) eski
 * nesneye bağlı kalmasın. Eski biçim (düz çizgi dizisi) yalnız mürekkebi taşır.
 */
export function anligiYukle(page, anlik) {
  if (Array.isArray(anlik)) { page.strokes = anlik; return false; }
  page.strokes = anlik.strokes || [];
  let degisti = false;
  if (anlik.objects && JSON.stringify(page.objects || []) !== JSON.stringify(anlik.objects)) { page.objects = anlik.objects; degisti = true; }
  if (anlik.covers && JSON.stringify(page.covers || []) !== JSON.stringify(anlik.covers)) { page.covers = anlik.covers; degisti = true; }
  // Yorumu olmayan adım (eski adım ya da boş liste) eski sayfa biçimine döner: alan kalkar.
  if (anlik.yorumlar && JSON.stringify(page.yorumlar || []) !== JSON.stringify(anlik.yorumlar)) {
    if (anlik.yorumlar.length) page.yorumlar = anlik.yorumlar; else delete page.yorumlar;
    degisti = true;
  }
  return degisti;
}

/** Değişiklikten ÖNCE çağrılır: sayfanın şimdiki hâli geçmişe girer, ileri al temizlenir. Tuval gerekmez. */
export function gecmiseEkle(gecmis, page) {
  const anlik = sayfaAnligi(page);
  gecmis.undo.push(anlik);
  if (gecmis.undo.length > HISTORY_LIMIT) gecmis.undo.shift();
  gecmis.redo = [];
  return anlik;
}

/** Geçmişte duran nesnelerin görsel kimlikleri (temizlik bunları silmesin). */
export function gecmisVarliklari(gecmis, hedef = new Set()) {
  for (const anlik of [...gecmis.undo, ...gecmis.redo]) {
    if (!anlik || Array.isArray(anlik)) continue;
    for (const o of anlik.objects || []) if (o && o.asset) hedef.add(o.asset);
  }
  return hedef;
}

function round(p) {
  const r = [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10, Math.round(p[2] * 100) / 100];
  if (p[3] != null) r.push(Math.round(p[3] * 100) / 100);   // kurşun kalemin eğimi (radyan)
  return r;
}

/**
 * Kalemin kâğıtla açısı (radyan; π/2 dik, 0 yatık) ya da bilinmiyorsa null.
 * altitudeAngle (Safari/Chrome) ve tiltX/tiltY (eski iPadOS Safari) ikisi de okunur; birini
 * varsayılan değerle (π/2, 0) dolduran tarayıcı da olduğu için en yatık olanı alınır.
 */
export function egimAcisi(e) {
  let a = null;
  // Ucu kâğıda değen kalem tam yatamaz (en az ~10°): 0 açı ve ±90° eğim "bilgi yok" demek.
  // WebKit eğimi verilmeyen olayda tiltX'i 90 bildiriyor; bu "yatık" sayılsaydı her çizgi gölgelenirdi.
  if (typeof e.altitudeAngle === "number" && Number.isFinite(e.altitudeAngle) && e.altitudeAngle > 0.02) a = e.altitudeAngle;
  const tx = Number(e.tiltX) || 0, ty = Number(e.tiltY) || 0;
  if ((tx || ty) && Math.abs(tx) < 89.5 && Math.abs(ty) < 89.5) {
    const tan = Math.hypot(Math.tan((Math.min(89.9, Math.abs(tx)) * Math.PI) / 180), Math.tan((Math.min(89.9, Math.abs(ty)) * Math.PI) / 180));
    const b = Math.atan2(1, tan);
    a = a == null ? b : Math.min(a, b);
  }
  if (a == null) return null;
  return Math.max(0, Math.min(Math.PI / 2, a));
}

// Eğimle gölgeleme eşikleri (kalemin kâğıtla açısı). El yazısında kalem ~40–60° tutulur, yatık
// yazanlarda 30–35°'ye iner: gölge ancak ~29°'nin altında başlıyor ki yazarken çizgi kalınlaşmasın;
// 14°'de tam gölge.
const EGIM_BASLA = 0.5;
const EGIM_TAM = 0.25;
const GOLGE_GENIS = 7;   // tam gölgede çizgi bu kadar kat genişler

/** 0 (normal çizgi) – 1 (tam yatık, en geniş ve açık gölge). */
function golgeOrani(a) {
  if (a == null) return 0;
  return Math.max(0, Math.min(1, (EGIM_BASLA - a) / (EGIM_BASLA - EGIM_TAM)));
}

/** Eğimle gölgeleyen kurşun kalem çizgisi mi (en az bir noktası gölge eşiğinin altında). */
function egimliKursun(stroke) {
  return stroke.tool === "pencil" && stroke.points.some((p) => p[3] != null && p[3] < EGIM_BASLA);
}

/** Silgi ve isabet için çizginin yarı kalınlığı: gölgeleyen kurşunda ve boya uçlarında görünen en geniş yeri. */
function cizgiYariGenisligi(stroke) {
  if (stroke.tool === "sulu" || stroke.tool === "yagli") return boyaYariGenisligi(stroke);
  if (!egimliKursun(stroke)) return stroke.width / 2;
  let enYatik = Math.PI / 2;
  for (const p of stroke.points) if (p[3] != null && p[3] < enYatik) enYatik = p[3];
  return (stroke.width * (1 + GOLGE_GENIS * (Math.ceil(golgeOrani(enYatik) * 8) / 8))) / 2;
}

function styleFor(ctx, stroke) {
  ctx.lineCap = stroke.tool === "highlighter" ? "butt" : "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = stroke.color;
  const base = stroke.tool === "highlighter" ? 0.42 : stroke.tool === "pencil" ? 0.93 : 1;
  ctx.globalAlpha = stroke.alpha != null ? base * stroke.alpha : base;
  ctx.globalCompositeOperation = stroke.tool === "highlighter" && carpimTuvalleri.has(ctx.canvas) ? "multiply" : "source-over";
}

// Kâğıdı da içeren tuvaller (dışa aktarma, görüntü al): fosforlu orada çarpma (multiply) ile çizilir,
// altındaki yazı koyu kalır. Editörde ayrı fosforlu tuvali CSS ile aynı işi yapıyor.
const carpimTuvalleri = new WeakSet();
export function vurguCarpimIsaretle(canvas) { if (canvas) carpimTuvalleri.add(canvas); }

/** Sayfanın düz kâğıdı açık renk mi (fosforlu çarpma karışımı için)? PDF ve şablon açık sayılır. */
export function acikKagit(page) {
  if (!page || page.pdf || page.templateAsset || !page.bg) return true;
  const t = String(page.bg).replace("#", "");
  const n = t.length === 3 ? t.split("").map((c) => c + c).join("") : t.slice(0, 6);
  if (!/^[0-9a-f]{6}$/i.test(n)) return true;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55;
}

function baseWidth(stroke) {
  return stroke.tool === "highlighter" ? stroke.width * 2.4 : stroke.width;
}

function widthAt(stroke, pressure) {
  const w = baseWidth(stroke);
  if (!stroke.pressure || stroke.tool === "highlighter") return w;
  return w * (0.6 + pressure * 0.8);
}

/** Noktaların tam üstünden geçen yumuşak eğri (Catmull-Rom -> Bezier). El yazısı köşeli görünmez. */
function curveThrough(ctx, pts, move) {
  if (move) ctx.moveTo(pts[0][0], pts[0][1]);
  else ctx.lineTo(pts[0][0], pts[0][1]);
  if (pts.length === 2) { ctx.lineTo(pts[1][0], pts[1][1]); return; }
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    ctx.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6,
      p2[0], p2[1]);
  }
}

function tracePath(ctx, pts) {
  ctx.beginPath();
  curveThrough(ctx, pts, true);
}

/** Basınçlı çizgi: dilim dilim değil, tek parça dolgu. Kalınlık yumuşak değişir, uçlar incelir. */
// ---------- desen kalemi ----------
//
// Çizginin boyunca aynı şekil (kalp, yıldız, damla…) aralıklarla basılıyor.
// "ozel:<dosya>" ise kullanıcının içe aktardığı görsel fırça olarak basılıyor.
export const DESENLER = [["kalp", "Kalp"], ["yildiz", "Yıldız"], ["damla", "Damla"], ["nokta", "Nokta"], ["cicek", "Çiçek"], ["yaprak", "Yaprak"]];

function desenYolu(ad, p = new Path2D()) {
  if (ad === "kalp") { p.moveTo(0, 0.35); p.bezierCurveTo(-0.9, -0.25, -0.45, -0.95, 0, -0.45); p.bezierCurveTo(0.45, -0.95, 0.9, -0.25, 0, 0.35); }
  else if (ad === "yildiz") { for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.42 : 1, a = -Math.PI / 2 + (i * Math.PI) / 5; i ? p.lineTo(Math.cos(a) * r, Math.sin(a) * r) : p.moveTo(Math.cos(a) * r, Math.sin(a) * r); } p.closePath(); }
  else if (ad === "damla") { p.moveTo(0, -1); p.bezierCurveTo(0.35, -0.45, 0.7, 0, 0.7, 0.3); p.arc(0, 0.3, 0.7, 0, Math.PI); p.bezierCurveTo(-0.7, 0, -0.35, -0.45, 0, -1); }
  else if (ad === "cicek") { for (let i = 0; i < 5; i++) { const a = (i * 2 * Math.PI) / 5; p.moveTo(Math.cos(a) * 0.5 + 0.42, Math.sin(a) * 0.5); p.arc(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.42, 0, Math.PI * 2); } }
  else if (ad === "yaprak") { p.moveTo(-1, 0); p.quadraticCurveTo(0, -0.62, 1, 0); p.quadraticCurveTo(0, 0.62, -1, 0); }
  else p.arc(0, 0, 0.6, 0, Math.PI * 2);
  return p;
}
const desenYollari = new Map();
const ozelFircalar = new Map();   // dosya kimliği -> HTMLImageElement | "yukleniyor"
let desenYuklendi = null;
/** Özel fırça görseli yüklenince çizimleri yenilemek için (editör bağlar). */
export function desenYenilemeBagla(fn) { desenYuklendi = fn; }

function ozelFirca(id) {
  const kayit = ozelFircalar.get(id);
  if (kayit && kayit !== "yukleniyor") return kayit;
  if (!kayit) {
    ozelFircalar.set(id, "yukleniyor");
    store.assetURL(id).then((url) => {
      if (!url) return;
      const img = new Image();
      img.onload = () => { ozelFircalar.set(id, img); if (desenYuklendi) desenYuklendi(); };
      img.src = url;
    }).catch(() => {});
  }
  return null;
}

/** İçe aktarılan fırçanın kaydı (Procreate fırçası kalem rengine boyanır, kendi aralığı var). */
function fircaKaydi(id) {
  return (store.settings.ozelFircalar || []).find((f) => f.asset === id) || null;
}
const boyaliFircalar = new Map();   // "id|renk" -> tuval
function boyaliFirca(img, id, renk) {
  const anahtar = id + "|" + renk;
  let c = boyaliFircalar.get(anahtar);
  if (c) return c;
  c = document.createElement("canvas");
  c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height;
  const g = c.getContext("2d");
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = renk;
  g.fillRect(0, 0, c.width, c.height);
  if (boyaliFircalar.size > 64) boyaliFircalar.delete(boyaliFircalar.keys().next().value);
  boyaliFircalar.set(anahtar, c);
  return c;
}

function desenCiz(ctx, stroke) {
  const pts = stroke.points;
  if (!pts.length) return;
  const boy = Math.max(3, stroke.width);           // şeklin yarıçapı (sayfa birimi)
  const ad = stroke.desen || "kalp";
  const kayit = ad.startsWith("ozel:") ? fircaKaydi(ad.slice(5)) : null;
  // Procreate aralığı fırça çapının katı (0.02–3); bizim varsayılan 1.15 çap.
  // Taban çapa bağlı (boyun çeyreği): canlı çizgi her karede baştan çiziliyor, aralık 0.02 çapta
  // uzun bir çizgi kare başına binlerce drawImage olurdu.
  const aralik = kayit && kayit.aralik ? Math.max(boy * 0.25, 0.6, boy * 2 * kayit.aralik) : boy * (stroke.desen === "nokta" ? 1.9 : 2.3);
  const hamOzel = ad.startsWith("ozel:") ? ozelFirca(ad.slice(5)) : null;
  if (ad.startsWith("ozel:") && !hamOzel) return;
  const ozel = hamOzel && kayit && kayit.boyanir ? boyaliFirca(hamOzel, ad.slice(5), stroke.color || "#172A45") : hamOzel;
  // Vektör dışa aktarmada (kayıt tuvali) şekil her basışta doğrudan ctx'e yol olarak çizilir.
  if (!ozel && !vektorKipi && !desenYollari.has(ad)) desenYollari.set(ad, desenYolu(ad));
  const yol = ozel || vektorKipi ? null : desenYollari.get(ad);
  const donsun = ad === "damla" || ad === "yaprak";
  ctx.save();
  ctx.globalAlpha = (stroke.alpha != null ? stroke.alpha : 1) * (kayit && kayit.opaklik ? Math.max(0.05, Math.min(1, kayit.opaklik)) : 1);
  ctx.fillStyle = stroke.color;
  const bas = (x, y, aci, sira) => {
    ctx.save();
    ctx.translate(x, y);
    if (donsun) ctx.rotate(aci + (ad === "damla" ? Math.PI / 2 : 0));
    else if (ad === "yildiz" || ad === "cicek") ctx.rotate(sira * 0.5);
    if (ozel) {
      const k = (boy * 2) / Math.max(ozel.width, ozel.height);
      ctx.drawImage(ozel, (-ozel.width * k) / 2, (-ozel.height * k) / 2, ozel.width * k, ozel.height * k);
    } else {
      ctx.scale(boy, boy);
      if (yol) ctx.fill(yol);
      else { ctx.beginPath(); desenYolu(ad, ctx); ctx.fill(); }
    }
    ctx.restore();
  };
  // Yol boyunca eşit aralıklarla bas
  let kalan = 0, sira = 0;
  bas(pts[0][0], pts[0][1], 0, sira++);
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const uz = Math.hypot(x1 - x0, y1 - y0);
    if (!uz) continue;
    const aci = Math.atan2(y1 - y0, x1 - x0);
    let d = aralik - kalan;
    while (d <= uz) {
      const t = d / uz;
      bas(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, aci, sira++);
      d += aralik;
    }
    kalan = uz - (d - aralik);
  }
  ctx.restore();
}

/** Değişken kalınlıklı uçlar: basınçlı jel, dolma (eğik uç) ve fırça. */
const DEGISKEN_UC = new Set(["dolma", "firca"]);
const DOLMA_ACI = (40 * Math.PI) / 180;   // uç açısı: sağa yatık italik uç

function drawPressureStroke(ctx, stroke) {
  ctx.fillStyle = stroke.color;
  if (path2dVar()) {
    const imza = stroke.tool + "|" + stroke.width + "|" + !!stroke.pressure + "|" + stroke.ucAci;
    const y = onbellekliYol(stroke, "basinc", imza, () => {
      const yollar = { govde: new Path2D(), bas: new Path2D(), son: new Path2D() };
      basincliYol(stroke, yollar);
      return yollar;
    });
    ctx.fill(y.govde);
    ctx.fill(y.bas);
    ctx.fill(y.son);
    return;
  }
  const yollar = { govde: ctx, bas: ctx, son: ctx };
  ctx.beginPath();
  basincliYol(stroke, yollar, () => { ctx.fill(); ctx.beginPath(); });
  ctx.fill();
}

/**
 * Değişken kalınlıklı çizginin dış hattı: gövde (tek parça dolgu) ve iki uçta yuvarlak.
 * yollar: { govde, bas, son } (Path2D ya da ctx); ara(): ctx'e doğrudan çizerken parçalar arasında dolgu.
 */
function basincliYol(stroke, yollar, ara) {
  const pts = stroke.points;
  const n = pts.length;
  const rad = new Array(n);
  const ort = (i, k0) => {
    let sum = 0, count = 0;
    for (let k = Math.max(0, i - k0); k <= Math.min(n - 1, i + k0); k++) { sum += pts[k][2] == null ? 0.5 : pts[k][2]; count++; }
    return sum / count;
  };
  const yon = (i, k0) => {
    const a = pts[Math.max(0, i - k0)], b = pts[Math.min(n - 1, i + k0)];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  };
  const w = baseWidth(stroke);
  const basincVar = pts.some((p) => p[2] != null && Math.abs(p[2] - 0.5) > 0.02);
  // Aynalanmış dolma çizgisi kendi uç açısını taşır (bkz. aynala); yoksa sabit 40°.
  const dolmaAci = Number.isFinite(stroke.ucAci) ? (stroke.ucAci * Math.PI) / 180 : DOLMA_ACI;
  for (let i = 0; i < n; i++) {
    if (stroke.tool === "dolma") {
      // Eğik uç: çizgi uca dik gidince kalın, uç yönünde gidince ince (hat sanatı gibi).
      const dik = Math.abs(Math.sin(yon(i, 2) - dolmaAci));
      rad[i] = (w * (0.2 + 0.8 * dik) * (basincVar ? 0.8 + ort(i, 2) * 0.45 : 1)) / 2;
    } else if (stroke.tool === "firca") {
      // Fırça: bastıkça belirgin genişler; basınç yoksa hızlı çizgi incelir.
      let k = basincVar ? 0.25 + ort(i, 2) * 1.15 : 0.85;
      if (!basincVar && i > 0) {
        const adim = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        k *= Math.min(1.25, Math.max(0.45, 1.35 - adim / (w * 1.6)));
      }
      rad[i] = (w * k) / 2;
    } else {
      rad[i] = widthAt(stroke, ort(i, 3)) / 2;
    }
  }
  if (stroke.tool === "firca" && n > 2) {
    // Fırçada kalınlık yumuşak değişsin (titreşen kenar olmasın).
    const yumusak = rad.slice();
    for (let i = 1; i < n - 1; i++) yumusak[i] = (rad[i - 1] + rad[i] * 2 + rad[i + 1]) / 4;
    for (let i = 0; i < n; i++) rad[i] = yumusak[i];
  }
  const firca = stroke.tool === "firca";
  const taper = firca ? Math.min(12, Math.floor(n / 3)) : Math.min(5, Math.floor(n / 4));
  for (let i = 0; i < taper; i++) {
    const f = firca ? 0.12 + 0.88 * Math.sin((i / taper) * Math.PI / 2) : 0.5 + 0.5 * (i / taper);
    rad[i] *= f;
    rad[n - 1 - i] *= f;
  }
  const left = [];
  const right = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0];
    let dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (!len) { dx = 1; dy = 0; } else { dx /= len; dy /= len; }
    left.push([pts[i][0] - dy * rad[i], pts[i][1] + dx * rad[i]]);
    right.push([pts[i][0] + dy * rad[i], pts[i][1] - dx * rad[i]]);
  }
  right.reverse();
  curveThrough(yollar.govde, left, true);
  curveThrough(yollar.govde, right, false);
  yollar.govde.closePath();
  if (ara) ara();
  yollar.bas.arc(pts[0][0], pts[0][1], rad[0], 0, Math.PI * 2);
  if (ara) ara();
  yollar.son.arc(pts[n - 1][0], pts[n - 1][1], rad[n - 1], 0, Math.PI * 2);
}

// ---- kaligrafi ucu (düz kesik uç) ----
// Uç, sabit açılı ince bir dikdörtgen: genişliği kalınlık, ince kenarı kalınlık × (1 − kontrast).
// Çizgi, ucun yol boyunca süpürdüğü alan: her iki örnek arasında iki dikdörtgenin dışbükey zarfı.
// Bütün zarflar aynı yönde (saat yönü tersine) tek yola eklenip TEK dolguyla boyanır: üst üste binen
// parçalar saydam renkte koyulaşmaz (nonzero dolgu birleşimi bir kez boyar). Uçlar ucun kendisi gibi
// düz kesik biter. Dolma kalemin aksine uç açısı ve kontrast kullanıcının (Kalem > Kaligrafi).
export const KALIGRAFI_VARSAYILAN = { aci: 40, kontrast: 0.85 };
const aciNormal = (a) => ((a % 180) + 180) % 180;

/** Çizginin uç açısı (derece, 0–180) ve kontrastı (0–0.95); çizgide yoksa ayardan, o da yoksa varsayılan. */
export function kaligrafiAyari(stroke) {
  const a = ayarlar().kaligrafi || {};
  const s = stroke || {};
  const aci = Number.isFinite(s.ucAci) ? s.ucAci : Number.isFinite(a.aci) ? a.aci : KALIGRAFI_VARSAYILAN.aci;
  const k = Number.isFinite(s.kontrast) ? s.kontrast : Number.isFinite(a.kontrast) ? a.kontrast : KALIGRAFI_VARSAYILAN.kontrast;
  return { aci: aciNormal(aci), kontrast: Math.min(0.95, Math.max(0, k)) };
}

/** Dışbükey zarf (monoton zincir); hep saat yönünün tersine (y aşağı ekranda: matematik yönü). */
function disbukeyZarf(noktalar) {
  const p = noktalar.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const capraz = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const alt = [], ust = [];
  for (const q of p) { while (alt.length >= 2 && capraz(alt[alt.length - 2], alt[alt.length - 1], q) <= 0) alt.pop(); alt.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (ust.length >= 2 && capraz(ust[ust.length - 2], ust[ust.length - 1], q) <= 0) ust.pop(); ust.push(q); }
  alt.pop(); ust.pop();
  return alt.concat(ust);
}

/** Çizginin kaligrafi ölçüleri: uç yönü, kalınlıklar, basınç, örnek aralığı ve önbellek imzası. */
function kaligrafiOlcu(stroke) {
  const pts = stroke.points;
  const { aci, kontrast } = kaligrafiAyari(stroke);
  const W = baseWidth(stroke);
  const r = (aci * Math.PI) / 180;
  const ux = Math.cos(r), uy = Math.sin(r);   // ucun kesik kenarı
  // Basınç (ayar açıksa) ±2 noktalık ortalamayla: sensör titremesi kenarı dalgalandırmasın.
  const basincVar = !!stroke.pressure && pts.some((p) => p[2] != null && Math.abs(p[2] - 0.5) > 0.02);
  return { ux, uy, vx: -uy, vy: ux, W, ince: Math.max(0.3, W * (1 - kontrast)), basincVar,
    adim: Math.max(0.35, Math.min(1.5, W * 0.2)), imza: aci + "|" + kontrast + "|" + W + "|" + basincVar };
}

/** i. noktanın kaligrafide kullanılan basıncı (basınç açıksa ±2 noktalık ortalama). */
function kaligrafiBasinci(pts, i, basincVar) {
  if (!basincVar) return pts[i][2] == null ? 0.5 : pts[i][2];
  let t = 0, k = 0;
  for (let j = Math.max(0, i - 2); j <= Math.min(pts.length - 1, i + 2); j++) { t += pts[j][2] == null ? 0.5 : pts[j][2]; k++; }
  return t / k;
}

/** (x, y) örneğindeki uç dikdörtgeni (4 köşe). */
function kaligrafiUcu(o, x, y, p) {
  const k = o.basincVar ? 0.7 + p * 0.6 : 1;
  const hu = (o.W * k) / 2, hv = (o.ince * k) / 2;
  const { ux, uy, vx, vy } = o;
  return [[x + ux * hu + vx * hv, y + uy * hu + vy * hv], [x - ux * hu + vx * hv, y - uy * hu + vy * hv],
    [x - ux * hu - vx * hv, y - uy * hu - vy * hv], [x + ux * hu - vx * hv, y + uy * hu - vy * hv]];
}

/**
 * i. ile i+1. nokta arasındaki eğri parçası (curveThrough ile aynı Catmull-Rom), `o.adim` aralıkla
 * örneklenir; her örneğin ucu bir öncekiyle dışbükey zarfa bağlanır. `onceki`: bir önceki örneğin ucu.
 * Parça yalnız pts[i-2 … i+3]'e bakar: canlı çizgide son 3 parçadan öncesi bir daha değişmez (önbellek).
 * Dönüş: bu parçanın son ucu (sonraki parçanın `onceki`si).
 */
function kaligrafiParcasi(o, pts, i, onceki, zarfa, uca) {
  const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
  const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
  const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
  const b1 = kaligrafiBasinci(pts, i, o.basincVar), b2 = kaligrafiBasinci(pts, i + 1, o.basincVar);
  const n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / o.adim));
  let son = onceki;
  for (let k = 1; k <= n; k++) {
    const t = k / n, u = 1 - t;
    const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    const uc = kaligrafiUcu(o, a * p1[0] + b * c1x + c * c2x + d * p2[0], a * p1[1] + b * c1y + c * c2y + d * p2[1], b1 + (b2 - b1) * t);
    if (uca) uca(uc);
    const z = disbukeyZarf(son.concat(uc));
    if (z.length >= 3) zarfa(z);
    son = uc;
  }
  return son;
}

/** Kaligrafi çizgisinin her örnekteki uç dikdörtgenleri ve süpürülen zarflar (test ve önbelleksiz çizim). */
export function kaligrafiParcalari(stroke) {
  const pts = stroke.points;
  const o = kaligrafiOlcu(stroke);
  const ilk = kaligrafiUcu(o, pts[0][0], pts[0][1], kaligrafiBasinci(pts, 0, o.basincVar));
  const uclar = [ilk], zarflar = [];
  if (pts.length === 1) zarflar.push(disbukeyZarf(ilk));
  let son = ilk;
  for (let i = 0; i < pts.length - 1; i++) son = kaligrafiParcasi(o, pts, i, son, (z) => zarflar.push(z), (u) => uclar.push(u));
  return { uclar, zarflar, genislik: o.W, ince: o.ince };
}

function zarfiYolaEkle(yol, z) {
  yol.moveTo(z[0][0], z[0][1]);
  for (let i = 1; i < z.length; i++) yol.lineTo(z[i][0], z[i][1]);
  yol.closePath();
}

// ---- çizgi yolu önbelleği ----
// Canlı çizerken her pointermove'da sayfanın bütün çizgileri yeniden çiziliyor (redrawWithLive).
// Kaligrafi (yeniden örnekleme + her örnek çiftine dışbükey zarf) ve değişken kalınlıklı uçların
// (dolma, fırça, basınçlı kalem, gölgeleyen kurşun) dış hattı her seferinde baştan hesaplanıyordu.
// Yol sayfa biriminde Path2D olarak saklanır (ölçek/yakınlaştırma çizimde ctx dönüşümüyle uygulanır,
// sonuç önbelleksiz çizimle piksel piksel aynı). Anahtar `points` dizisi: koyu sayfa ve soluk çizim
// için yapılan {...stroke} kopyaları aynı diziyi taşır. Kaydedilen çizgiler değişmez (düzenleme yeni
// dizi üretir); canlı çizgide dizi yalnız sona eklenerek büyür. İmza (uç, kalınlık, açı…) ya da
// nokta sayısı/son nokta değişince yol yeniden kurulur.
const yolOnbellegi = new WeakMap();
// Vektör dışa aktarma (vektor-pdf.js kayıt tuvali) Path2D'yi okuyamaz: o sırada yollar doğrudan ctx'e çizilir
// ve önbelleğe dokunulmaz (drawStrokeVektor eşzamanlı; arada başka çizim araya giremez).
let vektorKipi = false;
const path2dVar = () => !vektorKipi && typeof Path2D !== "undefined";

/** Çizgiyi Path2D kullanmadan çizer: kayıt tuvali (vektör PDF / SVG) her yolu komut komut alır. */
export function drawStrokeVektor(ctx, stroke) {
  vektorKipi = true;
  try { drawStroke(ctx, stroke); } finally { vektorKipi = false; }
}

/** Dışa aktarmadan önce: çizgilerde kullanılan özel (içe aktarılan) fırça görselleri yüklensin. */
export async function ozelFircalariYukle(strokes) {
  const idler = new Set();
  for (const s of strokes || []) if (s.tool === "desen" && String(s.desen || "").startsWith("ozel:")) idler.add(s.desen.slice(5));
  for (const id of idler) {
    for (let i = 0; i < 40 && !ozelFirca(id); i++) await new Promise((r) => setTimeout(r, 50));
  }
}

/** Bütün çizgiye bağlı yol: imza, nokta sayısı ve son nokta aynıysa önbellekten. */
function onbellekliYol(stroke, tur, imza, uret) {
  const pts = stroke.points, n = pts.length;
  const c = yolOnbellegi.get(pts);
  if (c && c.tur === tur && c.imza === imza && c.n === n && c.son === pts[n - 1]) return c.deger;
  const deger = uret();
  yolOnbellegi.set(pts, { tur, imza, n, son: pts[n - 1], deger });
  return deger;
}

/**
 * Kaligrafi yolu (Path2D). Parçalar artımlı eklenir: kalıcı kısım (son 3 parça hariç) bir kez
 * hesaplanır, her harekette yalnız sondaki değişebilen parçalar yeniden kurulur.
 */
function kaligrafiYolu(stroke) {
  const pts = stroke.points, n = pts.length;
  // Canlı çizimde sondaki tahmini noktalar (redrawWithLive) yalnız değişen kısma girer, kalıcıya girmez.
  const k = stroke.tahminSayisi || 0, nG = n - k;
  const o = kaligrafiOlcu(stroke);
  let c = yolOnbellegi.get(pts);
  if (!k && c && c.tur === "kaligrafi" && c.imza === o.imza && !c.k && c.n === n && c.son === pts[n - 1]) return c.yol;
  // Önceki hesaptan beri dizi yalnız sona eklenerek mi büyüdü? Değilse baştan.
  if (!c || c.tur !== "kaligrafi" || c.imza !== o.imza || c.n > nG || c.ilk !== pts[0] || pts[c.n - 1] !== c.son) {
    c = { tur: "kaligrafi", imza: o.imza, ilk: pts[0], sabit: 0, sabitYol: new Path2D(), sonUc: null, n: 0, son: null, yol: null };
    yolOnbellegi.set(pts, c);
  }
  // İlk ucun basıncı ilk 3 noktanın ortalaması: kalıcı parça yokken her seferinde yeniden.
  if (c.sabit === 0) c.sonUc = kaligrafiUcu(o, pts[0][0], pts[0][1], kaligrafiBasinci(pts, 0, o.basincVar));
  // i. parça pts[i+3]'e kadar bakar: n noktada 0 … n−4 arası parçalar bir daha değişmez.
  const sabitHedef = Math.max(0, nG - 3);
  const sabitEkle = (z) => zarfiYolaEkle(c.sabitYol, z);
  while (c.sabit < sabitHedef) { c.sonUc = kaligrafiParcasi(o, pts, c.sabit, c.sonUc, sabitEkle); c.sabit++; }
  let yol = c.sabitYol;
  if (c.sabit < n - 1) {
    yol = new Path2D(c.sabitYol);
    const ekle = (z) => zarfiYolaEkle(yol, z);
    let son = c.sonUc;
    for (let i = c.sabit; i < n - 1; i++) son = kaligrafiParcasi(o, pts, i, son, ekle);
  }
  c.n = nG; c.son = pts[nG - 1]; c.k = k; c.yol = yol;
  return yol;
}

function kaligrafiCiz(ctx, stroke) {
  ctx.fillStyle = stroke.color;
  if (path2dVar()) { ctx.fill(kaligrafiYolu(stroke), "nonzero"); return; }
  const { zarflar } = kaligrafiParcalari(stroke);
  ctx.beginPath();
  for (const z of zarflar) zarfiYolaEkle(ctx, z);
  ctx.fill("nonzero");
}

// ---- sulu boya, sim ve yağlı boya (2 Ara, P1 1.3) ----
// Üçü de çizgi yolu önbelleğini (onbellekliYol) kullanır; Path2D yoksa aynı yol doğrudan ctx'e çizilir.
// Rastgelelik (sim parıltısı, yağlı boyanın kenarı ve kıl izleri) Math.random değil: her noktanın KOMŞULARINA
// GÖRE farkından (dx, dy, basınç) türetilen tohumla. Böylece çizgi her çizimde, dışa aktarmada ve küçük
// resimde aynı görünür; taşınınca deseni de taşınır, silgi bir parçasını kesince kalan parça değişmez.
// Sim ve yağlı boya kayıtta sadeleştirilmez (finishLive): sadeleştirme noktaları değiştirip kalem kalkınca
// parıltıları/kenarı yeniden dağıtırdı (çizilirken görülen desen kalkışta "zıplardı"). Sulu boya da:
// sadeleştirme basıncı yok sayıyor (düz çizgide 60 nokta → 2), basınçla değişen kalınlık ve uç incelmesi
// kalkışta kayboluyordu.

/** Boyama uçları: üstünden gidip gelmek boyamaktır; karalama silmez, basılı tutunca şekle dönmez. */
export const BOYA_UCLARI = new Set(["sulu", "yagli"]);
/** Kayıtta sadeleştirilmeyen uçlar (desen ya da basınçla kalınlık noktalara bağlı). */
const SADELESTIRILMEZ = new Set(["sim", "yagli", "sulu"]);

/** Tamsayıları karıştıran küçük karma (FNV + karıştırma); aynı girdi her zaman aynı 32 bit. */
function karma(...degerler) {
  let h = 2166136261;
  for (const d of degerler) { h ^= d | 0; h = Math.imul(h, 16777619); h ^= h >>> 13; }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}
/** Tohumlu sözde rastgele (mulberry32): [0, 1). */
function tohumlu(tohum) {
  let a = tohum >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const q10 = (v) => Math.round(v * 10);
const q100 = (v) => Math.round((v == null ? 0.5 : v) * 100);
/** i. noktanın yerel tohumu: komşularına göre farkı ve basıncı (konumdan bağımsız). */
function noktaTohumu(pts, i, ek = 0) {
  const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[Math.min(pts.length - 1, i + 1)];
  return karma(q10(b[0] - a[0]), q10(b[1] - a[1]), q10(c[0] - b[0]), q10(c[1] - b[1]), q100(b[2]), ek);
}

/** Rengi (hex ya da koyu sayfa eşlemesinin rgb()'si) hedef renge t oranında karıştırır ("rgb(...)"); okunamazsa rengin kendisi. */
function renkKaris(hex, hedef, t) {
  const coz = (c) => {
    const m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i.exec(String(c || "").trim());
    if (m) return [+m[1], +m[2], +m[3]];
    const s = String(c || "").replace("#", "");
    const n = s.length === 3 ? s.split("").map((x) => x + x).join("") : s.slice(0, 6);
    return /^[0-9a-f]{6}$/i.test(n) ? [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16)) : null;
  };
  const a = coz(hex), b = coz(hedef);
  if (!a || !b) return hex;
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",")})`;
}

/** Noktanın birim normali (±k komşudan). */
function normalAt(pts, i, k) {
  const n = pts.length;
  const a = pts[Math.max(0, i - k)], b = pts[Math.min(n - 1, i + k)];
  let dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (!len) { dx = 1; dy = 0; } else { dx /= len; dy /= len; }
  return [-dy, dx];
}

/** Sol ve sağ yarıçapı ayrı kapalı hat: sol kenar ileri, sonda yarım daire, sağ kenar geri, başta yarım daire. */
function serbestHat(yol, pts, radSol, radSag, k) {
  const n = pts.length;
  const sol = [], sag = [];
  for (let i = 0; i < n; i++) {
    const [nx, ny] = normalAt(pts, i, k);
    sol.push([pts[i][0] + nx * radSol[i], pts[i][1] + ny * radSol[i]]);
    sag.push([pts[i][0] - nx * radSag[i], pts[i][1] - ny * radSag[i]]);
  }
  sag.reverse();
  const son = pts[n - 1], bas = pts[0];
  curveThrough(yol, sol, true);
  yol.arc(son[0], son[1], (radSol[n - 1] + radSag[n - 1]) / 2, Math.atan2(sol[n - 1][1] - son[1], sol[n - 1][0] - son[0]), Math.atan2(sag[0][1] - son[1], sag[0][0] - son[0]), true);
  curveThrough(yol, sag, false);
  yol.arc(bas[0], bas[1], (radSol[0] + radSag[0]) / 2, Math.atan2(sag[n - 1][1] - bas[1], sag[n - 1][0] - bas[0]), Math.atan2(sol[0][1] - bas[1], sol[0][0] - bas[0]), true);
  yol.closePath();
}

/** Önbellekli yol(lar) ya da (Path2D yoksa) null: çizen işlev o zaman doğrudan ctx'e kurar. */
function boyaYolu(stroke, tur, kur) {
  if (!path2dVar()) return null;
  const imza = tur + "|" + stroke.width + "|" + !!stroke.pressure;
  return onbellekliYol(stroke, tur, imza, kur);
}

// -- sulu boya --
// Saydam yumuşak fırça: gövde ince bir boya katmanı (%30), kenarında pigment birikmesi (kenar çizgisi
// gövdenin yarısı içeride kalacak kadar ince, ikinci kat: dış yarısı açık bir saçak, iç yarısı koyu bir
// kenar), üstünde kâğıda sabit pigment lekeleri (granülasyon). Ayrı çizgiler üst üste binince
// source-over ile koyulaşır (boya katları gibi); tek çizgi kendi üstünden geçince tek dolgu (nonzero).
// Kalınlık hızdan değil yalnız basınçtan: hıza bağlı genişlik iPad'in 240 Hz'inde başka görünürdü.
const SULU_GOVDE = 0.3;
const SULU_KENAR = 0.32;
const SULU_LEKE = 0.9;
const SULU_INCELME = 1.5;   // uç incelmesinin boyu, kalınlık katı

function suluYaricap(stroke) {
  const pts = stroke.points, n = pts.length, w = stroke.width;
  const basincVar = pts.some((p) => p[2] != null && Math.abs(p[2] - 0.5) > 0.02);
  let rad = pts.map((p) => (w * (basincVar ? 0.4 + (p[2] == null ? 0.5 : p[2]) * 0.9 : 0.9)) / 2);
  // İki kez 1-2-1 yumuşatma: sulu fırçanın kenarı basınç titremesini göstermesin.
  for (let gecis = 0; gecis < 2 && n > 2; gecis++) {
    const y = rad.slice();
    for (let i = 1; i < n - 1; i++) y[i] = (rad[i - 1] + rad[i] * 2 + rad[i + 1]) / 4;
    rad = y;
  }
  // Uç incelmesi uzunluğa bağlı (nokta sayısına değil): iki uçtan SULU_INCELME × kalınlık boyunca
  // (en çok çizginin üçte biri). Nokta sayısına bağlıyken 240 Hz'de (Apple Pencil) incelme ~1 px'e
  // sıkışıyordu; sulu boya da sadeleştirilmez (SADELESTIRILMEZ), kalkışta uçlar şişmez.
  if (n < 3) return rad;
  const s = new Array(n);
  s[0] = 0;
  for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const L = s[n - 1];
  const D = Math.min(SULU_INCELME * w, L / 3);
  if (!(D > 0)) return rad;
  for (let i = 0; i < n; i++) {
    const d = Math.min(s[i], L - s[i]);
    if (d >= D) continue;
    rad[i] *= 0.3 + 0.7 * Math.sin((d / D) * Math.PI / 2);
  }
  return rad;
}
/**
 * Sulu / yağlı boyanın görünen en geniş yarı kalınlığı (silgi isabeti, seçim payı). Basınçlı boyada
 * yarıçap genişliğin yarısını aşıyor (sulu en çok 0.65·w + kenar çizgisi, yağlı 0.625·w × %14 kıl ucu);
 * isabet w/2 kalınca silgi görünen kenara değdiği hâlde çizgiyi tutmuyordu.
 */
function boyaYariGenisligi(stroke) {
  const pts = stroke.points, w = stroke.width;
  let pEn = 0, basincVar = false;
  for (const p of pts) {
    const b = p[2] == null ? 0.5 : p[2];
    if (Math.abs(b - 0.5) > 0.02) basincVar = true;
    if (b > pEn) pEn = b;
  }
  if (stroke.tool === "sulu") return (w * (basincVar ? 0.4 + pEn * 0.9 : 0.9)) / 2 + Math.max(0.5, w * 0.09) / 2;
  return ((w * (basincVar ? 0.75 + pEn * 0.5 : 1)) / 2) * 1.14;
}

/** Sim parıltılarının çizgi ekseninden en uzak taşması (yıldızlar dahil; bkz. simNoktalari, simYollari). */
function simTasmasi(stroke) {
  const w = Math.max(0.6, stroke.width);
  let gen = w;
  if (stroke.pressure) for (const p of stroke.points) gen = Math.max(gen, widthAt(stroke, p[2] == null ? 0.5 : p[2]));
  return 0.4 * gen + Math.max(0.24, gen * 0.23) * 2.4;
}

function suluHat(stroke, yol) {
  const rad = suluYaricap(stroke);
  serbestHat(yol, stroke.points, rad, rad, 2);
}

const lekeler = new Map();   // renk -> leke dokusu tuvali
function lekeDokusu(renk) {
  if (typeof document === "undefined") return null;
  let c = lekeler.get(renk);
  if (c) return c;
  c = document.createElement("canvas");
  const K = 96;
  c.width = c.height = K;
  const g = c.getContext("2d");
  if (!g) return null;
  const rnd = tohumlu(424242);
  // Lekeler önce siyah maske olarak (opaklık), sonunda "source-in" ile renge boyanır: renk hex de
  // rgb() de olsa (koyu sayfa eşlemesi) aynı yumuşak leke çıkar.
  const ic = "rgba(0,0,0,1)", dis = "rgba(0,0,0,0)";
  for (let i = 0; i < 60; i++) {
    const x = rnd() * K, y = rnd() * K, r = 3 + rnd() * 10;
    g.globalAlpha = 0.05 + rnd() * 0.13;
    // Kenarları sarmalı (dokunun kenarı dikiş yapmasın): leke dokuz yerde basılır.
    for (const ox of [-K, 0, K]) for (const oy of [-K, 0, K]) {
      const gx = x + ox, gy = y + oy;
      if (gx + r < 0 || gy + r < 0 || gx - r > K || gy - r > K) continue;
      const gr = g.createRadialGradient(gx, gy, 0, gx, gy, r);
      gr.addColorStop(0, ic); gr.addColorStop(1, dis);
      g.fillStyle = gr;
      g.fillRect(gx - r, gy - r, 2 * r, 2 * r);
    }
  }
  g.fillStyle = "#000";
  for (let i = 0; i < K * K * 0.06; i++) {
    g.globalAlpha = 0.06 + rnd() * 0.16;
    g.fillRect(Math.floor(rnd() * K), Math.floor(rnd() * K), 1, 1);
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = "source-in";
  g.fillStyle = renk;
  g.fillRect(0, 0, K, K);
  if (lekeler.size > 24) lekeler.delete(lekeler.keys().next().value);
  lekeler.set(renk, c);
  return c;
}

// Leke deseni tuval (bağlam) ve doku başına bir kez kurulur: her sulu çizgide createPattern + setTransform
// yeniden yapılıyordu (sulu çizgili sayfada her yeniden çizimde çizgi sayısı kadar). Doku renk başına
// önbellekte (lekeler); önbellekten düşen dokunun deseni de WeakMap'te kendiliğinden düşer.
const lekeDesenleri = new WeakMap();   // ctx -> WeakMap(doku tuvali -> CanvasPattern)
function lekeDeseni(ctx, doku) {
  if (!doku || !ctx.createPattern) return null;
  let m = lekeDesenleri.get(ctx);
  if (!m) { m = new WeakMap(); lekeDesenleri.set(ctx, m); }
  let desen = m.get(doku);
  if (desen === undefined) {
    desen = ctx.createPattern(doku, "repeat") || null;
    if (desen && desen.setTransform && typeof DOMMatrix !== "undefined") desen.setTransform(new DOMMatrix([0.5, 0, 0, 0.5, 0, 0]));
    m.set(doku, desen);
  }
  return desen;
}

function suluCiz(ctx, stroke) {
  const a = ctx.globalAlpha;
  const yol = boyaYolu(stroke, "sulu", () => { const y = new Path2D(); suluHat(stroke, y); return y; });
  const kur = () => { ctx.beginPath(); suluHat(stroke, ctx); };
  ctx.fillStyle = stroke.color;
  ctx.globalAlpha = a * SULU_GOVDE;
  if (yol) ctx.fill(yol); else { kur(); ctx.fill(); }
  const desen = lekeDeseni(ctx, lekeDokusu(stroke.color));
  if (desen) {
    ctx.fillStyle = desen;
    ctx.globalAlpha = a * SULU_LEKE;
    if (yol) ctx.fill(yol); else { kur(); ctx.fill(); }
    ctx.fillStyle = stroke.color;
  }
  ctx.strokeStyle = stroke.color;
  ctx.lineWidth = Math.max(0.5, stroke.width * 0.09);
  ctx.globalAlpha = a * SULU_KENAR;
  if (yol) ctx.stroke(yol); else { kur(); ctx.stroke(); }
}

// -- sim (ışıltılı) kalem --
// Renkli jel çizgi + üstünde ince parıltı noktaları: beyaz ışık, rengin açığı ve koyusu; beyazların
// birkaçı dört köşeli yıldız. Noktalar her parçanın (iki nokta arası) kendi tohumuyla dağılır.
const SIM_RENKLER = [["#ffffff", 0, 0.92], ["#ffffff", 0.6, 0.9], ["#000000", 0.35, 0.7]];   // [hedef, karışım, opaklık]

/** Parıltılar: [x, y, yarıçap, tür (0 beyaz, 1 açık, 2 koyu), yıldız mı, pul açısı]. Aynı çizgi → aynı liste. */
export function simNoktalari(stroke) {
  const pts = stroke.points, n = pts.length;
  const w = Math.max(0.6, stroke.width);
  const yogunluk = Math.min(0.6, 0.2 * w);   // birim uzunluk başına (100 sim çizgili sayfada hareket başına ~3 ms)
  const out = [];
  for (let i = 0; i < n - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const L = Math.hypot(dx, dy);
    if (!L) continue;
    const onc = i > 0 ? pts[i - 1] : a;
    const rnd = tohumlu(karma(q10(dx), q10(dy), q10(a[0] - onc[0]), q10(a[1] - onc[1]), q100(a[2]), q100(b[2]), q10(w)));
    const say = Math.floor(L * yogunluk + rnd());
    const nx = -dy / L, ny = dx / L;
    const gen = stroke.pressure ? widthAt(stroke, ((a[2] == null ? 0.5 : a[2]) + (b[2] == null ? 0.5 : b[2])) / 2) : w;
    for (let k = 0; k < say; k++) {
      const t = rnd(), o = (rnd() * 2 - 1) * 0.4 * gen;
      const r = Math.max(0.24, gen * (0.1 + 0.13 * rnd()));
      const g = rnd();
      const tur = g < 0.4 ? 0 : g < 0.78 ? 1 : 2;
      const yildiz = tur === 0 && rnd() < 0.1;
      out.push([a[0] + dx * t + nx * o, a[1] + dy * t + ny * o, r, tur, yildiz, rnd() * Math.PI / 2]);
    }
  }
  return out;
}
function simYollari(stroke, yollar) {
  // Pul: döndürülmüş küçük kare (gerçek sim pul pul). Daire (arc) yerine 4 köşe: 100 sim çizgili
  // sayfada her harekette ~16 bin parıltı çiziliyor, arc'ın eğri parçalara bölünmesi pahalıydı.
  for (const [x, y, r, tur, yildiz, aci] of simNoktalari(stroke)) {
    const yol = yollar[tur];
    if (yildiz) {
      const R = r * 2.4, i = r * 0.45;
      yol.moveTo(x, y - R); yol.lineTo(x + i, y - i); yol.lineTo(x + R, y); yol.lineTo(x + i, y + i);
      yol.lineTo(x, y + R); yol.lineTo(x - i, y + i); yol.lineTo(x - R, y); yol.lineTo(x - i, y - i); yol.closePath();
    } else {
      const R = r * 1.25, cx = Math.cos(aci) * R, sy = Math.sin(aci) * R;
      yol.moveTo(x + cx, y + sy); yol.lineTo(x - sy, y + cx); yol.lineTo(x - cx, y - sy); yol.lineTo(x + sy, y - cx); yol.closePath();
    }
  }
}
function simCiz(ctx, stroke) {
  const a = ctx.globalAlpha;
  const pts = stroke.points;
  const basincli = stroke.pressure && pts.length >= 3;
  // Önbellekte çizgi başına tek kayıt var: basınçlı gövde ve parıltılar aynı kayıtta (ayrı kayıt
  // olsalar her çizimde birbirini silip ikisi de yeniden hesaplanırdı).
  const y = boyaYolu(stroke, "sim", () => {
    const o = { govde: null, parilti: [new Path2D(), new Path2D(), new Path2D()] };
    if (basincli) { o.govde = { govde: new Path2D(), bas: new Path2D(), son: new Path2D() }; basincliYol(stroke, o.govde); }
    simYollari(stroke, o.parilti);
    return o;
  });
  if (basincli) {
    if (y) { ctx.fillStyle = stroke.color; ctx.fill(y.govde.govde); ctx.fill(y.govde.bas); ctx.fill(y.govde.son); }
    else drawPressureStroke(ctx, stroke);
  } else {
    ctx.lineWidth = stroke.pressure ? widthAt(stroke, pts[0][2]) : stroke.width;
    tracePath(ctx, pts);
    ctx.stroke();
  }
  const yollar = y ? y.parilti : null;
  SIM_RENKLER.forEach(([hedef, t, op], tur) => {
    ctx.fillStyle = t ? renkKaris(stroke.color, hedef, t) : hedef;
    ctx.globalAlpha = a * op;
    if (yollar) ctx.fill(yollar[tur]);
    else {
      ctx.beginPath();
      const bos = { moveTo() {}, lineTo() {}, arc() {}, closePath() {} };
      simYollari(stroke, [0, 1, 2].map((k) => (k === tur ? ctx : bos)));
      ctx.fill();
    }
  });
  ctx.fillStyle = stroke.color;
}

// -- yağlı boya --
// Opak, kenarı pürüzlü geniş fırça: iki kenarın yarıçapı ayrı ayrı tohumlu gürültüyle oynar (kıl ucu),
// gövdede çizgi boyunca uzanan koyu ve açık kıl izleri, yer yer kesik (kuru fırça). Başı küt, sonu
// kuruyarak incelir.
const YAGLI_SERITLER = [[-0.66, 1], [-0.34, 0], [-0.04, 1], [0.27, 0], [0.58, 1], [0.8, 0]];   // [ofset, 0 açık / 1 koyu]

export function yagliOlcu(stroke) {
  const pts = stroke.points, n = pts.length, w = stroke.width;
  const basincVar = pts.some((p) => p[2] != null && Math.abs(p[2] - 0.5) > 0.02);
  const taban = new Array(n), gSol = new Array(n), gSag = new Array(n);
  for (let i = 0; i < n; i++) {
    let p = 0, k = 0;
    for (let j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++) { p += pts[j][2] == null ? 0.5 : pts[j][2]; k++; }
    taban[i] = (w * (basincVar ? 0.75 + (p / k) * 0.5 : 1)) / 2;
    const rnd = tohumlu(noktaTohumu(pts, i, 7));
    gSol[i] = rnd() * 2 - 1;
    gSag[i] = rnd() * 2 - 1;
  }
  const yumusat = (g) => g.map((v, i) => ((g[i - 1] ?? v) + 2 * v + (g[i + 1] ?? v)) / 4);
  const ys = yumusat(gSol), yg = yumusat(gSag);
  const radSol = taban.map((r, i) => r * (1 + 0.14 * ys[i]));
  const radSag = taban.map((r, i) => r * (1 + 0.14 * yg[i]));
  const bas = Math.min(3, Math.floor(n / 4)), son = Math.min(5, Math.floor(n / 4));
  for (let i = 0; i < bas; i++) { const f = 0.75 + 0.25 * (i / bas); radSol[i] *= f; radSag[i] *= f; }
  for (let i = 0; i < son; i++) { const f = 0.5 + 0.5 * (i / son); radSol[n - 1 - i] *= f; radSag[n - 1 - i] *= f; }
  return { radSol, radSag };
}
function yagliYollari(stroke, govde, koyu, acik) {
  const pts = stroke.points, n = pts.length;
  const { radSol, radSag } = yagliOlcu(stroke);
  serbestHat(govde, pts, radSol, radSag, 2);
  if (n < 3) return;
  const normaller = pts.map((_, i) => normalAt(pts, i, 2));
  YAGLI_SERITLER.forEach(([ofset, tur], j) => {
    const yol = tur ? koyu : acik;
    let acikMi = false;
    for (let i = 0; i < n; i++) {
      // Şerit, o noktadaki dar kenarın içinde kalır (uçlarda incelen fırçayla birlikte daralır).
      const r = Math.min(radSol[i], radSag[i]) * ofset;
      const x = pts[i][0] + normaller[i][0] * r, y = pts[i][1] + normaller[i][1] * r;
      // Kuru fırça: parçaların ~%20'si boş (kesik kıl izi).
      const dolu = i > 0 && tohumlu(noktaTohumu(pts, i, 101 + j))() > 0.2;
      if (dolu && acikMi) yol.lineTo(x, y); else yol.moveTo(x, y);
      acikMi = true;
    }
  });
}
function yagliCiz(ctx, stroke) {
  const a = ctx.globalAlpha;
  const y = boyaYolu(stroke, "yagli", () => { const g = new Path2D(), k = new Path2D(), c = new Path2D(); yagliYollari(stroke, g, k, c); return [g, k, c]; });
  const bos = { moveTo() {}, lineTo() {}, arc() {}, closePath() {}, bezierCurveTo() {} };
  const ciz = (i, islem) => {
    if (y) { ctx[islem](y[i]); return; }
    ctx.beginPath();
    yagliYollari(stroke, i === 0 ? ctx : bos, i === 1 ? ctx : bos, i === 2 ? ctx : bos);
    ctx[islem]();
  };
  ctx.fillStyle = stroke.color;
  ciz(0, "fill");
  ctx.lineCap = "butt";
  ctx.lineWidth = Math.max(0.35, stroke.width * 0.06);
  ctx.strokeStyle = renkKaris(stroke.color, "#000000", 0.3);
  ctx.globalAlpha = a * 0.45;
  ciz(1, "stroke");
  ctx.strokeStyle = renkKaris(stroke.color, "#ffffff", 0.32);
  ctx.globalAlpha = a * 0.4;
  ciz(2, "stroke");
  ctx.lineCap = "round";
  ctx.strokeStyle = stroke.color;
}

// ---- kement çevirme (aynalama) ----

/**
 * Çizginin aynası: "x" sağ-sol (cx etrafında), "y" alt-üst (cy etrafında). Basınç ve eğim aynen kalır.
 * Eğik uçlarda (dolma, kaligrafi) uç açısı da aynalanır (−açı): aynalanmış yazının kalın-ince yerleri
 * gerçek bir ayna görüntüsü gibi yer değiştirir.
 */
export function aynala(stroke, eksen, cx, cy) {
  const yatay = eksen !== "y";
  const points = stroke.points.map((q) => {
    const r = q.slice();
    if (yatay) r[0] = Math.round((2 * cx - q[0]) * 10) / 10;
    else r[1] = Math.round((2 * cy - q[1]) * 10) / 10;
    return r;
  });
  const s = { ...stroke, points };
  if (stroke.tool === "dolma") s.ucAci = aciNormal(-(Number.isFinite(stroke.ucAci) ? stroke.ucAci : (DOLMA_ACI * 180) / Math.PI));
  if (stroke.tool === "kaligrafi") s.ucAci = aciNormal(-kaligrafiAyari(stroke).aci);
  // Eğimle gölgeleyen kurşun: gölgenin hattı noktalardan gelir (zaten aynalanıyor), grafit greni ise
  // tuvalde sabit bir desen; o da aynı eksende ters çevrilir (bkz. grenMatrisi). İki kez çevirince
  // alan kalkar.
  if (egimliKursun(stroke)) {
    const g = Array.isArray(stroke.grenAyna) ? stroke.grenAyna.slice() : [1, 1, 0, 0];
    const mod = (v) => Math.round((((v % GREN_PERIYOT) + GREN_PERIYOT) % GREN_PERIYOT) * 100) / 100;
    if (yatay) { g[0] = -g[0]; g[2] = mod(2 * cx - g[2]); }
    else { g[1] = -g[1]; g[3] = mod(2 * cy - g[3]); }
    // Seçim kutusu 0.1'e yuvarlanan noktalardan: ikinci çevirmenin merkezi 0.05 kayabilir (desen 0.1 kayar,
    // gren noktası 0.5 birim; görünmez). Bu kadarlık kayma "asıl hâl" sayılır.
    const sifir = (v) => v < 0.15 || v > GREN_PERIYOT - 0.15;
    if (g[0] === 1 && g[1] === 1 && sifir(g[2]) && sifir(g[3])) delete s.grenAyna;
    else s.grenAyna = g;
  }
  return s;
}

// ---- uç önizlemesi (hover) görünüşü ----

/**
 * Havadaki kalemin önizleme öğesinin stili (sayfa biriminde; öğe sayfa katmanının içinde).
 * olcek: sayfa biriminden ekran pikseline. Çok ince uç da ekranda en az ~4 px görünür.
 * Dönüş: { stil, donus } — donus derece (kaligrafi ucu açısı) ya da 0.
 */
export function hoverGorunumu(tool, olcek, silgi, kal) {
  const px = 1 / Math.max(0.05, olcek || 1);
  const renk = tool.color || "#172A45";
  const alfa = tool.alpha == null ? 1 : tool.alpha;
  // gen × boy: ucun izi (içerik). Çevresinde iki ince halka: iç halka dolgu (padding), dış halka kenar
  // (border). box-shadow yok: gölge kutunun dışına taşıyordu; CSS ile ölçeklenen sayfa yığınında her
  // harekette yer değiştiren gölgeli öğe Safari'de iz (ghosting) bırakabiliyor. Her şey kutunun içinde.
  let gen, boy, donus = 0, yaricap = "50%";
  let govde, ic = [px, "rgba(255,255,255,0.9)"], dis = [px, "rgba(23,42,69,0.28)"];
  if (tool.tool === "eraser") {
    // Koyu halkanın dış çapı silginin çapı; dışında ince beyaz halka.
    const cap = Math.max(6 * px, 2 * ((silgi && silgi.size) || 12));
    gen = boy = cap - 3 * px;
    govde = "rgba(255,255,255,0.28)";
    ic = [1.5 * px, "rgba(60,60,67,0.72)"];
    dis = [px, "rgba(255,255,255,0.7)"];
  } else if (tool.tool === "highlighter") {
    // Fosforlu: kesik uçlu marker, çizgi boyunda dik bir şerit.
    boy = Math.max(4 * px, tool.width * 2.4);
    gen = Math.max(3 * px, boy * 0.32);
    yaricap = `${2 * px}px`;
    govde = hexRgba(renk, 0.42 * alfa + 0.2);
  } else if (tool.tool === "kaligrafi") {
    const k = kal || kaligrafiAyari({});
    gen = Math.max(4 * px, tool.width);
    boy = Math.max(1.5 * px, tool.width * (1 - k.kontrast));
    donus = k.aci;
    yaricap = `${0.5 * px}px`;
    govde = hexRgba(renk, alfa);
  } else if (tool.tool === "desen") {
    const cap = Math.max(6 * px, 2 * Math.max(3, tool.width));
    gen = boy = cap - 3 * px;
    govde = hexRgba(renk, 0.14);
    ic = [1.5 * px, hexRgba(renk, 0.85)];
    dis = [0, "transparent"];
  } else {
    const w = tool.tool === "firca" || tool.tool === "sulu" ? tool.width * 0.88 : tool.width;
    gen = boy = Math.max(4 * px, w);
    // Sulu boya saydam: halkanın içi de açık.
    govde = hexRgba(renk, tool.tool === "sulu" ? Math.max(0.2, alfa * 0.4) : Math.max(0.35, alfa * (tool.tool === "pencil" ? 0.85 : 0.92)));
  }
  const pay = ic[0] + dis[0];
  const tamGen = gen + 2 * pay, tamBoy = boy + 2 * pay;
  const stil = {
    boxSizing: "border-box", borderRadius: yaricap, opacity: "", boxShadow: "",
    border: dis[0] ? `${dis[0]}px solid ${dis[1]}` : "none",
    padding: `${ic[0]}px`,
    // Üst katman: içerik kutusunda ucun rengi; alt katman: iç halka (dolgu kutusu).
    background: `linear-gradient(${govde}, ${govde}) content-box, padding-box ${ic[1]}`,
    width: tamGen + "px", height: tamBoy + "px", marginLeft: -tamGen / 2 + "px", marginTop: -tamBoy / 2 + "px"
  };
  return { stil, donus, gen, boy };
}

function hexRgba(hex, a) {
  const t = String(hex || "").replace("#", "");
  const n = t.length === 3 ? t.split("").map((c) => c + c).join("") : t.slice(0, 6);
  if (!/^[0-9a-f]{6}$/i.test(n)) return hex;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16));
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}

// ---- Koyu sayfa (yalnız ekranda, 2 Ara) ----
// gorunum.js eşleme işlevini kuruyor. Renk yalnız koyu gösterilen kâğıdın tuvalinde
// eşleniyor: editördeki .layer-ink (kardeşi .page-bg.koyu-kagit) ya da açıkça işaretlenen
// ekran tuvali (koyuTuvalIsaretle). Dışa aktarma kendi tuvalini kullandığı için gerçek renkte kalır.
const koyuEkran = { esle: null, sayfa: null, surum: 0 };
const koyuTuvaller = new WeakSet();
const tuvalKoyulugu = new WeakMap();
export function ekranRenkEslemesi(esle, sayfa) { koyuEkran.esle = esle || null; koyuEkran.sayfa = sayfa || null; koyuEkran.surum++; }
/** Kâğıtların koyuluğu değişti (sayfa arka planı yeniden kuruldu): tuvaller yeniden baksın. */
export function ekranRenkTazele() { koyuEkran.surum++; }
/** Bu tuvale çizilen mürekkep, sayfa koyu gösteriliyorsa eşlensin (ör. sayfa çevirme görseli). */
export function koyuTuvalIsaretle(canvas, page) { if (koyuEkran.esle && koyuEkran.sayfa && koyuEkran.sayfa(page)) koyuTuvaller.add(canvas); }
function ekranKoyuMu(ctx) {
  const c = ctx.canvas;
  if (!c) return false;
  if (koyuTuvaller.has(c)) return true;
  let k = tuvalKoyulugu.get(c);
  if (!k || k.s !== koyuEkran.surum) {
    const bg = c.classList && (c.classList.contains("layer-ink") || c.classList.contains("layer-vurgu")) && c.parentElement ? c.parentElement.querySelector(":scope > .page-bg") : null;
    // Kalem panelindeki önizleme (panels.js .kp-onizleme) koyu sayfa açıkken koyu kâğıtta.
    const onizleme = !!(c.classList && c.classList.contains("kp-onizleme") && koyuEkran.sayfa);
    k = { s: koyuEkran.surum, v: onizleme || !!(bg && bg.classList.contains("koyu-kagit")) };
    tuvalKoyulugu.set(c, k);
  }
  return k.v;
}

/** Çizgi: noktaların orta noktalarından geçen eğriler. Sabit kalınlıkta tek yol, basınçlıysa segment segment. */
export function drawStroke(ctx, stroke) {
  const pts = stroke.points;
  if (pts.length < 2) return;
  if (koyuEkran.esle && ekranKoyuMu(ctx)) stroke = { ...stroke, color: koyuEkran.esle(stroke.color) };
  if (stroke.tool === "desen") { desenCiz(ctx, stroke); return; }
  styleFor(ctx, stroke);
  if (stroke.tool === "kaligrafi" || stroke.tool === "sulu" || stroke.tool === "sim" || stroke.tool === "yagli") {
    ({ kaligrafi: kaligrafiCiz, sulu: suluCiz, sim: simCiz, yagli: yagliCiz })[stroke.tool](ctx, stroke);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    return;
  }
  const kesik = cizgiDeseni(stroke);
  if (kesik) {
    // Kesik / noktalı: basınçlı dolgu yerine sabit kalınlıklı tek yol (desen yol boyunca kesintisiz akar).
    ctx.lineWidth = kesik.genislik;
    if (stroke.cizgiTuru === "noktali" && stroke.tool !== "highlighter") ctx.lineCap = "round";
    ctx.setLineDash(kesik.desen);
    ctx.lineDashOffset = 0;
    tracePath(ctx, pts);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (egimliKursun(stroke)) {
    kursunGolgesi(ctx, stroke);
  } else if ((!stroke.pressure && !DEGISKEN_UC.has(stroke.tool)) || stroke.tool === "highlighter") {
    ctx.lineWidth = baseWidth(stroke);
    tracePath(ctx, pts);
    ctx.stroke();
  } else if (pts.length < 3) {
    ctx.lineWidth = widthAt(stroke, pts[0][2]);
    tracePath(ctx, pts);
    ctx.stroke();
  } else {
    drawPressureStroke(ctx, stroke);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}

/** Kesik/noktalı çizginin sabit kalınlığı: basınçlı ve değişken uçlarda ortalama kalınlık. */
function sabitGenislik(stroke) {
  const w = baseWidth(stroke);
  if (stroke.tool === "dolma") return w * 0.6;
  if (stroke.tool === "firca") return w * 0.85;
  if (stroke.pressure && stroke.tool !== "highlighter") {
    let t = 0;
    for (const p of stroke.points) t += p[2] == null ? 0.5 : p[2];
    return widthAt(stroke, t / Math.max(1, stroke.points.length));
  }
  return w;
}

/**
 * Kesik ya da noktalı çizginin deseni (sayfa biriminde) ya da düz çizgide null.
 * Yuvarlak uçta her parça iki yandan yarım kalınlık uzar: boşluğa kalınlık eklenir ki aralık görünsün.
 */
export function cizgiDeseni(stroke) {
  const tur = stroke.cizgiTuru;
  if (tur !== "kesik" && tur !== "noktali") return null;
  if (stroke.tool === "desen") return null;
  const g = sabitGenislik(stroke);
  const duz = stroke.tool === "highlighter";   // fosforlunun ucu düz (butt)
  if (tur === "kesik") return { genislik: g, desen: duz ? [g * 1.2, g * 0.8] : [Math.max(4, g * 2.5), Math.max(4, g * 2.2) + g] };
  return { genislik: g, desen: duz ? [g * 0.35, g * 0.65] : [0.01, g + Math.max(3, g * 1.2)] };
}

// ---- eğimle gölgeleyen kurşun kalem ----
// Kalem yatırıldıkça çizgi genişler ve açılır (grafitin yan yüzü gibi); gölge grenli doku.
// Çizgi kenarları kalınlığa göre kaydırılmış tek bir dolgu: saydam parçalar üst üste binip koyu
// düğüm ya da basamak yapmasın (parça parça çizim basamaklı ve kutu uçlu görünüyordu).
const grenler = new Map();   // renk -> desen tuvali
function grenDokusu(renk) {
  if (typeof document === "undefined") return null;
  let c = grenler.get(renk);
  if (c) return c;
  c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  // Sabit tohumlu sözde rastgele: aynı çizgi her çizimde aynı görünsün.
  let s = 1234567;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  g.fillStyle = renk;
  for (let i = 0; i < 64 * 64 * 0.55; i++) {
    g.globalAlpha = 0.25 + rnd() * 0.75;
    g.fillRect(Math.floor(rnd() * 64), Math.floor(rnd() * 64), 1, 1);
  }
  if (grenler.size > 24) grenler.delete(grenler.keys().next().value);
  grenler.set(renk, c);
  return c;
}

/**
 * Gölgeleyen kurşunun nokta başına yarıçapı ve çizginin opaklık çarpanı.
 * Eğim sensörü titrek: ±3 noktalık ortalama; uçlarda gölge daralarak başlar ve biter.
 * Opaklık tek: tek dolgu olduğu için çizginin ortalama yatıklığından (basınç koyulaştırır).
 */
export function kursunGolgeOlcusu(stroke) {
  const pts = stroke.points;
  const n = pts.length;
  const w = baseWidth(stroke);
  const rad = new Array(n);
  let toplam = 0, basinc = 0;
  for (let i = 0; i < n; i++) {
    let t = 0, k = 0;
    for (let j = Math.max(0, i - 3); j <= Math.min(n - 1, i + 3); j++) { t += golgeOrani(pts[j][3]); k++; }
    const uc = n > 6 ? Math.min(1, (i + 1) / 4, (n - i) / 4) : 1;
    const o = (t / k) * (0.35 + 0.65 * uc);
    const p = pts[i][2] == null ? 0.5 : pts[i][2];
    rad[i] = ((stroke.pressure ? widthAt(stroke, p) : w) * (1 + GOLGE_GENIS * o)) / 2;
    toplam += t / k;
    basinc += p;
  }
  const oOrt = toplam / Math.max(1, n);
  const alfa = (1 - 0.62 * oOrt) * Math.min(1, 0.55 + (basinc / Math.max(1, n)) * 0.9);
  return { rad, oOrt, alfa };
}

/** Gölgeleyen kurşunun dış hattını `yol`a (Path2D ya da ctx) çizer; { oOrt, alfa } döndürür. */
function kursunYolu(stroke, yol) {
  const pts = stroke.points;
  const n = pts.length;
  const { rad, oOrt, alfa } = kursunGolgeOlcusu(stroke);
  // Kenarlar: drawPressureStroke'taki gibi, noktanın normali boyunca yarıçap kadar.
  const sol = [], sag = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (!len) { dx = 1; dy = 0; } else { dx /= len; dy /= len; }
    sol.push([pts[i][0] - dy * rad[i], pts[i][1] + dx * rad[i]]);
    sag.push([pts[i][0] + dy * rad[i], pts[i][1] - dx * rad[i]]);
  }
  sag.reverse();
  curveThrough(yol, sol, true);
  // Uçlar yarım daire: kutu gibi kesik uç olmasın.
  yol.arc(pts[n - 1][0], pts[n - 1][1], rad[n - 1], Math.atan2(sol[n - 1][1] - pts[n - 1][1], sol[n - 1][0] - pts[n - 1][0]), Math.atan2(sag[0][1] - pts[n - 1][1], sag[0][0] - pts[n - 1][0]), true);
  curveThrough(yol, sag, false);
  yol.arc(pts[0][0], pts[0][1], rad[0], Math.atan2(sag[n - 1][1] - pts[0][1], sag[n - 1][0] - pts[0][0]), Math.atan2(sol[0][1] - pts[0][1], sol[0][0] - pts[0][0]), true);
  yol.closePath();
  return { oOrt, alfa };
}

// Gren dokusu 64 px'lik desen yarı ölçekte: sayfada 32 birimde bir tekrarlar.
const GREN_PERIYOT = 32;

/**
 * Gren deseninin dönüşümü [a, 0, 0, d, e, f] (sayfa biriminde). Varsayılan [0.5, 0, 0, 0.5, 0, 0];
 * aynalanmış kurşun çizgisi kendi `grenAyna`sını [sx, sy, ox, oy] taşır (bkz. aynala): grafit
 * dokusu da ayna görüntüsü gibi ters döner.
 */
export function grenMatrisi(stroke) {
  const g = Array.isArray(stroke.grenAyna) ? stroke.grenAyna : null;
  return g ? [0.5 * g[0], 0, 0, 0.5 * g[1], g[2], g[3]] : [0.5, 0, 0, 0.5, 0, 0];
}

function kursunGolgesi(ctx, stroke) {
  let yol = null, olcu;
  if (path2dVar()) {
    const imza = stroke.width + "|" + !!stroke.pressure;
    const c = onbellekliYol(stroke, "kursun", imza, () => { const y = new Path2D(); return { yol: y, ...kursunYolu(stroke, y) }; });
    yol = c.yol; olcu = c;
  } else {
    ctx.beginPath();
    olcu = kursunYolu(stroke, ctx);
  }
  const { oOrt, alfa } = olcu;
  const doldur = () => (yol ? ctx.fill(yol) : ctx.fill());
  const temelAlfa = ctx.globalAlpha;
  const doku = oOrt >= 0.2 ? grenDokusu(stroke.color) : null;
  let desen = null;
  if (doku && ctx.createPattern) {
    desen = ctx.createPattern(doku, "repeat");
    if (desen && desen.setTransform && typeof DOMMatrix !== "undefined") desen.setTransform(new DOMMatrix(grenMatrisi(stroke)));
  }
  ctx.fillStyle = stroke.color;
  if (desen) {
    // Altta yumuşak düz ton, üstünde grafit greni (yalnız gren statik gibi görünüyordu).
    ctx.globalAlpha = temelAlfa * alfa * 0.5;
    doldur();
    ctx.globalAlpha = temelAlfa * alfa;
    ctx.fillStyle = desen;
    doldur();
  } else {
    ctx.globalAlpha = temelAlfa * alfa;
    doldur();
  }
  ctx.fillStyle = stroke.color;
}

/**
 * Daireyle seç: çizgi kapalı bir halka mı ve içinde başka çizgi var mı. Varsa seçilecek
 * kimlikler (Set), yoksa null. ekranOlcek: sayfa biriminden ekran pikseline.
 * Halka: uçları birbirine yakın (ya da sonu başlangıcın üstünden geçmiş), ekranda en az 40 px,
 * alanı kutusunun en az %30'u (gidip gelen çizgi ve zikzak elenir).
 */
export function halkaIcindekiler(stroke, strokes, ekranOlcek = 1) {
  const pts = stroke.points;
  if (pts.length < 8) return null;
  const k = kutuBul(pts, 0);
  const gen = k.x1 - k.x0, boy = k.y1 - k.y0;
  const kosegen = Math.hypot(gen, boy);
  if (kosegen * ekranOlcek < 40 || Math.min(gen, boy) * ekranOlcek < 16) return null;
  const ilk = pts[0];
  let enYakin = Infinity;
  for (let i = Math.floor(pts.length * 0.65); i < pts.length; i++) enYakin = Math.min(enYakin, Math.hypot(pts[i][0] - ilk[0], pts[i][1] - ilk[1]));
  if (enYakin > Math.max(12 / ekranOlcek, kosegen * 0.16)) return null;
  let alan = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) alan += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]);
  if (Math.abs(alan) / 2 < gen * boy * 0.3) return null;
  const ids = new Set();
  for (const s of strokes) {
    if (s.id === stroke.id || !s.points || !s.points.length) continue;
    // Önce sınır kutusu: halkanın kutusuyla kesişmeyen çizgi (sayfanın geri kalanı) çokgen
    // testine hiç girmez; kalabalık sayfada her halkada binlerce nokta taranıyordu.
    const sk = kutuBul(s.points, 0);
    if (sk.x1 < k.x0 || sk.x0 > k.x1 || sk.y1 < k.y0 || sk.y0 > k.y1) continue;
    const gerek = Math.max(1, s.points.length * 0.5);
    let ic = 0, dis = 0;
    for (const p of s.points) {
      if (p[0] >= k.x0 && p[0] <= k.x1 && p[1] >= k.y0 && p[1] <= k.y1 && pointInPolygon(p, pts)) ic++;
      else if (++dis > s.points.length - gerek) break;   // yarısı dışarıda: artık seçilemez
    }
    if (ic >= gerek) ids.add(s.id);
  }
  return ids.size ? ids : null;
}

/**
 * "Seç" düğmesinin yeri (sayfa birimi, düğmenin sol üstü): halkanın kutusunun bir köşesinin
 * dışında, kalemin halkayı bitirirken gittiği yönün (yazmaya devam edeceği yerin) uzağında.
 * ters: ekran pikselinden sayfa birimine. Düğme ekranda ~60×34 px.
 */
export function halkaDugmeYeri(pts, size, ters = 1) {
  const k = kutuBul(pts, 0);
  const gen = 60 * ters, boy = 34 * ters, ara = 10 * ters;
  const son = pts[pts.length - 1];
  const onceki = pts[Math.max(0, Math.floor(pts.length * 0.85) - 1)];
  const yonU = Math.hypot(son[0] - onceki[0], son[1] - onceki[1]) || 1;
  const kosegen = Math.hypot(k.x1 - k.x0, k.y1 - k.y0);
  // Kalemin gideceği yer: ucun, son hareket yönünde kutunun yarısı kadar ilerisi.
  const hedef = [son[0] + (son[0] - onceki[0]) / yonU * kosegen * 0.5, son[1] + (son[1] - onceki[1]) / yonU * kosegen * 0.5];
  const sigdir = (x, y) => ({ x: Math.min(Math.max(x, 4 * ters), size.w - gen - 4 * ters), y: Math.min(Math.max(y, 4 * ters), size.h - boy - 4 * ters) });
  const adaylar = [
    sigdir(k.x0 - gen - ara, k.y0 - boy - ara), sigdir(k.x1 + ara, k.y0 - boy - ara),
    sigdir(k.x0 - gen - ara, k.y1 + ara), sigdir(k.x1 + ara, k.y1 + ara)
  ];
  let en = adaylar[0], enUzak = -Infinity;
  for (const a of adaylar) {
    const mx = a.x + gen / 2, my = a.y + boy / 2;
    // Sayfaya sığdırılırken halkanın üstüne kayan aday cezalı (düğme mürekkebi örtmesin).
    const ortusme = a.x < k.x1 && a.x + gen > k.x0 && a.y < k.y1 && a.y + boy > k.y0 ? kosegen : 0;
    const uzak = Math.hypot(mx - hedef[0], my - hedef[1]) - ortusme;
    if (uzak > enUzak + 1e-6) { enUzak = uzak; en = a; }
  }
  return en;
}

function drawHighlight(ctx, stroke) {
  if (stroke.points.length < 2) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(242,122,176,0.4)";
  ctx.lineWidth = baseWidth(stroke) + 8;
  tracePath(ctx, stroke.points);
  ctx.stroke();
  ctx.restore();
}

/** Sayfayı küçük bir görsele çevirir (sayfa ızgarası, şerit ve sayfa çevirme için). */
export function renderStrokesToDataURL(page, pixelWidth, { ekran = false } = {}) {
  const scale = pixelWidth / page.size.w;
  const canvas = document.createElement("canvas");
  if (ekran) koyuTuvalIsaretle(canvas, page);
  canvas.width = Math.round(page.size.w * scale);
  canvas.height = Math.round(page.size.h * scale);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  for (const stroke of orderForDrawing(page.strokes)) drawStroke(ctx, stroke);
  return canvas.toDataURL("image/png");
}

/** Fosforlular önce, sonra diğerleri; kendi içlerinde çizim sırası korunur. */
export function orderForDrawing(strokes) {
  const highlighters = [];
  const others = [];
  for (const s of strokes) (s.tool === "highlighter" ? highlighters : others).push(s);
  return highlighters.concat(others);
}

// ---- geometri yardımcıları ----

export function strokeHits(stroke, point, radius) {
  const [x, y] = point;
  const pts = stroke.points;
  for (let i = 0; i < pts.length; i++) {
    if (Math.hypot(pts[i][0] - x, pts[i][1] - y) <= radius) return true;
    if (i > 0 && segmentDistance(pts[i - 1], pts[i], x, y) <= radius) return true;
  }
  return false;
}

function segmentDistance(a, b, x, y) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSq = dx * dx + dy * dy;
  let t = lengthSq === 0 ? 0 : ((x - a[0]) * dx + (y - a[1]) * dy) / lengthSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(a[0] + t * dx - x, a[1] + t * dy - y);
}

/** Normal silgi: yarıçap içindeki noktalar atılır, kalan parçalar ayrı çizgiler olur. */
function cutStroke(stroke, point, radius) {
  const pieces = [];
  let current = [];
  for (const p of stroke.points) {
    if (Math.hypot(p[0] - point[0], p[1] - point[1]) <= radius) {
      if (current.length >= 2) pieces.push(current);
      current = [];
    } else {
      current.push(p);
    }
  }
  if (current.length >= 2) pieces.push(current);
  return pieces.map((points, i) => ({ ...stroke, id: i === 0 ? stroke.id : uid(), points }));
}

/**
 * Karalama mı: aynı bölgede çok kez ileri geri gidip gelen çizgi.
 * Ölçüt: ana eksende en az 6 yön dönüşü (her biri kutunun en az %35'i kadar gidip),
 * toplam yol kutu köşegeninin 4,5 katından uzun. "mmm" gibi el yazısı yön değiştirse
 * de ilerlediği için yol/köşegen oranı düşük kalıyor.
 */
function karalamaMi(pts, en) {
  if (pts.length < 12) return false;
  const k = kutuBul(pts, 0);
  const g = k.x1 - k.x0, y = k.y1 - k.y0;
  const kosegen = Math.hypot(g, y);
  if (kosegen < Math.max(14, en * 4)) return false;
  let yol = 0;
  for (let i = 1; i < pts.length; i++) yol += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  if (yol < kosegen * 3) return false;
  // Dönüş sayısı: o yöndeki en uç noktadan eşik kadar geri gelince bir dönüş.
  const donusSay = (eksen, esik) => {
    let yon = 0, uc = pts[0][eksen], donus = 0;
    for (const p of pts) {
      const v = p[eksen];
      if (yon === 0) {
        if (v - uc > esik) { yon = 1; uc = v; } else if (uc - v > esik) { yon = -1; uc = v; }
      } else if (yon === 1) {
        if (v > uc) uc = v; else if (uc - v > esik) { yon = -1; uc = v; donus++; }
      } else if (v < uc) uc = v;
      else if (v - uc > esik) { yon = 1; uc = v; donus++; }
    }
    return donus;
  };
  const ana = g >= y ? 0 : 1;
  const donus = donusSay(ana, Math.max(g, y) * 0.3);
  if (donus < 4) return false;
  // Spiral ve halkalar iki eksende de dönüyor; karalama tek eksende gidip geliyor.
  const yan = donusSay(1 - ana, Math.max(g, y) * 0.3);
  return yan < donus * 0.6;
}

function kutuBul(pts, pay) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  return { x0: x0 - pay, y0: y0 - pay, x1: x1 + pay, y1: y1 + pay };
}

/** Çizginin noktalarının ne kadarı karalama yoluna `r` kadar yakın. */
function yakinlikOrani(stroke, yol, r) {
  let yakin = 0;
  for (const p of stroke.points) {
    for (let i = 1; i < yol.length; i++) {
      if (segmentDistance(yol[i - 1], yol[i], p[0], p[1]) <= r) { yakin++; break; }
    }
  }
  return stroke.points.length ? yakin / stroke.points.length : 0;
}

/** Çizginin noktalarının ne kadarı kutunun içinde. */
function kapsamaOrani(stroke, k) {
  let ic = 0;
  for (const p of stroke.points) if (p[0] >= k.x0 && p[0] <= k.x1 && p[1] >= k.y0 && p[1] <= k.y1) ic++;
  return stroke.points.length ? ic / stroke.points.length : 0;
}

function pointInPolygon(p, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i][0], yi = polygon[i][1];
    const xj = polygon[j][0], yj = polygon[j][1];
    const intersect = (yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / ((yj - yi) || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Çizgi, kırık çizgi, üçgen/dörtgen/çokgen, kare/dikdörtgen, daire/elips tanıma. Uymazsa null. */
export function recognizeShape(points) {
  const pts = points;
  const first = pts[0];
  const last = pts[pts.length - 1];
  const length = pathLength(pts);
  if (length < 20) return null;
  const chord = Math.hypot(last[0] - first[0], last[1] - first[1]);
  const pressure = first[2];

  // Düz çizgi: bütün noktalar kirişe yakın.
  let maxDeviation = 0;
  for (const p of pts) maxDeviation = Math.max(maxDeviation, segmentDistance(first, last, p[0], p[1]));
  if (chord > 0.85 * length && maxDeviation < Math.max(4, chord * 0.05)) {
    return [[first[0], first[1], pressure], [last[0], last[1], pressure]];
  }

  const eps = Math.max(5, length * 0.03);
  const closed = chord < Math.max(24, length * 0.18);
  if (!closed) {
    // Açık kırık çizgi: 2-5 uzun düz parça (L, V, zikzak, ok gövdesi...).
    const simple = simplify(pts, eps);
    if (simple.length >= 3 && simple.length <= 6) {
      const minSeg = Math.max(18, length * 0.12);
      let ok = true;
      for (let i = 1; i < simple.length; i++) if (Math.hypot(simple[i][0] - simple[i - 1][0], simple[i][1] - simple[i - 1][1]) < minSeg) ok = false;
      if (ok) { const out = simple.map((q) => [q[0], q[1], pressure]); snapEdges(out); return densify(out); }
    }
    return null;
  }

  const box = bounds(pts);
  const cx = (box.minX + box.maxX) / 2;
  const cy = (box.minY + box.maxY) / 2;
  const rx = (box.maxX - box.minX) / 2;
  const ry = (box.maxY - box.minY) / 2;
  if (rx < 8 || ry < 8) return null;

  // Kapalı çokgen: köşeleri sadeleştirilmiş yoldan al.
  let verts = simplify(pts.concat([[first[0], first[1], pressure]]), eps).slice(0, -1);
  while (verts.length > 1 && Math.hypot(verts[verts.length - 1][0] - verts[0][0], verts[verts.length - 1][1] - verts[0][1]) < eps * 2) verts.pop();
  if (verts.length >= 3 && verts.length <= 6) {
    const rect = rectangleFrom(verts, pressure);
    if (rect) return densify(rect);
    if (verts.length === 4 && axisAligned(verts)) {
      let x0 = box.minX, x1 = box.maxX, y0 = box.minY, y1 = box.maxY;
      if (Math.abs(rx - ry) < 0.12 * Math.max(rx, ry)) { const r = (rx + ry) / 2; x0 = cx - r; x1 = cx + r; y0 = cy - r; y1 = cy + r; }   // kare
      return densify([[x0, y0, pressure], [x1, y0, pressure], [x1, y1, pressure], [x0, y1, pressure], [x0, y0, pressure]]);
    }
    const out = verts.map((q) => [q[0], q[1], pressure]);
    out.push([out[0][0], out[0][1], pressure]);
    snapEdges(out);
    return densify(out);
  }

  // Elips / daire: noktaların normalize yarıçapı 1'e yakın.
  let ellipseError = 0;
  for (const p of pts) {
    const r = Math.hypot((p[0] - cx) / rx, (p[1] - cy) / ry);
    ellipseError += Math.abs(r - 1);
  }
  ellipseError /= pts.length;
  if (ellipseError < 0.2) {
    const circle = Math.abs(rx - ry) < 0.15 * Math.max(rx, ry);
    const ex = circle ? (rx + ry) / 2 : rx;
    const ey = circle ? ex : ry;
    const out = [];
    const n = 48;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      out.push([Math.round((cx + Math.cos(a) * ex) * 10) / 10, Math.round((cy + Math.sin(a) * ey) * 10) / 10, pressure]);
    }
    out.uniform = circle;
    return out;
  }
  return null;
}

/** Şekil aracı: başlangıç ve uç noktadan hazır şekil üretir (çizgi, ok, dikdörtgen, daire, üçgen, yıldız). */
export function shapePoints(kind, a, b, snap) {
  const pr = 0.5;
  const [x0, y0] = a;
  let [x1, y1] = b;
  if (kind === "line" || kind === "arrow") {
    if (snap) {
      const ang = Math.atan2(y1 - y0, x1 - x0);
      const step = Math.PI / 12;
      const snapped = Math.round(ang / step) * step;
      if (Math.abs(snapped - ang) < 0.1) { const len = Math.hypot(x1 - x0, y1 - y0); x1 = x0 + Math.cos(snapped) * len; y1 = y0 + Math.sin(snapped) * len; }
    }
    const pts = [[x0, y0, pr], [x1, y1, pr]];
    if (kind === "arrow") {
      const ang = Math.atan2(y1 - y0, x1 - x0);
      const len = Math.hypot(x1 - x0, y1 - y0);
      const head = Math.min(44, Math.max(12, len * 0.22));
      const a1 = ang + Math.PI * 0.82, a2 = ang - Math.PI * 0.82;
      pts.push([x1 + Math.cos(a1) * head, y1 + Math.sin(a1) * head, pr], [x1, y1, pr], [x1 + Math.cos(a2) * head, y1 + Math.sin(a2) * head, pr]);
    }
    return densify(pts);
  }
  const minX = Math.min(x0, x1), maxX = Math.max(x0, x1), minY = Math.min(y0, y1), maxY = Math.max(y0, y1);
  if (kind === "rect") return densify([[minX, minY, pr], [maxX, minY, pr], [maxX, maxY, pr], [minX, maxY, pr], [minX, minY, pr]]);
  if (kind === "triangle") return densify([[(minX + maxX) / 2, minY, pr], [maxX, maxY, pr], [minX, maxY, pr], [(minX + maxX) / 2, minY, pr]]);
  if (kind === "star") {
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    const R = Math.max(1, Math.min(maxX - minX, maxY - minY) / 2);
    const r = R * 0.42;
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const ang = -Math.PI / 2 + i * Math.PI / 5;
      const rad = i % 2 === 0 ? R : r;
      pts.push([cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, pr]);
    }
    return densify(pts);
  }
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  let rx = Math.max(1, (maxX - minX) / 2), ry = Math.max(1, (maxY - minY) / 2);
  if (snap && Math.abs(rx - ry) < 0.2 * Math.max(rx, ry)) { rx = ry = (rx + ry) / 2; }
  const out = [];
  const n = 64;
  for (let i = 0; i <= n; i++) { const t = (i / n) * Math.PI * 2; out.push([cx + Math.cos(t) * rx, cy + Math.sin(t) * ry, pr]); }
  return out;
}

/** Köşeler keskin kalsın diye kenarlara 3 px aralıkla ara nokta ekler (çizim yumuşatması köşeleri yuvarlamasın). */
function densify(out) {
  const dense = [out[0]];
  for (let i = 1; i < out.length; i++) {
    const p = out[i - 1];
    const q = out[i];
    const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 3));
    for (let k = 1; k <= n; k++) dense.push([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n, q[2]]);
  }
  return dense;
}

/** Ramer-Douglas-Peucker sadeleştirme: eps'ten az sapan ara noktalar atılır. */
function simplify(pts, eps) {
  if (pts.length < 3) return pts.slice();
  const a = pts[0];
  const b = pts[pts.length - 1];
  let maxD = -1;
  let idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = segmentDistance(a, b, pts[i][0], pts[i][1]);
    if (d > maxD) { maxD = d; idx = i; }
  }
  if (maxD > eps) {
    const l = simplify(pts.slice(0, idx + 1), eps);
    const r = simplify(pts.slice(idx), eps);
    return l.slice(0, -1).concat(r);
  }
  return [a, b];
}

/**
 * Dört köşeli kapalı çizimi dikdörtgene çeker.
 *
 * Elle çizilen dikdörtgenin kenarları hep biraz eğik olur. Eskiden yalnız
 * yatay/dikeye yakın çizim düzeltiliyor, kalanı çizildiği gibi bırakılıyordu:
 * kullanıcı dikdörtgen çizip paralelkenar elde ediyordu — "dikdörtgen yapmak
 * çok zor". Artık köşeler 90°'ye yakınsa şekil dikdörtgene çekiliyor: eğik
 * çizildiyse eğik dikdörtgen, az eğikse tam yatay/dikey.
 *
 * Bilerek paralelkenar/yamuk çizene dokunulmuyor: bir köşe 90°'den 30 dereceden
 * fazla saparsa şekil olduğu gibi kalıyor.
 */
function rectangleFrom(verts, pressure) {
  if (verts.length !== 4) return null;
  for (let i = 0; i < 4; i++) {
    const p = verts[(i + 3) % 4];
    const q = verts[i];
    const r = verts[(i + 1) % 4];
    let deg = Math.abs(Math.atan2(p[1] - q[1], p[0] - q[0]) - Math.atan2(r[1] - q[1], r[0] - q[0])) * 180 / Math.PI;
    if (deg > 180) deg = 360 - deg;
    if (Math.abs(deg - 90) > 30) return null;
  }

  // Kenar yönlerinin ortalaması. Açı 4 ile çarpılıp ortalanıyor: 90°'nin katları
  // aynı yöne denk gelsin diye (dört kenar iki yöne bakıyor).
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < 4; i++) {
    const p = verts[i];
    const q = verts[(i + 1) % 4];
    const a = Math.atan2(q[1] - p[1], q[0] - p[0]) * 4;
    sx += Math.cos(a);
    sy += Math.sin(a);
  }
  let theta = Math.atan2(sy, sx) / 4;
  if (Math.abs(theta * 180 / Math.PI) < 12) theta = 0;   // neredeyse düz çizildi: tam yatay/dikey

  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const p of verts) {
    const u = p[0] * cos + p[1] * sin;
    const v = -p[0] * sin + p[1] * cos;
    minU = Math.min(minU, u); maxU = Math.max(maxU, u);
    minV = Math.min(minV, v); maxV = Math.max(maxV, v);
  }
  let w = maxU - minU;
  let h = maxV - minV;
  if (w < 12 || h < 12) return null;
  // Kareye yakınsa kare yap (mevcut davranış).
  if (Math.abs(w - h) < 0.12 * Math.max(w, h)) {
    const side = (w + h) / 2;
    const midU = (minU + maxU) / 2;
    const midV = (minV + maxV) / 2;
    minU = midU - side / 2; maxU = midU + side / 2;
    minV = midV - side / 2; maxV = midV + side / 2;
  }
  const back = (u, v) => [
    Math.round((u * cos - v * sin) * 10) / 10,
    Math.round((u * sin + v * cos) * 10) / 10,
    pressure
  ];
  return [back(minU, minV), back(maxU, minV), back(maxU, maxV), back(minU, maxV), back(minU, minV)];
}

/** Dört kenar da yatay/dikeye 14° içinde mi? */
function axisAligned(verts) {
  for (let i = 0; i < verts.length; i++) {
    const p = verts[i];
    const q = verts[(i + 1) % verts.length];
    const deg = Math.abs(Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI) % 90;
    if (Math.min(deg, 90 - deg) > 14) return false;
  }
  return true;
}

/** Yataya/dikeye 8° içindeki kenarları tam yatay/dikey yapar (üçgen tabanı, zikzak kolları). */
function snapEdges(out) {
  for (let i = 1; i < out.length; i++) {
    const p = out[i - 1];
    const q = out[i];
    const deg = Math.abs(Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI);
    if (deg < 8 || deg > 172) { const y = (p[1] + q[1]) / 2; p[1] = y; q[1] = y; }
    else if (Math.abs(deg - 90) < 8) { const x = (p[0] + q[0]) / 2; p[0] = x; q[0] = x; }
  }
  if (out.length > 2 && out[0][0] === out[out.length - 1][0] && out[0][1] === out[out.length - 1][1]) return;
  if (out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 0.01) return;
}

function pathLength(pts) {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return total;
}

function bounds(pts) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) { minX = Math.min(minX, p[0]); minY = Math.min(minY, p[1]); maxX = Math.max(maxX, p[0]); maxY = Math.max(maxY, p[1]); }
  return { minX, minY, maxX, maxY };
}

/** Yön değişimlerini sayar: ardışık 12 px'lik adımlar arasında 60°'den keskin dönüşler köşe sayılır. */
function countCorners(pts) {
  const step = 12;
  const sampled = [pts[0]];
  for (const p of pts) {
    const last = sampled[sampled.length - 1];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= step) sampled.push(p);
  }
  let corners = 0;
  for (let i = 1; i < sampled.length - 1; i++) {
    const a = Math.atan2(sampled[i][1] - sampled[i - 1][1], sampled[i][0] - sampled[i - 1][0]);
    const b = Math.atan2(sampled[i + 1][1] - sampled[i][1], sampled[i + 1][0] - sampled[i][0]);
    let d = Math.abs(b - a);
    if (d > Math.PI) d = Math.PI * 2 - d;
    if (d > Math.PI / 3) corners++;
  }
  return corners;
}
