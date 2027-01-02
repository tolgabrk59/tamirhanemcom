/** Mobile texts for the four campaign types (E14-04) and their help windows (E14-01). */
export const CAMPAIGN_TYPE_DESCRIPTIONS: Record<string, string> = {
  first_wash: 'Yeni müşterilere özel',
  loyalty: 'Düzenli müşterilere',
  happy_hours: 'Belirli saatlerde',
  vip_package: 'Herkese açık indirimler',
}
export const CAMPAIGN_TYPE_HELP: Record<string, string> = {
  first_wash: 'Bu indirim sadece ilk kez yıkama yaptıracak kullanıcılar tarafından 1 kez kullanılabilir. Yeni müşteri kazanmak için idealdir.',
  loyalty: 'Müşterileriniz belirlediğiniz sayıda yıkama yaptıktan sonra bir sonraki yıkamada indirim kazanır. Müşteri sadakati oluşturmak için mükemmeldir.',
  happy_hours: 'Belirlediğiniz gün ve saatlerde geçerli olan indirimdir. Boş saatlerinizi doldurmak için idealdir.',
  vip_package: 'Birden fazla hizmeti paket halinde indirimli sunabilirsiniz. Ortalama sipariş tutarını artırmak için idealdir.',
}

type ProgressInput = {
  campaign_type: string
  title: string
  services: string[]
  discount_value: number
  from: string
  to: string
  savedStart?: string
  savedEnd?: string
  hasStory?: boolean
}
// The same instant rule as businessRules, without importing the shared file.
const localDay = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d) }
const dayKey = (saved: string) => { const d = new Date(saved); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-') }
const instant = (day: string, saved?: string) => saved && saved.includes('T') && dayKey(saved) === day ? new Date(saved) : localDay(day)
/** The six checks of the mobile progress card, in its order. */
export function campaignProgress(input: ProgressInput) {
  const done = [
    !!input.campaign_type,
    input.title.trim().length > 0,
    input.services.length > 0,
    Number.isFinite(input.discount_value) && input.discount_value > 0,
    !!input.from && !!input.to && instant(input.to, input.savedEnd) > instant(input.from, input.savedStart),
    !!input.hasStory,
  ].filter(Boolean).length
  return { done, total: 6 }
}
