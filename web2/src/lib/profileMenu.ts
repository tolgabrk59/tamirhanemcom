/** Profile menu rules from mobile app/(tabs)/ProfileTab.tsx mapped to Web2 routes. */
export type MenuItem = { label: string; href: string; icon: string }
export type MenuSection = { title: string; items: MenuItem[] }

export const LEGAL_HREF = '/profilim/yasal'

/**
 * Same seven documents, in the same order, as mobile LegalPolicies.tsx. version and effectiveDate are the
 * bundled values of mobile constants/legal/documents.ts: shown until the API answers, like the mobile list.
 */
export type LegalMeta = { version: string; effectiveDate: string }
export const LEGAL_DOCUMENTS: ({ slug: string; title: string; href: string } & LegalMeta)[] = [
  { slug: 'kullanici-sozlesmesi', title: 'Kullanıcı Sözleşmesi', href: '/kullanim-sartlari', version: 'v1.5', effectiveDate: '2026-12-10' },
  { slug: 'kvkk', title: 'KVKK Aydınlatma Metni', href: '/kvkk', version: 'v1.3', effectiveDate: '2026-12-10' },
  { slug: 'gizlilik-politikasi', title: 'Gizlilik Politikası', href: '/gizlilik', version: 'v1.2', effectiveDate: '2026-12-10' },
  { slug: 'acik-riza', title: 'Açık Rıza Metni', href: '/acik-riza', version: 'v1.2', effectiveDate: '2026-04-22' },
  { slug: 'mesafeli-hizmet', title: 'Mesafeli Hizmet Sözleşmesi ve Ön Bilgilendirme Formu', href: '/mesafeli-satis-sozlesmesi', version: 'v1.4', effectiveDate: '2026-10-24' },
  { slug: 'iptal-iade', title: 'İptal ve İade Politikası', href: '/iptal-iade', version: 'v1.4', effectiveDate: '2026-10-24' },
  { slug: 'etk', title: 'Ticari Elektronik İleti (ETK) Onay Metni', href: '/etk', version: 'v1.2', effectiveDate: '2026-04-22' },
]

/** Meta line of a document row, "Sürüm v1.5 • 2026-12-10". An API record with a version replaces the bundled pair as a whole. */
export function legalMeta(doc: LegalMeta, live?: LegalMeta | null) {
  const { version, effectiveDate } = live?.version ? live : doc
  return 'Sürüm ' + version + (effectiveDate ? ' • ' + effectiveDate : '')
}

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
// UI-NOTLARI B.26: its own icon, so it is not a second "Bildirimler" row with the bell (mobile has one row, ProfileTab.tsx:315).
const WEB_ONLY: MenuSection = {
  title: 'DİĞER',
  items: [{ label: 'Gelen Bildirimler', href: '/profilim/bildirimler', icon: 'inbox' }],
}

/** payments=false is the lead-gen mode: wallet and payment history are hidden. customerMode is the stored
 *  service type; like the mobile store, no choice reads as "all": only car_wash hides the offers.
 *  Owner: "Hizmetler ve Fiyatlar" is offered to every business type (mobile EditServiceProfile.tsx:891-905 has
 *  no type condition and EditCarWashPricing.tsx:172-200 reads car_wash_pricing of whatever service is selected);
 *  "Kapalı Saatler" and the Personel/Teknisyen wording stay car_wash-only (ProfileTab.tsx:297-301). */
export function profileMenu(owner: boolean, payments: boolean, serviceType?: string, customerMode?: string): MenuSection[] {
  const wash = !serviceType || serviceType === 'car_wash'
  const showOffers = customerMode !== 'car_wash'
  if (owner)
    return [
      {
        title: 'İŞLETME',
        items: [
          { label: 'Servis Bilgileri', href: '/isletmem/servis-bilgileri', icon: 'business' },
          { label: 'Hizmetler ve Fiyatlar', href: '/isletmem/fiyatlar', icon: 'tag' },
          { label: 'Servis İmkanları', href: '/isletmem/imkanlar', icon: 'sofa' },
          { label: 'Çalışma Saatleri', href: '/isletmem/calisma-saatleri', icon: 'clock' },
          ...(wash ? [{ label: 'Kapalı Saatler', href: '/isletmem/kapali-saatler', icon: 'lock' }] : []),
          { label: wash ? 'Personel' : 'Teknisyen Yönetimi', href: '/isletmem/personel', icon: wash ? 'users' : 'engineer' },
        ],
      },
      {
        title: 'MÜŞTERİLER',
        items: [
          { label: 'Geçmiş Randevular', href: '/profilim/randevular/gecmis', icon: 'today' },
          ...(wash ? [] : [{ label: 'Geçmiş Servis Teklifleri', href: '/profilim/randevular#teklifler', icon: 'money' }]),
          { label: 'Servis İndirimleri', href: '/isletmem/indirimler', icon: 'tag' },
          { label: 'Müşteri Yorumları', href: '/isletmem/yorumlar', icon: 'review' },
          { label: 'Soru ve Yanıtlarım', href: '/isletmem/sorular', icon: 'forum' },
        ],
      },
      // Decision E31-06: not on mobile, but the only way an owner can correct their own name, e-mail and phone.
      { ...SETTINGS, items: [EDIT_PROFILE, ...SETTINGS.items.map(item => item.icon === 'help' ? { ...item, icon: 'agent' } : item)] },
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
        ...(showOffers ? [{ label: 'Geçmiş Tekliflerim', href: '/profilim/teklifler?gecmis=1', icon: 'money' }] : []),
        { label: 'Yorum ve Beğenilerim', href: '/profilim/degerlendirmeler', icon: 'like' },
        { label: 'Soru ve Yanıtlarım', href: '/profilim/sorular', icon: 'quiz' },
      ],
    },
    SETTINGS,
    WEB_ONLY,
  ]
}

/**
 * UI-NOTLARI B.28: from md the sections stand in two columns. The menu is cut once, in its order, where the two
 * halves weigh the most alike (a section = its rows + the heading); on a tie the later cut, so a short rest sits
 * at the end of the right column rather than as a hole under the left one.
 */
export function menuColumns(sections: MenuSection[]): MenuSection[][] {
  if (sections.length < 2) return [sections]
  const weight = (section: MenuSection) => section.items.length + 1.5
  const total = sections.reduce((sum, section) => sum + weight(section), 0)
  let left = 0, best = Infinity, cut = 1
  for (let i = 0; i < sections.length - 1; i++) {
    left += weight(sections[i])
    const cost = Math.abs(left - (total - left))
    if (cost <= best) {
      best = cost
      cut = i + 1
    }
  }
  return [sections.slice(0, cut), sections.slice(cut)]
}
