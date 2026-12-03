// Kayıtlı görünümler ve sunum (7.8).
//
// Görünüm: bir sayfanın yakınlaştırması ve ekranın ortasına gelen nokta (nb.gorunumler, defterle birlikte
// yedeklenir). Listeden dokununca aynı sayfaya, aynı yakınlığa ve aynı yere dönülür; tek, çift ve dikey
// kaydırma görünümlerinde çalışır (nokta sayfa biriminde saklandığı için).
//
// Sunum: odak kipi (çubuklar gizli) + tam ekran + lazer işaretçi; alttaki küçük kapsülle ya da ok
// tuşlarıyla sayfa sayfa (ya da kayıtlı görünümler sırasıyla) ilerlenir.
//
// Editörden gelen ctx: {
//   notebookId, ekran, govde,                         // .screen ve .editor-body
//   seciliSayfa(), sayfayaGit(id), kaydirmaModu(),
//   zoom(), zoomAyarla(z), kaydir(dx, dy),           // dx, dy ekran pikseli
//   sayfaDegistir(yon), odak(acik), lazerAc() -> geri yükleme işlevi
// }

import { store, uid } from "./store.js";
import { h, svgIcon, toast, actionSheet, promptDialog, confirmDialog } from "./ui.js";
import { levhaAc, mdlGrup, mdlBolum } from "./levha.js";
import { gorunumKaydi, gorunumListesi, gorunumZoom, sunumAdimi, sunumEkrani } from "./moduller-veri.js";

const defter = (ctx) => store.notebook(ctx.notebookId);
const sayfaYiginlari = () => [...document.querySelectorAll(".spread-stage .page-stack")].filter((s) => !s.classList.contains("static"));

/** Şimdiki görünüm: ekranın ortasındaki sayfa ve o sayfadaki nokta. */
export function simdikiGorunum(ctx) {
  const r = ctx.govde.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const n = defter(ctx);
  if (!n) return null;
  let en = null;
  for (const s of sayfaYiginlari()) {
    const k = s.getBoundingClientRect();
    if (!k.width || !k.height) continue;
    // Ortaya en yakın sayfa (içindeyse uzaklık 0).
    const dx = Math.max(k.left - cx, 0, cx - k.right), dy = Math.max(k.top - cy, 0, cy - k.bottom);
    const d = Math.hypot(dx, dy);
    if (!en || d < en.d) en = { d, s, k };
  }
  const page = en && n.pages.find((p) => p.id === en.s.dataset.pageId);
  if (!page) return null;
  const x = Math.min(Math.max((cx - en.k.left) * page.size.w / en.k.width, 0), page.size.w);
  const y = Math.min(Math.max((cy - en.k.top) * page.size.h / en.k.height, 0), page.size.h);
  return { sayfa: page.id, zoom: ctx.zoom(), x, y };
}

/** Görünüme gider: sayfa seçilir, yakınlık verilir, nokta ekranın ortasına kaydırılır. */
export function gorunumeGit(ctx, g) {
  const n = defter(ctx);
  const page = n && n.pages.find((p) => p.id === g.sayfa);
  if (!page) { toast("Bu görünümün sayfası silinmiş"); return false; }
  ctx.sayfayaGit(page.id);
  ctx.zoomAyarla(gorunumZoom(g.zoom));
  // Sayfa yeniden kurulduktan sonra ölç: noktanın şimdiki ekran yeri → ortaya olan fark kadar kaydır.
  const ortala = () => {
    const s = sayfaYiginlari().find((x) => x.dataset.pageId === page.id);
    if (!s) return;
    const k = s.getBoundingClientRect(), r = ctx.govde.getBoundingClientRect();
    const sx = k.left + g.x * k.width / page.size.w, sy = k.top + g.y * k.height / page.size.h;
    ctx.kaydir(r.left + r.width / 2 - sx, r.top + r.height / 2 - sy);
  };
  ortala();
  // Dikey kaydırmada sayfaya giden kayma bir kare sürebilir: bir kez daha düzelt.
  requestAnimationFrame(() => requestAnimationFrame(ortala));
  return true;
}

function kaydet(ctx, ad = "") {
  const v = simdikiGorunum(ctx);
  if (!v) { toast("Görünüm alınamadı"); return null; }
  const n = defter(ctx);
  const no = n.pages.findIndex((p) => p.id === v.sayfa) + 1;
  const kayit = gorunumKaydi({ id: uid(), ad, ...v }, no);
  store.mutate(ctx.notebookId, (d) => { d.gorunumler = [...(Array.isArray(d.gorunumler) ? d.gorunumler : []), kayit]; });
  return kayit;
}

function guncelle(ctx, id, fn) {
  store.mutate(ctx.notebookId, (d) => {
    const liste = Array.isArray(d.gorunumler) ? d.gorunumler.slice() : [];
    const i = liste.findIndex((g) => g.id === id);
    if (i < 0) return;
    const yeni = fn(liste[i], i, liste);
    if (yeni === null) liste.splice(i, 1); else if (yeni) liste[i] = yeni;
    if (liste.length) d.gorunumler = liste; else delete d.gorunumler;
  });
}

// ---------- levha ----------

export function gorunumlerAc(ctx) {
  const govde = h("div", { class: "gorunum-govde" });
  let kapat = () => {};
  const ciz = () => {
    const n = defter(ctx);
    if (!n) return;
    const liste = gorunumListesi(n);
    const satirlar = liste.map((g, i) => {
      const daha = h("button", { class: "gorunum-daha", type: "button", "aria-label": "Görünüm seçenekleri", onTap: (e) => {
        e.stopPropagation();
        actionSheet(g.ad, [
          { title: "Yeniden Adlandır", icon: "edit", onSelect: () => promptDialog("Görünümün adı", "Ad", g.ad, (ad) => { guncelle(ctx, g.id, (x) => ({ ...x, ad: ad.slice(0, 80) })); ciz(); }) },
          { title: "Şimdiki Görünümle Değiştir", icon: "rotate", onSelect: () => {
            const v = simdikiGorunum(ctx);
            if (!v) return;
            guncelle(ctx, g.id, (x) => ({ ...x, sayfa: v.sayfa, zoom: Math.round(gorunumZoom(v.zoom) * 1000) / 1000, x: Math.round(v.x * 10) / 10, y: Math.round(v.y * 10) / 10 }));
            toast("Görünüm güncellendi");
            ciz();
          } },
          { title: "Yukarı Taşı", icon: "up", disabled: i === 0, onSelect: () => { guncelle(ctx, g.id, (x, k, l) => { l.splice(k, 1); l.splice(k - 1, 0, x); return undefined; }); ciz(); } },
          { title: "Aşağı Taşı", icon: "down", disabled: i === liste.length - 1, onSelect: () => { guncelle(ctx, g.id, (x, k, l) => { l.splice(k, 1); l.splice(k + 1, 0, x); return undefined; }); ciz(); } },
          { title: "Sil", icon: "trash", destructive: true, onSelect: () => confirmDialog("Görünüm silinsin mi?", g.ad, "Sil", () => { guncelle(ctx, g.id, () => null); ciz(); }) }
        ]);
      } }, svgIcon("more", 18));
      return h("div", { class: "gorunum-satir-kap" },
        h("button", { class: "mdl-satir" + (g.kayip ? " kayip" : ""), type: "button", disabled: g.kayip,
          onTap: () => { if (gorunumeGit(ctx, g)) kapat(); } },
          h("span", { class: "ic-no" }, String(i + 1)),
          h("span", { class: "mdl-satir-metin" },
            h("span", { class: "mdl-satir-ust" }, g.ad),
            h("span", { class: "mdl-satir-alt" }, g.kayip ? "Sayfası silinmiş" : `${g.sayfaNo}. sayfa · %${Math.round(gorunumZoom(g.zoom) * 100)}`))),
        daha);
    });
    govde.replaceChildren(...[
      h("button", { class: "mdl-ana-dugme", type: "button", onTap: () => { const k = kaydet(ctx); if (k) { toast(`"${k.ad}" kaydedildi`); ciz(); } } }, svgIcon("plus", 18), "Şimdiki Görünümü Kaydet"),
      liste.length ? mdlBolum("Görünümler") : null,
      liste.length ? mdlGrup(satirlar) : h("p", { class: "mdl-not" }, "Bir sayfayı yakınlaştırıp istediğin yere getir, sonra kaydet. Listeden dokununca aynı yere dönersin."),
      mdlBolum("Sunum"),
      mdlGrup(
        h("button", { class: "mdl-satir", type: "button", onTap: () => { kapat(); sunumBaslat(ctx, "sayfa"); } },
          svgIcon("play", 18), h("span", { class: "mdl-satir-metin" }, h("span", { class: "mdl-satir-ust" }, "Sayfalarla Sun"), h("span", { class: "mdl-satir-alt" }, "Bu sayfadan başlar, tam ekran, lazer işaretçiyle"))),
        liste.some((g) => !g.kayip) ? h("button", { class: "mdl-satir", type: "button", onTap: () => { kapat(); sunumBaslat(ctx, "gorunum"); } },
          svgIcon("play", 18), h("span", { class: "mdl-satir-metin" }, h("span", { class: "mdl-satir-ust" }, "Görünümlerle Sun"), h("span", { class: "mdl-satir-alt" }, "Kayıtlı görünümler sırasıyla"))) : null),
      h("p", { class: "mdl-not" }, "Sunumda ok tuşları ve boşluk ilerletir, Esc bitirir.")].filter(Boolean));
  };
  const n = defter(ctx);
  kapat = levhaAc({ baslik: "Görünümler", alt: n ? n.title : "", yer: "sol", sinif: "gorunum-levha", govde });
  ciz();
}

// ---------- sunum ----------

let sunum = null;

export function sunumBaslat(ctx, kip = "sayfa") {
  if (sunum) sunum.bitir();
  const n = defter(ctx);
  if (!n) return;
  const gorunumler = kip === "gorunum" ? gorunumListesi(n).filter((g) => !g.kayip) : [];
  if (kip === "gorunum" && !gorunumler.length) { toast("Kayıtlı görünüm yok"); return; }
  let i = 0;
  const lazerKapat = ctx.lazerAc();
  const odaktaydi = ctx.ekran.classList.contains("odak");   // sunum bitince eski hâline döner
  ctx.odak(true);
  ctx.ekran.classList.add("sunum");
  const tamEkran = document.documentElement;
  const tamIste = tamEkran.requestFullscreen || tamEkran.webkitRequestFullscreen;
  try { const p = tamIste && tamIste.call(tamEkran); if (p && p.catch) p.catch(() => {}); } catch (_) { /* iPhone Safari */ }

  const sayac = h("span", { class: "sunum-sayac", "aria-live": "polite" });
  const geri = h("button", { class: "sunum-dugme", type: "button", "aria-label": "Önceki", onTap: () => adim(-1) }, svgIcon("back", 20));
  const ileri = h("button", { class: "sunum-dugme", type: "button", "aria-label": "Sonraki", onTap: () => adim(1) }, svgIcon("forward", 20));
  const bitirDugme = h("button", { class: "sunum-bitir", type: "button", onTap: () => bitir() }, "Bitir");
  const kapsul = h("div", { class: "sunum-kapsul", role: "toolbar", "aria-label": "Sunum" }, geri, sayac, ileri, h("span", { class: "sunum-ayrac" }), bitirDugme);
  ctx.ekran.append(kapsul);

  const yaz = () => {
    const d = defter(ctx);
    if (!d) return;
    if (kip === "gorunum") { sayac.textContent = `${i + 1} / ${gorunumler.length}`; geri.disabled = i === 0; ileri.disabled = i === gorunumler.length - 1; return; }
    const e = konum(d);
    sayac.textContent = `${e.ekran + 1} / ${e.toplam}`;
    geri.disabled = !e.oncekiVar;
    ileri.disabled = !e.sonrakiVar;
  };
  // Çift sayfada iki, dört sayfada dört sayfa bir ekran: sınır ve sayaç ekrana göre.
  const konum = (d) => sunumEkrani(d.pages.findIndex((p) => p.id === ctx.seciliSayfa()), d.pages.length, ctx.ekranSayfa ? ctx.ekranSayfa() : 1);
  function adim(yon) {
    if (kip === "gorunum") {
      const j = sunumAdimi(i, yon, gorunumler.length);
      if (j !== i) { i = j; gorunumeGit(ctx, gorunumler[i]); }
    } else {
      const d = defter(ctx);
      const e = d ? konum(d) : null;
      // Sunum hiçbir görünümde sayfa eklemez: sınırda durur, editöre de "ekleme" denir.
      if (e && (yon < 0 ? e.oncekiVar : e.sonrakiVar)) ctx.sayfaDegistir(yon < 0 ? -1 : 1, { ekleme: false });
    }
    setTimeout(yaz, 30);
  }
  const tus = (e) => {
    if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (e.target && e.target.isContentEditable) return;
    if (["ArrowRight", "ArrowDown", "PageDown", " "].includes(e.key)) { e.preventDefault(); e.stopPropagation(); adim(1); }
    else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key)) { e.preventDefault(); e.stopPropagation(); adim(-1); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); bitir(); }
  };
  document.addEventListener("keydown", tus, true);
  // Kaydırmayla/kaydırmalı sayfa değişince sayaç güncel kalsın.
  const dinle = () => { if (!ctx.ekran.isConnected) bitir(); else yaz(); };
  store.addEventListener("change", dinle);
  window.addEventListener("hashchange", dinle);
  const tamCikti = () => { if (!document.fullscreenElement && !document.webkitFullscreenElement && sunum) yaz(); };
  document.addEventListener("fullscreenchange", tamCikti);
  // Sayfa çevirme animasyonla bitiyor, parmakla kaydırınca da sayfa değişiyor: sayaç düzenli tazelenir.
  const tazele = setInterval(() => { if (!ctx.ekran.isConnected) bitir(); else yaz(); }, 400);

  function bitir() {
    if (!sunum) return;
    sunum = null;
    document.removeEventListener("keydown", tus, true);
    store.removeEventListener("change", dinle);
    window.removeEventListener("hashchange", dinle);
    document.removeEventListener("fullscreenchange", tamCikti);
    clearInterval(tazele);
    kapsul.remove();
    ctx.ekran.classList.remove("sunum");
    if (!odaktaydi) ctx.odak(false);
    lazerKapat();
    try {
      if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
      else if (document.webkitFullscreenElement && document.webkitExitFullscreen) document.webkitExitFullscreen();
    } catch (_) { /* yok */ }
  }
  sunum = { bitir };
  if (kip === "gorunum") gorunumeGit(ctx, gorunumler[0]);
  yaz();
  return sunum;
}

/** Editör kapanırken (defterden çıkınca) açık sunumu bitirir. */
export function sunumuBitir() {
  if (sunum) sunum.bitir();
}
