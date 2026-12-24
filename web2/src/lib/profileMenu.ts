/** Profile menu rules from mobile app/(tabs)/ProfileTab.tsx mapped to Web2 routes. */
export type MenuItem = { label: string; href: string; icon: string }
export type MenuSection = { title: string; items: MenuItem[] }

export const LEGAL_HREF = '/profilim/yasal'

/** Same seven documents, in the same order, as mobile LegalPolicies.tsx. */
export const LEGAL_DOCUMENTS: { slug: string; title: string; href: string }[] = [
  { slug: 'kullanici-sozlesmesi', title: 'Kullanıcı Sözleşmesi', href: '/kullanim-sartlari' },
  { slug: 'kvkk', title: 'KVKK Aydınlatma Metni', href: '/kvkk' },
  { slug: 'gizlilik-politikasi', title: 'Gizlilik Politikası', href: '/gizlilik' },
  { slug: 'acik-riza', title: 'Açık Rıza Metni', href: '/acik-riza' },
  { slug: 'mesafeli-hizmet', title: 'Mesafeli Hizmet Sözleşmesi ve Ön Bilgilendirme Formu', href: '/mesafeli-satis-sozlesmesi' },
  { slug: 'iptal-iade', title: 'İptal ve İade Politikası', href: '/iptal-iade' },
  { slug: 'etk', title: 'Ticari Elektronik İleti (ETK) Onay Metni', href: '/etk' },
]

// Help, support and legal texts stay reachable without an account.
const GUEST_OPEN = ['/profilim/yardim', '/profilim/destek', LEGAL_HREF]
export const guestCanOpen = (href: string) => GUEST_OPEN.includes(href)

export const LOGIN_REQUIRED = {
  title: 'Giriş Gerekli',
  message: 'Bu özelliği kullanmak için giriş yapmanız gerekiyor. Şimdi giriş yapmak ister misiniz?',
  cancel: 'Vazgeç',
  confirm: 'Giriş Yap',
}
export const LOGOUT_CONFIRM = {
  title: 'Çıkış Yap',
  message: 'Hesabınızdan çıkış yapmak istediğinize emin misiniz?',
  cancel: 'Vazgeç',
  confirm: 'Çıkış Yap',
}

const SETTINGS: MenuSection = {
  title: 'AYARLAR VE DESTEK',
  items: [
    { label: 'Bildirimler', href: '/profilim/tercihler', icon: 'bell' },
    { label: 'Yardım Merkezi', href: '/profilim/yardim', icon: 'help' },
    { label: 'Bize Ulaşın', href: '/profilim/destek', icon: 'chat' },
    { label: 'Gizlilik ve Veri (KVKK)', href: '/profilim/gizlilik', icon: 'shield' },
    { label: 'Yasal Dokümanlar', href: LEGAL_HREF, icon: 'legal' },
  ],
}

const EDIT_PROFILE: MenuItem = { label: 'Profili Düzenle', href: '/profilim/duzenle', icon: 'user' }

/** Exists only on the web, for customers. An owner opens the inbox with the bell. */
const WEB_ONLY: MenuSection = {
  title: 'DİĞER',
  items: [{ label: 'Gelen Bildirimler', href: '/profilim/bildirimler', icon: 'bell' }],
}

/** payments=false is the lead-gen mode: wallet and payment history are hidden. customerMode is the stored
 *  service type; like the mobile store, no choice reads as "all": only car_wash hides the offers. */
export function profileMenu(owner: boolean, payments: boolean, serviceType?: string, customerMode?: string): MenuSection[] {
  const wash = !serviceType || serviceType === 'car_wash'
  const showOffers = customerMode !== 'car_wash'
  if (owner)
    return [
      {
        title: 'İŞLETME',
        items: [
          { label: 'Servis Bilgileri', href: '/isletmem/servis-bilgileri', icon: 'business' },
          ...(wash ? [{ label: 'Hizmetler ve Fiyatlar', href: '/isletmem/fiyatlar', icon: 'tag' }] : []),
          { label: 'Servis İmkanları', href: '/isletmem/imkanlar', icon: 'sofa' },
          { label: 'Çalışma Saatleri', href: '/isletmem/calisma-saatleri', icon: 'clock' },
          ...(wash ? [{ label: 'Kapalı Saatler', href: '/isletmem/kapali-saatler', icon: 'lock' }] : []),
          { label: wash ? 'Personel' : 'Teknisyen Yönetimi', href: '/isletmem/personel', icon: 'users' },
        ],
      },
      {
        title: 'MÜŞTERİLER',
        items: [
          { label: 'Geçmiş Randevular', href: '/profilim/randevular/gecmis', icon: 'calendar' },
          ...(wash ? [] : [{ label: 'Geçmiş Servis Teklifleri', href: '/profilim/randevular#teklifler', icon: 'tag' }]),
          { label: 'Servis İndirimleri', href: '/isletmem/indirimler', icon: 'tag' },
          { label: 'Müşteri Yorumları', href: '/isletmem/yorumlar', icon: 'star' },
          { label: 'Soru ve Yanıtlarım', href: '/isletmem/sorular', icon: 'chat' },
        ],
      },
      // Decision E31-06: not on mobile, but the only way an owner can correct their own name, e-mail and phone.
      { ...SETTINGS, items: [EDIT_PROFILE, ...SETTINGS.items] },
    ]
  return [
    {
      title: 'GENEL',
      items: [
        EDIT_PROFILE,
        { label: 'Araçlarım', href: '/profilim/araclar', icon: 'car' },
        ...(payments ? [{ label: 'TamirHanem Cüzdan', href: '/profilim/cuzdanim', icon: 'wallet' }] : []),
      ],
    },
    {
      title: 'GEÇMİŞ VE FAVORİLER',
      items: [
        { label: showOffers ? 'Favori Servislerim' : 'Favori Oto Yıkama Servislerim', href: '/profilim/favoriler', icon: 'heart' },
        ...(payments ? [{ label: 'Geçmiş Ödemelerim', href: '/profilim/odeme/gecmis', icon: 'card' }] : []),
        { label: 'Geçmiş Randevularım', href: '/profilim/randevular/gecmis', icon: 'calendar' },
        ...(showOffers ? [{ label: 'Geçmiş Tekliflerim', href: '/profilim/teklifler?gecmis=1', icon: 'tag' }] : []),
        { label: 'Yorum ve Beğenilerim', href: '/profilim/degerlendirmeler', icon: 'star' },
        { label: 'Soru ve Yanıtlarım', href: '/profilim/sorular', icon: 'chat' },
      ],
    },
    SETTINGS,
    WEB_ONLY,
  ]
}
