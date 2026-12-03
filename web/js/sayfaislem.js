// Sayfa üzerinde saf hesaplar (DOM ve veritabanı yok; test/sayfaislem-testi.mjs doğrudan yükler):
// özel sayfa ölçüsü, şablon çizgi ayarı, başka deftere kopyalama/taşıma ve kenar boşluğu.

// ── Özel sayfa ölçüsü (3.7) ────────────────────────────────────────────────
// Sayfa birimi 72 dpi nokta (A4 = 595 × 842). 1 mm = 72 / 25,4 nokta.
export const MM_NOKTA = 72 / 25.4;
export const BIRIMLER = { mm: { ad: "mm", mm: 1, ondalik: 0 }, cm: { ad: "cm", mm: 10, ondalik: 1 } };
// Çok küçük sayfada araç çubukları sığmıyor; çok büyükte iPad'in tuval sınırı (~16 MP) aşılıyor.
export const OZEL_SINIR_MM = { enAz: 50, enCok: 600 };

/** En × boy (verilen birimde) → sayfa ölçüsü { w, h } nokta; geçersizse null. */
export function olcuNoktaya(en, boy, birim = "mm") {
  const b = BIRIMLER[birim];
  const e = Number(String(en).replace(",", ".")), y = Number(String(boy).replace(",", "."));
  if (!b || !Number.isFinite(e) || !Number.isFinite(y)) return null;
  const emm = e * b.mm, ymm = y * b.mm;
  if (emm < OZEL_SINIR_MM.enAz || ymm < OZEL_SINIR_MM.enAz || emm > OZEL_SINIR_MM.enCok || ymm > OZEL_SINIR_MM.enCok) return null;
  return { w: Math.round(emm * MM_NOKTA), h: Math.round(ymm * MM_NOKTA) };
}

/** Sayfa ölçüsü → { en, boy } verilen birimde (gösterim için yuvarlanmış). */
export function noktadanOlcu(size, birim = "mm") {
  const b = BIRIMLER[birim] || BIRIMLER.mm;
  const k = 10 ** b.ondalik;
  const cevir = (n) => Math.round((n / MM_NOKTA / b.mm) * k) / k;
  return { en: cevir(size.w), boy: cevir(size.h) };
}

// ── Şablon çizgi ayarı (3.5) ───────────────────────────────────────────────
// page.cizgi = { aralik, kalinlik, renk }: aralık ve kalınlık çarpan (1 = şablonun kendi ölçüsü),
// renk "#RRGGBB" ya da yok (kâğıt rengine göre gri). Varsayılanla aynıysa sayfaya hiç yazılmıyor.
export const CIZGI_SINIR = { aralik: [0.5, 2.5], kalinlik: [0.5, 4] };

export function cizgiAyari(ayar) {
  if (!ayar || typeof ayar !== "object") return null;
  const sinirla = (v, [a, b]) => Math.min(b, Math.max(a, Number(v) || 1));
  const aralik = Math.round(sinirla(ayar.aralik == null ? 1 : ayar.aralik, CIZGI_SINIR.aralik) * 100) / 100;
  const kalinlik = Math.round(sinirla(ayar.kalinlik == null ? 1 : ayar.kalinlik, CIZGI_SINIR.kalinlik) * 100) / 100;
  const renk = typeof ayar.renk === "string" && /^#[0-9a-f]{6}$/i.test(ayar.renk) ? ayar.renk.toUpperCase() : null;
  if (aralik === 1 && kalinlik === 1 && !renk) return null;
  const sonuc = { aralik, kalinlik };
  if (renk) sonuc.renk = renk;
  return sonuc;
}

// ── Sayfa kopyası (4.4) ────────────────────────────────────────────────────

/**
 * Sayfanın derin kopyası: sayfa, çizgi, nesne ve örtü kimlikleri yenilenir; nesne grupları kendi
 * aralarında yeni grup kimliğiyle kalır. Varlık başvuruları (templateAsset, pdf.asset, object.asset)
 * AYNEN kalır: dosyalar bütün defterlerin ortak deposunda, kopya aynı dosyayı gösterir.
 *
 * Kimliğe bağlı başvurular kopyanın içinde yeni kimliklere çevrilir:
 * - Ses notu sırasında yazılan çizgiler (`stroke.ses` = ses nesnesinin kimliği): ses nesnesi bu
 *   sayfadaysa kopyadaki yeni ses nesnesini gösterir (yoksa yazı-ses eşleşmesi kopuyordu). Ses başka
 *   sayfadaysa başvuru olduğu gibi kalır.
 * - Sayfanın kendisine giden bağlantı (`baglanti.sayfa` = bu sayfa) kopyanın kendisine döner;
 *   `hedefDefter` verilirse bağlantının defteri de o olur. Başka sayfalara giden bağlantılar (ör.
 *   planlayıcıda öteki aylar) kaynak sayfaları göstermeye devam eder: o sayfalar yerinde duruyor.
 */
export function sayfaKopyasi(page, uid, { hedefDefter = null } = {}) {
  const kopya = structuredClone(page);
  kopya.id = uid();
  // Daktilo işareti kopyaya geçmez: kopya sıradan bir sayfa (yazısı kalır), belgenin yeniden dizmesi
  // onu kendi sayfası sanıp ezmesin.
  delete kopya.daktilo;
  for (const o of kopya.objects || []) delete o.daktilo;
  const gruplar = new Map();
  const nesneler = new Map();   // eski nesne kimliği -> yeni
  for (const s of kopya.strokes || []) s.id = uid();
  for (const o of kopya.objects || []) {
    const eski = o.id;
    o.id = uid();
    if (eski != null) nesneler.set(eski, o.id);
    if (o.grup) { if (!gruplar.has(o.grup)) gruplar.set(o.grup, uid()); o.grup = gruplar.get(o.grup); }
  }
  for (const s of kopya.strokes || []) if (s.ses != null && nesneler.has(s.ses)) s.ses = nesneler.get(s.ses);
  for (const o of kopya.objects || []) {
    const b = o.baglanti;
    if (b && b.tur === "sayfa" && b.sayfa === page.id) { b.sayfa = kopya.id; if (hedefDefter) b.defter = hedefDefter; }
  }
  for (const c of kopya.covers || []) c.id = uid();
  return kopya;
}

/**
 * Başka deftere TAŞINAN sayfanın bilgi kartı verisi (nb.kartlar) onunla gider: örtü kartlarının
 * ilerlemesi ("o:sayfa:örtü" anahtarları; taşımada sayfa ve örtü kimlikleri aynı kalıyor), desteden
 * çıkarılmış örtüler ve o sayfaya bağlı elle kartlar (ilerlemeleriyle). Kaynakta sahipsiz kalmazlar.
 * Defterleri yerinde değiştirir; taşınan kayıt sayısını döndürür.
 */
export function kartVerisiniTasi(kaynak, hedef, sayfaId) {
  const k = kaynak && kaynak.kartlar;
  if (!k || !hedef) return 0;
  const onek = `o:${sayfaId}:`;
  const hk = (hedef.kartlar = { ...(hedef.kartlar || {}) });
  hk.elle = Array.isArray(hk.elle) ? hk.elle : [];
  hk.durum = hk.durum && typeof hk.durum === "object" ? hk.durum : {};
  hk.haric = Array.isArray(hk.haric) ? hk.haric : [];
  let sayi = 0;
  const durum = k.durum && typeof k.durum === "object" ? k.durum : {};
  for (const anahtar of Object.keys(durum)) {
    if (!anahtar.startsWith(onek)) continue;
    hk.durum[anahtar] = durum[anahtar];
    delete durum[anahtar];
    sayi++;
  }
  if (Array.isArray(k.haric)) {
    const giden = k.haric.filter((a) => typeof a === "string" && a.startsWith(onek));
    if (giden.length) {
      k.haric = k.haric.filter((a) => !giden.includes(a));
      for (const a of giden) if (!hk.haric.includes(a)) hk.haric.push(a);
      sayi += giden.length;
    }
  }
  if (Array.isArray(k.elle)) {
    const giden = k.elle.filter((e) => e && e.pageId === sayfaId);
    if (giden.length) {
      k.elle = k.elle.filter((e) => !(e && e.pageId === sayfaId));
      for (const e of giden) {
        hk.elle.push(e);
        const anahtar = `e:${e.id}`;
        if (durum[anahtar]) { hk.durum[anahtar] = durum[anahtar]; delete durum[anahtar]; }
      }
      sayi += giden.length;
    }
  }
  return sayi;
}

/** Sayfanın kullandığı dosya kimlikleri (temizlikte silinmemesi gerekenler). */
export function sayfaVarliklari(page) {
  const liste = [];
  if (page.templateAsset) liste.push(page.templateAsset);
  if (page.pdf && page.pdf.asset) liste.push(page.pdf.asset);
  for (const o of page.objects || []) if (o.asset) liste.push(o.asset);
  return liste;
}

/**
 * Taşınan sayfaya giden bağlantılar yeni deftere çevrilir (defterdeki her nesnenin `baglanti`sı).
 * Kaç bağlantının değiştiği döner.
 */
export function baglantilariYonlendir(notebook, kaynakDefter, hedefDefter, sayfaId) {
  let sayi = 0;
  for (const page of notebook.pages || []) {
    for (const o of page.objects || []) {
      const b = o.baglanti;
      if (b && b.tur === "sayfa" && b.defter === kaynakDefter && b.sayfa === sayfaId) { b.defter = hedefDefter; sayi++; }
    }
  }
  return sayi;
}

/**
 * Sayfa silinirken (store.deletePage) alt sayfa bağının (altsayfa.js) artıkları: silinen sayfanın
 * çocuklarındaki `ustSayfa` ve öteki sayfalarda ona giden alt/üst çipleri (link nesnesi, `altSayfa`
 * işaretli, bu defterde) kalkar. Kalan çipler yeniden dizilmez (Alt Sayfalar penceresi dizer).
 * Değişen sayfa sayısı döner.
 */
export function silinenSayfaBaglariniTemizle(pages, silinenId, defterId) {
  let sayi = 0;
  for (const p of pages || []) {
    let degisti = false;
    if (p.ustSayfa === silinenId) { delete p.ustSayfa; degisti = true; }
    const objeler = p.objects || [];
    const kalan = objeler.filter((o) => !(o && o.kind === "link" && o.altSayfa && o.baglanti && o.baglanti.sayfa === silinenId && (!o.baglanti.defter || o.baglanti.defter === defterId)));
    if (kalan.length !== objeler.length) { p.objects = kalan; degisti = true; }
    if (degisti) sayi++;
  }
  return sayi;
}

// ── Kenar boşluğu / PDF yanına not alanı (3.8) ─────────────────────────────
// page.kenar = { sol, sag, ust, alt } (nokta). Asıl içerik alanı (PDF ya da şablon görseli) kenarların
// içinde kalır; şablon deseni bütün sayfayı kaplar. PDF sayfasında alan page.pdf.alan'a da yazılır
// (metin satırları ve seçim bu kutuya göre hesaplanıyor).

const SIFIR = { sol: 0, sag: 0, ust: 0, alt: 0 };

export function kenarOku(page) {
  const k = page && page.kenar;
  return k ? { sol: k.sol || 0, sag: k.sag || 0, ust: k.ust || 0, alt: k.alt || 0 } : { ...SIFIR };
}

/** Arka planın (PDF / şablon görseli) sayfadaki kutusu. */
export function arkaAlan(page) {
  const k = kenarOku(page);
  return { x: k.sol, y: k.ust, w: page.size.w - k.sol - k.sag, h: page.size.h - k.ust - k.alt };
}

/** Sayfada gerçekten kenar boşluğu var mı. */
export function kenarVar(page) {
  const k = kenarOku(page);
  return k.sol > 0.5 || k.sag > 0.5 || k.ust > 0.5 || k.alt > 0.5;
}

/** İstenen boşluğun kaydedilecek hâli (tam sayı nokta, eksi yok). */
export function kenarTemiz(yeni) {
  const y = { sol: 0, sag: 0, ust: 0, alt: 0 };
  for (const k of Object.keys(y)) y[k] = Math.max(0, Math.round(Number(yeni && yeni[k]) || 0));
  return y;
}

/** Sayfanın arkasında kendi ölçüsünde duran bir içerik (PDF ya da şablon görseli) var mı. */
export function kenarIcerikli(page) {
  return !!(page && (page.pdf || page.templateAsset));
}

/**
 * Bu boşluk bu sayfaya uygulanabilir mi. Kenar boşluğu yalnız PDF ya da şablon görseli olan
 * sayfalarda anlamlı: yazı içerikle birlikte kayar, içeriğe göre yeri değişmez. Desenli (çizgili,
 * kareli, planlayıcı…) sayfada desen bütün sayfayı kaplar ve yeni boyda yeniden çizilir; yazıyı
 * kaydırmak el yazısını çizgilerin arasına düşürür, planlayıcı bağlantılarını çizimden kaydırır.
 * Eski sürümde desenli sayfaya eklenmiş boşluk yalnız KALDIRILABİLİR (kaldırınca yazı desene oturur).
 */
export function kenarUygulanabilir(page, yeni) {
  if (kenarIcerikli(page)) return true;
  const y = kenarTemiz(yeni);
  return kenarVar(page) && !y.sol && !y.sag && !y.ust && !y.alt;
}

/** Sayfanın boşluğu zaten bu mu (değişiklik yok). */
export function kenarAyni(page, yeni) {
  const e = kenarOku(page), y = kenarTemiz(yeni);
  return e.sol === y.sol && e.sag === y.sag && e.ust === y.ust && e.alt === y.alt;
}

/**
 * Kenar boşluğunu değiştirir (sayfayı yerinde günceller). İçerik alanının boyu değişmez; sayfa
 * kenarlar kadar büyür/küçülür, yazı, nesne ve örtüler içerik alanıyla birlikte kayar. Boşluk
 * küçülünce dışarıda kalan yazı silinmez (boşluk yeniden açılınca görünür).
 * Hangi sayfaya uygulanacağına çağıran karar verir (bkz. kenarUygulanabilir).
 */
export function kenarUygula(page, yeni) {
  const eski = kenarOku(page);
  const y = kenarTemiz(yeni);
  const icW = page.size.w - eski.sol - eski.sag;
  const icH = page.size.h - eski.ust - eski.alt;
  const dx = y.sol - eski.sol, dy = y.ust - eski.ust;
  if (dx || dy) {
    for (const s of page.strokes || []) s.points = (s.points || []).map((p) => [p[0] + dx, p[1] + dy, ...p.slice(2)]);
    for (const o of page.objects || []) if (o.rect) o.rect = { ...o.rect, x: o.rect.x + dx, y: o.rect.y + dy };
    for (const c of page.covers || []) if (c.rect) c.rect = { ...c.rect, x: c.rect.x + dx, y: c.rect.y + dy };
  }
  page.size = { w: icW + y.sol + y.sag, h: icH + y.ust + y.alt };
  const bos = !y.sol && !y.sag && !y.ust && !y.alt;
  if (bos) delete page.kenar; else page.kenar = y;
  if (page.pdf) {
    if (bos) delete page.pdf.alan;
    else page.pdf.alan = { x: y.sol, y: y.ust, w: icW, h: icH };
  }
  return page;
}
