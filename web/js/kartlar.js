// Bilgi kartları ve aralıklı tekrar (··· > Bilgi Kartları).
//
// Deste iki kaynaktan: sayfadaki her ezber örtüsü (buzlu kalem, buzlu post-it, desenli ezber bandı)
// kendiliğinden bir kart, bir de elle yazılan soru / cevap kartları. Örtü kartında soru, sayfanın o
// bölümünün örtülü hâli; cevap, aynı yerin örtüsü kalkmış hâli (sayfa gerçek çizimiyle çiziliyor,
// pagerender.js). Takvim SM-2 (tekrar.js); veri defterin içinde (nb.kartlar), yedekle birlikte taşınır.

import { store, uid } from "./store.js";
import { h, svgIcon, actionSheet, confirmDialog, toast } from "./ui.js";
import { renderPageCanvas, alanOlcegi } from "./pagerender.js";
import { desenliMi } from "./ortu.js";
import { levhaAc, mdlGrup, mdlBolum } from "./levha.js";
import {
  NOTLAR, GUNLUK_YENI, desteKur, kartVerisiHazirla, kartVerisi, puanla, sureYazisi, oturumSirasi,
  desteOzeti, vadeYazisi, kirpmaKutusu, vadesiGeldiMi
} from "./tekrar.js";

/** replaceChildren null'u "null" yazısına çevirir: boş parçalar atılır. */
const doldur = (el, ...parcalar) => el.replaceChildren(...parcalar.filter(Boolean));

/**
 * @param {object} o - { notebook, mevcutSayfa, onJump(pageId) }
 */
export function kartlarAc({ notebook, mevcutSayfa, onJump }) {
  const nbId = notebook.id;
  const nb = () => store.notebook(nbId) || notebook;
  const govde = h("div", { class: "kart-govde" });
  const tuvalOnbellek = new Map();   // "sayfa|hariç örtü" -> Promise<canvas> (tam sayfa)
  let kapat = () => {};
  let kapandi = false;

  const sayfa = (id) => nb().pages.find((p) => p.id === id);
  const ortuBul = (kart) => { const p = sayfa(kart.pageId); return p && (p.covers || []).find((c) => c.id === kart.coverId); };
  const ortuAdi = (c) => (!c ? "Örtü" : desenliMi(c) ? "Ezber bandı" : c.style === "band" ? "Buzlu şerit" : "Buzlu post-it");

  function veriYaz(degistir) {
    store.mutate(nbId, (n) => degistir(kartVerisiHazirla(n)));
  }
  /**
   * Tekrar ilerlemesi (puan, ilerlemeyi sıfırlama) defterin içeriği sayılmaz: defterin düzenlenme
   * tarihi değişmez, sürüm alınmaz (store.sessizYaz). Kayıt yine diske gider, kapanınca kaybolmaz.
   */
  function ilerlemeYaz(degistir) {
    if (store.sessizYaz) store.sessizYaz(nbId, (n) => degistir(kartVerisiHazirla(n)));
    else veriYaz(degistir);
  }

  // ---------------- ana görünüm ----------------

  function ana() {
    const simdi = Date.now();
    const deste = desteKur(nb());
    const ozet = desteOzeti(deste, simdi);
    const bugun = ozet.vadeli + Math.min(ozet.yeni, GUNLUK_YENI);
    const sayac = (sayi, ad) => h("div", { class: "kart-sayac" }, h("span", { class: "kart-sayac-sayi" }, String(sayi)), h("span", { class: "kart-sayac-ad" }, ad));
    const parcalar = [
      h("div", { class: "kart-ozet" }, sayac(bugun, "Bugün"), sayac(ozet.yeni, "Yeni"), sayac(ozet.toplam, "Toplam")),
      h("button", { class: "mdl-ana-dugme", type: "button", disabled: bugun ? null : true, onTap: () => calis() },
        bugun ? `Çalışmaya Başla · ${bugun} kart` : ozet.toplam ? "Bugünlük bitti" : "Henüz kart yok"),
      ozet.toplam && !bugun && ozet.enYakin ? h("p", { class: "mdl-not kart-sonraki" }, `Sıradaki tekrar: ${vadeYazisi(ozet.enYakin, simdi)}.`) : null,
      h("button", { class: "mdl-ikinci-dugme", type: "button", onTap: () => kartFormu(null) }, svgIcon("plus", 18), "Soru ve Cevap Ekle")
    ];
    if (!ozet.toplam) {
      parcalar.push(h("p", { class: "mdl-not" },
        "Kalem panelindeki Buzlu uçla bir yazının üstünü örttüğünde o örtü burada kart olur: soru örtülü hâli, cevap açık hâli. Elle de soru ve cevap ekleyebilirsin."));
    } else {
      parcalar.push(mdlBolum(`Kartlar · ${ozet.toplam}`), mdlGrup(deste.map((k) => kartSatiri(k, simdi))));
    }
    const haric = kartVerisi(nb()).haric.length;
    if (haric) {
      parcalar.push(mdlGrup(h("button", { class: "mdl-satir", type: "button", onTap: () => { veriYaz((v) => { v.haric = []; }); ana(); toast("Çıkarılan örtüler desteye geri döndü"); } },
        h("span", { class: "mdl-satir-metin" }, h("span", { class: "mdl-satir-ust" }, `Desteden çıkarılan ${haric} örtü`), h("span", { class: "mdl-satir-alt" }, "Dokun: desteye geri al")))));
    }
    parcalar.push(h("p", { class: "mdl-not" }, "Bildiğin kart daha seyrek, bilemediğin daha sık sorulur (SM-2 aralıklı tekrar). Kartlar bu deftere ait; yedekle birlikte saklanır."));
    doldur(govde, ...parcalar);
  }

  function kartSatiri(k, simdi) {
    const c = k.tur === "ortu" ? ortuBul(k) : null;
    const ust = k.tur === "ortu" ? `${k.sayfaNo}. sayfa · ${ortuAdi(c)}` : k.soru || "(boş soru)";
    const alt = [k.tur === "elle" ? (k.sayfaNo ? `${k.sayfaNo}. sayfa` : "Sayfasız") : null,
      !k.durum ? "Yeni" : vadesiGeldiMi(k, simdi) ? "Bugün" : vadeYazisi(k.durum.sonraki, simdi)].filter(Boolean).join(" · ");
    const rozet = h("span", { class: "kart-rozet " + (k.tur === "ortu" ? (c && desenliMi(c) ? "bant" : "buzlu") : "elle"),
      style: c && desenliMi(c) ? { "--renk": c.tint || "#F4A7C0" } : null }, k.tur === "elle" ? "S" : null);
    return h("button", { class: "mdl-satir kart-satir", type: "button", onTap: () => kartMenusu(k) },
      rozet, h("span", { class: "mdl-satir-metin" }, h("span", { class: "mdl-satir-ust" }, ust), h("span", { class: "mdl-satir-alt" }, alt)),
      svgIcon("more", 18));
  }

  function kartMenusu(k) {
    actionSheet(k.tur === "ortu" ? `${k.sayfaNo}. sayfa` : "Kart", [
      { title: "Yalnız Bu Kartı Çalış", icon: "play", onSelect: () => calis([k]) },
      k.pageId ? { title: "Sayfaya Git", icon: "forward", onSelect: () => { kapat(); onJump(k.pageId); } } : null,
      k.tur === "elle" ? { title: "Düzenle", icon: "edit", onSelect: () => kartFormu(k) } : null,
      k.durum ? { title: "İlerlemeyi Sıfırla", icon: "undoTool", onSelect: () => { ilerlemeYaz((v) => { delete v.durum[k.id]; }); ana(); } } : null,
      k.tur === "ortu"
        ? { title: "Desteden Çıkar", icon: "close", destructive: true, onSelect: () => { veriYaz((v) => { if (!v.haric.includes(k.id)) v.haric.push(k.id); delete v.durum[k.id]; }); ana(); } }
        : { title: "Kartı Sil", icon: "trash", destructive: true, onSelect: () => confirmDialog("Kart silinsin mi?", "Soru, cevap ve tekrar geçmişi silinir.", "Sil", () => {
          veriYaz((v) => { v.elle = v.elle.filter((e) => e.id !== k.elleId); delete v.durum[k.id]; }); ana();
        }) }
    ]);
  }

  // ---------------- elle kart formu ----------------

  function kartFormu(k) {
    const sayfalar = nb().pages;
    const mevcutNo = sayfalar.findIndex((p) => p.id === mevcutSayfa) + 1;
    const soru = h("textarea", { class: "mdl-giris kart-alan", rows: "3", maxlength: "600", placeholder: "Soru", "aria-label": "Soru" });
    const cevap = h("textarea", { class: "mdl-giris kart-alan", rows: "3", maxlength: "1200", placeholder: "Cevap", "aria-label": "Cevap" });
    soru.value = k ? k.soru : "";
    cevap.value = k ? k.cevap : "";
    let bagli = k ? !!k.pageId : mevcutNo > 0;
    const bagSayfa = k && k.pageId ? k.pageId : mevcutSayfa;
    const bagNo = sayfalar.findIndex((p) => p.id === bagSayfa) + 1;
    const anahtar = h("button", { class: "mdl-anahtar" + (bagli ? " on" : ""), type: "button", role: "switch", "aria-checked": String(bagli), "aria-label": "Sayfaya bağla",
      onTap: () => { bagli = !bagli; anahtar.classList.toggle("on", bagli); anahtar.setAttribute("aria-checked", String(bagli)); } });
    const kaydet = () => {
      const s = soru.value.trim(), c = cevap.value.trim();
      if (!s || !c) { toast("Soru ve cevap ikisi de dolu olmalı"); return; }
      const pageId = bagli && bagNo > 0 ? bagSayfa : null;
      veriYaz((v) => {
        if (k) v.elle = v.elle.map((e) => (e.id === k.elleId ? { ...e, soru: s, cevap: c, pageId } : e));
        else v.elle.push({ id: uid(), soru: s, cevap: c, pageId, t: Date.now() });
      });
      ana();
      toast(k ? "Kart güncellendi" : "Kart eklendi");
    };
    doldur(govde,
      mdlBolum(k ? "Kartı düzenle" : "Yeni kart"),
      mdlGrup(soru, cevap),
      bagNo > 0 ? mdlGrup(h("div", { class: "mdl-anahtar-satir" }, h("span", {}, `${bagNo}. sayfaya bağla`), anahtar)) : null,
      h("div", { class: "mdl-dugmeler" },
        h("button", { class: "mdl-ikinci-dugme", type: "button", onTap: ana }, "Vazgeç"),
        h("button", { class: "mdl-ana-dugme", type: "button", onTap: kaydet }, "Kaydet")));
    setTimeout(() => soru.focus(), 60);
  }

  // ---------------- çalışma ----------------

  function calis(yalniz = null) {
    const simdi = Date.now();
    let sira = yalniz || oturumSirasi(desteKur(nb()), simdi);
    const toplam = sira.length;
    let bitti = 0;
    const sonuc = { bildi: 0, tekrar: 0 };

    const ilerleme = h("div", { class: "kart-ilerleme" });
    const cubuk = h("div", { class: "kart-cubuk" }, h("span", {}));
    const yuz = h("div", { class: "kart-yuz" });
    const alt = h("div", { class: "kart-alt" });
    govde.replaceChildren(h("div", { class: "kart-calis" },
      h("div", { class: "kart-calis-ust" }, ilerleme, h("button", { class: "mdl-metin-dugme", type: "button", onTap: ana }, "Bitir")),
      cubuk, yuz, alt));

    const goster = async () => {
      if (kapandi) return;
      if (!sira.length) { ozet(); return; }
      const k = sira[0];
      ilerleme.textContent = `${Math.min(bitti + 1, toplam)} / ${toplam}`;
      cubuk.firstChild.style.width = (toplam ? (bitti / toplam) * 100 : 0) + "%";
      const git = k.pageId ? h("button", { class: "mdl-metin-dugme kart-git", type: "button", onTap: () => { kapat(); onJump(k.pageId); } }, `${k.sayfaNo}. sayfaya git`) : null;
      const soruKutu = h("div", { class: "kart-soru" });
      const cevapKutu = h("div", { class: "kart-cevap", hidden: true });
      yuz.replaceChildren(soruKutu, cevapKutu);
      if (k.tur === "elle") {
        soruKutu.append(h("div", { class: "kart-metin" }, k.soru));
        cevapKutu.append(h("div", { class: "kart-ayrac" }), h("div", { class: "kart-metin cevap" }, k.cevap));
      } else {
        soruKutu.append(h("div", { class: "kart-resim yukleniyor" }));
        cevapKutu.append(h("div", { class: "kart-resim yukleniyor" }));
        ortuResimleri(k).then(([soruR, cevapR]) => {
          if (kapandi || sira[0] !== k) return;
          soruKutu.replaceChildren(soruR || h("div", { class: "mdl-not" }, "Bu örtü sayfada bulunamadı."));
          cevapKutu.replaceChildren(cevapR || h("div"));
        });
      }
      const goruldu = () => {
        if (k.tur === "ortu") { soruKutu.hidden = true; cevapKutu.hidden = false; } else cevapKutu.hidden = false;
        const s = Date.now();
        doldur(alt, h("div", { class: "kart-notlar", role: "group", "aria-label": "Ne kadar iyi bildin?" }, ...NOTLAR.map(({ not, ad }) =>
          h("button", { class: "kart-not not-" + not, type: "button", onTap: () => puanVer(k, not) },
            h("span", { class: "kart-not-ad" }, ad), h("span", { class: "kart-not-sure" }, sureYazisi(puanla(k.durum, not, s), s))))), git);
      };
      doldur(alt, h("button", { class: "mdl-ana-dugme kart-goster", type: "button", onTap: goruldu }, "Cevabı Göster"), git);
    };

    const puanVer = (k, not) => {
      const yeni = puanla(k.durum, not, Date.now());
      ilerlemeYaz((v) => { v.durum[k.id] = yeni; });
      sira.shift();
      if (not < 3) { sonuc.tekrar++; sira.push({ ...k, durum: yeni }); }   // aynı oturumda yine gelir
      else { sonuc.bildi++; bitti++; }
      goster();
    };

    const ozet = () => {
      cubuk.firstChild.style.width = "100%";
      ilerleme.textContent = `${toplam} / ${toplam}`;
      const s = desteOzeti(desteKur(nb()), Date.now());
      yuz.replaceChildren(h("div", { class: "kart-bitti" },
        h("div", { class: "kart-bitti-simge" }, svgIcon("check", 34)),
        h("div", { class: "kart-bitti-baslik" }, yalniz ? "Kart çalışıldı" : "Bugünlük bitti"),
        h("div", { class: "mdl-not" }, `${sonuc.bildi} kart bildin` + (sonuc.tekrar ? `, ${sonuc.tekrar} kez tekrar istedin.` : ".") +
          (s.enYakin ? ` Sıradaki tekrar: ${vadeYazisi(s.enYakin, Date.now())}.` : ""))));
      alt.replaceChildren(h("button", { class: "mdl-ana-dugme", type: "button", onTap: ana }, "Desteye Dön"));
    };

    if (!toplam) { ana(); return; }
    goster();
  }

  // ---------------- örtü kartının resmi ----------------

  /** Tam sayfa çizimi (örtüler kapalı); `haric` verilirse o örtü çizilmez. Önbellekli. */
  function sayfaTuvali(page, haric, olcek) {
    const anahtar = page.id + "|" + (haric || "") + "|" + olcek;
    if (!tuvalOnbellek.has(anahtar)) {
      const kopya = haric ? { ...page, covers: (page.covers || []).filter((c) => c.id !== haric) } : page;
      tuvalOnbellek.set(anahtar, renderPageCanvas(kopya, olcek, { ortuler: true }).catch(() => null));
    }
    return tuvalOnbellek.get(anahtar);
  }

  async function ortuResimleri(k) {
    const page = sayfa(k.pageId);
    const cover = ortuBul(k);
    if (!page || !cover) return [null, null];
    const kutu = kirpmaKutusu(cover.rect, cover.rotation, page.size);
    // Kırpılan parça ekranda ~560 px genişlikte, iki kat netlikte görünsün; tam sayfa iOS sınırında kalsın.
    const olcek = Math.round(alanOlcegi(page.size, Math.min(3, 1120 / kutu.w)) * 100) / 100;
    const [tamSoru, tamCevap] = await Promise.all([sayfaTuvali(page, null, olcek), sayfaTuvali(page, cover.id, olcek)]);
    const kirp = (tam, isaretle) => {
      if (!tam) return null;
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(kutu.w * olcek));
      c.height = Math.max(1, Math.round(kutu.h * olcek));
      const g = c.getContext("2d");
      g.drawImage(tam, -kutu.x * olcek, -kutu.y * olcek);
      if (isaretle) {
        // Sorulan örtü çevresinde ince vurgu çizgisi (sayfada başka örtüler de olabilir).
        g.save();
        g.scale(olcek, olcek);
        g.translate(cover.rect.x + cover.rect.w / 2 - kutu.x, cover.rect.y + cover.rect.h / 2 - kutu.y);
        g.rotate(((cover.rotation || 0) * Math.PI) / 180);
        g.strokeStyle = "#0A84FF";
        g.lineWidth = 2.5;
        g.setLineDash([7, 5]);
        const p = 5;
        g.beginPath();
        if (g.roundRect) g.roundRect(-cover.rect.w / 2 - p, -cover.rect.h / 2 - p, cover.rect.w + p * 2, cover.rect.h + p * 2, 8);
        else g.rect(-cover.rect.w / 2 - p, -cover.rect.h / 2 - p, cover.rect.w + p * 2, cover.rect.h + p * 2);
        g.stroke();
        g.restore();
      }
      c.className = "kart-resim";
      c.setAttribute("role", "img");
      c.setAttribute("aria-label", isaretle ? `${k.sayfaNo}. sayfa, örtülü bölüm` : `${k.sayfaNo}. sayfa, açık hâli`);
      c.style.aspectRatio = `${kutu.w} / ${kutu.h}`;
      return c;
    };
    return [kirp(tamSoru, true), kirp(tamCevap, false)];
  }

  ana();
  kapat = levhaAc({ baslik: "Bilgi Kartları", alt: nb().title, yer: "orta", sinif: "kart-levha", govde, onKapat: () => { kapandi = true; tuvalOnbellek.clear(); } });
  return kapat;
}
