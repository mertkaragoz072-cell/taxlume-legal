# Cats & Bakery – Yayın kontrol listesi (1.0)

## Oyun tarafı (hazır)
- [x] Öğretici: Fındık Nine ilk müşteriden Market'in açılışına kadar oyuncuyu gezdirir; "Geç" ile atlanır, Ayarlar › "Rehberi baştan izle" ile tekrar izlenir.
- [x] Bütün paneller aydınlık, tek tip tasarımda (kartlar, düğmeler, ilerleme çubukları, mağaza).
- [x] Küçük telefon (iPhone SE, 375×667) ve büyük telefon (393×852) ekranlarında bütün paneller kontrol edildi (web önizleme).
- [x] Kayıt: eski sürümlerin kayıtları yükleniyor, bozuk kayıt yedeklenip onarılıyor.
- [x] Çökme sonrası açılış ekranı: "Tekrar dene" / "Basit görünümle aç".
- [x] Ayarlar: destek e-postası, gizlilik bağlantısı, sürüm satırı.
- [x] Testler: `npm test` (403), `npx tsc --noEmit`, `node scripts/ui-smoke.cjs` (49 adım), robot oyuncu 65 gün (bütün içerik açılıyor).

## Derleme (Codemagic)
- Xcode **26.6** sabit (`codemagic.yaml`). `latest` (27.2) ile derlenen sürümler telefonda açılışta çöküyordu; yükseltmeden önce bir deneme derlemesi yap.
- Derleme numarası Codemagic'in `BUILD_NUMBER`'ından gelir (her derleme yeni numara).
- Dal: `claude/bakery-street-step1`.

## Ödüllü reklamlar (AdMob)
- Oyuncu yalnızca Görevler › Bugün'deki "Reklam izle, ödül kazan" kartından (ve Elmas Dükkânı'ndan) isterse izler: altın kesesi (3/gün), +3 elmas (2/gün), hızlı fırın (4/gün), ekstra sürpriz kutusu (1/gün). Hiçbir reklam kendiliğinden açılmaz.
- Şu an Google'ın **test** kimlikleri var (reklamlarda "Test Ad" yazar, gelir getirmez). Yayından önce:
  1. AdMob'da uygulamayı ekle (iOS ve Android ayrı), her biri için bir **Rewarded** (ödüllü) reklam birimi oluştur.
  2. Uygulama kimliklerini (`ca-app-pub-…~…`) ve reklam birimi kimliklerini (`ca-app-pub-…/…`) bana gönder: `app.json` ve `src/config.js` (ADS) güncellenir.
  3. AdMob › Privacy & messaging: GDPR mesajını oluştur (AB/İngiltere onay formu).
  4. karagozstudios.com'a `app-ads.txt` dosyasını koy (AdMob satırı verir).

## Yayından önce senin yapacakların
1. **Telefonda tam bir deneme:** yeni kurulumla öğreticiyi baştan sona oyna; Market'i aç; birkaç gün oyna. (Bu oturumda her şey web önizlemesinde denendi, gerçek telefonda değil.)
2. **Gizlilik sayfası:** https://karagozstudios.com/ altında gizlilik metnini yayınla (metin: `docs/MAGAZA.md` › Gizlilik politikası). Ayarlar'daki "Gizlilik" düğmesi şimdilik ana sayfayı açıyor; sayfanın adresi belli olunca söyle, bağlantıyı değiştireyim.
3. **App Store Connect:** `docs/MAGAZA.md`deki metinler, kategori, yaş (4+, "Contains Ads"), App Privacy (reklam verisi, takip yok).
4. **Ekran görüntüleri:** hazır (`docs/appstore/`, `docs/CatsBakery_AppStore_Gorselleri.zip`).
5. TestFlight'ta son derlemeyi "Submit for Review" ile incelemeye gönder.
