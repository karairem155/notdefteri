// Nesne sürüklerken hizalama kılavuzları, eşit aralık ve ızgaraya yapışma (rakip denetimi 2.3).
// Modül bağımsız (içe aktarma yok): test/nesne-testi.mjs doğrudan yüklüyor.
//
// Hepsi sayfa biriminde, döndürülmüş nesnede de eksene hizalı kutuyla (Keynote ve Goodnotes da
// kılavuzu kutuya göre çiziyor). Eşik ekran pikseliyle verilir, çağıran ölçeğe böler.

/** rect'in x'te (sol, orta, sağ) ve y'de (üst, orta, alt) çizgileri. */
const xler = (r) => [r.x, r.x + r.w / 2, r.x + r.w];
const yler = (r) => [r.y, r.y + r.h / 2, r.y + r.h];

/**
 * Sürüklenen kutuyu yakın kılavuza yapıştırır.
 * rect: sürüklenen kutu { x, y, w, h }; digerleri: aynı sayfadaki öbür kutular; sayfa: { w, h }.
 * secenek: { esik (nokta), izgara (nokta; 0 = yok), kenar (sayfa kenar boşluğu; 0 = yok) }
 * Dönen: { x, y, cizgiler: [{ yon: "dikey"|"yatay", konum, bas, son }], araliklar: [{ yon, bas, son, konum }] }
 */
export function hizala(rect, digerleri, sayfa, secenek = {}) {
  const esik = secenek.esik == null ? 6 : secenek.esik;
  const izgara = secenek.izgara || 0;
  const hedefX = [{ v: 0, sayfa: true }, { v: sayfa.w / 2, sayfa: true }, { v: sayfa.w, sayfa: true }];
  const hedefY = [{ v: 0, sayfa: true }, { v: sayfa.h / 2, sayfa: true }, { v: sayfa.h, sayfa: true }];
  if (secenek.kenar) { hedefX.push({ v: secenek.kenar, sayfa: true }, { v: sayfa.w - secenek.kenar, sayfa: true }); hedefY.push({ v: secenek.kenar, sayfa: true }, { v: sayfa.h - secenek.kenar, sayfa: true }); }
  for (const d of digerleri) {
    for (const v of xler(d)) hedefX.push({ v, kutu: d });
    for (const v of yler(d)) hedefY.push({ v, kutu: d });
  }
  const enYakin = (kendi, hedefler) => {
    let iyi = null;
    for (const [i, k] of kendi.entries()) {
      for (const t of hedefler) {
        const fark = t.v - k;
        if (Math.abs(fark) <= esik && (!iyi || Math.abs(fark) < Math.abs(iyi.fark) - 1e-9)) iyi = { fark, hedef: t, i };
      }
    }
    return iyi;
  };
  let x = rect.x, y = rect.y;
  const cizgiler = [], araliklar = [];
  const ex = enYakin(xler(rect), hedefX);
  const ey = enYakin(yler(rect), hedefY);
  if (ex) x += ex.fark;
  if (ey) y += ey.fark;

  // Eşit aralık: yan yana (dikeyde örtüşen) iki komşunun tam ortası.
  const yatayEsit = !ex && esitAralik(rect, digerleri, "x", esik);
  if (yatayEsit) { x = yatayEsit.konum; araliklar.push(...yatayEsit.araliklar(y)); }
  const dikeyEsit = !ey && esitAralik({ ...rect, x }, digerleri, "y", esik);
  if (dikeyEsit) { y = dikeyEsit.konum; araliklar.push(...dikeyEsit.araliklar(x)); }

  // Izgara: kılavuz ve eşit aralık yoksa sol üst köşe ızgara çizgisine.
  if (izgara > 0) {
    if (!ex && !yatayEsit) { const gx = Math.round(x / izgara) * izgara; if (Math.abs(gx - x) <= esik) x = gx; }
    if (!ey && !dikeyEsit) { const gy = Math.round(y / izgara) * izgara; if (Math.abs(gy - y) <= esik) y = gy; }
  }

  const son = { x, y, w: rect.w, h: rect.h };
  if (ex) {
    const konum = ex.hedef.v;
    const kutular = [son, ...(ex.hedef.kutu ? [ex.hedef.kutu] : [])];
    cizgiler.push(ex.hedef.sayfa ? { yon: "dikey", konum, bas: 0, son: sayfa.h }
      : { yon: "dikey", konum, bas: Math.min(...kutular.map((k) => k.y)), son: Math.max(...kutular.map((k) => k.y + k.h)) });
  }
  if (ey) {
    const konum = ey.hedef.v;
    const kutular = [son, ...(ey.hedef.kutu ? [ey.hedef.kutu] : [])];
    cizgiler.push(ey.hedef.sayfa ? { yon: "yatay", konum, bas: 0, son: sayfa.w }
      : { yon: "yatay", konum, bas: Math.min(...kutular.map((k) => k.x)), son: Math.max(...kutular.map((k) => k.x + k.w)) });
  }
  return { x, y, cizgiler, araliklar };
}

/** eksen "x": dikeyde örtüşen sol ve sağ komşu arasında ortalanma; "y": yatayda örtüşen üst/alt. */
function esitAralik(rect, digerleri, eksen, esik) {
  const X = eksen === "x";
  const bas = (r) => (X ? r.x : r.y), boy = (r) => (X ? r.w : r.h);
  const obasi = (r) => (X ? r.y : r.x), oboy = (r) => (X ? r.h : r.w);
  const ortusur = (r) => obasi(r) < obasi(rect) + oboy(rect) && obasi(r) + oboy(r) > obasi(rect);
  const yanlar = digerleri.filter(ortusur);
  let once = null, sonra = null;
  for (const d of yanlar) {
    if (bas(d) + boy(d) <= bas(rect) + esik && (!once || bas(d) + boy(d) > bas(once) + boy(once))) once = d;
    if (bas(d) >= bas(rect) + boy(rect) - esik && (!sonra || bas(d) < bas(sonra))) sonra = d;
  }
  if (!once || !sonra) return null;
  const konum = (bas(once) + boy(once) + bas(sonra) - boy(rect)) / 2;
  if (Math.abs(konum - bas(rect)) > esik) return null;
  const bosluk = konum - (bas(once) + boy(once));
  if (bosluk < 1) return null;
  return {
    konum,
    // Aralık işaretleri iki boşluğun ortasından (öbür eksende kutunun ortası).
    araliklar: (obas) => {
      const orta = obas + oboy(rect) / 2;
      return [
        { yon: eksen, bas: bas(once) + boy(once), son: konum, konum: orta },
        { yon: eksen, bas: konum + boy(rect), son: bas(sonra), konum: orta }
      ];
    }
  };
}

// ---------- sayfalar arası taşıma (2.16): eşli Geri Al kararları ----------
// Taşıma iki sayfanın yığınına birer adım koyar. Değişmez: taşınan nesne her an tam bir sayfada.

/**
 * Eşli adım öbür sayfanın yığınında (geri alırken undo, ileri alırken redo) nerede:
 * "birlikte" — en üstte, iki taraf birlikte alınır; "bekle" — daha derinde, hiçbir şey alınmaz
 * (önce öbür sayfadakiler); "kayip" — yok (sayfa silindi, geçmiş sınırdan düştü, ileri al silindi).
 */
export function esliGeriKarari(esYigin, esAdim) {
  if (!esYigin || !esYigin.length) return "kayip";
  if (esYigin[esYigin.length - 1] === esAdim) return "birlikte";
  return esYigin.includes(esAdim) ? "bekle" : "kayip";
}

/**
 * Eşi kayıp taşıma tek tarafta geri alındıktan sonra öbür sayfanın nesneleri (yeni dizi):
 * kaynak geri aldıysa (nesne ona döndü) hedefteki kopyalar kalkar; hedef geri aldıysa (nesne ondan
 * çıktı) kaynakta yoksa asıl hâliyle geri konur. tasima: { nesneler: [{ nesne, hedefId }] }.
 */
export function tekTarafliDuzeltme(oburNesneler, tasima, kaynakGeriAldi) {
  let liste = (oburNesneler || []).slice();
  for (const n of tasima.nesneler) {
    if (kaynakGeriAldi) liste = liste.filter((o) => o.id !== n.hedefId);
    else if (!liste.some((o) => o.id === n.nesne.id)) liste.push(structuredClone(n.nesne));
  }
  return liste;
}
