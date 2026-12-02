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

## Yayından önce senin yapacakların
1. **Telefonda tam bir deneme:** yeni kurulumla öğreticiyi baştan sona oyna; Market'i aç; birkaç gün oyna. (Bu oturumda her şey web önizlemesinde denendi, gerçek telefonda değil.)
2. **Gizlilik sayfası:** https://karagozstudios.com/ altında gizlilik metnini yayınla (metin: `docs/MAGAZA.md` › Gizlilik politikası). Ayarlar'daki "Gizlilik" düğmesi şimdilik ana sayfayı açıyor; sayfanın adresi belli olunca söyle, bağlantıyı değiştireyim.
3. **App Store Connect:** `docs/MAGAZA.md`'deki metinler, kategori, yaş (4+), "Data Not Collected".
4. **Ekran görüntüleri:** 6,9" iPhone (1320×2868) ve 13" iPad (2064×2752). İstersen web önizlemesinden hazırlarım.
5. TestFlight'ta son derlemeyi "Submit for Review" ile incelemeye gönder.
