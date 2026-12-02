# Rakip listesi denetimi — bugünkü kodla (2 Ara, canlı v122)

Kaynak liste: 150 madde (https://claude.ai/artifact/4DXNBCSUMUHur7nEssLmfY). Listedeki "Bizde" sütunu
18 Kas'ta yazılmıştı (v100 civarı); bu denetim `web/js/*.js` kodu ve `takip/YAPILACAKLAR.md` sürüm
notlarıyla (v100 → v122) baştan yapıldı. Kod değiştirilmedi.

**Kural:** VAR = kodda çalışan bir yol gösterilebiliyor (çoğu `[i]`: canlıda, iPad denemesi bekliyor).
KISMEN = bir kısmı var, eksik yazılı. YOK = kodda yok.

**Yol:** WEB = PWA'da yapılabilir · KABUK = Capacitor kabuğunda native eklenti gerekir ·
SUNUCU = backend/hesap/eşitleme/ücretli API · İŞ = iş/içerik kararı.
**Emek:** S = yarım gün–1 gün · M = 2–4 gün · L = 1 hafta+.

**Özet:** VAR **32** · KISMEN **34** · YOK **84** (toplam 150).
YOK/KISMEN olup **web'de yapılabilen** (en az bir parçası WEB): **61** madde → aşağıda 9 paket
(kalan 57 YOK/KISMEN yalnız KABUK/SUNUCU/İŞ ile yapılabilir; 2.11 ve 4.9 iki pakete bölündü).

---

## 1. Yazma ve kalemler (15)

| # | Özellik | Durum | Kanıt / eksik | Yol | Emek |
|---|---|---|---|---|---|
| 1.1 | Yeni kalem tipleri (dolma, fırça, kaligrafi, sulu boya, sim, yağlı boya) | KISMEN | Dolma, fırça, desen, kurşun var (`store.js` TOOLS 70, `editor.js` CUBUK_TURU 134), Procreate fırçası (`procreate.js`). **Eksik:** kaligrafi, sulu boya, sim, yağlı boya | WEB | M |
| 1.2 | Eğimle gölgeleyen kurşun | VAR | `ink.js` 1217–1224 altitudeAngle/tiltX (v119) | — | — |
| 1.3 | Uç açısı ve kontrast (kaligrafi) | YOK | Kaligrafi ucu yok; 1.1 ile birlikte | WEB | S |
| 1.4 | Kesik ve noktalı çizgi | VAR | `panels.js` 146 CIZGI_TURLERI, `ink.js` 1542, 1584 (v119) | — | — |
| 1.5 | Seçici silgi (yalnız fosforlu / yalnız mürekkep) | VAR | `panels.js` 401 hedef, `ink.js` 671–672 (v99) | — | — |
| 1.6 | Basınca duyarlı silgi | VAR | `panels.js` 406 "Basınca göre boyut", `ink.js` 669 | — | — |
| 1.7 | Karalayarak silme | VAR | `ink.js` 534, `editor.js` 1513 (v103/v105) | — | — |
| 1.8 | Daire çizerek seçme | VAR | `ink.js` 577–636 halkaDene, `panels.js` 319 (v119) | — | — |
| 1.9 | El yazısını düzleştirme / güzelleştirme / yeniden dizme | KISMEN | Kement › Düzenle: yazı boyu, satır aralığı, çizgiye otur (`duzenle.js`, `panels.js` yaziPanel). **Eksik:** yeniden dizme (kelimeleri genişliğe göre satıra akıtma — geometrik, WEB M); stil güzelleştirme tanıma ister (KABUK) | WEB + KABUK | M |
| 1.10 | El yazısında yazım denetimi | YOK | Tanıma gerektirir | KABUK | L |
| 1.11 | El yazısını başka stile çevirme | YOK | Tanıma + stil sentezi (Freenotes kalanı, kabuğa bağlı) | KABUK | L |
| 1.12 | Büyüteç penceresi (Zoom Box) | YOK | — | WEB | M |
| 1.13 | Lazer işaretçi | VAR | `ink.js` 1035, `editor.js` 4140, `panels.js` 420 lazerPanel (v119) | — | — |
| 1.14 | Düşük gecikmeli mürekkep | KISMEN | `getCoalescedEvents` (`ink.js` 246, 278). **Eksik:** tahmini noktalar (getPredictedEvents — Safari desteği belirsiz), `desynchronized` tuval; gerçek düşük gecikme PencilKit | WEB (deneme) + KABUK | S |
| 1.15 | Kalemle emoji/sembol yazma | YOK | Emoji çıkartma paneli var (`editor.js` 3807 addEmojiSticker) ama kalemle çizileni emojiye çevirme tanıma ister | KABUK | M |

## 2. Şekil, seçim, düzenleme (17)

| # | Özellik | Durum | Kanıt / eksik | Yol | Emek |
|---|---|---|---|---|---|
| 2.1 | Güvenilir şekil tanıma | VAR | `ink.js` 1900 (çizgi, kırık çizgi, çokgen, dikdörtgen, elips), basılı tut tetikler (`ink.js` 8). Not: kullanıcı 2 Ara "basılı tutunca düz çizgi yok" dedi → [?] iPad'de üretilemedi | — | — |
| 2.2 | Akıllı bağlayıcılar / hızlı diyagram | YOK | Ok şekli var (`panels.js` 444 SHAPES) ama nesneye yapışan bağlayıcı yok | WEB | M |
| 2.3 | Hizalama kılavuzu, eşit aralık, ızgaraya yapışma | YOK | Yalnız cetvele yapışma (`editor.js` 1507 rulerSnap); nesne taşırken kılavuz yok | WEB | M |
| 2.4 | Aynalama | KISMEN | Foto/çıkartma/post-it yatay-dikey çevir (`editor.js` 2765–2766, 2817–2818). **Eksik:** kement seçimini (mürekkep) çevirme | WEB | S |
| 2.5 | Seçimi türe göre süzme | YOK | Seçim paneli (`panels.js` 482) süzgeçsiz | WEB | S |
| 2.6 | Dokunulan yere yapıştırma | VAR | `editor.js` 3749 pasteClipboard(konum), basılı tut › Yapıştır 4441 (v106) | — | — |
| 2.7 | Nesne kilitleme | VAR | `editor.js` 2764, 2816 kilitli (v119) | — | — |
| 2.8 | Gruplama | VAR | `editor.js` 1851 grubuCoz, 2730 grup taşıma (v119) | — | — |
| 2.9 | Katmanlar ve her sayfada görünen ana katman | YOK | Yalnız Öne Al / Arkaya Gönder (`panels.js` 492–493) | WEB | L |
| 2.10 | Ölçekli cetvel (uzunluk/alan) | KISMEN | Cetvel: numaralı çentik, açı göstergesi, taşı/döndür (`editor.js` 2100–2115). **Eksik:** cm/mm ölçeği, uzunluk/alan ölçümü | WEB | S |
| 2.11 | Resim düzenleyici (kırpma, maske, saydamlık, belge düzeltme, arka plan silme) | KISMEN | Şekilli/serbest kesme = maske (`stickermaker.js`, `editor.js` 3100 cikartmaYapNesneden), çerçeveli/çerçevesiz. **Eksik:** dikdörtgen kırpma tutamakları, saydamlık (S), belge düzeltme/perspektif (M), arka plan silme (KABUK Vision ya da ağır WEB modeli) | WEB + KABUK | M |
| 2.12 | Sembol ve şekil kitaplığı | KISMEN | 6 şekil (`panels.js` 444), emoji/İşaretler çıkartma sekmeleri (`panels.js` 857). **Eksik:** sembol/şekil kitaplığı (ok çeşitleri, bilim, akış şeması) | WEB | S |
| 2.13 | Tablolar | VAR | `tablo.js`, `editor.js` 3579 tabloMenusu (v120) | — | — |
| 2.14 | Zengin metin kutusu | KISMEN | Yazı tipi, boyut, renk (`editor.js` 3720 textStyleMenu), yapılacak kutusu (2849 toggleTodoMode). **Eksik:** madde/numaralı liste, girinti, kayıtlı stiller, vurgulama, kod bloğu, kelime bazında biçim | WEB | M |
| 2.15 | Metnin resmin çevresinden akması | YOK | — | WEB | M |
| 2.16 | Nesneyi sayfalar arasında sürükleme | YOK | Yalnız çift sayfada "iki sayfaya yay" (`editor.js` spreadObject) | WEB | M |
| 2.17 | Tıklanabilir web bağlantısı | VAR | `editor.js` 1873–1902 baglanti tur "web" (v119) | — | — |

## 3. Sayfa ve şablonlar (11)

| # | Özellik | Durum | Kanıt / eksik | Yol | Emek |
|---|---|---|---|---|---|
| 3.1 | Sonsuz tuval | YOK | Sayfa ölçüleri sabit (`store.js` 15 PAGE_SIZES) | WEB | L |
| 3.2 | Mini harita | YOK | Sonsuz tuvale bağlı; Kaydır modunda sayfa şeridi daha kolay ara çözüm | WEB | M |
| 3.3 | Dikey sürekli kaydırma, dört sayfa görünümü, yakınlaştırma ön ayarları | KISMEN | Kaydır modu (`editor.js` 407, 937; v122), kıstırarak yakınlaştırma. **Eksik:** dört sayfa (ızgara) görünümü, %/genişliğe sığdır ön ayarları | WEB | S |
| 3.4 | 150–200+ hazır şablon (Kanban dahil) | KISMEN | 14 hazır (`store.js` 52 PAPER_STYLES, çizim `paper.js`), Şablonlarım'a görsel/PDF eklenir (`addpage.js` 208). **Eksik:** Kanban, sayı (~14 vs 150+) | WEB + İŞ (içerik) | M |
| 3.5 | Şablon çizgisinin kalınlığı/rengi/aralığı | KISMEN | Sayfa rengi var (Sayfa Rengi, `editor.js` 795). **Eksik:** çizgi aralığı, rengi, kalınlığı | WEB | S |
| 3.6 | Otomatik tarihli köprülü planlayıcı | YOK | Haftalık/aylık şablon tarihsiz ve bağlantısız | WEB | M |
| 3.7 | Özel sayfa ölçüsü | KISMEN | 14 hazır ölçü (`store.js` 15), Sayfa Boyutu (`addpage.js` 159). **Eksik:** serbest en × boy | WEB | S |
| 3.8 | Kenar boşluğu ayarı, PDF yanına not boşluğu | YOK | Boyut değişince içerik sığdırılıyor ama sayfaya boş şerit eklenmiyor | WEB | M |
| 3.9 | Akıllı karanlık mod | VAR | `gorunum.js`, Ayarlar › Görünüm + "Koyu sayfa" (v120) | — | — |
| 3.10 | Sayfa içinde alt sayfa | YOK | — | WEB | M |
| 3.11 | Sayfayı temizleme komutu | VAR | `ink.js` 896 clearPage, `panels.js` 408, `editor.js` 4595 | — | — |

## 4. PDF ve ders (17)

| # | Özellik | Durum | Kanıt / eksik | Yol | Emek |
|---|---|---|---|---|---|
| 4.1 | PDF metnini seçme, metne oturan vurgu ve altı çizgi | KISMEN | Metin seçme/kopyala/çevir kipi (`editor.js` 306, 401, 1484–1493), fosforlu PDF satırına oturuyor (v96, v121). **Eksik:** seçimden tek dokunuşla "Vurgula / Altını Çiz / Üstünü Çiz" | WEB | S |
| 4.2 | PDF içindekiler ve PDF içi bağlantılar | KISMEN | İçindekiler: `paper.js` 576 pdfIcindekiler, `arama.js` 65. **Eksik:** PDF'teki bağlantı açıklamaları (getAnnotations) tıklanmıyor | WEB | S |
| 4.3 | PDF içinde metin arama | VAR | `arama.js` 4, 37; `paper.js` 560 pdfSayfaMetniAl | — | — |
| 4.4 | PDF birleştirme / başka belgeden sayfa çekme | KISMEN | Deftere başka PDF'in sayfaları eklenir (`editor.js` 3269 importFile, `addpage.js` 243). **Eksik:** başka defterden sayfa kopyalama/taşıma | WEB | S |
| 4.5 | Word/PowerPoint içe aktarma | YOK | Dönüştürme gerekir (sunucu ya da iOS'ta QuickLook/print-to-PDF) | SUNUCU / KABUK | L |
| 4.6 | Markdown içe aktarma, web sayfasını PDF'e çevirme | YOK | Markdown → yazı kutulu sayfalar WEB; web sayfası CORS nedeniyle web'de olmaz | WEB (MD) + SUNUCU/KABUK (web→PDF) | S / M |
| 4.7 | Video dersten not (YouTube transkripti, resim içinde resim) | YOK | Gömülü YouTube oynatıcı + kayan pencere WEB; transkript CORS/API | WEB (oynatıcı) + SUNUCU (transkript) | M |
| 4.8 | Web kırpıcı | YOK | Safari paylaşım uzantısı gerekir | KABUK | M |
| 4.9 | Form doldurma ve imza | YOK | İmza: kaydedilen imza çizimini damga olarak koyma (S); PDF form alanları (pdf.js annotation katmanı) M–L | WEB | M |
| 4.10 | Sözlükte kelime anlamı | YOK | iOS sistem sözlüğü (UIReferenceLibraryViewController) ya da dış API | KABUK / SUNUCU | S |
| 4.11 | PDF'ten nota sürükleme, kaynağa geri bağlantı | KISMEN | Kement › Görüntü › Sayfaya Ekle aynı sayfaya çıkartma koyar (`editor.js` 1700–1732). **Eksik:** başka sayfa/deftere gönderme ve otomatik "kaynağa git" bağlantısı (bağlantı altyapısı hazır, 1873) | WEB | S |
| 4.12 | Bilgi kartları ve aralıklı tekrar | YOK | Buzlu örtü (ezber bandı) temel olabilir (`ortu.js`) | WEB | M |
| 4.13 | Matematik (çözme, grafik, LaTeX) | YOK | LaTeX gösterimi (KaTeX vendor) WEB; çözme/grafik daha ağır | WEB (LaTeX) + SUNUCU (çözme) | M |
| 4.14 | Pomodoro | VAR | `pomodoro.js`, `editor.js` 816–817 (v118) | — | — |
| 4.15 | İyi çeviri (90+ dil, alan seçerek) | KISMEN | 11 dil, MyMemory + Google yedek (`ceviri.js` 10, 24). **Eksik:** dil sayısı, alan seçimi, kalite | KABUK (Apple Translation) / SUNUCU | M |
| 4.16 | Topluluk not paylaşımı | YOK | — | SUNUCU + İŞ | L |
| 4.17 | Sınav pratiği kursları | YOK | — | İŞ + SUNUCU | L |

## 5. Ses ve medya (10)

| # | Özellik | Durum | Kanıt / eksik | Yol | Emek |
|---|---|---|---|---|---|
| 5.1 | Sesle eşli not | VAR | `editor.js` 1518–1519 strokeEtiketi/soluk, 4465 MediaRecorder (v101) | — | — |
| 5.2 | Canlı transkript, transkriptte arama | YOK | Dikte için webkitSpeechRecognition var (`editor.js` 3651) ama kayıtla birlikte transkript yok. Web'de deneme yapılabilir; güvenilir/çevrimdışı olanı SFSpeechRecognizer | WEB (deneme) + KABUK | M |
| 5.3 | Kayıttan özet | YOK | Yapay zekâ | SUNUCU + İŞ | M |
| 5.4 | Oynatma hızı | VAR | `editor.js` 4274–4279 (v119) | — | — |
| 5.5 | MP3 içe/dışa aktarma, kaydı çizime bağlama | KISMEN | Çizime bağlama VAR (5.1). **Eksik:** ses dosyası içe aktarma (ses notu yapma) ve kaydı dosya olarak paylaşma | WEB | S |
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
| 7.2 | Akıllı klasörler | YOK | Etiket süzgeci var, kayıtlı kural (etiket/tarih/favori) yok | WEB | S |
| 7.3 | İç içe klasör | VAR | `library.js` 696 ağaç seçici, 852 Yeni Alt Klasör (v120) | — | — |
| 7.4 | Favoriler, son açılanlar, geçmiş, ana sayfa | KISMEN | Favori yıldız + favoriler önde (`library.js` 899, `store.js` 303), "Kaldığın yerden devam" şeridi (`library.js` 384–420). **Eksik:** Favoriler/Son Açılanlar görünümü (Son açılanlar satırı v104'te kaldırıldı) | WEB | S |
| 7.5 | İçindekiler tablosu | KISMEN | Yer işaretleri ve PDF içindekiler arama penceresinde listeleniyor (`arama.js` 56, 74). **Eksik:** defter için ayrı içindekiler sayfası/paneli | WEB | S |
| 7.6 | Sayfa ve defter arası bağlantı | VAR | `editor.js` 1873, 1919 baglantiPenceresi (v119) | — | — |
| 7.7 | Dışa aktarılan PDF'te bağlantıların çalışması | VAR | `export.js` 118, 249–250 (v119) | — | — |
| 7.8 | Kayıtlı görünüm yer imleri / animasyonlu sunum | YOK | — | WEB | M |
| 7.9 | Çoklu seçim, toplu taşıma, sıralama, liste görünümü | KISMEN | Liste/raf görünümü (`library.js` 127). **Eksik:** çoklu seçim, toplu taşı/sil/etiketle, sıralama seçeneği (ad/tarih/oluşturma) | WEB | M |
| 7.10 | Defterler arası hızlı geçiş | VAR | Defter sekmeleri (`editor.js` 466–471, v119), Açık Defterler (420) | — | — |
| 7.11 | Tek dokunuşla hızlı not | YOK | "+" menü açıyor (`library.js` 659); manifest kısayolu (shortcuts) yok | WEB | S |
| 7.12 | Takvim entegrasyonu | YOK | Gerçek entegrasyon EventKit; web'de en fazla .ics | KABUK | M |

## 8. Eşitleme, yedek, paylaşım (10)

| # | Özellik | Durum | Kanıt / eksik | Yol | Emek |
|---|---|---|---|---|---|
| 8.1 | iCloud eşitleme | YOK | — | KABUK (+SUNUCU) | L |
| 8.2 | Otomatik yedek | KISMEN | Cihazda otomatik sürüm kopyası (`surum.js` 3, 20 dk / 20 kopya), elle JSON yedek (`backup.js`) + hatırlatma. **Eksik:** cihaz dışına otomatik yedek | KABUK (iCloud Drive / Dosyalar) | M |
| 8.3 | Sürüm geçmişi | VAR | `surum.js`, `library.js` 897 (v100) | — | — |
| 8.4 | Dışa aktarma biçimleri (vektör PDF, PNG, PPT, SVG, Word) | KISMEN | PDF (sayfa başına JPEG, `export.js` 2, 252), PNG, JPG (78). **Eksik:** vektör PDF, SVG (WEB M); PPT/Word (L) | WEB | M |
| 8.5 | Sayfa aralığıyla dışa aktarma | VAR | `export.js` 55–59 | — | — |
| 8.6 | Yazdırma | VAR | `export.js` 139–169, `editor.js` 827 (v120) | — | — |
| 8.7 | Paylaşılabilir web bağlantısı | YOK | — | SUNUCU | M |
| 8.8 | E-postayla içe aktarma | YOK | — | SUNUCU | M |
| 8.9 | Zip/klasörle toplu içe aktarma | YOK | PDF tek tek seçiliyor (`library.js` 857) | WEB | M |
| 8.10 | Evernote | YOK | .enex dosyası çözülüp defter yapılabilir | WEB | M |

## 9. İş birliği (6)

| # | Özellik | Durum | Kanıt / eksik | Yol | Emek |
|---|---|---|---|---|---|
| 9.1 | Gerçek zamanlı ortak düzenleme | YOK | — | SUNUCU | L |
| 9.2 | Sayfaya yorum | YOK | Post-it var; yorum dizisi yok. Tek kişilik yerel yorum WEB'de yapılabilir, değeri iş birliğiyle gelir | WEB (yerel) + SUNUCU | M |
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
| 11.4 | Etsy planlayıcı uyumu (köprülü PDF) | KISMEN | PDF açılıyor ve üstüne yazılıyor; **PDF içi köprüler tıklanmıyor** (4.2 ile aynı iş) | WEB | S |
| 11.5 | Araç çubuğunu düzenleme / alta-yana taşıma | YOK | Yalnız çubuk rengi ve kalem kutusunu gizleme | WEB | M |
| 11.6 | Binlerce sticker/washi/çerçeve/başlık paketi | KISMEN | Emoji çıkartma, post-it, buzlu post-it, 5 desenli bant (`ortu.js`), kendi çıkartmam (`panels.js` 870). **Eksik:** paket altyapısı (WEB S) ve içerik (İŞ) | WEB + İŞ | S |
| 11.7 | Uygulama içi eğitim ve ipuçları | YOK | İlk açılış turu/ipucu kodu yok | WEB | S |

## 12. Platform (17)

| # | Özellik | Durum | Kanıt / eksik | Yol | Emek |
|---|---|---|---|---|---|
| 12.1 | Pencil çift dokunma | YOK | — | KABUK | S |
| 12.2 | Pencil Pro sıkma | YOK | — | KABUK | S |
| 12.3 | Pencil Pro namlu döndürme | YOK | — | KABUK | M |
| 12.4 | Hover önizleme | YOK | Havadaki Pencil yalnız lazer noktasını taşıyor (`ink.js` 228); uç önizlemesi yok | WEB | S |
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
| 12.15 | Klavye kısayolları | KISMEN | ⌘Z, ⇧⌘Z, ⌘F, ⌘., ←/→, ↑/↓ (`editor.js` 4857–4875). **Eksik:** araç seçme (kalem/silgi/kement), ⌘C/⌘V/⌘D, yeni sayfa, ⌘P, kısayol listesi | WEB | S |
| 12.16 | Harici ekran / sunum modu | YOK | Lazer var; ikinci ekran için native gerekir | KABUK | M |
| 12.17 | Liquid Glass görünümü | KISMEN | Buzlu cam çubuk ve paneller (v114, v116). Gerçek sistem malzemesi native | KABUK | M |

## 13. Erişilebilirlik ve dil (4)

| # | Özellik | Durum | Kanıt / eksik | Yol | Emek |
|---|---|---|---|---|---|
| 13.1 | Sağdan sola | YOK | — | WEB | M |
| 13.2 | Çok dilli arayüz | YOK | Bütün metinler Türkçe gömülü; `index.html` lang="tr" | WEB | L |
| 13.3 | Dikte / yaz / konuş karışık giriş | KISMEN | Sesle yaz (`editor.js` 3651), klavye, Scribble. **Eksik:** sesli okuma (speechSynthesis) | WEB | S |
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
| 15.3 | Daktilo belge türü | YOK | Yalnız metin içeren defter türü | WEB | M |
| 15.4 | Tavsiye programı | YOK | — | İŞ + SUNUCU | M |
| 15.5 | Tek seferlik satın alma | YOK | IAP; model kararı kullanıcıda (`docs/app-store-hazirlik.md` §5) | KABUK + İŞ | M |

---

## Durum sayısı (kategori bazında)

| Kategori | VAR | KISMEN | YOK |
|---|---|---|---|
| Yazma ve kalemler (15) | 7 | 3 | 5 |
| Şekil, seçim, düzenleme (17) | 6 | 5 | 6 |
| Sayfa ve şablonlar (11) | 2 | 4 | 5 |
| PDF ve ders (17) | 2 | 5 | 10 |
| Ses ve medya (10) | 2 | 1 | 7 |
| Arama ve el yazısı (8) | 2 | 1 | 5 |
| Düzen ve gezinme (12) | 5 | 3 | 4 |
| Eşitleme, yedek, paylaşım (10) | 3 | 2 | 5 |
| İş birliği (6) | 0 | 0 | 6 |
| Yapay zekâ (8) | 0 | 1 | 7 |
| Kişiselleştirme ve mağaza (7) | 0 | 2 | 5 |
| Platform (17) | 1 | 3 | 13 |
| Erişilebilirlik ve dil (4) | 0 | 2 | 2 |
| Gizlilik (3) | 0 | 2 | 1 |
| Diğer (5) | 2 | 0 | 3 |
| **Toplam (150)** | **32** | **34** | **84** |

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
| 1.1 + 1.3 | Kaligrafi ucu (uç açısı + kontrast), sulu boya, sim, yağlı boya | S + M |
| 1.14 | Tahmini noktalar / `desynchronized` tuval denemesi (Safari'de ölç) | S |
| 12.4 | Hover önizleme: havadaki Pencil'da uç/renk/boy halkası | S |
| 2.5 | Kement seçimini türe göre süz (mürekkep / fosforlu / şekil / nesne) | S |
| 2.4 | Kement seçimini yatay/dikey çevir | S |
| 1.9 | Yazıyı yeniden dizme (kelimeleri genişliğe göre satıra akıt; `duzenle.js` kelime çözümlemesi hazır) | M |

### P2 — Nesne/seçim/tuval paketi (`editor.js`, `pagerender.js`, `stickermaker.js`, `tablo.js`; `panels.js` yalnız shapesPanel/stickerPanel/textPanel)
Tek ajan, sırayla (editor.js 275 KB, bölünemez).
| Madde | Ne | Emek |
|---|---|---|
| 12.15 | Klavye kısayolları genişletme (`onKey`, 4857) | S |
| 3.3 | Yakınlaştırma ön ayarları (%100, genişliğe sığdır) ve dört sayfa görünümü | S |
| 2.10 | Cetvelde cm/mm ölçeği ve uzunluk ölçümü | S |
| 2.11 (parça) | Görsel saydamlığı, dikdörtgen kırpma | S |
| 2.12 | Sembol/şekil kitaplığı (ok çeşitleri, akış şeması, bilim sembolleri) | S |
| 4.9 (imza) | Kayıtlı imza damgası | S |
| 2.3 | Hizalama kılavuzları, eşit aralık, ızgaraya yapışma | M |
| 2.16 | Nesneyi sayfalar arası sürükleme | M |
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
| 7.11 | Tek dokunuşla hızlı not (+ manifest `shortcuts`) | S |
| 7.4 | Favoriler ve Son Açılanlar görünümü (kenar listesinde) | S |
| 7.2 | Akıllı klasörler (etiket/tarih/favori kuralı) | S |
| 7.9 | Çoklu seçim, toplu taşı/sil/etiketle, sıralama seçeneği | M |

### P4 — PDF paketi (`paper.js` yalnız PDF.js işlevleri ~360+; `arama.js`; `editor.js` yalnız metin katmanı 1478–1493 ve bağlantı katmanı — P2 ile aynı dalgada çalışacaksa önce P4 bitsin)
| Madde | Ne | Emek |
|---|---|---|
| 4.2 + 11.4 | PDF içi bağlantılar (getAnnotations → mevcut bağlantı katmanı); Etsy planlayıcıları çalışır | S |
| 4.1 | PDF metin seçiminden Vurgula / Altını Çiz / Üstünü Çiz | S |
| 4.11 | Kement görüntüsünü başka sayfa/deftere gönder + "kaynağa git" bağlantısı | S |
| 4.9 (form) | PDF form alanlarını doldurma (pdf.js annotation katmanı) | M |

### P5 — Şablon ve sayfa paketi (`paper.js` yalnız şablon çizimi ~1–300; `addpage.js`; `pages.js`; `store.js` PAGE_SIZES/PAPER_STYLES/resizePage)
| Madde | Ne | Emek |
|---|---|---|
| 3.7 | Özel sayfa ölçüsü (en × boy) | S |
| 3.5 | Şablon çizgi aralığı/rengi/kalınlığı | S |
| 4.4 | Başka defterden sayfa kopyala/taşı (Sayfalar ızgarası) | S |
| 3.4 | Kanban + yeni şablonlar (içerik sayısı İŞ) | M |
| 3.6 | Otomatik tarihli köprülü planlayıcı (bağlantı altyapısı hazır) | M |
| 3.8 | Kenar boşluğu, PDF yanına not alanı | M |
| 3.10 | Sayfa içinde alt sayfa | M |

### P6 — Ses paketi (`editor.js` ses bölümü ~4270–4500 → önce yeni `web/js/ses.js` modülüne taşınmalı; yoksa P2 ile sırayla)
| Madde | Ne | Emek |
|---|---|---|
| 5.5 | Ses dosyası içe aktarma (ses notu) ve kaydı dosya olarak paylaşma | S |
| 13.3 | Sesli okuma (speechSynthesis) — yazı kutusu/PDF seçimi | S |
| 5.2 | Kayıt sırasında canlı transkript + transkriptte arama (web denemesi; kabukta SFSpeechRecognizer) | M |

### P7 — Dışa/içe aktarma paketi (`export.js`, `backup.js`, yeni `web/js/ice-aktar.js`; `library.js`'e yalnız menü girişi — P3 ile sırayla)
| Madde | Ne | Emek |
|---|---|---|
| 4.6 (MD) | Markdown içe aktarma → yazı kutulu sayfalar | S |
| 8.4 | Vektör PDF ve SVG dışa aktarma | M |
| 8.9 | Zip / çoklu dosya toplu içe aktarma | M |
| 8.10 | Evernote .enex içe aktarma | M |

### P8 — Yeni modüller (yeni dosyalar, çakışma az; `editor.js`'e tek giriş noktası)
| Madde | Ne | Emek |
|---|---|---|
| 11.7 | İlk açılış ipuçları / eğitim (`ipucu.js`) | S |
| 7.5 | Defter içindekiler paneli (başlık/yer işaretinden) | S |
| 11.6 | Çıkartma/washi paket altyapısı (içerik İŞ) | S |
| 14.2 | `privacy.html` (metin onayı kullanıcıda) | S |
| 4.12 | Bilgi kartları + aralıklı tekrar (`kartlar.js`) | M |
| 4.13 | LaTeX gösterimi (KaTeX vendor) | M |
| 7.8 | Kayıtlı görünümler / sunum | M |
| 4.7 (oynatıcı) | Gömülü video + kayan oynatıcı (transkript SUNUCU) | M |
| 9.2 | Yerel sayfa yorumları | M |
| 15.3 | Daktilo belge türü | M |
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

**Dalga 1 — kolay ve etkisi büyük (S), paralel 5 ajan:**
- P3: 7.11 hızlı not, 7.4 favoriler/son açılanlar, 7.2 akıllı klasörler
- P4: 4.2 + 11.4 PDF içi bağlantılar (Etsy), 4.1 seçimden vurgula/altını çiz, 4.11 kaynağa bağlantı
- P1: 2.5 türe göre süzme, 2.4 kement çevirme, 12.4 hover, 1.3 + kaligrafi ucu
- P5: 3.7 özel ölçü, 3.5 çizgi ayarı, 4.4 başka defterden sayfa
- P8: 11.7 ipuçları, 7.5 içindekiler, 14.2 privacy.html
(P2'nin S'leri — 12.15 kısayollar, 3.3 zoom ön ayarı, 2.10 cetvel, 2.11 saydamlık, 2.12 kitaplık, imza — P4'ün editor.js metin katmanı değişikliği bittikten sonra aynı dalgada tek ajanla.)

**Dalga 2 — orta (M):**
- P2 M'leri sırayla (kılavuzlar → sayfalar arası sürükleme → zengin metin → resim çevresinde akış → bağlayıcılar → sürükle-bırak → büyüteç → belge düzeltme → video → araç çubuğu)
- P6 (önce ses.js'e taşıma) · P7 · P5 M'leri (Kanban, planlayıcı, kenar boşluğu, alt sayfa) · P3 7.9 çoklu seçim · P1 sulu boya/sim/yağlı boya + 1.9 yeniden dizme · P4 form doldurma · P8 M'leri (bilgi kartları, LaTeX, görünümler, video oynatıcı, yorum, daktilo, şifreleme)

**Dalga 3 — büyük (L), tek tek:** P9 (erişilebilirlik → RTL → çok dilli arayüz → katmanlar → sonsuz tuval + mini harita).

**Web dışı kalanlar** (kabuk/sunucu/iş): el yazısı tanıma ailesi (1.10, 1.11, 1.15, 6.1–6.4, 6.8, Freenotes güzelleştirme) tek bir kabuk işi (Apple Vision/PencilKit tanıma) olarak planlanmalı; Pencil jestleri (12.1–12.3), Face ID, iCloud, paylaşım uzantısı/Birlikte Aç/Widget/Spotlight/Siri kabuk paketi; yapay zekâ (10.x), iş birliği (9.x), mağaza/IAP (11.1, 15.5) iş kararı ve sunucu ister.
