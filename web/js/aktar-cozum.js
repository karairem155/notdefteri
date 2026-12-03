// İçe aktarmanın saf kısmı (ice-aktar.js kullanır; node testi doğrudan yükler — hiçbir şey içe aktarmaz):
//  - Markdown / düz metin → bloklar (başlık, paragraf, madde, yapılacak, kod, alıntı, tablo, görsel, çizgi)
//  - bloklar → sayfalar (yazı kutuları sayfaya sığacak şekilde satır satır bölünür)
//  - zip okuyucu (merkezi dizin; deflate için tarayıcının DecompressionStream('deflate-raw')'ı)
//  - Evernote .enex: akışla not not ayırma, not çözme, ENML → bloklar, MD5 (görsel eşleşmesi)

// ---------- metin yardımcıları ----------

const VARLIKLAR = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", laquo: "«", raquo: "»", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", bull: "•", middot: "·", copy: "©", reg: "®", trade: "™", euro: "€" };

/** HTML/XML varlıklarını çözer (&amp; &#231; &#xE7; …). */
export function varlikCoz(t) {
  return String(t).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (tam, v) => {
    if (v[0] === "#") {
      const n = v[1] === "x" || v[1] === "X" ? parseInt(v.slice(2), 16) : parseInt(v.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : tam;
    }
    const k = VARLIKLAR[v.toLowerCase()];
    return k != null ? k : tam;
  });
}

/** Markdown satır içi biçimi düz metne indirger (kalın/italik/kod işaretleri gider, bağlantı adresi parantezde). */
export function satirIci(t) {
  let s = String(t);
  const kodlar = [];
  s = s.replace(/`([^`]+)`/g, (_, k) => { kodlar.push(k); return `\u0000${kodlar.length - 1}\u0000`; });
  s = s.replace(/!\[([^\]]*)\]\([^)]*\)/g, (_, alt) => alt);
  s = s.replace(/\[([^\]]+)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g, (_, yazi, url) => (yazi.trim() === url.trim() ? url : `${yazi} (${url})`));
  s = s.replace(/<((?:https?:\/\/|mailto:)[^>\s]+)>/g, "$1");
  s = s.replace(/<br\s*\/?>/gi, "\n").replace(/<\/?[a-z][^>]*>/gi, "");
  s = s.replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, "$2");
  s = s.replace(/~~(?=\S)([\s\S]*?\S)~~/g, "$1");
  s = s.replace(/(^|[^\w*])\*(?=\S)([^*\n]*?\S)\*(?!\*)/g, "$1$2");
  s = s.replace(/(^|[^\w])_(?=\S)([^_\n]*?\S)_(?![\w])/g, "$1$2");
  s = s.replace(/\\([\\`*_{}[\]()#+\-.!|>~])/g, "$1");
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => kodlar[Number(i)]);
  return varlikCoz(s);
}

// ---------- Markdown → bloklar ----------

/**
 * Blok: { tur: "baslik", seviye, metin } | { tur: "paragraf", metin } | { tur: "madde", isaret, girinti, metin }
 * | { tur: "yapilacak", isaretli, girinti, metin } | { tur: "kod", metin } | { tur: "alinti", metin }
 * | { tur: "tablo", metin } | { tur: "gorsel", kaynak, alt } | { tur: "cizgi" }
 */
export function mdBloklari(metin) {
  const satirlar = String(metin || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  const bloklar = [];
  let i = 0;
  // YAML ön bilgisi (--- … ---) atlanır.
  if (/^---\s*$/.test(satirlar[0] || "")) {
    const son = satirlar.findIndex((s, k) => k > 0 && /^(---|\.\.\.)\s*$/.test(s));
    if (son > 0) i = son + 1;
  }
  let paragraf = null;   // satır listesi
  let alinti = null;
  let tablo = null;
  const paragrafiKapat = () => {
    if (paragraf && paragraf.length) {
      // Yumuşak satır sonu boşluk olur; iki boşlukla ya da ters bölüyle biten satır gerçek satır sonu.
      let t = "";
      paragraf.forEach((s, k) => {
        const sert = /( {2,}|\\)$/.test(s);
        const temiz = s.replace(/( {2,}|\\)$/, "").trim();
        t += temiz + (k < paragraf.length - 1 ? (sert ? "\n" : " ") : "");
      });
      const m = satirIci(t).trim();
      if (m) bloklar.push({ tur: "paragraf", metin: m });
    }
    paragraf = null;
  };
  const alintiyiKapat = () => { if (alinti) { const m = alinti.map(satirIci).join("\n").trim(); if (m) bloklar.push({ tur: "alinti", metin: m }); } alinti = null; };
  const tabloyuKapat = () => { if (tablo && tablo.length) bloklar.push({ tur: "tablo", metin: tablo.join("\n") }); tablo = null; };
  const hepsiniKapat = () => { paragrafiKapat(); alintiyiKapat(); tabloyuKapat(); };
  const sonMadde = () => { const b = bloklar[bloklar.length - 1]; return b && (b.tur === "madde" || b.tur === "yapilacak") ? b : null; };
  let bosSatirdan = true;
  for (; i < satirlar.length; i++) {
    const s = satirlar[i];
    let m;
    // Çitli kod bloğu
    if ((m = /^\s{0,3}(`{3,}|~{3,})/.exec(s))) {
      hepsiniKapat();
      const cit = m[1];
      const kod = [];
      for (i++; i < satirlar.length && !new RegExp("^\\s{0,3}" + cit[0] + "{" + cit.length + ",}\\s*$").test(satirlar[i]); i++) kod.push(satirlar[i]);
      bloklar.push({ tur: "kod", metin: kod.join("\n").replace(/\s+$/, "") });
      bosSatirdan = false;
      continue;
    }
    if (!s.trim()) { hepsiniKapat(); bosSatirdan = true; continue; }
    // Setext başlık (alt çizgili)
    if (paragraf && paragraf.length && (m = /^\s{0,3}(=+|-+)\s*$/.exec(s))) {
      const metin2 = satirIci(paragraf.join(" ")).trim();
      paragraf = null;
      if (metin2) bloklar.push({ tur: "baslik", seviye: m[1][0] === "=" ? 1 : 2, metin: metin2 });
      continue;
    }
    if ((m = /^\s{0,3}(#{1,6})(?:\s+(.*?))?\s*#*\s*$/.exec(s))) {
      hepsiniKapat();
      const metin2 = satirIci(m[2] || "").trim();
      if (metin2) bloklar.push({ tur: "baslik", seviye: m[1].length, metin: metin2 });
      bosSatirdan = false;
      continue;
    }
    if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(s)) { hepsiniKapat(); bloklar.push({ tur: "cizgi" }); continue; }
    if ((m = /^\s*!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)\s*$/.exec(s))) {
      hepsiniKapat();
      bloklar.push({ tur: "gorsel", kaynak: m[2], alt: m[1] });
      continue;
    }
    if ((m = /^(\s*)[-*+]\s+\[( |x|X)\]\s+(.*)$/.exec(s))) {
      hepsiniKapat();
      bloklar.push({ tur: "yapilacak", isaretli: m[2] !== " ", girinti: Math.min(4, Math.floor(m[1].replace(/\t/g, "  ").length / 2)), metin: satirIci(m[3]).trim() });
      bosSatirdan = false;
      continue;
    }
    if ((m = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/.exec(s))) {
      hepsiniKapat();
      const sirali = /\d/.test(m[2]);
      bloklar.push({ tur: "madde", isaret: sirali ? m[2].replace(")", ".") : "•", girinti: Math.min(4, Math.floor(m[1].replace(/\t/g, "  ").length / 2)), metin: satirIci(m[3]).trim() });
      bosSatirdan = false;
      continue;
    }
    if ((m = /^\s{0,3}>\s?(.*)$/.exec(s))) {
      paragrafiKapat(); tabloyuKapat();
      (alinti = alinti || []).push(m[1]);
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(s)) {
      paragrafiKapat(); alintiyiKapat();
      if (/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(s)) continue;   // ayraç satırı
      const hucreler = s.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => satirIci(c.trim()));
      (tablo = tablo || []).push(hucreler.join("  ·  "));
      continue;
    }
    // Madde devamı (girintili satır, araya boş satır girmeden)
    const madde = sonMadde();
    if (madde && !paragraf && !bosSatirdan && /^\s{2,}\S/.test(s)) { madde.metin = (madde.metin + " " + satirIci(s.trim())).trim(); continue; }
    alintiyiKapat(); tabloyuKapat();
    (paragraf = paragraf || []).push(s);
    bosSatirdan = false;
  }
  hepsiniKapat();
  return bloklar;
}

/** Düz metin → paragraflar (boş satırla ayrılan; tek satır sonları korunur). */
export function metinBloklari(metin) {
  return String(metin || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split(/\n[ \t]*\n+/)
    .map((p) => p.replace(/\s+$/, "").replace(/^\n+/, ""))
    .filter((p) => p.trim())
    .map((p) => ({ tur: "paragraf", metin: p }));
}

// ---------- satırlara bölme ve sayfalama ----------

/**
 * Metni genişliğe göre görsel satırlara böler (ekrandaki white-space: pre-wrap + word-break: break-word).
 * Her parça { t, ayrac }: ayrac bir önceki parçayla arasındaki karakter ("\n" mantıksal satır sonu,
 * " " kelime arası sarma, "" uzun kelimenin bölündüğü yer). Parçalar ayraçlarıyla birleşince metin geri gelir.
 */
export function satirlaraBol(metin, genislik, olc) {
  const out = [];
  String(metin).split("\n").forEach((satir, li) => {
    let ayracSirasi = li === 0 ? "" : "\n";   // bir sonraki satırın ayracı
    if (!satir) { out.push({ t: "", ayrac: ayracSirasi }); return; }
    let mevcut = null;
    for (const kelime of satir.split(" ")) {
      if (mevcut) {
        const deneme = mevcut.t + " " + kelime;
        if (olc(deneme) <= genislik) { mevcut.t = deneme; continue; }
        out.push(mevcut);
        mevcut = null;
        ayracSirasi = " ";
      }
      if (olc(kelime) <= genislik) { mevcut = { t: kelime, ayrac: ayracSirasi }; continue; }
      // Tek başına sığmayan kelime harf harf bölünür; son parça açık kalır (devamı eklenebilsin).
      let parca = "";
      let ayrac = ayracSirasi;
      for (const ch of kelime) {
        if (parca && olc(parca + ch) > genislik) { out.push({ t: parca, ayrac }); ayrac = ""; parca = ch; }
        else parca += ch;
      }
      mevcut = { t: parca, ayrac };
    }
    if (mevcut) out.push(mevcut);
  });
  return out;
}

/** satirlaraBol parçalarından metni geri kurar. */
export function parcalardanMetin(parcalar) {
  return parcalar.map((p, i) => (i ? p.ayrac + p.t : p.t)).join("");
}

export const ICE_YAZI_TIPI = "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
export const ICE_KOD_YAZI_TIPI = "ui-monospace, Menlo, Consolas, monospace";

const STIL = {
  baslik1: { boy: 30, once: 20, sonra: 6 },
  baslik2: { boy: 25, once: 18, sonra: 4 },
  baslik3: { boy: 21, once: 14, sonra: 2 },
  baslik4: { boy: 19, once: 12, sonra: 2 },
  paragraf: { boy: 18, once: 8, sonra: 0 },
  madde: { boy: 18, once: 2, sonra: 0 },
  yapilacak: { boy: 18, once: 2, sonra: 0 },
  kod: { boy: 15, once: 10, sonra: 2, font: ICE_KOD_YAZI_TIPI },
  alinti: { boy: 18, once: 10, sonra: 2, renk: "#6E6E73" },
  tablo: { boy: 16, once: 10, sonra: 2 },
  gorsel: { once: 10, sonra: 4 },
  cizgi: { once: 10, sonra: 10 }
};
const stilAdi = (b) => (b.tur === "baslik" ? "baslik" + Math.min(4, b.seviye || 1) : b.tur);

let kimlikSayaci = 0;
const kimlik = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : "ic-" + Date.now().toString(36) + "-" + (kimlikSayaci++).toString(36));

/**
 * Blokları sayfalara yerleştirir. secenek: { sayfa: { w, h }, kenar = 48, olc(metin, boy, font) → genişlik,
 * font }. Görsel blokları önceden çözülmüş olmalı: { tur: "gorsel", asset, w, h } (asset yoksa atlanır).
 * Dönüş: [{ objects: [...], strokes: [...] }] — her sayfa en az bir öğe içerir.
 * Yazı kutusu: ekrandaki .text-content gibi 6/8 iç boşluk, satır yüksekliği 1,25.
 */
export function sayfalaraBol(bloklar, secenek) {
  const { sayfa, olc } = secenek;
  const kenar = secenek.kenar ?? 48;
  const govdeFont = secenek.font || ICE_YAZI_TIPI;
  const icerikW = sayfa.w - kenar * 2;
  const altSinir = sayfa.h - kenar;
  const sayfalar = [];
  let s = null;
  let y = kenar;
  let z = 1;
  const yeniSayfa = () => { s = { objects: [], strokes: [] }; sayfalar.push(s); y = kenar; z = 1; };
  const bos = () => !s || (!s.objects.length && !s.strokes.length);
  yeniSayfa();
  for (let bi = 0; bi < bloklar.length; bi++) {
    const b = bloklar[bi];
    const st = STIL[stilAdi(b)] || STIL.paragraf;
    if (b.tur === "cizgi") {
      if (!bos()) y += st.once;
      if (y + st.sonra > altSinir) { yeniSayfa(); continue; }
      s.strokes.push({ id: kimlik(), tool: "fineliner", color: "#C7C7CC", width: 1, points: [[kenar, y, 0.5], [kenar + icerikW, y, 0.5]] });
      y += st.sonra;
      continue;
    }
    if (b.tur === "gorsel") {
      if (!b.asset || !(b.w > 0) || !(b.h > 0)) continue;
      // Fotoğraf nesnesinin polaroid çerçevesi: yanlarda 7, altta 18 birim.
      const maxW = icerikW - 14, maxH = altSinir - kenar - 25;
      const k = Math.min(1, maxW / b.w, maxH / b.h);
      const gw = Math.max(8, Math.round(b.w * k)), gh = Math.max(8, Math.round(b.h * k));
      if (!bos()) y += st.once;
      if (!bos() && y + gh + 25 > altSinir) yeniSayfa();
      s.objects.push({ id: kimlik(), kind: "photo", asset: b.asset, rect: { x: Math.round(kenar + (icerikW - gw - 14) / 2), y: Math.round(y), w: gw + 14, h: gh + 25 }, rotation: 0, z: z++ });
      y += gh + 25 + st.sonra;
      continue;
    }
    const boy = st.boy;
    const font = st.font || govdeFont;
    const lh = boy * 1.25;
    const girinti = b.tur === "madde" || b.tur === "yapilacak" ? (b.girinti || 0) * 24 : 0;
    const kutuW = icerikW - girinti;
    let metin = b.metin || "";
    if (b.tur === "madde") metin = `${b.isaret || "•"} ${metin}`;
    else if (b.tur === "yapilacak") metin = `[${b.isaretli ? "x" : " "}] ${metin}`;
    if (!metin.trim()) continue;
    // Yapılacak kutusunda ekran satır başına onay kutusu koyar (yaklaşık 26 birim): sarma o kadar dar.
    const sarmaW = kutuW - 16 - (b.tur === "yapilacak" ? 26 : 0);
    let parcalar = satirlaraBol(metin, sarmaW, (t) => olc(t, boy, font));
    if (!bos()) y += st.once;
    // Başlık sonraki bloktan ayrılmasın: altında en az iki satırlık yer yoksa yeni sayfa.
    if (b.tur === "baslik" && !bos() && y + parcalar.length * lh + 12 + 2 * 18 * 1.25 + 8 > altSinir) yeniSayfa();
    while (parcalar.length) {
      const sigan = Math.floor((altSinir - y - 12) / lh);
      // Dolu sayfada hiç satır sığmıyorsa ya da devamı olan bir paragrafın tek satırı kalıyorsa yeni sayfa.
      // Boş sayfada (sayfadan büyük yazı) en az bir satır yine de konur.
      if (!bos() && (sigan < 1 || (sigan < 2 && parcalar.length > 1))) { yeniSayfa(); continue; }
      const n = Math.max(1, Math.min(parcalar.length, sigan));
      const parca = parcalar.slice(0, n);
      const yazi = parcalardanMetin(parca).replace(/^\n+/, "");
      const o = { id: kimlik(), kind: "text", text: yazi, font, size: boy, color: st.renk || "#1C1C1E", rect: { x: kenar + girinti, y: Math.round(y), w: kutuW, h: Math.ceil(n * lh + 12) }, rotation: 0, z: z++ };
      if (b.tur === "yapilacak") o.todo = true;
      s.objects.push(o);
      y += n * lh + 12;
      parcalar = parcalar.slice(n);
      if (parcalar.length) {
        // Bölünen paragrafın devamı: yeni sayfada ayraç düşer; yapılacak/madde devamı aynı kutu türünde.
        parcalar[0] = { t: parcalar[0].t, ayrac: "" };
        yeniSayfa();
      }
    }
    y += st.sonra;
  }
  return sayfalar.filter((p) => p.objects.length || p.strokes.length);
}

// ---------- zip okuyucu ----------

const u16 = (v, o) => v.getUint16(o, true);
const u32 = (v, o) => v.getUint32(o, true);
const u64 = (v, o) => u32(v, o) + u32(v, o + 4) * 0x100000000;

async function dilim(blob, bas, son) {
  return new DataView(await blob.slice(bas, son).arrayBuffer());
}

/**
 * Zip'in merkezi dizinini okur (dosyanın tamamını belleğe almadan: yalnız sondaki dizin dilimi).
 * Dönüş: [{ ad, yontem, sikisik, boyut, yerelOfset, sifreli, klasor }]. ZIP64 desteklenir.
 */
export async function zipGirdileri(blob) {
  const boy = blob.size;
  if (boy < 22) throw new Error("zip dosyası değil");
  const aramaBoyu = Math.min(boy, 65557);
  const son = await dilim(blob, boy - aramaBoyu, boy);
  let eocd = -1;
  for (let i = son.byteLength - 22; i >= 0; i--) if (u32(son, i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("zip dosyası değil");
  let adet = u16(son, eocd + 10);
  let dizinBoyu = u32(son, eocd + 12);
  let dizinOfset = u32(son, eocd + 16);
  if (adet === 0xffff || dizinBoyu === 0xffffffff || dizinOfset === 0xffffffff) {
    // ZIP64: konum belirteci EOCD'nin hemen önünde.
    const yer = eocd - 20;
    if (yer >= 0 && u32(son, yer) === 0x07064b50) {
      const z64 = Number(u64(son, yer + 8));
      const k = await dilim(blob, z64, z64 + 56);
      if (u32(k, 0) === 0x06064b50) { adet = u64(k, 32); dizinBoyu = u64(k, 40); dizinOfset = u64(k, 48); }
    }
  }
  const d = await dilim(blob, dizinOfset, dizinOfset + dizinBoyu);
  const cozucu = new TextDecoder("utf-8");
  const girdiler = [];
  let p = 0;
  for (let n = 0; n < adet && p + 46 <= d.byteLength; n++) {
    if (u32(d, p) !== 0x02014b50) break;
    const bayrak = u16(d, p + 8);
    const yontem = u16(d, p + 10);
    let sikisik = u32(d, p + 20);
    let boyut = u32(d, p + 24);
    const adBoy = u16(d, p + 28), ekBoy = u16(d, p + 30), yorumBoy = u16(d, p + 32);
    let yerelOfset = u32(d, p + 42);
    const ad = cozucu.decode(new Uint8Array(d.buffer, d.byteOffset + p + 46, adBoy));
    // ZIP64 ek alanı (0x0001): 0xFFFFFFFF olan değerler sırayla burada.
    let e = p + 46 + adBoy;
    const eSon = e + ekBoy;
    while (e + 4 <= eSon) {
      const kimlik2 = u16(d, e), uz = u16(d, e + 2);
      if (kimlik2 === 0x0001) {
        let q = e + 4;
        if (boyut === 0xffffffff) { boyut = u64(d, q); q += 8; }
        if (sikisik === 0xffffffff) { sikisik = u64(d, q); q += 8; }
        if (yerelOfset === 0xffffffff) { yerelOfset = u64(d, q); q += 8; }
      }
      e += 4 + uz;
    }
    girdiler.push({ ad, yontem, sikisik, boyut, yerelOfset, sifreli: !!(bayrak & 1), klasor: ad.endsWith("/") });
    p += 46 + adBoy + ekBoy + yorumBoy;
  }
  return girdiler;
}

/** Zip girdisinin içeriğini Blob olarak verir (yalnız o girdinin dilimi okunur; deflate akışla çözülür). */
export async function zipGirdiBlob(blob, girdi, tur = "") {
  if (girdi.sifreli) throw new Error("şifreli zip girdisi");
  const yerel = await dilim(blob, girdi.yerelOfset, girdi.yerelOfset + 30);
  if (u32(yerel, 0) !== 0x04034b50) throw new Error("bozuk zip girdisi");
  const veriBas = girdi.yerelOfset + 30 + u16(yerel, 26) + u16(yerel, 28);
  const ham = blob.slice(veriBas, veriBas + girdi.sikisik);
  if (girdi.yontem === 0) return new Blob([ham], { type: tur });
  if (girdi.yontem !== 8) throw new Error("desteklenmeyen sıkıştırma (" + girdi.yontem + ")");
  if (typeof DecompressionStream === "undefined") throw new Error("bu tarayıcı zip açamıyor");
  const akis = ham.stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const sonuc = await new Response(akis).blob();
  return tur ? new Blob([sonuc], { type: tur }) : sonuc;
}

/** Zip içindeki işe yaramaz girdiler: klasörler, macOS çatal dosyaları, gizli dosyalar. */
export function zipGirdisiAtlanir(g) {
  if (g.klasor) return true;
  const ad = g.ad.split("/").pop();
  return g.ad.startsWith("__MACOSX/") || ad.startsWith("._") || ad === ".DS_Store" || ad === "Thumbs.db" || !ad;
}

// ---------- dosya türü ----------

const GORSEL_UZANTI = /\.(png|jpe?g|gif|webp|heic|heif|bmp|avif)$/i;

/** Dosya adından/MIME'den içe aktarma türü: "pdf" | "gorsel" | "md" | "metin" | "enex" | "zip" | null. */
export function dosyaTuru(ad, mime = "") {
  const a = String(ad || "").toLowerCase();
  if (a.endsWith(".zip") || mime === "application/zip" || mime === "application/x-zip-compressed") return "zip";
  if (a.endsWith(".pdf") || mime === "application/pdf") return "pdf";
  if (a.endsWith(".enex")) return "enex";
  if (/\.(md|markdown|mdown|mkd)$/.test(a) || mime === "text/markdown") return "md";
  if (a.endsWith(".txt") || mime === "text/plain") return "metin";
  if (GORSEL_UZANTI.test(a) || (mime.startsWith("image/") && mime !== "image/svg+xml")) return "gorsel";
  return null;
}

export function gorselMime(ad) {
  const u = (/\.([a-z0-9]+)$/i.exec(ad || "") || [])[1];
  return { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", heic: "image/heic", heif: "image/heif", bmp: "image/bmp", avif: "image/avif", pdf: "application/pdf" }[(u || "").toLowerCase()] || "";
}

/** Dosya adından defter adı (uzantısız, klasör yolu atılmış). */
export function dosyaAdi(ad) {
  return String(ad || "").split("/").pop().replace(/\.[^.]+$/, "").trim();
}

// ---------- Evernote .enex ----------

/**
 * .enex akışını not not ayırır: her <note>…</note> parçası ayrı verilir, öncesi bellekten atılır
 * (yüzlerce MB'lık dışa aktarmada bütün dosya bellekte durmasın). `akis`: ReadableStream<Uint8Array>.
 */
export async function* enexNotlari(akis) {
  const okuyucu = akis.pipeThrough(new TextDecoderStream("utf-8")).getReader();
  let tampon = "";
  for (;;) {
    const { value, done } = await okuyucu.read();
    if (value) tampon += value;
    for (;;) {
      const bas = tampon.indexOf("<note>") >= 0 ? tampon.indexOf("<note>") : tampon.search(/<note[\s>]/);
      if (bas < 0) { tampon = tampon.slice(-16); break; }
      const son = tampon.indexOf("</note>", bas);
      if (son < 0) { if (bas > 0) tampon = tampon.slice(bas); break; }
      yield tampon.slice(bas, son + 7);
      tampon = tampon.slice(son + 7);
    }
    if (done) break;
  }
}

const etiketIci = (xml, ad) => {
  const m = new RegExp(`<${ad}(?:\\s[^>]*)?>([\\s\\S]*?)</${ad}>`).exec(xml);
  return m ? m[1] : null;
};
const cdata = (t) => (t == null ? null : t.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1"));

/** Evernote tarihi (20201231T235959Z) → ms. */
export function enexTarih(t) {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(String(t || "").trim());
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null;
}

/** Bir <note> parçasını çözer: { baslik, olusturma, guncelleme, enml, kaynaklar: [{ mime, ad, base64, w, h }] }. */
export function enexNotCoz(xml) {
  const baslik = varlikCoz(cdata(etiketIci(xml, "title")) || "").trim();
  const enml = cdata(etiketIci(xml, "content")) || "";
  const kaynaklar = [];
  const re = /<resource>([\s\S]*?)<\/resource>/g;
  let m;
  while ((m = re.exec(xml))) {
    const r = m[1];
    const veri = /<data(?:\s[^>]*)?>([\s\S]*?)<\/data>/.exec(r);
    if (!veri) continue;
    const ad = etiketIci(r, "file-name");
    kaynaklar.push({
      mime: (etiketIci(r, "mime") || "").trim(),
      ad: ad ? varlikCoz(ad).trim() : "",
      base64: veri[1].replace(/\s+/g, ""),
      w: parseInt(etiketIci(r, "width") || "0", 10) || 0,
      h: parseInt(etiketIci(r, "height") || "0", 10) || 0
    });
  }
  return { baslik, olusturma: enexTarih(etiketIci(xml, "created")), guncelleme: enexTarih(etiketIci(xml, "updated")), enml, kaynaklar };
}

export function base64Bayt(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const BLOK_ETIKETLER = new Set(["div", "p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "ul", "ol", "blockquote", "pre", "table", "tr", "en-note", "section", "article", "header", "footer", "dl", "dt", "dd", "center"]);

/**
 * ENML (Evernote notunun HTML'i) → bloklar. Görseller { tur: "gorsel", hash } olarak gelir (kaynak MD5'i).
 * Evernote her satırı bir <div>'e koyar: art arda div'ler tek paragrafta satır satır birleşir,
 * boş div (<div><br/></div>) paragrafı bitirir.
 */
export function enmlBloklari(enml) {
  const html = String(enml || "").replace(/<\?xml[\s\S]*?\?>/g, "").replace(/<!DOCTYPE[\s\S]*?>/gi, "").replace(/<!--[\s\S]*?-->/g, "");
  const bloklar = [];
  let satir = "";               // birikmekte olan satır (satır içi metin)
  let paragraf = [];            // art arda div satırları
  let tur = null;               // o anki blok türü (baslik/madde/alinti/kod)
  let seviye = 0;
  const listeler = [];          // { sirali, sayac }
  let todo = null;              // satırın başındaki en-todo (true/false)
  let preIcinde = 0;
  let hucre = false;
  const satiriBitir = (bosParagrafBitirir) => {
    const t = preIcinde ? satir.replace(/^\n+|\s+$/g, "") : satir.replace(/[ \t ]+/g, " ").replace(/ *\n */g, "\n").trim().replace(/ ?\u0001 ?/g, "  ·  ");
    satir = "";
    if (!t && todo === null) { if (bosParagrafBitirir) paragrafiBitir(); return; }
    if (todo !== null) { paragrafiBitir(); bloklar.push({ tur: "yapilacak", isaretli: todo, girinti: Math.max(0, listeler.length - 1), metin: t }); todo = null; return; }
    if (tur === "baslik") { paragrafiBitir(); bloklar.push({ tur: "baslik", seviye, metin: t }); return; }
    if (tur === "madde") {
      paragrafiBitir();
      const l = listeler[listeler.length - 1];
      bloklar.push({ tur: "madde", isaret: l && l.sirali ? `${++l.sayac}.` : "•", girinti: Math.max(0, listeler.length - 1), metin: t });
      return;
    }
    if (tur === "kod") { paragrafiBitir(); bloklar.push({ tur: "kod", metin: t }); return; }
    if (tur === "alinti") { paragrafiBitir(); bloklar.push({ tur: "alinti", metin: t }); return; }
    paragraf.push(t);
  };
  const paragrafiBitir = () => {
    if (paragraf.length) bloklar.push({ tur: "paragraf", metin: paragraf.join("\n") });
    paragraf = [];
  };
  const re = /<(\/?)([a-zA-Z][\w:-]*)([^>]*?)(\/?)>|([^<]+)/g;
  let m;
  const turYigini = [];
  while ((m = re.exec(html))) {
    if (m[5] != null) {
      const metin = varlikCoz(m[5]);
      satir += preIcinde ? metin : metin.replace(/[\r\n]+/g, " ");
      continue;
    }
    const kapanis = m[1] === "/";
    const ad = m[2].toLowerCase();
    const oz = m[3] || "";
    const kendi = m[4] === "/" || ad === "br" || ad === "hr" || ad === "img" || ad === "en-media" || ad === "en-todo" || ad === "en-crypt";
    if (ad === "br") { if (preIcinde) satir += "\n"; else if (satir.trim() || todo !== null) satir += "\n"; else satiriBitir(true); continue; }
    if (ad === "en-todo") { if (!kapanis) { if (satir.trim()) satiriBitir(false); todo = /checked\s*=\s*["']?true/i.test(oz); } continue; }
    if (ad === "en-media" || ad === "img") {
      if (kapanis) continue;
      const hash = (/hash\s*=\s*["']([0-9a-f]{32})["']/i.exec(oz) || [])[1];
      if (satir.trim() || todo !== null) satiriBitir(false);
      paragrafiBitir();
      if (hash) bloklar.push({ tur: "gorsel", hash: hash.toLowerCase() });
      continue;
    }
    if (ad === "en-crypt") { if (!kapanis) { re.lastIndex = html.indexOf("</en-crypt>", re.lastIndex) + 11 || html.length; } continue; }
    if (ad === "hr") { satiriBitir(false); paragrafiBitir(); bloklar.push({ tur: "cizgi" }); continue; }
    if (ad === "td" || ad === "th") { if (kapanis) hucre = true; else if (hucre && satir.trim()) satir += "\u0001"; continue; }
    if (ad === "style" || ad === "script" || ad === "title" || ad === "head") {
      if (!kapanis && !kendi) { const k = html.toLowerCase().indexOf(`</${ad}>`, re.lastIndex); re.lastIndex = k < 0 ? html.length : k + ad.length + 3; }
      continue;
    }
    if (!BLOK_ETIKETLER.has(ad)) continue;   // span, b, i, a, font … satır içi: yalnız metin kalır
    // Blok sınırı: birikmiş satır biter.
    if (ad === "tr") { if (kapanis) { hucre = false; satiriBitir(false); } continue; }
    if (ad === "ul" || ad === "ol") {
      satiriBitir(false);
      if (kapanis) listeler.pop(); else { paragrafiBitir(); listeler.push({ sirali: ad === "ol", sayac: 0 }); }
      continue;
    }
    if (kapanis) {
      const bosBitirir = ad === "div" || ad === "p";
      satiriBitir(bosBitirir);
      if (ad === "p" || ad === "blockquote" || ad === "pre" || /^h\d$/.test(ad) || ad === "table" || ad === "li") paragrafiBitir();
      if (ad === "pre") preIcinde = Math.max(0, preIcinde - 1);
      const onceki = turYigini.pop();
      tur = onceki ? onceki.tur : null; seviye = onceki ? onceki.seviye : 0;
      continue;
    }
    if (kendi) continue;
    satiriBitir(false);
    turYigini.push({ tur, seviye });
    if (/^h\d$/.test(ad)) { tur = "baslik"; seviye = Math.min(6, +ad[1]); }
    else if (ad === "li") tur = "madde";
    else if (ad === "blockquote") tur = "alinti";
    else if (ad === "pre") { tur = "kod"; preIcinde++; }
    if (ad === "p" || ad === "blockquote" || ad === "pre" || /^h\d$/.test(ad) || ad === "table") paragrafiBitir();
  }
  satiriBitir(false);
  paragrafiBitir();
  return bloklar;
}

// ---------- MD5 (Evernote görsel kimliği: içeriğin MD5'i) ----------

const MD5_S = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
const MD5_K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0);

/** Baytların MD5 özeti (küçük harf onaltılık). */
export function md5(bytes) {
  const n = bytes.length;
  const toplam = (((n + 8) >> 6) + 1) * 64;
  const v = new Uint8Array(toplam);
  v.set(bytes);
  v[n] = 0x80;
  const bit = n * 8;
  const dv = new DataView(v.buffer);
  dv.setUint32(toplam - 8, bit >>> 0, true);
  dv.setUint32(toplam - 4, Math.floor(bit / 0x100000000), true);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  const M = new Uint32Array(16);
  for (let off = 0; off < toplam; off += 64) {
    for (let i = 0; i < 16; i++) M[i] = dv.getUint32(off + i * 4, true);
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      F = (F + A + MD5_K[i] + M[g]) >>> 0;
      A = D; D = C; C = B;
      B = (B + ((F << MD5_S[i]) | (F >>> (32 - MD5_S[i])))) >>> 0;
    }
    a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
  }
  const hex = (x) => [0, 8, 16, 24].map((s) => ((x >>> s) & 255).toString(16).padStart(2, "0")).join("");
  return hex(a0) + hex(b0) + hex(c0) + hex(d0);
}
