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

/** Pages that carry a legal text; the first-visit intro (IntroModal) never opens on them. /iletisim is not one. */
const LEGAL_PAGES = [
  '/mesafeli-satis-sozlesmesi', '/on-bilgilendirme-formu', '/iptal-iade', '/teslimat-kosullari', '/gizlilik', '/kvkk',
  '/cerez-politikasi', '/kullanim-sartlari', '/acik-riza', '/etk', '/hesap-silme', '/profilim/yasal',
]

/** A legal page itself, anything under it (/profilim/yasal/kvkk), with or without a trailing slash. */
export function isLegalPage(pathname: string) {
  const path = ('/' + String(pathname).replace(/\/+$/, '')).replace(/\/+/g, '/')
  return LEGAL_PAGES.some(page => path === page || path.startsWith(page + '/'))
}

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
