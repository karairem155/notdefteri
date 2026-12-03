# Not Defteri — yapılacaklar ve durum

Tek doğru kaynak bu dosya. `notdefteri-takipci` agent'ı her iş sonunda günceller; kullanıcının
her yeni isteği buraya **önce** yazılır, sonra yapılır.

Durum işaretleri:
- `[ ]` yapılacak
- `[~]` yapılıyor
- `[?]` kullanıcı kararı / bilgisi bekliyor (ne beklendiği yazılı)
- `[i]` canlıda, ama **iPad'de kullanıcı denemesi** bekliyor (bilgisayarda benzetimle doğrulandı)
- `[x]` bitti ve doğrulandı (sürüm numarasıyla)

Her satırın sonunda: istek tarihi, canlı sürüm (`vNNN`), varsa commit.
Canlı adres: https://karairem155.github.io/notdefteri/ — dal `master`.

---

## Çalışma kararı (2 Ara)

Kullanıcı: "yapacaklarını yapman ve Freenotes'tan kalanları da tamamlaman lazım. Rakiplerden olan her şeyi sıra sıra yapmaya başlaman lazım. Şu an benden bir şey gelmeyecek. Sen yapman gereken her şeyi tamamladığında ben App Store'a basacağım."

Sıra:
1. **Yapılacaklar > iPad geri bildirimi ve açık hatalar** — Geri Al nesneler, klasör/cam kapak hataları (görüntü gelmeyecek → WebKit ile kendimiz üretmeye çalışacağız), klasör yelpazesi, Gece mavisi etiket, işlev taraması, panel performansı, Chrome sekmeleri, Procreate fırçası.
2. **Freenotes kalanları.**
3. **Rakip listesi**, sırayla.
4. **App Store hazırlığı** — satın alma, gizlilik, mağaza.

`[?]` maddeler (bundle kimliği, simge, API anahtarı, kapak sesi vb.): kullanıcıyı bekleme, **makul varsayılanla ilerle**; hepsi **son teslimde tek listede** sorulacak.

## Kullanıcıdan cevap bekleyenler

- [?] **Blender defter görünümü**: gerçekçi mi, yumuşak mı, arası mı? — `tasarim/blender/raf-denemesi.png` gönderildi (8 Kas). 13 Kas'ta kullanıcı yalnız klasör için yeni referans verdi (aşağıda "Yapılıyor"); defter kararı hâlâ açık. 18 Kas: B ile uyumlu defter için **cam kapak** seçildi (aşağıda) → bu soru **askıda**; cam kapak "şimdilik" olduğu için kapatılmadı. 19 Kas: "defter ve dosya kapağı değişmesin, o da Apple tarzı zaten" → cam kapak artık tercih edilen yön; bu soru fiilen geride kaldı, kullanıcı yeniden açmadıkça sorulmayacak.
- [x] **Görsel kaydırırken altta çok sayıda gölge** (8 Kas): Safari gölge izi düzeltmesi v106'da yapıldı ama bilgisayarda üretilemedi. 13 Kas: kullanıcı v106'dan sonra hâlâ çıktığını söyledi ("evet"). 19 Kas: "gölgeler düzeldi" → v106 düzeltmesi sonunda işe yaramış (iPad'de kullanıcı doğruladı) — v106.
- [x] **App Store yolu**: web'i paketleyen kabuk (öneri) mi, native'e taşıma mı? Eski Swift kodu `Sources/PencilPages` ayrıca duruyor. Fiyat önerisi: yıllık ₺499,99 / ömür boyu ₺999,99 / aylık ₺99,99. El yazısı OCR ücreti "app bitince konuşulacak". 13 Kas: kullanıcı "bakıcam" dedi. 19 Kas: "kabuğa koymak vs derken onu da anlamadım" → 19 Kas açıklandı. **KARAR 19 Kas: kabuk** — "webde kalmayacağız, App Store'a eklenecek", "kabuğa da koyalım" (web uygulaması iPad uygulamasının içine konacak). Uygulama işi aşağıda "Yapılıyor > App Store kabuğu".
  - [x] Soru (19 Kas): "önce App Store'a ekleyip sonra mı özellik güncelleniyor?" → 19 Kas cevaplandı.
- [x] **Apple Developer hesabı var mı?** (19 Kas, kabuk kararıyla) — kişisel mi şirket mi; yıllık 99 $. TestFlight ve App Store için şart. 19 Kas cevap: "dev hesap var evet" (kişisel/şirket belirtilmedi).
> 19 Kas not: aşağıdaki bundle kimliği, API anahtarı ve iPad/iPhone soruları 19 Kas mesajında **cevapsız** kaldı; kullanıcı "kafam doldu biraz, halledeceğiz" dedi → **acele ettirme**, sonraki oturumda tek tek sor.

- [?] **Bundle kimliği ve uygulama adı** (19 Kas, App Store kabuğu için) — şu an yer tutucu `com.example.notdefteri` (v113); öneri `com.notdefteri.app`; mağazadaki ad "Not Defteri" mi. Bekleniyor: kullanıcının seçimi.
- [?] **App Store Connect API anahtarı → GitHub Secrets** (19 Kas, TestFlight'a otomatik yükleme için) — anahtar **Admin rolüyle** oluşturulmalı; 4 secret: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8, APPLE_TEAM_ID. **Kullanıcı kendisi** repo ayarlarında Secrets'a ekleyecek; şifre/anahtar asla repoya ya da sohbete girmez. Bekleniyor: eklendi bilgisi (sonra TestFlight iş akışı elle tetiklenecek).
- [?] **Yalnız iPad mi, iPhone da mı?** (19 Kas, kabuk) — v113 iskeleti yalnız iPad. Bekleniyor: kullanıcının seçimi.
- [?] **Uygulama simgesi kaynağı** (19 Kas, kabuk) — 1024 px, şeffaflığı olmayan PNG gerekli. Bekleniyor: kullanıcı mı verecek, maskot/logodan mı üretilsin. 19 Kas: "uyg logosuna bakacağım" → **kullanıcı bakacak**, ondan haber bekleniyor.
- [x] **Apple tarzı tasarım yönü: A mı B mi?** (19 Kas) — gönderildi: `tasarim/apple-yonu-karsilastirma.jpg`, taslak `tasarim/apple-yonu/mockup.html`. A = Kitaplar gibi kapaklı raf + buzlu açık çubuk + gerçek uçlu kalem kutusu; B = Notlar gibi ilk sayfa kartları + lacivert çubuk. **KARAR 19 Kas: A** — "defter A yönü okay ama bize de uysun"; "bizim defter ve dosya kapağı değişmesin, o da Apple tarzı zaten" → cam kapak ve buzlu cam klasör aynen kalır, marka (lacivert/pembe vurgu) korunur. Uygulama işi aşağıda "Yapılıyor".
  - [x] **Defter ekranı çubuk rengi** (19 Kas) — son açık seçim v112 lacivert çubuk (beyaz tema kararı C); A taslağındaki açık buzlu çubuk ayrıca sorulabilir. Ayarlar > Çubuk rengi ile ikisi de mümkün. **Düşük öncelik**, kullanıcı yorgun ("kafam doldu biraz"); fırsat olunca sorulacak. 19 Kas v114 sonrası: "mavi barlar duruyor hala" → **açık buzlu cam çubuk varsayılan** yapıldı (Ayarlar > Çubuk rengi "Açık (buzlu cam)"; lacivert seçilebilir) — v114 (612db73). iPad denemesi aşağıda (20).
- [x] **Favori kalemlere tek dokunuşla geçiş geri gelsin mi?** (19 Kas) — v114 Apple tarzı kalem kutusuyla favori şeridi kalktı; artık kalem paneli > Favorilerim. Kullanıcıya söylendi (19 Kas). **Cevap 23 Kas: evet** ("favoriler yeri değişmiş favoriden çıkarma yok" şikâyetinden) → iş aşağıda "Yapılıyor > v115 sonrası geri bildirim". Uygulandı: v116 (3895e66), iPad denemesi (22).
- ~~[?] **Ekran görüntüleri: klasör ve cam kapak hataları** (19 Kas, "ekranı atacağım bekle") — iki iPad hatası (aşağıda "Yapılıyor") görüntü gelene kadar bekliyor.~~ (iptal: 2 Ara kullanıcı "benden bir şey gelmeyecek" dedi, görüntü gelmeyecek; hata WebKit ile üretilmeye çalışıldı, olası nedenler v118'de düzeltildi — 2 Ara)
- [?] **Basılı tutunca düz çizgi iPad'de çalışmıyor mu?** (2 Ara, "basılı tutunca düz çizgi olma yok") — kodda çalışıyor (benzetimde çizgi düzleşip `sekil=true`), iPad'de üretilemedi. Kullanıcıya soruldu (2 Ara): Kalem > Yazma ayarları > "Şekil için basılı tut" Devre dışı mı; çizgi ekranda ~70 px'ten uzun mu; PDF'te satır hizalama açıkken mi denedi (orada çalışmaz). Bekleniyor: cevap.

- [?] **Kapak açılış sesi** (sayfa sesinden farklı): ElevenLabs izni verildi ("evet", 13 Kas; ~30–40 kredi). 13 Kas: 3 deneme gönderildi — `tasarim/ses/kapak-1-hazir.mp3`, `kapak-2-hazir.mp3`, `kapak-3-hazir.mp3` (36 kredi). 19 Kas: "kapak sesleri geride kaldı unuttum" → dosyalar yeniden gönderildi. 19 Kas: "pc ses bozuk dinleyeceğim bunu hatırlat bana arada, kulaklık yanımda değil" → **hatırlatılacak** (oturum başlarında/arada bir kez sor). Bekleniyor: hangisi (ya da hiçbiri).
- [x] **Klasör yelpazesi B'ye de eklensin mi?** (13 Kas) — karar 19 Kas: "açılsın" (dokununca defterler yelpaze gibi açılsın, B buzlu cam klasörde). Uygulama işi aşağıda "Yapılacaklar > iPad geri bildirimi (19 Kas)".
- [x] **Genel arayüz daha sade olabilir / beyaz tema** — (18 Kas, "tasarımlarımız genel arayüz içime sinmiyor onu belki değiştirip daha sade yaparız bakacağım"). 19 Kas: "bence daha clean beyaz bir temada mı olsa, özentilik yapmış olur muyum Freenotes'tan"; sonra 19 Kas: "beyaz tema yapalım bence ne dersin ama logoyla uyumsuz mu" → yön görseli `tasarim/beyaz-tema-yonleri.jpg`. **KARAR 19 Kas**: "c olsun ama defter kısmı b deki gibi olsun" → raf tam beyaz (A), defter ekranında lacivert çubuklar (B). Uygulama: aşağıda iPad denemesi "Beyaz masa" — v112 (04e854a).
- [x] **Genel tasarımı beğenmemeye başladı** (19 Kas, "genel tasarımını beğenmemeye başladım") — neyi beğenmediği soruldu. 19 Kas yön verildi: "hep premium diyorum ama şu anki fazla basit ve ucuz gösteriyor sanki, içime sinmedi, sadelikte yarar var gibi geliyor, Apple'ı örnek alacağım". İş aşağıda "Yapılıyor > Apple tarzı premium sade tasarım".
- [?] **Akıcı mı İpek mi?** — düşük öncelik: 19 Kas yazı hissi denemesinde sorun bildirmedi ("her şey yolunda gibi"); karşılaştırma istenirse sorulacak. Ayrıntı aşağıda "Yazıda gariplik hissi" altında.
- [x] **El yazısını Google'ın tanıma servisine göndermek** (stil dönüşümü için) mi, App Store sürümünü beklemek mi? — 18 Kas. 19 Kas: "sorun ne, neden el yazısı olmuyor" → 19 Kas açıklandı. **Karar 19 Kas (kabuk kararıyla)**: Google'a gönderme yok; App Store kabuğunda Apple'ın cihazdaki tanıma özelliğiyle yapılacak. İş aşağıda Freenotes altında [ ], kabuğa bağlı.
- [x] **Sesle yazılan metin için el yazısı tarzı font** (19 Kas, "fontu çok beğenmedim, daha el yazısı tarzı font lazım") — seçenekler gösterildi; **karar 19 Kas**: "5 Playpen Sans ve 3 ve 2 opsiyonel olsun, default 5" → varsayılan Playpen Sans, seçenek Patrick Hand ve Kalam. Uygulama işi aşağıda "Yapılıyor".
- [?] **Kement > Düzenle anlaşılmadı** (19 Kas, "kement anlamadım bunu") — 19 Kas anlatıldı; ardından 19 Kas: "kementi yine anlamadım ya" → **önce/sonra görseli ve adım adım yeniden anlatıldı** (19 Kas). Bekleniyor: anladı mı, iPad'de deneyecek mi. Keşfedilebilirlik sorunu güçlü (Düzenle kementin içinde gizli). Ayrıntı aşağıda Freenotes altında (v109). 2 Ara: v123 ilk kullanım ipuçlarına Kement › Düzenle baloncuğu eklendi (cccec25) — iPad denemesi (63).

## Yapılıyor

### 2 Ara mesajı ("tasarımı değiştirirken bazı özellikler mi gitmiş")
Tam metin: "tasarımı değiştirirken bazı özellikler mi gitmiş, basılı tutunca düz çizgi olma yok, şekiller yok bulamadım, ayrıca buzlu kalem özelliği diğer applerde nasıl çalışıyor? üstüne basınca gidiyor ve geri gelmiyor mu"
- [i] **"Bazı özellikler mi gitmiş"** — işlev taramasıyla cevaplandı (aşağıda "Kaybolan/zor bulunan bütün işlevlerin taranması", v118).
- [?] **Basılı tutunca düz çizgi** — yukarıda "Kullanıcıdan cevap bekleyenler" (2 Ara).
- [i] **"Şekiller yok bulamadım"** — şekiller cetvel çubuğundaydı; çubuğa şekil işareti (üçgen + daire) eklendi — **v118** (b31047e, 2 Ara). iPad denemesi (34).
- [i] **"Buzlu kalem ... üstüne basınca gidiyor ve geri gelmiyor mu"** — dokununca açılıp tekrar dokununca kapandığı doğrulandı; açıkken tamamen görünmez oluyordu → artık kesik çizgiyle yeri belli — **v118** (b31047e, 2 Ara). iPad denemesi (34).
  - [x] Soru (2 Ara): "buzlu kalem özelliği diğer applerde nasıl çalışıyor?" — 2 Ara cevaplandı: rakiplerde ezber bandı açılıp kapanan kapak gibi (dokun → açık, tekrar dokun → kapalı); bizde de öyle, ama açıkken görünmez oluyordu → v118'de kesik çizgiyle yeri belli.

### v115 sonrası geri bildirim (23 Kas)
- [i] **GERİLEME: Nesneleri Düzenle bulunamıyor** (23 Kas, "fotoğraf ve dosya kısmındaki nesneleri düzenle vs vs özellikler nereye gitti") — v111'de (00198e8) Fotoğraf ve Dosya panelinden Seçim'e taşındı; v114 kalem kutusunda yalnız seçili kemente ikinci dokunuşta açılıyor (`web/js/editor.js` `secimMenusu`). Yapılacak: Fotoğraf ve Dosya panelinde **de** olacak. Yapıldı: Nesneleri Düzenle **Fotoğraf ve Dosya** paneline geri geldi (Yapıştır da; panoda bir şey varken görünür). Yeni: sayfadaki nesneye parmağı 0,55 sn basılı tutunca **Düzenle / Çıkartma Yap / Sil** (onaylı) menüsü (2 Ara, v118: Sil artık onaysız, Geri Al ile geliyor); okuma modunda, parmakla çizimde ve kalemden hemen sonra kapalı; ses notu ve onay kutusunda açılmaz — **v116** (3895e66, 23 Kas). iPad denemesi (24).
  - [i] **Kaybolan/zor bulunan bütün işlevlerin taranması** (23 Kas, "vs vs özellikler"): v111 (00198e8) ve v114 (612db73) silinen/taşınan her menü öğesi, bugünkü yeriyle karşılaştırılacak. v111'de taşınanlar: Yapıştır, Sesli Not, Buzlu Kalem, Tek/Çift, Açık Defterler, Yeniden Adlandır, Çeviri Penceresi. v114'te kalkanlar: favori şeridi, kalem uzun basma menüsü. 23 Kas: v116'da bulunanlar (Nesneleri Düzenle, Yapıştır, favori kalem, favori renk) geri geldi. **2 Ara tarama bitti**: kaybolan tek şey sürüklenebilir favori çubuğu; derinleşenler düzeltildi — yazma ayarları artık açık/kapalı hatırlanıyor, kalem kutusu gizliyken de favori noktaları var; taşınanlar tablosu kullanıcıya verildi (2 Ara) — **v118** (b31047e, 2 Ara). iPad denemesi (33).
  - [x] Soru (23 Kas): "özellikler nereye gitti" — 23 Kas: her özelliğin yeni yeri sohbette **tabloyla cevaplandı**.
- [i] **GERİLEME: favori kalemler** (23 Kas, "favoriler yeri değişmiş favoriden çıkarma yok") — v114'te (612db73) sürüklenebilir favori şeridi ve favoriye uzun basınca açılan menü (Sil, Sola/Sağa Taşı, Varsayılan Yap, Yeniden Adlandır) kalktı; silme yalnız kalem paneli > Favorilerim listesindeki çöp simgesinde. Yapılacak: favoriler tek dokunuşla geri gelecek, favoriden çıkarma kolay olacak. Yapıldı: kalem kutusundaki noktalar yeniden favori kalem (dokun → o kalem, seçiliye tekrar dokun → ayarlar). Çıkarma 4 yerde: uzun bas menüsü, kalem panelinde yıldız, Favorilerim'de kırmızı eksi, kutunun + menüsü (en az bir favori kalır). Saydamlık ve desen de favoriye kaydoluyor — **v116** (3895e66, 23 Kas). iPad denemesi (22).
  - [i] **Favori renk çıkarma da yok** (23 Kas, kod taramasında bulundu) — kalem kutusu "Favori renkler" ve Renk panelinde yalnız ekleme var; çıkarma yalnız Ayarlar'da sağ tık (`web/js/settings.js` 185, `contextmenu`; iPad'de çalışıp çalışmadığı bilinmiyor). "Favoriden çıkarma yok" bunu da kastediyor olabilir. Yapıldı: Renk Seçici > "Düzenle", kalem panelinde renge uzun bas, Ayarlar > Renk paleti'nde dokununca — **v116** (3895e66, 23 Kas). iPad denemesi (22).
- [i] **Açılır paneller ve menüler eski renkte, "çok basic çirkin"** (23 Kas, "kaleme basılınca açılan menü rengi eski kalmış ve menü çok basic çirkin duruyor") — kalem ayarları "örneğin" diye verildi; **bütün** paneller/menüler Apple tarzı A diliyle yeniden tasarlanacak (kalem, silgi, şekiller, seçim, Favoriler, Renk, Çıkartma, Fotoğraf ve Dosya, Metin ve Ses, sayfa rengi, üç nokta/popover menüleri, ayarlar). Yapıldı: kalem, silgi, şekil, renk, çıkartma, seçim, favoriler, fotoğraf, metin, ··· menüsü ve pencereler Apple tarzı (buzlu yüzey, beyaz gruplu kartlar, gerçek kalem çizimli uç seçici, canlı önizleme); önce/sonra kullanıcıya gönderildi: `tasarim/paneller-once-sonra.jpg` — **v116** (3895e66, 23 Kas). İnceleyici: 3 engelleyici + 8 öneri, hepsi düzeltildi. iPad denemesi (23).
  - [i] **Ayarlar ekranı yeni dile alındı mı?** (23 Kas, istekte "ayarlar" da sayılmıştı) — v116'da yalnız Renk paleti değişmişti. Yapıldı: Ayarlar, Sayfalar, Sayfa Ekle, Sayfa Boyutu, Dışa Aktar ve arama penceresi yeni dilde; pembemsi kâğıt rengi (`--kagit`) beyaz masada gerçek beyaz (diğer masalarda değişmedi); Ayarlar'daki varsayılan kalemler yeni kalem çizimleriyle (eski çizim kodu silindi) — **v117** (cdabf61, 23 Kas). iPad denemesi (26).
  - [i] **HATA: Sayfa Ekle'de seçili sekmenin yazısı okunmuyordu** (23 Kas, v117 sırasında bulundu; lacivert üstünde lacivert) — düzeldi, bölümlü anahtarlar her yerde beyaz seçili — **v117** (cdabf61, 23 Kas). iPad denemesi (26).
  - [i] **İnceleyici şüpheleri (23 Kas, v116)**: yeni panellerin performansı (buzlu yüzey) ve eski masalarda panel çerçeveleri. 2 Ara: çerçeveler beş masada ekran görüntüsüyle kontrol edildi ve düzeltildi — **v121** (27e2a07 + 19ba41d, 2 Ara). Performans (buzlu yüzey) bilgisayarda ölçülemedi → iPad denemesi (51).
  - [i] **Renkli masalarda (gece, ceviz, lacivert…) paneller de Apple paneli** (2 Ara, çerçeve kontrolünde bulundu) — eski panel gri-mor kalıyordu, beyaz yazılar okunmuyordu — **v121** (27e2a07, 2 Ara). iPad denemesi (51).
- [i] **HATA: yapılacak kutusu, onay kutusu ve ses notu parmak dokunuşunu almıyordu** (23 Kas, v116 sırasında bulundu; eski hata) — çizim katmanının altında kalıyorlardı. Düzeldi (parmak "gezinme" ayarındayken) — **v116** (3895e66, 23 Kas). Kullanıcının (9) sesle eşli not denemesini etkilemiş olabilir. iPad denemesi (25).
- [i] **HATA: kalınlık kaydırıcısı sürüklerken panel baştan kuruluyordu** (23 Kas, v116 sırasında bulundu) — düzeldi, **v116** (3895e66, 23 Kas). iPad denemesi (23).

### Önceki işler
- [i] **Sesle yaz fontu**: varsayılan **Playpen Sans**, seçenek olarak **Patrick Hand** ve **Kalam** — karar 19 Kas ("5 Playpen Sans ve 3 ve 2 opsiyonel olsun, default 5"). Yapıldı: üç font `web/fonts/` altına gömüldü (latin + latin-ext); dışa aktarmada eski yazı tipi korunuyor (inceleyici önerisi) — **v111** (00198e8, 19 Kas). iPad'de yazı tipleri denenecek.
- [~] **App Store kabuğu** — karar 19 Kas ("webde kalmayacağız, App Store'a eklenecek", "kabuğa da koyalım"). Plan: Capacitor/WKWebView, web dosyaları uygulamanın içinde, GitHub macOS sunucusunda derleme, TestFlight ile iPad'e. Apple Developer hesabı var (19 Kas, "dev hesap var evet"). **İskelet yapıldı — v113 (cb52eef, 19 Kas)**: Capacitor 8.6.2 iOS (SPM, `ios/` repoda), yalnız iPad, servis çalışanı kabukta kapalı (web davranışı aynı); `.github/workflows/ios-kabuk.yml` GitHub macOS'ta imzasız simülatör derlemesi **başarılı** (run 44615923864). TestFlight adımı hazır; 4 secret (ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8, APPLE_TEAM_ID) eklenince elle tetiklenecek. Rehber: `docs/app-store-kabuk.md`. Bekleyen kararlar yukarıda [?] (bundle kimliği, iPad/iPhone, simge, API anahtarı).
  - [ ] **TestFlight'ta denenecek riskler** (19 Kas; 2 Ara: liste `docs/app-store-hazirlik.md` §3'e yazıldı, izin pencereleri de eklendi — cb38940): .mjs (PDF.js) kabukta yükleniyor mu; Yedekle'deki paylaşım kabukta çalışıyor mu; çeviri istekleri kabuktan geçiyor mu. **Not**: web'deki notlar uygulamaya kendiliğinden geçmez → web'de yedekle → uygulamada geri yükle akışı gerekli.
- [i] **Apple tarzı premium sade tasarım** — **v114 (612db73, 19 Kas) canlı**: raf büyük "Defterler" başlığı, arama kutusu, ızgara, ad + "N sayfa · tarih", ince simgeler, sistem yazı tipi (**Plus Jakarta Sans kaldırıldı**); defterde gerçek uçlu kalem kutusu, odak ve Sayfa Ekle ··· menüsünde; cam kapak ve buzlu cam klasör aynı kaldı; inceleyicinin 10 bulgusu düzeltildi. Kullanıcının "mavi barlar duruyor hala" tepkisiyle açık buzlu cam çubuk varsayılan oldu (v114). iPad denemesi aşağıda (19), (20). İlk istek: (19 Kas, "şu anki fazla basit ve ucuz gösteriyor sanki", "sadelikte yarar var gibi geliyor, Apple'ı örnek alacağım") — önce **iki yön görseli** (ikişerli karşılaştırma, tahminle üretme), kullanıcı onayından sonra uygulama. v112 beyaz masa kararının üstüne gelir. 19 Kas: iki yön gönderildi (`tasarim/apple-yonu-karsilastirma.jpg`, `tasarim/apple-yonu/` A/B raf+defter PNG ve `mockup.html`). **19 Kas karar: A** ("defter A yönü okay ama bize de uysun"). Uygulanacak: Kitaplar gibi raf — büyük sola yaslı "Defterler" başlığı, arama kutusu, ızgara, altta ad + "N sayfa · tarih", ince simgeler; Apple Notlar gibi gerçek uçlu kalem kutusu. **Kısıt**: defter kapakları (cam kapak) ve klasör (buzlu cam) **değişmeyecek** ("bizim defter ve dosya kapağı değişmesin, o da Apple tarzı zaten"); marka uyumu (lacivert/pembe vurgu). Çubuk rengi ayrı soru (yukarıda [?], düşük öncelik).

- [x] **Klasör yönü** — karar: **B buzlu cam** (13 Kas, "B bence"). İstek 13 Kas, "bu klasör nasıl"; referans @damienghader "File Folder" — https://x.com/bestdesignsonx/status/2120305510331089286. Deneme: `tasarim/klasor-cam-denemesi.jpg` (A şu anki pul, B buzlu cam, C açık cam, C dokununca yelpaze). Yelpaze hareketinin B'ye de eklenip eklenmeyeceği söylenmedi.
- [i] **B buzlu cam klasörü uygulamaya al** (`web/js/folders.js`) — 13 Kas. Yapıldı: içindeki ilk 3 defterin kapağı buzlu camın ardından bulanık görünür (SVG, backdrop-filter yok); eski kroko klasörler bir kez cama geçer; Ayarlar > Kapak görünümü (Buzlu cam / Düz renk). İnceleyici 6 bulgu, hepsi düzeltildi; doğrulayıcı 7/7, animasyon izlenemedi (panel gizli). **v108** (06432f2, 18 Kas). **19 Kas iPad denemesi: HATALI** (alt satır). Yelpaze kararı "açılsın" (19 Kas), iş aşağıda. 19 Kas: "dosya kapağı değişmesin" → Apple tarzı yeniden tasarımda **buzlu cam klasör korunacak** (iPad hatası yine düzeltilecek).
  - [i] **HATA: klasör iPad'de buzlu cam görünmüyor** (19 Kas, "dosya buzlu cam gözükmüyor iPad'de") — v108. Ekran görüntüsü istendi (19 Kas); 2 Ara: görüntü gelmeyecek → WebKit (Safari motoru) ile üretilmeye çalışıldı, **motor farkı yok**. Olası neden: v108 geçişi yalnız "kroko" klasörleri cama çevirmişti → `klasorCamGecis2` ile kendi görseli olmayan **bütün** klasörler bir kez cama — **v118** (b31047e, 2 Ara). Hata gerçekten üretilemedi; iPad'de doğrulanmalı (27).
- [x] **B klasörüyle uyumlu defter görünümü** — karar: **2 · Cam kapak** (kapak buzlu cam, ilk sayfadaki yazı arkadan bulanık görünür) — 18 Kas, "şimdilik 2 olsun". İstek 13 Kas, "ona uygun da defter ne olabilir".
- [i] **Cam kapak defter görünümü uygulamaya al** — 18 Kas. Yapıldı: kapak renkli buzlu cam, altından ilk sayfa yazısıyla bulanık görünür; fotoğraflı kapak fotoğraf kalır; koyu renklerde cam daha örtücü; PDF ilk sayfası, açılış kuyruğu, eşzamanlı istek, kimlik tekrarı, kapaksız defter rengi düzeltildi — **v108** (06432f2). "Şimdilik" dendi; genel arayüz sadeleşirse yeniden bakılabilir. 19 Kas: "bizim defter ve dosya kapağı değişmesin, o da Apple tarzı zaten" → Apple tarzı yeniden tasarımda **cam kapak korunacak** (iPad hatası yine düzeltilecek). **19 Kas iPad denemesi: HATALI** (alt satır).
  - [i] **HATA: cam kapak iPad'de garip/hatalı duruyor** (19 Kas, "defter kapağı da garip olmuş", "buzlu cam kapak defterde yazı arkadan gözüküyor hmm ama bi garip duruyor hatalı gibi") — v108. Yazı arkadan görünüyor, yani özellik çalışıyor ama görünüm bozuk. Ekran görüntüsü istendi (19 Kas); 2 Ara: görüntü gelmeyecek → WebKit ile denendi, motor farkı yok. Olası neden: kapak 40 px'ten büyütülmüş görüntü lekeli duruyordu → 96 px + yumuşak (kutu) bulanıklık — **v118** (b31047e, 2 Ara). iPad'de doğrulanmalı (27).
- [x] **Yazıda gariplik hissi** (19 Kas, "yazı tarafında bir gariplik hissediyorum, sanki bununla ilgili bir şey demiştin") — 19 Kas cevap: "Temel'de kötü yazdım ama gariplik gitti, harflerimi küçültüyor sanki". Neden: v107 (ea17bb3) üstel yumuşatma küçük kıvrımları içeriden kesip harfleri küçültüyor. Yapıldı: Akıcı ve Yumuşak'ta hıza uyarlanan süzgeç (`web/js/yumusatma.js`); yazı hızında harf boyu korunuyor (Akıcı en küçük harf %34 → %96, Yumuşak %81 → %98), yavaşken titreme alma eskisi gibi, Akıcı gecikmesi 31 → 0,06 birim. Hız ekran biriminde ölçülüyor: yakınlaştırınca/yatayda da çalışıyor (2x, 3x testli). İpek v109 ile birebir aynı bırakıldı (19 Kas, "ipek de iyi bu arada akıcıda sıkıntı"). Kalkışta uç son gerçek basıncı alıyor (eskiden 0,5'e sıçrıyordu). İnceleyici: engelleyici yok, 3 önerisi yapıldı. `test/yumusatma-testi.mjs` hepsi ✓, önizlemede Akıcı çizgisi ölçüldü. 19 Kas iPad denemesi: "her şey yolunda gibi" — **v110** (d0a8463, 19 Kas).
  - [?] **Akıcı mı İpek mi daha az titreme alsın?** (inceleyici notu, 19 Kas) — v110'da yazı hızında Akıcı artık İpek'ten daha az titreme alıyor: yavaşken sıra Yumuşak < İpek < Akıcı, hızlı yazarken Akıcı İpek'ten pürüzlü. **Düşük öncelik**: 19 Kas denemesinde sorun bildirmedi ("her şey yolunda gibi"); karşılaştırma istenirse sorulacak.
- [~] **Freenotes özellikleri (TikTok @studiwithmai)**: "hepsi bizde de olmalı", "o özelliklerin şu an çok basit bizimkiler" (18 Kas) — araştırma yapıldı (18 Kas), görülen özellikler aşağıda madde madde. Kaynak video yok; kaynak: Freenotes (@studiwithmai). 2 Ara: web'de yapılabilenler v121'de bitti; kalan üçü (el yazısı güzelleştirme, başlık güzelleştirme, yazarken otomatik düzenleme) kabuktaki cihaz tanımasına ya da v109 iPad denemesine bağlı.
  - [ ] **Anlık el yazısı güzelleştirme** (19 Kas: [?] → [ ], **App Store kabuğuna bağlı**; Apple'ın cihazdaki tanımasıyla, Google'a gönderme yok): yazılan kelime seçilen el yazısı stiline dönüşüyor (ör. Noteworthy, Simplenote, Still Script, Kindred, Charmer); yazı dili Türkçe seçilebiliyor. Tanıma gerektirir. Kullanıcıya soruldu (18 Kas): web'de el yazısı Google'ın tanıma servisine gönderilsin mi (gizlilik), yoksa App Store sürümüne mi kalsın? — Freenotes (@studiwithmai), 18 Kas. 19 Kas: "sorun ne, neden el yazısı olmuyor" → 19 Kas açıklandı (tanıma servisi gerekiyor, web'de gizlilik); karar açık. 19 Kas karar: kabukta cihazda tanıma.
  - [?] **Yazı boyunu ve satır aralığını eşitleme** (kaydırıcılar) + düzeltme şiddeti — tanıma gerektirmeden geometrik yapılabilir, **ilk iş** — Freenotes (@studiwithmai), 18 Kas. Yapıldı: Kement > **Düzenle** paneli (Yazı boyu, Satır aralığı, Çizgiye otur, Düzeltme şiddeti); canlı önizleme sayfa verisine yazılmıyor; şekil çizgileri işaretlenip dokunulmuyor (`web/js/duzenle.js`). İnceleyici 2 tur (5+3 bulgu), doğrulayıcı 1 tur (6 bulgu), hepsi düzeltildi; `test/duzenle-testi.mjs` 234/234. iPad'de gerçek el yazısıyla denenmeli, özellikle ayrık harfli ve l/k/d'li yazı — **v109** (e7d617d, 18 Kas). 19 Kas: "kement anlamadım bunu" → kullanıcı bulamadı/anlamadı; önce anlatılacak, keşfedilebilirlik sorunu olabilir (yukarıda [?]). 19 Kas: "kementi yine anlamadım ya" → önce/sonra görseliyle yeniden anlatıldı.
  - [ ] **Yazarken otomatik düzenleme (2. aşama)**: yazma durunca son kelime/satır aynı çözümlemeyle düşük şiddette düzenlensin, ayardan kapatılabilsin — **1. aşama (v109) iPad'de iyi çalışırsa** — 18 Kas
  - [ ] **Başlık güzelleştirme** (el yazısı başlık seçili stilde) — el yazısı güzelleştirme kararına bağlı — Freenotes (@studiwithmai), 18 Kas
  - [i] **Ezber bandı**: desenli bant yazıyı örter, dokununca açılır. Bizde buzlu kalem benzeri var; desenli bant stilleri eklenecek — Freenotes (@studiwithmai), 18 Kas. Yapıldı: desenler Buzlu / Düz / Çizgili / Puantiye / Kareli + bant rengi (Kalem paneli > Buzlu); örtüye uzun bas > Stili/Rengi Değiştir — **v121** (fb7e2fc, 19ba41d, 2 Ara). iPad denemesi (48).
    - [i] **ESKİ HATA: tek buzlu çekiş bandı 2–4 kez kaydediyordu** (2 Ara, ajan bulup düzeltti) — **v121** (19ba41d, 2 Ara). iPad denemesi (48).
    - [i] **Dışa Aktar ve Yazdır'da "Ezber Örtülerini Dahil Et"** (varsayılan kapalı, seçim hatırlanıyor) — **v121** (19ba41d, 2 Ara). iPad denemesi (52).
  - [i] **Tema renk paletleri** (favori renkler, kişisel tema, en çok kullanılanlar) — Freenotes (@studiwithmai), 18 Kas. Yapıldı: Renk Seçici > Paletler (Favoriler, Sık Kullanılan, Pastel, Doğa, Okyanus, Vintage, Neon, kendi paletin); kalem panelinde palet adı düğmesi — **v121** (fb7e2fc, 19ba41d, 2 Ara). iPad denemesi (50).
  - [i] **Kementle seçilen alanın ekran görüntüsü** / kırpıp görsel yapma — Freenotes (@studiwithmai), 18 Kas. Yapıldı: kement > "Görüntü": Kopyala / Paylaş-Kaydet / Sayfaya Ekle, kâğıtsız (saydam) seçeneği — **v121** (fb7e2fc, 19ba41d, 2 Ara). iPad denemesi (49): Kopyala iPad Safari'de ClipboardItem ile çalışıyor mu.
  - [i] **PDF'te istenen yeri istenen renkle temiz vurgulama** — Freenotes (@studiwithmai), 18 Kas. Yapıldı: fosforlu hazır renkler, "Düz Vurgu"; vurgu yazının altında çarpma (multiply) karışımıyla — **v121** (fb7e2fc, 19ba41d, 2 Ara). iPad denemesi (50).
    - [i] **ESKİ HATA: PDF satırında fosforlunun ucu satırdan kayıyordu** (2 Ara, ajan bulup düzeltti) — **v121** (19ba41d, 2 Ara). iPad denemesi (50).

## iPad'de denenmesi gerekenler (canlı)

19 Kas: kullanıcı 1–12 numaralı listeye cevap verdi; 5, 6, 9, 10 cevapsız (hâlâ [i]).

- [x] Yazı hissi: stabilizatör seviyeleri artık farklı mı, yavaş yazarken harfler bozuluyor mu — v107 (8 Kas, "savsak yazıyormuşum gibi") — ea17bb3. 19 Kas: v107 yumuşatması harfleri küçültüyordu → yerine v110'daki hıza uyarlanan süzgeç geldi; v110 denemesi tamam (alt satır).
- [x] (1) Yazı hissi v110: Akıcı'da hızlı küçük yazı harfleri küçültüyor mu; İpek eskisi gibi mi; sayfa yakınlaştırılmışken de aynı mı; avuç/sistem hareketiyle çizgi iptal olunca sonunda kuyruk çıkıyor mu — v110 (d0a8463, 19 Kas). 19 Kas: "her şey yolunda gibi".
- [i] (5) Sayfa çevirme sesi kâğıt kalkarken mi geliyor — v106 (19 Kas cevapsız)
- [i] (6) Basılı tutunca Yapıştır — v106 (19 Kas cevapsız)
- [x] (7) Dolma, fırça, desen kalemleri; kendi fırçasını PNG'den ekleme — v102/v105. 19 Kas: "desen png ekleniyor" (sorun bildirilmedi). Procreate fırçası isteği ayrı satır: Yapılacaklar > iPad geri bildirimi (19 Kas).
- [x] (8) Sesle yaz (dikte, Türkçe) — v105. 19 Kas: "sorunsuz" (gerçek mikrofonla denendi). Font isteği yukarıda [?].
- [i] (9) Sesle eşli not: kayıt sırasında yazılan çizgiye parmakla dokun → o an çalar — v101 (gerçek mikrofonla denenmedi; 19 Kas cevapsız) 23 Kas: ses notu parmak dokunuşunu almıyordu (v116'da düzeldi), bu deneme **v116 ile yapılmalı** (25 ile birlikte).
- [i] (10) Karalayarak silme hassasiyeti — v105 (kullanıcı "çok yoğun karalamada çalışıyor" demişti, gevşetildi; 19 Kas cevapsız)
- [x] (11) Defterden çıkış animasyonu yarıda kalmıyor mu — v104. 19 Kas: "animasyon yarıda kalmıyor".
- [x] (12) Dikey iPad'de üst çubuk tek satır, yer işareti düğmesi — v105. 19 Kas: "evet".
- [x] (2) Buzlu cam klasör: rafta görünüm, klasörü açıp kapama, Ayarlar > Kapak görünümü — v108. Deneme yapıldı 19 Kas, **sonuç HATA** ("dosya buzlu cam gözükmüyor iPad'de") → iş yukarıda "Yapılıyor"da [ ].
- [x] (3) Cam kapak defter: ilk sayfa yazısı arkadan bulanık görünüyor mu, koyu kapaklar, defter açılış animasyonu — v108. Deneme yapıldı 19 Kas, **sonuç HATA** ("bi garip duruyor hatalı gibi") → iş yukarıda "Yapılıyor"da [ ].
- [?] (4) Kement > Düzenle (yazı boyu, satır aralığı, çizgiye otur): gerçek el yazısıyla, ayrık harfli ve l/k/d'li yazıda — v109. 19 Kas: "kement anlamadım bunu" → önce anlatılacak, sonra yeniden denenecek. 19 Kas: "kementi yine anlamadım ya" → görselle yeniden anlatıldı.
- [i] (13) Yeni kalem paneli: renk en üstte, basınç/şekil/stabilizatör kapalı "Yazma ayarları"nda; buzlu kalem uç tipleri arasında — v111 (00198e8, 19 Kas). 23 Kas: panelin görünümü beğenilmedi ("rengi eski kalmış", "çok basic çirkin") → panel v116'da yeniden tasarlandı; öğe düzeni (23) ile birlikte yeni panelde denenecek.
- [i] (14) "Metin ve Ses" paneli (sesli not sesle yazın yanında) — v111. Seçim düğmesine ikinci dokunuş → Nesneleri düzenle kısmı **23 Kas: kullanıcı bulamadı** → v116'da Fotoğraf ve Dosya panelinde de var, (24).
- [i] (15) Sesle yaz yazı tipleri: Playpen Sans (varsayılan), Patrick Hand, Kalam; Türkçe harfler — v111
- [i] (16) Tek/Çift: dikeyde ve yatayda üst çubukta, bölmede menüde — v111
- [i] (17) Medya > Fotoğraftan Çıkartma Yap çalışıyor mu — v111
- [i] (18) Beyaz masa: raf tam beyaz, defter ekranında lacivert çubuklar; Ayarlar > Masa'da eski "Marka gri" seçilebiliyor — v112 (04e854a, 19 Kas). Not: v114'te çubuk varsayılanı açık buzlu cam oldu; lacivert artık Ayarlar > Çubuk rengi'nden.
- [i] (19) Apple tarzı A: rafta "Defterler" başlığı, arama, ızgara, "N sayfa · tarih", sistem yazı tipi; defterde gerçek uçlu kalem kutusu, odak ve Sayfa Ekle ··· menüsünde; cam kapak/buzlu klasör aynı mı — v114 (612db73, 19 Kas)
- [i] (20) Açık buzlu cam çubuk varsayılan; Ayarlar > Çubuk rengi'nde lacivert seçilebiliyor — v114 (612db73, 19 Kas)
- [i] (21) Geri Al: birkaç satır yaz, sayfa çevirip dön, art arda Geri al (geçmiş duruyor mu); "<" düğmesine iki hızlı basış iki sayfa gidiyor mu — v115 (76183d3, 19 Kas)
- [i] (22) Favori kalemler: kutudaki noktaya dokun (kalem değişiyor mu), uzun bas (çıkar/taşı/adlandır), yıldız ve kırmızı eksi; favori renk çıkarma (Renk Seçici > Düzenle, renge uzun bas) — v116 (3895e66, 23 Kas)
- [i] (23) Panellerin yeni görünüşü ve kaydırma hissi; kalınlık kaydırıcısı sürüklerken takılıyor mu — v116
- [i] (24) Fotoğraf ve Dosya > Nesneleri Düzenle / Yapıştır; fotoğrafa basılı tutunca Düzenle / Çıkartma Yap / Sil; avuç koyunca yanlışlıkla açılıyor mu — v116
- [i] (25) Yapılacak kutusu, onay kutusu ve ses notuna parmakla dokunma — v116
- [i] (26) Ayarlar ve pencerelerin görünüşü: Ayarlar, Sayfalar, Sayfa Ekle (seçili sekme okunuyor mu), Sayfa Boyutu, Dışa Aktar, arama penceresi; beyaz masada pembemsi kâğıt kalktı mı — v117 (cdabf61, 23 Kas)
- [i] (27) Klasör buzlu cam görünüyor mu (eski düz klasörler de cama geçti mi); cam kapak artık lekesiz/yumuşak mı — v118 (b31047e, 2 Ara)
- [i] (28) Klasöre dokununca yelpaze: defterler kalkıp sonra açılıyor mu — v118
- [i] (29) Geri Al nesneler: yazı kutusu, foto, çıkartma, post-it, bant, ses notu, buzlu örtü ekle/taşı/sil → Geri Al; basılı tut > Sil onaysız ve "Geri almak için ⟲" — v118
- [i] (30) Procreate .brush/.brushset içe aktarma, kalem rengine boyanıyor mu (gerçek Procreate dosyasıyla) — v118
- [i] (31) Desen kalemi: yıldız/damla seçince o desen mi çiziliyor — v118
- [i] (32) Gece mavisi masada seçili etiket okunuyor mu — v118
- [i] (33) Yazma ayarları açık/kapalı hatırlanıyor mu; kalem kutusu gizliyken favori noktaları — v118
- [i] (34) Cetvel çubuğunda şekil işareti (üçgen + daire); buzlu şerit açıkken kesik çizgiyle görünüyor mu — v118
- [i] (35) Hazır şablonlar (10 tane) ve ··· > çalışma zamanlayıcısı (sürüklenebilir hap) — v118
- [i] (36) Defter sekmeleri: birkaç defter aç, şeritte geçiş, × ile kapatma, +; odak modunda gizleniyor mu — v119 (c96e198, 2 Ara)
- [i] (37) Bağlantılar: nesneye ve kementle seçilen yazıya sayfa/defter/web bağlantısı; parmakla ve kalemle dokununca gidiyor mu — v119
- [i] (38) Defter kilidi: kod koy, rafa dön, uygulamayı arka plana al → yeniden kod istiyor mu; aramada içerik gizli mi — v119
- [i] (39) Ses notunda 0,5/1/1,5/2× hız — v119
- [i] (40) Nesne kilitle, yatay/dikey çevir, kementle grupla ve Grubu çöz; Geri Al — v119
- [i] (41) Lazer işaretçi (iz/nokta); kesik ve noktalı çizgi; kurşunu Apple Pencil'ı yatırarak gölgeleme; kalemle daire çizince "Seç" çıkıyor mu, yazıyla karışıyor mu — v119
- [i] (42) Tablo: Metin ve Ses > Tablo, hücreye Scribble ile yazma, Tab, satır/sütun ekle, taşı/boyutlandır — v120 (8d9d129, 2 Ara)
- [i] (43) **Ana ekran uygulamasından Yazdır çalışıyor mu** (iOS'ta ana ekrana eklenmiş PWA'da yazdırma kısıtlı olabilir); Safari'de de dene; 30+ sayfalı defterde çıktı okunur mu — v120
- [i] (44) Koyu görünüm: Ayarlar > Görünüm Açık/Koyu/Sistem, "Koyu sayfa"; defter açıkken iPad'i koyuya al → Geri Al geçmişi ve ses kaydı duruyor mu; dışa aktarma açık kâğıtta mı — v120
- [i] (45) Koyu sayfada tablo hücresine yazarken imleç görünüyor mu, Scribble çalışıyor mu — v120
- [i] (46) Ayarlarda "Parmak çizer" açıkken tabloya parmakla yazılabiliyor mu — v120
- [i] (47) İç içe klasör: alt klasör aç, basılı tutup sürükle, Taşı…, "‹ Üst klasör"; klasöre görsel koyup uygulamayı kapat-aç → görsel duruyor mu — v120
- [i] (48) Desenli ezber bandı: Buzlu/Düz/Çizgili/Puantiye/Kareli + renk; bandı aç/kapa (dokun → açık, tekrar → kapalı); uzun bas > Stili/Rengi Değiştir; tek çekiş tek bant mı (Geri Al bir kez yetiyor mu) — v121 (19ba41d, 2 Ara)
- [i] (49) Kement > Görüntü > **Kopyala** iPad Safari'de çalışıyor mu (ClipboardItem), başka uygulamaya yapıştırılıyor mu; Paylaş-Kaydet, Sayfaya Ekle, kâğıtsız saydam — v121
- [i] (50) Fosforlu vurgu: hazır renkler, "Düz Vurgu"; yakınlaştırmada ve **koyu sayfada** doğru karışıyor mu (yazı vurgunun üstünde okunuyor mu); PDF satırında uç satırdan kaymıyor mu; Renk Seçici > Paletler ve kalem panelinde palet adı düğmesi — v121
- [i] (51) Renkli masalarda (gece, ceviz, lacivert…) paneller beyaz/okunur mu; panel açarken/kaydırırken takılma var mı (buzlu yüzey performansı) — v121
- [i] (52) Dışa Aktar ve Yazdır'da "Ezber Örtülerini Dahil Et" (kapalıyken örtüsüz çıkıyor mu, seçim hatırlanıyor mu) — v121
- [i] (53) Dikey sürekli kaydırma (Tek | Çift | Kaydır): kaydırma akıcı mı (120 Hz), fiske (hızlı itince devam ediyor mu) — v122 (d157d1d, 2 Ara)
- [i] (54) Kaydır modunda Pencil'la yazarken avuç değince sayfa kaymıyor mu — v122
- [i] (55) Uzun kaydırmadan sonra yeni gelen sayfalar boş/eksik görünüyor mu (tuval belleği) — v122
- [i] (56) Kaydır modunda yazı kutusu ve tablo düzenleme — v122
- [i] (57) Kaydırıp Geri Al: son yazılan sayfaya dönüp oradan geri alıyor mu — v122
- [i] (58) Uç önizlemesi **gerçek Pencil'da**: havadaki halka ucun tam altında mı (konum), kalem kalkınca/hızlı gezerken iz ya da hayalet (ghosting) kalıyor mu — v123 (cccec25, 2 Ara)
- [i] (59) Kaligrafi ucu 240 Hz'de akıcı mı (takılma, gecikme); uç açısı/kontrast değişince eski yazı aynı kalıyor mu; kement türe göre süzgeci ve kement çevirme — v123
- [i] (60) PDF içi bağlantı **parmakla**: dokununca gidiyor mu (~340 ms gecikme normal); avuç koyunca yanlışlıkla açılmıyor mu; kalemle dokununca açılmaması bilinçli — v123
- [i] (61) PDF metin seçimi + işaret çubuğu (Vurgula / Altını Çiz / Üstünü Çiz) iOS'un kendi Kopyala balonuyla çakışıyor mu — v123
- [i] (62) PDF form doldurma: alana dokun, yaz; önceden dolu form okunuyor mu; değer sayfada kalıyor mu (PDF dosyasına alan olarak yazılmadığı biliniyor) — v123
- [i] (63) İpucu baloncukları: ilk açılışta doğru yerde çıkıyor mu, bir kez çıkıp kayboluyor mu, Kement › Düzenle ipucu görünüyor mu; Ayarlar › İpuçları ile yeniden — v123
- [i] (64) Hızlı not: raftaki düğme tek dokunuşla yeni not açıyor mu (ana ekran simgesine basılı tutma kısayolu iOS'ta çıkmaz); Favoriler / Son Açılanlar, akıllı klasör, çoklu seçim + toplu taşı/etiketle — v123
- [i] (65) Uygulamayı kapat-aç: ayarlar (ipuçları, kement süzgeci, kaligrafi, uç önizlemesi, yazdırma kâğıdı, örtüler) ve alt bar paleti korunuyor mu; özel ölçü, şablon çizgi ayarı, planlayıcı bağlantıları, PDF yanına not alanı, İçindekiler, Bilgi Kartları — v123
- [i] (66) Dalga 2 genel: yorum, Sunum, alt sayfa, çıkartma paketi, daktilo, kısayol listesi (⌘/), dört sayfa, cetvel cm, kırp/saydamlık, semboller, imza, hizalama kılavuzu, nesneyi başka sayfaya sürükleme, Markdown/zip/.enex içe aktarma, Sesli Oku, ses dosyası içe aktar/paylaş — v124 (841ff13, 3 Ara)
- [i] (67) Sulu boya ucu: çizgi başı/sonu doğal inceliyor mu (240 Hz'de 100 Hz'deki gibi); Fosforlu'dan kalem ucuna (Jel) geçince **renk** doğru geliyor mu (kalınlık düzeltildi) — v124
- [i] (68) Türkçe F klavyede ğ ı ş ç ö ü yazarken kısayol tetiklenmiyor mu (yalnız ⌘'li tuşlar kısayol) — v124
- [i] (69) Dışa Aktar › Keskin PDF, Standart kalite: resimli/PDF sayfası bulanık mı, dosya boyu makul mü — v124
- [i] (70) Yorum iğnesi: avuç değince iğne açılmıyor/kaymıyor mu — v124
- [i] (71) Ses kaydı sırasında iPad sessize alınınca (ya da başka uygulama mikrofonu alınca) canlı transkript ne yapıyor: uyarı çıkıyor mu, kayıt/yazı kayboluyor mu — v124

## Yapılacaklar

### iPad geri bildirimi (19 Kas)
- [i] **Klasör yelpazesi**: B buzlu cam klasöre dokununca içindeki defterler yelpaze gibi açılsın — karar 19 Kas, "açılsın" (denemedeki C hareketi; `tasarim/klasor-cam-denemesi.jpg`). Yapıldı: dokununca defterler kalkar, sonra klasör açılır — **v118** (b31047e, 2 Ara). iPad denemesi (28).
- [i] **Procreate fırçasını doğrudan içe aktarma** (.brush / .brushset) ve Procreate gibi çizim (19 Kas, "ben brush direkt içe aktarılıyor ya onu da istedim, Procreate gibi çizim de yapabilmek için"). PNG'den fırça ekleme zaten çalışıyor (v105). Yapıldı: .brush/.brushset içe aktarma (`web/js/procreate.js`), özel fırça kalem rengine boyanır, Procreate aralığı/opaklığı uygulanır; `test/procreate-testi.mjs` — **v118** (b31047e, 2 Ara). **Gerçek Procreate dosyasıyla denenmedi** (örnek dosya üretildi). iPad denemesi (30).
- [i] **ESKİ HATA: desen kalemi seçilen deseni çizgiye yazmıyordu** (2 Ara, işlev taramasında bulundu) — yıldız/damla seçilse de hep kalp çiziyordu, v105'ten beri. Düzeldi — **v118** (b31047e, 2 Ara). iPad denemesi (31).
- [i] **Menü düzeni** — onaylanan düzen uygulandı; inceleyicinin 4 önerisi de yapıldı (bölmede Tek/Çift menüde, düzenleme açıkken Seçim menüsü, dışa aktarmada eski yazı tipi, renk düğmeleri 44 px); ölü menü kodu silindi — **v111** (00198e8, 19 Kas). iPad denemesi aşağıda. İstek: bazı öğeler yanlış bölümde (19 Kas, "menüde bazı yerler çok saçma yerlerde, mesela sesli not görüntüler kısmında, diğerde ne alaka, buzlu kalem de öyle, kalem renk seçme çok aşağıda menüde"). **Önerilen düzen onaylandı** (19 Kas, "bu düzenle başla"):
  - kalem rengi kalem panelinin en üstüne; sıra renk → uç tipi → kalınlık → opaklık → favoriler; basınç/şekil/stabilizatör en altta kapalı "Yazma ayarları"
  - buzlu kalem yalnız kalemler arasında (ayarları kalem panelinde)
  - sesli not → "Metin ve Ses" paneli (sesle yazın yanında)
  - Nesneleri düzenle → Seçim düğmesine (23 Kas: kullanıcı bulamadı → v116'da Fotoğraf ve Dosya panelinde de var)
  - Yapıştır Medya'dan kalkar (v116'da geri geldi: Fotoğraf ve Dosya'da, panoda bir şey varken); "Diğer" bölümü kalkar; Medya paneli adı "Fotoğraf ve Dosya"
  - üç nokta menüsünde tekrar eden (kopya) öğeler kalkar
- [i] **HATA: Medya > "Fotoğraftan Çıkartma Yap" çalışmıyor** (19 Kas, menü incelemesinde bulundu) — panelde `ctx.makeSticker` verilmemiş (`web/js/panels.js` 646. satır çağırıyor); v90 özelliği. Düzeldi — **v111** (00198e8, 19 Kas).
- [i] **Tek sayfa görünümü daha erişilebilir yerde** (19 Kas, "tek sayfa görünümü daha erişilebilir bir yerde olsun") — Tek/Çift artık dikeyde de üst çubukta (önce dikeyde gizliydi); bölmede menüde — **v111** (00198e8, 19 Kas).
- [i] **Chrome sekmesi gibi defter sekmeleri** (19 Kas, "sekmeler Chrome sekmesi gibi açılabilsin") — açık defterler üstte sekme şeridi gibi. Yapıldı: üst çubuğun altında açık defterler şeridi (sabit sıra, ×, +); tek defterde, odak modunda ve yan yanada gizli; Ayarlar'da anahtar; koyu görünümde de (v120) — **v119** (c96e198, 2 Ara). iPad denemesi (36).
- [i] **HATA: Geri Al geçmişi sıfırlanıyor** (19 Kas, "geri tuşu hemen sıfırlanıyor, 2 kere basıyorum örneğin öncekine gitmiyor, kalıyor belli bir yerde") — iki hata düzeltildi: Geri Al geçmişi sayfa çevirince / yazı kutusu-nesne ekleyince / sesle yazınca siliniyordu → artık sayfa başına tutuluyor (son 30 sayfa, defter kapanınca biter); çevirme sırasında önceki/sonraki düğmesine iki hızlı basış tek sayfa gidiyordu → artık iki. Test: `test/geri-al-testi.mjs` — **v115** (76183d3, 19 Kas). iPad denemesi yukarıda (21).
- [i] **Geri Al nesneleri de kapsasın** (19 Kas, v115 sırasında bulundu) — yazı kutusu, fotoğraf, çıkartma, sesli not ve nesne taşıma Geri Al'a girmiyor (yalnız mürekkep geri alınıyor); `web/js/editor.js`'teki ~20 `store.updatePage` çağrısı geçmişe bağlanmalı. v116'daki basılı tut > Sil de Geri Al ile gelmiyor (onay penceresinde yazıyor). Yapıldı: yazı kutusu, foto, çıkartma, post-it, bant, ses notu, buzlu örtü Geri Al'da; taşıma tek adım; silinen foto dosyasıyla geri gelir; basılı tut > Sil artık **onaysız** + "Geri almak için ⟲" bildirimi; `test/geri-al-testi.mjs` 30/30 — **v118** (b31047e, 2 Ara). iPad denemesi (29).
- [i] **Gece mavisi masada seçili "Tümü" etiketi zeminle karışıyor** (19 Kas, v114 sonrası bilinen küçük konu) — rafta etiket çipinin seçili hali koyu masada okunmuyor. Düzeldi — **v118** (b31047e, 2 Ara). iPad denemesi (32).

### Rakip listesi — ilk dalgadan kalanlar
Kaynak: https://claude.ai/artifact/4DXNBCSUMUHur7nEssLmfY (150 madde; "eksik değil fazla olmalıyız")
- [i] Sayfa ve defter arası bağlantılar — nesne menüsü "Daha… > Bağlantı Ekle" (bu defterde sayfa, başka defter + sayfa, web) ve kement çubuğunda "Bağlantı"; PDF dışa aktarmada da bağlantı — **v119** (c96e198, 2 Ara). iPad denemesi (37).
- [i] Dikey sürekli kaydırma modu — üst çubukta Tek | Çift | **Kaydır**, ··· menüsünde ve Ayarlar > varsayılan görünümde (ayar `surekliKaydirma`). Yalnız görünen sayfalar kurulur (100 sayfada en çok 5 tuval); Geri Al son yazılan sayfaya bağlı (görünmüyorsa önce oraya kayar); kalem basılıyken parmak kaydırma/kıstırma yutulur (avuç koruması); "Parmak çizer" ayarında iki parmak kaydırır; kaydırma Geri Al geçmişlerini silmez — **v122** (10bd7c3 + inceleme düzeltmeleri 877d4fc, d157d1d, 2 Ara). Bilinen sınırlar: kıstırmadan sonra kalan tek parmak kaydırmıyor (parmağı kaldırıp koymak gerek); kapak animasyonu kaydırmada yok; kalem 1 sn kıpırdamadan basılı kalırsa avuç koruması düşer. iPad denemesi (53)–(57).
- [i] Defter kilidi — web: yalnız gizlilik kapağı (gerçek şifreleme değil). Face ID kilidi aşağıda native bölümünde. Yapıldı: 4–6 haneli kod (PBKDF2 özeti), rafta buzlu kapak + kilit, aramada içerik gizli; arka plana gidince yeniden kilitleniyor; çöpe atma/silme/sürüm geçmişi kod istiyor — **v119** (c96e198, 2 Ara). iPad denemesi (38).
- [i] Daire çizerek seçme: kalem aracındayken seçim aracına geçmeden, çevresini çizerek seçmek (Goodnotes'taki gibi). Ayrı kement aracı zaten var (editor.js, ink.js finishLasso); o yeniden yazılmayacak. Kalemi basılı tutmak şekil düzeltmeyi tetikliyor; seçme hareketi bununla çakışmamalı. Yapıldı: kapalı halkanın içinde çizgi varsa yanında 2,6 sn "Seç"; şekle dönen daire ve karalama öneri getirmez; Yazma ayarlarında "Daireyle Seç" anahtarı — **v119** (c96e198, 2 Ara). iPad denemesi (41).
- [i] Lazer işaretçi — kalem kutusunda ayrı çubuk, iz ya da nokta, kırmızı/yeşil/mavi, ~1 sn'de söner; sayfaya ve Geri Al'a girmez — **v119** (c96e198, 2 Ara). iPad denemesi (41).
- [i] Kesik ve noktalı çizgi — jel, fineliner, dolma, kurşun, fosforlu ve şekil aracında; favoriye kaydoluyor — **v119** (c96e198, 2 Ara). iPad denemesi (41).
- [i] Eğimle gölgeleyen kurşun kalem (PointerEvent altitudeAngle) — ~29°'nin altında çizgi 7 kata kadar genişler; karalama silme sayılmaz; `test/kalem-ozellikleri-testi.mjs` — **v119** (c96e198, 2 Ara). Gerçek Apple Pencil eğimiyle denenmedi. iPad denemesi (41).

### Rakip listesi — kalan kolay/orta maddeler (seçme)
- [i] Hazır şablon kitaplığı (Cornell, planlayıcı, alışkanlık) — 10 şablon: Cornell, haftalık plan, aylık takvim, alışkanlık, yapılacaklar, dar çizgili, ilkokul, milimetrik, izometrik, nota (`web/js/paper.js`) — **v118** (b31047e, 2 Ara). iPad denemesi (35).
- [i] Nesne kilitleme, gruplama, aynalama — kilitleme, yatay/dikey çevirme (foto, çıkartma, post-it), kementle gruplama (birlikte taşınır, Grubu çöz); hepsi Geri Al'da — **v119** (c96e198, 2 Ara). iPad denemesi (40).
- [i] Tablolar — Metin ve Ses > Tablo (2x2…8x6 ızgara seçici); hücreye dokununca yazma (Scribble), Tab ile hücre geçişi, satır/sütun ekle-sil, başlık satırı, kenarlık/zemin rengi; dışa aktarmada çiziliyor; `test/tablo-testi.mjs` — **v120** (8d9d129, 2 Ara). iPad denemesi (42), (45), (46).
- [i] Yazdırma (sayfa aralığıyla dışa aktarma zaten var: Dışa Aktar > Sayfa Aralığı) — ··· menüsünde ve Dışa Aktar'da "Yazdır…": Bu sayfa / Seçili / Tüm defter, A4/A5/Letter; 30+ sayfada çözünürlük düşüyor; kabukta yazdırma yerine PDF paylaşımı; çıktı hep açık kâğıt — **v120** (8d9d129, 2 Ara). iPad denemesi (43).
- [i] Pomodoro / çalışma zamanlayıcısı — ··· menüsünden, sürüklenebilir hap (`web/js/pomodoro.js`) — **v118** (b31047e, 2 Ara). iPad denemesi (35).
- [i] Ses oynatma hızı (0,5×–2×) — 0,5/1/1,5/2× ses notunda ve oynatıcıda, seçim hatırlanıyor — **v119** (c96e198, 2 Ara). iPad denemesi (39).
- [i] İç içe klasör — klasör içinde Yeni Alt Klasör, basılı tutup başka klasöre sürükleme, "Taşı…" ağaç seçici, "‹ Üst klasör" geri yolu; silinince içindekiler üst klasöre çıkar — **v120** (8d9d129, 2 Ara). iPad denemesi (47).
  - [i] **ESKİ HATA: klasöre konan görsel temizlikte siliniyordu** (2 Ara, v120 incelemesinde bulundu) — düzeldi — **v120** (8d9d129, 2 Ara). iPad denemesi (47).
- [i] Akıllı karanlık mod — Ayarlar > Görünüm (Açık / Koyu / Sistem) + "Koyu sayfa" (açık kâğıt koyu, koyu mürekkep açık, yalnız ekranda); dışa aktarma ve yazdırma hep açık kâğıt — **v120** (8d9d129, 2 Ara). iPad denemesi (44).
  - [i] **HATA: iPad kendiliğinden koyuya geçince açık defter baştan kuruluyordu** (2 Ara, v120 incelemesinde bulundu; Geri Al geçmişi ve ses kaydı gidiyordu) — artık yalnız yeniden çiziliyor — **v120** (8d9d129, 2 Ara). iPad denemesi (44).

### Rakip listesi — dalga 1 (2 Ara, v123)
Ayrıntılı durum ve kalan dalga planı: `takip/rakip-denetimi.md` (v123'te VAR 52 · KISMEN 24 · YOK 74; web'de yapılabilir 41 madde kaldı). Numaralar o dosyadaki madde numaraları. Hepsi **v123** (cccec25, 2 Ara; paket commit'leri aşağıda).
- [i] **P1 kalem** — 2.5 kement türe göre süzgeci, 2.4 kement seçimini yatay/dikey çevirme, 12.4 havadaki Pencil'da uç önizlemesi (ayardan kapatılır), 1.1+1.3 kaligrafi ucu (uç açısı + kontrast; ayar sonradan değişince eski yazı değişmez); çizgi yolu önbelleği (kaligrafi, dolma, basınçlı, kurşun hızlandı; kurşun greni aynalanıyor) — 4f677a1, 9618da7, 834708f; `test/kalem-p1-testi.mjs`. iPad denemesi (58), (59).
- [i] **P1 kalanları** — 1.14 düşük gecikmeli mürekkep (tahmini noktalar / `desynchronized`), sulu boya, sim, yağlı boya, 1.9 yeniden dizme — dalga 1'de yapılmadı → Dalga 2 (2 Ara). Yapıldı **v124**, aşağıda "dalga 2".
- [i] **P4 PDF** — 4.2+11.4 PDF içi bağlantılar (Etsy planlayıcıları; parmakla açılır, avuç korumalı; **kalem bağlantı açmaz — bilinçli**), 4.1 PDF metin seçiminden Vurgula / Altını Çiz / Üstünü Çiz, 4.11 kement görüntüsünü başka sayfaya gönder + kaynağa bağlantı, 4.9 PDF form doldurma (değer sayfada yazı nesnesi; **PDF dosyasına form alanı olarak yazılmıyor; imza alanı yok**) — e6f07a1, 923e938, 18925c2 (kenarlı sayfada bağlantı yeri, avuç koruması, önceden dolu formlar); `web/js/pdfbag.js`, `test/pdf-testi.mjs`. iPad denemesi (60), (61), (62).
- [i] **P3 kütüphane** — 7.11 hızlı not (+ manifest kısayolları; **iOS'ta manifest kısayolu çalışmaz**), 7.4 Favoriler / Son Açılanlar (son açılanlar en çok 8, `web/js/editor.js` 108), 7.2 akıllı klasörler (etiket/tarih/favori kuralı), 7.9 çoklu seçim + toplu taşı/etiketle/favori/çöpe at + sıralama — 56a2571, 325888f; `web/js/kutuphane-kurallari.js`, `test/kutuphane-testi.mjs`. iPad denemesi (64).
- [i] **P5 şablon/sayfa** — 3.7 özel sayfa ölçüsü (en × boy, mm/cm), 3.5 şablon çizgi aralığı/rengi/kalınlığı, 4.4 başka deftere kopyala/taşı, 3.4 Kanban + 4 yeni şablon (Günlük plan, Toplantı notu, Storyboard, Harcama tablosu; toplam 19), 3.6 otomatik tarihli köprülü planlayıcı, 3.8 PDF yanına not alanı (Kenar Boşluğu **yalnız PDF/şablon görselli sayfalarda**) — 227b15f, d317f61, e5b42a7; `web/js/sayfaislem.js`, `web/js/planlayici.js`, `test/sayfa-paketi-testi.mjs`. iPad denemesi (65).
- [i] **P5 kalanı** — 3.10 sayfa içinde alt sayfa → Dalga 2 (2 Ara). Yapıldı **v124**, aşağıda "dalga 2".
- [i] **P8 yeni modüller** — 7.5 içindekiler paneli (`web/js/icindekiler.js`), 11.7 ilk kullanım ipuçları (`web/js/ipucu.js`; Kement › Düzenle keşfedilebilirliği dahil, Ayarlar › İpuçları'ndan yeniden), 4.12 bilgi kartları + aralıklı tekrar (SM-2; `web/js/kartlar.js`, `web/js/tekrar.js`; ezber örtüleri kendiliğinden kart) — 2df2a66, b8b83ba, e5b42a7; `test/kartlar-testi.mjs`. iPad denemesi (63), (65).
- [~] **P8 kalanları** — 9.2 yerel sayfa yorumları, 7.8 kayıtlı görünümler; ayrıca 14.2 `privacy.html` (dalga 1 planındaydı, yapılmadı), 11.6 çıkartma paket altyapısı, 4.13 LaTeX, 4.7 video oynatıcı, 15.3 daktilo, 14.1 gerçek şifreleme → Dalga 2 (2 Ara). **v124'te yapıldı:** 9.2, 7.8, 11.6, 15.3. **Kaldı:** 14.2 `privacy.html`, 4.13 LaTeX, 4.7 video oynatıcı, 14.1 şifreleme.
- [i] **HATA: bazı ayarlar ve alt bar paleti her açılışta sıfırlanıyordu** (2 Ara, dalga 1 incelemesinde bulundu) — ipuçları, kement süzgeci, kaligrafi, uç önizlemesi, yazdırma kâğıdı, örtüler ve palet `DEFAULT_SETTINGS`'te eksikti; eklendi. Kütüphane seçim düğmesi CSS'i kement kalemini bozuyordu, düzeldi — 7666a62 (v123). iPad denemesi (65).
- [i] **İnceleyici bulguları** — kopyada sesli yazı eşleşmesi, kart puanı sessiz kaydediliyor — e5b42a7 (v123).
- [~] **Dalga 2** (sıra `takip/rakip-denetimi.md` "Önerilen sıra"): P2 (önce S'ler: 12.15 kısayollar, 3.3 zoom ön ayarı, 2.10 cetvel ölçeği, 2.11 saydamlık/kırpma, 2.12 sembol kitaplığı, 4.9 imza; sonra M'ler), P6 ses (5.5, 13.3, 5.2), P7 içe/dışa aktarma (4.6 Markdown, 8.4 vektör PDF/SVG, 8.9 zip, 8.10 Evernote), P5 3.10, P1 sulu boya/sim/yağlı boya + 1.9 + 1.14, P8 9.2/7.8 ve kalanları — 2 Ara. **v124'te büyük kısmı yapıldı** (aşağıda). Kalan: P2 M'leri (2.14 zengin metin, 2.15 resim çevresinden akış, 2.2 bağlayıcılar, 12.7 sürükle-bırak, 1.12 büyüteç, 2.11 belge düzeltme, 5.6 video, 11.5 araç çubuğu), P8 (14.2, 4.13, 4.7, 14.1).

### Rakip listesi — dalga 2 (3 Ara, v124)
`takip/rakip-denetimi.md` v124'te VAR 65 · KISMEN 21 · YOK 64; web'de yapılabilir 22 madde kaldı. Hepsi **v124** (841ff13, 3 Ara; canlı doğrulandı), paket commit'leri aşağıda.
- [i] **P6 ses** — ses bölümü `ses.js`'e taşındı (5600585), 5.5 ses dosyası içe aktarma + kaydı paylaşma, 13.3 Sesli Oku, 5.2 kayıtta canlı yazı + transkriptte arama (iOS'ta kayıtla tanıma çakışabilir; güvenilir olanı kabukta) — 065c874, c9185b4. iPad denemesi (66), (71).
- [i] **P8 dalga 2** — 9.2 yerel sayfa yorumları (`yorumlar.js`; PDF'te açılır not), 7.8 kayıtlı görünümler + Sunum (`gorunumler.js`), 3.10 alt sayfa (`altsayfa.js`), 11.6 çıkartma/washi paket altyapısı (`paketler.js`, `zip.js`; içerik İŞ), 15.3 daktilo belgesi (`daktilo.js`) — 959c2e0, f1ff5bb. iPad denemesi (66), (70).
- [i] **P2 nesne/tuval** — 12.15 kısayollar + kısayol listesi (`kisayol.js`), 3.3 yakınlaştırma ön ayarları + dört sayfa (`olcu.js`), 2.10 cetvel cm/inç + uzunluk (**alan ölçümü yok**), 2.11 dikdörtgen kırpma + saydamlık (`gorsel.js`), 2.12 sembol kitaplığı (`semboller.js`), 4.9 kayıtlı imza (`imza.js`), 2.3 hizalama kılavuzları (`hizalama.js`), 2.16 sayfalar arası sürükleme (eşli Geri Al) — 0a3a052, fffdd57; `test/nesne-testi.mjs`. iPad denemesi (66), (68).
- [i] **P7 içe/dışa aktarma** — 4.6 Markdown/metin, 8.9 zip, 8.10 Evernote .enex içe aktarma (`ice-aktar.js`); 8.4 vektör PDF ("Keskin PDF", `vektor-pdf.js`) + tek sayfa SVG — b8f034a, b63da50, 460c4fa; `test/aktar-testi.mjs`. iPad denemesi (66), (69).
- [i] **P1 kalem** — sulu boya, yağlı boya, sim uçları; Kement › Düzenle › Yeniden Diz; tahmini uç (Safari'de getPredictedEvents yok → iPad'de kapalı) — 95a36ee, 70c8a06; `test/kalem-boya-testi`, `test/yeniden-diz-testi`. iPad denemesi (66), (67).
- [i] **İnceleme düzeltmeleri** — daktilo veri kaybı, Evernote `<en-crypt>` sonsuz döngüsü, sunum sayfa eklemiyor, varsayılan PDF türü Görüntü + Keskin PDF Standart kalite, içe aktarma Durdur, alt sayfa çip temizliği, paket zip sınırı, yorum iğnesinde avuç koruması (ed1fb98); Yeniden Diz paragraf ölçüsü/bağlantılar, Fosforlu→kalem geçişinde Jel kalınlığı, sulu boya uç incelmesi uzunluğa bağlı (d97f9c0, 5eb4c2d); eşli Geri Al, grup taşıma, Türkçe F klavyede kısayollar, saydam dışa aktarma, ses izi susunca uyarı (a1a0f78, 95af3cc) — v124. iPad denemesi (67)–(71).
- [ ] **Dalga 3** — P9: 13.4 erişilebilirlik → 13.1 sağdan sola → 13.2 çok dilli arayüz → 2.9 katmanlar → 3.1+3.2 sonsuz tuval + mini harita — 2 Ara.

### Yalnız native (App Store) sürümde
- [ ] Apple Pencil çift dokunma ve sıkma
- [ ] El yazısında arama ve el yazısını metne çevirme (Türkçe desteği önce cihazda doğrulanacak) — 19 Kas kabuk kararıyla el yazısı güzelleştirme de bu cihazdaki tanımayı kullanacak
- [ ] Apple Translation (cihazda, ücretsiz çeviri) — web'de şimdilik MyMemory + Google yedek
- [ ] Gerçek defter kilidi (Face ID)

### Gerçekçilik (Blender) — yön onayından sonra
- [ ] Onaylanan seviyede katmanlı çıktı: beyaz kapak gölgelendirme + kapak UV/maske, uygulama kullanıcının kapak rengini/fotoğrafını birleştirir
- [ ] Klasör aynı yöntemle — yön kararı verildi: B buzlu cam (13 Kas); uygulama işi yukarıda "Yapılıyor"da
- [ ] Rafa entegrasyon ve performans (300 defterde de akıcı)

### App Store hazırlığı (en son)
- ~~Kabuk/native kararı (kullanıcı)~~ (birleştirildi: yukarıdaki [?] "App Store yolu" ile aynı iş, 13 Kas)
- [x] **Hazırlık notu** `docs/app-store-hazirlik.md` (2 Ara): gizlilik etiketleri, izin metinleri, TestFlight'ta denenecekler, inceleme riskleri, satın alma planı, gerçek özellik listesi — cb38940 (2 Ara).
- [i] **iOS izin metinleri** (mikrofon, konuşma tanıma, kamera, fotoğraf) `ios/App/App/Info.plist`'e eklendi; eksikken iOS mikrofona ilk erişimde uygulamayı kapatırdı — cb38940 (2 Ara). Web'i etkilemez; **TestFlight'ta** izin pencereleri görünüyor mu denenecek.
- [ ] Satın alma (abonelik + ömür boyu), Small Business Program — plan taslağı `docs/app-store-hazirlik.md` §5 (2 Ara); model seçimi (ücretsiz + Pro abonelik/ömür boyu mu, tek seferlik ücretli mi) kullanıcıda.
- [?] Gizlilik etiketleri (çeviri metni internete gidiyor — beyan edilmeli) — 2 Ara: etiket taslağı hazır (`docs/app-store-hazirlik.md` §1, cb38940); gizlilik politikası sayfası (`privacy.html`, GitHub Pages) zorunlu. Bekleniyor: sayfa metnine kullanıcı onayı.
- [ ] Mağaza görselleri ve metni — özellik listesi `docs/app-store-hazirlik.md` §6'da (2 Ara); görsel ve metin yok.

---

## Bitti (özet)

`[i]` olanlar canlıda ama iPad denemesi bekliyor (yukarıdaki bölüm).

Takip v86'dan (41ef65b, 29 Eki) başlar; öncesi (raf görünümü, sekmeler, maskot, masa denemeleri) git geçmişinde.

- [x] Marka: nötr gri masa, mat lacivert çubuk, pembe vurgu — v86
- [x] Geri tuşu açık klasöre dönüyor; açılışta beyaz ekran yok — v91 (5725da6)
- [x] 300 sayfalık PDF'te Sayfalar ekranı çökmüyor — v92 (23a265f)
- [x] Basılı tutunca düz çizgi (titreyen el) — v93, v107'de yazıyı bozmayacak şekilde daraltıldı. 2 Ara kullanıcı "basılı tutunca düz çizgi olma yok" dedi → yukarıda [?]
- [x] Sayfa sıralama (6'yı 7'ye taşıma) — v87 (375c42a)
- [x] Sayfa yelpazesi kaldırıldı — v88 (16dc75e)
- [x] ElevenLabs sayfa sesi (#1) — sayfa-cevir.mp3 — v89 (47fd880)
- [x] Fotoğraftan çıkartma yapma — v90 (e8f51c2)
- [x] İnce üst çubuk, odak modu, çubuk rengi (4 hazır + serbest) — v94
- [x] Kaldığın yerden devam: ince şerit, kapatılabilir; yedek hatırlatması da ince şerit — v95 → v104 (Son açılanlar satırı v95'te eklendi, v104'te kullanıcı "çok çirkin" deyince kaldırıldı)
- [x] PDF'te satıra hizalama aç/kapa, fosforlu kalınlık aralığı — v96
- [x] Anında çeviri (PDF seç / fosforlu), üst çubukta 文A — v97, v105
- [x] Defterde ara (⌘F), PDF içindekiler, klavye kısayolları — v98
- [x] Etiketler, kütüphanede içerik araması, okuma modu, seçici silgi — v99
- [x] Sürüm geçmişi, yedek hatırlatması; arka kapak görseli temizlikte silinmiyor — v100
- [i] Sesle eşli not — v101
- [x] Dolma ve fırça kalem — v102 (iPad 19 Kas)
- [i] Karalayarak silme — v103, v105
- [x] Defterden çıkış animasyonu — v104 (iPad 19 Kas, "animasyon yarıda kalmıyor")
- [i] Desen kalemi + fırça içe aktarma, sesle yaz, yer işareti (adsız, renk değişir), bölümlü menü, Tüm sayfalara uygula (şablon/renk), "İki sayfayı kapla", buzlu kalem kalem panelinde — v105. 19 Kas iPad: desen/PNG fırça, sesle yaz, dikey üst çubuk tamam; bölümlü menünün düzeni beğenilmedi → v111'de yeniden düzenlendi (Yapılacaklar > Menü düzeni); diğerleri denenmedi.
- [x] Safari gölge izi (görsel kaydırırken) — v106 (iPad 19 Kas, "gölgeler düzeldi")
- [i] Sayfa sesi kâğıt kalkarken, basılı tut Yapıştır — v106
- [x] Stabilizatör zamana bağlı, harfler şekle dönmüyor — v107 (v110 ile yerine geçildi)
- [x] Stabilizatör harfleri küçültmüyor: Akıcı/Yumuşak hıza uyarlanan süzgeç, İpek aynı — v110 (d0a8463; iPad 19 Kas, "her şey yolunda gibi")
- [i] Menü düzeni (renk üstte kalem paneli, Yazma ayarları, Metin ve Ses, Seçim'de Nesneleri düzenle, Fotoğraf ve Dosya), Çıkartma hatası, sesle yaz fontları (Playpen Sans / Patrick Hand / Kalam gömülü), Tek/Çift dikeyde de; ölü menü kodu silindi — v111 (00198e8)
- [i] Beyaz masa varsayılan (raf beyaz, defterde lacivert çubuklar; "Marka gri" Ayarlar > Masa'da) — v112 (04e854a)
- [~] App Store kabuğu iskeleti (Capacitor iOS, CI simülatör derlemesi başarılı; web'de davranış aynı) — v113 (cb52eef); TestFlight secret bekliyor
- [i] Apple tarzı A tasarımı (Defterler rafı, arama, ızgara, sistem yazı tipi, gerçek uçlu kalem kutusu) + açık buzlu cam çubuk varsayılan — v114 (612db73)
- [i] Geri Al geçmişi sayfa başına (sayfa çevirince silinmiyor); hızlı iki basış iki sayfa — v115 (76183d3)
- [i] Paneller Apple tarzı; favori kalemler ve favori renk çıkarma geri; Nesneleri Düzenle/Yapıştır Fotoğraf ve Dosya'da, nesneye basılı tut menüsü; yapılacak/onay kutusu ve ses notu parmak dokunuşu; kalınlık kaydırıcısı — v116 (3895e66)
- [i] Ayarlar, Sayfalar, Sayfa Ekle, Sayfa Boyutu, Dışa Aktar, arama penceresi yeni dilde; beyaz masada kâğıt beyaz; Sayfa Ekle'de seçili sekme okunuyor — v117 (cdabf61)
- [i] Geri Al nesneleri kapsıyor (test 30/30), basılı tut > Sil onaysız; klasörlerin hepsi cama, cam kapak 96 px + yumuşak bulanıklık; klasör yelpazesi; Procreate fırçası; desen kalemi hatası; 10 hazır şablon; çalışma zamanlayıcısı; Gece mavisi etiket; yazma ayarları hatırlanıyor, gizli kutuda favoriler; şekil işareti; buzlu şerit kesik çizgi — v118 (b31047e, 2 Ara)
- [i] Chrome gibi defter sekmeleri; sayfa/defter/web bağlantıları; defter kilidi (gizlilik kapağı); ses hızı 0,5–2×; nesne kilitle/çevir/grupla; lazer işaretçi; kesik/noktalı çizgi; eğimle gölgeleyen kurşun; daireyle seç — v119 (c96e198, 2 Ara)
- [i] Tablolar; Yazdır…; iç içe klasör; akıllı karanlık mod (Açık/Koyu/Sistem + Koyu sayfa); klasör görseli temizlikte silinmiyor; koyuya geçişte açık defter baştan kurulmuyor — v120 (8d9d129, 2 Ara; canlı doğrulandı)
- [i] Desenli ezber bandı (5 desen + renk, Stili/Rengi Değiştir); tema renk paletleri; kement > Görüntü (Kopyala/Paylaş/Sayfaya Ekle, saydam); PDF'te temiz vurgu (hazır renkler, Düz Vurgu, çarpma karışımı); renkli masalarda Apple paneli; Dışa Aktar/Yazdır'da "Ezber Örtülerini Dahil Et"; eski hatalar: buzlu bant 2–4 kez kayıt, PDF satırında fosforlu ucu kayması — v121 (19ba41d, 2 Ara; canlı doğrulandı)
- [i] Dikey sürekli kaydırma (Tek | Çift | Kaydır; yalnız görünen sayfalar kurulur, avuç koruması, Geri Al son yazılan sayfaya bağlı) — v122 (10bd7c3, 877d4fc, d157d1d, 2 Ara; canlı doğrulandı)
- [i] Rakip dalga 1: kement süzgeci/çevirme, uç önizlemesi, kaligrafi + çizgi yolu önbelleği; PDF içi bağlantılar, seçimden vurgula/altını/üstünü çiz, görüntüyü başka sayfaya + kaynağa bağlantı, form doldurma; hızlı not, Favoriler/Son Açılanlar, akıllı klasörler, çoklu seçim + sıralama; özel ölçü, şablon çizgi ayarı, deftere kopyala/taşı, Kanban + 4 şablon (19), tarihli köprülü planlayıcı, PDF yanına not alanı; İçindekiler, ilk kullanım ipuçları, bilgi kartları (SM-2); ayarların sıfırlanması düzeldi — v123 (cccec25, 2 Ara; canlı doğrulandı)
- [i] Rakip dalga 2: ses.js'e taşıma, ses içe aktar/paylaş, Sesli Oku, canlı transkript; yorumlar, görünümler/Sunum, alt sayfa, çıkartma paketleri, daktilo; kısayollar, yakınlaştırma ön ayarları/dört sayfa, cetvel cm, kırpma/saydamlık, semboller, imza, hizalama, sayfalar arası sürükleme; Markdown/zip/.enex içe aktarma, vektör PDF/SVG; sulu/yağlı/sim, Yeniden Diz, tahmini uç; inceleme düzeltmeleri — v124 (841ff13, 3 Ara; canlı doğrulandı)
- [x] GitHub Pages yayını iki kez "No artifacts named github-pages" ile düştü (kod dışı, GitHub gecikmesi) → `pages.yml` ilk deneme düşerse 45 sn bekleyip yeniden deniyor — 9fa663c (23 Kas; v117 canlıda doğrulandı, yeniden deneme adımının gerçek bir düşüşte çalıştığı görülmedi)
- [x] Pinterest sayfa tasarımları sorusu cevaplandı (kişisel kullanım: Şablonlarım; dağıtım: kendi/AI tasarımı)
- [x] Pazar araştırması ve rakip açığı listesi (150 madde) — https://claude.ai/artifact/4DXNBCSUMUHur7nEssLmfY
