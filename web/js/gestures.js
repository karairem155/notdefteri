// Editör jestleri: bir parmakla sayfa çevirme (yakınlaştırma yokken) ya da kaydırma (yakınken),
// iki parmakla yakınlaştırma ve kaydırma, parmakla çift dokununca yakınlaştırmayı sıfırlama.
// Kalem (Apple Pencil) buraya hiç uğramaz: tuval onu yakalar. Masaüstünde fare, masa alanında aynı işi görür.
//
// Dikey sürekli kaydırma kipinde (handlers.kaydirma.aktif()) sayfa çevirme yok: bir parmak sayfaları
// dikey (yakınken her yöne) kaydırır, bırakınca hızıyla akar; iki parmak parmakların ortasındaki noktayı
// sabit tutarak yakınlaştırır ve kaydırır. Koordinatlar ekran pikseli (clientX/Y); çevirisi editörde.
// Avuç koruması: kalem kâğıttayken (handlers.kaydirma.engel()) parmaklar yutulur; kalem inince süren
// sürükleme / kıstırma bırakılır.

const FLIP_START = 10;     // px, bu kadar yatay hareketten sonra çevirme başlar
export const KAYDIR_START = 6;    // px, kaydırma kipinde bu kadar hareketten sonra kaydırma başlar (PDF bağlantısı da bu eşikte bırakılır)
export const DOUBLE_TAP_MS = 320;
const ZOOM_MIN = 0.4;      // uzaklaştırma sınırı
const ZOOM_MAX = 6;        // yakınlaştırma sınırı
const ZOOM_SNAP = 0.03;    // bu kadar yakınsa tam 1 sayılır (sayfa çevirme kilitlenmesin)

export function attachEditorGestures(el, handlers) {
  const pointers = new Map();
  let mode = null;            // "flip" | "pan" | "pinch" | "pending"
  let pending = null;
  let pinch = null;
  let pan = null;
  let flip = null;
  let lastTap = 0;
  let kaydir = null;          // { son: {x, y}, ornek: [[t, x, y]...] }

  const kaydirmaKipi = () => !!(handlers.kaydirma && handlers.kaydirma.aktif());

  /** Süren parmak hareketini bırak (kalem indi: avuç kaydırmasın, yakınlaştırmasın). */
  function parmaklariBirak() {
    if (mode === "pinch" && handlers.kaydirma) handlers.kaydirma.pinchBitti();
    pointers.clear();
    mode = null; pending = null; kaydir = null; pinch = null; lastTap = 0;
  }
  // Kaydırma kipinde Apple Pencil kâğıttayken parmaklar (avuç) yutulur.
  const kalemVar = () => kaydirmaKipi() && !!handlers.kaydirma.engel && handlers.kaydirma.engel();

  function accepts(e) {
    if (e.pointerType === "touch") return true;
    if (e.pointerType === "mouse" && e.button === 0) return handlers.acceptsMouse(e);
    return false;
  }

  el.addEventListener("pointerdown", (e) => {
    // Kaydırırken kalem inerse sürükleme / kıstırma hemen durur.
    if (e.pointerType === "pen" && kaydirmaKipi()) { if (mode) parmaklariBirak(); return; }
    if (!accepts(e)) return;
    if (e.pointerType === "touch" && kalemVar()) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const k = kaydirmaKipi() ? handlers.kaydirma : null;
    // Akan sayfaya dokunmak onu durdurur (iOS'taki gibi).
    if (k) k.dur();
    if (pointers.size === 2) {
      cancelFlip();
      kaydir = null;
      const [a, b] = [...pointers.values()];
      pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, zoom: handlers.getZoom(), pan: { ...handlers.getPan() } };
      if (k) k.pinchBasla(pinch.mid);
      mode = "pinch";
      return;
    }
    if (pointers.size === 1) {
      const now = Date.now();
      // Kaydırma kipinde parmak çizer/siler ayarındayken tuvale inen parmak çizgi başlatır: kaydırmaz,
      // çift dokunuşla da yakınlaşmaz (iki parmak yine yakınlaştırır ve kaydırır).
      if (k && !k.tekParmak(e)) { pending = null; mode = null; lastTap = 0; return; }
      // data-cift-yok: kendi dokunuşu olan öğe (PDF form çerçevesi): art arda iki dokunuş yakınlaştırmasın.
      const ciftYok = !!(e.target && e.target.closest && e.target.closest("[data-cift-yok]"));
      if (e.pointerType === "touch" && !ciftYok && now - lastTap < DOUBLE_TAP_MS) {
        if (k) k.ciftDokunus({ x: e.clientX, y: e.clientY });
        else if (Math.abs(handlers.getZoom() - 1) > 0.02) handlers.setZoom(1, { x: 0, y: 0 });
        else if (handlers.fillWidthZoom) handlers.setZoom(handlers.fillWidthZoom(), { x: 0, y: 0 });
        lastTap = 0;
        mode = null;
        return;
      }
      lastTap = ciftYok ? 0 : now;
      pending = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false };
      mode = "pending";
    }
  });

  el.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId)) return;
    if (mode && e.pointerType === "touch" && kalemVar()) { parmaklariBirak(); return; }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (mode === "pinch" && pointers.size >= 2 && kaydirmaKipi()) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      handlers.kaydirma.pinch(dist / Math.max(1, pinch.dist), { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      e.preventDefault();
      return;
    }
    if (mode === "pending" && pending && e.pointerId === pending.id && kaydirmaKipi()) {
      if (Math.hypot(e.clientX - pending.x, e.clientY - pending.y) > KAYDIR_START) {
        // Kaydırma dokunuş sayılmaz: art arda iki fiske çift dokunuş olup yakınlaştırmasın.
        lastTap = 0;
        kaydir = { son: { x: e.clientX, y: e.clientY }, ornek: [[performance.now(), e.clientX, e.clientY]] };
        handlers.kaydirma.surukle(e.clientX - pending.x, e.clientY - pending.y);
        mode = "kaydir";
      }
      return;
    }
    if (mode === "kaydir" && kaydir && e.pointerId === pending?.id) {
      const now = performance.now();
      handlers.kaydirma.surukle(e.clientX - kaydir.son.x, e.clientY - kaydir.son.y);
      kaydir.son = { x: e.clientX, y: e.clientY };
      kaydir.ornek.push([now, e.clientX, e.clientY]);
      while (kaydir.ornek.length > 2 && now - kaydir.ornek[0][0] > 100) kaydir.ornek.shift();
      e.preventDefault();
      return;
    }
    if (mode === "pinch" && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      let zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, pinch.zoom * (dist / Math.max(1, pinch.dist))));
      if (Math.abs(zoom - 1) < ZOOM_SNAP) zoom = 1;
      const p = zoom !== 1 ? { x: pinch.pan.x + (mid.x - pinch.mid.x), y: pinch.pan.y + (mid.y - pinch.mid.y) } : { x: 0, y: 0 };
      handlers.setZoom(zoom, p);
      e.preventDefault();
      return;
    }
    if (mode === "pending" && pending && e.pointerId === pending.id) {
      const dx = e.clientX - pending.x;
      const dy = e.clientY - pending.y;
      if (Math.abs(handlers.getZoom() - 1) > 0.02) {
        if (Math.hypot(dx, dy) > 4) {
          pan = { start: { x: pending.x, y: pending.y }, base: { ...handlers.getPan() } };
          mode = "pan";
        }
        return;
      }
      if (Math.abs(dx) > FLIP_START && Math.abs(dx) > Math.abs(dy) * 1.2) {
        const dir = dx < 0 ? 1 : -1;
        // Parmağın indiği nokta veriliyor: kâğıt oradan tutuluyor, üst yarıdan
        // çekilince üst köşe kalkıyor.
        if (handlers.beginFlip(dir, { x: pending.x, y: pending.y })) {
          flip = { dir, startX: e.clientX, ornek: [[performance.now(), e.clientX]] };
          mode = "flip";
        } else {
          mode = null;
        }
      }
      return;
    }
    if (mode === "pan" && pan) {
      handlers.setZoom(handlers.getZoom(), { x: pan.base.x + (e.clientX - pan.start.x), y: pan.base.y + (e.clientY - pan.start.y) });
      e.preventDefault();
      return;
    }
    if (mode === "flip" && flip) {
      // Hız tek karenin farkından değil, son ~110 ms'lik örnekten: tek kare
      // çok gürültülü, hızlı bir fiske "yavaş" ölçülüp sayfa geri düşüyordu.
      const now = performance.now();
      flip.ornek.push([now, e.clientX]);
      while (flip.ornek.length > 2 && now - flip.ornek[0][0] > 110) flip.ornek.shift();
      // Kâğıt parmağı izliyor: tutulan nokta parmağın altında kalıyor.
      flip.progress = handlers.dragFlip(e.clientX, e.clientY);
      e.preventDefault();
    }
  });

  const end = (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (mode === "kaydir" && kaydir) {
      // Bırakış hızı son ~100 ms'den (px/ms); parmak durup bırakılınca akmaz.
      let vx = 0, vy = 0;
      const o = kaydir.ornek;
      const sonT = o.length ? o[o.length - 1][0] : 0;
      if (o.length > 1 && performance.now() - sonT < 80) {
        const sure = sonT - o[0][0];
        if (sure > 1) { vx = (o[o.length - 1][1] - o[0][1]) / sure; vy = (o[o.length - 1][2] - o[0][2]) / sure; }
      }
      kaydir = null;
      handlers.kaydirma.birak(vx, vy);
      if (pointers.size === 0) { mode = null; pending = null; }
      return;
    }
    if (mode === "pinch" && kaydirmaKipi() && pointers.size < 2) {
      handlers.kaydirma.pinchBitti();
      mode = null;
      pinch = null;
      return;
    }
    if (mode === "flip" && flip) {
      // Hız sayfa eni/saniye cinsinden, yaprağın gittiği yön eksi sayılıyor.
      let v = 0;
      const o = flip.ornek;
      if (o.length > 1) {
        const sure = (o[o.length - 1][0] - o[0][0]) / 1000;
        if (sure > 0.001) v = flip.dir * (o[o.length - 1][1] - o[0][1]) / sure / Math.max(1, handlers.flipWidth());
      }
      // Köşe cilde varmışsa kâğıt kendi düşer; fiske atıldıysa yol yarım olsa da
      // döner, ters fiske atıldıysa yol tamam olsa da geri gelir.
      const gecti = (flip.progress || 0) > 0.475;
      const commit = v < -1.1 || (v < 1.1 && gecti);
      handlers.endFlip(commit);
      flip = null;
      mode = null;
      return;
    }
    if (mode === "pinch") {
      if (pointers.size < 2) { mode = pointers.size === 1 ? null : null; pinch = null; }
      return;
    }
    if (pointers.size === 0) { mode = null; pending = null; pan = null; }
  };
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);

  function cancelFlip() {
    if (mode === "flip") { handlers.endFlip(false); flip = null; }
    mode = null;
  }
}
