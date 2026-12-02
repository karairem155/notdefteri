# App Store hazırlığı

Kabuğun kurulumu ve TestFlight'a yükleme adımları: `docs/app-store-kabuk.md`. Bu dosya mağaza başvurusunda doldurulacak alanları ve gönderimden önce kapanması gereken riskleri tutuyor (2 Ara 2026).

## 1. Gizlilik etiketleri (App Store Connect › App Privacy)

Uygulama hesap açtırmıyor, sunucusu yok, reklam ve analiz kodu yok. Defterler, görseller ve ses kayıtları yalnız cihazda (IndexedDB) duruyor.

Cihazdan çıkan tek veri **çeviri**: kullanıcı bir metni seçip "Çevir" dediğinde o metin `api.mymemory.translated.net`'e, o yanıt vermezse `translate.googleapis.com`'a gidiyor (`web/js/ceviri.js`). Kullanıcı kimliği, cihaz kimliği ya da konum gönderilmiyor.

Önerilen cevaplar:
- **Data Used to Track You:** Hayır.
- **Data Linked to You:** Yok.
- **Data Not Linked to You:** "User Content › Other User Content". Amaç: App Functionality (çevrilen metin).
- **Gizlilik politikası adresi zorunlu.** Gerçek durumu anlatan kısa bir sayfa yeterli: veriler cihazda kalır, çeviri metni çeviri servisine gider. GitHub Pages'te `privacy.html` olarak yayınlanabilir. Metni kullanıcı onaylamalı.

Çeviri Apple Translation'a geçerse (cihazda çeviri, iOS 18+) bu madde de kalkar. Bkz. 4. bölüm.

## 2. İzin metinleri (ios/App/App/Info.plist)

2 Ara'da eklendi. Bunlar olmadan iOS, mikrofona ya da kameraya ilk erişimde uygulamayı kapatıyor; inceleme de reddediyor.

| Anahtar | Neden |
|---|---|
| NSMicrophoneUsageDescription | sesli not, sesle yaz |
| NSSpeechRecognitionUsageDescription | sesle yaz |
| NSCameraUsageDescription | fotoğraf ekle › Fotoğraf Çek (dosya seçici kamerayı da öneriyor) |
| NSPhotoLibraryUsageDescription | fotoğraf ekle |
| NSPhotoLibraryAddUsageDescription | paylaşım sayfasından "Görüntüyü Kaydet" |

## 3. TestFlight'ta mutlaka denenecekler (kabukta web'den farklı davranabilir)

- [ ] **Sesle yaz:** `webkitSpeechRecognition` WKWebView'da bulunmayabilir (Safari'de var). Yoksa düğme gizlenmeli ya da yerel eklentiye (SFSpeechRecognizer) geçilmeli. Şu an yoksa ne oluyor, bakılacak.
- [ ] **Sesli not:** `getUserMedia` WKWebView'da iOS 14.3+ çalışıyor, izin penceresi çıkmalı.
- [ ] **Yazdır:** kabukta `window.print` yok sayılıp PDF paylaşımına düşülüyor (`export.js` yerliKabuk). Paylaşım sayfası açılıyor mu?
- [ ] **Yedekle / Dışa aktar:** `navigator.share` dosyalarla çalışıyor mu?
- [ ] **PDF.js** `.mjs` modülü `capacitor://` altında doğru MIME ile yükleniyor mu?
- [ ] **Çeviri** ağ isteği (CORS) kabuk kökeninden geçiyor mu?
- [ ] **Bölünmüş görünüm / Slide Over:** bütün yönler destekleniyor ve `UIRequiresFullScreen` yok, yani iPad çoklu görev zorunlu; dar genişlikte arayüz bozulmamalı.
- [ ] **Veri kalıcılığı:** IndexedDB kabukta uygulama kapsayıcısında; uygulama güncellemesinden sonra defterler duruyor mu?

## 4. İnceleme riskleri

- **Google çeviri ucu:** `translate.googleapis.com/translate_a/single?client=gtx` resmî bir API değil. İnceleme sorun etmeyebilir, ama kalıcı çözüm cihazda Apple Translation (native madde) ya da yalnız MyMemory. Kabukta Google yedeğini kapatmak bir satırlık iş.
- **4.2 (Minimum İşlevsellik), "web sitesi sarmalayıcı" reddi:** uygulama tamamen çevrimdışı çalışıyor, yerel dosya kaydediyor, paylaşım sayfası kullanıyor. İnceleme notunda bunları belirt. Pencil çift dokunma ve Face ID gibi native eklentiler bu riski azaltır.
- **Satın alma:** dijital özellik kilidi açılacaksa yalnız Apple IAP (StoreKit). Web'deki sürümde ödeme bağlantısı olmamalı.
- **Hesap silme zorunluluğu (5.1.1(v)):** hesap olmadığı için gerekmiyor.

## 5. Satın alma planı (karar kullanıcıda)

- Model seçenekleri: ücretsiz + "Pro" (abonelik aylık/yıllık + ömür boyu) ya da tek seferlik ücretli.
- Kodda henüz yok. Gerekenler: Capacitor için StoreKit 2 eklentisi (ör. RevenueCat ya da `@capgo/capacitor-purchases`), "Satın Alımları Geri Yükle" düğmesi, ücretsizde neyin kilitli olacağı listesi.
- App Store Small Business Program'a başvuru: yıllık geliri 1 M $ altında olanlarda komisyon %15. Başvuruyu hesap sahibi yapar.

## 6. Mağaza sayfası

Metni kullanıcı yazacak ya da onaylayacak; burada uydurma slogan yok. Gerçek özellik listesi (açıklamada kullanılabilir):

- Apple Pencil'la basınca duyarlı yazı; kalemler: jel, fineliner, dolma, fırça, kurşun (eğimle gölge), fosforlu, desen, buzlu ezber bandı, lazer işaretçi; kesik ve noktalı çizgi
- Basılı tutunca düz çizgi ve şekil; karalayarak silme; kement, daireyle seçme; Kement › Düzenle ile yazı boyu ve satır aralığı eşitleme
- PDF açma ve üstüne yazma, PDF satırına hizalı fosforlu
- Şablonlar: Cornell, haftalık ve aylık plan, alışkanlık, yapılacaklar, milimetrik, izometrik, nota ve diğerleri
- Tablolar, yazı kutusu, fotoğraf, çıkartma, post-it, bant, sesli not (0,5–2× oynatma), sesle yaz
- Defter sekmeleri, sayfa ve defter bağlantıları, sayfa sekmeleri, yer işaretleri, defterde arama
- İç içe klasörler, gizlilik kilidi, koyu görünüm, odak modu, Pomodoro
- Dışa aktarma (PDF, PNG), yazdırma, yedekleme
- Procreate fırçası içe aktarma

Gereken görseller: iPad 13" (2064×2752 ya da 2752×2064), en az 1, en çok 10. iPhone da olacaksa 6,9" ekran görüntüleri ayrıca gerekiyor. Görseller önizleme tarayıcısından ya da TestFlight'tan alınabilir; yapılacak.

Diğer alanlar: kategori (Verimlilik ya da Eğitim), yaş sınırı 4+, destek adresi (zorunlu; GitHub Pages sayfası olabilir), telif satırı.
