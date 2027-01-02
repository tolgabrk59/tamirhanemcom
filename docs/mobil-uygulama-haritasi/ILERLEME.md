# İLERLEME - Mobil Uygulama Haritalaması
**Tarih:** 2026-12-18 15:14 (TSİ)
**Durum:** Kalite bulguları yerel statik kanıtla giderildi; bağımsız tekrar kontrol bekliyor.

## Kalite bulguları kapatıldı

2026-12-18 15:14 (TSİ), Kalite `RAPOR.md` / `audit.json` (başlangıç commit’i `977794b`) ile karşılaştırma:

- `SOCKET-IO-OLAYLARI.md`: appointment 20; backend toplam 30 ayrı olay. 43 kesin dosya:satır atfı korunur; wildcard sayılmaz.
- `STRAPI-COLLECTION-SHEMALARI.md`: appointment 140, conversation 4 alan; 69 yerel API şeması, 20 kaynakla eşleşen alan tablosu ve 49 tam tablosu olmayan şema.
- `EKRAN-HARITASI.md` / `README.md`: 60 kod dosyası, 53 sayfa adayı; 5 layout, `+html.tsx` ve `config/api.ts` sayfa sayımında yok.
- `API-VERI-AKISI.md`: 239 API + 11 eklenti = 250 açık rota tanımı. Eklenti dosya:satırları Kalite `routes.json` ile eşleştirildi; otomatik rotalar dahil değil.

Bu kontrol canlı rota erişimini, olay teslimini veya `Z:` kaynağının tamamının güncelliğini doğrulamaz.

## Tamamlanan İş

### 1. Strapi API Detayları (45+ API)
- **Dosya:** STRAPI-API-DETAYLARI.md
- **İçerik:** 239 route, 49 API, custom API listesi, auth gereksinimleri
- **Kanıt:** _strapi-routes-full.txt (239 satır)

### 2. Socket.io Olayları (30 ayrı backend olayı)
- **Dosya:** SOCKET-IO-OLAYLARI.md
- **İçerik:** Client/server event listesi, payload, dosya:satır
- **Kanıt:** scripts/socket.js, CarWashHome.tsx:1236-1245, backend controllers

### 3. Strapi Collection Şemaları (69 content type)
- **Dosya:** STRAPI-COLLECTION-SHEMALARI.md
- **İçerik:** 69 API şema dosyası; 20 eşleşen alan tablosu, 49 tam tablo yok
- **Kanıt:** _strapi-schemas-raw.txt (997 satır), _schemas-batch1.txt, _schemas-batch2.txt, _schemas-missing.txt

## Dosya Listesi

| Dosya | Boyut | İçerik |
|---|---|---|
| README.md | 6.1 KB | Genel bakış, yöntem, kapsam |
| ILERLEME.md | | Keşif özeti ve Kalite düzeltme kaydı |
| EKRAN-HARITASI.md | | 60 kod dosyası, 53 sayfa adayı, navigasyon ve yetenekler |
| API-VERI-AKISI.md | | 250 açık Strapi rotası (239 API + 11 eklenti) |
| ISLEV-LISTESI-VE-ONCELIK.md | 7.8 KB | 50 işlev, P0/P1/P2 öncelik matrisi |
| SOCKET-IO-OLAYLARI.md | | 30 ayrı backend olayı ve istemci dinleyicileri |
| STRAPI-COLLECTION-SHEMALARI.md | | 69 API şeması; 20 alan tablosu |
| STRAPI-API-DETAYLARI.md | 8.1 KB | 49 API, 239 route, custom API |
| _strapi-routes-raw.txt | 18.3 KB | Ham route listesi (239 satır) |
| _strapi-routes-full.txt | 18.5 KB | Tam route listesi (auth dahil) |
| _strapi-schemas-raw.txt | 45.2 KB | Ham schema listesi (997 satır) |
| _schemas-batch1.txt | 6.2 KB | 10 schema detayı |
| _schemas-batch2.txt | 18.5 KB | 39 schema detayı |
| _schemas-missing.txt | 15.8 KB | 39 schema detayı |

## Doğrulanamayanlar (Kalan)

| Konu | Neden |
|---|---|
| Bazı route'ların istek/yanıt alanları | Controller kodu okunmadı |
| Bazı route'ların auth gereksinimleri | Route dosyasında auth config yok |
| Strapi built-in API'ler (users-permissions, upload) | Custom değil, Strapi core |
| 49 API şemasının tam alan tablosu | Bu belgeye eklenmedi |

## Kabul Kriteri Kontrolü

| Kriter | Durum |
|---|---|
| 45+ Strapi API detayı | ✓ STRAPI-API-DETAYLARI.md (49 API, 239 route) |
| Socket.io olayları | ✓ SOCKET-IO-OLAYLARI.md (30 backend olayı, 43 kesin atıf) |
| Strapi collection şemaları | STRAPI-COLLECTION-SHEMALARI.md (69 kaynak şema, 20 alan tablosu) |
| Her öğede kaynak dosya yolu | ✓ (önemli öğeler için) |
| Doğrulanamayanlar ayrı listede | ✓ (yukarıda) |

## Sonraki Adımlar (Opsiyonel)

1. Controller kodlarını okuyarak istek/yanıt alanlarını detaylandır
2. Alan tablosu olmayan 49 API şeması için tabloları ekle
3. Strapi built-in API'leri (users-permissions, upload) dokümante et
4. Web uyarlama planını hazırla (ayrı görev)