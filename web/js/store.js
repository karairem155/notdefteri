// Uygulama durumu ve kalıcılık. Veri modeli Swift sürümüyle aynı fikirde:
// her sayfa kendi şablonunu, boyutunu, çizimini, nesnelerini ve örtülerini taşır.
import { db } from "./db.js";
import { surumAl, surumVarliklari, surumleriSil } from "./surum.js";
import { cizgiAyari, sayfaKopyasi, baglantilariYonlendir, kenarUygula, kenarUygulanabilir, kenarAyni, kartVerisiniTasi, silinenSayfaBaglariniTemizle } from "./sayfaislem.js";
import { planlayiciSayfalari } from "./planlayici.js";

export const A4 = { w: 595, h: 842 };

/**
 * Sayfa boyutları — 72 dpi noktası (A4 = 595 × 842, yazdırma ölçüsüyle aynı).
 *
 * Anahtarlar kalıcı: ayarlarda saklanan değer bunlardan biri, o yüzden eski
 * dört anahtar (a4, letter, square, ipad) aynı kaldı. `note` seçim listesinde
 * gösteriliyor — "A5" tek başına kaç santim olduğunu söylemiyor.
 */
export const PAGE_SIZES = {
  a4: { title: "A4", w: 595, h: 842, note: "210 × 297 mm" },
  a5: { title: "A5", w: 420, h: 595, note: "148 × 210 mm · küçük defter" },
  a6: { title: "A6", w: 298, h: 420, note: "105 × 148 mm · cep" },
  b5: { title: "B5", w: 499, h: 709, note: "176 × 250 mm" },
  a3: { title: "A3", w: 842, h: 1191, note: "297 × 420 mm · büyük" },
  letter: { title: "Letter", w: 612, h: 792, note: "8,5 × 11 in" },
  legal: { title: "Legal", w: 612, h: 1008, note: "8,5 × 14 in" },
  square: { title: "Kare", w: 700, h: 700, note: "1:1" },
  ipad: { title: "iPad ekranı", w: 768, h: 1024, note: "3:4" },
  a4yatay: { title: "A4 yatay", w: 842, h: 595, note: "297 × 210 mm", landscape: true },
  a5yatay: { title: "A5 yatay", w: 595, h: 420, note: "210 × 148 mm", landscape: true },
  letteryatay: { title: "Letter yatay", w: 792, h: 612, note: "11 × 8,5 in", landscape: true },
  ipadyatay: { title: "iPad yatay", w: 1024, h: 768, note: "4:3", landscape: true },
  genis: { title: "Geniş", w: 960, h: 540, note: "16:9 · sunum", landscape: true }
};

/** Ölçüye en yakın boyut anahtarı — sayfa eklerken mevcut sayfayla aynı boyut seçili gelsin diye. */
/** Nesne/örtü dikdörtgenini ölçekler (sayfa boyutu değişince). */
function scaleRect(item, k, dx, dy) {
  if (!item || !item.rect) return;
  item.rect = {
    x: item.rect.x * k + dx,
    y: item.rect.y * k + dy,
    w: item.rect.w * k,
    h: item.rect.h * k
  };
}

export function pageSizeKey(size) {
  if (!size) return null;
  for (const [key, value] of Object.entries(PAGE_SIZES)) {
    if (Math.abs(value.w - size.w) < 2 && Math.abs(value.h - size.h) < 2) return key;
  }
  return null;
}

export const PAPER_STYLES = {
  blank: "Boş",
  ruled: "Çizgili",
  grid: "Kareli",
  dotted: "Noktalı",
  // 2 Ara: hazır şablon kitaplığı (çizimleri paper.js sablonParcalari)
  narrow: "Dar çizgili",
  primary: "İlkokul",
  cornell: "Cornell",
  todo: "Yapılacaklar",
  weekly: "Haftalık plan",
  monthly: "Aylık takvim",
  habit: "Alışkanlık",
  mm: "Milimetrik",
  iso: "İzometrik",
  music: "Nota",
  // 2 Ara (P5): yeni şablonlar, aynı dilde (paper.js sablonParcalari)
  kanban: "Kanban",
  gunluk: "Günlük plan",
  toplanti: "Toplantı notu",
  storyboard: "Storyboard",
  harcama: "Harcama tablosu"
};

export const TOOLS = {
  pen: { title: "Kalem" },
  pencil: { title: "Kurşun Kalem" },
  highlighter: { title: "Fosforlu" },
  fineliner: { title: "Fineliner" },
  dolma: { title: "Dolma Kalem" },
  kaligrafi: { title: "Kaligrafi Kalemi" },
  firca: { title: "Fırça Kalem" },
  sulu: { title: "Sulu Boya" },
  yagli: { title: "Yağlı Boya" },
  sim: { title: "Sim Kalem" },
  desen: { title: "Desen Kalemi" },
  shape: { title: "Şekil" },
  eraser: { title: "Silgi" },
  lasso: { title: "Kement" },
  frosted: { title: "Buzlu Kalem" },
  lazer: { title: "Lazer İşaretçi" }
};

/**
 * Sayfa sekmeleri: kitaplara yapıştırılan renkli işaret bayrakları.
 * Her defterin kendi türleri olabilir (nb.sekmeTurleri); yoksa bunlar.
 * Renkler fotoğraftaki yarı saydam bayraklardan.
 */
export const SEKME_TURLERI = [
  // Adsız gelir: kullanıcı isterse adlandırır (eskiden "Önemli", "Komik"… hazır geliyordu).
  { renk: "#F2649A", ad: "" },
  { renk: "#F6B73C", ad: "" },
  { renk: "#7FC4F0", ad: "" },
  { renk: "#2F6FD6", ad: "" },
  { renk: "#7DC59A", ad: "" },
  { renk: "#6F6FB8", ad: "" }
];

export const COVER_PRESETS = [
  { pattern: "plain", color: "#172A45" },   // marka: mürekkep (yeni defterlerin varsayılanı)
  { pattern: "plain", color: "#EFE3E1" },   // marka: pudra
  { pattern: "plain", color: "#F6A9C6" },
  { pattern: "plain", color: "#A9C7F5" },
  { pattern: "plain", color: "#C9B8F0" },
  { pattern: "plain", color: "#B7E3CF" },
  { pattern: "hearts", color: "#F7C6D3" },
  { pattern: "gingham", color: "#F5DE8C" },
  { pattern: "grid", color: "#CFC6F2" },
  { pattern: "stars", color: "#B9E5CB" },
  { pattern: "lines", color: "#E9CFA0" },
  { pattern: "grid", color: "#BFD8F4" },
  { pattern: "dots", color: "#F3BFA9" }
];

export const COVER_TITLES = {
  hearts: "Kalpli", gingham: "Pötikare", grid: "Kareli", stars: "Yıldızlı", lines: "Çizgili", dots: "Puantiyeli", plain: "Düz"
};

const STARTER_PENS = [
  { id: "pen-1", tool: "pen", color: "#1C1C1E", width: 3, name: "Kalem" },
  { id: "pen-2", tool: "pen", color: "#C8352B", width: 5, name: "Kırmızı" },
  { id: "pen-3", tool: "highlighter", color: "#E0A81E", width: 14, name: "Fosforlu" },
  { id: "pen-4", tool: "pencil", color: "#3E6BB8", width: 4, name: "Kurşun" }
];

const STARTER_PALETTE = ["#1C1C1E", "#FFFFFF", "#E8862A", "#6BAF4A", "#A3B85C", "#3B7DD8", "#2BB5B5", "#C8352B", "#E0A81E", "#9B5BD8", "#E07AA8"];

const DEFAULT_SETTINGS = {
  pens: STARTER_PENS,
  defaultPenId: "pen-1",
  palette: STARTER_PALETTE,
  defaultCover: COVER_PRESETS[0],
  customCovers: [],          // asset kimlikleri
  templates: [],             // { id, name, asset }
  pageSize: "a4",
  olcuBirimi: "mm",          // özel sayfa ölçüsü ve kenar boşluğu penceresinde: "mm" | "cm"
  newPageTemplate: null,    // null = son kullanılan; "builtin:ruled" | "custom:<id>"
  lastUsedTemplate: "builtin:ruled",
  pencilOnly: true,
  pressureWidth: false,      // Apple Pencil basıncı kalınlığa yansısın mı
  fingerAction: "navigate",  // parmak: "navigate" sayfa çevirir/kaydırır, "draw" çizer, "erase" siler
  eraser: { mode: "stroke", size: 12, onlyHighlighter: false, pressureSize: false },
  recentColors: [],          // son kullanılan renkler (Renk Seçici'de gösterilir)
  renkPaleti: "favori",      // Renk Seçici'de ve kalem panelinde gösterilen palet: "favori" | "sik" | hazır palet | "ozel:<id>"
  ozelPaletler: [],          // kullanıcının kaydettiği paletler: [{ id, ad, renkler: ["#RRGGBB", …] }]
  renkSayaclari: {},         // renk -> kaç çizgide kullanıldı ("Sık Kullanılan" palet bundan)
  fosforluDuz: false,        // fosforlu baştan sona tek düz çizgi (temiz dikdörtgen vurgu)
  recentStickers: [],        // sık kullanılan çıkartmalar (emoji)
  myStickers: [],            // kullanıcının yaptığı çıkartmalar: { asset, w, h }
  recentMedia: [],           // son eklenen fotoğraflar/dosyalar: { asset, name, kind }
  favDock: { side: "bottom", pos: 0.5 },   // favoriler çubuğunun yeri: bottom | left | right | top
  rulerAngle: true,          // cetvelde açı rozeti
  rulerSnap: true,           // cetvele ve 15° açılara yapışma
  otoCeviri: true,           // PDF metni seçilince / fosforluyla çizilince yanında çeviri açılsın
  ozelFircalar: [],          // içe aktarılan desen fırçaları: [{ asset, ad }]
  kapakGorunumu: "cam",      // "cam": buzlu cam kapak (ilk sayfa altta), "duz": eski düz kapak
  klasorCamGecis: false,     // eski kroko klasörler bir kez buzlu cama çevrildi mi
  klasorCamGecis2: false,    // 2 Ara: kalan bütün klasörler (kendi görseli olmayan) bir kez buzlu cama
  karalamaSilme: true,       // yazının üstünü karalayınca silinsin
  daireSecim: true,          // kalemle halka çizip kaldırınca içindekileri seçmek için "Seç" önerilsin
  kursunEgim: true,          // Apple Pencil yatırılınca kurşun kalem geniş ve açık gölgelesin
  lazer: { kip: "iz", renk: "#FF3B30" },   // lazer işaretçi: "iz" (solan çizgi) ya da "nokta"
  pdfHizala: true,           // PDF'te fosforlu ve kalem metin satırına hizalansın
  fosforluAralik: [3, 18],   // PDF satırına hizalanan fosforlunun en ince / en kalın hâli
  sonYedek: 0,               // son yedeğin zamanı (ana sayfadaki hatırlatma için)
  yedekErtele: 0,            // "Sonra" denince hatırlatma bu zamana kadar susar
  flipSound: true,           // sayfa çevirme sesi   // "stroke" dokunulan çizgiyi bütünüyle, "pixel" yalnız dokunulan parçayı siler
  shapeRecognition: true,
  shapeHoldMs: 600,          // basılı tutunca şekle dönüşme süresi (0 = kapalı)
  smoothing: 2,              // çizgi yumuşatma: 0 kapalı, 1 az, 2 orta, 3 çok    // çizgiyi bitirmeden sabit tutunca şekle dönüşsün
  spreadMode: false,
  surekliKaydirma: false,    // dikey sürekli kaydırma: sayfalar alt alta (açıkken Tek/Çift seçimi spreadMode'da saklı kalır)
  dortSayfa: false,          // dört sayfa (2×2) görünümü (P2, 3.3); açıkken Tek/Çift seçimi spreadMode'da saklı kalır
  cetvelBirim: "cm",         // cetvel ölçeği ve uzunluk ölçümü: "cm" | "inc" (P2, 2.10)
  nesneHizala: true,         // nesne sürüklerken hizalama kılavuzları, eşit aralık, ızgaraya yapışma (P2, 2.3)
  imzalar: [],               // kayıtlı imzalar, vektör: [{ w, h, cizgiler: [{ width, color, points }] }] (P2, 4.9; imza.js)
  libraryShelf: true,
  folders: [],               // klasör adları; defter.folder bu adlardan birini tutar
  folderStyles: {},          // klasör adı -> { color, material }: raftaki deri klasörün görünümü
  folderParents: {},         // iç içe klasör: klasör adı -> üst klasörün adı (kaydı olmayan kökte)
  akilliKlasorler: [],       // akıllı klasörler: [{ id, ad, kural: { etiketler, etiketKipi, tarih, tarihAlani, favori } }] (kutuphane-kurallari.js)
  kutuphaneSirasi: "duzenleme",   // kütüphane sırası: "duzenleme" | "olusturma" | "ad" (favoriler her sırada önde)
  // Aşağıdakiler kodda kullanılıyordu ama bu listede olmadığı için load() onları okumuyordu (her açılışta varsayılana dönüyordu).
  ipuclari: null,            // ipucu.js: { gorulen: { id: true }, kapali }
  kementSuzgec: null,        // kement türe göre süzgeci: { murekkep, fosforlu, sekil, nesne } (yoksa hepsi seçili)
  kaligrafi: null,           // kaligrafi ucu: { aci, kontrast }
  hoverOnizleme: true,       // havadaki Pencil'da uç önizlemesi
  tahminiUc: true,           // düşük gecikme: canlı çizgide tarayıcının tahmini uç noktaları (getPredictedEvents; Safari'de yok)
  paletteSeeded: false,      // alt bar paleti favori kalem renkleriyle bir kez dolduruldu mu
  yazdirmaKagidi: "A4",      // yazdırma kâğıdı
  disaOrtuler: false,        // dışa aktarma/yazdırmada ezber örtüleri de basılsın mı
  // Dışa Aktar > PDF: "goruntu" (sayfa başına resim) | "vektor" (çizgiler yol olarak). Varsayılan görüntü:
  // vektör iPad'de büyük defterle denenmeden varsayılan olmayacak. Ayar anahtar anahtar saklandığı için
  // daha önce "vektor" seçen kullanıcıda seçimi kalır.
  disaPdfTuru: "goruntu",
  gorunum: "acik",           // arayüz: "acik" | "koyu" | "sistem" (prefers-color-scheme)
  koyuSayfa: false,          // koyu görünümde açık kâğıtlar koyu, koyu mürekkep açık gösterilsin (yalnız ekranda)
  benchCollapsed: false,     // alt tezgahın kalem sırası gizli mi
  openModeByUser: false,    // kullanıcı açılış görünümünü kendisi seçti mi
  masa: "beyaz",             // masanın yüzeyi: "marka" (nötr zemin, lacivert çubuklar); seçenekler "gul", "pudra", "gece", "krem", "pembe", "ceviz", "lacivert"
  masaSecildi3: false,
  cubukSecildi: false,       // 19 Kas açık çubuk varsayılanından sonra çubuk rengini kendisi seçti mi
  masaSecildi4: false,       // 19 Kas beyaz varsayılandan sonra masayı kendisi seçti mi
  cubukRengi: "kagit",    // çubuk ve düğme rengi: "lacivert", "kagit", "grafit", "gul" ya da "#rrggbb"
  libraryView: "raf",        // kütüphane: "raf" hepsi bir arada, "karusel" tek tek
  openMode: "page",         // defter açılınca: "page" doğrudan sayfa (kapak tuvalde açılır), "fan" yelpaze ekranı
  frosted: { blur: 6, thickness: 28, revealOnTap: true, desen: "buzlu", bantRengi: "#F4A7C0" },   // desen: "buzlu" | "duz" | "cizgili" | "puantiye" | "kareli"
  defterSekmeleri: true,     // defter ekranında Chrome sekmesi gibi açık defterler şeridi
  sesHizi: 1,                // sesli not oynatma hızı: 0.5, 1, 1.5, 2 (son seçilen hatırlanır)
  sesTranskript: false,      // sesli not kaydında konuşulanları canlı yazıya dök (konuşma tanıma varsa)
  okumaHizi: 1,              // Sesli Oku hızı: 0.75, 1, 1.25, 1.5, 2
  okumaSesi: "",             // Sesli Oku sesi (voiceURI); boşsa cihazın Türkçe sesi
  // P8 (9.2, 11.6): sayfa yorumları ve çıkartma paketleri.
  yorumCozulenler: true,     // çözülen yorumların iğneleri sayfada ve listede görünsün mü
  disaYorumlar: false,       // dışa aktarmada yorumlar (PDF'te not, görselde numaralı iğne)
  cikartmaPaketleri: []      // içe aktarılan paketler: [{ id, ad, tur: "cikartma"|"washi", tarih, gorseller: [{ asset, w, h }] }]
};

export function uid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
}

export function newPage(options = {}) {
  const size = options.size || PAGE_SIZES[DEFAULT_SETTINGS.pageSize];
  return {
    id: uid(),
    paper: options.paper || "ruled",
    templateAsset: options.templateAsset || null,
    pdf: options.pdf || null,          // { asset, index }
    size: { w: size.w, h: size.h },
    strokes: [],
    objects: [],
    covers: []
  };
}

export function newNotebook(title, cover) {
  const now = Date.now();
  return {
    id: uid(),
    title,
    createdAt: now,
    updatedAt: now,
    isFavourite: false,
    isTrashed: false,
    cover: cover || null,
    folder: null,
    pages: [newPage()]
  };
}

class Store extends EventTarget {
  constructor() {
    super();
    this.notebooks = [];
    this.settings = structuredClone(DEFAULT_SETTINGS);
    this.assetURLs = new Map();
    this.saveTimers = new Map();
    this.ready = false;
    // Sayfada olmayan ama bellekte tutulan görseller (ör. Geri Al geçmişindeki silinmiş fotoğraf):
    // her biri görsel kimliklerini veren bir işlev. Temizlik bunları silmez.
    this.varlikKoruyucular = new Set();
  }

  /** Görsel temizliğine ek "kullanılıyor" kaynağı ekler; kaldırma işlevi döner. */
  varlikKoru(fn) {
    this.varlikKoruyucular.add(fn);
    return () => { this.varlikKoruyucular.delete(fn); };
  }

  async load() {
    const [notebooks, settingsRows] = await Promise.all([db.getAll("notebooks"), db.getAll("settings")]);
    this.notebooks = notebooks.map(migrateNotebook).sort((a, b) => b.updatedAt - a.updatedAt);
    for (const row of settingsRows) {
      if (row.key in DEFAULT_SETTINGS) this.settings[row.key] = row.value;
    }
    // Eski varsayılan (mavi kareli) kapak → düz pembe.
    const oldDefault = { pattern: "grid", color: "#BFD8F4" };
    if (this.settings.defaultCover && this.settings.defaultCover.pattern === oldDefault.pattern && this.settings.defaultCover.color === oldDefault.color) this.settings.defaultCover = COVER_PRESETS[0];
    for (const n of this.notebooks) if (n.cover && n.cover.pattern === oldDefault.pattern && n.cover.color === oldDefault.color && !n.cover.imageAsset) n.cover = { ...COVER_PRESETS[0] };
    // Kullanıcı kendisi seçmediyse defter doğrudan sayfaya açılır: kapak
    // orada tuvalde açılıyor ve sayfa parmağı izliyor. Yelpaze ekranı CSS 3B
    // ile çalışıyor; iPad'de 3B düzleştiği için kapak açılışı orada bozuk
    // görünüyordu ve sayfa parmakla sürüklenmiyordu (eşik geçilince zıplıyordu).
    if (!this.settings.openModeByUser) this.settings.openMode = "page";
    // Varsayılan marka masası: kullanıcı yeniden seçene kadar herkes onda.
    if (!this.settings.masaSecildi4) this.settings.masa = "beyaz";
    // 19 Kas: lacivert çubuklar kalktı, Apple gibi açık buzlu çubuk varsayılan (kullanıcı kendisi seçene kadar).
    if (!this.settings.cubukSecildi) this.settings.cubukRengi = "kagit";
    // 13 Kas: kullanıcı buzlu cam klasörü seçti; eski varsayılan kroko klasörler bir kez cama geçiyor
    // (renkleri ve kendi görselleri korunuyor; istenirse Klasör Görünümü'nden geri alınır).
    if (!this.settings.klasorCamGecis) {
      const stiller = { ...(this.settings.folderStyles || {}) };
      for (const [ad, st] of Object.entries(stiller)) if (st && st.material === "kroko" && !st.imageAsset) stiller[ad] = { ...st, material: "cam" };
      this.settings.folderStyles = stiller;
      this.settings.klasorCamGecis = true;
      db.setSetting("folderStyles", stiller).catch(() => {});
      db.setSetting("klasorCamGecis", true).catch(() => {});
    }
    // 2 Ara: v108 geçişi yalnız "kroko" klasörleri çevirmişti; deri, keçe gibi başka malzemedekiler
    // eski görünümde kaldı ("dosya buzlu cam gözükmüyor iPad'de"). Kendi görseli olmayanların hepsi bir kez cama.
    if (!this.settings.klasorCamGecis2) {
      const stiller = { ...(this.settings.folderStyles || {}) };
      for (const [ad, st] of Object.entries(stiller)) if (st && st.material && st.material !== "cam" && !st.imageAsset) stiller[ad] = { ...st, material: "cam" };
      this.settings.folderStyles = stiller;
      this.settings.klasorCamGecis2 = true;
      db.setSetting("folderStyles", stiller).catch(() => {});
      db.setSetting("klasorCamGecis2", true).catch(() => {});
    }
    // Eski "Sadece Apple Pencil" ayarı kapatılmışsa parmak çizsin.
    if (this.settings.pencilOnly === false && !settingsRows.some((r) => r.key === "fingerAction")) this.settings.fingerAction = "draw";
    if (this.notebooks.length === 0) {
      const first = newNotebook("İlk Defterim", this.settings.defaultCover);
      this.notebooks.push(first);
      await db.put("notebooks", first);
    }
    this.ready = true;
    this.emit("change");
  }

  emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  // ---- defterler ----

  get activeNotebooks() {
    return this.notebooks.filter((n) => !n.isTrashed).sort((a, b) => {
      if (a.isFavourite !== b.isFavourite) return a.isFavourite ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    });
  }

  get trashedNotebooks() {
    return this.notebooks.filter((n) => n.isTrashed).sort((a, b) => b.updatedAt - a.updatedAt);
  }

  notebook(id) {
    return this.notebooks.find((n) => n.id === id) || null;
  }

  page(notebookId, pageId) {
    const notebook = this.notebook(notebookId);
    return notebook ? notebook.pages.find((p) => p.id === pageId) || null : null;
  }

  createNotebook() {
    const notebook = newNotebook(`Defter ${this.notebooks.length + 1}`, this.settings.defaultCover);
    const template = this.initialTemplate();
    // Yeni defter üç sayfayla açılır; sonu gelince kendiliğinden eklenir.
    while (notebook.pages.length < 3) notebook.pages.push(newPage());
    for (const page of notebook.pages) {
      applyTemplate(page, template, this);
      const size = PAGE_SIZES[this.settings.pageSize] || PAGE_SIZES.a4;
      page.size = { w: size.w, h: size.h };   // yalnız ölçü: başlık/not sayfaya yazılmasın
    }
    this.notebooks.push(notebook);
    this.persist(notebook, true);
    this.emit("change");
    return notebook.id;
  }

  /** Sürüm geçmişindeki kopyayı yeni bir defter olarak açar; id'si döner. */
  surumdenKopya(veri, etiket, kilit) {
    const kopya = structuredClone(veri);
    // Kilitli defterin eski (kilitsiz) sürümünden açılan kopya da kilitli olsun: içerik açıkta kalmasın.
    if (kilit !== undefined) { if (kilit) kopya.kilit = structuredClone(kilit); else delete kopya.kilit; }
    kopya.id = uid();
    kopya.title = `${veri.title} (${etiket})`;
    kopya.isTrashed = false;
    kopya.createdAt = kopya.updatedAt = Date.now();
    this.notebooks.push(migrateNotebook(kopya));
    this.persist(kopya, true);
    this.emit("change");
    return kopya.id;
  }

  /** Defteri kopyadaki hâline döndürür; önce şimdiki hâlin kopyası alınır. */
  async surumeDon(notebookId, veri) {
    const notebook = this.notebook(notebookId);
    if (!notebook) return;
    await this.flush();
    await surumAl(notebook, { zorla: true, neden: "geri dönmeden önce" });
    const temiz = migrateNotebook(structuredClone(veri));
    // Kilit sürümle değişmez: eski sürüme dönmek kilidi açmasın (ya da kaldırılmış kilidi geri getirmesin).
    const kilit = notebook.kilit;
    for (const k of Object.keys(notebook)) delete notebook[k];
    Object.assign(notebook, temiz, { id: notebookId, isTrashed: false, updatedAt: Date.now() });
    if (kilit) notebook.kilit = kilit; else delete notebook.kilit;
    this.persist(notebook, true);
    this.emit("change", { notebookId });
  }

  /** Defteri değiştirir, kaydı planlar. `change(notebook)` içinde değişiklik yapılır. */
  mutate(notebookId, change, immediate = false) {
    const notebook = this.notebook(notebookId);
    if (!notebook) return;
    change(notebook);
    notebook.updatedAt = Date.now();
    this.persist(notebook, immediate);
    this.emit("change", { notebookId });
  }

  /**
   * Defterin içeriği sayılmayan veriyi yazar (bilgi kartı puanı gibi): `updatedAt` değişmez
   * (defter "Düzenlenme" sırasında başa çıkmaz, "bugün düzenlenen"e girmez), sürüm alınmaz,
   * "change" yayılmaz. Kayıt yine 500 ms içinde diske gider; uygulama arka plana geçince flush yazar.
   * Bekleyen olağan bir kayıt varsa ona dokunulmaz: o da bütün defteri (bu veriyle) yazacak.
   */
  sessizYaz(notebookId, change) {
    const notebook = this.notebook(notebookId);
    if (!notebook) return;
    change(notebook);
    if (this.saveTimers.has(notebook.id)) return;
    this.persist(notebook, false, { surum: false });
  }

  persist(notebook, immediate = false, { surum = true } = {}) {
    const existing = this.saveTimers.get(notebook.id);
    if (existing) clearTimeout(existing);
    const save = () => {
      this.saveTimers.delete(notebook.id);
      db.put("notebooks", notebook).then(() => (surum ? surumAl(notebook) : false)).catch((error) => {
        console.error("Kaydedilemedi", error);
        this.emit("error", "Defter kaydedilemedi: " + error.message);
      });
    };
    if (immediate) save();
    else this.saveTimers.set(notebook.id, setTimeout(save, 500));
  }

  async flush() {
    for (const [id, timer] of this.saveTimers) {
      clearTimeout(timer);
      this.saveTimers.delete(id);
      const notebook = this.notebook(id);
      if (notebook) await db.put("notebooks", notebook);
    }
  }

  async permanentlyDelete(notebookId) {
    const notebook = this.notebook(notebookId);
    if (!notebook) return;
    this.notebooks = this.notebooks.filter((n) => n.id !== notebookId);
    await db.delete("notebooks", notebookId);
    await surumleriSil(notebookId).catch(() => {});
    await this.removeUnreferencedAssets();
    this.emit("change");
  }

  // ---- sayfalar ----

  addPage(notebookId, index, template, extra = {}) {
    let newId = null;
    this.mutate(notebookId, (notebook) => {
      const page = newPage({ size: extra.size || PAGE_SIZES[this.settings.pageSize], pdf: extra.pdf || null });
      if (template) applyTemplate(page, template, this);
      const at = Math.min(Math.max(index, 0), notebook.pages.length);
      // Çizgi ayarı (aralık/kalınlık/renk): verilmediyse önceki sayfanınki sürer — "bütün sayfalara"
      // uygulanmış ayar kendiliğinden eklenen sayfada kaybolmasın.
      const onceki = notebook.pages[at - 1];
      const cizgi = cizgiAyari(extra.cizgi !== undefined ? extra.cizgi : onceki && onceki.cizgi);
      if (cizgi) page.cizgi = cizgi;
      notebook.pages.splice(at, 0, page);
      newId = page.id;
    });
    if (template) this.setSetting("lastUsedTemplate", template);
    return newId;
  }

  /**
   * Planlayıcı sayfalarını (yıl özeti, aylar, haftalar; aralarında bağlantılar) `index`ten başlayarak
   * ekler. İlk eklenen sayfanın kimliği ve sayfa sayısı döner.
   */
  planlayiciEkle(notebookId, index, secenek) {
    let sonuc = null;
    this.mutate(notebookId, (notebook) => {
      const sayfalar = planlayiciSayfalari({ ...secenek, defter: notebookId, uid });
      const at = Math.min(Math.max(index, 0), notebook.pages.length);
      notebook.pages.splice(at, 0, ...sayfalar);
      sonuc = { ilk: sayfalar[0] ? sayfalar[0].id : null, adet: sayfalar.length };
    }, true);
    return sonuc;
  }

  /**
   * Sayfayı başka bir deftere kopyalar ya da taşır (4.4). Kopyada sayfa/çizgi/nesne kimlikleri
   * yenilenir; taşımada sayfa kimliği AYNI kalır ve ona giden bağlantılar yeni deftere çevrilir.
   *
   * Dosyalar (şablon görseli, PDF, fotoğraf, ses) bütün defterlerin ortak deposunda: kopya aynı
   * dosyayı gösterir, hiçbir dosya kopyalanmaz ya da silinmez. Önce hedef defter kaydedilir, sonra
   * kaynak: arada uygulama kapansa bile sayfa en kötü iki defterde birden olur, hiçbirinden kaybolmaz.
   * Yeni sayfanın kimliği döner (olmadıysa null).
   */
  sayfayiDeftereAktar(kaynakId, pageId, hedefId, { tasi = false, konum = "son" } = {}) {
    const kaynak = this.notebook(kaynakId), hedef = this.notebook(hedefId);
    if (!kaynak || !hedef || kaynakId === hedefId) return null;
    const sayfa = kaynak.pages.find((p) => p.id === pageId);
    if (!sayfa) return null;
    if (tasi && kaynak.pages.length <= 1) return null;
    const yeni = tasi ? structuredClone(sayfa) : sayfaKopyasi(sayfa, uid, { hedefDefter: hedefId });
    // Taşımada bilgi kartı ilerlemesi (örtü kartları, o sayfaya bağlı elle kartlar) sayfayla gider:
    // önce hedefe yazılıp kaydedilir, sonra kaynaktan silinir (kayıt sırası sayfanınkiyle aynı).
    const kartKopya = tasi && kaynak.kartlar ? structuredClone(kaynak.kartlar) : null;
    this.mutate(hedefId, (n) => {
      n.pages.splice(konum === "bas" ? 0 : n.pages.length, 0, yeni);
      if (kartKopya) kartVerisiniTasi({ kartlar: kartKopya }, n, pageId);
    }, true);
    if (tasi) {
      this.mutate(kaynakId, (n) => { n.pages = n.pages.filter((p) => p.id !== pageId); kartVerisiniTasi(n, { kartlar: {} }, pageId); }, true);
      for (const n of this.notebooks) {
        if (baglantilariYonlendir(n, kaynakId, hedefId, pageId)) { this.persist(n, true); this.emit("change", { notebookId: n.id }); }
      }
    }
    return yeni.id;
  }

  /** Şablon çizgisinin aralığı/kalınlığı/rengi (3.5); `all` ise defterin bütün sayfalarına. */
  setPageLines(notebookId, pageId, ayar, all = false) {
    const temiz = cizgiAyari(ayar);
    this.mutate(notebookId, (notebook) => {
      for (const page of notebook.pages) {
        if (!all && page.id !== pageId) continue;
        if (temiz) page.cizgi = { ...temiz };
        else delete page.cizgi;
      }
    }, true);
  }

  /**
   * Kenar boşluğu / PDF yanına not alanı (3.8). `kenar` = { sol, sag, ust, alt } nokta.
   * `all` ise bütün sayfalara aynı boşluk (PDF'li defterde her sayfanın yanına not alanı).
   *
   * Yalnız PDF ya da şablon görseli olan sayfalara uygulanır (bkz. kenarUygulanabilir): desenli
   * sayfalar atlanır, sayısı `atlanan`da döner. Geri Al bu değişikliği tutmuyor (geçmişteki adımlar
   * eski koordinatta); onun yerine değişiklikten ÖNCE defterin bir kopyası Sürüm Geçmişi'ne alınır.
   * Kopya şimdiki hâlin anlık klonundan: surumAl beklemeden yazsa bile değişiklik kopyaya karışmaz.
   * Döner: { uygulanan, atlanan }.
   */
  kenarAyarla(notebookId, pageId, kenar, all = false) {
    const notebook = this.notebook(notebookId);
    if (!notebook) return { uygulanan: 0, atlanan: 0 };
    const hedefler = notebook.pages.filter((p) => all || p.id === pageId);
    const uygun = hedefler.filter((p) => kenarUygulanabilir(p, kenar));
    const degisen = new Set(uygun.filter((p) => !kenarAyni(p, kenar)).map((p) => p.id));
    if (degisen.size) {
      surumAl(structuredClone(notebook), { zorla: true, neden: "kenar boşluğundan önce" }).catch(() => {});
      this.mutate(notebookId, (n) => {
        for (const page of n.pages) if (degisen.has(page.id)) kenarUygula(page, kenar);
      }, true);
    }
    return { uygulanan: degisen.size, atlanan: hedefler.length - uygun.length };
  }

  addPDFPages(notebookId, index, assetId, sizes) {
    let firstId = null;
    this.mutate(notebookId, (notebook) => {
      const pages = sizes.map((size, i) => newPage({ size, paper: "blank", pdf: { asset: assetId, index: i } }));
      const at = Math.min(Math.max(index, 0), notebook.pages.length);
      notebook.pages.splice(at, 0, ...pages);
      firstId = pages[0] ? pages[0].id : null;
    });
    return firstId;
  }

  duplicatePage(notebookId, pageId) {
    let newId = null;
    this.mutate(notebookId, (notebook) => {
      const index = notebook.pages.findIndex((p) => p.id === pageId);
      if (index < 0) return;
      // sayfaKopyasi: kimlikler yenilenir, sesli yazı (stroke.ses) ve sayfanın kendine bağlantısı kopyaya çevrilir.
      const copy = sayfaKopyasi(notebook.pages[index], uid, { hedefDefter: notebookId });
      notebook.pages.splice(index + 1, 0, copy);
      newId = copy.id;
    });
    return newId;
  }

  movePage(notebookId, pageId, toIndex) {
    this.mutate(notebookId, (notebook) => {
      const from = notebook.pages.findIndex((p) => p.id === pageId);
      if (from < 0) return;
      const target = Math.min(Math.max(toIndex, 0), notebook.pages.length - 1);
      if (target === from) return;
      const [page] = notebook.pages.splice(from, 1);
      notebook.pages.splice(target, 0, page);
    });
  }

  deletePage(notebookId, pageId) {
    const notebook = this.notebook(notebookId);
    if (!notebook || notebook.pages.length <= 1) return false;
    this.mutate(notebookId, (n) => {
      n.pages = n.pages.filter((p) => p.id !== pageId);
      // Alt sayfa bağı (altsayfa.js): çocuklardaki `ustSayfa` ve silinen sayfaya giden çipler kalkar.
      silinenSayfaBaglariniTemizle(n.pages, pageId, n.id);
    });
    this.removeUnreferencedAssets();
    return true;
  }

  /** Sayfa arka plan rengi; `all` ise defterin bütün sayfalarına uygulanır. */
  setPageColor(notebookId, pageId, color, all = false) {
    this.mutate(notebookId, (notebook) => {
      for (const page of notebook.pages) {
        if (!all && page.id !== pageId) continue;
        if (color) page.bg = color;
        else delete page.bg;
      }
    }, true);
  }

  /**
   * Sayfa ölçüsünü değiştirir. İÇERİK KIRPILMAZ.
   *
   * Ölçek iki kenar oranından KÜÇÜĞÜ: hiçbir şey dışarıda kalmıyor, uzayan
   * kenarda boşluk kalıyor ve o boşluk iki yana eşit dağıtılıyor — yani yazı
   * sayfanın ortasında kalıyor, kenara yapışmıyor.
   *
   * Çizgi kalınlığı, yazı punto'su ve örtülerin bulanıklığı da aynı oranla
   * ölçekleniyor; yoksa küçülen sayfada çizgi kalın, yazı büyük kalırdı.
   *
   * PDF'ten gelen sayfa ölçü değiştirmiyor: arkadaki PDF kendi oranında ve
   * onu esnetmek metni bozar. Atlanan sayfa sayısı dönüyor ki ekran söyleyebilsin.
   */
  resizePage(notebookId, pageId, size, all = false) {
    let atlanan = 0;
    this.mutate(notebookId, (notebook) => {
      for (const page of notebook.pages) {
        if (!all && page.id !== pageId) continue;
        if (page.pdf) { atlanan++; continue; }
        const k = Math.min(size.w / page.size.w, size.h / page.size.h);
        const dx = (size.w - page.size.w * k) / 2;
        const dy = (size.h - page.size.h * k) / 2;
        if (Math.abs(k - 1) > 0.0005 || Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
          for (const stroke of page.strokes || []) {
            stroke.points = (stroke.points || []).map((p) => [p[0] * k + dx, p[1] * k + dy, ...p.slice(2)]);
            if (stroke.width) stroke.width *= k;
          }
          for (const object of page.objects || []) {
            scaleRect(object, k, dx, dy);
            if (object.size) object.size *= k;
          }
          for (const cover of page.covers || []) {
            scaleRect(cover, k, dx, dy);
            if (cover.blur) cover.blur *= k;
          }
          // Kenar boşluğu (şablon görselli sayfada görselin kutusu) içerikle aynı oranda.
          if (page.kenar) {
            const kk = page.kenar;
            page.kenar = { sol: Math.round(kk.sol * k + dx), sag: Math.round(kk.sag * k + dx), ust: Math.round(kk.ust * k + dy), alt: Math.round(kk.alt * k + dy) };
          }
        }
        page.size = { w: size.w, h: size.h };
      }
    }, true);
    return atlanan;
  }

  setTemplate(notebookId, pageId, template) {
    this.mutate(notebookId, (notebook) => {
      const page = notebook.pages.find((p) => p.id === pageId);
      if (page) applyTemplate(page, template, this);
    });
  }

  updatePage(notebookId, pageId, change, immediate = false) {
    this.mutate(notebookId, (notebook) => {
      const page = notebook.pages.find((p) => p.id === pageId);
      if (page) change(page);
    }, immediate);
  }

  // ---- ayarlar ----

  setSetting(key, value) {
    this.settings[key] = value;
    db.setSetting(key, value).catch((error) => console.error(error));
    this.emit("settings", { key });
  }

  initialTemplate(fallback = "builtin:ruled") {
    return this.settings.newPageTemplate || this.settings.lastUsedTemplate || fallback;
  }

  get defaultPen() {
    const pens = this.settings.pens;
    return pens.find((p) => p.id === this.settings.defaultPenId) || pens[0];
  }

  addPen(pen) {
    const alfa = (p) => (p.alpha == null ? 1 : p.alpha);
    const exists = this.settings.pens.some((p) => p.tool === pen.tool && p.color.toUpperCase() === pen.color.toUpperCase() && Math.abs(p.width - pen.width) < 0.01
      && Math.abs(alfa(p) - alfa(pen)) < 0.01 && (pen.tool !== "desen" || (p.desen || "kalp") === (pen.desen || "kalp"))
      && (p.cizgiTuru || "duz") === (pen.cizgiTuru || "duz"));
    if (exists) return false;
    this.setSetting("pens", [...this.settings.pens, { id: uid(), ...pen }]);
    return true;
  }

  removePen(id) {
    if (this.settings.pens.length <= 1) return;
    const pens = this.settings.pens.filter((p) => p.id !== id);
    this.setSetting("pens", pens);
    if (this.settings.defaultPenId === id) this.setSetting("defaultPenId", pens[0].id);
  }

  updatePen(id, change) {
    const pens = this.settings.pens.map((p) => (p.id === id ? { ...p, ...change } : p));
    this.setSetting("pens", pens);
  }

  /**
   * Favori kalemi listede başka bir sıraya taşır.
   *
   * Favoriler panelindeki sürükleme bu metodu `movePen` adıyla çağırıyordu ve
   * öyle bir metot hiç yoktu: sıralama sessizce hiçbir şey yapmıyordu. Sıra
   * hem panelde hem alt bardaki favori şeridinde görünüyor, o yüzden tek yerde.
   */
  reorderPen(id, toIndex) {
    const pens = [...this.settings.pens];
    const from = pens.findIndex((p) => p.id === id);
    if (from < 0) return;
    const to = Math.max(0, Math.min(pens.length - 1, toIndex));
    if (from === to) return;
    const [moved] = pens.splice(from, 1);
    pens.splice(to, 0, moved);
    this.setSetting("pens", pens);
  }

  addPaletteColor(hex) {
    const normalized = hex.toUpperCase();
    if (this.settings.palette.some((c) => c.toUpperCase() === normalized)) return;
    this.setSetting("palette", [...this.settings.palette, normalized]);
  }

  /** Kullanılan renk "son kullanılanlar" listesinin başına geçer (palet elle düzenlenir). */
  noteColorUsed(hex) {
    if (!hex) return;
    const normalized = hex.toUpperCase();
    this.renkSay(normalized);
    const current = this.settings.recentColors || [];
    if (current.length && current[0].toUpperCase() === normalized) return;
    this.setSetting("recentColors", [normalized, ...current.filter((c) => c.toUpperCase() !== normalized)].slice(0, 12));
  }

  /**
   * Rengin kullanım sayısı (çizgi başına bir). Her çizgide veritabanına yazmamak için bellekte
   * artıyor, kısa bir beklemeden sonra tek seferde kaydediliyor. En çok 40 renk tutuluyor.
   */
  renkSay(hex) {
    if (!/^#[0-9A-F]{6}$/.test(hex)) return;
    const sayac = { ...(this.settings.renkSayaclari || {}) };
    sayac[hex] = (sayac[hex] || 0) + 1;
    const anahtarlar = Object.keys(sayac);
    if (anahtarlar.length > 40) {
      anahtarlar.sort((a, b) => sayac[a] - sayac[b]);
      for (const k of anahtarlar.slice(0, anahtarlar.length - 40)) if (k !== hex) delete sayac[k];
    }
    this.settings.renkSayaclari = sayac;
    clearTimeout(this.renkSayacZamani);
    this.renkSayacZamani = setTimeout(() => this.setSetting("renkSayaclari", this.settings.renkSayaclari), 1500);
  }

  /** En çok kullanılan renkler, çoktan aza. */
  sikRenkler(adet = 8) {
    const sayac = this.settings.renkSayaclari || {};
    return Object.keys(sayac).sort((a, b) => sayac[b] - sayac[a]).slice(0, adet);
  }

  /** Kullanıcı paleti ekler; kimliğini döner. */
  paletEkle(ad, renkler) {
    const id = uid();
    this.setSetting("ozelPaletler", [...(this.settings.ozelPaletler || []), { id, ad: ad || "Paletim", renkler: [...new Set(renkler.map((c) => c.toUpperCase()))].slice(0, 24) }]);
    return id;
  }

  paletGuncelle(id, degisen) {
    this.setSetting("ozelPaletler", (this.settings.ozelPaletler || []).map((p) => (p.id === id ? { ...p, ...degisen } : p)));
  }

  paletSil(id) {
    this.setSetting("ozelPaletler", (this.settings.ozelPaletler || []).filter((p) => p.id !== id));
    if (this.settings.renkPaleti === "ozel:" + id) this.setSetting("renkPaleti", "favori");
  }

  noteMedia(entry) {
    const current = (this.settings.recentMedia || []).filter((m) => m.asset !== entry.asset);
    this.setSetting("recentMedia", [entry, ...current].slice(0, 12));
  }

  addMySticker(giris) {
    this.setSetting("myStickers", [giris, ...(this.settings.myStickers || [])].slice(0, 60));
  }

  removeMySticker(asset) {
    this.setSetting("myStickers", (this.settings.myStickers || []).filter((g) => g.asset !== asset));
    this.removeUnreferencedAssets();
  }

  noteSticker(emoji) {
    const current = this.settings.recentStickers || [];
    this.setSetting("recentStickers", [emoji, ...current.filter((e) => e !== emoji)].slice(0, 16));
  }

  removePaletteColor(hex) {
    if (this.settings.palette.length <= 1) return;
    this.setSetting("palette", this.settings.palette.filter((c) => c.toUpperCase() !== hex.toUpperCase()));
  }

  template(id) {
    return this.settings.templates.find((t) => t.id === id) || null;
  }

  // ---- görseller ----

  async importAsset(blob, name) {
    const id = uid();
    await db.put("assets", { id, blob, type: blob.type, name: name || "" });
    return id;
  }

  async assetURL(id) {
    if (!id) return null;
    if (this.assetURLs.has(id)) return this.assetURLs.get(id);
    const row = await db.get("assets", id);
    if (!row) return null;
    const url = URL.createObjectURL(row.blob);
    this.assetURLs.set(id, url);
    return url;
  }

  async assetBlob(id) {
    const row = await db.get("assets", id);
    return row ? row.blob : null;
  }

  async removeAsset(id) {
    const url = this.assetURLs.get(id);
    if (url) URL.revokeObjectURL(url);
    this.assetURLs.delete(id);
    await db.delete("assets", id);
  }

  /** Hiçbir yerde kullanılmayan görselleri siler (şablonlar ve kapaklar hariç). */
  async removeUnreferencedAssets() {
    const used = new Set();
    // Sürüm geçmişindeki kopyaların kullandığı dosyalar da duruyor (geri dönünce fotoğraf kaybolmasın).
    try { for (const a of await surumVarliklari()) used.add(a); } catch (_) { return; }
    // Dosya listesi "kullanılıyor" kümesinden ÖNCE okunuyor ve aradan sonra bekleme yok: küme hesaplanırken
    // yeni eklenen bir görsel (içe aktarıldı, sayfaya henüz konmadı) listede olmadığı için silinemez.
    // Ayarlar, koruyucular ve defterler bu satırdan SONRA, aynı eşzamanlı blokta sayılıyor: await sırasında
    // ayara yazılan bir dosya (ör. yeni fırça) eski kümede kalıp silinmesin.
    const rows = await db.getAll("assets");
    for (const t of this.settings.templates) used.add(t.asset);
    for (const c of this.settings.customCovers) used.add(c);
    for (const g of this.settings.myStickers || []) used.add(g.asset);
    for (const f of this.settings.ozelFircalar || []) used.add(f.asset);
    // Çıkartma/washi paketlerinin görselleri (paketler.js).
    for (const p of this.settings.cikartmaPaketleri || []) for (const g of (p && p.gorseller) || []) if (g && g.asset) used.add(g.asset);
    if (this.settings.defaultCover && this.settings.defaultCover.imageAsset) used.add(this.settings.defaultCover.imageAsset);
    // Klasöre konan kendi görsel: eskiden sayılmıyordu, defter kapanınca siliniyordu.
    for (const st of Object.values(this.settings.folderStyles || {})) if (st && st.imageAsset) used.add(st.imageAsset);
    // Geri Al geçmişi gibi bellekteki kopyalar: silinen fotoğraf geri alınınca dosyası yerinde olsun.
    // Biri hata verirse hiçbir şey silinmez (veri kaybından iyidir).
    try { for (const fn of this.varlikKoruyucular) for (const a of fn() || []) used.add(a); } catch (_) { return; }
    for (const notebook of this.notebooks) {
      if (notebook.cover && notebook.cover.imageAsset) used.add(notebook.cover.imageAsset);
      // Arka kapak görseli eskiden sayılmıyordu: temizlikte silinebiliyordu.
      if (notebook.backCover && notebook.backCover.imageAsset) used.add(notebook.backCover.imageAsset);
      for (const page of notebook.pages) {
        if (page.templateAsset) used.add(page.templateAsset);
        if (page.pdf) used.add(page.pdf.asset);
        for (const object of page.objects) if (object.asset) used.add(object.asset);
      }
    }
    for (const row of rows) {
      if (!used.has(row.id)) await this.removeAsset(row.id);
    }
  }
}

/** "builtin:ruled" ya da "custom:<id>" biçimindeki şablonu sayfaya uygular. */
export function applyTemplate(page, template, store) {
  if (!template) return;
  const [kind, value] = template.split(":");
  if (kind === "builtin" && value in PAPER_STYLES) {
    page.paper = value;
    page.templateAsset = null;
  } else if (kind === "custom") {
    const entry = store.template(value);
    if (entry) {
      page.templateAsset = entry.asset;
      page.paper = "blank";
    }
  }
}

export function templateOf(page, store) {
  if (page.templateAsset) {
    const entry = store.settings.templates.find((t) => t.asset === page.templateAsset);
    if (entry) return "custom:" + entry.id;
  }
  return "builtin:" + page.paper;
}

function migrateNotebook(notebook) {
  for (const page of notebook.pages) {
    page.size = page.size || { ...A4 };
    page.strokes = page.strokes || [];
    page.objects = page.objects || [];
    page.covers = page.covers || [];
  }
  return notebook;
}

export const store = new Store();
