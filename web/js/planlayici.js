// Otomatik tarihli, köprülü planlayıcı (3.6). Saf modül: DOM ve veritabanı yok
// (test/planlayici-testi.mjs doğrudan yükler).
//
// Yıl ve başlangıç ayı seçilince: isteğe bağlı yıl özeti + her ay için aylık takvim + o ayın
// haftalık sayfaları. Sayfalar birbirine görünmez bağlantı nesneleriyle (kind "link") bağlı:
// yıl → ay, ay satırı → hafta, hafta → ay, hafta → önceki/sonraki hafta, ay → yıl.
//
// Sayfanın çizimi kayıtta tutulmuyor: page.paper = "plan", page.plan = { tur, ... } ve şablon
// her çizimde aynı düzen işlevlerinden üretiliyor. Bağlantı kutuları da aynı işlevlerden geldiği
// için yazıyla bağlantı birebir üst üste düşüyor.

export const AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const AY_KISA = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
const GUN_KISA = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
const GUN_UZUN = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
const GUN_MS = 864e5;

// ── tarih (UTC: yaz saati geçişinde gün kaymasın) ──
export const tarih = (y, m, d) => new Date(Date.UTC(y, m, d));
export const tarihMetni = (dt) => dt.toISOString().slice(0, 10);
export const tarihCoz = (s) => { const [y, m, d] = String(s).split("-").map(Number); return tarih(y, m - 1, d); };
export const gunEkle = (dt, n) => new Date(dt.getTime() + n * GUN_MS);
export const pazartesi = (dt) => gunEkle(dt, -((dt.getUTCDay() + 6) % 7));
export const gunSayisi = (yil, ay) => tarih(yil, ay + 1, 0).getUTCDate();

/** ISO 8601 hafta numarası (haftanın perşembesi hangi yıldaysa o yılın haftası). */
export function isoHafta(dt) {
  const persembe = gunEkle(pazartesi(dt), 3);
  const yilBasi = tarih(persembe.getUTCFullYear(), 0, 1);
  return 1 + Math.floor((persembe - yilBasi) / GUN_MS / 7);
}

/** Ay takviminin satırları: her satırın pazartesisi (ilk satır önceki aydan başlayabilir). */
export function ayHaftalari(yil, ay) {
  const son = tarih(yil, ay, gunSayisi(yil, ay));
  const liste = [];
  for (let p = pazartesi(tarih(yil, ay, 1)); p <= son; p = gunEkle(p, 7)) liste.push(p);
  return liste;
}

// ── parça kurucular (paper.js sablonParcalari ile aynı biçim) ──
function kurucu() {
  const P = [];
  return {
    P,
    cizgi: (x1, y1, x2, y2, k = 1, a = 1, kesik = null) => P.push({ c: [x1, y1, x2, y2], k, a, kesik }),
    kutu: (x, y, bw, bh, k = 1, a = 1, yaricap = 0) => P.push({ r: [x, y, bw, bh], k, a, yaricap }),
    yazi: (x, y, t, boy = 11, a = 0.9, hiza = "start", kalin = false) => P.push({ y: [x, y, t], boy, a, hiza, kalin })
  };
}

// ── düzenler: hem çizim hem bağlantı kutuları buradan ──

/** Aylık takvim sayfası. */
export function ayDuzeni(w, h, yil, ay) {
  const pay = Math.round(w * 0.06);
  const ust = 100;
  const haftaEn = Math.max(36, Math.round(w * 0.085));
  const haftalar = ayHaftalari(yil, ay);
  const en = (w - pay * 2 - haftaEn) / 7;
  const boy = (h - ust - pay) / haftalar.length;
  const satirlar = haftalar.map((p, i) => {
    const y = ust + boy * i;
    return {
      pazartesi: tarihMetni(p), hafta: isoHafta(p), y, h: boy,
      gunler: Array.from({ length: 7 }, (_, g) => ({ tarih: gunEkle(p, g), x: pay + en * g, y, w: en, h: boy })),
      bag: { x: w - pay - haftaEn + 4, y: y + 4, w: haftaEn - 8, h: Math.min(boy - 8, 56) }
    };
  });
  return {
    pay, ust, en, boy, haftaEn, satirlar,
    yilBag: { x: w - pay - 96, y: 26, w: 96, h: 30 }
  };
}

/** Haftalık sayfa: 7 gün + Notlar, iki sütun. */
export function haftaDuzeni(w, h) {
  const pay = Math.round(w * 0.06);
  const ust = 86;
  const sutun = (w - pay * 2 - 12) / 2, satir = (h - ust - pay) / 4;
  const kutular = Array.from({ length: 8 }, (_, i) => ({ x: pay + (i % 2) * (sutun + 12), y: ust + Math.floor(i / 2) * satir, w: sutun, h: satir - 10 }));
  const sag = w - pay;
  return {
    pay, ust, kutular,
    oncekiBag: { x: sag - 168, y: 24, w: 30, h: 30 },
    ayBag: { x: sag - 134, y: 24, w: 100, h: 30 },
    sonrakiBag: { x: sag - 30, y: 24, w: 30, h: 30 }
  };
}

/** Yıl özeti: ay kutuları üç sütunda. */
export function yilDuzeni(w, h, adet) {
  const pay = Math.round(w * 0.06);
  const ust = 92;
  const sutunSay = 3;
  const satirSay = Math.max(1, Math.ceil(adet / sutunSay));
  const ara = 14;
  const kw = (w - pay * 2 - ara * (sutunSay - 1)) / sutunSay;
  const kh = Math.min((h - ust - pay - ara * (satirSay - 1)) / satirSay, kw * 1.1);
  const kutular = Array.from({ length: adet }, (_, i) => ({ x: pay + (i % sutunSay) * (kw + ara), y: ust + Math.floor(i / sutunSay) * (kh + ara), w: kw, h: kh }));
  return { pay, ust, kutular };
}

// ── çizim parçaları ──

/** page.plan için şablon parçaları. `s`: çizgi aralığı çarpanı (sayfanın çizgi ayarı). */
export function planParcalari(plan, w, h, s = 1) {
  const { P, cizgi, kutu, yazi } = kurucu();
  if (!plan) return P;
  if (plan.tur === "ay") {
    const d = ayDuzeni(w, h, plan.yil, plan.ay);
    yazi(d.pay, 52, AYLAR[plan.ay], 24, 0.9, "start", true);
    yazi(d.pay, 74, String(plan.yil), 12, 0.6);
    if (plan.yilVar) yazi(w - d.pay, 46, "‹ Yıl özeti", 11, 0.7, "end", true);
    const sagKenar = w - d.pay;
    const gridSag = sagKenar - d.haftaEn;
    GUN_KISA.forEach((g, i) => yazi(d.pay + d.en * i + d.en / 2, d.ust - 10, g, 10, 0.7, "middle", true));
    yazi(gridSag + d.haftaEn / 2, d.ust - 10, "Hafta", 9, 0.55, "middle");
    const alt = d.ust + d.boy * d.satirlar.length;
    for (let i = 0; i <= 7; i++) cizgi(d.pay + d.en * i, d.ust, d.pay + d.en * i, alt, 1, 0.6);
    cizgi(sagKenar, d.ust, sagKenar, alt, 1, 0.6);
    for (let j = 0; j <= d.satirlar.length; j++) cizgi(d.pay, d.ust + d.boy * j, sagKenar, d.ust + d.boy * j, 1, 0.6);
    for (const satir of d.satirlar) {
      for (const g of satir.gunler) {
        const buAy = g.tarih.getUTCMonth() === plan.ay;
        yazi(g.x + 7, g.y + 17, String(g.tarih.getUTCDate()), 11, buAy ? 0.85 : 0.3, "start", buAy);
      }
      yazi(gridSag + d.haftaEn / 2, satir.y + 24, String(satir.hafta), 13, 0.75, "middle", true);
      yazi(gridSag + d.haftaEn / 2, satir.y + 37, "hafta ›", 7, 0.5, "middle");
    }
  } else if (plan.tur === "hafta") {
    const d = haftaDuzeni(w, h);
    const bas = tarihCoz(plan.pazartesi);
    const son = gunEkle(bas, 6);
    yazi(d.pay, 46, `${isoHafta(bas)}. hafta`, 20, 0.9, "start", true);
    const aralikMetni = bas.getUTCMonth() === son.getUTCMonth()
      ? `${bas.getUTCDate()} – ${son.getUTCDate()} ${AYLAR[son.getUTCMonth()]} ${son.getUTCFullYear()}`
      : `${bas.getUTCDate()} ${AYLAR[bas.getUTCMonth()]} – ${son.getUTCDate()} ${AYLAR[son.getUTCMonth()]} ${son.getUTCFullYear()}`;
    yazi(d.pay, 66, aralikMetni, 11, 0.6);
    if (plan.oncekiVar) yazi(d.oncekiBag.x + d.oncekiBag.w / 2, d.oncekiBag.y + 20, "‹", 16, 0.7, "middle", true);
    if (plan.ayYil != null) yazi(d.ayBag.x + d.ayBag.w / 2, d.ayBag.y + 19, `${AY_KISA[plan.ayAy]} ${plan.ayYil}`, 11, 0.7, "middle", true);
    if (plan.sonrakiVar) yazi(d.sonrakiBag.x + d.sonrakiBag.w / 2, d.sonrakiBag.y + 20, "›", 16, 0.7, "middle", true);
    d.kutular.forEach((b, i) => {
      kutu(b.x, b.y, b.w, b.h, 1, 0.7, 8);
      if (i < 7) {
        const g = gunEkle(bas, i);
        yazi(b.x + 10, b.y + 20, GUN_UZUN[i], 11, 0.8, "start", true);
        yazi(b.x + b.w - 10, b.y + 20, `${g.getUTCDate()} ${AY_KISA[g.getUTCMonth()]}`, 10, 0.55, "end");
      } else {
        yazi(b.x + 10, b.y + 20, "Notlar", 11, 0.8, "start", true);
      }
      for (let yy = b.y + 40; yy < b.y + b.h - 8; yy += 24 * s) cizgi(b.x + 10, yy, b.x + b.w - 10, yy, 1, 0.35);
    });
  } else if (plan.tur === "yil") {
    const aylar = plan.aylar || [];
    const d = yilDuzeni(w, h, aylar.length);
    const ilk = aylar[0], son = aylar[aylar.length - 1];
    const baslik = !ilk ? "" : ilk[0] === son[0] ? String(ilk[0]) : `${AYLAR[ilk[1]]} ${ilk[0]} – ${AYLAR[son[1]]} ${son[0]}`;
    yazi(d.pay, 52, baslik, ilk && ilk[0] === son[0] ? 26 : 18, 0.9, "start", true);
    yazi(d.pay, 74, "Aya dokun: aylık sayfa açılır", 10, 0.5);
    aylar.forEach(([yil, ay], i) => {
      const b = d.kutular[i];
      kutu(b.x, b.y, b.w, b.h, 1, 0.7, 8);
      yazi(b.x + 10, b.y + 20, AYLAR[ay], 12, 0.85, "start", true);
      const en = (b.w - 16) / 7;
      const ust = b.y + 34;
      GUN_KISA.forEach((g, k) => yazi(b.x + 8 + en * (k + 0.5), ust, g.slice(0, 2), 6.5, 0.5, "middle"));
      const haftalar = ayHaftalari(yil, ay);
      const satirBoy = Math.min(14, (b.h - 46) / 6);
      haftalar.forEach((p, r) => {
        for (let k = 0; k < 7; k++) {
          const g = gunEkle(p, k);
          if (g.getUTCMonth() !== ay) continue;
          yazi(b.x + 8 + en * (k + 0.5), ust + 12 + satirBoy * r, String(g.getUTCDate()), 7, 0.7, "middle");
        }
      });
    });
  }
  return P;
}

// ── sayfaları kurma ──

/**
 * Planlayıcı sayfalarını üretir (deftere eklenmeye hazır, bağlantı nesneleriyle).
 * secenek: { yil, ay (0–11), aySayisi, haftalik, yilSayfasi, size: {w,h}, defter, uid }
 */
export function planlayiciSayfalari({ yil, ay, aySayisi = 1, haftalik = true, yilSayfasi = true, size, defter, uid }) {
  const n = Math.max(1, Math.min(24, aySayisi | 0));
  const aylar = Array.from({ length: n }, (_, i) => { const t = tarih(yil, ay + i, 1); return [t.getUTCFullYear(), t.getUTCMonth()]; });
  const yilVar = yilSayfasi && n > 1;
  const yeniSayfa = (plan) => ({ id: uid(), paper: "plan", plan, templateAsset: null, pdf: null, size: { w: size.w, h: size.h }, strokes: [], objects: [], covers: [] });

  // Haftalar: pazartesisi o ayda olan haftalar o aya ait; ilk ayın ilk satırı önceki aydan başlıyorsa
  // o hafta da ilk aya katılıyor (takvimin her satırı bir haftalık sayfaya gitsin).
  const ayHaftaListesi = aylar.map(([y, m], i) => ayHaftalari(y, m).filter((p, r) => p.getUTCMonth() === m || (i === 0 && r === 0)));

  const yilSayfa = yilVar ? yeniSayfa({ tur: "yil", aylar }) : null;
  const aySayfalari = aylar.map(([y, m]) => yeniSayfa({ tur: "ay", yil: y, ay: m, yilVar }));
  const haftaSayfalari = [];      // { sayfa, ayIndex }
  const haftaKimlik = new Map();  // "YYYY-MM-DD" -> sayfa
  if (haftalik) {
    ayHaftaListesi.forEach((liste, ai) => {
      for (const p of liste) {
        const sayfa = yeniSayfa({ tur: "hafta", pazartesi: tarihMetni(p), ayYil: aylar[ai][0], ayAy: aylar[ai][1] });
        haftaSayfalari.push({ sayfa, ai });
        haftaKimlik.set(tarihMetni(p), sayfa);
      }
    });
    haftaSayfalari.forEach(({ sayfa }, i) => {
      sayfa.plan.oncekiVar = i > 0;
      sayfa.plan.sonrakiVar = i < haftaSayfalari.length - 1;
    });
  }

  const bagla = (sayfa, rect, hedef) => {
    if (!hedef) return;
    sayfa.objects.push({ id: uid(), kind: "link", rect: { ...rect }, rotation: 0, z: sayfa.objects.length + 1, baglanti: { tur: "sayfa", defter, sayfa: hedef.id }, planlayici: true });
  };

  if (yilSayfa) {
    const d = yilDuzeni(size.w, size.h, aylar.length);
    aySayfalari.forEach((s, i) => bagla(yilSayfa, d.kutular[i], s));
  }
  aySayfalari.forEach((s, i) => {
    const [y, m] = aylar[i];
    const d = ayDuzeni(size.w, size.h, y, m);
    if (yilSayfa) bagla(s, d.yilBag, yilSayfa);
    for (const satir of d.satirlar) bagla(s, satir.bag, haftaKimlik.get(satir.pazartesi));
  });
  if (haftaSayfalari.length) {
    const d = haftaDuzeni(size.w, size.h);
    haftaSayfalari.forEach(({ sayfa, ai }, i) => {
      if (i > 0) bagla(sayfa, d.oncekiBag, haftaSayfalari[i - 1].sayfa);
      bagla(sayfa, d.ayBag, aySayfalari[ai]);
      if (i < haftaSayfalari.length - 1) bagla(sayfa, d.sonrakiBag, haftaSayfalari[i + 1].sayfa);
    });
  }

  const sira = [];
  if (yilSayfa) sira.push(yilSayfa);
  aySayfalari.forEach((s, i) => {
    sira.push(s);
    for (const hs of haftaSayfalari) if (hs.ai === i) sira.push(hs.sayfa);
  });
  return sira;
}

/** Kaç sayfa eklenecek (pencerede önceden göstermek için). */
export function planlayiciSayfaSayisi(secenek) {
  return planlayiciSayfalari({ ...secenek, size: { w: 595, h: 842 }, defter: "-", uid: (() => { let i = 0; return () => "s" + (i++); })() }).length;
}
