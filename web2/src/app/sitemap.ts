import type { MetadataRoute } from 'next'

// Kök projedeki (eski uygulama) src/app/sitemap.ts'nin web2 rotalarına uyarlanmış hali.
const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL || 'https://tamirhanem.com').replace(/\/$/, '')

type Freq = MetadataRoute.Sitemap[number]['changeFrequency']

const PAGES: Array<[string, Freq, number]> = [
  ['', 'daily', 1],
  ['/servis-ara', 'daily', 0.9],
  ['/randevu', 'monthly', 0.8],
  ['/teklif-al', 'monthly', 0.8],
  ['/obd', 'weekly', 0.8],
  ['/kronik-sorunlar', 'weekly', 0.8],
  ['/geri-cagrima', 'weekly', 0.8],
  ['/ariza-rehberi', 'weekly', 0.8],
  ['/belirtiler', 'weekly', 0.7],
  ['/ariza-bul', 'weekly', 0.7],
  ['/arac-degeri', 'weekly', 0.8],
  ['/karsilastirma', 'weekly', 0.7],
  ['/karsilastirma/olustur', 'weekly', 0.6],
  ['/guvenilirlik', 'monthly', 0.7],
  ['/incelemeler', 'weekly', 0.7],
  ['/sarj-istasyonlari', 'daily', 0.8],
  ['/lastikler', 'weekly', 0.7],
  ['/bakim-takvimi', 'weekly', 0.7],
  ['/bakim-planlama', 'weekly', 0.6],
  ['/oto-sanayi', 'weekly', 0.7],
  ['/oto-yikama', 'weekly', 0.6],
  ['/oto-kiralama', 'weekly', 0.6],
  ['/oto-sigorta', 'weekly', 0.6],
  ['/ai/ariza-tespit', 'monthly', 0.6],
  ['/ai/sohbet', 'monthly', 0.6],
  ['/arac', 'weekly', 0.6],
  ['/arac/genel-bakis', 'weekly', 0.6],
  ['/arac/bakim-tavsiyeleri', 'weekly', 0.6],
  ['/arac/videolar', 'weekly', 0.6],
  ['/arac/analiz', 'weekly', 0.6],
  ['/arac/lastik-secimi', 'weekly', 0.6],
  ['/arac/ansiklopedi', 'weekly', 0.6],
  ['/arac/workshop-kilavuzlari', 'weekly', 0.6],
  ['/arac/yedek-parca', 'weekly', 0.6],
  ['/arac/2-el-parca', 'weekly', 0.6],
  ['/arac/ariza-lambalari', 'weekly', 0.6],
  ['/arac/park-mesaj', 'monthly', 0.5],
  ['/arac/plaka-kayit', 'monthly', 0.5],
  ['/blog', 'daily', 0.6],
  ['/kurumsal', 'monthly', 0.4],
  ['/iletisim', 'monthly', 0.4],
  ['/sss', 'monthly', 0.4],
  ['/yardim', 'monthly', 0.3],
  ['/hata-bildir', 'monthly', 0.3],
  ['/gizlilik', 'yearly', 0.2],
  ['/kvkk', 'yearly', 0.2],
  ['/acik-riza', 'yearly', 0.2],
  ['/cerez-politikasi', 'yearly', 0.2],
  ['/kullanim-sartlari', 'yearly', 0.2],
  ['/mesafeli-satis-sozlesmesi', 'yearly', 0.2],
  ['/on-bilgilendirme-formu', 'yearly', 0.2],
  ['/iptal-iade', 'yearly', 0.2],
  ['/teslimat-kosullari', 'yearly', 0.2],
  ['/etk', 'yearly', 0.2],
  ['/hesap-silme', 'yearly', 0.1],
]

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date()
  return PAGES.map(([path, changeFrequency, priority]) => ({
    url: `${SITE_URL}${path}`,
    lastModified,
    changeFrequency,
    priority,
  }))
}
