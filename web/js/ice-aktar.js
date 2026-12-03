// Dosyadan İçe Aktar (4.6 Markdown, 8.9 zip / çoklu dosya, 8.10 Evernote): kütüphanenin + menüsünden.
// Birden çok PDF, görsel, Markdown, düz metin, .enex ve bunları içeren zip seçilir; her biri ayrı defter
// ya da hepsi tek defter olur. Dosyalar sırayla, parça parça işlenir (zip girdisi girdisi, .enex not not
// akışla): iPad'de bütün dosya belleğe alınmaz. İlerleme gösterilir, Durdur ile kesilir.
// Ayrıştırma ve sayfalama aktar-cozum.js'te (saf, node testi var).
import { h, svgIcon, toast, openModal, closeModal } from "./ui.js";
import { store, newPage, PAGE_SIZES } from "./store.js";
import { pdfPageSizes } from "./paper.js";
import {
  mdBloklari, metinBloklari, sayfalaraBol, dosyaTuru, gorselMime, dosyaAdi,
  enexNotlari, enexNotCoz, enmlBloklari, base64Bayt, md5, ICE_YAZI_TIPI
} from "./aktar-cozum.js";
import { zipDosyaGirdileri, zipGirdiBlob, zipGirdisiAtlanir } from "./zip.js";

const TUR_ADI = { pdf: "PDF", gorsel: "Görsel", md: "Markdown", metin: "Metin", enex: "Evernote", zip: "Zip" };
const GORSEL_EN_COK = 3000;   // daha büyük görsel bu uzun kenara küçültülür (iPad belleği)

class Iptal extends Error {}

/** Yazı genişliği ölçer (sayfalama ekrandaki yazı tipiyle aynı genişlikte satır sarsın). */
function olcucu() {
  const g = document.createElement("canvas").getContext("2d");
  let son = "";
  return (metin, boy, font) => {
    const f = `${boy}px ${font}`;
    if (f !== son) { g.font = f; son = f; }
    return g.measureText(metin).width;
  };
}

function boyutYazisi(n) {
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(0) + " KB";
  return (n / 1024 / 1024).toFixed(1).replace(".", ",") + " MB";
}

/** Görselin piksel ölçüsü; çok büyükse küçültülmüş JPEG'i de döner. Çözülemezse null. */
async function gorselHazirla(blob) {
  let kaynak = null, w = 0, hgt = 0, kapat = () => {};
  try {
    if (typeof createImageBitmap === "function") {
      kaynak = await createImageBitmap(blob);
      w = kaynak.width; hgt = kaynak.height;
      kapat = () => kaynak.close && kaynak.close();
    }
  } catch (_) { kaynak = null; }
  if (!kaynak) {
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      kaynak = img; w = img.naturalWidth; hgt = img.naturalHeight;
    } catch (_) { URL.revokeObjectURL(url); return null; }
    kapat = () => URL.revokeObjectURL(url);
  }
  try {
    if (!w || !hgt) return null;
    const k = GORSEL_EN_COK / Math.max(w, hgt);
    if (k >= 1) return { blob, w, h: hgt };
    const c = document.createElement("canvas");
    c.width = Math.round(w * k); c.height = Math.round(hgt * k);
    c.getContext("2d").drawImage(kaynak, 0, 0, c.width, c.height);
    const kucuk = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.9));
    const sonuc = { blob: kucuk || blob, w: c.width, h: c.height };
    c.width = c.height = 0;
    return sonuc;
  } finally { kapat(); }
}

/**
 * Seçilen dosyaları içe aktarır. kip: "ayri" (her dosya / not ayrı defter; aynı yerden gelen görseller
 * bir defterde) | "tek" (hepsi tek defterde). Dönüş: { defterler: [id], sayfa, atlanan: [{ ad, neden }] }.
 */
export async function iceAktar(dosyalar, { kip = "ayri", klasor = null, ilerleme = () => {}, iptal = { var: false } } = {}) {
  const atlanan = [];
  const olc = olcucu();
  const sayfaOlcusu = PAGE_SIZES[store.settings.pageSize] || PAGE_SIZES.a4;
  const sayfa = { w: sayfaOlcusu.w, h: sayfaOlcusu.h };
  // İçe aktarılan dosyalar defter kaydedilene kadar görsel temizliğinden korunur.
  const korunan = new Set();
  const birak = store.varlikKoru(() => korunan);
  const defterler = [];
  let toplamSayfa = 0;
  const kontrol = () => { if (iptal.var) throw new Iptal(); };

  // 1) Birimler: zip'ler açılıp içindeki desteklenen dosyalar sıraya girer (içerik henüz okunmaz).
  const birimler = [];
  for (const dosya of dosyalar) {
    const tur = dosyaTuru(dosya.name, dosya.type);
    if (!tur) { atlanan.push({ ad: dosya.name, neden: "desteklenmeyen tür" }); continue; }
    // Birlikte seçilen görseller "ayrı defter" kipinde de tek defterde toplanır.
    if (tur !== "zip") { birimler.push({ ad: dosya.name, tur, grup: tur === "gorsel" ? "(secim)" : dosya.name, blob: async () => dosya, boyut: dosya.size }); continue; }
    let girdiler;
    try { girdiler = await zipDosyaGirdileri(dosya); } catch (e) { atlanan.push({ ad: dosya.name, neden: "zip açılamadı" }); continue; }
    const yollar = new Map(girdiler.map((g) => [g.ad, g]));
    const coz = async (yol) => { const g = yollar.get(yol); return g && !g.sifreli ? zipGirdiBlob(dosya, g, gorselMime(g.ad)) : null; };
    for (const g of girdiler) {
      if (zipGirdisiAtlanir(g)) continue;
      const t = dosyaTuru(g.ad);
      if (!t || t === "zip") { atlanan.push({ ad: `${dosya.name} › ${g.ad}`, neden: t === "zip" ? "zip içinde zip" : "desteklenmeyen tür" }); continue; }
      if (g.sifreli) { atlanan.push({ ad: `${dosya.name} › ${g.ad}`, neden: "şifreli" }); continue; }
      birimler.push({ ad: g.ad, tur: t, grup: dosya.name + "/" + g.ad.split("/").slice(0, -1).join("/"), zipAdi: dosya.name, boyut: g.boyut,
        blob: () => zipGirdiBlob(dosya, g, t === "gorsel" ? gorselMime(g.ad) : t === "pdf" ? "application/pdf" : ""), coz, klasorYolu: g.ad.split("/").slice(0, -1).join("/") });
    }
  }
  // Markdown'ın gösterdiği görseller (zip'te) ayrıca sayfa olmasın: Markdown'lar önceden okunur
  // (küçük dosyalar), gösterdikleri görsellerin yolları toplanır.
  const mdGorselleri = new Set();
  const yolCoz = (b, kaynak) => {
    let yol = kaynak.split(/[?#]/)[0];
    try { yol = decodeURIComponent(yol); } catch (_) { /* yüzde işareti kodlanmamış */ }
    const temiz = [];
    for (const p of (b.klasorYolu ? b.klasorYolu.split("/") : []).concat(yol.split("/"))) { if (p === "..") temiz.pop(); else if (p && p !== ".") temiz.push(p); }
    return temiz.join("/");
  };
  for (const b of birimler) {
    if (b.tur !== "md" || !b.coz) continue;
    try {
      b.metin = await (await b.blob()).text();
      for (const g of mdBloklari(b.metin)) if (g.tur === "gorsel" && !/^[a-z]+:/i.test(g.kaynak)) mdGorselleri.add(b.zipAdi + "/" + yolCoz(b, g.kaynak));
    } catch (_) { /* aşağıda yeniden denenir */ }
  }

  // 2) Hedef defterler
  let hedef = null;   // { baslik, pages, varliklar, olusturma, grup }
  const yeniHedef = (baslik, grup = null) => ({ baslik: baslik || "İçe aktarılan", pages: [], varliklar: [], olusturma: null, grup });
  const hedefiYaz = () => {
    if (!hedef) return;
    const h0 = hedef;
    hedef = null;
    if (!h0.pages.length) { for (const a of h0.varliklar) { korunan.delete(a); store.removeAsset(a).catch(() => {}); } return; }
    const id = store.createNotebook();
    store.mutate(id, (n) => {
      n.title = h0.baslik;
      n.pages = h0.pages;
      if (klasor) n.folder = klasor;
      if (h0.olusturma) n.createdAt = h0.olusturma;
    }, true);
    defterler.push(id);
    toplamSayfa += h0.pages.length;
  };
  const varlikEkle = async (blob, ad) => {
    const id = await store.importAsset(blob, ad || "");
    korunan.add(id);
    if (hedef) hedef.varliklar.push(id);
    return id;
  };
  const sayfaEkle = (p) => { hedef.pages.push(p); };
  const blokSayfalari = (bloklar) => sayfalaraBol(bloklar, { sayfa, olc, font: ICE_YAZI_TIPI })
    .map((p) => Object.assign(newPage({ size: sayfa, paper: "blank" }), { objects: p.objects, strokes: p.strokes }));

  /** Görsel blokları (kaynağı çözülen) asset + ölçüye çevirir; çözülemeyenler düşer. */
  const gorselleriCoz = async (bloklar, cozucu) => {
    const out = [];
    for (const b of bloklar) {
      if (b.tur !== "gorsel") { out.push(b); continue; }
      kontrol();
      let blob = null;
      try { blob = await cozucu(b); } catch (_) { blob = null; }
      if (!blob) continue;
      const g = await gorselHazirla(blob);
      if (!g) continue;
      out.push({ tur: "gorsel", asset: await varlikEkle(g.blob, b.alt || ""), w: g.w, h: g.h });
    }
    return out;
  };

  const tekBaslik = () => {
    const ilk = birimler[0] || null;
    return ilk ? dosyaAdi(ilk.zipAdi || ilk.ad) : "İçe aktarılan";
  };

  // Durdur'da yalnız yarım kalan dosya (Evernote'ta yarım kalan not) atılır: işlenmeye başlamadan önce
  // hedef defterin o anki sayfa/dosya sayısı işaretlenir, durdurulunca bu işarete geri sarılır.
  let isaret = null;
  const isaretle = () => { isaret = hedef ? { sayfa: hedef.pages.length, varlik: hedef.varliklar.length } : null; };

  try {
    if (kip === "tek") hedef = yeniHedef(tekBaslik());
    for (let bi = 0; bi < birimler.length; bi++) {
      isaretle();
      kontrol();
      const b = birimler[bi];
      if (b.tur === "gorsel" && mdGorselleri.has(b.zipAdi + "/" + b.ad)) continue;
      ilerleme({ sira: bi + 1, toplam: birimler.length, ad: b.ad.split("/").pop() });
      if (kip === "ayri") {
        const ayniGrup = b.tur === "gorsel" && hedef && hedef.grup === "gorsel:" + b.grup;
        if (!ayniGrup) { hedefiYaz(); hedef = yeniHedef(dosyaAdi(b.tur === "gorsel" && b.zipAdi ? (b.klasorYolu || b.zipAdi) : b.ad), b.tur === "gorsel" ? "gorsel:" + b.grup : null); }
        isaretle();
      }
      try {
        if (b.tur === "pdf") {
          const blob = await b.blob();
          const asset = await varlikEkle(blob.type ? blob : new Blob([blob], { type: "application/pdf" }), b.ad.split("/").pop());
          const sizes = await pdfPageSizes(asset);
          if (!sizes.length) { atlanan.push({ ad: b.ad, neden: "PDF açılamadı ya da boş" }); continue; }
          sizes.forEach((size, i) => sayfaEkle(newPage({ size, paper: "blank", pdf: { asset, index: i } })));
        } else if (b.tur === "gorsel") {
          const g = await gorselHazirla(await b.blob());
          if (!g) { atlanan.push({ ad: b.ad, neden: "görsel açılamadı" }); continue; }
          const asset = await varlikEkle(g.blob, b.ad.split("/").pop());
          // Sayfa görselin oranında: genişlik defterin sayfa genişliği, görsel sayfanın tamamını kaplar.
          const hh = Math.max(100, Math.min(sayfa.w * 4, Math.round(sayfa.w * g.h / g.w)));
          sayfaEkle(newPage({ size: { w: sayfa.w, h: hh }, paper: "blank", templateAsset: asset }));
        } else if (b.tur === "md" || b.tur === "metin") {
          const metin = b.metin != null ? b.metin : await (await b.blob()).text();
          b.metin = null;
          let bloklar = b.tur === "md" ? mdBloklari(metin) : metinBloklari(metin);
          bloklar = await gorselleriCoz(bloklar, async (gb) => {
            if (!b.coz || /^[a-z]+:/i.test(gb.kaynak)) return null;   // web adresi / tek seçilen dosya: erişilemez
            return b.coz(yolCoz(b, gb.kaynak));
          });
          const sayfalar = blokSayfalari(bloklar);
          if (!sayfalar.length) { atlanan.push({ ad: b.ad, neden: "boş" }); continue; }
          for (const p of sayfalar) sayfaEkle(p);
        } else if (b.tur === "enex") {
          const dosya = await b.blob();
          let sira = 0;
          for await (const xml of enexNotlari(dosya.stream())) {
            isaretle();
            kontrol();
            sira++;
            ilerleme({ sira: bi + 1, toplam: birimler.length, ad: b.ad.split("/").pop(), ek: `not ${sira}` });
            const not = enexNotCoz(xml);
            if (kip === "ayri") { hedefiYaz(); hedef = yeniHedef(not.baslik || `${dosyaAdi(b.ad)} ${sira}`); hedef.olusturma = not.olusturma; isaretle(); }
            // Kaynaklar: MD5 → kaynak (ENML'deki en-media hash'i içeriğin MD5'i).
            const kaynaklar = new Map();
            for (const k of not.kaynaklar) {
              try { const bayt = base64Bayt(k.base64); k.base64 = null; kaynaklar.set(md5(bayt), { ...k, bayt }); } catch (_) { /* bozuk base64 */ }
            }
            let bloklar = enmlBloklari(not.enml);
            if (kip === "tek" && not.baslik) bloklar.unshift({ tur: "baslik", seviye: 1, metin: not.baslik });
            const kullanilan = new Set();
            const ekPdf = [];
            bloklar = bloklar.filter((x) => {
              if (x.tur !== "gorsel") return true;
              const k = kaynaklar.get(x.hash);
              if (k && k.mime === "application/pdf") { ekPdf.push(k); kullanilan.add(x.hash); return false; }
              return !!(k && k.mime.startsWith("image/"));
            });
            // Notta gösterilmeyen görsel ekler sona.
            for (const [hash, k] of kaynaklar) if (k.mime.startsWith("image/") && !bloklar.some((x) => x.hash === hash)) bloklar.push({ tur: "gorsel", hash });
            for (const [hash, k] of kaynaklar) if (k.mime === "application/pdf" && !kullanilan.has(hash)) ekPdf.push(k);
            bloklar = await gorselleriCoz(bloklar, async (gb) => { const k = kaynaklar.get(gb.hash); return k ? new Blob([k.bayt], { type: k.mime }) : null; });
            for (const p of blokSayfalari(bloklar)) sayfaEkle(p);
            for (const k of ekPdf) {
              const asset = await varlikEkle(new Blob([k.bayt], { type: "application/pdf" }), k.ad || "ek.pdf");
              const sizes = await pdfPageSizes(asset).catch(() => []);
              sizes.forEach((size, i) => sayfaEkle(newPage({ size, paper: "blank", pdf: { asset, index: i } })));
            }
            kaynaklar.clear();
          }
          if (!sira) atlanan.push({ ad: b.ad, neden: "içinde not yok" });
        }
      } catch (e) {
        if (e instanceof Iptal) throw e;
        atlanan.push({ ad: b.ad, neden: e && e.message ? e.message : "okunamadı" });
      }
    }
    hedefiYaz();
    return { defterler, sayfa: toplamSayfa, atlanan, iptal: false };
  } catch (e) {
    if (!(e instanceof Iptal)) throw e;
    // Durduruldu: yarım kalan dosyanın sayfaları ve dosyaları atılır; o ana kadar tamamlananlar ("Hepsi
    // tek defterde"de aynı defterde, aynı yerden gelen görsellerde aynı grupta) yazılır.
    if (hedef) {
      const k = isaret || { sayfa: 0, varlik: 0 };
      for (const a of hedef.varliklar.splice(k.varlik)) { korunan.delete(a); await store.removeAsset(a).catch(() => {}); }
      hedef.pages.length = Math.min(hedef.pages.length, k.sayfa);
      hedefiYaz();
    }
    return { defterler, sayfa: toplamSayfa, atlanan, iptal: true };
  } finally {
    birak();
  }
}

/** Gizli, çoklu dosya seçici (tür süzgeci yok: iPad'de .enex/.md gibi uzantılar da seçilebilsin). */
function dosyaSec() {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.hidden = true;
    input.addEventListener("change", () => { resolve(input.files ? [...input.files] : []); input.remove(); }, { once: true });
    document.body.append(input);
    input.click();
  });
}

/** Kütüphane > + > Dosyadan İçe Aktar penceresi. secenek: { klasor, ac(id) } */
export function iceAktarPenceresi({ klasor = null, ac = null } = {}) {
  let dosyalar = [];
  let kip = "ayri";
  let calisiyor = null;   // { iptal }
  const liste = h("div", { class: "aktar-liste", role: "list" });
  const kipKutusu = h("div", { class: "segmented aktar-kip", role: "group", "aria-label": "Defter düzeni" });
  for (const [deger, yazi] of [["ayri", "Her dosya ayrı defter"], ["tek", "Hepsi tek defterde"]]) {
    kipKutusu.append(h("button", { type: "button", dataset: { deger }, onTap: () => { if (!calisiyor) { kip = deger; tazele(); } } }, yazi));
  }
  const kipNotu = h("p", { class: "aktar-not" });
  const durum = h("div", { class: "aktar-durum", role: "status", "aria-live": "polite" });
  const cubuk = h("div", { class: "aktar-cubuk", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100" }, h("span"));
  const secBtn = h("button", { class: "btn aktar-sec", type: "button", onTap: async () => {
    if (calisiyor) return;
    const yeni = await dosyaSec();
    if (!yeni.length) return;
    const var_ = new Set(dosyalar.map((d) => d.name + "|" + d.size));
    dosyalar = dosyalar.concat(yeni.filter((d) => !var_.has(d.name + "|" + d.size)));
    tazele();
  } }, svgIcon("plus", 18), "Dosya Seç…");
  const vazgec = h("button", { class: "btn", type: "button", onTap: () => { if (calisiyor) calisiyor.iptal.var = true; else closeModal(); } }, "Vazgeç");
  const basla = h("button", { class: "btn primary", type: "button", onTap: () => calistir() }, "İçe Aktar");

  function tazele() {
    liste.replaceChildren(...dosyalar.map((d, i) => {
      const tur = dosyaTuru(d.name, d.type);
      return h("div", { class: "aktar-dosya" + (tur ? "" : " desteksiz"), role: "listitem" },
        h("span", { class: "aktar-dosya-ad" }, d.name),
        h("span", { class: "aktar-dosya-tur" }, tur ? `${TUR_ADI[tur]} · ${boyutYazisi(d.size)}` : "Desteklenmiyor"),
        calisiyor ? null : h("button", { class: "aktar-kaldir", type: "button", "aria-label": d.name + " listeden çıkar", onTap: () => { dosyalar.splice(i, 1); tazele(); } }, svgIcon("close", 14)));
    }));
    liste.hidden = !dosyalar.length;
    for (const b of kipKutusu.children) { const a = b.dataset.deger === kip; b.classList.toggle("active", a); b.setAttribute("aria-pressed", String(a)); b.disabled = !!calisiyor; }
    const enex = dosyalar.some((d) => dosyaTuru(d.name) === "enex");
    kipNotu.textContent = kip === "ayri"
      ? (enex ? "Evernote notlarının her biri ayrı defter olur. Aynı yerden gelen görseller bir defterde toplanır." : "Aynı yerden gelen görseller bir defterde toplanır.")
      : (enex ? "Her Evernote notu yeni bir sayfadan başlar." : "Dosyalar seçildikleri sırayla art arda eklenir.");
    basla.disabled = !!calisiyor || !dosyalar.some((d) => dosyaTuru(d.name, d.type));
    secBtn.disabled = !!calisiyor;
    vazgec.textContent = calisiyor ? "Durdur" : "Vazgeç";
  }

  async function calistir() {
    if (calisiyor) return;
    calisiyor = { iptal: { var: false } };
    cubuk.hidden = false;
    durum.textContent = "Hazırlanıyor…";
    tazele();
    let sonuc;
    try {
      sonuc = await iceAktar(dosyalar, {
        kip, klasor, iptal: calisiyor.iptal,
        ilerleme: ({ sira, toplam, ad, ek }) => {
          const yuzde = Math.round(((sira - 1) / Math.max(1, toplam)) * 100);
          cubuk.firstChild.style.width = yuzde + "%";
          cubuk.setAttribute("aria-valuenow", String(yuzde));
          durum.textContent = `${sira} / ${toplam} · ${ad}${ek ? " · " + ek : ""}`;
        }
      });
    } catch (e) {
      calisiyor = null;
      durum.textContent = "İçe aktarılamadı: " + (e && e.message ? e.message : e);
      tazele();
      return;
    }
    calisiyor = null;
    cubuk.firstChild.style.width = "100%";
    bitti(sonuc);
  }

  function bitti(s) {
    const satirlar = [];
    if (s.defterler.length) satirlar.push(h("p", {}, `${s.defterler.length} defter oluşturuldu, toplam ${s.sayfa} sayfa.`));
    else satirlar.push(h("p", {}, "Hiç defter oluşturulmadı."));
    if (s.iptal) satirlar.push(h("p", { class: "aktar-not" }, "Durduruldu: o ana kadar tamamlananlar eklendi, yarım kalan dosya eklenmedi."));
    if (s.atlanan.length) {
      satirlar.push(h("div", { class: "aktar-bolum-baslik" }, `Atlanan (${s.atlanan.length})`));
      satirlar.push(h("div", { class: "aktar-liste", role: "list" }, ...s.atlanan.slice(0, 50).map((a) =>
        h("div", { class: "aktar-dosya desteksiz", role: "listitem" }, h("span", { class: "aktar-dosya-ad" }, a.ad), h("span", { class: "aktar-dosya-tur" }, a.neden)))));
    }
    const tek = s.defterler.length === 1 ? s.defterler[0] : null;
    pencere.replaceChildren(
      h("h3", {}, "İçe Aktarma Bitti"),
      ...satirlar,
      h("div", { class: "dialog-buttons" },
        h("button", { class: tek && ac ? "btn" : "btn primary", type: "button", onTap: closeModal }, "Kapat"),
        tek && ac ? h("button", { class: "btn primary", type: "button", onTap: () => { closeModal(); ac(tek); } }, "Defteri Aç") : null));
    if (s.defterler.length) toast(`${s.defterler.length} defter içe aktarıldı`);
  }

  const pencere = h("div", { class: "dialog aktar-pencere" },
    h("h3", {}, "Dosyadan İçe Aktar"),
    h("p", {}, "PDF, görsel, Markdown, düz metin, Evernote (.enex) ya da bunları içeren zip dosyaları. Birden çok dosya seçilebilir."),
    secBtn,
    liste,
    h("div", { class: "aktar-bolum-baslik" }, "Defterler"),
    kipKutusu,
    kipNotu,
    cubuk,
    durum,
    h("div", { class: "dialog-buttons" }, vazgec, basla));
  cubuk.hidden = true;
  tazele();
  // Pencere dışına dokunup kapatmak çalışan aktarmayı durdurur (bitmiş defterler kalır).
  openModal(pencere, { onClose: () => { if (calisiyor) calisiyor.iptal.var = true; } });
}
