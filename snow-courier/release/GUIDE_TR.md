# Snow Courier — mağazaya çıkış rehberi

Bu rehber, oyunun kodu ve belgeleri hazır olduktan sonra **sizin hesaplarınızla** yapılması gereken adımları sıralar.
Ben (Claude) sizin Apple, Google, AdMob ya da Supabase hesaplarınıza giremem; aşağıdaki adımların hepsi sizin
elinizde. Her adımın yanında "hazır" ya da "sizde" yazıyor.

## 0. Neyin hazır olduğu, neyin olmadığı

| | Durum |
|---|---|
| Oyun, testler, derleme (`npm run verify`) | hazır |
| Mobil kabuk (Expo, WebView) iki platform için paketleniyor | hazır (CI'da kontrol ediliyor) |
| Mağaza metinleri, 8 dil | hazır — **İngilizce ve Türkçe dışındakileri bir ana dil konuşuruna okutun** |
| Gizlilik politikası ve destek sayfası | taslak hazır, **e-posta adresini ve içeriği siz onaylayın** (hukuki tavsiye değildir) |
| Ekran görüntüleri ve Play kapak görseli | betikle üretiliyor (`npm run store:shots`) |
| Reklam onay (consent) formu kodu | hazır, **AdMob konsolunda mesajı sizin oluşturmanız gerekiyor** |
| Çevrimiçi skor tabloları | kod ve şablon hazır, **sunucuyu sizin kurmanız gerekiyor** (isteğe bağlı) |
| Gerçek telefonda performans (fps) testi | **yapılmadı** — çıkıştan önce mutlaka deneyin |
| Gerçek reklam kimlikleri, imzalama, mağaza hesapları | sizde |
| Çeviri doğruluğu (oyun içi 6 dil + mağaza metinleri) | makine yazımı, ana dil konuşuru okumadı |

## 1. Hesaplar (sizde)

1. **Apple Developer Program** — yıllık üyelik ücreti var; güncel tutarı developer.apple.com'da görün. App Store Connect'te
   yeni bir uygulama oluşturun: ad **Snow Courier**, bundle id **`com.karagozstudios.snowcourier`** (`app/app.json` ile aynı olmalı).
2. **Google Play Console** — tek seferlik kayıt ücreti var; güncel tutarı Play Console'da görün. Yeni açılan kişisel
   hesaplarda üretime çıkmadan önce **kapalı test** (belirli sayıda test kullanıcısı, belirli gün) şartı olabiliyor: sayıyı ve
   süreyi Play Console'daki güncel kuraldan okuyun, takvimi ona göre yapın. Paket adı **`com.karagozstudios.snowcourier`**.
3. **Expo (EAS)** hesabı — ücretsiz katman yeterli olabilir: `npm i -g eas-cli && eas login`.

## 2. Reklamlar — AdMob (sizde)

Şu an uygulama **Google'ın test reklam kimlikleriyle** çalışıyor; gerçek reklam göstermez ve sizi hesap açısından riske atmaz.

1. admob.google.com'da iki uygulama ekleyin (iOS ve Android) ve her biri için **Ödüllü (Rewarded)** bir reklam birimi açın.
2. `app/app.json` içindeki iki `ca-app-pub-3940256099942544~…` uygulama kimliğini kendi **uygulama** kimliklerinizle değiştirin.
3. Reklam birimi kimliğini derleme ortamına verin: `eas env:create` (ya da `eas.json` içinde `env`) ile
   `EXPO_PUBLIC_ADMOB_REWARDED_ID=ca-app-pub-…/…`. iOS ve Android için ayrı birim kullanıyorsanız ortamı profile göre ayırın.
4. **Onay mesajı (zorunlu, AB/İngiltere için):** AdMob → *Gizlilik ve mesajlaşma* → GDPR mesajı oluşturup iki uygulamaya bağlayın.
   Kod hazır: uygulama açılırken `AdsConsent.gatherConsent()` çalışır; form gerekiyorsa gösterilir, **onay yoksa hiç reklam istenmez**
   (oyun reklamsız da çalışır). Form gereken bölgelerde Ayarlar'da "Reklam gizlilik seçenekleri" satırı çıkar.
5. Kök dizindeki `app-ads.txt` zaten var (`google.com, pub-8053543499343532, DIRECT, …`). Mağaza kayıtlarındaki **geliştirici web sitesi**
   `karagozstudios.com` olmalı ki AdMob dosyayı bulsun.
6. iOS'ta izleme izni: kabuk yalnızca kişiselleştirilmemiş reklam ister. AdMob'un Apple rehberi ATT isteğini şart koşuyorsa
   `expo-tracking-transparency` ekleyip onay formundan önce çağırın (ayrıntı: `PRIVACY_FORMS.md`).
7. Kendi reklamlarınıza **asla** kendiniz tıklamayın; test cihazınızı AdMob'a tanımlayın.

## 3. Çevrimiçi skor tabloları — Supabase (sizde, isteğe bağlı)

Kurmazsanız oyun yine çalışır, tablo yerine cihaz içi ilk on listesi görünür. Kurarsanız (`server/README.md` ayrıntılı):

1. supabase.com'da proje oluşturun, bölgeyi kullanıcılarınıza yakın seçin (gizlilik politikasında bölgeyi belirtmek isterseniz yazın).
2. SQL editöründe `server/schema.sql` dosyasını çalıştırın.
3. `npm run server:build` sonra `supabase functions deploy submit-score --project-ref <ref>`.
4. Oyunu proje adresi ve **anon** anahtarla derleyin. Yerelde: `VITE_BOARD_URL=https://<ref>.supabase.co VITE_BOARD_KEY=<anon key> npm run build`.
   EAS bulut derlemesinde aynı iki değişkeni `eas env:create` ile (ad: `VITE_BOARD_URL`, `VITE_BOARD_KEY`; **anon** anahtar herkese
   açıktır, **service role anahtarını asla** koymayın) ekleyin; oyun derlemesi bulutta yeniden yapılır (bkz. bölüm 7).
5. Bilmeniz gerekenler: oyun tabloya **her koşudan sonra kendiliğinden** gönderir (onay sormaz); bot/hile engeli yok, yalnızca
   skor tekrar oynatılarak doğrulanıyor; isim denetimi yok. İsterseniz önce "çevrimiçi sıralamaya katılmak ister misin?" sorusu
   eklenmesini isteyebilirsiniz — bu bir kod değişikliği.
6. Not: bu oturumda Supabase hesabınıza erişimim yok (proje listeleme izni yok), bu yüzden hiçbir şey dağıtılmadı.

## 4. Gizlilik ve destek sayfaları

* Dosyalar: kök dizinde `snow-courier-privacy.html` ve `snow-courier-support.html` (İngilizce + Türkçe; Golden Town sayfalarıyla aynı düzen).
* Siteniz GitHub Pages ile `karagozstudios.com` üzerinden yayınlanıyorsa, bu dal ana dala birleşince adresler:
  `https://karagozstudios.com/snow-courier-privacy.html` ve `…/snow-courier-support.html`. Mağaza formlarına bunları yazın.
* İletişim e-postası Golden Town sayfalarındakiyle aynı; başka bir adres isterseniz iki dosyada da değiştirin.
* Politikayı gerçekten yaptığınız şeye göre okuyun: çevrimiçi tabloları açacak mısınız, reklamları, çocuklara yönelik mi
  yayınlıyorsunuz — cevaplara göre metin değişir. Hukuki bir inceleme yerine geçmez.

## 5. Mağaza metinleri

* Kaynak: `release/store-listing.json`. `npm run store:text` karakter sınırlarını (ad 30, alt başlık 30, kısa açıklama 80, anahtar
  kelime 100, açıklama 4000…) denetler ve kopyala-yapıştır sayfasını `release/STORE_LISTING.md` olarak yazar.
* İngilizce ve Türkçe referans metinlerdir. Almanca, İspanyolca, Fransızca, Portekizce, Rusça, İtalyanca metinleri yayımlamadan önce
  bir ana dil konuşuruna okutun (ya da yalnızca İngilizce ve Türkçeyle başlayın).
* Yaş derecelendirmesi ve gizlilik formu cevapları: `release/PRIVACY_FORMS.md`.

## 6. Ekran görüntüleri ve kapak görseli

```bash
cd snow-courier
npm run build
npm run store:shots                      # release/screenshots/ klasörüne yazar
npm run store:shots -- --sizes ios69     # tek boyut
```

* iPhone 6,9" (1320×2868), iPhone 6,5" (1284×2778), Android telefon (1080×2400) ve Google Play kapak görseli (1024×500).
  Her boyutta menü, köy, dükkân, teslimat, şehir merkezi, gece, tünel, liman ve kar küreme aracı sahneleri. Görseller oyunun kendisinden
  alınır, çizim değildir; yüklemeden önce **hepsine bakın**.
* App Store en az bir cihaz boyutu ister (güncel gereksinimi App Store Connect'te kontrol edin); Play en az iki ekran görüntüsü ister.
* Simge: `app/assets/icon.png` (1024×1024). Play için 512×512 gerekir; aynı dosyayı küçültüp yükleyin. Yenilemek için `node scripts/make-icon.mjs`.
* iPad desteği kapalı (`supportsTablet: false`), iPad görüntüsü gerekmez.

## 7. Derleme ve gönderme

```bash
cd snow-courier
npm ci && npm run verify         # tip denetimi, testler, üretim derlemesi
cd app && npm ci
eas build --platform android --profile production
eas build --platform ios --profile production
eas submit --platform android    # ve ios
```

* Oyun, kabuğa `app/src/gameHtml.ts` olarak gömülür; bu dosya **üretilir ve git'te yoktur**. Bulut derlemesi için `app/package.json`
  içine `eas-build-post-install` komutu eklendi: bulutta önce web bağımlılıklarını kurar, oyunu derler ve gömer. **Bu bulut akışını
  burada deneyemedim** (EAS hesabım yok); ilk derleme "gameHtml" bulunamadı gibi bir hata verirse iki çıkış yolu var: yerelde
  `cd app && npm run embed && eas build --local`, ya da deponun kökünde bir `.easignore` oluşturup `snow-courier/app/src/gameHtml.ts`'yi
  yok sayılanlardan çıkarmak (önce yerelde `npm run embed`).
* İlk iOS derlemesinde EAS Apple hesabınızı ve imzalama sertifikalarını sorar; `eas.json` sürüm numarasını otomatik artırır.
* **Mağazaya göndermeden önce** iç test (Play) ve TestFlight (Apple) ile gerçek bir telefonda deneyin: (1) akıcılık — Ayarlar'da
  Grafik: Otomatik / Yüksek / Düşük / 30 fps'i deneyin; (2) ses; (3) çentikli ekranda arayüz; (4) arka plana atınca duraklama;
  (5) Android geri tuşu; (6) test reklamı gösterilip ödül veriliyor mu; (7) çevrimdışı açılış.

## 8. Sık görülen red nedenleri

* Gizlilik politikası adresi açılmıyor ya da uygulamadaki gerçeği anlatmıyor.
* Test reklam kimlikleriyle gönderilmiş sürüm, ya da gerçek kimlikle test sırasında kendi reklamlarına tıklama.
* Veri güvenliği / gizlilik formu ile gerçek davranış arasında fark (örn. reklam kimliği).
* Ekran görüntülerinde uygulamada olmayan şeyler (burada hepsi oyundan alındığı için sorun olmamalı).
* Yeni kişisel Play hesaplarında kapalı test şartının atlanması.

## 9. Çıkıştan sonra

* `app/app.json` içinde `version` ve `ios.buildNumber` / `android.versionCode` değerlerini her güncellemede artırın.
* Oyunun benzetimini veya parça üretimini değiştirirseniz `src/core/replay.ts` içindeki `SIM_VERSION` değerini artırın (eski tekrarlar
  sunucuda doğrulanmaz).
