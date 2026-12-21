/** Profile menu rules from mobile app/(tabs)/ProfileTab.tsx mapped to Web2 routes. */
export type MenuItem = { label: string; href: string; icon: string; desc?: string }
export type MenuSection = { title: string; items: MenuItem[] }

export const LEGAL_HREF = '#yasal'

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

// Help, support and legal texts stay reachable without an account; /iletisim is a public web page.
const GUEST_OPEN = ['/yardim', '/profilim/destek', LEGAL_HREF, '/iletisim']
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
    { label: 'Yardım Merkezi', href: '/yardim', icon: 'help' },
    { label: 'Bize Ulaşın', href: '/profilim/destek', icon: 'chat' },
    { label: 'Gizlilik ve Veri (KVKK)', href: '/profilim/gizlilik', icon: 'shield' },
    { label: 'Yasal Dokümanlar', href: LEGAL_HREF, icon: 'legal' },
  ],
}

/** Entries that exist only on the web. */
function webOnly(owner: boolean, payments: boolean): MenuSection {
  return {
    title: 'DİĞER',
    items: [
      ...(owner ? [{ label: 'Profili Düzenle', href: '/profilim/duzenle', icon: 'user', desc: 'Kişisel bilgilerinizi güncelleyin' }] : []),
      { label: 'Randevularım', href: '/profilim/randevular', icon: 'calendar', desc: 'Geçmiş ve gelecek randevular' },
      ...(owner ? [] : [{ label: 'Tekliflerim', href: '/profilim/teklifler', icon: 'tag', desc: 'Aldığınız teklifleri görüntüleyin' }]),
      ...(!owner && payments ? [{ label: 'Ödeme Yöntemleri', href: '/profilim/odeme', icon: 'card', desc: 'Kayıtlı kartlarınızı yönetin' }] : []),
      { label: 'Gelen Bildirimler', href: '/profilim/bildirimler', icon: 'bell', desc: 'Size gönderilen bildirimler' },
      { label: 'Engellenen kullanıcılar', href: '/profilim/engellenenler', icon: 'shield', desc: 'Engel listesini yönetin' },
      { label: 'İletişim', href: '/iletisim', icon: 'chat', desc: 'İletişim bilgileri' },
    ],
  }
}

/** payments=false is the lead-gen mode: wallet and payment history are hidden. */
export function profileMenu(owner: boolean, payments: boolean, serviceType?: string, customerMode?: string): MenuSection[] {
  const wash = !serviceType || serviceType === 'car_wash'
  const showOffers = !!customerMode && customerMode !== 'car_wash'
  if (owner)
    return [
      {
        title: 'İŞLETME',
        items: [
          { label: 'Servis Bilgileri', href: '/isletmem?bolum=ayarlar#bilgiler', icon: 'business' },
          ...(wash ? [{ label: 'Hizmetler ve Fiyatlar', href: '/isletmem?bolum=ayarlar#fiyatlar', icon: 'tag' }] : []),
          { label: 'Servis İmkanları', href: '/isletmem?bolum=ayarlar#imkanlar', icon: 'sofa' },
          { label: 'Çalışma Saatleri', href: '/isletmem?bolum=ayarlar#saatler', icon: 'clock' },
          ...(wash ? [{ label: 'Kapalı Saatler', href: '/isletmem?bolum=ayarlar#kapali', icon: 'lock' }] : []),
          { label: wash ? 'Personel' : 'Teknisyen Yönetimi', href: '/isletmem?bolum=ayarlar#personel', icon: 'users' },
        ],
      },
      {
        title: 'MÜŞTERİLER',
        items: [
          { label: 'Geçmiş Randevular', href: '/profilim/randevular#gecmis', icon: 'calendar' },
          ...(wash ? [] : [{ label: 'Geçmiş Servis Teklifleri', href: '/profilim/randevular#teklifler', icon: 'tag' }]),
          { label: 'Servis İndirimleri', href: '/isletmem?bolum=ayarlar#indirimler', icon: 'tag' },
          { label: 'Müşteri Yorumları', href: '/isletmem?bolum=ayarlar#yorumlar', icon: 'star' },
          { label: 'Soru ve Yanıtlarım', href: '/isletmem/sorular', icon: 'chat' },
        ],
      },
      SETTINGS,
      webOnly(true, payments),
    ]
  return [
    {
      title: 'GENEL',
      items: [
        { label: 'Profili Düzenle', href: '/profilim/duzenle', icon: 'user' },
        { label: 'Araçlarım', href: '/profilim/araclar', icon: 'car' },
        ...(payments ? [{ label: 'TamirHanem Cüzdan', href: '/profilim/cuzdanim', icon: 'wallet' }] : []),
      ],
    },
    {
      title: 'GEÇMİŞ VE FAVORİLER',
      items: [
          { label: showOffers ? 'Favori Servislerim' : 'Favori Oto Yıkama Servislerim', href: '/profilim/favoriler', icon: 'heart' },
        ...(payments ? [{ label: 'Geçmiş Ödemelerim', href: '/profilim/odeme/gecmis', icon: 'card' }] : []),
        { label: 'Geçmiş Randevularım', href: '/profilim/randevular#gecmis', icon: 'calendar' },
          ...(showOffers ? [{ label: 'Geçmiş Tekliflerim', href: '/profilim/teklifler?gecmis=1', icon: 'tag' }] : []),
        { label: 'Yorum ve Beğenilerim', href: '/profilim/degerlendirmeler', icon: 'star' },
        { label: 'Soru ve Yanıtlarım', href: '/profilim/sorular', icon: 'chat' },
      ],
    },
    SETTINGS,
    webOnly(false, payments),
  ]
}
