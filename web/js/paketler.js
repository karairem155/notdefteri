// Çıkartma / washi paketleri (11.6): yalnız altyapı ve içe aktarma. İçerik uygulamayla gelmiyor;
// kullanıcı kendi paketini (bir .zip ya da birden çok görsel) içe aktarır.
//
// Veri ayarlarda: settings.cikartmaPaketleri = [{ id, ad, tur: "cikartma" | "washi", tarih, gorseller: [{ asset, w, h }] }].
// Görseller ortak dosya deposunda (store.importAsset); dosya temizliği (removeUnreferencedAssets)
// paketlerdeki görselleri silmez. Yedekle birlikte taşınır (ayarlar ve dosyalar yedeğe giriyor).
// Görsele dokununca sayfaya çıkartma olarak konur (editörün "kendi çıkartmam" yolu).
//
// Editörden gelen ctx: { koy({ asset, w, h }) }

import { store, uid } from "./store.js";
import { h, svgIcon, toast, actionSheet, promptDialog, confirmDialog, pressable } from "./ui.js";
import { levhaAc, mdlGrup, mdlBolum } from "./levha.js";
import { paketleriOku, paketGorselMi, gorselTuru, paketAdi, PAKET_EN_COK, PAKET_DOSYA_EN_COK } from "./moduller-veri.js";
import { zipDosyaGirdileri, zipGirdiBlob, zipGirdisiAtlanir } from "./zip.js";

const EN_UZUN = 1200;   // içe aktarılan görselin en uzun kenarı (piksel): paket yüzlerce görsel olabilir

const paketler = () => paketleriOku(store.settings.cikartmaPaketleri);
const yaz = (liste) => store.setSetting("cikartmaPaketleri", liste);

/** Dosya seçtirir (zip ya da görseller, birden çok). */
function dosyaSec() {
  return new Promise((resolve) => {
    const input = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp,image/gif,.zip,application/zip", multiple: true, hidden: true });
    input.addEventListener("change", () => { resolve(input.files ? [...input.files] : []); input.remove(); });
    document.body.append(input);
    input.click();
  });
}

/** Görseli küçültür (gerekirse), ölçüsünü okur, depoya yazar. { asset, w, h } ya da null. */
async function gorseliAl(blob, ad) {
  if (!blob || blob.size > PAKET_DOSYA_EN_COK) return null;
  let bitmap;
  try { bitmap = await createImageBitmap(blob); } catch (_) { return null; }
  const enUzun = Math.max(bitmap.width, bitmap.height);
  if (!enUzun) return null;
  let cikti = blob, w = bitmap.width, hh = bitmap.height;
  // GIF küçültülmez (tuvale çizmek hareketi bozardı), yalnız ölçüsü okunur.
  if (enUzun > EN_UZUN && blob.type !== "image/gif") {
    const s = EN_UZUN / enUzun;
    w = Math.round(bitmap.width * s); hh = Math.round(bitmap.height * s);
    const tuval = document.createElement("canvas");
    tuval.width = w; tuval.height = hh;
    tuval.getContext("2d").drawImage(bitmap, 0, 0, w, hh);
    cikti = await new Promise((r) => tuval.toBlob(r, blob.type === "image/jpeg" ? "image/jpeg" : "image/png", 0.9));
    tuval.width = tuval.height = 0;
  }
  if (bitmap.close) bitmap.close();
  if (!cikti) return null;
  const asset = await store.importAsset(cikti, ad || "");
  return { asset, w, h: hh };
}

/**
 * Seçilen dosyalardan paketin görsellerini sıraya koyar: [{ al: async () => Blob, ad }]. Zip bütünüyle
 * belleğe alınmaz: yalnız sondaki dizini okunur, her görsel kendi dilimiyle sırası gelince açılır
 * (ice-aktar.js ile aynı yol). Sınırlar açmadan önce uygulanır: en çok PAKET_EN_COK görsel, tek görsel
 * en çok PAKET_DOSYA_EN_COK bayt (dizindeki açık boyuta göre; açılan sonuç gorseliAl'da yeniden ölçülür).
 */
async function gorselleriTopla(dosyalar) {
  const out = [];
  for (const f of dosyalar) {
    if (out.length >= PAKET_EN_COK) break;
    if (/\.zip$/i.test(f.name) || f.type === "application/zip" || f.type === "application/x-zip-compressed") {
      const girdiler = (await zipDosyaGirdileri(f))
        .filter((g) => !g.sifreli && !zipGirdisiAtlanir(g) && paketGorselMi(g.ad) && g.boyut <= PAKET_DOSYA_EN_COK)
        .sort((a, b) => a.ad.localeCompare(b.ad, "tr", { numeric: true }));
      for (const g of girdiler.slice(0, PAKET_EN_COK - out.length)) {
        out.push({ al: () => zipGirdiBlob(f, g, gorselTuru(g.ad)), ad: g.ad.split("/").pop() });
      }
    } else if (paketGorselMi(f.name) || /^image\/(png|jpeg|webp|gif)$/.test(f.type)) {
      out.push({ al: async () => f, ad: f.name });
    }
  }
  return out;
}

/** İçe aktarma: dosya seç → (zip adı ya da sorulan ad) → görseller depoya → pakete. */
export async function paketIceAktar(sonra) {
  const dosyalar = await dosyaSec();
  if (!dosyalar.length) return;
  const zip = dosyalar.find((f) => /\.zip$/i.test(f.name));
  const onerilen = zip ? paketAdi(zip.name) : dosyalar.length === 1 ? paketAdi(dosyalar[0].name) : "";
  const devam = async (ad) => {
    toast("Paket hazırlanıyor…", 60000);
    let gorseller = [];
    // İçe aktarma sürerken başka bir dosya temizliği yeni yazılan (henüz pakette olmayan) görselleri silmesin.
    const birak = store.varlikKoru(() => gorseller.map((g) => g.asset));
    try {
      const ham = await gorselleriTopla(dosyalar);
      if (!ham.length) { birak(); toast("Pakette görsel bulunamadı (PNG, JPG, WEBP, GIF)"); return; }
      for (const g of ham) {
        let blob = null;
        try { blob = await g.al(); } catch (_) { /* bozuk girdi atlanır */ }
        const al = await gorseliAl(blob, g.ad);
        if (al) gorseller.push(al);
      }
    } catch (e) {
      birak();
      toast("İçe aktarılamadı: " + e.message);
      if (gorseller.length) store.removeUnreferencedAssets();
      return;
    }
    if (!gorseller.length) { birak(); toast("Görseller okunamadı"); return; }
    const paket = { id: uid(), ad: ad.slice(0, 60), tur: "cikartma", tarih: Date.now(), gorseller };
    yaz([...paketler(), paket]);
    birak();
    toast(`"${paket.ad}" eklendi · ${gorseller.length} görsel`);
    if (sonra) sonra(paket);
  };
  promptDialog("Paketin adı", "Ad", onerilen, devam);
}

export function paketlerAc(ctx) {
  const govde = h("div", { class: "paket-govde" });
  let kapat = () => {};
  const acikPaket = new Set();
  const ciz = () => {
    const liste = paketler();
    const parcalar = [
      h("button", { class: "mdl-ana-dugme", type: "button", onTap: () => paketIceAktar((p) => { acikPaket.add(p.id); ciz(); }) }, svgIcon("download", 18), "Paket İçe Aktar"),
      h("p", { class: "mdl-not" }, "Bir .zip dosyası ya da birden çok görsel (PNG, JPG, WEBP, GIF) seç. Paketler her defterde kullanılır ve yedeğe girer.")
    ];
    for (const p of liste) {
      const acik = acikPaket.has(p.id) || liste.length === 1;
      const daha = h("button", { class: "gorunum-daha", type: "button", "aria-label": "Paket seçenekleri", onTap: (e) => {
        e.stopPropagation();
        actionSheet(p.ad, [
          { title: "Yeniden Adlandır", icon: "edit", onSelect: () => promptDialog("Paketin adı", "Ad", p.ad, (ad) => { yaz(paketler().map((x) => (x.id === p.id ? { ...x, ad: ad.slice(0, 60) } : x))); ciz(); }) },
          { title: p.tur === "washi" ? "Çıkartma Paketi Yap" : "Washi Bant Paketi Yap", icon: "postit", onSelect: () => { yaz(paketler().map((x) => (x.id === p.id ? { ...x, tur: x.tur === "washi" ? "cikartma" : "washi" } : x))); ciz(); } },
          { title: "Paketi Sil", icon: "trash", destructive: true, onSelect: () => confirmDialog("Paket silinsin mi?", "Sayfalara konmuş çıkartmalar yerinde kalır; paket listeden ve dosyaları depodan kalkar.", "Sil", () => {
            yaz(paketler().filter((x) => x.id !== p.id));
            store.removeUnreferencedAssets();
            ciz();
          }) }
        ]);
      } }, svgIcon("more", 18));
      const baslik = h("div", { class: "paket-baslik-kap" },
        h("button", { class: "mdl-satir", type: "button", "aria-expanded": String(acik), onTap: () => { if (acik) acikPaket.delete(p.id); else acikPaket.add(p.id); ciz(); } },
          svgIcon(acik ? "down" : "forward", 16),
          h("span", { class: "mdl-satir-metin" },
            h("span", { class: "mdl-satir-ust" }, p.ad || "Paket"),
            h("span", { class: "mdl-satir-alt" }, `${p.tur === "washi" ? "Washi bant" : "Çıkartma"} · ${p.gorseller.length} görsel`))),
        daha);
      const izgara = acik ? h("div", { class: "paket-izgara" + (p.tur === "washi" ? " washi" : "") }, ...p.gorseller.map((g, i) => {
        const resim = h("img", { alt: "", draggable: "false", loading: "lazy" });
        store.assetURL(g.asset).then((url) => { if (url) resim.src = url; });
        const hucre = h("button", { class: "paket-hucre", type: "button", "aria-label": `${p.ad} ${i + 1}. görsel, sayfaya ekle` }, resim);
        pressable(hucre, {
          onTap: () => { kapat(); ctx.koy(g); },
          onLong: () => actionSheet("Görsel", [{ title: "Paketten Çıkar", destructive: true, onSelect: () => {
            yaz(paketler().map((x) => (x.id === p.id ? { ...x, gorseller: x.gorseller.filter((y) => y.asset !== g.asset) } : x)).filter((x) => x.gorseller.length));
            store.removeUnreferencedAssets();
            ciz();
          } }])
        });
        return hucre;
      })) : null;
      parcalar.push(mdlGrup(baslik, izgara));
    }
    if (liste.length) parcalar.splice(2, 0, mdlBolum(`${liste.length} paket`));
    govde.replaceChildren(...parcalar);
  };
  kapat = levhaAc({ baslik: "Çıkartma Paketleri", alt: "Dokun: sayfaya ekle · Basılı tut: paketten çıkar", yer: "sol", sinif: "paket-levha", govde });
  ciz();
}
