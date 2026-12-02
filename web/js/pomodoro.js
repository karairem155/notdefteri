// Çalışma zamanlayıcısı (Pomodoro): defterin üstünde küçük, sürüklenebilir bir hap.
// Odak süresi bitince kısa mola, dört odaktan sonra uzun mola. Süre ekran kapanıp açılsa da
// doğru kalsın diye bitiş zamanı (Date.now tabanlı) saklanıyor; sayaç her saniye yeniden hesaplanıyor.
// Durum localStorage'da: uygulama kapanıp açılınca kaldığı yerden sürer.
import { h, svgIcon, toast, popoverMenu } from "./ui.js";

const ANAHTAR = "notdefteri.pomodoro";
const VARSAYILAN = { odak: 25, kisa: 5, uzun: 15, tur: 4 };
const ADLAR = { odak: "Odak", kisa: "Kısa mola", uzun: "Uzun mola" };

function oku() {
  try { return JSON.parse(localStorage.getItem(ANAHTAR) || "null"); } catch (_) { return null; }
}
function yaz(d) {
  try { if (d) localStorage.setItem(ANAHTAR, JSON.stringify(d)); else localStorage.removeItem(ANAHTAR); } catch (_) { /* özel kip */ }
}

// iOS Safari'de AudioContext ancak bir dokunuşun içinde kurulup başlatılırsa ses çıkarıyor; zil ise
// zamanlayıcıdan (dokunuş yokken) çalıyor. Bağlam başlatma/sürdürme dokunuşunda kurulup burada saklanıyor.
let sesBaglami = null;
function sesHazirla() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!sesBaglami || sesBaglami.state === "closed") {
      sesBaglami = new AC();
      // Eski iOS: bağlamın kilidi ancak dokunuşta bir ses başlatılınca açılıyor (sessiz, tek örnek).
      const kaynak = sesBaglami.createBufferSource();
      kaynak.buffer = sesBaglami.createBuffer(1, 1, 22050);
      kaynak.connect(sesBaglami.destination);
      kaynak.start(0);
    }
    if (sesBaglami.state !== "running") sesBaglami.resume().catch(() => {});
  } catch (_) { /* ses yok */ }
}

/** Yeni oturum: odakla başlar (dokunuştan çağrılır: zil için ses bağlamı burada açılır). */
export function pomodoroBaslat(ayar = {}) {
  sesHazirla();
  const s = { ...VARSAYILAN, ...ayar };
  const d = { ayar: s, evre: "odak", sayac: 0, bitis: Date.now() + s.odak * 60000, durdu: null, x: null, y: null };
  yaz(d);
  return d;
}
export function pomodoroAcik() { return !!oku(); }
export function pomodoroKapat() { yaz(null); }

function kalanMs(d) { return d.durdu != null ? d.durdu : Math.max(0, d.bitis - Date.now()); }
function bicim(ms) {
  const s = Math.ceil(ms / 1000);
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

/** Kısa bir uyarı sesi (WebAudio; dosya yok). Dokunuşta açılmış bağlamı kullanır. */
function zil() {
  try {
    if (!sesBaglami || sesBaglami.state === "closed") {
      // Bu oturumda hiç dokunulmadı (ör. uygulama zamanlayıcı açıkken yeniden açıldı): masaüstünde çalar,
      // iOS'ta sessiz kalabilir.
      const AC = window.AudioContext || window.webkitAudioContext;
      sesBaglami = new AC();
    }
    const ac = sesBaglami;
    // Arka plandan dönünce iOS bağlamı "interrupted"/"suspended" bırakabiliyor.
    if (ac.state !== "running") ac.resume().catch(() => {});
    [0, 0.22].forEach((t) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = 880; o.type = "sine";
      g.gain.setValueAtTime(0.0001, ac.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.18, ac.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t + 0.35);
      o.connect(g).connect(ac.destination);
      o.start(ac.currentTime + t); o.stop(ac.currentTime + t + 0.4);
    });
  } catch (_) { /* ses yok */ }
}

/**
 * Hapı `kok` içine yerleştirir; zamanlayıcı yoksa hiçbir şey yapmaz. Döndürdüğü fonksiyon temizler.
 * `secenekler.sesli`: evre bitince zil çalsın mı.
 */
export function pomodoroHapi(kok, { sesli = true } = {}) {
  let d = oku();
  if (!d) return () => {};
  const zaman = h("span", { class: "pomo-zaman" });
  const evre = h("span", { class: "pomo-evre" });
  const dugme = h("button", { class: "pomo-dugme", type: "button", "aria-label": "Duraklat" });
  const hap = h("div", { class: "pomo-hap", role: "timer", "aria-live": "off" }, h("span", { class: "pomo-nokta" }), h("span", { class: "pomo-metin" }, evre, zaman), dugme);
  kok.append(hap);

  const ciz = () => {
    const ms = kalanMs(d);
    zaman.textContent = bicim(ms);
    evre.textContent = ADLAR[d.evre] + (d.evre === "odak" ? ` ${d.sayac % d.ayar.tur + 1}/${d.ayar.tur}` : "");
    hap.dataset.evre = d.evre;
    hap.classList.toggle("durdu", d.durdu != null);
    dugme.replaceChildren(svgIcon(d.durdu != null ? "play" : "pause", 18));
    dugme.setAttribute("aria-label", d.durdu != null ? "Sürdür" : "Duraklat");
    const toplam = d.ayar[d.evre] * 60000;
    hap.style.setProperty("--ilerleme", String(1 - ms / toplam));
    if (d.x != null) {
      // Kayıtlı konum başka (daha geniş) bir ekranda seçilmiş olabilir: dar bölmede hap dışarı düşmesin.
      // Yalnız gösterim sınırlanıyor; kayıtlı konum değişmiyor.
      const kw = kok.clientWidth, kh = kok.clientHeight;
      const x = kw ? Math.max(8, Math.min(kw - hap.offsetWidth - 8, d.x)) : d.x;
      const y = kh ? Math.max(8, Math.min(kh - hap.offsetHeight - 8, d.y)) : d.y;
      hap.style.left = x + "px"; hap.style.top = y + "px"; hap.style.right = "auto";
    }
  };
  const sonraki = () => {
    if (d.evre === "odak") { d.sayac++; d.evre = d.sayac % d.ayar.tur === 0 ? "uzun" : "kisa"; }
    else d.evre = "odak";
    d.bitis = Date.now() + d.ayar[d.evre] * 60000;
    d.durdu = null;
    yaz(d);
    if (sesli) zil();
    toast(d.evre === "odak" ? "Mola bitti, odak zamanı" : `${ADLAR[d.evre]}: ${d.ayar[d.evre]} dakika`);
  };
  const tik = () => {
    const taze = oku();
    if (!taze) { temizle(); return; }
    // Sürüklerken konum yalnız bellekte (bırakınca yazılıyor): depodan okunan eski konum hapı geri sıçratmasın.
    if (surukle && surukle.tasindi) { taze.x = d.x; taze.y = d.y; }
    d = taze;
    if (d.durdu == null && Date.now() >= d.bitis) sonraki();
    ciz();
  };
  dugme.addEventListener("click", (e) => {
    e.stopPropagation();
    sesHazirla();
    if (d.durdu != null) { d.bitis = Date.now() + d.durdu; d.durdu = null; } else d.durdu = kalanMs(d);
    yaz(d); ciz();
  });
  // Hapın kendisine dokununca menü; sürükleyince taşınır (sayfadaki yazıyı örtmesin).
  let surukle = null;
  hap.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".pomo-dugme")) return;
    sesHazirla();
    const r = hap.getBoundingClientRect(), u = kok.getBoundingClientRect();
    surukle = { x: e.clientX, y: e.clientY, ox: r.left - u.left, oy: r.top - u.top, tasindi: false };
    try { hap.setPointerCapture(e.pointerId); } catch (_) { /* sentetik */ }
    e.stopPropagation();
  });
  hap.addEventListener("pointermove", (e) => {
    if (!surukle) return;
    const dx = e.clientX - surukle.x, dy = e.clientY - surukle.y;
    if (!surukle.tasindi && Math.hypot(dx, dy) < 6) return;
    surukle.tasindi = true;
    const u = kok.getBoundingClientRect();
    d.x = Math.max(8, Math.min(u.width - hap.offsetWidth - 8, surukle.ox + dx));
    d.y = Math.max(8, Math.min(u.height - hap.offsetHeight - 8, surukle.oy + dy));
    ciz();
  });
  hap.addEventListener("pointerup", (e) => {
    const s = surukle; surukle = null;
    if (!s) return;
    if (s.tasindi) { yaz(d); return; }
    popoverMenu(hap, [
      { title: "Sonraki evreye geç", icon: "forward", onSelect: () => { sonraki(); ciz(); } },
      { title: "Baştan başlat", icon: "undo", onSelect: () => { d = pomodoroBaslat(d.ayar); ciz(); } },
      ...[[25, 5], [50, 10], [15, 3]].map(([o, k]) => ({ title: `${o} dk odak, ${k} dk mola`, icon: "clock", onSelect: () => { d = pomodoroBaslat({ ...d.ayar, odak: o, kisa: k }); ciz(); } })),
      { title: "Zamanlayıcıyı kapat", icon: "close", destructive: true, onSelect: () => { pomodoroKapat(); temizle(); } }
    ], { title: "Çalışma zamanlayıcısı" });
  });
  const aralik = setInterval(tik, 1000);
  function temizle() { clearInterval(aralik); hap.remove(); }
  ciz();
  return temizle;
}
