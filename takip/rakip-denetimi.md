# Rakip listesi denetimi — bugünkü kodla (3 Ara, canlı v124)

Kaynak liste: 150 madde (https://claude.ai/artifact/4DXNBCSUMUHur7nEssLmfY). Listedeki "Bizde" sütunu
18 Kas'ta yazılmıştı (v100 civarı); bu denetim `web/js/*.js` kodu ve `takip/YAPILACAKLAR.md` sürüm
notlarıyla (v100 → v122) baştan yapıldı. Kod değiştirilmedi.
**2 Ara güncelleme (v123, cccec25):** dalga 1 sonrası 20 madde VAR'a geçti, 4.9 YOK → KISMEN; satırlarda "v123" yazıyor.
**3 Ara güncelleme (v124, 841ff13):** dalga 2 sonrası 13 madde VAR'a geçti (1.1, 2.3, 2.12, 2.16, 3.3, 3.10, 5.5, 7.8, 8.9, 8.10, 12.15, 13.3, 15.3 YOK/KISMEN → VAR), 4.6, 5.2, 9.2 YOK → KISMEN; satırlarda "v124" yazıyor.

**Kural:** VAR = kodda çalışan bir yol gösterilebiliyor (çoğu `[i]`: canlıda, iPad denemesi bekliyor).
KISMEN = bir kısmı var, eksik yazılı. YOK = kodda yok.

**Yol:** WEB = PWA'da yapılabilir · KABUK = Capacitor kabuğunda native eklenti gerekir ·
SUNUCU = backend/hesap/eşitleme/ücretli API · İŞ = iş/içerik kararı.
**Emek:** S = yarım gün–1 gün · M = 2–4 gün · L = 1 hafta+.

**Özet (v124):** VAR **65** · KISMEN **21** · YOK **64** (toplam 150). (v123: 52 · 24 · 74; v122: 32 · 34 · 84)
YOK/KISMEN olup **web'de yapılabilen** (en az bir parçası WEB): **22** madde kaldı (v123'te 41, v122'de 61) → aşağıda 9 paket
(kalan 63 YOK/KISMEN yalnız KABUK/SUNUCU/İŞ ile yapılabilir; 2.11 ve 4.9 iki pakete bölündü).

---

## 1. Yazma ve kalemler (15)

| # | Özellik | Durum | Kanıt / eksik | Yol | Emek |
|---|---|---|---|---|---|
| 1.1 | Yeni kalem tipleri (dolma, fırça, kaligrafi, sulu boya, sim, yağlı boya) | VAR | Dolma, fırça, desen, kurşun, Procreate fırçası, kaligrafi (v123) + **sulu boya, yağlı boya, sim v124** (`ink.js`; sulu leke dokusu, uç incelmesi uzunluğa bağlı, sim pulları sabit tohumlu) | — | — |
| 1.2 | Eğimle gölgeleyen kurşun | VAR | `ink.js` 1217–1224 altitudeAngle/tiltX (v119) | — | — |
| 1.3 | Uç açısı ve kontrast (kaligrafi) | VAR | `ink.js` 237–238 ucAci/kontrast çizgiye yazılır, ayar sonradan değişince eski yazı değişmez (v123) | — | — |
| 1.4 | Kesik ve noktalı çizgi | VAR | `panels.js` 146 CIZGI_TURLERI, `ink.js` 1542, 1584 (v119) | — | — |
| 1.5 | Seçici silgi (yalnız fosforlu / yalnız mürekkep) | VAR | `panels.js` 401 hedef, `ink.js` 671–672 (v99) | — | — |
| 1.6 | Basınca duyarlı silgi | VAR | `panels.js` 406 "Basınca göre boyut", `ink.js` 669 | — | — |
| 1.7 | Karalayarak silme | VAR | `ink.js` 534, `editor.js` 1513 (v103/v105) | — | — |
| 1.8 | Daire çizerek seçme | VAR | `ink.js` 577–636 halkaDene, `panels.js` 319 (v119) | — | — |
| 1.9 | El yazısını düzleştirme / güzelleştirme / yeniden dizme | KISMEN | Kement › Düzenle: yazı boyu, satır aralığı, çizgiye otur + **Yeniden Diz v124** (kelimeler genişliğe akar, paragraf ölçüsü, bağlantılar taşınır; `duzenle.js`). **Eksik:** stil güzelleştirme tanıma ister | KABUK | M |
| 1.10 | El yazısında yazım denetimi | YOK | Tanıma gerektirir | KABUK | L |
| 1.11 | El yazısını başka stile çevirme | YOK | Tanıma + stil sentezi (Freenotes kalanı, kabuğa bağlı) | KABUK | L |
| 1.12 | Büyüteç penceresi (Zoom Box) | YOK | — | WEB | M |
| 1.13 | Lazer işaretçi | VAR | `ink.js` 1035, `editor.js` 4140, `panels.js` 420 lazerPanel (v119) | — | — |
| 1.14 | Düşük gecikmeli mürekkep | KISMEN | `getCoalescedEvents` + **tahmini uç v124** (getPredictedEvents, yalnız canlı uçta, kaydedilmez; Yazma ayarlarında). **Eksik:** Safari'de getPredictedEvents yok → iPad'de kapalı; gerçek düşük gecikme PencilKit | KABUK | S |
| 1.15 | Kalemle emoji/sembol yazma | YOK | Emoji çıkartma paneli var (`editor.js` 3807 addEmojiSticker) ama kalemle çizileni emojiye çevirme tanıma ister | KABUK | M |

## 2. Şekil, seçim, düzenleme (17)

| # | Özellik | Durum | Kanıt / eksik | Yol | Emek |
|---|---|---|---|---|---|
| 2.1 | Güvenilir şekil tanıma | VAR | `ink.js` 1900 (çizgi, kırık çizgi, çokgen, dikdörtgen, elips), basılı tut tetikler (`ink.js` 8). Not: kullanıcı 2 Ara "basılı tutunca düz çizgi yok" dedi → [?] iPad'de üretilemedi | — | — |
| 2.2 | Akıllı bağlayıcılar / hızlı diyagram | YOK | Ok şekli var (`panels.js` 444 SHAPES) ama nesneye yapışan bağlayıcı yok | WEB | M |
| 2.3 | Hizalama kılavuzu, eşit aralık, ızgaraya yapışma | VAR | Nesne sürüklerken kılavuz, eşit aralık, kareli sayfada ızgara (`hizalama.js`, v124) | — | — |
| 2.4 | Aynalama | VAR | Foto/çıkartma/post-it yatay-dikey çevir (v119) + **kement seçimini (mürekkep) çevirme** (`ink.js`, v123) | — | — |
| 2.5 | Seçimi türe göre süzme | VAR | Kement türe göre süzgeci (mürekkep / fosforlu / şekil / nesne), ayar kalıcı (`ink.js`, `panels.js`; v123) | — | — |
| 2.6 | Dokunulan yere yapıştırma | VAR | `editor.js` 3749 pasteClipboard(konum), basılı tut › Yapıştır 4441 (v106) | — | — |
| 2.7 | Nesne kilitleme | VAR | `editor.js` 2764, 2816 kilitli (v119) | — | — |
| 2.8 | Gruplama | VAR | `editor.js` 1851 grubuCoz, 2730 grup taşıma (v119) | — | — |
| 2.9 | Katmanlar ve her sayfada görünen ana katman | YOK | Yalnız Öne Al / Arkaya Gönder (`panels.js` 492–493) | WEB | L |
| 2.10 | Ölçekli cetvel (uzunluk/alan) | KISMEN | Cetvel çentik/açı/taşı-döndür + **cm/inç ölçeği ve cetvele yaslanan çizginin uzunluğu v124** (`olcu.js`, `editor.js` 2708–2745). **Eksik:** alan ölçümü | WEB | S |
| 2.11 | Resim düzenleyici (kırpma, maske, saydamlık, belge düzeltme, arka plan silme) | KISMEN | Şekilli/serbest kesme = maske + **dikdörtgen kırpma ve saydamlık v124** (`gorsel.js`; Geri Al ve dışa aktarma aynı hesap). **Eksik:** belge düzeltme/perspektif (WEB M), arka plan silme (KABUK Vision ya da ağır WEB modeli) | WEB + KABUK | M |
| 2.12 | Sembol ve şekil kitaplığı | VAR | 6 şekil + **sembol kitaplığı v124**: oklar, akış şeması, matematik, bilim (`semboller.js`, vektör) | — | — |
| 2.13 | Tablolar | VAR | `tablo.js`, `editor.js` 3579 tabloMenusu (v120) | — | — |
| 2.14 | Zengin metin kutusu | KISMEN | Yazı tipi, boyut, renk (`editor.js` 3720 textStyleMenu), yapılacak kutusu (2849 toggleTodoMode). **Eksik:** madde/numaralı liste, girinti, kayıtlı stiller, vurgulama, kod bloğu, kelime bazında biçim | WEB | M |
| 2.15 | Metnin resmin çevresinden akması | YOK | — | WEB | M |
| 2.16 | Nesneyi sayfalar arasında sürükleme | VAR | Kaydır, dört ve çift sayfada nesneyi başka sayfaya sürükleme; tek Geri Al iki sayfayı birden geri alır, grup korunur (v124) | — | — |
| 2.17 | Tıklanabilir web bağlantısı | VAR | `editor.js` 1873–1902 baglanti tur "web" (v119) | — | — |

## 3. Sayfa ve şablonlar (11)

| # | Özellik | Durum | Kanıt / eksik | Yol | Emek |
|---|---|---|---|---|---|
| 3.1 | Sonsuz tuval | YOK | Sayfa ölçüleri sabit (`store.js` 15 PAGE_SIZES) | WEB | L |
| 3.2 | Mini harita | YOK | Sonsuz tuvale bağlı; Kaydır modunda sayfa şeridi daha kolay ara çözüm | WEB | M |
| 3.3 | Dikey sürekli kaydırma, dört sayfa görünümü, yakınlaştırma ön ayarları | VAR | Kaydır modu (v122) + **v124**: sayfaya/genişliğe sığdır, %100 gerçek boyut, %150, %200, yüzde rozeti, dört sayfa (2×2) (`olcu.js`) | — | — |
| 3.4 | 150–200+ hazır şablon (Kanban dahil) | KISMEN | **19 hazır** (`store.js` 54 PAPER_STYLES: v123'te Kanban, Günlük plan, Toplantı notu, Storyboard, Harcama tablosu), Şablonlarım'a görsel/PDF eklenir. **Eksik:** sayı (19 vs 150+) — içerik işi | WEB + İŞ (içerik) | M |
| 3.5 | Şablon çizgisinin kalınlığı/rengi/aralığı | VAR | Çizgi aralığı, rengi, kalınlığı (`sayfaislem.js`, `addpage.js`; v123). Sınır: PDF/şablon görselli sayfada yalnız eklenen not alanında görünür | — | — |
| 3.6 | Otomatik tarihli köprülü planlayıcı | VAR | `planlayici.js`: yıl + başlangıç ayı → yıl özeti, aylık takvim, haftalık sayfalar, aralarında bağlantılar (v123) | — | — |
| 3.7 | Özel sayfa ölçüsü | VAR | Serbest en × boy, mm/cm (`sayfaislem.js` MM_NOKTA, `addpage.js` 175; v123) | — | — |
| 3.8 | Kenar boşluğu ayarı, PDF yanına not boşluğu | VAR | PDF yanına not alanı / Kenar Boşluğu (`addpage.js` 349, `sayfaislem.js`; v123). Sınır: yalnız PDF ya da şablon görselli sayfalara eklenir | — | — |
| 3.9 | Akıllı karanlık mod | VAR | `gorunum.js`, Ayarlar › Görünüm + "Koyu sayfa" (v120) | — | — |
| 3.10 | Sayfa içinde alt sayfa | VAR | `altsayfa.js` (v124): alt sayfa üstün arkasına eklenir, iki yönlü bağlantı çipi | — | — |
| 3.11 | Sayfayı temizleme komutu | VAR | `ink.js` 896 clearPage, `panels.js` 408, `editor.js` 4595 | — | — |

## 4. PDF ve ders (17)

| # | Özellik | Durum | Kanıt / eksik | Yol | Emek |
|---|---|---|---|---|---|
| 4.1 | PDF metnini seçme, metne oturan vurgu ve altı çizgi | VAR | Metin seçme kipi + seçimden renk ve **Vurgula / Altını Çiz / Üstünü Çiz** (`editor.js` 2191, `pdfbag.js`; v123) | — | — |
| 4.2 | PDF içindekiler ve PDF içi bağlantılar | VAR | İçindekiler (`paper.js` pdfIcindekiler) + **PDF içi bağlantılar** (`pdfbag.js`, v123): parmakla açılır, avuç korumalı; kalem bağlantı açmaz (bilinçli, yazarken yanlışlıkla gitmesin) | — | — |
| 4.3 | PDF içinde metin arama | VAR | `arama.js` 4, 37; `paper.js` 560 pdfSayfaMetniAl | — | — |
| 4.4 | PDF birleştirme / başka belgeden sayfa çekme | VAR | Başka PDF'in sayfaları eklenir + **başka deftere kopyala/taşı** (`sayfaislem.js`, `pages.js`; v123) | — | — |
| 4.5 | Word/PowerPoint içe aktarma | YOK | Dönüştürme gerekir (sunucu ya da iOS'ta QuickLook/print-to-PDF) | SUNUCU / KABUK | L |
| 4.6 | Markdown içe aktarma, web sayfasını PDF'e çevirme | KISMEN | **Markdown/metin içe aktarma v124** (`ice-aktar.js`, sayfalara bölünür). **Eksik:** web sayfası → PDF (CORS) | SUNUCU/KABUK | M |
| 4.7 | Video dersten not (YouTube transkripti, resim içinde resim) | YOK | Gömülü YouTube oynatıcı + kayan pencere WEB; transkript CORS/API | WEB (oynatıcı) + SUNUCU (transkript) | M |
| 4.8 | Web kırpıcı | YOK | Safari paylaşım uzantısı gerekir | KABUK | M |
| 4.9 | Form doldurma ve imza | KISMEN | PDF form doldurma (`pdfbag.js`, v123) + **kayıtlı imza v124** (`imza.js`: bir kez çiz, her sayfaya koy). **Eksik:** değer PDF dosyasına form alanı olarak yazılmıyor | WEB | S |
| 4.10 | Sözlükte kelime anlamı | YOK | iOS sistem sözlüğü (UIReferenceLibraryViewController) ya da dış API | KABUK / SUNUCU | S |
| 4.11 | PDF'ten nota sürükleme, kaynağa geri bağlantı | VAR | Kement › Görüntü › **başka sayfaya gönder** + kaynağa bağlantı (`editor.js`, v123) | — | — |
| 4.12 | Bilgi kartları ve aralıklı tekrar | VAR | `kartlar.js` + `tekrar.js` (SM-2): ezber örtüleri kendiliğinden kart, elle soru/cevap kartı; veri defterde (v123) | — | — |
| 4.13 | Matematik (çözme, grafik, LaTeX) | YOK | LaTeX gösterimi (KaTeX vendor) WEB; çözme/grafik daha ağır | WEB (LaTeX) + SUNUCU (çözme) | M |
| 4.14 | Pomodoro | VAR | `pomodoro.js`, `editor.js` 816–817 (v118) | — | — |
| 4.15 | İyi çeviri (90+ dil, alan seçerek) | KISMEN | 11 dil, MyMemory + Google yedek (`ceviri.js` 10, 24). **Eksik:** dil sayısı, alan seçimi, kalite | KABUK (Apple Translation) / SUNUCU | M |
| 4.16 | Topluluk not paylaşımı | YOK | — | SUNUCU + İŞ | L |
| 4.17 | Sınav pratiği kursları | YOK | — | İŞ + SUNUCU | L |

## 5. Ses ve medya (10)

| # | Özellik | Durum | Kanıt / eksik | Yol | Emek |
|---|---|---|---|---|---|
| 5.1 | Sesle eşli not | VAR | `editor.js` 1518–1519 strokeEtiketi/soluk, 4465 MediaRecorder (v101) | — | — |
| 5.2 | Canlı transkript, transkriptte arama | KISMEN | **v124** (`ses.js`): kayıt sırasında canlı yazı (webkitSpeechRecognition) + transkriptte arama. **Eksik:** güvenilir/çevrimdışı tanıma (iOS'ta kayıtla tanıma çakışabilir; SFSpeechRecognizer) | KABUK | M |
| 5.3 | Kayıttan özet | YOK | Yapay zekâ | SUNUCU + İŞ | M |
| 5.4 | Oynatma hızı | VAR | `editor.js` 4274–4279 (v119) | — | — |
| 5.5 | MP3 içe/dışa aktarma, kaydı çizime bağlama | VAR | Çizime bağlama (5.1) + **ses dosyası içe aktarma ve kaydı paylaşma v124** (`ses.js`) | — | — |
| 5.6 | Video ekleme | YOK | — | WEB | M |
| 5.7 | Apple Watch kayıt | YOK | — | KABUK | L |
| 5.8 | Kilit ekranında kayıt göstergesi | YOK | Live Activity | KABUK | M |
| 5.9 | Arka planda kaydın sürmesi | YOK | Web'de uygulama arka plana gidince kayıt kesilir | KABUK | M |
| 5.10 | Stok görseller | YOK | Unsplash/Pexels API anahtarı ve atıf | SUNUCU + İŞ | S |

## 6. Arama ve el yazısı (8)

| # | Özellik | Durum | Kanıt / eksik | Yol | Emek |
|---|---|---|---|---|---|
| 6.1 | Tüm defterlerde el yazısı arama | YOK | Tanıma gerekir | KABUK | L |
| 6.2 | El yazısını metne çevirme | YOK | Tanıma gerekir (YAPILACAKLAR "Yalnız native") | KABUK | M |
| 6.3 | Yazarken canlı çeviri / karışık giriş | KISMEN | Çeviri penceresi: klavye ya da Scribble ile yazarken çevrilir (`editor.js` 55). **Eksik:** tuvaldeki el yazısında | KABUK | M |
| 6.4 | Taranmış PDF ve görselde metin arama (OCR) | YOK | Vision (KABUK) ya da ağır tesseract.js (WEB L, Türkçe modeli büyük) | KABUK | M |
| 6.5 | Defter içinde metin arama | VAR | `arama.js` 35 openNotebookSearch: yazı kutusu, yapılacak, PDF metni, yer işareti (v98) | — | — |
| 6.6 | Kütüphanede içerik arama | VAR | `library.js` 55–61 yazı önbelleği (v99) | — | — |
| 6.7 | Doğal dille arama | YOK | — | SUNUCU | M |
| 6.8 | Kişisel sözlük | YOK | Tanımaya bağlı | KABUK | S |

## 7. Düzen ve gezinme (12)

| # | Özellik | Durum | Kanıt / eksik | Yol | Emek |
|---|---|---|---|---|---|
| 7.1 | Etiketler | VAR | `library.js` 20, 75, 898 (v99) | — | — |
| 7.2 | Akıllı klasörler | VAR | Etiket/tarih/favori kuralı (`kutuphane-kurallari.js`, `library.js`; v123) | — | — |
| 7.3 | İç içe klasör | VAR | `library.js` 696 ağaç seçici, 852 Yeni Alt Klasör (v120) | — | — |
| 7.4 | Favoriler, son açılanlar, geçmiş, ana sayfa | VAR | **Favoriler / Son Açılanlar** görünümü (`library.js`, v123); son açılanlar 8 sınırı (`editor.js` 108) | — | — |
| 7.5 | İçindekiler tablosu | VAR | `icindekiler.js` paneli: sayfa başlıkları, yer işaretleri, PDF içindekileri (v123) | — | — |
| 7.6 | Sayfa ve defter arası bağlantı | VAR | `editor.js` 1873, 1919 baglantiPenceresi (v119) | — | — |
| 7.7 | Dışa aktarılan PDF'te bağlantıların çalışması | VAR | `export.js` 118, 249–250 (v119) | — | — |
| 7.8 | Kayıtlı görünüm yer imleri / animasyonlu sunum | VAR | `gorunumler.js` (v124): yakınlık + nokta kaydı, Sunum (odak + tam ekran + lazer, sayfa ya da görünüm görünüm) | — | — |
| 7.9 | Çoklu seçim, toplu taşıma, sıralama, liste görünümü | VAR | Liste/raf görünümü + **çoklu seçim, toplu taşı/etiketle/favori/çöpe at, sıralama** (`library.js`, `kutuphane-kurallari.js`; v123) | — | — |
| 7.10 | Defterler arası hızlı geçiş | VAR | Defter sekmeleri (`editor.js` 466–471, v119), Açık Defterler (420) | — | — |
| 7.11 | Tek dokunuşla hızlı not | VAR | Rafta hızlı not düğmesi (`library.js` 194) + manifest `shortcuts` (v123). Sınır: iOS'ta manifest kısayolu çalışmaz | — | — |
| 7.12 | Takvim entegrasyonu | YOK | Gerçek entegrasyon EventKit; web'de en fazla .ics | KABUK | M |

## 8. Eşitleme, yedek, paylaşım (10)

| # | Özellik | Durum | Kanıt / eksik | Yol | Emek |
|---|---|---|---|---|---|
| 8.1 | iCloud eşitleme | YOK | — | KABUK (+SUNUCU) | L |
| 8.2 | Otomatik yedek | KISMEN | Cihazda otomatik sürüm kopyası (`surum.js` 3, 20 dk / 20 kopya), elle JSON yedek (`backup.js`) + hatırlatma. **Eksik:** cihaz dışına otomatik yedek | KABUK (iCloud Drive / Dosyalar) | M |
| 8.3 | Sürüm geçmişi | VAR | `surum.js`, `library.js` 897 (v100) | — | — |
| 8.4 | Dışa aktarma biçimleri (vektör PDF, PNG, PPT, SVG, Word) | KISMEN | PDF (görüntü), PNG, JPG + **vektör PDF ve tek sayfa SVG v124** (`vektor-pdf.js`, `export.js`; "Keskin PDF"). **Eksik:** PPT/Word | WEB | L |
| 8.5 | Sayfa aralığıyla dışa aktarma | VAR | `export.js` 55–59 | — | — |
| 8.6 | Yazdırma | VAR | `export.js` 139–169, `editor.js` 827 (v120) | — | — |
| 8.7 | Paylaşılabilir web bağlantısı | YOK | — | SUNUCU | M |
| 8.8 | E-postayla içe aktarma | YOK | — | SUNUCU | M |
| 8.9 | Zip/klasörle toplu içe aktarma | VAR | Kütüphane + › Dosyadan İçe Aktar: zip (ZIP64) içindeki PDF/görsel/md, ilerleme + durdurma (`ice-aktar.js`, `zip.js`, v124) | — | — |
| 8.10 | Evernote | VAR | .enex içe aktarma (akışla, görseller, yapılacaklar; `ice-aktar.js`, v124) | — | — |

## 9. İş birliği (6)

| # | Özellik | Durum | Kanıt / eksik | Yol | Emek |
|---|---|---|---|---|---|
| 9.1 | Gerçek zamanlı ortak düzenleme | YOK | — | SUNUCU | L |
| 9.2 | Sayfaya yorum | KISMEN | **Yerel yorumlar v124** (`yorumlar.js`: numaralı iğne, Çözüldü, Yorumlar levhası, PDF'te açılır not). **Eksik:** iş birliği (başkasıyla yorumlaşma) | SUNUCU | M |
| 9.3 | Salt okunur paylaşım | YOK | Şimdilik PDF dışa aktarma | SUNUCU | M |
| 9.4 | Uzaktan imleç | YOK | — | SUNUCU | L |
| 9.5 | Sınıf klasörleri | YOK | — | SUNUCU + İŞ | L |
| 9.6 | FaceTime (SharePlay) | YOK | — | KABUK | L |

## 10. Yapay zekâ (8)

| # | Özellik | Durum | Kanıt / eksik | Yol | Emek |
|---|---|---|---|---|---|
| 10.1 | Sayfa/defter özeti | YOK | Tanıma + LLM | SUNUCU + İŞ | M |
| 10.2 | Notlarla sohbet | YOK | — | SUNUCU + İŞ | L |
| 10.3 | Otomatik quiz/bilgi kartı | YOK | 4.12 bilgi kartı altyapısına bağlanır | SUNUCU + İŞ | M |
| 10.4 | Terim açıklama / ödev yardımı | YOK | — | SUNUCU + İŞ | M |
| 10.5 | Notlarımı tamamla | YOK | — | SUNUCU + İŞ | M |
| 10.6 | Zihin haritası üretme | YOK | — | SUNUCU + İŞ | M |
| 10.7 | Çizimden sticker üretme | KISMEN | Çizimi çıkartma yapma: Kement › Görüntü › Sayfaya Ekle (`editor.js` 1700–1732), fotoğraftan çıkartma (`stickermaker.js`). **Eksik:** yapay zekâyla stilize çıkartma | SUNUCU + İŞ | M |
| 10.8 | Metin araçları (kısalt, genişlet, ton) | YOK | — | SUNUCU + İŞ | S |

## 11. Kişiselleştirme ve mağaza (7)

| # | Özellik | Durum | Kanıt / eksik | Yol | Emek |
|---|---|---|---|---|---|
| 11.1 | Uygulama içi mağaza | YOK | IAP | KABUK + İŞ | L |
| 11.2 | Aylık yeni içerik | YOK | — | İŞ | — |
| 11.3 | Sanatçı koleksiyonları | YOK | — | İŞ | — |
| 11.4 | Etsy planlayıcı uyumu (köprülü PDF) | VAR | PDF içi köprüler tıklanıyor (4.2 ile aynı iş, `pdfbag.js`; v123) | — | — |
| 11.5 | Araç çubuğunu düzenleme / alta-yana taşıma | YOK | Yalnız çubuk rengi ve kalem kutusunu gizleme | WEB | M |
| 11.6 | Binlerce sticker/washi/çerçeve/başlık paketi | KISMEN | Emoji çıkartma, post-it, desenli bant, kendi çıkartmam + **paket altyapısı v124** (`paketler.js`: zip ya da çoklu görsel içe aktarma). **Eksik:** paket içeriği | İŞ | S |
| 11.7 | Uygulama içi eğitim ve ipuçları | VAR | `ipucu.js` ilk kullanım baloncukları (Kement › Düzenle dahil), Ayarlar › İpuçları'ndan yeniden (v123) | — | — |

## 12. Platform (17)

| # | Özellik | Durum | Kanıt / eksik | Yol | Emek |
|---|---|---|---|---|---|
| 12.1 | Pencil çift dokunma | YOK | — | KABUK | S |
| 12.2 | Pencil Pro sıkma | YOK | — | KABUK | S |
| 12.3 | Pencil Pro namlu döndürme | YOK | — | KABUK | M |
| 12.4 | Hover önizleme | VAR | Havadaki Pencil'da uç önizlemesi (`ink.js` 36 HOVER_UCLARI, 825), ayardan kapatılır (v123) | — | — |
| 12.5 | Scribble | VAR | Yazı kutusu contenteditable (`editor.js` 307–309), tablo hücresi, çeviri penceresi (55) | — | — |
| 12.6 | Split View / Stage Manager / çoklu pencere | KISMEN | Uygulama içi Yan Yana (`split.js`). **Eksik:** sistem çoklu penceresi (kabukta çoklu sahne) | KABUK | M |
| 12.7 | Sistem sürükle-bırak (içeri/dışarı) | YOK | `drop` dinleyicisi yok. İçeri (görsel/PDF bırakma) WEB; dışarı sürükleme sınırlı | WEB | M |
| 12.8 | Dosyalar "Birlikte Aç" | YOK | Belge türü kaydı | KABUK | S |
| 12.9 | Paylaşım uzantısı | YOK | — | KABUK | M |
| 12.10 | Kısayollar / Siri | YOK | App Intents | KABUK | M |
| 12.11 | Widget | YOK | — | KABUK | M |
| 12.12 | Spotlight | YOK | — | KABUK | S |
| 12.13 | iPhone ve Mac uygulaması | YOK | Kabuk yalnız iPad (v113); iPhone yerleşimi web işi de ister | KABUK + İŞ | L |
| 12.14 | Katlanabilir iPhone | YOK | 12.13'e bağlı | KABUK | M |
| 12.15 | Klavye kısayolları | VAR | **v124** (`kisayol.js`): araçlar, sayfa, yakınlaştırma, düzen, ok tuşları; ⌘/ ve ⌘ basılı tutunca kısayol listesi; Türkçe F'de e.key | — | — |
| 12.16 | Harici ekran / sunum modu | YOK | Lazer var; ikinci ekran için native gerekir | KABUK | M |
| 12.17 | Liquid Glass görünümü | KISMEN | Buzlu cam çubuk ve paneller (v114, v116). Gerçek sistem malzemesi native | KABUK | M |

## 13. Erişilebilirlik ve dil (4)

| # | Özellik | Durum | Kanıt / eksik | Yol | Emek |
|---|---|---|---|---|---|
| 13.1 | Sağdan sola | YOK | — | WEB | M |
| 13.2 | Çok dilli arayüz | YOK | Bütün metinler Türkçe gömülü; `index.html` lang="tr" | WEB | L |
| 13.3 | Dikte / yaz / konuş karışık giriş | VAR | Sesle yaz, klavye, Scribble + **Sesli Oku v124** (speechSynthesis, `ses.js`) | — | — |
| 13.4 | VoiceOver ve büyük yazı | KISMEN | ~150 aria-label (editor 63, panels 43, library 17). **Eksik:** dinamik yazı boyu, tuvaldeki içerik için erişilebilir metin, odak sırası denetimi | WEB | M |

## 14. Gizlilik (3)

| # | Özellik | Durum | Kanıt / eksik | Yol | Emek |
|---|---|---|---|---|---|
| 14.1 | Defter kilidi (şifre, Face ID) | KISMEN | 4–6 haneli kod, PBKDF2 özeti, gizlilik kapağı (`kilit.js` 1–10, v119). **Eksik:** Face ID (KABUK), gerçek şifreleme (WEB M) | KABUK + WEB | M |
| 14.2 | Gizlilik beyanı | KISMEN | Taslak `docs/app-store-hazirlik.md` §1; `privacy.html` yok, metin onayı kullanıcıda | WEB + İŞ | S |
| 14.3 | Kurumsal uyum | YOK | — | İŞ | — |

## 15. Diğer (5)

| # | Özellik | Durum | Kanıt / eksik | Yol | Emek |
|---|---|---|---|---|---|
| 15.1 | Odak modu | VAR | `editor.js` 364 odakModu (v94) | — | — |
| 15.2 | Okuma modu | VAR | `editor.js` 305, 2445 okumaModu (v99) | — | — |
| 15.3 | Daktilo belge türü | VAR | `daktilo.js` (v124): klavyeyle yazılan metin sayfalara akar | — | — |
| 15.4 | Tavsiye programı | YOK | — | İŞ + SUNUCU | M |
| 15.5 | Tek seferlik satın alma | YOK | IAP; model kararı kullanıcıda (`docs/app-store-hazirlik.md` §5) | KABUK + İŞ | M |

---

## Durum sayısı (kategori bazında, v124)

| Kategori | VAR | KISMEN | YOK |
|---|---|---|---|
| Yazma ve kalemler (15) | 9 | 2 | 4 |
| Şekil, seçim, düzenleme (17) | 11 | 3 | 3 |
| Sayfa ve şablonlar (11) | 8 | 1 | 2 |
| PDF ve ders (17) | 7 | 3 | 7 |
| Ses ve medya (10) | 3 | 1 | 6 |
| Arama ve el yazısı (8) | 2 | 1 | 5 |
| Düzen ve gezinme (12) | 11 | 0 | 1 |
| Eşitleme, yedek, paylaşım (10) | 5 | 2 | 3 |
| İş birliği (6) | 0 | 1 | 5 |
| Yapay zekâ (8) | 0 | 1 | 7 |
| Kişiselleştirme ve mağaza (7) | 2 | 1 | 4 |
| Platform (17) | 3 | 2 | 12 |
| Erişilebilirlik ve dil (4) | 1 | 1 | 2 |
| Gizlilik (3) | 0 | 2 | 1 |
| Diğer (5) | 3 | 0 | 2 |
| **Toplam (150)** | **65** | **21** | **64** |

Not: VAR'ların çoğu `[i]` — canlıda ama iPad'de kullanıcı denemesi bekliyor (YAPILACAKLAR "iPad'de denenmesi gerekenler").

---

## Web'de yapılabilir ve YOK/KISMEN olanlar

Paketler **dosya bazında** ayrıldı: aynı dalgada paralel çalışan ajanlar aynı dosyaya dokunmasın.
`panels.js` ve `editor.js` ortak dosyalar: her paket yalnız kendi bölümüne dokunur (aşağıda yazılı);
**editor.js'e esas dokunan paket (P2) aynı anda tek ajan** olmalı. `store.js`'e yeni alan ekleyen paketler
yalnız kendi alanını ekler (migrateNotebook'a dokunmadan önce birbirini beklemeli).

### P1 — Kalem paketi (`ink.js`, `yumusatma.js`, `duzenle.js`; `panels.js` yalnız penPanel/eraserPanel/selectionPanel bölümü; `store.js` TOOLS)
| Madde | Ne | Emek |
|---|---|---|
| 1.1 + 1.3 | Kaligrafi ucu (uç açısı + kontrast) **— YAPILDI v123** · sulu boya, sim, yağlı boya **— YAPILDI v124** | S + M |
| 1.14 | Tahmini noktalar / `desynchronized` tuval denemesi (Safari'de ölç) **— YAPILDI v124** (tahmini uç; Safari'de getPredictedEvents yok → iPad'de kapalı, kalan KABUK) | S |
| 12.4 | Hover önizleme: havadaki Pencil'da uç/renk/boy halkası **— YAPILDI v123** | S |
| 2.5 | Kement seçimini türe göre süz (mürekkep / fosforlu / şekil / nesne) **— YAPILDI v123** | S |
| 2.4 | Kement seçimini yatay/dikey çevir **— YAPILDI v123** | S |
| 1.9 | Yazıyı yeniden dizme (kelimeleri genişliğe göre satıra akıt; `duzenle.js` kelime çözümlemesi hazır) **— YAPILDI v124** (Kement › Düzenle › Yeniden Diz) | M |

### P2 — Nesne/seçim/tuval paketi (`editor.js`, `pagerender.js`, `stickermaker.js`, `tablo.js`; `panels.js` yalnız shapesPanel/stickerPanel/textPanel)
Tek ajan, sırayla (editor.js 275 KB, bölünemez).
| Madde | Ne | Emek |
|---|---|---|
| 12.15 | Klavye kısayolları genişletme (`onKey`, 4857) **— YAPILDI v124** | S |
| 3.3 | Yakınlaştırma ön ayarları (%100, genişliğe sığdır) ve dört sayfa görünümü **— YAPILDI v124** | S |
| 2.10 | Cetvelde cm/mm ölçeği ve uzunluk ölçümü **— YAPILDI v124** (cm/inç + uzunluk; alan ölçümü yok) | S |
| 2.11 (parça) | Görsel saydamlığı, dikdörtgen kırpma **— YAPILDI v124** | S |
| 2.12 | Sembol/şekil kitaplığı (ok çeşitleri, akış şeması, bilim sembolleri) **— YAPILDI v124** | S |
| 4.9 (imza) | Kayıtlı imza damgası **— YAPILDI v124** | S |
| 2.3 | Hizalama kılavuzları, eşit aralık, ızgaraya yapışma **— YAPILDI v124** | M |
| 2.16 | Nesneyi sayfalar arası sürükleme **— YAPILDI v124** | M |
| 2.14 | Zengin metin kutusu (liste, girinti, vurgulama, kod bloğu, kayıtlı stil) | M |
| 2.15 | Metnin resmin çevresinden akması (`pagerender.js` + yazı kutusu) | M |
| 2.2 | Akıllı bağlayıcılar | M |
| 12.7 | Sistem sürükle-bırak (içeri: görsel/PDF/ses bırakma) | M |
| 1.12 | Büyüteç penceresi (Zoom Box) | M |
| 2.11 (parça) | Belge düzeltme (perspektif) | M |
| 5.6 | Video ekleme (nesne türü) | M |
| 11.5 | Araç çubuğunu düzenleme / alta-yana taşıma | M |

### P3 — Kütüphane paketi (`library.js`, `folders.js`, `manifest.webmanifest`; `store.js` yalnız defter listesi/sıralama)
| Madde | Ne | Emek |
|---|---|---|
| 7.11 | Tek dokunuşla hızlı not (+ manifest `shortcuts`) **— YAPILDI v123** | S |
| 7.4 | Favoriler ve Son Açılanlar görünümü (kenar listesinde) **— YAPILDI v123** | S |
| 7.2 | Akıllı klasörler (etiket/tarih/favori kuralı) **— YAPILDI v123** | S |
| 7.9 | Çoklu seçim, toplu taşı/sil/etiketle, sıralama seçeneği **— YAPILDI v123** | M |

### P4 — PDF paketi (`paper.js` yalnız PDF.js işlevleri ~360+; `arama.js`; `editor.js` yalnız metin katmanı 1478–1493 ve bağlantı katmanı — P2 ile aynı dalgada çalışacaksa önce P4 bitsin)
| Madde | Ne | Emek |
|---|---|---|
| 4.2 + 11.4 | PDF içi bağlantılar (getAnnotations → mevcut bağlantı katmanı); Etsy planlayıcıları çalışır **— YAPILDI v123** | S |
| 4.1 | PDF metin seçiminden Vurgula / Altını Çiz / Üstünü Çiz **— YAPILDI v123** | S |
| 4.11 | Kement görüntüsünü başka sayfa/deftere gönder + "kaynağa git" bağlantısı **— YAPILDI v123** | S |
| 4.9 (form) | PDF form alanlarını doldurma (pdf.js annotation katmanı) **— YAPILDI v123** (değer yazı nesnesi; PDF dosyasına alan olarak yazılmıyor) | M |

### P5 — Şablon ve sayfa paketi (`paper.js` yalnız şablon çizimi ~1–300; `addpage.js`; `pages.js`; `store.js` PAGE_SIZES/PAPER_STYLES/resizePage)
| Madde | Ne | Emek |
|---|---|---|
| 3.7 | Özel sayfa ölçüsü (en × boy) **— YAPILDI v123** | S |
| 3.5 | Şablon çizgi aralığı/rengi/kalınlığı **— YAPILDI v123** | S |
| 4.4 | Başka defterden sayfa kopyala/taşı (Sayfalar ızgarası) **— YAPILDI v123** | S |
| 3.4 | Kanban + yeni şablonlar (içerik sayısı İŞ) **— YAPILDI v123** (Kanban + 4 yeni, toplam 19; sayı İŞ) | M |
| 3.6 | Otomatik tarihli köprülü planlayıcı (bağlantı altyapısı hazır) **— YAPILDI v123** | M |
| 3.8 | Kenar boşluğu, PDF yanına not alanı **— YAPILDI v123** (yalnız PDF/şablon görselli sayfalarda) | M |
| 3.10 | Sayfa içinde alt sayfa **— YAPILDI v124** | M |

### P6 — Ses paketi (`editor.js` ses bölümü ~4270–4500 → önce yeni `web/js/ses.js` modülüne taşınmalı; yoksa P2 ile sırayla)
| Madde | Ne | Emek |
|---|---|---|
| 5.5 | Ses dosyası içe aktarma (ses notu) ve kaydı dosya olarak paylaşma **— YAPILDI v124** | S |
| 13.3 | Sesli okuma (speechSynthesis) — yazı kutusu/PDF seçimi **— YAPILDI v124** | S |
| 5.2 | Kayıt sırasında canlı transkript + transkriptte arama (web denemesi; kabukta SFSpeechRecognizer) **— YAPILDI v124** | M |

### P7 — Dışa/içe aktarma paketi (`export.js`, `backup.js`, yeni `web/js/ice-aktar.js`; `library.js`'e yalnız menü girişi — P3 ile sırayla)
| Madde | Ne | Emek |
|---|---|---|
| 4.6 (MD) | Markdown içe aktarma → yazı kutulu sayfalar **— YAPILDI v124** | S |
| 8.4 | Vektör PDF ve SVG dışa aktarma **— YAPILDI v124** | M |
| 8.9 | Zip / çoklu dosya toplu içe aktarma **— YAPILDI v124** | M |
| 8.10 | Evernote .enex içe aktarma **— YAPILDI v124** | M |

### P8 — Yeni modüller (yeni dosyalar, çakışma az; `editor.js`'e tek giriş noktası)
| Madde | Ne | Emek |
|---|---|---|
| 11.7 | İlk açılış ipuçları / eğitim (`ipucu.js`) **— YAPILDI v123** | S |
| 7.5 | Defter içindekiler paneli (başlık/yer işaretinden) **— YAPILDI v123** | S |
| 11.6 | Çıkartma/washi paket altyapısı (içerik İŞ) **— YAPILDI v124** | S |
| 14.2 | `privacy.html` (metin onayı kullanıcıda) — kaldı (dalga 1 planındaydı, yapılmadı; `web/privacy.html` yok) | S |
| 4.12 | Bilgi kartları + aralıklı tekrar (`kartlar.js`) **— YAPILDI v123** | M |
| 4.13 | LaTeX gösterimi (KaTeX vendor) | M |
| 7.8 | Kayıtlı görünümler / sunum **— YAPILDI v124** | M |
| 4.7 (oynatıcı) | Gömülü video + kayan oynatıcı (transkript SUNUCU) | M |
| 9.2 | Yerel sayfa yorumları **— YAPILDI v124** | M |
| 15.3 | Daktilo belge türü **— YAPILDI v124** | M |
| 14.1 (şifreleme) | Kilitli defteri gerçekten şifreleme (WebCrypto) | M |

### P9 — Büyük/yatay işler (en son, tek başına; birçok dosyaya dokunur)
| Madde | Ne | Emek |
|---|---|---|
| 13.4 | VoiceOver ve dinamik yazı boyu denetimi (css + aria) | M |
| 13.1 | Sağdan sola | M |
| 13.2 | Çok dilli arayüz (bütün metinleri çeviri tablosuna taşıma) | L |
| 2.9 | Katmanlar + ana katman (veri modeli) | L |
| 3.1 + 3.2 | Sonsuz tuval + mini harita | L |

---

## Önerilen sıra

**Dalga 1 — BİTTİ, v123 (cccec25, 2 Ara):** P1 (2.5, 2.4, 12.4, 1.1+1.3 kaligrafi + çizgi yolu önbelleği), P4 (4.2+11.4, 4.1, 4.11, 4.9 form), P3 (7.11, 7.4, 7.2, 7.9), P5 (3.7, 3.5, 4.4, 3.4, 3.6, 3.8), P8 (7.5, 11.7, 4.12). Plandan yapılmayanlar: 1.14 düşük gecikme, 14.2 `privacy.html`, P2'nin S'leri (12.15, 3.3, 2.10, 2.11 saydamlık, 2.12, 4.9 imza) — hepsi Dalga 2'ye.

**Dalga 2 — büyük kısmı BİTTİ, v124 (841ff13, 3 Ara):** P6 (ses.js'e taşıma, 5.5, 13.3, 5.2), P8 (9.2, 7.8, 3.10, 11.6, 15.3), P2 S'ler + 2.3, 2.16, P7 (4.6, 8.4, 8.9, 8.10), P1 (sulu/yağlı/sim, 1.9, 1.14 tahmini uç). **Kalanlar:** P2 M'leri (2.14, 2.15, 2.2, 12.7, 1.12, belge düzeltme, 5.6, 11.5), P8 (14.2 `privacy.html`, 4.13 LaTeX, 4.7 oynatıcı, 14.1 şifreleme). Aşağıdaki ilk plan kayıt için duruyor:
- **P2** (tek ajan, editor.js): önce S'ler (12.15 kısayollar → 3.3 zoom ön ayarı/dört sayfa → 2.10 cetvel ölçeği → 2.11 saydamlık/kırpma → 2.12 sembol kitaplığı → 4.9 imza damgası), sonra M'ler (kılavuzlar → sayfalar arası sürükleme → zengin metin → resim çevresinde akış → bağlayıcılar → sürükle-bırak → büyüteç → belge düzeltme → video → araç çubuğu)
- **P6 ses** (önce ses.js'e taşıma): 5.5, 13.3, 5.2
- **P7 içe/dışa aktarma**: 4.6 Markdown, 8.4 vektör PDF/SVG, 8.9 zip, 8.10 Evernote
- **P5 M**: 3.10 alt sayfa (3.4 şablon sayısı İŞ)
- **P1**: sulu boya, sim, yağlı boya + 1.9 yeniden dizme + 1.14 düşük gecikme denemesi
- **P8**: 9.2 yerel sayfa yorumları, 7.8 kayıtlı görünümler; ayrıca P8'in kalanları: 14.2 `privacy.html`, 11.6 çıkartma paket altyapısı, 4.13 LaTeX, 4.7 video oynatıcı, 15.3 daktilo, 14.1 şifreleme

**Dalga 3 — büyük (L), tek tek:** P9 (erişilebilirlik → RTL → çok dilli arayüz → katmanlar → sonsuz tuval + mini harita).

**Web dışı kalanlar** (kabuk/sunucu/iş): el yazısı tanıma ailesi (1.10, 1.11, 1.15, 6.1–6.4, 6.8, Freenotes güzelleştirme) tek bir kabuk işi (Apple Vision/PencilKit tanıma) olarak planlanmalı; Pencil jestleri (12.1–12.3), Face ID, iCloud, paylaşım uzantısı/Birlikte Aç/Widget/Spotlight/Siri kabuk paketi; yapay zekâ (10.x), iş birliği (9.x), mağaza/IAP (11.1, 15.5) iş kararı ve sunucu ister.
