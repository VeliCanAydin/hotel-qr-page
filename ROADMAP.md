# Roadmap

Üç fazlı geliştirme planı. Faz ayrımı **efor + risk + bağımlılık** üçlüsüne göre yapıldı:
Faz 1 güveni sağlar (bug'sız taban), Faz 2 ölçeği ve operasyonu sağlar, Faz 3 ürünü büyütür.

---

## Faz 1 — Hemen halledilebilecekler

Yeni altyapı gerektirmeyen, izole ve çoğu bugünkü davranışı düzelten işler.

- [x] **Timezone sabitleme** — `lib/reservations.ts`'teki `todayISO()` sunucu saatine bakıyor;
  Vercel UTC'de çalıştığı için misafir erişimi Türkiye saatiyle 00:00–03:00 arasında yanlış
  hesaplanıyor. Tarih üretimi `Europe/Istanbul`'a sabitlenecek; aynı deseni kullanan diğer
  yerler (dashboard istatistikleri, seed) aynı yardımcıya bağlanacak.
- [x] **Login sorgusuna `checkIn <= today` koşulu** — bugün çıkan/giren misafir çakışmasında
  yanlış rezervasyona giriş ihtimalini kapatır.
- [x] **Sipariş anında oda numarasını DB'den okuma** — `createRoomServiceOrder` oda numarasını
  JWT'den değil `findActiveReservation` sonucundan alacak. Oda değişikliği senaryosunda
  siparişin yanlış kapıya gitmesini önler.
- [x] **AI chat route'una timeout + temel koruma** — dış servise giden `fetch`'e
  `AbortSignal.timeout`, yanıttaki `cost_usd` loglama, istek gövdesine boyut sınırı.
  (Gerçek rate limit Faz 2'de — KV gerektiriyor.)
- [x] **Check-out sırasında açık sipariş uyarısı** — Guest List'te check-out yaparken o odanın
  tamamlanmamış siparişi varsa confirm dialog'da gösterilecek.

## Faz 2 — Orta efor, yüksek kazanç

Yeni bir desen ya da küçük bir altyapı parçası isteyen, tasarım riski düşük işler.

- [x] **Public içerik cache'i** — `cacheComponents` açıldı; public okumalar `lib/content.ts`'te
  `use cache` + `cacheTag` ile cache'leniyor (tag'ler `lib/cache-tags.ts`), admin mutasyonları
  `updateTag` ile anında invalidate ediyor. Public rotalar PPR'a geçti; layout'lardaki oturum
  kontrolleri Suspense'e taşındı. Yan kazanım: `getHotelInfo` action'ı artık admin-auth'lu
  (Wi-Fi şifresi public endpoint'ten sızmıyor).
- [ ] **Rate limiting (login + AI chat)** — Upstash Redis (Vercel Marketplace) ile IP/oturum
  bazlı sınır. Login brute-force yüzeyini ve AI maliyet riskini kapatır.
- [x] **Orders/support pagination** — orders ve support ekranları en yeni 100 kayıtla açılıyor,
  `?limit=` + "Load older" ile eskiler yükleniyor; "yeni kayıt" bildirimi id karşılaştırmasına
  geçirildi (eski sayfa yüklenince yanlış toast atmıyor).
- [x] **Housekeeping hızlı istek butonları** — portal ana sayfasında "Quick Requests" kartı
  (havlu / temizlik / buklet / geç checkout). Oda+isim doğrulanmış oturumdan geliyor; oda başına
  aynı türde tek açık istek (spam koruması). Admin support ekranına mevcut polling'le düşüyor.
- [x] **Menü öğesi geçici kapatma** — `room_service_items.is_available` kolonu + admin ekranında
  Switch ("Sold out"). Kapalı öğe misafir menüsünden gizleniyor (cache tag'iyle anında) ve
  sipariş action'ında reddediliyor. Not: restoran menüleri şablon-tabanlı yönetildiği için bu
  toggle bilinçli olarak yalnız oda servisinde; a-la-carte tarafı ayrı bir canlı-menü UI'ı ister.

## Faz 3 — En zorlayıcılar

Her biri kendi başına mini proje; başlamadan önce ayrıca tasarım konuşması gerektirir.

- [x] **Çoklu dil (i18n)** — 4 dil (en temel, tr/de/ru) URL segmentiyle (`/[locale]/...`,
  next-intl + `messages/*.json`); kök `/` Accept-Language'a göre yönlendiriyor, dashboard
  locale'siz kaldı. DB içeriği polimorfik `content_translations` tablosuyla çevriliyor
  (eksik çeviri İngilizce'ye düşer), okuma `lib/content.ts`'te locale parametreli `use cache`
  ile dil başına cache'leniyor. Admin `/dashboard/content/translations` generic ekranından
  çeviri giriliyor (`updateTag` ile anında yayında). AI chat seçili dilde yanıtlıyor; push
  bildirimleri rezervasyona yazılan `locale` ile misafirin dilinde gidiyor
  (`lib/push-messages.ts`). Uygulama planı: `docs/i18n-plan.md`.
- [ ] **Restoran/spa slot rezervasyonu** — kapasiteli zaman dilimi modeli (slot tablosu,
  çakışma kontrolü, iptal akışı), admin doluluk ekranı, misafir takvim UI. Eşzamanlılık
  (aynı slota iki kişi) doğru kurgulanmalı.
- [x] **Web Push bildirimleri** — sipariş durumu (onay/teslim/iptal), destek isteği yanıtı ve
  check-in onayı push atıyor. `web-push` + VAPID (`lib/push.ts`, env: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`,
  `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`), `push_subscriptions` tablosu rezervasyon koduna bağlı,
  `public/sw.js` yalnız push (offline kapsam dışı). Portal ana sayfasında izin kartı; iOS'ta
  ana ekrana ekleme yönergesi gösteriliyor (push yalnız kurulu PWA'da). Check-out subscription'ları
  siliyor; push servisi 404/410 dönen endpoint'ler otomatik temizleniyor.
- [ ] **Folyo/harcama özeti + express checkout** — önce sistem-içi harcamaların (oda servisi)
  özeti, tam sürüm PMS entegrasyonuna bağlı.

---

## Tamamlanan Stabilizasyon & Operasyon İyileştirmeleri

Fazlara paralel olarak tamamlanan kalite, güvenlik ve operasyon geliştirmeleri:

- [x] **Portal feedback DB kalıcılığı** — `/portal/feedback` ve `/feedback` formları
  `createGuestFeedback` ile `guest_feedbacks` tablosuna yazılıyor; portalda aktif
  rezervasyon bilgileri (misafir adı, oda no, konaklama tarihleri) otomatik dolduruluyor
  ve NPS + kategori puanları saklanıyor.
- [x] **Misafir talep takibi (`/portal/requests`)** — girişli misafirler kendi
  destek/şikayet taleplerini, durum rozetlerini (`open` / `in-progress` / `resolved`) ve
  personel yanıtlarını portaldan takip edebiliyor.
- [x] **Admin feedback follow-up akışı** — `guest_feedbacks` üzerinde `staffResponse`,
  `staffActionNote`, `staffResponseBy` ve `staffResponseAt` alanlarıyla admin panelinden
  aksiyon alma ve takip bekleyen düşük puan/negatif yorumları filtreleme.
- [x] **Operasyonel dashboard KPI'ları + sidebar rozetleri** — `getOperationalOverview`
  ile izin-duyarlı canlı KPI kartları (aktif oda servisi, açık destek talepleri, in-house
  misafirler, NPS ve takip bekleyen feedback) ve sidebar'da bekleyen/açık sayım rozetleri.
- [x] **SLA zaman damgaları + `reservationCode` attribution + DB indeksleri** —
  `room_service_orders` (`confirmedAt`, `onTheWayAt`, `deliveredAt`, `cancelledAt`) ve
  `guest_support_requests` (`firstResponseAt`, `resolvedAt`) için SLA zaman damgaları;
  feedback ve destek kayıtlarında `reservationCode` eşlemesi; sık sorgulanan kolonlarda
  PostgreSQL indeksleri.
- [x] **Calorie-vision & upload sertleştirmesi** — `lib/image-validation.ts` üzerinden
  magic-byte görsel doğrulama (`/api/upload`, `/api/support-upload`, `/api/calorie-vision`),
  `/api/calorie-vision` için oturum doğrulaması ve `public/` görsel optimizasyonu.
- [x] **`bun test` birim test paketi** — `lib/__tests__/` altında çekirdek yardımcıların
  otomatik birim testleri.
- [x] **Faz 3 — Operasyonel Zeka, Personel Push & SaaS'sız QR Analitiği (`/dashboard/insights`)** —
  - **Action Radar & Insight → Action:** In-house servis kurtarma listesi (çıkışa kalan güne göre öncelikli, inline takip notu + ön-doldurulmuş kurtarma push'u), 14 günlük oda/kat arıza radarı ve SLA gecikme uyarıları.
  - **Operasyon & Hibrit Haftalık Özet:** Oda servisi ciro/AOV/SLA/saatlik yoğunluk/top ürünler, destek SLA, NPS + kategori kırılımı, kopyalanabilir kural-tabanlı özet + isteğe bağlı butonla çalışan haftalık cache'li AI yorum özeti (`GEMINI_API_KEY` / `OPENAI_API_KEY`, PII gönderilmez).
  - **Personel Web Push & Sistem Sağlığı:** Mevcut VAPID altyapısıyla yeni sipariş, şikayet ve in-house düşük puan bildirimleri (`admin_push_subscriptions`); Super Admin için cron heartbeat, AI/kalori kullanım & maliyet ve tablo boyutları kartı (`system_meta`).
  - **SaaS'sız QR & Dönüşüm Hunisi + QR Üretici:** `analytics_daily_metrics` günlük write-time rollup tablosu (`ANALYTICS_ENABLED` kill-switch'li), PPR-güvenli `sendBeacon` batch izleyici, oda servisi & spa/restoran dönüşüm hunileri, 4 dilli kural-tabanlı AI konu takibi ve yerleşik SVG/PNG QR kod üretici.
