/** Legal documents and company identity shared by the public Footer and the panel footer. */
export type FooterLink = { label: string; href: string; external?: boolean }

export const LEGAL_LINKS: FooterLink[] = [
  { label: 'Mesafeli Satış Sözleşmesi', href: '/mesafeli-satis-sozlesmesi' },
  { label: 'Ön Bilgilendirme Formu', href: '/on-bilgilendirme-formu' },
  { label: 'İptal ve İade Koşulları', href: '/iptal-iade' },
  { label: 'Teslimat Koşulları', href: '/teslimat-kosullari' },
  { label: 'Gizlilik Politikası', href: '/gizlilik' },
  { label: 'KVKK Aydınlatma Metni', href: '/kvkk' },
  { label: 'Çerez Politikası', href: '/cerez-politikasi' },
  { label: 'Kullanım Şartları', href: '/kullanim-sartlari' },
  { label: 'İletişim', href: '/iletisim' },
]

/** Support and report ways the public Sidebar offers; the panel footer keeps them reachable. */
export const SUPPORT = {
  whatsapp: 'https://wa.me/905446207275',
  wrongPark: '/arac/park-mesaj',
  report: '/hata-bildir',
}

export const COMPANY = {
  name: 'Next AI Teknoloji Yazılım San. ve Tic. Ltd. Şti.',
  registry: 'MERSİS: 0631206750700001 · Ticaret Sicil No: 25753 · Vergi Dairesi: Çorlu · Vergi No: 6312067507',
}
