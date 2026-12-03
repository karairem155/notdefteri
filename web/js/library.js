// Kütüphane, Paper (WeTransfer) tarzı: mor zeminde yatay kapak sırası, üstte ad ve sayfa sayısı,
// altta işlem düğmeleri. Kapağa dokununca sayfa yelpazesi açılır. Liste görünümü de duruyor.
import { store, COVER_PRESETS, COVER_TITLES, SEKME_TURLERI, uid } from "./store.js";
import { h, svgIcon, iconButton, pressable, actionSheet, confirmDialog, promptDialog, openModal, closeModal, toast, pickFile, popoverMenu, dokunusIsaretle } from "./ui.js";
import { coverElement, sameCover, markCoverOpening, openCoverFit, openImageFit } from "./covers.js";
import { katla } from "./arama.js";
import { surumler, surumVerisi } from "./surum.js";
import { folderElement, folderStyle, setFolderStyle, FOLDER_MATERIALS, FOLDER_COLORS, ustKlasor, altKlasorler, altindaMi, klasorAgaci, klasorIcerigi, icerikYazisi, klasorEkle, klasorTasi, klasorAdiniDegistir, klasorSil, klasorKapaklari } from "./folders.js";
import { exportBackup, importBackup } from "./backup.js";
import { iceAktarPenceresi } from "./ice-aktar.js";
import { shrinkImage } from "./addpage.js";
import { pdfPageSizes } from "./paper.js";
import { navigate, adresYaz } from "./app.js";
import { SIRALAMALAR, TARIH_SECENEKLERI, defterSirala, klasorSirala, akilliUyar, kuralBosMu, kuralYazisi, kuralTemizle, etiketDurumu, topluEtiketle, hizliNotAdi, sonAcilanDefterler, adrestenGorunum } from "./kutuphane-kurallari.js";
import { kilitli, kilitAcikMi, kilitAc, kilitKur, kilitKaldir, simdiKilitle, kodIste } from "./kilit.js";
import { renderBackground } from "./paper.js";
import { renderStrokesToDataURL } from "./ink.js";

export function renderLibrary(root) {
  let showingTrash = false;
  let search = "";
  let etiketSuzgec = null;   // seçili etiket: o etiketli defterler (klasörlerden bağımsız)
  // Açık klasör oturum boyunca hatırlanıyor: defterden geri dönünce ana sayfaya
  // değil, defterin açıldığı klasöre dönülsün.
  const KLASOR_ANAHTARI = "notdefteri.acikKlasor";
  let currentFolder = (() => {
    try {
      const ad = sessionStorage.getItem(KLASOR_ANAHTARI);
      return ad && store.settings.folders.includes(ad) ? ad : null;
    } catch (_) { return null; }
  })();   // null = Tüm Notlar
  let currentIndex = 0;       // sıradaki (ortadaki) defter
  let scrollTimer = null;

  // Kenar listesinin görünümleri (7.4, 7.2): null = klasörler, "son" = Son Açılanlar,
  // "favori" = Favoriler, "akilli:<id>" = akıllı klasör. Klasör gibi oturum boyunca hatırlanıyor.
  const GORUNUM_ANAHTARI = "notdefteri.ozelGorunum";
  let ozel = (() => {
    try { return sessionStorage.getItem(GORUNUM_ANAHTARI) || null; } catch (_) { return null; }
  })();
  // Ana ekran kısayolları (manifest shortcuts): #/son, #/favoriler, #/hizli-not.
  const adresGorunumu = adrestenGorunum(location.hash);
  if (adresGorunumu === "son" || adresGorunumu === "favori") { ozel = adresGorunumu; adresYaz("#/"); }
  if (ozel) currentFolder = null;
  // Çoklu seçim (7.9): seçilen defterlerin kimlikleri; klasörler seçilmiyor.
  let secimModu = false;
  const secili = new Set();
  let topluIslem = false;     // toplu değişiklikte her defter için ayrı yeniden çizim olmasın
  const sira = () => store.settings.kutuphaneSirasi || "duzenleme";
  const akilliKlasorler = () => store.settings.akilliKlasorler || [];
  const ozelAkilli = () => (ozel && ozel.startsWith("akilli:") ? akilliKlasorler().find((a) => a.id === ozel.slice(7)) || null : null);

  let girisAnimi = false;
  try { girisAnimi = sessionStorage.getItem("notdefteri.kutuphaneGiris") === "1"; sessionStorage.removeItem("notdefteri.kutuphaneGiris"); } catch (_) { /* özel kip */ }
  const screen = h("div", { class: "screen screen-paper" + (girisAnimi ? " defterden-donus" : "") });
  const body = h("div", { class: "paper-body" });
  const topbar = h("div", { class: "paper-topbar" });
  screen.append(topbar, body);
  root.append(screen);

  // Son Açılanlar görünümünde bilgi satırı defterin açıldığı zamanı gösteriyor.
  const acilisZamanlari = new Map();

  function visible() {
    let source;
    const akilli = ozelAkilli();
    if (showingTrash) source = store.trashedNotebooks;
    else if (ozel === "son") {
      // Açılma sırası (en yeni önce); sıralama seçeneği burada uygulanmıyor.
      const liste = sonAcilanDefterler(sonAcilanKayitlari(), (id) => store.notebook(id));
      acilisZamanlari.clear();
      for (const g of liste) acilisZamanlari.set(g.notebook.id, g.zaman);
      source = liste.map((g) => g.notebook);
    } else if (ozel === "favori") source = defterSirala(store.activeNotebooks.filter((n) => n.isFavourite), sira());
    else if (akilli) {
      const simdi = Date.now();
      source = defterSirala(store.activeNotebooks.filter((n) => akilliUyar(n, akilli.kural, simdi)), sira());
    } else {
      source = defterSirala(store.activeNotebooks, sira());
      if (currentFolder) source = source.filter((n) => n.folder === currentFolder);
      // Kökte klasördeki defterler rafta durmuyor: onlar klasörün içinde.
      else if (!search && !etiketSuzgec) source = source.filter((n) => !n.folder || !store.settings.folders.includes(n.folder));
    }
    if (etiketSuzgec && !showingTrash && !ozel) source = source.filter((n) => (n.etiketler || []).includes(etiketSuzgec));
    if (!search) return source;
    // Ad, etiket, klasör adı ve sayfalardaki yazı kutuları; Türkçe harf farkı yok sayılır.
    const needle = katla(search.trim());
    // Kilitli defterin yazıları aranmaz (sonuçta görünürdü); adı, klasörü ve etiketleri aranır.
    return source.filter((n) => katla([n.title, n.folder || "", ...(n.etiketler || [])].join("\n")).includes(needle) || (!kilitli(n) && katliYazi(n).includes(needle)));
  }

  // Sayfalardaki yazı kutularının katlanmış metni defter başına saklanıyor: her tuşta
  // bütün defterlerin bütün sayfaları yeniden taranmasın. Defter değişince (updatedAt) yenilenir.
  const yaziOnbellek = new Map();
  function katliYazi(n) {
    const kayit = yaziOnbellek.get(n.id);
    if (kayit && kayit.t === n.updatedAt) return kayit.metin;
    const metin = katla(defterYazisi(n));
    yaziOnbellek.set(n.id, { t: n.updatedAt, metin });
    return metin;
  }

  function defterYazisi(n) {
    const parcalar = [];
    for (const p of n.pages) for (const o of p.objects || []) if (typeof o.text === "string" && o.text) parcalar.push(o.text);
    return parcalar.join("\n");
  }

  /** Bütün defterlerdeki etiketler, en çok kullanılandan aza. */
  function tumEtiketler() {
    const say = new Map();
    for (const n of store.activeNotebooks) for (const e of n.etiketler || []) say.set(e, (say.get(e) || 0) + 1);
    return [...say.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "tr")).map(([e]) => e);
  }

  /** Raftaki sıra: kökte önce klasörler, sonra klasörsüz defterler. */
  function hucreler() {
    const defterler = visible().map((notebook) => ({ tur: "defter", notebook }));
    if (showingTrash || search || etiketSuzgec || ozel) return defterler;
    // Kökte kök klasörler, klasörün içindeyken onun alt klasörleri; sonra defterler.
    const klasorler = klasorSirala(altKlasorler(currentFolder), sira()).map((ad) => {
      const icerik = klasorIcerigi(ad);
      return { tur: "klasor", ad, sayi: icerik.defter + icerik.klasor, icerik };
    });
    return [...klasorler, ...defterler];
  }

  function currentCell() {
    const list = hucreler();
    if (!list.length) return null;
    currentIndex = Math.min(Math.max(currentIndex, 0), list.length - 1);
    return list[currentIndex];
  }

  function current() {
    const hucre = currentCell();
    return hucre && hucre.tur === "defter" ? hucre.notebook : null;
  }

  // ---------- üst çubuk ----------

  // A yönü (19 Kas): düz, ince çizgili lacivert simgeler, arka plansız. Klasörün ya da
  // çöpün içindeyken solda Apple'daki gibi "‹ Defterler" geri düğmesi; ona defter
  // sürükleyip bırakınca klasörden çıkıyor (data-klasor="").
  function renderTopbar() {
    if (secimModu) { secimUstCubugu(); return; }
    const icerde = showingTrash || currentFolder || ozel;
    const kucukBaslik = rafBaslikYazisi();
    // Geri yolu zincirle: alt klasörden üst klasöre, oradan Defterler'e. Düğmeye bırakılan
    // defter ya da klasör o üst klasöre taşınır (data-klasor; "" = kök). Son Açılanlar,
    // Favoriler ve akıllı klasörden Defterler'e dönülür; oradaki düğme bırakma hedefi değil.
    const geriHedef = showingTrash ? currentFolder : (ozel ? null : ustKlasor(currentFolder));
    const geriYazisi = showingTrash && ozel ? gorunumAdi() : (geriHedef || "Defterler");
    topbar.replaceChildren(
      h("div", { class: "topbar-side" },
        icerde
          ? h("button", { class: "geri-klasor", type: "button", dataset: showingTrash || ozel ? {} : { klasor: geriHedef || "" },
            "aria-label": geriHedef ? `${geriHedef} klasörüne dön` : `${geriYazisi} ekranına dön`,
            onTap: () => {
              // Çöpe klasörün (ya da görünümün) içinden girildiyse oraya dönülür.
              if (showingTrash) showingTrash = false;
              else if (ozel) ozel = null;
              else currentFolder = ustKlasor(currentFolder);
              currentIndex = 0; body.scrollTop = 0; render();
            } }, svgIcon("back", 22), geriYazisi)
          : iconButton("sidebar", "Kenar listesi: klasörler, favoriler, son açılanlar", openFoldersSheet),
        !showingTrash && iconButton("trash", "Çöp Kutusu", () => { showingTrash = true; search = ""; currentIndex = 0; render(); })),
      h("div", { class: "topbar-title raf-kucuk-baslik", "aria-hidden": "true" }, kucukBaslik),
      h("div", { class: "topbar-side right" },
        KARUSEL_ACIK && !showingTrash && iconButton(rafModu() ? "books" : "grid", rafModu() ? "Tek tek göster" : "Raf görünümü", () => {
          store.setSetting("libraryView", rafModu() ? "karusel" : "raf");
        }),
        !showingTrash && hizliNotDugmesi(),
        !showingTrash && iconButton("search", "Ara", openSearch),
        iconButton("more", "Seç ve sırala", secenekMenusu, "raf-secenek"),
        !showingTrash && iconButton("share", "Yedekle", () => exportBackup()),
        !showingTrash && iconButton("gear", "Ayarlar", () => navigate("#/settings")))
    );
  }

  /** Büyük ve küçük başlık: Çöp Kutusu, görünüm adı, klasör, etiket ya da Defterler. */
  function rafBaslikYazisi() {
    if (showingTrash) return "Çöp Kutusu";
    if (ozel) return gorunumAdi();
    return currentFolder || (etiketSuzgec ? "#" + etiketSuzgec : "Defterler");
  }

  function gorunumAdi() {
    if (ozel === "son") return "Son Açılanlar";
    if (ozel === "favori") return "Favoriler";
    const a = ozelAkilli();
    return a ? a.ad : "Defterler";
  }

  // ---------- hızlı not (7.11) ----------
  //
  // Tek dokunuş: sorusuz yeni defter, adı tarih ve saat; açık klasördeysen onun içinde.
  // Doğrudan sayfaya açılır. Ana ekran simgesinin kısayolu da buraya gelir (#/hizli-not).

  const YAZ_YOLU = "M11 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5M17.6 3.6a2 2 0 0 1 2.8 2.8L12 14.8l-3.7.9.9-3.7z";
  const ETIKET_YOLU = "M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1 1 0 0 1 0 1.4l-7.3 7.3a1 1 0 0 1-1.4 0zM8 8h.01";
  const AKILLI_YOLU = "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM15.5 10.5v1.2M15.5 15.3v1.2M12.9 13.5h1.2M16.9 13.5h1.2M15.5 12.3a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z";

  /** ui.js svgIcon'la aynı çizgi; yolu burada olan simgeler için (yaz, etiket, akıllı klasör). */
  function yolIkonu(d, size = 22) {
    const svg = svgIcon("plus", size);
    svg.firstChild.setAttribute("d", d);
    return svg;
  }

  function hizliNotDugmesi() {
    const dugme = iconButton("plus", "Hızlı not: yeni defteri hemen aç", () => hizliNot(), "raf-hizli-not");
    dugme.replaceChildren(yolIkonu(YAZ_YOLU));
    return dugme;
  }

  function hizliNot({ yerine = false } = {}) {
    const klasor = !ozel && !showingTrash && currentFolder && store.settings.folders.includes(currentFolder) ? currentFolder : null;
    const id = store.createNotebook();
    store.mutate(id, (n) => { n.title = hizliNotAdi(new Date()); if (klasor) n.folder = klasor; }, true);
    // Kısayoldan gelindiyse adres değiştirilir: geri dönünce yeni bir not daha açılmasın.
    if (yerine) location.replace(`#/n/${id}`); else navigate(`#/n/${id}`);
  }

  // ---------- seç ve sırala ----------

  function secenekMenusu(e) {
    const anchor = (e && e.currentTarget) || topbar.querySelector(".raf-secenek");
    const akilli = !showingTrash ? ozelAkilli() : null;
    const siralanir = !showingTrash && ozel !== "son";
    popoverMenu(anchor, [
      { title: "Defterleri Seç", icon: "selectTool", disabled: !visible().length, onSelect: secimBaslat },
      siralanir && { bolum: "Sıralama" },
      ...(siralanir ? SIRALAMALAR.map((s) => ({ title: s.ad, icon: s.id === sira() ? "check" : null, onSelect: () => store.setSetting("kutuphaneSirasi", s.id) })) : []),
      akilli && { bolum: "Akıllı klasör" },
      akilli && { title: "Kuralı Düzenle", icon: "edit", onSelect: () => akilliPencere(akilli) },
      akilli && { title: "Akıllı Klasörü Sil", icon: "trash", destructive: true, onSelect: () => akilliSil(akilli) }
    ]);
  }

  // ---------- çoklu seçim (7.9) ----------
  //
  // Seç'e basınca defterlerin köşesinde Fotoğraflar'daki gibi yuvarlak işaret beliriyor,
  // dokunmak seçiyor (sürükleme ve menü kapalı). Altta yüzen çubuk: Taşı, Etiketle,
  // Favori, Çöpe At; çöpte Geri Al. Silme her zaman çöp kutusuna, kalıcı silme yok.

  function secimBaslat() {
    secimModu = true;
    secili.clear();
    render();
  }

  function secimBitir() {
    secimModu = false;
    secili.clear();
    render();
  }

  /** Seçili ve hâlâ bu ekranda duran defterler. */
  function seciliDefterler() {
    const gorunen = new Set(visible().map((n) => n.id));
    return [...secili].map((id) => store.notebook(id)).filter((n) => n && gorunen.has(n.id));
  }

  function secimUstCubugu() {
    const hepsi = visible();
    const hepsiSecili = hepsi.length > 0 && hepsi.every((n) => secili.has(n.id));
    const sayi = seciliDefterler().length;
    topbar.replaceChildren(
      h("div", { class: "topbar-side" },
        h("button", { class: "raf-metin-dugme", type: "button", disabled: !hepsi.length || null, onTap: () => {
          if (hepsiSecili) secili.clear(); else for (const n of hepsi) secili.add(n.id);
          secimTazele();
        } }, hepsiSecili ? "Seçimi Kaldır" : "Tümünü Seç")),
      h("div", { class: "topbar-title raf-kucuk-baslik raf-secim-baslik", role: "status" }, sayi ? `${sayi} defter seçildi` : "Defter seç"),
      h("div", { class: "topbar-side right" },
        h("button", { class: "raf-metin-dugme kalin", type: "button", onTap: secimBitir }, "Bitti")));
  }

  function secimDegistir(id) {
    if (secili.has(id)) secili.delete(id); else secili.add(id);
    secimTazele();
  }

  /** Seçim değişince ızgara yeniden kurulmuyor: yalnız işaretler, üst çubuk ve alt çubuk. */
  function secimTazele() {
    for (const hucre of rafIcerik.querySelectorAll(".raf-hucre[data-defter]")) {
      const var_ = secili.has(hucre.dataset.defter);
      hucre.classList.toggle("secili", var_);
      const oge = hucre.querySelector(".raf-oge");
      if (oge) oge.setAttribute("aria-pressed", String(var_));
    }
    renderTopbar();
    rafAksiyon.replaceChildren(secimCubugu());
  }

  function secimCubugu() {
    const defterler = seciliDefterler();
    const bos = defterler.length === 0;
    const dugme = (ikon, yazi, islem, ek = "") => h("button", { class: "secim-dugme" + ek, type: "button", disabled: bos || null,
      onTap: () => { if (!bos) islem(defterler); } }, ikon, h("span", {}, yazi));
    const hepsiFavori = !bos && defterler.every((n) => n.isFavourite);
    return h("div", { class: "secim-cubugu", role: "toolbar", "aria-label": "Seçili defterler" },
      ...(showingTrash
        ? [dugme(svgIcon("undo", 20), "Geri Al", topluGeriAl)]
        : [dugme(svgIcon("folder", 20), "Taşı", topluTasi),
          dugme(yolIkonu(ETIKET_YOLU, 20), "Etiketle", topluEtiketPenceresi),
          dugme(svgIcon("star", 20), hepsiFavori ? "Favoriden Çıkar" : "Favori", topluFavori),
          dugme(svgIcon("trash", 20), "Çöpe At", topluCopeAt, " tehlikeli")]));
  }

  /** Toplu değişiklik: her defter ayrı ayrı değişir ama ekran bir kez çizilir. */
  function topluDegistir(defterler, degisiklik) {
    topluIslem = true;
    try { for (const n of defterler) store.mutate(n.id, degisiklik); } finally { topluIslem = false; }
  }

  function topluTasi(defterler) {
    const klasorler = new Set(defterler.map((n) => (n.folder && store.settings.folders.includes(n.folder) ? n.folder : null)));
    // Hepsi aynı yerdeyse orası işaretli (ve seçilemez); karışıksa her yer seçilebilir.
    const simdiki = klasorler.size === 1 ? [...klasorler][0] : "\u0000karisik";
    klasorSecici(`${defterler.length} defter nereye taşınsın?`, { simdiki }, (ad) => {
      topluDegistir(defterler, (n) => { n.folder = ad; });
      toast(ad ? `${defterler.length} defter → ${ad}` : `${defterler.length} defter en üste taşındı`);
      secimBitir();
    });
  }

  function topluFavori(defterler) {
    const yeni = !defterler.every((n) => n.isFavourite);
    topluDegistir(defterler, (n) => { n.isFavourite = yeni; });
    toast(yeni ? `${defterler.length} defter favorilere eklendi` : `${defterler.length} defter favorilerden çıkarıldı`);
    secimBitir();
  }

  function topluGeriAl(defterler) {
    topluDegistir(defterler, (n) => { n.isTrashed = false; });
    toast(`${defterler.length} defter geri alındı`);
    secimBitir();
  }

  /** Toplu çöpe atma: onaydan sonra; kilitli defter için ayrıca kod (vazgeçilen atlanır). */
  function topluCopeAt(defterler) {
    confirmDialog(`${defterler.length} defter çöpe atılsın mı?`, "Çöp kutusuna taşınır; oradan geri alınabilir.", "Çöpe At", async () => {
      const atilacak = [];
      let atlanan = 0;
      for (const n of defterler) {
        if (await kodIste(n, `“${n.title}” kilitli. Çöpe atmak için kodu gir.`)) atilacak.push(n); else atlanan++;
      }
      if (atilacak.length) topluDegistir(atilacak, (n) => { n.isTrashed = true; });
      toast(`${atilacak.length} defter çöp kutusuna taşındı` + (atlanan ? ` · ${atlanan} kilitli defter atlandı` : ""));
      secimBitir();
    });
  }

  /**
   * Toplu etiket: her etiket "hepsinde var" (dolu), "bazılarında" (yarım) ya da "yok".
   * Dokununca hepsine eklenir / hepsinden çıkar; yarım bırakılan etiketlere dokunulmaz.
   */
  function topluEtiketPenceresi(defterler) {
    const listeler = defterler.map((n) => n.etiketler || []);
    const hepsi = [...new Set([...tumEtiketler(), ...listeler.flat()])];
    const durum = new Map(hepsi.map((e) => [e, etiketDurumu(listeler, e)]));
    const cipler = h("div", { class: "etiket-cipler" });
    const ciz = () => cipler.replaceChildren(...(hepsi.length ? hepsi.map((e) => {
      const d = durum.get(e);
      return h("button", { type: "button", class: "etiket-cip" + (d === "hepsi" ? " secili" : d === "bazi" ? " kismen" : ""),
        "aria-pressed": d === "hepsi" ? "true" : d === "bazi" ? "mixed" : "false",
        onTap: () => { durum.set(e, d === "hepsi" ? "yok" : "hepsi"); ciz(); } }, "#" + e);
    }) : [h("span", { class: "etiket-bos" }, "Henüz etiket yok. Aşağıya yazıp ekle.")]));
    const giris = h("input", { type: "text", class: "text-input", placeholder: "Yeni etiket", maxlength: "24", enterkeyhint: "done", "aria-label": "Yeni etiket" });
    const ekle = () => {
      const e = giris.value.trim().replace(/^#+/, "").replace(/\s+/g, " ").toLocaleLowerCase("tr");
      if (!e) return;
      if (!hepsi.includes(e)) hepsi.unshift(e);
      durum.set(e, "hepsi");
      giris.value = "";
      ciz();
    };
    giris.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); ekle(); } });
    ciz();
    openModal(h("div", { class: "dialog", style: { width: "min(440px, 100%)" } },
      h("h3", {}, `${defterler.length} defteri etiketle`),
      h("p", {}, "Dolu etiket seçili defterlerin hepsinde olur. Yarım dolu olanlar (yalnız bazılarında var) dokunmazsan olduğu gibi kalır."),
      cipler,
      h("div", { class: "etiket-ekle" }, giris, h("button", { class: "btn", type: "button", onTap: ekle }, "Ekle")),
      h("div", { class: "dialog-buttons" },
        h("button", { class: "btn", type: "button", onTap: closeModal }, "Vazgeç"),
        h("button", { class: "btn primary", type: "button", onTap: () => {
          if (giris.value.trim()) ekle();
          const durumlar = Object.fromEntries(durum);
          const degisen = defterler.filter((n) => {
            const yeni = topluEtiketle(n.etiketler, durumlar);
            const eski = n.etiketler || [];
            return yeni.length !== eski.length || yeni.some((e, i) => e !== eski[i]);
          });
          topluDegistir(degisen, (n) => { n.etiketler = topluEtiketle(n.etiketler, durumlar); });
          closeModal();
          toast(degisen.length ? `${degisen.length} defterin etiketi değişti` : "Etiketler aynı kaldı");
          secimBitir();
        } }, "Kaydet"))));
  }

  // ---------- akıllı klasörler (7.2) ----------
  //
  // Kayıtlı kural: etiket (herhangi biri / hepsi), tarih (bugün, son 7 / 30 gün; düzenlenme
  // ya da oluşturulma) ve favori. Defterler taşınmıyor; kurala uyan her defter görünüyor.
  // Ayar: akilliKlasorler = [{ id, ad, kural }]. Silmek yalnız kuralı siler.

  function akilliPencere(mevcut = null) {
    const kural = kuralTemizle(mevcut ? mevcut.kural : {});
    const adGirdi = h("input", { class: "text-input", type: "text", placeholder: "Ad", value: mevcut ? mevcut.ad : "", maxlength: "40", autocomplete: "off", "aria-label": "Akıllı klasörün adı" });
    const etiketler = [...new Set([...tumEtiketler(), ...kural.etiketler])];
    const cipler = h("div", { class: "etiket-cipler" });
    const bolum = (baslik, ...icerik) => h("div", { class: "akilli-bolum" }, h("div", { class: "akilli-bolum-baslik" }, baslik), ...icerik);
    const bolutlu = (secenekler, oku, yaz, etiket) => {
      const kutu = h("div", { class: "segmented akilli-secim", role: "group", "aria-label": etiket });
      for (const [deger, yazi] of secenekler) {
        kutu.append(h("button", { type: "button", dataset: { deger: String(deger) }, onTap: () => { yaz(deger); tazele(); } }, yazi));
      }
      kutu._tazele = () => { for (const b of kutu.children) { const a = b.dataset.deger === String(oku()); b.classList.toggle("active", a); b.setAttribute("aria-pressed", String(a)); } };
      return kutu;
    };
    const kip = bolutlu([["herhangi", "Herhangi biri"], ["hepsi", "Hepsi"]], () => kural.etiketKipi, (v) => { kural.etiketKipi = v; }, "Etiket eşleşmesi");
    const tarih = bolutlu(TARIH_SECENEKLERI.map((t) => [t.id, t.ad]), () => kural.tarih, (v) => { kural.tarih = v; }, "Tarih");
    const alan = bolutlu([["updatedAt", "Düzenlenme"], ["createdAt", "Oluşturulma"]], () => kural.tarihAlani, (v) => { kural.tarihAlani = v; }, "Hangi tarih");
    const favori = h("button", { class: "toggle", type: "button", role: "switch", "aria-label": "Yalnız favoriler", onTap: () => { kural.favori = !kural.favori; tazele(); } });
    const sonuc = h("p", { class: "akilli-sonuc", role: "status" });
    const kaydet = h("button", { class: "btn primary", type: "button", onTap: () => {
      const ad = adGirdi.value.trim();
      if (!ad || kuralBosMu(kural)) return;
      const temiz = kuralTemizle(kural);
      const kayit = mevcut ? { ...mevcut, ad, kural: temiz } : { id: uid(), ad, kural: temiz };
      const liste = mevcut ? akilliKlasorler().map((a) => (a.id === mevcut.id ? kayit : a)) : [...akilliKlasorler(), kayit];
      closeModal();
      showingTrash = false; currentFolder = null; etiketSuzgec = null; search = "";
      ozel = "akilli:" + kayit.id;
      currentIndex = 0; body.scrollTop = 0;
      store.setSetting("akilliKlasorler", liste);   // "settings" olayı ekranı yeniden çizer
    } }, "Kaydet");
    const tazele = () => {
      cipler.replaceChildren(...(etiketler.length ? etiketler.map((e) => {
        const var_ = kural.etiketler.includes(e);
        return h("button", { type: "button", class: "etiket-cip" + (var_ ? " secili" : ""), "aria-pressed": String(var_), onTap: () => {
          kural.etiketler = var_ ? kural.etiketler.filter((x) => x !== e) : [...kural.etiketler, e];
          tazele();
        } }, "#" + e);
      }) : [h("span", { class: "etiket-bos" }, "Henüz etiket yok; defter menüsünden eklenir.")]));
      kip.hidden = kural.etiketler.length < 2;
      alan.hidden = !kural.tarih;
      for (const k of [kip, tarih, alan]) k._tazele();
      favori.classList.toggle("on", kural.favori);
      favori.setAttribute("aria-checked", String(kural.favori));
      const bos = kuralBosMu(kural);
      const simdi = Date.now();
      const sayi = bos ? 0 : store.activeNotebooks.filter((n) => akilliUyar(n, kural, simdi)).length;
      sonuc.textContent = bos ? "En az bir koşul seç." : `${kuralYazisi(kural)} — şu an ${sayi} defter`;
      kaydet.disabled = bos || !adGirdi.value.trim();
    };
    adGirdi.addEventListener("input", tazele);
    adGirdi.addEventListener("keydown", (ev) => { if (ev.key === "Enter") kaydet.click(); });
    tazele();
    openModal(h("div", { class: "dialog akilli-pencere", style: { width: "min(480px, 100%)" } },
      h("h3", {}, mevcut ? "Akıllı Klasörü Düzenle" : "Yeni Akıllı Klasör"),
      h("p", {}, "Kurala uyan defterler klasörlerinden çıkmadan burada bir arada görünür."),
      adGirdi,
      bolum("Etiketler", cipler, kip),
      bolum("Tarih", tarih, alan),
      h("div", { class: "akilli-satir" }, h("span", {}, "Yalnız favoriler"), favori),
      sonuc,
      h("div", { class: "dialog-buttons" },
        h("button", { class: "btn", type: "button", onTap: closeModal }, "Vazgeç"),
        kaydet)));
    if (!mevcut) setTimeout(() => adGirdi.focus(), 60);
  }

  function akilliSil(a) {
    confirmDialog(`“${a.ad}” silinsin mi?`, "Yalnız akıllı klasör silinir; içindeki defterler yerinde kalır.", "Sil", () => {
      if (ozel === "akilli:" + a.id) ozel = null;
      store.setSetting("akilliKlasorler", akilliKlasorler().filter((x) => x.id !== a.id));
      toast("Akıllı klasör silindi");
    });
  }

  function akilliMenu(a) {
    actionSheet(a.ad, [
      { title: "Aç", onSelect: () => gorunumeGit("akilli:" + a.id) },
      { title: "Kuralı Düzenle", onSelect: () => akilliPencere(a) },
      { title: "Akıllı Klasörü Sil", destructive: true, onSelect: () => akilliSil(a) }
    ]);
  }

  /** Kenar listesinden bir yere geçiş: null = Tüm Notlar, "son", "favori", "akilli:<id>", ya da klasör adı. */
  function gorunumeGit(hedef, klasor = null) {
    showingTrash = false;
    etiketSuzgec = null;
    search = "";
    ozel = hedef;
    currentFolder = hedef ? null : klasor;
    currentIndex = 0;
    body.scrollTop = 0;
    render();
  }

  // Arama kutusu başlığın altında; ekran yeniden çizilse de aynı kutu kalıyor (yazarken odak kaçmasın).
  const aramaGirdi = h("input", { type: "search", class: "raf-arama-girdi", placeholder: "Defterlerde ara", "aria-label": "Defterlerde ara: ad, etiket, klasör ve yazı kutuları",
    enterkeyhint: "search", autocomplete: "off", autocorrect: "off", spellcheck: "false" });
  const aramaTemizle = h("button", { class: "raf-arama-temizle", type: "button", "aria-label": "Aramayı temizle", hidden: true,
    onTap: () => { aramaGirdi.value = ""; aramaUygula(); aramaGirdi.focus({ preventScroll: true }); } }, svgIcon("close", 14));
  const aramaKutusu = h("label", { class: "raf-arama", role: "search" }, svgIcon("search", 17), aramaGirdi, aramaTemizle);
  let aramaZamani = 0;
  let yelpazeZamani = 0;      // cam klasörün yelpaze açılışı (380 ms sonra klasöre girer)
  let kapandi = false;
  aramaGirdi.addEventListener("input", () => {
    aramaTemizle.hidden = !aramaGirdi.value;
    clearTimeout(aramaZamani);
    aramaZamani = setTimeout(aramaUygula, 120);
  });
  aramaGirdi.addEventListener("keydown", (e) => { if (e.key === "Escape") { aramaGirdi.value = ""; aramaUygula(); aramaGirdi.blur(); } });
  /** Arama değişince yalnız içerik (etiketler, şeritler, ızgara) yeniden kuruluyor; başlık ve arama kutusu yerinde kalıyor. */
  function aramaUygula() {
    clearTimeout(aramaZamani);
    const yeni = aramaGirdi.value.trim();
    aramaTemizle.hidden = !aramaGirdi.value;
    if (yeni === search) return;
    search = yeni;
    currentIndex = 0;
    if (rafModu() && rafIcerik.isConnected) rafIcerikCiz(); else render();
  }

  function openSearch() {
    if (rafModu()) {
      body.scrollTo({ top: 0, behavior: "smooth" });
      aramaGirdi.focus();
      return;
    }
    promptDialog("Defterlerde ara", "Defter adı, etiket ya da yazı", search, (value) => { search = value; currentIndex = 0; render(); });
  }

  // ---------- gövde ----------

  function render() {
    // Silinmiş akıllı klasörün görünümünde kalınmaz; seçimde artık olmayan defterler düşer.
    if (ozel && ozel !== "son" && ozel !== "favori" && !ozelAkilli()) ozel = null;
    for (const id of secili) { const n = store.notebook(id); if (!n || n.isTrashed !== showingTrash) secili.delete(id); }
    try {
      if (currentFolder) sessionStorage.setItem(KLASOR_ANAHTARI, currentFolder);
      else sessionStorage.removeItem(KLASOR_ANAHTARI);
      if (ozel) sessionStorage.setItem(GORUNUM_ANAHTARI, ozel);
      else sessionStorage.removeItem(GORUNUM_ANAHTARI);
    } catch (_) { /* gizli sekmede saklanamazsa ana sayfaya döner */ }
    renderTopbar();
    if (rafGozlemci) { rafGozlemci.disconnect(); rafGozlemci = null; }
    if (rafModu()) { rafCiz(); return; }
    const list = hucreler();
    const hucre = currentCell();
    body.replaceChildren(
      h("div", { class: "paper-head" },
        currentFolder && !showingTrash
          ? h("button", { class: "geri-klasor", type: "button", onTap: () => { currentFolder = ustKlasor(currentFolder); currentIndex = 0; render(); } }, svgIcon("back", 16), ustKlasor(currentFolder) || "Tüm defterler")
          : null,
        h("h1", {}, basligi(hucre)),
        h("div", { class: "sub" }, altYazi(hucre))),
      list.length ? carousel(list) : emptyState(),
      actionBar(current())
    );
    requestAnimationFrame(() => { centerOn(currentIndex, false); updateCurrent(); });
  }

  // ---------- raf görünümü ----------
  //
  // Karuselde tek defter ortada duruyor, gerisi yanlarda küçülüyor: aranan
  // defteri bulmak için tek tek kaydırmak gerekiyordu. Rafta hepsi bir arada:
  // klasörler ve defterler sıralar halinde camdan rafların üstünde duruyor,
  // adları rafın altında. Sütun sayısı ekran genişliğine göre.

  // Karusel (tek tek defter önizlemesi) Paper'a fazla benziyordu; şimdilik
  // kapalı, kod ve "libraryView" ayarı duruyor. Geri açmak için true yap.
  const KARUSEL_ACIK = false;

  let rafGozlemci = null;
  const rafModu = () => !KARUSEL_ACIK || (store.settings.libraryView || "raf") === "raf";

  // A yönü (19 Kas, Apple'ı örnek alan sade raf): büyük sola yaslı başlık, altında
  // arama kutusu, defterler ve klasörler tek ızgarada (raf tahtası yok). Kapak ve klasör
  // çizimleri aynen; her öğenin altında ad ve gri bilgi satırı. Sütun sayısını CSS ızgarası
  // genişliğe göre kendisi seçiyor (dikey iPad 4, yatay 5-6).
  // Başlık, arama kutusu ve içerik kutusu kalıcı: ekran yeniden çizilince arama kutusu
  // DOM'dan çıkmıyor (iPad'de klavye kapanmasın, imleç kaçmasın).
  const rafBaslik = h("h1", {});
  const rafAlt = h("div", { class: "sub" });
  const rafBas = h("div", { class: "paper-head raf-bas" }, rafBaslik, rafAlt, aramaKutusu);
  const rafIcerik = h("div", { class: "raf-icerik" });
  const rafAksiyon = h("div", { class: "raf-aksiyon" });

  function rafCiz() {
    rafBaslik.textContent = rafBaslikYazisi();
    // Alt satır: çöpte açıklama, akıllı klasörde kuralın özeti.
    const akilli = !showingTrash ? ozelAkilli() : null;
    rafAlt.textContent = showingTrash ? "Silinen defterler burada; dokunup geri alabilirsin." : (akilli ? kuralYazisi(akilli.kural) : "");
    rafAlt.hidden = !rafAlt.textContent;
    aramaKutusu.hidden = showingTrash;
    if (aramaGirdi.value.trim() !== search) aramaGirdi.value = search;
    aramaTemizle.hidden = !aramaGirdi.value;
    if (body.firstChild !== rafBas || rafIcerik.parentNode !== body) body.replaceChildren(rafBas, rafIcerik, rafAksiyon);
    screen.classList.toggle("raf-secim", secimModu);
    rafAksiyon.replaceChildren(secimModu ? secimCubugu() : actionBar(null));
    rafIcerikCiz();
    kaydirmaBasligi();
  }

  function rafIcerikCiz() {
    const list = hucreler();
    const kokte = !currentFolder && !showingTrash && !search && !etiketSuzgec && !ozel && !secimModu;
    const devam = kokte ? devamKarti() : null;
    const yedek = kokte ? yedekKarti() : null;
    const etiketler = !showingTrash && !currentFolder && !search && !ozel && !secimModu ? tumEtiketler() : [];
    const etiketSatiri = etiketler.length ? h("div", { class: "etiket-satiri", role: "group", "aria-label": "Etikete göre süz" },
      h("button", { type: "button", class: "etiket-cip" + (etiketSuzgec ? "" : " secili"), onTap: () => { etiketSuzgec = null; currentIndex = 0; render(); } }, "Tümü"),
      ...etiketler.map((e) => h("button", { type: "button", class: "etiket-cip" + (etiketSuzgec === e ? " secili" : ""), onTap: () => { etiketSuzgec = etiketSuzgec === e ? null : e; currentIndex = 0; render(); } }, "#" + e))) : null;
    const izgara = h("div", { class: "raf-izgara", role: "list" });
    for (const hucre of list) izgara.append(rafOgesi(hucre));
    rafIcerik.replaceChildren(...[
      etiketSatiri,
      (yedek || devam) ? h("div", { class: "serit-kutusu" }, yedek, devam) : null,
      search && list.length ? h("div", { class: "raf-bolum" }, "Sonuçlar", h("span", { class: "say" }, String(list.length))) : null,
      list.length ? izgara : emptyState()
    ].filter(Boolean));
  }

  // Büyük başlık kaydırınca yukarıda kayboluyor; üst çubukta küçük başlık ve ince çizgi beliriyor.
  function kaydirmaBasligi() {
    screen.classList.toggle("raf-kaydi", rafModu() && body.scrollTop > 44);
  }
  body.addEventListener("scroll", kaydirmaBasligi, { passive: true });

  // ---------- sürükleyip klasöre atma ----------
  //
  // Basılı tutunca defter raftan kalkıyor ve parmağı izliyor; bir klasörün
  // üstüne bırakınca o klasöre taşınıyor. Klasörün içindeyken "Tüm defterler"
  // düğmesine bırakınca klasörden çıkıyor. Kıpırdatmadan bırakırsan eskisi gibi
  // menü açılıyor; basar basmaz kaydırırsan raf kayıyor, sürükleme başlamıyor.

  let surukleme = null;
  const KALKMA_MS = 380;

  // iOS, parmak kıpırdayınca sayfayı kaydırmaya karar veriyor ve dokunuşu
  // iptal ediyor; sürüklerken bunu ancak touchmove'u durdurarak önleyebiliyoruz.
  const kaydirmayiDurdur = (e) => { if (surukleme) e.preventDefault(); };
  document.addEventListener("touchmove", kaydirmayiDurdur, { passive: false });

  /** `kaynak` = { tur: "defter", notebook } ya da { tur: "klasor", ad }. */
  function suruklenebilir(oge, kaynak, { onTap, onMenu }) {
    let bekle = null;
    let bas = null;
    oge.addEventListener("pointerdown", (e) => {
      if ((e.pointerType === "mouse" && e.button !== 0) || surukleme) return;
      bas = { x: e.clientX, y: e.clientY, id: e.pointerId };
      if (secimModu) return;   // seçerken basılı tutup kaldırma yok: dokunuş yalnız seçer
      bekle = setTimeout(() => { bekle = null; if (bas) kaldir(oge, kaynak, bas, onMenu); }, KALKMA_MS);
    });
    oge.addEventListener("pointermove", (e) => {
      if (surukleme && surukleme.id === e.pointerId) { tasi(e.clientX, e.clientY); e.preventDefault(); return; }
      if (bekle && bas && Math.hypot(e.clientX - bas.x, e.clientY - bas.y) > 10) { clearTimeout(bekle); bekle = null; bas = null; }
    });
    const bitir = (e, iptal) => {
      if (secimModu && !surukleme) {
        const dokunus = !iptal && bas && bas.id === e.pointerId && Math.hypot(e.clientX - bas.x, e.clientY - bas.y) <= 10;
        bas = null;
        if (dokunus) { dokunusIsaretle(e); onTap(); }
        return;
      }
      if (bekle) {
        clearTimeout(bekle);
        bekle = null;
        const dokunus = !iptal && bas && Math.hypot(e.clientX - bas.x, e.clientY - bas.y) <= 10;
        bas = null;
        if (dokunus) { dokunusIsaretle(e); onTap(); }
        return;
      }
      bas = null;
      if (surukleme && surukleme.id === e.pointerId) birak(e, iptal);
    };
    oge.addEventListener("pointerup", (e) => bitir(e, false));
    oge.addEventListener("pointercancel", (e) => bitir(e, true));
  }

  function kaldir(oge, kaynak, bas, onMenu) {
    const kutu = oge.getBoundingClientRect();
    const hayalet = oge.cloneNode(true);
    hayalet.classList.add("raf-hayalet");
    Object.assign(hayalet.style, { width: kutu.width + "px", height: kutu.height + "px", left: kutu.left + "px", top: kutu.top + "px" });
    document.body.append(hayalet);
    oge.classList.add("kalkti");
    try { oge.setPointerCapture(bas.id); } catch (_) { /* yakalanamazsa da devam */ }
    hayalet.removeAttribute("data-klasor");
    surukleme = { id: bas.id, kaynak, onMenu, oge, hayalet, dx: bas.x - kutu.left, dy: bas.y - kutu.top, x0: bas.x, y0: bas.y, kipirdadi: false, hedef: null };
    if (navigator.vibrate) navigator.vibrate(8);
    document.body.classList.add("raf-surukleniyor");
  }

  function tasi(x, y) {
    const s = surukleme;
    if (!s) return;
    if (!s.kipirdadi && Math.hypot(x - s.x0, y - s.y0) > 10) s.kipirdadi = true;
    s.hayalet.style.left = (x - s.dx) + "px";
    s.hayalet.style.top = (y - s.dy) + "px";
    const altta = document.elementFromPoint(x, y);
    const hedef = altta && altta.closest ? altta.closest("[data-klasor]") : null;
    // Zaten oradaysa ya da klasör kendi altına gidecekse hedef sayılmıyor.
    const gecerli = hedef && birakilabilir(s.kaynak, hedef.dataset.klasor || null) ? hedef : null;
    if (gecerli !== s.hedef) {
      if (s.hedef) s.hedef.classList.remove("birak-hedef");
      if (gecerli) gecerli.classList.add("birak-hedef");
      s.hedef = gecerli;
    }
  }

  function birak(e, iptal) {
    const s = surukleme;
    surukleme = null;
    document.body.classList.remove("raf-surukleniyor");
    if (s.hedef) s.hedef.classList.remove("birak-hedef");
    const temizle = () => { s.hayalet.remove(); s.oge.classList.remove("kalkti"); };
    if (iptal) { temizle(); return; }
    if (!s.kipirdadi) {
      // Basılı tutup bıraktı: menü (eski uzun basma).
      temizle();
      dokunusIsaretle(e);
      s.onMenu();
      return;
    }
    if (!s.hedef) { temizle(); return; }
    const ad = s.hedef.dataset.klasor || null;
    // Hayalet klasörün içine süzülüp kayboluyor.
    const k = s.hedef.getBoundingClientRect();
    const h0 = s.hayalet.getBoundingClientRect();
    s.hayalet.style.transition = "transform 0.24s ease-in, opacity 0.24s ease-in";
    s.hayalet.style.transform = `translate(${k.left + k.width / 2 - (h0.left + h0.width / 2)}px, ${k.top + k.height / 2 - (h0.top + h0.height / 2)}px) scale(0.25)`;
    s.hayalet.style.opacity = "0";
    setTimeout(() => {
      temizle();
      if (s.kaynak.tur === "klasor") {
        if (klasorTasi(s.kaynak.ad, ad)) toast(ad ? `“${s.kaynak.ad}” → ${ad}` : `“${s.kaynak.ad}” en üste taşındı`);
        return;
      }
      store.mutate(s.kaynak.notebook.id, (n) => { n.folder = ad; });
      toast(ad ? `“${s.kaynak.notebook.title}” → ${ad}` : `“${s.kaynak.notebook.title}” klasörden çıkarıldı`);
    }, 240);
  }

  /** Sürüklenen öğe bu klasöre (null = kök) bırakılabilir mi? Zaten oradaysa ya da döngü olacaksa hayır. */
  function birakilabilir(kaynak, ad) {
    if (kaynak.tur === "defter") {
      const simdiki = kaynak.notebook.folder && store.settings.folders.includes(kaynak.notebook.folder) ? kaynak.notebook.folder : null;
      return ad !== simdiki;
    }
    if (ad === ustKlasor(kaynak.ad)) return false;
    return !ad || !altindaMi(kaynak.ad, ad);
  }

  // ---------- kaldığın yerden devam ----------
  //
  // En son açılan defter ana sayfanın en üstünde: tek dokunuşla kaldığın sayfaya dönülüyor.
  // Altında birkaç son açılan defter daha, klasöre girmeden açılabiliyor.

  function sonAcilanlar() {
    return sonAcilanKayitlari().map((g) => ({ ...g, notebook: store.notebook(g.id) })).filter((g) => g.notebook && !g.notebook.isTrashed);
  }

  /** editor.js'in yazdığı kayıt: [{ id, sayfa, zaman }], en yeni önce (en çok 8). */
  function sonAcilanKayitlari() {
    try {
      const liste = JSON.parse(localStorage.getItem("notdefteri.sonAcilanlar") || "[]");
      return Array.isArray(liste) ? liste.filter((g) => g && g.id) : [];
    } catch (_) { return []; }
  }

  function zamanYazisi(ms) {
    const t = new Date(ms), simdi = new Date();
    const saat = t.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
    const gun = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const fark = Math.round((gun(simdi) - gun(t)) / 86400000);
    if (fark === 0) return `Bugün ${saat}`;
    if (fark === 1) return `Dün ${saat}`;
    return t.toLocaleDateString("tr-TR", { day: "numeric", month: "long" });
  }

  // İnce şerit: küçük kapak, defter adı ve sayfa, Devam et, ✕. Kapatılınca yeni bir
  // defter (ya da aynı defter yeniden) açılana kadar görünmüyor.
  const DEVAM_KAPALI = "notdefteri.devamKapali";
  function devamKarti() {
    const liste = sonAcilanlar();
    if (!liste.length) return null;
    const ilk = liste[0];
    try { if (localStorage.getItem(DEVAM_KAPALI) === `${ilk.id}:${ilk.zaman}`) return null; } catch (_) { /* özel kip */ }
    const n = ilk.notebook;
    const sira = Math.max(0, n.pages.findIndex((p) => p.id === ilk.sayfa));
    // Kilitli defter: kapağın altındaki sayfa ve kalınan sayfa numarası gösterilmez.
    const kilit = kilitli(n);
    const kapak = coverElement(n.cover, { notebook: kilit ? null : n });
    const serit = h("div", { class: "devam-serit", role: "button", tabindex: "0", "aria-label": `Kaldığın yerden devam et: ${n.title}` + (kilit ? ", kilitli" : `, ${sira + 1}. sayfa`),
      onTap: (e) => { dokunusIsaretle(e); openNotebook(n, kapak); } },
      h("div", { class: "devam-kapak" }, kapak),
      h("div", { class: "devam-metin" },
        h("span", { class: "devam-baslik" }, n.title),
        h("span", { class: "devam-alt" }, kilit ? `Kilitli · ${zamanYazisi(ilk.zaman)}` : `${sira + 1}. sayfa · ${zamanYazisi(ilk.zaman)}`)),
      h("span", { class: "devam-dugme" }, "Devam et", svgIcon("forward", 14)),
      h("button", { class: "serit-kapat", type: "button", "aria-label": "Gizle", onTap: (e) => {
        e.stopPropagation();
        try { localStorage.setItem(DEVAM_KAPALI, `${ilk.id}:${ilk.zaman}`); } catch (_) { /* özel kip */ }
        serit.remove();
      } }, svgIcon("close", 14)));
    // Kapatma düğmesine basınca şerit açılmasın
    serit.querySelector(".serit-kapat").addEventListener("pointerdown", (e) => e.stopPropagation());
    return serit;
  }

  /** Bilgi satırındaki tarih: Bugün, Dün, haftanın günü, yoksa "12 Kas". */
  function kisaTarih(ms) {
    if (!ms) return "";
    const t = new Date(ms), simdi = new Date();
    const gun = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const fark = Math.round((gun(simdi) - gun(t)) / 86400000);
    if (fark <= 0) return "Bugün";
    if (fark === 1) return "Dün";
    if (fark < 7) return t.toLocaleDateString("tr-TR", { weekday: "long" });
    return t.toLocaleDateString("tr-TR", t.getFullYear() === simdi.getFullYear() ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
  }

  /** Kilitli defterin kapağının üstündeki buzlu katman ve kilit rozeti. */
  function kilitKatmani() {
    return h("div", { class: "kilit-katman", "aria-hidden": "true" }, h("span", { class: "kilit-rozet" }, svgIcon("lock", 20)));
  }

  /** Izgaradaki tek hücre: görsel (kapak ya da klasör) ve altında ad + bilgi satırı. */
  function rafOgesi(hucre) {
    const [oge, etiket] = rafParcalari(hucre);
    const defter = hucre.tur === "defter" ? hucre.notebook : null;
    const secildi = !!(secimModu && defter && secili.has(defter.id));
    if (secimModu && defter) {
      // Fotoğraflar'daki gibi köşede yuvarlak işaret; seçilince dolu ve tikli.
      oge.append(h("span", { class: "secim-isareti", "aria-hidden": "true" }, svgIcon("check", 14)));
      oge.setAttribute("aria-pressed", String(secildi));
    }
    return h("div", { class: "raf-hucre" + (secildi ? " secili" : "") + (secimModu && !defter ? " secilemez" : ""), role: "listitem",
      dataset: defter ? { defter: defter.id } : {} }, h("div", { class: "raf-gorsel" }, oge), etiket);
  }

  /** Raftaki tek öğe: dokununca açılıyor, uzun basınca menü. */
  function rafParcalari(hucre) {
    if (hucre.tur === "klasor") {
      const yazi = icerikYazisi(hucre.icerik);
      const klasor = folderElement(folderStyle(hucre.ad), { count: hucre.sayi, kapaklar: klasorKapaklari(hucre.ad) });
      const oge = h("div", { class: "raf-oge raf-klasor", role: "button", tabindex: "0", dataset: { klasor: hucre.ad }, "aria-label": `${hucre.ad} klasörü, ${yazi}` }, klasor);
      // Buzlu cam klasör: içindeki defterler önce yelpaze gibi yukarı kalkar, sonra klasör açılır (19 Kas, "açılsın").
      const klasoruAc = () => {
        const ac = () => { currentFolder = hucre.ad; currentIndex = 0; body.scrollTop = 0; render(); };
        const azHareket = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (!klasor.classList.contains("klasor-cam") || !hucre.sayi || azHareket || klasor.classList.contains("yelpaze")) { ac(); return; }
        klasor.classList.add("yelpaze");
        // Bu arada ekran kapandıysa (defter açıldı) klasörü açıp sessionStorage'a yazma.
        clearTimeout(yelpazeZamani);
        yelpazeZamani = setTimeout(() => { yelpazeZamani = 0; if (!kapandi) ac(); }, 380);
      };
      // Klasör de defter gibi basılı tutup başka klasöre (ya da geri düğmesine) sürüklenebiliyor.
      suruklenebilir(oge, { tur: "klasor", ad: hucre.ad }, { onTap: () => { if (!secimModu) klasoruAc(); }, onMenu: () => folderMenu(hucre.ad) });
      const etiket = h("div", { class: "raf-etiket" }, h("span", { class: "ad" }, hucre.ad), h("span", { class: "say" }, yazi));
      return [oge, etiket];
    }
    const notebook = hucre.notebook;
    // Kilitli defter: buzlu cam kapağın altındaki ilk sayfa gösterilmez, kapak buzlanır ve kilit rozeti.
    const kilit = kilitli(notebook);
    const cover = coverElement(notebook.cover, { notebook: kilit ? null : notebook });
    const oge = h("div", { class: "raf-oge raf-defter" + (kilit ? " kilitli" : ""), role: "button", tabindex: "0", "aria-label": `${notebook.title}, ${notebook.pages.length} sayfa${kilit ? ", kilitli" : ""}` }, cover);
    if (kilit) oge.append(kilitKatmani());
    // Sekmeli defterde kapağın kenarından minik bayraklar görünüyor.
    const sekmeli = notebook.pages.filter((p) => p.sekme);
    if (sekmeli.length) {
      const turler = notebook.sekmeTurleri && notebook.sekmeTurleri.length ? notebook.sekmeTurleri : SEKME_TURLERI;
      const kenar = h("div", { class: "kapak-sekmeler" });
      sekmeli.slice(0, 14).forEach((p, j) => {
        const tur = Math.min(turler.length - 1, Math.max(0, p.sekme.tur | 0));
        const y = Number.isFinite(p.sekme.y) ? p.sekme.y * 100 : 8 + (80 / turler.length) * (tur + 0.5) + ((j % 3) - 1) * 1.6;
        kenar.append(h("span", { style: { "--renk": turler[tur].renk, top: `calc(${y}% - 6px)` } }));
      });
      oge.append(kenar);
    }
    if (showingTrash) {
      pressable(oge, { onTap: () => { if (secimModu) secimDegistir(notebook.id); else trashMenu(notebook); }, onLong: () => { if (!secimModu) trashMenu(notebook); } });
    } else {
      suruklenebilir(oge, { tur: "defter", notebook }, { onTap: () => { if (secimModu) secimDegistir(notebook.id); else openNotebook(notebook, cover); }, onMenu: () => notebookMenu(notebook) });
    }
    // Son Açılanlar'da bilgi satırı açılma zamanı ("Bugün 14:05"), başka yerde son düzenleme günü.
    const acilis = ozel === "son" && !showingTrash ? acilisZamanlari.get(notebook.id) : null;
    const tarih = acilis ? zamanYazisi(acilis) : kisaTarih(notebook.updatedAt);
    const etiket = h("div", { class: "raf-etiket" },
      h("span", { class: "ad" }, notebook.isFavourite ? h("span", { class: "raf-yildiz", "aria-label": "Favori" }, "★ ") : null, notebook.title),
      h("span", { class: "say" }, `${notebook.pages.length} sayfa` + (tarih ? ` · ${tarih}` : "")));
    return [oge, etiket];
  }

  function basligi(hucre) {
    if (hucre && hucre.tur === "klasor") return hucre.ad;
    if (hucre) return hucre.notebook.title;
    return showingTrash ? "Çöp Kutusu" : (currentFolder || "Defterlerim");
  }

  function altYazi(hucre) {
    if (hucre && hucre.tur === "klasor") return icerikYazisi(hucre.icerik);
    if (hucre) {
      const n = hucre.notebook;
      return `${n.pages.length} sayfa${n.folder ? " · " + n.folder : ""}${search ? " · arama: " + search : ""}`;
    }
    return showingTrash ? "Silinen defterler burada" : "Henüz defter yok";
  }

  function emptyState() {
    // Maskot yalnız boş ekranlarda görünür: çöp boşsa uykulu, arama boşsa şaşkın, ilk defterde mutlu.
    const hal = showingTrash ? "uykulu" : (search ? "saskin" : (ozel ? "sakin" : "mutlu"));
    const yazi = showingTrash ? "Çöp kutusu boş."
      : search ? "Bu ada uyan defter yok."
      : ozel === "son" ? "Henüz açılan defter yok."
      : ozel === "favori" ? "Favori defter yok. Defteri basılı tut, Favorilere Ekle'ye dokun."
      : ozel ? "Bu kurala uyan defter yok."
      : "İlk defterini + ile aç.";
    return h("div", { class: "paper-empty" }, maskot(hal), h("p", {}, yazi));
  }

  /**
   * Maskot: hafifçe nefes alır, dokununca zıplayıp bir an mutlu olur; gözü
   * açık hâller ara sıra göz kırpar. Görseller şimdilik kullanıcının çizimlerinden
   * kesilmiş PNG'ler; SVG gelince gözler ayrı katman olup parmağı da izleyebilir.
   */
  function maskot(hal) {
    const yol = (ad) => `img/maskot/${ad}.png`;
    const img = h("img", { class: "maskot", src: yol(hal), alt: "", draggable: "false" });
    const kutu = h("div", { class: "maskot-kutu", role: "presentation" }, img);
    const kirpma = { saskin: "saskin-kirp", sakin: "uykulu" }[hal];
    if (kirpma) {
      new Image().src = yol(kirpma);
      const kirp = () => {
        if (!kutu.isConnected) return;
        img.src = yol(kirpma);
        setTimeout(() => { img.src = yol(hal); setTimeout(kirp, 2600 + Math.random() * 2600); }, 140);
      };
      setTimeout(kirp, 1800);
    }
    new Image().src = yol("mutlu");
    kutu.addEventListener("pointerdown", () => {
      kutu.classList.remove("zipla");
      void kutu.offsetWidth;
      kutu.classList.add("zipla");
      img.src = yol("mutlu");
      clearTimeout(kutu._geri);
      kutu._geri = setTimeout(() => { img.src = yol(hal); }, 900);
    });
    return kutu;
  }

  function carousel(list) {
    const track = h("div", { class: "carousel", role: "list" });
    for (const [index, hucre] of list.entries()) {
      const secili = index === currentIndex;
      let cell;
      if (hucre.tur === "klasor") {
        const klasor = folderElement(folderStyle(hucre.ad), { count: hucre.sayi, kapaklar: klasorKapaklari(hucre.ad) });
        klasor.append(h("div", { class: "cover-hit" }));
        cell = h("div", { class: "carousel-item klasor-hucre" + (secili ? " current" : ""), role: "listitem", dataset: { index: String(index) }, "aria-label": `${hucre.ad} klasörü, ${icerikYazisi(hucre.icerik)}` },
          h("div", { class: "cover-wrap" }, klasor),
          h("div", { class: "carousel-title" }, hucre.ad));
        pressable(cell, {
          // Dokununca doğrudan açılıyor. Eskiden ortadaki hariç hepsi önce
          // ortalanıyordu: "sadece ilk defter açılıyor" denmesinin sebebi buydu.
          onTap: () => {
            currentIndex = index;
            currentFolder = hucre.ad;
            currentIndex = 0;
            render();
          },
          onLong: () => folderMenu(hucre.ad)
        });
        track.append(cell);
        continue;
      }
      const notebook = hucre.notebook;
      const cover = coverElement(notebook.cover);
      if (kilitli(notebook)) { cover.classList.add("kilitli"); cover.append(kilitKatmani()); }
      cover.append(h("div", { class: "cover-hit" }));   // düz görünmez katman: 3B yüzlerde dokunma kaçmasın
      cell = h("div", { class: "carousel-item" + (secili ? " current" : ""), role: "listitem", dataset: { index: String(index) }, "aria-label": `${notebook.title}, ${notebook.pages.length} sayfa` },
        h("div", { class: "cover-wrap" }, cover),
        h("div", { class: "carousel-title" }, notebook.title));
      pressable(cell, {
        onTap: () => {
          currentIndex = index;
          updateCurrent();
          openNotebook(notebook, cover);
        },
        onLong: () => showingTrash ? trashMenu(notebook) : notebookMenu(notebook)
      });
      track.append(cell);
    }
    track.addEventListener("scroll", () => {
      if (scrollTimer) clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        const items = [...track.children];
        const center = track.scrollLeft + track.clientWidth / 2;
        let best = 0;
        let bestDistance = Infinity;
        items.forEach((item, i) => {
          const d = Math.abs(item.offsetLeft + item.offsetWidth / 2 - center);
          if (d < bestDistance) { bestDistance = d; best = i; }
        });
        if (best !== currentIndex) { currentIndex = best; updateCurrent(); }
      }, 80);
    }, { passive: true });
    return track;
  }

  function centerOn(index, smooth) {
    const track = body.querySelector(".carousel");
    if (!track) return;
    const item = track.children[index];
    if (!item) return;
    const left = item.offsetLeft + item.offsetWidth / 2 - track.clientWidth / 2;
    track.scrollTo({ left, behavior: smooth ? "smooth" : "auto" });
  }

  /** Ortadaki defter değişince başlık, sayfa sayısı ve vurgu güncellenir; sıra yeniden kurulmaz. */
  function updateCurrent() {
    const hucre = currentCell();
    const head = body.querySelector(".paper-head");
    if (head && hucre) {
      head.querySelector("h1").textContent = basligi(hucre);
      head.querySelector(".sub").textContent = altYazi(hucre);
    }
    body.querySelectorAll(".carousel-item").forEach((item, i) => {
      item.classList.toggle("current", i === currentIndex);
      item.classList.toggle("before", i < currentIndex);
      item.classList.toggle("after", i > currentIndex);
      item.classList.toggle("far", Math.abs(i - currentIndex) > 1);
    });
    const bar = body.querySelector(".paper-actions");
    if (bar) bar.replaceWith(actionBar(current()));
  }

  function actionBar(notebook) {
    const bar = h("div", { class: "paper-actions" });
    if (notebook && !showingTrash) {
      bar.append(
        iconButton("more", "Defter işlemleri", () => notebookMenu(notebook)),
        iconButton("page", "Sayfaları yelpazede gör", () => navigate(`#/n/${notebook.id}/fan`)),
        iconButton("trash", "Çöpe at", () => copeAt(notebook))
      );
    } else if (notebook && showingTrash) {
      bar.append(
        iconButton("undo", "Geri al", () => store.mutate(notebook.id, (n) => { n.isTrashed = false; })),
        iconButton("trash", "Kalıcı olarak sil", () => trashMenu(notebook))
      );
    }
    if (!showingTrash) bar.append(iconButton("plus", "Yeni defter", newMenu, "accent-fill"));
    return bar;
  }

  // ---------- klasörler ve liste (sol üst) ----------

  // Kenar listesi, iPad Notlar'daki sırayla: Tüm Notlar, Son Açılanlar, Favoriler, klasör ağacı,
  // sonra Akıllı Klasörler bölümü. Basılı tutunca klasörün / akıllı klasörün menüsü.
  function openFoldersSheet() {
    const list = h("div", { class: "folder-sheet kenar-liste" });
    const all = store.activeNotebooks;
    const satir = (title, ikon, { aktif = false, sayi = null, derinlik = 0, onSec, onUzun = null, ek = "" }) => {
      // Alt klasörler üstlerinin altında girintili (ağaç).
      const el = h("div", { class: "folder-item" + ek + (aktif ? " active" : ""), role: "button", tabindex: "0", "aria-current": aktif ? "true" : null,
        style: derinlik ? { paddingLeft: `${12 + derinlik * 22}px` } : null },
        ikon, h("span", { class: "ad" }, title), sayi === null ? null : h("span", { class: "count" }, String(sayi)));
      pressable(el, { onTap: () => { closeModal(); onSec(); }, onLong: onUzun ? () => { closeModal(); onUzun(); } : null });
      return el;
    };
    const kok = !ozel && !showingTrash;
    list.append(
      satir("Tüm Notlar", svgIcon("books", 18), { aktif: kok && !currentFolder, sayi: all.length, onSec: () => gorunumeGit(null) }),
      satir("Son Açılanlar", svgIcon("clock", 18), { aktif: ozel === "son", sayi: sonAcilanDefterler(sonAcilanKayitlari(), (id) => store.notebook(id)).length, onSec: () => gorunumeGit("son") }),
      satir("Favoriler", svgIcon("star", 18), { aktif: ozel === "favori", sayi: all.filter((n) => n.isFavourite).length, onSec: () => gorunumeGit("favori") }));
    for (const { ad, derinlik } of klasorAgaci()) {
      list.append(satir(ad, svgIcon("folder", 18), { aktif: kok && currentFolder === ad, sayi: all.filter((n) => n.folder === ad).length, derinlik,
        onSec: () => gorunumeGit(null, ad), onUzun: () => folderMenu(ad) }));
    }
    list.append(satir(currentFolder ? `Yeni Klasör (${currentFolder} içinde)` : "Yeni Klasör", svgIcon("plus", 18), { ek: " add", onSec: () => yeniKlasorSor(currentFolder) }));
    list.append(h("div", { class: "kenar-bolum", role: "heading", "aria-level": "4" }, "Akıllı Klasörler"));
    const simdi = Date.now();
    for (const a of akilliKlasorler()) {
      list.append(satir(a.ad, yolIkonu(AKILLI_YOLU, 18), { aktif: ozel === "akilli:" + a.id, sayi: all.filter((n) => akilliUyar(n, a.kural, simdi)).length,
        onSec: () => gorunumeGit("akilli:" + a.id), onUzun: () => akilliMenu(a) }));
    }
    list.append(satir("Yeni Akıllı Klasör", svgIcon("plus", 18), { ek: " add", onSec: () => akilliPencere() }));
    list.append(h("div", { class: "kenar-ayrac", "aria-hidden": "true" }));
    list.append(satir("Liste görünümü", svgIcon("list", 18), { onSec: openListView }));
    openModal(h("div", { class: "dialog", style: { width: "min(380px, 100%)" } }, h("h3", {}, "Klasörler"), list));
  }

  /** Yeni klasör: `ust` verilirse onun içinde açılır; açıldıktan sonra içine girilir. */
  function yeniKlasorSor(ust = null) {
    promptDialog(ust ? `${ust} içinde yeni klasör` : "Yeni Klasör", "Klasör adı", "", (name) => {
      if (!klasorEkle(name, ust)) { toast("Bu adda bir klasör zaten var."); return; }
      currentFolder = name;
      currentIndex = 0;
      render();
    });
  }

  /**
   * Klasör ağacından hedef seçme penceresi (klasörü ya da defteri taşımak için).
   * `haric`: seçilemeyen klasörler (taşınan klasörün kendisi ve altı), `simdiki`: şu anki yer (✓).
   */
  function klasorSecici(baslik, { haric = () => false, simdiki = null, yeni = null } = {}, onSec) {
    const list = h("div", { class: "folder-sheet klasor-secici" });
    const satir = (title, ad, derinlik, kapali) => {
      const el = h("div", { class: "folder-item" + (ad === simdiki ? " active" : "") + (kapali ? " kapali" : ""), role: "button", tabindex: "0", "aria-disabled": kapali ? "true" : null,
        style: derinlik ? { paddingLeft: `${12 + derinlik * 22}px` } : null },
        svgIcon(ad ? "folder" : "books", 18), h("span", { class: "ad" }, title), ad === simdiki ? h("span", { class: "count" }, "✓") : null);
      if (!kapali) pressable(el, { onTap: () => { closeModal(); if (ad !== simdiki) onSec(ad); } });
      return el;
    };
    list.append(satir("Defterler (en üst)", null, 0, false));
    for (const { ad, derinlik } of klasorAgaci()) list.append(satir(ad, ad, derinlik + 1, haric(ad)));
    if (yeni) list.append(h("div", { class: "folder-item add", role: "button", tabindex: "0", onTap: () => { closeModal(); yeni(); } }, svgIcon("plus", 18), "Yeni Klasör…"));
    openModal(h("div", { class: "dialog", style: { width: "min(400px, 100%)" } }, h("h3", {}, baslik), list,
      h("div", { class: "dialog-buttons" }, h("button", { class: "btn", type: "button", onTap: closeModal }, "Vazgeç"))));
  }

  function folderMenu(name) {
    actionSheet(name, [
      { title: "Klasörü Aç", onSelect: () => { currentFolder = name; currentIndex = 0; render(); } },
      { title: "İçinde Yeni Klasör", onSelect: () => yeniKlasorSor(name) },
      { title: "Taşı…", onSelect: () => klasorSecici(`“${name}” nereye taşınsın?`, { haric: (ad) => altindaMi(name, ad), simdiki: ustKlasor(name) }, (hedef) => {
        if (!klasorTasi(name, hedef)) { toast("Klasör kendi içine taşınamaz."); return; }
        toast(hedef ? `“${name}” → ${hedef}` : `“${name}” en üste taşındı`);
      }) },
      { title: "Görünüm", onSelect: () => openFolderStyle(name) },
      { title: "Yeniden Adlandır", onSelect: () => promptDialog("Klasörü Yeniden Adlandır", "Klasör adı", name, (newName) => {
        if (newName === name) return;
        if (!klasorAdiniDegistir(name, newName)) { toast("Bu adda bir klasör zaten var."); return; }
        if (currentFolder === name) currentFolder = newName;
        render();
      }) },
      { title: "Klasörü Sil (içindekiler kalır)", destructive: true, onSelect: () => {
        const ust = klasorSil(name);
        // İçindeyken silindiyse bir üst klasöre dönülür; içindeki defter ve klasörler de oraya çıktı.
        if (currentFolder && altindaMi(name, currentFolder)) currentFolder = ust;
        if (currentFolder && !store.settings.folders.includes(currentFolder)) currentFolder = ust;
        toast(ust ? `İçindekiler “${ust}” klasörüne çıkarıldı` : "Klasör silindi, içindekiler en üstte");
        render();
      } }
    ]);
  }

  /** Klasörün rengi ve malzemesi. Seçim anında uygulanıyor. */
  function openFolderStyle(name) {
    let secili = { ...folderStyle(name) };
    const onizleme = h("div", { class: "klasor-onizleme" });
    const renkler = h("div", { class: "klasor-renkler" });
    const malzemeler = h("div", { class: "klasor-malzemeler" });
    const icerik = klasorIcerigi(name);
    const sayi = icerik.defter + icerik.klasor;
    const tazele = () => {
      onizleme.replaceChildren(folderElement(secili, { count: sayi, kapaklar: klasorKapaklari(name) }));
      renkler.querySelectorAll(".klasor-renk").forEach((el) => el.classList.toggle("secili", el.dataset.renk === secili.color));
      malzemeler.querySelectorAll(".klasor-malzeme").forEach((el) => {
        el.classList.toggle("secili", !secili.imageAsset && el.dataset.malzeme === secili.material);
      });
      malzemeler.querySelector(".klasor-malzeme.gorsel")?.classList.toggle("secili", !!secili.imageAsset);
    };
    for (const renk of FOLDER_COLORS) {
      const nokta = h("button", { class: "klasor-renk", type: "button", "aria-label": renk, dataset: { renk }, style: { background: renk },
        onTap: () => { secili = { ...secili, color: renk }; setFolderStyle(name, secili); tazele(); render(); } });
      renkler.append(nokta);
    }
    for (const m of FOLDER_MATERIALS) {
      malzemeler.append(h("button", { class: "klasor-malzeme", type: "button", dataset: { malzeme: m.id },
        onTap: () => { secili = { color: secili.color, material: m.id }; setFolderStyle(name, secili); tazele(); render(); } }, m.name));
    }
    // Kendi görseli: kapağı tamamen kaplıyor; kaldırınca deriye dönüyor.
    malzemeler.append(h("button", { class: "klasor-malzeme gorsel", type: "button", onTap: async () => {
      const file = await pickFile("file-image");
      if (!file) return;
      try {
        const { blob } = await shrinkImage(file, 1200);
        const asset = await store.importAsset(blob, file.name);
        secili = { ...secili, imageAsset: asset };
        delete secili.imageFit;
        setFolderStyle(name, secili);
        tazele();
        render();
        klasorKonumla();
      } catch (error) { toast("Görsel eklenemedi: " + error.message); }
    } }, svgIcon("photo", 16), "Görsel"));
    // Klasör görselinin yeri: kapaktaki gibi kaydırıp yakınlaştırma.
    const klasorKonumla = async () => {
      if (!secili.imageAsset) return;
      const url = await store.assetURL(secili.imageAsset);
      if (!url) return;
      openImageFit({
        url, oran: 4 / 3, fit: secili.imageFit, baslik: name + " — Görseli Konumla",
        onSave: (fit) => { secili = { ...secili, imageFit: fit }; setFolderStyle(name, secili); render(); }
      });
    };
    if (secili.imageAsset) {
      malzemeler.append(h("button", { class: "klasor-malzeme", type: "button", onTap: klasorKonumla }, "Konumla"));
    }
    if (secili.imageAsset) {
      malzemeler.append(h("button", { class: "klasor-malzeme", type: "button", onTap: () => {
        secili = { color: secili.color, material: secili.material };
        setFolderStyle(name, secili);
        tazele();
        render();
      } }, "Görseli kaldır"));
    }
    tazele();
    openModal(h("div", { class: "dialog", style: { width: "min(420px, 100%)" } },
      h("h3", {}, name + " — Görünüm"), onizleme, malzemeler, renkler,
      h("div", { class: "dialog-actions" }, h("button", { class: "btn primary", type: "button", onTap: closeModal }, "Tamam"))));
  }

  function moveToFolderMenu(notebook) {
    const simdiki = notebook.folder && store.settings.folders.includes(notebook.folder) ? notebook.folder : null;
    klasorSecici("Klasöre Taşı", {
      simdiki,
      // Yeni klasör, açık klasörün içinde açılır.
      yeni: () => promptDialog(currentFolder ? `${currentFolder} içinde yeni klasör` : "Yeni Klasör", "Klasör adı", "", (name) => {
        if (!store.settings.folders.includes(name)) klasorEkle(name, currentFolder);
        store.mutate(notebook.id, (n) => { n.folder = name; });
      })
    }, (ad) => store.mutate(notebook.id, (n) => { n.folder = ad; }));
  }

  function openListView() {
    const list = h("div", { class: "list" });
    for (const notebook of visible()) {
      const row = h("div", { class: "list-row", role: "button", tabindex: "0" },
        coverElement(notebook.cover),
        h("div", { class: "row-text" },
          h("div", { class: "row-title" }, h("span", {}, notebook.title), notebook.isFavourite && h("span", { style: { color: "#e8a020" } }, svgIcon("star", 14))),
          h("div", { class: "row-sub" }, `${notebook.pages.length} sayfa · ${new Date(notebook.updatedAt).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" })}`)),
        svgIcon("forward", 18));
      pressable(row, { onTap: () => { closeModal(); navigate(`#/n/${notebook.id}`); }, onLong: () => { closeModal(); notebookMenu(notebook); } });
      list.append(row);
    }
    openModal(h("div", { class: "dialog", style: { width: "min(560px, 100%)" } }, h("h3", {}, rafBaslikYazisi()), list));
  }

  // ---------- defter işlemleri ----------

  async function openNotebook(notebook, cover) {
    // Kilitli defter: kod kapak animasyonundan önce sorulur (yönlendirme de sorar; burada açılınca sormaz).
    if (!kilitAcikMi(notebook) && !(await kilitAc(notebook))) return;
    // Kapak burada acilmiyor: defter one dogru gelip editore devrediliyor,
    // kapagi orada aciliyor. Ikisi de acsaydi kapak iki kez acilmis olurdu.
    cover.classList.add("opening");
    markCoverOpening(notebook.id);
    setTimeout(() => navigate(`#/n/${notebook.id}`), 260);
  }

  function newMenu(e) {
    const anchor = (e && e.currentTarget) || document.querySelector(".paper-actions .accent-fill");
    popoverMenu(anchor, [
      { title: "Hızlı Not", icon: "edit", onSelect: () => hizliNot() },
      { title: "Yeni Defter", icon: "page", onSelect: createNotebook },
      { title: "PDF'ten Defter", icon: "pdf", onSelect: createFromPDF },
      { title: "Dosyadan İçe Aktar", icon: "download", onSelect: () => iceAktarPenceresi({ klasor: currentFolder, ac: (id) => navigate(`#/n/${id}`) }) },
      { title: currentFolder ? "Yeni Alt Klasör" : "Yeni Klasör", icon: "folder", onSelect: () => yeniKlasorSor(currentFolder) }
    ]);
  }

  async function createFromPDF() {
    const file = await pickFile("file-pdf");
    if (!file) return;
    toast("PDF açılıyor…");
    try {
      const asset = await store.importAsset(file, file.name);
      const sizes = await pdfPageSizes(asset);
      if (!sizes.length) { toast("PDF açılamadı ya da boş."); await store.removeAsset(asset); return; }
      const id = store.createNotebook();
      store.mutate(id, (n) => {
        n.title = (file.name || "PDF").replace(/\.[^.]+$/, "") || n.title;
        n.pages = [];
        if (currentFolder) n.folder = currentFolder;
      }, true);
      store.addPDFPages(id, 0, asset, sizes);
      toast(`${sizes.length} sayfalık PDF defteri oluşturuldu`);
      navigate(`#/n/${id}`);
    } catch (error) {
      toast("PDF eklenemedi: " + error.message);
    }
  }

  function createNotebook() {
    const id = store.createNotebook();
    if (currentFolder) store.mutate(id, (n) => { n.folder = currentFolder; }, true);
    promptDialog("Defter adı", "Örn. Seyahat günlüğü", `Defter ${store.notebooks.length}`, (title) => {
      store.mutate(id, (n) => { n.title = title; }, true);
      navigate(`#/n/${id}`);
    });
  }

  function notebookMenu(notebook) {
    actionSheet(notebook.title, [
      { title: "Aç", onSelect: () => navigate(`#/n/${notebook.id}`) },
      { title: "Yeniden Adlandır", onSelect: () => promptDialog("Defteri Yeniden Adlandır", "Defter adı", notebook.title, (title) => store.mutate(notebook.id, (n) => { n.title = title; })) },
      { title: "Kapağı Değiştir", onSelect: () => coverPicker(notebook) },
      { title: "Arka Kapağı Değiştir", onSelect: () => coverPicker(notebook, "backCover") },
      notebook.cover && notebook.cover.imageAsset && { title: "Kapağı Konumla", onSelect: () => openCoverFit(notebook.id, "cover") },
      notebook.backCover && notebook.backCover.imageAsset && { title: "Arka Kapağı Konumla", onSelect: () => openCoverFit(notebook.id, "backCover") },
      { title: "Klasöre Taşı", onSelect: () => moveToFolderMenu(notebook) },
      // Kilitliyse önce kod: eski sürümler kilitsiz içeriği gösterebilir.
      { title: "Sürüm Geçmişi", onSelect: async () => { if (await kodIste(notebook, "Eski sürümleri görmek için kodu gir.")) surumPenceresi(notebook); } },
      { title: (notebook.etiketler || []).length ? `Etiketler (${notebook.etiketler.length})` : "Etiket Ekle", onSelect: () => etiketPenceresi(notebook) },
      { title: notebook.isFavourite ? "Favoriden Çıkar" : "Favorilere Ekle", onSelect: () => store.mutate(notebook.id, (n) => { n.isFavourite = !n.isFavourite; }) },
      ...(kilitli(notebook)
        ? [kilitAcikMi(notebook) ? { title: "Şimdi Kilitle", onSelect: () => { simdiKilitle(notebook.id); toast("Defter kilitlendi"); render(); } } : null,
          { title: "Kilidi Kaldır", onSelect: () => kilitKaldir(notebook.id) }]
        : [{ title: "Kilitle…", onSelect: () => kilitKur(notebook.id) }]),
      { title: "Çöpe At", destructive: true, onSelect: () => copeAt(notebook, false) }
    ]);
  }

  /** Çöpe atma: kilitli defterde önce kod (kodsuz atılıp oradan kalıcı silinebiliyordu). */
  async function copeAt(notebook, onayla = true) {
    if (!(await kodIste(notebook, "Çöpe atmak için kodu gir."))) return;
    const at = () => { store.mutate(notebook.id, (n) => { n.isTrashed = true; }); toast("Çöp kutusuna taşındı"); };
    if (onayla) confirmDialog("Defter çöpe atılsın mı?", `"${notebook.title}" çöp kutusuna taşınır; oradan geri alınabilir.`, "Çöpe At", at);
    else at();
  }

  /** Sürüm geçmişi: kopyalar listesi; kopya olarak aç ya da o hâline dön. */
  async function surumPenceresi(notebook) {
    const liste = await surumler(notebook.id).catch(() => []);
    const zaman = (ms) => {
      const t = new Date(ms), bugun = new Date();
      const saat = t.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
      const fark = Math.round((new Date(bugun.toDateString()) - new Date(t.toDateString())) / 86400000);
      return fark === 0 ? `Bugün ${saat}` : fark === 1 ? `Dün ${saat}` : `${t.toLocaleDateString("tr-TR", { day: "numeric", month: "long" })} ${saat}`;
    };
    const kisa = (ms) => new Date(ms).toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    const satirlar = liste.length ? liste.map((s) => h("div", { class: "surum-satir" },
      h("div", { class: "surum-bilgi" }, h("b", {}, zaman(s.zaman)), h("span", {}, `${s.sayfa} sayfa${s.neden === "geri dönmeden önce" ? " · geri dönmeden önceki hâl" : ""}`)),
      h("button", { class: "btn small", type: "button", onTap: async () => {
        const veri = await surumVerisi(s.id);
        if (!veri) { toast("Bu kopya okunamadı"); return; }
        const id = store.surumdenKopya(veri, kisa(s.zaman), notebook.kilit || null);
        closeModal();
        toast("Kopya olarak açıldı");
        navigate(`#/n/${id}`);
      } }, "Kopya olarak aç"),
      h("button", { class: "btn small primary", type: "button", onTap: () => confirmDialog("Bu hâline dönülsün mü?", `Defter ${zaman(s.zaman)} hâline döner. Şimdiki hâlin de bir kopyası alınır; istersen geri gelebilirsin.`, "Bu Hâline Dön", async () => {
        const veri = await surumVerisi(s.id);
        if (!veri) { toast("Bu kopya okunamadı"); return; }
        await store.surumeDon(notebook.id, veri);
        closeModal();
        toast("Defter eski hâline döndü");
        render();
      }) }, "Bu hâline dön")))
      : [h("p", { class: "surum-bos" }, "Henüz kopya yok. Defterde çalıştıkça her 20 dakikada bir kopya alınır; son 20 kopya saklanır.")];
    openModal(h("div", { class: "dialog surum-pencere" },
      h("h3", {}, "Sürüm Geçmişi"),
      h("p", {}, `${notebook.title}: kopyalar bu iPad'de duruyor. Uygulama silinirse onlar da gider; tam güvence için ara ara Yedekle.`),
      h("div", { class: "surum-liste" }, ...satirlar),
      h("div", { class: "dialog-buttons" }, h("button", { class: "btn", type: "button", onTap: closeModal }, "Kapat"))));
  }

  /** Yedek hatırlatması: bir haftadır yedek yoksa ana sayfanın üstünde küçük bir kart. */
  function yedekKarti() {
    const s = store.settings;
    const simdi = Date.now();
    if (simdi < (s.yedekErtele || 0)) return null;
    const gun = s.sonYedek ? Math.floor((simdi - s.sonYedek) / 86400000) : null;
    if (gun !== null && gun < 7) return null;
    const icerikVar = store.activeNotebooks.some((n) => n.pages.some((p) => (p.strokes && p.strokes.length) || (p.objects && p.objects.length)));
    if (!icerikVar) return null;
    return h("div", { class: "yedek-serit", role: "status" },
      svgIcon("export", 16),
      h("span", { class: "yedek-metin" }, gun === null ? "Henüz yedek yok" : `Son yedek ${gun} gün önce`),
      h("button", { class: "yedek-dugme", type: "button", onTap: () => import("./backup.js").then((m) => m.exportBackup()).then(() => render()) }, "Yedekle"),
      h("button", { class: "serit-kapat", type: "button", "aria-label": "3 gün gösterme", onTap: () => { store.setSetting("yedekErtele", simdi + 3 * 86400000); render(); } }, svgIcon("close", 14)));
  }

  /** Etiketler: var olanlara dokunarak tak/çıkar, yenisini yazarak ekle. */
  function etiketPenceresi(notebook) {
    const secili = new Set(notebook.etiketler || []);
    const hepsi = [...new Set([...tumEtiketler(), ...secili])];
    const cipler = h("div", { class: "etiket-cipler" });
    const ciz = () => cipler.replaceChildren(...(hepsi.length ? hepsi.map((e) => h("button", { type: "button", class: "etiket-cip" + (secili.has(e) ? " secili" : ""),
      "aria-pressed": String(secili.has(e)), onTap: () => { if (secili.has(e)) secili.delete(e); else secili.add(e); ciz(); } }, "#" + e))
      : [h("span", { class: "etiket-bos" }, "Henüz etiket yok. Aşağıya yazıp ekle: biyoloji, ödev, günlük…")]));
    const giris = h("input", { type: "text", class: "text-input", placeholder: "Yeni etiket", maxlength: "24", enterkeyhint: "done", "aria-label": "Yeni etiket" });
    const ekle = () => {
      const e = giris.value.trim().replace(/^#+/, "").replace(/\s+/g, " ").toLocaleLowerCase("tr");
      if (!e) return;
      if (!hepsi.includes(e)) hepsi.unshift(e);
      secili.add(e);
      giris.value = "";
      ciz();
    };
    giris.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); ekle(); } });
    ciz();
    openModal(h("div", { class: "dialog", style: { width: "min(440px, 100%)" } },
      h("h3", {}, "Etiketler"),
      h("p", {}, "Etiketli defterler ana sayfada etikete dokununca, klasörlerden bağımsız olarak bir arada görünür."),
      cipler,
      h("div", { class: "etiket-ekle" }, giris, h("button", { class: "btn", type: "button", onTap: ekle }, "Ekle")),
      h("div", { class: "dialog-buttons" },
        h("button", { class: "btn", type: "button", onTap: closeModal }, "Vazgeç"),
        h("button", { class: "btn primary", type: "button", onTap: () => {
          if (giris.value.trim()) ekle();
          store.mutate(notebook.id, (n) => { n.etiketler = [...secili]; });
          if (etiketSuzgec && !secili.has(etiketSuzgec) && !tumEtiketler().includes(etiketSuzgec)) etiketSuzgec = null;
          closeModal();
          render();
        } }, "Kaydet"))));
    setTimeout(() => giris.focus(), 60);
  }

  function trashMenu(notebook) {
    actionSheet(notebook.title, [
      { title: "Geri Al", onSelect: () => store.mutate(notebook.id, (n) => { n.isTrashed = false; }) },
      { title: "Kalıcı Olarak Sil", destructive: true, onSelect: async () => {
        if (!(await kodIste(notebook, "Kalıcı olarak silmek için kodu gir."))) return;
        confirmDialog("Bu defter kalıcı olarak silinsin mi?", "Bu işlem geri alınamaz. Saklamak istiyorsan önce yedek al.", "Kalıcı Olarak Sil", () => store.permanentlyDelete(notebook.id));
      } }
    ]);
  }

  /**
   * Kapak seçici. `hedef` = "cover" (ön) ya da "backCover" (defterin sonundaki
   * arka kapak). Arka kapak seçilmemişse ön kapağın aynısı kullanılıyor.
   */
  function coverPicker(notebook, hedef = "cover") {
    const arka = hedef === "backCover";
    const options = [...COVER_PRESETS, ...store.settings.customCovers.map((asset) => ({ pattern: "plain", color: "#DDDDDD", imageAsset: asset }))];
    const grid = h("div", { class: "hscroll", style: { flexWrap: "wrap", gap: "18px" } });
    if (arka) {
      grid.append(h("div", { class: "mini-cover ayni" + (notebook.backCover ? "" : " selected"), role: "button", tabindex: "0", "aria-label": "Ön kapakla aynı",
        onTap: () => { store.mutate(notebook.id, (n) => { n.backCover = null; }); closeModal(); } }, coverElement(notebook.cover), h("span", {}, "Ön kapakla aynı")));
    }
    for (const option of options) {
      const cell = h("div", { class: "mini-cover" + (sameCover(option, notebook[hedef]) ? " selected" : ""), role: "button", tabindex: "0",
        "aria-label": option.imageAsset ? "Kendi kapağım" : COVER_TITLES[option.pattern],
        onTap: () => {
          store.mutate(notebook.id, (n) => { n[hedef] = { ...option }; });
          closeModal();
          if (option.imageAsset) setTimeout(() => openCoverFit(notebook.id, hedef), 250);
        } }, coverElement(option));
      grid.append(cell);
    }
    grid.append(h("div", { class: "mini-cover", role: "button", tabindex: "0", "aria-label": "Kendi kapağını ekle",
      style: { display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: "8px", border: "1.5px dashed rgba(93,88,214,0.6)", color: "var(--accent)", fontSize: "14px", fontWeight: "600" },
      onTap: async () => {
        const file = await pickFile("file-image");
        if (!file) return;
        try {
          const { blob } = await shrinkImage(file, 1200);
          const asset = await store.importAsset(blob, file.name);
          store.setSetting("customCovers", [...store.settings.customCovers, asset]);
          store.mutate(notebook.id, (n) => { n[hedef] = { pattern: "plain", color: "#DDDDDD", imageAsset: asset }; });
          closeModal();
          // Yeni görsel hemen konumlansın: ortası her zaman doğru yer değil.
          setTimeout(() => openCoverFit(notebook.id, hedef), 250);
        } catch (error) { toast("Kapak eklenemedi: " + error.message); }
      } }, svgIcon("plus", 26), "Kendi kapağım"));
    openModal(h("div", { class: "dialog", style: { width: "min(760px, 100%)" } },
      h("h3", {}, arka ? "Arka Kapak" : "Kapak"),
      h("p", {}, arka ? "Defterin sonunda duran kapak. Bir desen seç ya da kendi görselini ekle." : "Bir desen seç ya da Fotoğraflar'dan kendi kapağını ekle."),
      grid,
      h("div", { class: "dialog-buttons" }, h("button", { class: "btn", type: "button", onTap: closeModal }, "Kapat"))
    ));
  }

  const onChange = () => { if (!topluIslem) render(); };
  store.addEventListener("change", onChange);
  store.addEventListener("settings", onChange);
  render();
  // Ana ekran kısayolu "Hızlı Not" (manifest shortcuts → #/hizli-not).
  if (adresGorunumu === "hizli-not") hizliNot({ yerine: true });

  return {
    destroy() {
      kapandi = true;
      clearTimeout(aramaZamani);
      clearTimeout(yelpazeZamani);
      if (rafGozlemci) rafGozlemci.disconnect();
      document.removeEventListener("touchmove", kaydirmayiDurdur);
      if (surukleme) { surukleme.hayalet.remove(); surukleme = null; document.body.classList.remove("raf-surukleniyor"); }
      store.removeEventListener("change", onChange);
      store.removeEventListener("settings", onChange);
    }
  };
}

export { importBackup };

/** Kapağın önüne defterin ilk sayfasının gerçek önizlemesi (arka plan + mürekkep) yerleştirilir. */
function coverPreview(cover, notebook) {
  const page = notebook.pages && notebook.pages[0];
  const front = cover.querySelector(".cover-front");
  if (!page || !front) return;
  const preview = h("div", { class: "cover-preview" });
  const bg = h("div", { class: "page-bg" });
  renderBackground(bg, page, { thumbnail: true });
  const ink = h("img", { class: "ink", alt: "", draggable: "false" });
  if (page.strokes.length) ink.src = renderStrokesToDataURL(page, 360);
  preview.append(bg, ink);
  const sheen = front.querySelector(".cover-sheen");
  if (sheen) front.insertBefore(preview, sheen); else front.append(preview);
}
