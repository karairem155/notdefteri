// Yerel sayfa yorumları (9.2): sayfada bir noktaya iğne (numaralı balon), yorum metni, çözüldü işareti
// ve defterin bütün yorumlarının listesi (levha). Tek kişilik, cihazda; iş birliği yok.
//
// Veri sayfada: page.yorumlar = [{ id, x, y, metin, cozuldu, tarih, guncel }] (moduller-veri.js).
// Her değişiklikten önce editörün nesneAdimi(sayfa) çağrılır: Geri Al yorumu da geri getirir
// (ink.js sayfaAnligi yorumları da saklıyor). İğneler sayfa yığınındaki ayrı katmanda (.layer-yorum),
// çizimin üstünde: kalemle de dokunulur; ekranda hep aynı boyda (--sahne-olcek ters ölçeği).
//
// Editörden gelen ctx: { notebookId, nesneAdimi(pageId), sayfayaGit(pageId), seciliSayfa() }

import { store, uid } from "./store.js";
import { h, svgIcon, toast, confirmDialog } from "./ui.js";
import { levhaAc, mdlGrup, mdlBolum } from "./levha.js";
import { yorumlariOku, yorumEkle, yorumGuncelle, yorumSil, yorumListesi, yorumSayisi } from "./moduller-veri.js";

const sayfaBul = (ctx, id) => { const n = store.notebook(ctx.notebookId); return n ? n.pages.find((p) => p.id === id) : null; };
const sayfaNo = (ctx, id) => { const n = store.notebook(ctx.notebookId); return n ? n.pages.findIndex((p) => p.id === id) + 1 : 0; };
const cozulenleriGoster = () => store.settings.yorumCozulenler !== false;
const tarihYazisi = (t) => new Date(t).toLocaleString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Ekrandaki (kurulu) sayfa yığınları; statik önizlemeler hariç. */
function yiginlar(pageId = null) {
  return [...document.querySelectorAll(".spread-stage .page-stack")].filter((s) => !s.classList.contains("static") && (!pageId || s.dataset.pageId === pageId));
}

/** O sayfanın iğne katmanlarını yeniden çizer; sayfanın ilk yorumunda katmanı kurar (ekranda değilse bir şey yapmaz). */
function katmaniYenile(pageId, ctx = null) {
  for (const s of yiginlar(pageId)) {
    if (s._yorumYenile) s._yorumYenile();
    else if (ctx) { const p = sayfaBul(ctx, pageId); if (p) yorumKatmaniKur(s, p, ctx); }
  }
}

/** Değişiklik: önce geri-al adımı, sonra kayıt ve iğneler. */
function degistir(ctx, pageId, fn) {
  ctx.nesneAdimi(pageId);
  let sonuc = null;
  store.updatePage(ctx.notebookId, pageId, (p) => { sonuc = fn(p); });
  katmaniYenile(pageId, ctx);
  return sonuc;
}

/**
 * Sayfa yığınına iğne katmanını kurar ya da yeniler. Editör pageStack'te (yorumu olan sayfada) ve
 * nesneler yeniden kurulunca (Geri Al) çağırır.
 */
export function yorumKatmaniKur(stack, page, ctx) {
  let katman = stack.querySelector(":scope > .layer-yorum");
  if (!katman) {
    katman = h("div", { class: "layer-yorum" });
    stack.append(katman);
  }
  const ciz = () => {
    const p = sayfaBul(ctx, page.id) || page;
    const goster = cozulenleriGoster();
    katman.replaceChildren(...yorumlariOku(p).map((y, k) => (goster || !y.cozuldu) ? igne(ctx, stack, p, y, k + 1) : null).filter(Boolean));
  };
  stack._yorumYenile = ciz;
  ciz();
}

function igne(ctx, stack, page, yorum, no) {
  const el = h("button", { class: "yorum-igne" + (yorum.cozuldu ? " cozuldu" : ""), type: "button",
    "aria-label": `Yorum ${no}${yorum.cozuldu ? " (çözüldü)" : ""}: ${yorum.metin || "boş"}`,
    style: { left: yorum.x + "px", top: yorum.y + "px" } },
    h("span", { class: "yorum-igne-ic" }, yorum.cozuldu ? svgIcon("check", 14) : String(no)));
  el.dataset.id = yorum.id;
  // Dokununca açılır; sürüklenince yeri değişir (bırakınca tek geri-al adımı).
  let bas = null;
  el.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    e.preventDefault();
    // Avuç koruması: kalemle yazarken (ya da kalem yeni kalktıysa) iğneye değen parmak yok sayılır.
    if (ctx.avucMu && ctx.avucMu(e)) return;
    bas = { x: e.clientX, y: e.clientY, kayiyor: false, id: e.pointerId };
    try { el.setPointerCapture(e.pointerId); } catch (_) { /* eski Safari */ }
  });
  el.addEventListener("pointermove", (e) => {
    if (!bas || e.pointerId !== bas.id) return;
    if (!bas.kayiyor && Math.hypot(e.clientX - bas.x, e.clientY - bas.y) < 8) return;
    bas.kayiyor = true;
    el.classList.add("suruklen");
    const n = noktaSayfada(e, stack, page);
    el.style.left = n.x + "px";
    el.style.top = n.y + "px";
  });
  const bitir = (e, iptal) => {
    if (!bas || e.pointerId !== bas.id) return;
    const b = bas;
    bas = null;
    el.classList.remove("suruklen");
    if (iptal) { katmaniYenile(page.id); return; }
    if (b.kayiyor) {
      const n = noktaSayfada(e, stack, page);
      degistir(ctx, page.id, (p) => yorumGuncelle(p, yorum.id, { x: n.x, y: n.y }));
    } else yorumPenceresi(ctx, page.id, yorum.id);
  };
  el.addEventListener("pointerup", (e) => bitir(e, false));
  el.addEventListener("pointercancel", (e) => bitir(e, true));
  // Klavye (VoiceOver / dış klavye): Enter ve boşluk açar.
  el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); yorumPenceresi(ctx, page.id, yorum.id); } });
  return el;
}

function noktaSayfada(e, stack, page) {
  const r = stack.getBoundingClientRect();
  return {
    x: Math.min(Math.max((e.clientX - r.left) * page.size.w / r.width, 0), page.size.w),
    y: Math.min(Math.max((e.clientY - r.top) * page.size.h / r.height, 0), page.size.h)
  };
}

/** İğneyi kısa süre parlatır (listeden gelince yerini göstermek için). */
function parlat(id) {
  const el = document.querySelector(`.yorum-igne[data-id="${CSS.escape(id)}"]`);
  if (!el) return;
  el.classList.remove("parla");
  void el.offsetWidth;
  el.classList.add("parla");
  setTimeout(() => el.classList.remove("parla"), 1600);
}

// ---------- yorum ekleme kipi ----------

let ekleKipi = null;

/** "Yorum Ekle": sayfada bir yere dokunulunca o noktaya yeni yorum penceresi açılır. */
export function yorumEkleKipi(ctx) {
  if (ekleKipi) ekleKipi.bitir();
  const kapaklar = [];
  const ipucu = h("div", { class: "yorum-ekle-ipucu", role: "status" },
    h("span", {}, "Yorumun yerine dokun"),
    h("button", { type: "button", class: "yorum-ekle-vazgec", onTap: () => bitir() }, "Vazgeç"));
  const tus = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); bitir(); } };
  function bitir() {
    for (const k of kapaklar) k.remove();
    ipucu.remove();
    document.removeEventListener("keydown", tus, true);
    window.removeEventListener("hashchange", bitir);
    ekleKipi = null;
  }
  const yigin = yiginlar();
  if (!yigin.length) { toast("Önce bir sayfa aç"); return; }
  for (const stack of yigin) {
    const kapak = h("div", { class: "yorum-yakala", "aria-label": "Yorumun yerine dokun" });
    kapak.addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); });
    kapak.addEventListener("pointerup", (e) => {
      e.stopPropagation();
      const page = sayfaBul(ctx, stack.dataset.pageId);
      if (!page) { bitir(); return; }
      const n = noktaSayfada(e, stack, page);
      bitir();
      yorumPenceresi(ctx, page.id, null, n);
    });
    stack.append(kapak);
    kapaklar.push(kapak);
  }
  document.body.append(ipucu);
  document.addEventListener("keydown", tus, true);
  window.addEventListener("hashchange", bitir);
  ekleKipi = { bitir };
}

// ---------- tek yorum penceresi ----------

/** Var olan yorumu (yorumId) ya da `yeniNokta`daki yeni yorumu açar. */
export function yorumPenceresi(ctx, pageId, yorumId, yeniNokta = null) {
  const page = sayfaBul(ctx, pageId);
  if (!page) return;
  const yorum = yorumId ? yorumlariOku(page).find((y) => y.id === yorumId) : null;
  if (yorumId && !yorum) return;
  const no = yorum ? yorumlariOku(page).indexOf(yorum) + 1 : yorumlariOku(page).length + 1;
  const metin = h("textarea", { class: "mdl-giris yorum-metin", rows: "5", placeholder: "Yorumun", "aria-label": "Yorum metni", maxlength: "2000" });
  metin.value = yorum ? yorum.metin : "";
  let cozuldu = !!(yorum && yorum.cozuldu);
  const anahtar = h("button", { class: "mdl-anahtar" + (cozuldu ? " on" : ""), type: "button", role: "switch", "aria-checked": String(cozuldu), "aria-label": "Çözüldü",
    onTap: () => { cozuldu = !cozuldu; anahtar.classList.toggle("on", cozuldu); anahtar.setAttribute("aria-checked", String(cozuldu)); } });
  const kaydet = () => {
    const yazi = metin.value.trim();
    if (!yorum) {
      if (!yazi) { toast("Yorum boş"); metin.focus(); return; }
      degistir(ctx, pageId, (p) => yorumEkle(p, { ...yeniNokta, metin: yazi }, uid()));
    } else if (yazi !== yorum.metin || cozuldu !== !!yorum.cozuldu) {
      if (!yazi) { sil(); return; }
      degistir(ctx, pageId, (p) => yorumGuncelle(p, yorum.id, { metin: yazi, cozuldu }));
    }
    kapat();
  };
  const sil = () => confirmDialog("Yorum silinsin mi?", "Geri Al ile geri getirebilirsin.", "Sil", () => {
    degistir(ctx, pageId, (p) => yorumSil(p, yorum.id));
    kapat();
  });
  const govde = h("div", { class: "yorum-govde" },
    mdlGrup(metin),
    yorum ? mdlGrup(h("div", { class: "mdl-anahtar-satir" }, h("span", {}, "Çözüldü"), anahtar)) : null,
    h("div", { class: "mdl-dugmeler" },
      yorum ? h("button", { class: "mdl-ikinci-dugme yorum-sil", type: "button", onTap: sil }, "Sil") : h("button", { class: "mdl-ikinci-dugme", type: "button", onTap: () => kapat() }, "Vazgeç"),
      h("button", { class: "mdl-ana-dugme", type: "button", onTap: kaydet }, yorum ? "Kaydet" : "Ekle")));
  const alt = `${sayfaNo(ctx, pageId)}. sayfa · ${no}. yorum` + (yorum ? " · " + tarihYazisi(yorum.guncel || yorum.tarih) : "");
  const kapat = levhaAc({ baslik: yorum ? "Yorum" : "Yeni Yorum", alt, yer: "orta", sinif: "yorum-levha", govde });
  metin.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); kaydet(); } });
  setTimeout(() => { if (!yorum) metin.focus(); }, 80);
}

// ---------- yorumlar listesi ----------

export function yorumlarAc(ctx) {
  const govde = h("div", { class: "yorum-liste" });
  let kapat = () => {};
  const ciz = () => {
    const n = store.notebook(ctx.notebookId);
    if (!n) return;
    const goster = cozulenleriGoster();
    const liste = yorumListesi(n, { cozulenler: goster });
    const sayi = yorumSayisi(n);
    const anahtar = h("button", { class: "mdl-anahtar" + (goster ? " on" : ""), type: "button", role: "switch", "aria-checked": String(goster), "aria-label": "Çözülenleri göster",
      onTap: () => { store.setSetting("yorumCozulenler", !goster); for (const s of yiginlar()) if (s._yorumYenile) s._yorumYenile(); ciz(); } });
    const parcalar = [
      h("button", { class: "mdl-ana-dugme", type: "button", onTap: () => { kapat(); yorumEkleKipi(ctx); } }, svgIcon("plus", 18), "Yorum Ekle"),
      mdlGrup(h("div", { class: "mdl-anahtar-satir" }, h("span", {}, "Çözülenleri göster"), anahtar))
    ];
    if (!liste.length) {
      parcalar.push(h("p", { class: "mdl-not" }, sayi.toplam
        ? "Bütün yorumlar çözüldü."
        : "Bu defterde yorum yok. \"Yorum Ekle\"ye dokun, sonra sayfada yorumun yerine dokun."));
    }
    let sonSayfa = null, satirlar = [];
    const grubuBitir = () => { if (satirlar.length) parcalar.push(mdlGrup(satirlar)); satirlar = []; };
    for (const g of liste) {
      if (g.pageId !== sonSayfa) {
        grubuBitir();
        parcalar.push(mdlBolum(`${g.sayfaNo}. sayfa`));
        sonSayfa = g.pageId;
      }
      const y = g.yorum;
      const isaret = h("button", { class: "yorum-isaret" + (y.cozuldu ? " on" : ""), type: "button", "aria-label": y.cozuldu ? "Çözülmedi olarak işaretle" : "Çözüldü olarak işaretle",
        onTap: (e) => { e.stopPropagation(); degistir(ctx, g.pageId, (p) => yorumGuncelle(p, y.id, { cozuldu: !y.cozuldu })); ciz(); } }, svgIcon("check", 16));
      satirlar.push(h("div", { class: "yorum-satir-kap" },
        h("button", { class: "mdl-satir yorum-satir" + (y.cozuldu ? " cozuldu" : ""), type: "button",
          onTap: () => { kapat(); ctx.sayfayaGit(g.pageId); setTimeout(() => parlat(y.id), 450); } },
          h("span", { class: "yorum-no" + (y.cozuldu ? " cozuldu" : "") }, String(g.no)),
          h("span", { class: "mdl-satir-metin" },
            h("span", { class: "mdl-satir-ust" }, y.metin || "(boş)"),
            h("span", { class: "mdl-satir-alt" }, tarihYazisi(y.guncel || y.tarih) + (y.cozuldu ? " · Çözüldü" : "")))),
        isaret));
    }
    grubuBitir();
    govde.replaceChildren(...parcalar);
    const altEl = document.querySelector(".yorum-listesi-levha .mdl-alt");
    if (altEl) altEl.textContent = altYazi(n, sayi);
  };
  const altYazi = (n, sayi) => `${n.title} · ${sayi.acik} açık${sayi.toplam > sayi.acik ? `, ${sayi.toplam - sayi.acik} çözüldü` : ""}`;
  const n = store.notebook(ctx.notebookId);
  kapat = levhaAc({ baslik: "Yorumlar", alt: n ? altYazi(n, yorumSayisi(n)) : "", yer: "sol", sinif: "yorum-listesi-levha", govde });
  ciz();
}
