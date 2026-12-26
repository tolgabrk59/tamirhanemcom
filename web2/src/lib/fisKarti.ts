/**
 * Facts of the receipt card of the past appointments (mobile components/pastAppointments/GecmisRandevuParcalari.tsx,
 * FisKarti 271-440): the type of the visit, its date block, the plate badge, the service chips with "+N", the price line.
 */
export type Tur = 'tamam' | 'iptal' | 'gelmedi'

/** 50-51: cancelled and rejected are "iptal", a no-show is "gelmedi", everything else "tamam". */
export const randevuTuru = (status: string): Tur =>
  status === 'İptal' || status === 'Reddedildi' ? 'iptal' : status === 'Kullanıcı Gelmedi' ? 'gelmedi' : 'tamam'

/** dayjs().format('MMM') in Turkish, upper-cased as at 304: OCA ŞUB MAR NİS MAY HAZ TEM AĞU EYL EKİ KAS ARA. */
const AYLAR = ['OCA', 'ŞUB', 'MAR', 'NİS', 'MAY', 'HAZ', 'TEM', 'AĞU', 'EYL', 'EKİ', 'KAS', 'ARA']

/** 53-57, 303-307: the day and the month of the visit date and the start of its first slot ("10:00-11:00" -> "10:00"); null without a date. */
export function tarihParcalari(tarih: string, saat = ''): { gun: string; ay: string; saat: string } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(tarih || '')
  if (!match) return null
  return { gun: match[3], ay: AYLAR[Number(match[2]) - 1] || '', saat: saat ? saat.split('-')[0].trim() : '' }
}

/** 349: the plate in Turkish upper case. */
export const plakaYazi = (plate?: string | null) => (plate || '').toLocaleUpperCase('tr')

const AYLAR_UZUN = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']

/** "10 Aralık 2026, 10:00-11:00": the whole date and the whole slot for a screen reader. The date block shows the day, the month and the
 *  start only (302-310) and is aria-hidden, so without this line the visit would be read without a date. '' without a date. */
export const tamTarihYazi = (tarih: string, saat = '') => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(tarih || '')
  if (!match) return ''
  const ay = AYLAR_UZUN[Number(match[2]) - 1] || ''
  return [`${Number(match[3])} ${ay} ${match[1]}`.trim(), saat.trim()].filter(Boolean).join(', ')
}

/** 290-292: two chips, the rest as "+N". */
export const gorunenHizmetler = (services?: string[]) => {
  const all = Array.isArray(services) ? services : []
  return { gorunen: all.slice(0, 2), fazla: Math.max(0, all.length - 2) }
}

/** 77: the payment word under the price; none for cash or when unknown. */
export const odemeYazisi = (method?: string | null) => (method === 'wallet' ? 'Cüzdan' : method === 'card' ? 'Kartla ödendi' : null)

/** 293-295: "45 dk · Kartla ödendi"; a cancelled visit says "İptal edildi" instead of the payment word. */
export const altBilgi = (facts: { duration?: number | null; tur: Tur; paymentMethod?: string | null }) =>
  [facts.duration ? `${facts.duration} dk` : null, facts.tur === 'iptal' ? 'İptal edildi' : odemeYazisi(facts.paymentMethod)].filter(Boolean).join(' · ')

/** The payment and refund words of the card line the receipt replaced (AppointmentList: labels[a.paid], labels[a.refund]). They go under
 *  the price; "Ödendi" is left out only when the line already says "Kartla ödendi"; a word said twice is said once. */
export const odemeEtiketleri = (a: { status: string; paymentMethod?: string | null; paid: string; refund: string }, labels: Record<string, string>) => {
  const altOdedi = randevuTuru(a.status) !== 'iptal' && odemeYazisi(a.paymentMethod) === 'Kartla ödendi' && labels[a.paid] === 'Ödendi'
  return [...new Set([!altOdedi && labels[a.paid], labels[a.refund]])].filter(Boolean).join(' · ')
}

/** 246-250: the colour of the date block by type. */
export const TARIH_RENK: Record<Tur, [string, string]> = {
  tamam: ['#FFE680', '#FFC507'],
  iptal: ['#FFE6E6', '#FFC9C9'],
  gelmedi: ['#FFEEDC', '#FFD2A8'],
}

/** The words of the status pill (288: servisModu ? cfg.serviceLabel : cfg.label), one pair per status of the mobile
 *  STATUS_CONFIG (constants/carwashStatus.ts 60-174): [customer, business]. */
export const DURUM_ETIKET: Record<string, [string, string]> = {
  Beklemede: ['TALEP ALINDI', 'YENİ TALEP'],
  'Tarih Belirlendi': ['SERVİS TARİH ÖNERDİ', 'TARİH ÖNERDİNİZ'],
  Onaylandı: ['ONAYLANDI', 'ONAYLANDI'],
  Tamamlandı: ['TAMAMLANDI', 'TAMAMLANDI'],
  İptal: ['İPTAL EDİLDİ', 'İPTAL EDİLDİ'],
  Reddedildi: ['REDDEDİLDİ', 'REDDETTİNİZ'],
  'İşlem Başladı': ['İŞLEM BAŞLADI', 'İŞLEM BAŞLADI'],
  'Araç Hazır': ['ARAÇ HAZIR', 'ARAÇ HAZIR'],
  'Tamamlama Bekleniyor': ['TAMAMLAMA BEKLENİYOR', 'MÜŞTERİ ONAYI BEKLENİYOR'],
  'Kullanıcı Gelmedi': ['KATILIM SAĞLANAMADI', 'MÜŞTERİ GELMEDİ'],
  'Ödeme Bekliyor': ['TELAFİ BEKLİYOR', 'TELAFİ BEKLİYOR'],
  'İşlem Bekliyor': ['İŞLEM BEKLİYOR', 'İŞLEM BEKLİYOR'],
  Gecikmeli: ['GECİKMELİ', 'GECİKMELİ'],
  Yaklaşıyor: ['YAKLAŞIYOR', 'YAKLAŞIYOR'],
}

/** 288: the label of the status for the customer or the business. A status that mobile does not know falls back to STATUS_CONFIG['Tamamlandı']
 *  there (286) and would read "TAMAMLANDI"; here it reads as it is (a conscious difference, SCREEN-STATUS.md). A delivery sentence
 *  (deliveryView) is not a status and passes as it is. */
export const durumEtiketi = (status: string, owner: boolean) => DURUM_ETIKET[status]?.[owner ? 1 : 0] ?? status

/** 287: the colour of the status pill (its tint, icon and text): iptal -> GR.gul, gelmedi -> GR.turuncu, Tamamlandı -> GR.yesil, any other
 *  status -> the colour of its STATUS_CONFIG entry (carwashStatus.ts 60-174; COLORS 12-36: primary #FFC507, info #3B82F6, success #10B981,
 *  warning #F59E0B). A status mobile does not know takes its fallback entry, STATUS_CONFIG['Tamamlandı'] (#6366F1). */
const DURUM_RENK: Record<string, string> = {
  Beklemede: '#FFC507',
  'Tarih Belirlendi': '#3B82F6',
  Onaylandı: '#10B981',
  Tamamlandı: '#12A150',
  İptal: '#E5484D',
  Reddedildi: '#E5484D',
  'İşlem Başladı': '#0EA5A5',
  'Araç Hazır': '#0EA5E9',
  'Tamamlama Bekleniyor': '#F59E0B',
  'Kullanıcı Gelmedi': '#D9730D',
  'Ödeme Bekliyor': '#059669',
  'İşlem Bekliyor': '#00695C',
  Gecikmeli: '#D98A00',
  Yaklaşıyor: '#4B83D1',
}
export const DURUM_RENK_YEDEK = '#6366F1'
export const durumRengi = (status: string) => DURUM_RENK[status] || DURUM_RENK_YEDEK

/** The text of the status pill: 9.5 px on a 9 % tint of its own colour (334-336), so one colour cannot serve both cards. The mobile tone
 *  of each status is kept, darker on the white card and lighter on the dark one (#0a0a12); the mobile colour itself reads 1.5-4.0:1 on the
 *  light tint. Measured at 4.5:1 or more for every pair in scripts/step3-visual.test.cjs. Keyed by the colour durumRengi returns. */
export const DURUM_YAZI: Record<string, [string, string]> = {
  '#FFC507': ['text-[#7A5200]', 'dark:text-[#FFD34D]'],
  '#3B82F6': ['text-[#1849A9]', 'dark:text-[#84ADFF]'],
  '#10B981': ['text-[#047857]', 'dark:text-[#6EE7C7]'],
  '#12A150': ['text-[#0B5E30]', 'dark:text-[#75E0A7]'],
  '#E5484D': ['text-[#B91C1C]', 'dark:text-[#FCA5A5]'],
  '#0EA5A5': ['text-[#0B7070]', 'dark:text-[#5EEAD4]'],
  '#0EA5E9': ['text-[#0369A1]', 'dark:text-[#7DD3FC]'],
  '#F59E0B': ['text-[#92480A]', 'dark:text-[#FCD34D]'],
  '#D9730D': ['text-[#9A4A08]', 'dark:text-[#FDBA74]'],
  '#059669': ['text-[#065F46]', 'dark:text-[#6EE7B7]'],
  '#00695C': ['text-[#00695C]', 'dark:text-[#5EEAD4]'],
  '#D98A00': ['text-[#8A5600]', 'dark:text-[#FBBF24]'],
  '#4B83D1': ['text-[#2A5FA8]', 'dark:text-[#93B8F0]'],
  '#6366F1': ['text-[#4338CA]', 'dark:text-[#A5B4FC]'],
}

/** 60-66: the quarter without "Mah." and the district of the service address ("..., Kazımiye Mah., Çorlu/Tekirdağ" -> "Kazımiye, Çorlu");
 *  the last two parts when neither is found; '' without an address. */
export const kisaAdres = (adres?: string | null) => {
  if (!adres) return ''
  const parcalar = adres.split(',').map((p) => p.trim()).filter(Boolean)
  const mah = parcalar.find((p) => /mah/i.test(p))?.replace(/\s*(mahallesi|mah\.?)\s*/i, '').trim()
  const ilce = parcalar[parcalar.length - 1]?.split('/')[0]?.trim()
  return [mah, ilce].filter(Boolean).join(', ') || parcalar.slice(-2).join(', ')
}

/** The text of the date block (587-590: GR.metin #5A5A5A), one step darker: #5A5A5A reads 4.35:1 on the yellow end (#FFC507), this 5.59:1. */
export const TARIH_YAZI = '#4A4A4A'

export type HizmetIkonu = 'koltuk' | 'cila' | 'motor' | 'jant' | 'su'
/** 68-75: the chip icon by the service name. */
export const hizmetIkonu = (ad: string): HizmetIkonu => {
  const k = (ad || '').toLocaleLowerCase('tr')
  if (k.includes('iç') || k.includes('koltuk') || k.includes('döşeme')) return 'koltuk'
  if (k.includes('cila') || k.includes('pasta') || k.includes('seramik') || k.includes('wax')) return 'cila'
  if (k.includes('motor')) return 'motor'
  if (k.includes('jant') || k.includes('lastik')) return 'jant'
  return 'su'
}
