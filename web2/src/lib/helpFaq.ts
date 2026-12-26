/** Help center questions, copied verbatim from mobile app/(user)/HelpCenter.tsx. */
export type HelpItem = { q: string; a: string }
/** color: the category colour of the mobile list, drawn by the panel only. */
export type HelpCategory = { id: string; title: string; color: string; items: HelpItem[] }

export const HELP_FAQ: HelpCategory[] = [
  {
    id: 'randevu',
    title: 'Randevu İşlemleri',
    color: '#3B82F6',
    items: [
      {
        q: 'Randevu nasıl oluşturulur?',
        a: 'Ana sayfada "Randevu Al" butonuna tıklayın veya servis detay sayfasından "Randevu Oluştur" seçeneğini kullanın. Aracınızı seçin, istediğiniz hizmetleri belirleyin, uygun tarih/saat seçin ve randevunuzu onaylayın.',
      },
      {
        q: 'Randevumu iptal edebilir miyim?',
        a: '24 saatten fazla kala: %100 iade.\n6-24 saat arası: %70 iade veya ücretsiz yeni randevu.\n3-6 saat arası: %50 iade veya ücretsiz yeni randevu.\n3 saatten az kala: İade yok, ancak 7 gün içinde aynı servisten ücretsiz yeniden randevu hakkı.',
      },
      {
        q: 'Randevuma gecikeceğim, ne yapmalıyım?',
        a: 'Randevu saatiniz geldiğinde veya 1 saat öncesinde "Gecikeceğim" butonuna basarak gecikme bildirimi yapabilirsiniz. 15, 30, 45 veya 60 dakika gecikme süresi seçebilirsiniz. Gecikme bildirimi tek seferlik yapılabilir.',
      },
      {
        q: 'Randevuma katılamazsam ne olur?',
        a: 'Servis tarafından "Kullanıcı Gelmedi" olarak işaretlenirsiniz. 24 saat içinde aynı servisten ücretsiz telafi randevusu alabilirsiniz. Süre dolduğunda servis ödemenin %80\'ini alır. Gecikme bildirimi yapıp da gelmezseniz telafi hakkınız geçersiz olur.',
      },
      {
        q: 'Servis tarih önerdiğinde ne yapmalıyım?',
        a: 'Servis size uygun bir tarih/saat önerdiğinde "Onayla" ile kabul edebilir veya "Reddet" ile farklı tarih önerebilirsiniz. Onayla derseniz randevunuz kesinleşir.',
      },
    ],
  },
  {
    id: 'odeme',
    title: 'Ödeme ve İadeler',
    color: '#10B981',
    items: [
      {
        q: 'Hangi ödeme yöntemleri kabul ediliyor?',
        a: 'Kredi/banka kartı ve TamirHanem cüzdan kredisi ile ödeme yapabilirsiniz. Kart bilgilerinizi her ödemede NomuPay\'in 3D Secure güvenli ödeme sayfasında girersiniz; TamirHanem kart bilgisi almaz ve saklamaz.',
      },
      {
        q: 'Cüzdan kredisi nasıl çalışır?',
        a: 'TamirHanem Cüzdanı, platformun size tanımladığı promosyon ve sadakat kredilerini tutar: davet ödülü, tamamlama bonusu ve kampanya kredileri. Cüzdana para yüklenemez; kredi randevu bedelinden 1 TL = 1 TL olarak düşülür, kalan tutar kartla ödenir. Kredi nakde çevrilemez ve 12 ay içinde kullanılmalıdır. Kredinizi "Profil > Cüzdan" sayfasından takip edebilirsiniz.',
      },
      {
        q: 'İade ne zaman yansır?',
        a: 'Kartla ödediğiniz tutar, ödemenin yapıldığı karta iade edilir; iade 10 iş günü içinde başlatılır, bankanıza yansıması 5–15 iş günü sürebilir. Randevuda cüzdan kredisi kullandıysanız bu kısım anında kredi olarak cüzdanınıza geri döner. İşletme onaylamadan iptal ettiğiniz randevularda ödemeniz her zaman tam iade edilir.',
      },
      {
        q: 'Güvence blokesi nedir?',
        a: 'Randevu oluşturduğunuzda hizmet bedeli cüzdanınızda "bloke" edilir. Randevu tamamlandığında servise aktarılır, iptal durumunda iade politikasına göre iade edilir.',
      },
    ],
  },
  {
    id: 'hizmet',
    title: 'Hizmetler ve Fiyatlandırma',
    color: '#F59E0B',
    items: [
      {
        q: 'Hangi yıkama hizmetleri mevcut?',
        a: 'İç yıkama, dış yıkama, iç+dış yıkama, motor yıkama, detaylı temizlik, boya koruma, seramik kaplama, pasta cila, koltuk yıkama, torpido temizliği, araç koku giderme ve daha birçok hizmet mevcuttur. Her servisin sunduğu hizmetler farklılık gösterebilir.',
      },
      {
        q: 'Fiyatlar neden servisten servise farklı?',
        a: 'Her servis kendi fiyatlandırmasını belirler. Fiyatlar araç tipine (otomobil, SUV, minibüs, pickup) göre değişiklik gösterebilir. Servis detay sayfasında tüm hizmetlerin güncel fiyatlarını görebilirsiniz.',
      },
      {
        q: 'Kampanya ve indirimlerden nasıl faydalanırım?',
        a: '"Fırsatlar" sekmesinden aktif kampanyaları görüntüleyebilirsiniz. İlk Yıkama, Müdavim, Fırsat Saatleri gibi farklı kampanya türleri mevcuttur. Randevu oluştururken uygun kampanyalar otomatik olarak uygulanır.',
      },
      {
        q: 'Sadakat programı nasıl çalışır?',
        a: 'Aynı servisten belirli sayıda yıkama yaptığınızda sadakat ödülleri kazanırsınız. Her serviste farklı puanlama olabilir. Ayrıca TamirHanem platform sadakati ile genel kullanım ödülleri de kazanabilirsiniz.',
      },
    ],
  },
  {
    id: 'hesap',
    title: 'Hesap ve Profil',
    color: '#8B5CF6',
    items: [
      {
        q: 'Araç bilgilerimi nasıl güncellerim?',
        a: '"Profil > Araçlarım" sayfasından mevcut araçlarınızı düzenleyebilir veya yeni araç ekleyebilirsiniz. Marka, model, yıl, plaka, kilometre ve yakıt türü bilgilerini güncelleyebilirsiniz.',
      },
      {
        q: 'Bildirim ayarlarımı değiştirebilir miyim?',
        a: '"Profil > Bildirim Ayarları" sayfasından randevu hatırlatmaları, araç hatırlatmaları, servis güncellemeleri, kampanya bildirimleri ve sistem bildirimlerini ayrı ayrı açıp kapatabilirsiniz.',
      },
      {
        q: 'Şifremi unuttum, ne yapmalıyım?',
        a: 'Giriş ekranında "Şifremi Unuttum" bağlantısına tıklayın. Kayıtlı telefon numaranıza bir doğrulama kodu gönderilecektir. Kodu girdikten sonra yeni şifrenizi belirleyebilirsiniz.',
      },
      {
        q: 'Hesabımı nasıl silebilirim?',
        a: '"Profil > Gizlilik ve Veri (KVKK) > Hesabımı Sil" adımlarıyla hesabınızı silebilirsiniz. Talebiniz 30 gün içinde işlenir; yasal saklama yükümlülüğü olan mali kayıtlar dışındaki verileriniz silinir. tamirhanem.com/hesap-silme adresinden de talep oluşturabilirsiniz.',
      },
    ],
  },
  {
    id: 'genel',
    title: 'Genel Sorular',
    color: '#EC4899',
    items: [
      {
        q: 'Servisler nasıl değerlendiriliyor?',
        a: 'Randevunuz tamamlandıktan sonra servise 1-5 yıldız puan verebilir ve yorum yazabilirsiniz. Puanlamalar diğer kullanıcıların servis seçimine yardımcı olur.',
      },
      {
        q: 'Favori servis nasıl eklenir?',
        a: 'Servis detay sayfasında veya ana sayfadaki servis kartlarında kalp ikonuna basarak servisi favorilerinize ekleyebilirsiniz. Favorilerinize "Profil > Favori Servisler" sayfasından ulaşabilirsiniz.',
      },
      {
        q: 'Servise soru sorabilir miyim?',
        a: 'Evet, servis detay sayfasındaki "Soru & Cevap" bölümünden veya "Profil > Soru ve Yanıtlarım" sayfasından servislere soru sorabilirsiniz. Servis yanıtladığında bildirim alırsınız.',
      },
      {
        q: 'Uygulama çevrimdışı çalışır mı?',
        a: 'Temel bilgiler (profil, araç bilgileri, geçmiş randevular) çevrimdışı modda görüntülenebilir. Ancak randevu oluşturma, ödeme işlemleri ve gerçek zamanlı güncellemeler internet bağlantısı gerektirir.',
      },
    ],
  },
]

export const HELP_QUESTION_COUNT = HELP_FAQ.reduce((sum, c) => sum + c.items.length, 0)
