'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import {
  IonCheckmark, IonClose, MciArrowRight, MciAutoFix, MciCalendarEnd, MciCalendarStart, MciCheckCircle, MciClock, MciCurrencyTry, MciGift, MciImagePlus, MciInformationOutline, MciMedal, MciPercent,
  MciTag, type LucideIcon,
} from '@/components/icons/mobil'
import {
  CAMPAIGN_TYPES, amountInput, amountText, parseAmount, campaignDay, campaignPayload, campaignPrices, campaignTime, canAddCampaignService, defaultCampaignDates, mediaUrl,
  upperTr, validateCampaign, type CampaignInput,
  CAMPAIGN_TYPE_INFO,
} from '@/lib/businessRules'
import { campaignProgress, CAMPAIGN_TYPE_DESCRIPTIONS, CAMPAIGN_TYPE_HELP } from '@/lib/campaignForm'
import { CAMPAIGN_SERVICE_LABELS } from '@/lib/washCatalog'
import { formatMoney } from '@/lib/homeRules'
import { storyText } from '@/lib/campaignStories'
import { api, field, mobileButton as btn, panel } from '@/lib/mobil'
import BottomSheet from '@/components/panel/BottomSheet'
import { Loader as LoadingSpinner } from '@/components/shared/Loader'
import { BusinessPage, DAYS, DISCOUNTS, ServiceGate, uploadImage, useBusiness, useRouteData, type BusinessService, type Loader } from '../BusinessProvider'
import StoryDesigner, { type StoryStyle } from './StoryDesigner'
import StoryPreview from './StoryPreview'

export type Promo = {
  id: number
  title: string
  is_active: boolean
  /** null: a draft waiting for approval; customers see a campaign only after the administrator publishes it. */
  publishedAt?: string | null
  description?: string
  terms_conditions?: string
  views?: number
  clicks?: number
  conversions?: number
  thumbnail_image?: { id: number; url?: string }
  discount_type?: string
  discount_value?: number
  start_date?: string
  end_date?: string
  applicable_car_wash_services?: string[]
  campaign_type?: string
  loyalty_wash_count?: number
  happy_hours_days?: string[]
  happy_hours_start?: string
  happy_hours_end?: string
  story_background_key?: string
  story_overlay_color?: string
  story_font_color?: string
  story_images?: { id: number; url?: string }[]
}
export const CAMPAIGNS = 'wash-home-campaigns/my-service'
/** Campaigns exist for car washes only; other businesses use ServiceDiscounts. */
/** What the owner is told about a campaign: closed by the owner, waiting for approval, ended or shown to customers. */
export function approvalState(c: Pick<Promo, 'is_active' | 'publishedAt' | 'end_date'>, now = Date.now()) {
  if (!c.is_active) return 'Kapalı'
  if (c.publishedAt === null) return 'Onay bekliyor'
  return Date.parse(c.end_date || '') < now ? 'Süresi Doldu' : 'Yayında'
}
export const washOnly = (service: BusinessService) => !service.service_type || service.service_type === 'car_wash'

export async function readCampaigns(id: number): Promise<Promo[]> {
  const a = await api('business-campaigns/' + id)
  return (a.data || []).map((v: Promo & { attributes?: Promo }) => ({ ...v, ...v.attributes }))
    .filter((v: { service?: { id?: number; data?: { id: number } } }) => Number(v.service?.id || v.service?.data?.id) === id)
}

function newCampaign(): Promo {
  const dates = defaultCampaignDates()
  return {
    id: 0, title: '', is_active: true, campaign_type: 'first_wash', discount_type: 'percentage',
    start_date: dates.from, end_date: dates.to,
  }
}

/** Without an id: a new campaign. */
export default function CampaignEditor({ campaignId }: { campaignId?: number }) {
  const router = useRouter()
  const { service, busy, refresh } = useBusiness()
  const [campaign, setCampaign] = useState<Promo | null | undefined>(() => campaignId === undefined ? newCampaign() : undefined)
  const [failed, fail] = useState(false)
  useRouteData(useCallback<Loader>((id, live) => campaignId === undefined ? [] : [
    readCampaigns(id).then(rows => {
      if (!live()) return
      setCampaign(rows.find(row => row.id === campaignId) ?? null)
      fail(false)
    }).catch(e => {
      if (live()) fail(true)
      throw e
    }),
  ], [campaignId]))
  const allowed = !service || washOnly(service)
  useEffect(() => { if (!allowed) router.replace(DISCOUNTS) }, [allowed, router])

  const page = campaignId === undefined
    ? { title: 'Yeni İndirim', subtitle: 'Müşterilerinize özel kampanya oluşturun' }
    : { title: 'İndirimi Düzenle', subtitle: 'Kampanya detaylarını güncelleyin' }
  if (service && allowed && campaign) return <CampaignForm page={page} campaign={campaign} service={service} />
  return (
    <BusinessPage variant="form" {...page}>
      <ServiceGate>{() => failed
        ? <p role="alert">İndirimler alınamadı. <button type="button" className="underline" disabled={busy} onClick={() => void refresh()}>Yeniden dene</button></p>
        : campaign === null ? <p>İndirim bulunamadı. <Link className="underline" href={DISCOUNTS}>İndirimlerinizi yönetin</Link></p>
        : <LoadingSpinner label="İndirimler yükleniyor..." className="flex justify-center" />}</ServiceGate>
    </BusinessPage>
  )
}

type StoryState =
  | { mode: 'none' }
  | { mode: 'auto'; style: StoryStyle }
  | { mode: 'saved'; style: StoryStyle | null; hasImage: boolean }
  | { mode: 'file'; url: string; file: File }

const WEEKDAYS: Record<string, string> = {
  monday: 'Pzt', tuesday: 'Sal', wednesday: 'Çar', thursday: 'Per', friday: 'Cum', saturday: 'Cmt', sunday: 'Paz',
}

/** types/washHomeCampaign.ts:109 CAMPAIGN_TYPE_INFO; drawn on the phone, bare in the colour of the type (no gradient behind them: user decision). */
const TYPE_ICONS: Record<string, LucideIcon> = { first_wash: MciGift, loyalty: MciMedal, happy_hours: MciClock, vip_package: MciTag }
const DISMISSED = 'dismissedCampaignTypeInfos'
/** Unreadable or foreign data counts as nothing dismissed. */
function dismissedHelp(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(DISMISSED) || '[]')
    return Array.isArray(saved) ? saved : []
  } catch { return [] }
}

function CampaignForm({ page, campaign, service }: { page: { title: string; subtitle: string }; campaign: Promo; service: BusinessService }) {
  const { s, busy, say, save } = useBusiness()
  const isNew = campaign.id === 0
  const [type, setType] = useState(() => isNew || campaign.campaign_type === 'discount' || CAMPAIGN_TYPES.some(([k]) => k === campaign.campaign_type)
    ? campaign.campaign_type || 'first_wash' : 'vip_package')
  const [preview, setPreview] = useState({
    keys: campaign.applicable_car_wash_services || [], type: campaign.discount_type || 'percentage',
    value: Number(campaign.discount_value || 0), title: campaign.title, description: campaign.description || '',
    from: campaignDay(campaign.start_date), to: campaignDay(campaign.end_date),
    loyalty: String(campaign.loyalty_wash_count || 5),
    // Kept here while another type hides their fields.
    days: campaign.happy_hours_days || [], start: campaignTime(campaign.happy_hours_start, '10:00'),
    end: campaignTime(campaign.happy_hours_end, isNew ? '14:00' : '10:00'),
  })
  const savedImage = !!campaign.story_images?.length
  const savedBg = campaign.story_background_key || ''
  const [story, setStory] = useState<StoryState>(() => isNew ? { mode: 'none' }
    // The customer screens draw the background over an image (FlashStories, mobile StoriesViewer).
    : savedBg ? { mode: 'saved', style: { bg: savedBg, overlay: campaign.story_overlay_color?.toUpperCase() === '#FFFFFF' ? '#FFFFFF' : '#5A5A5A', font: campaign.story_font_color || 'white' }, hasImage: false }
    : savedImage ? { mode: 'saved', style: null, hasImage: true }
    : { mode: 'none' })
  const [designer, showDesigner] = useState(false)
  const [help, setHelp] = useState<{ type: string; dontRemind: boolean } | null>(null)
  const [payment, setPayment] = useState<'loading' | 'on' | 'off'>('loading')
  const fileInput = useRef<HTMLInputElement>(null)
  const fileUrl = story.mode === 'file' ? story.url : ''
  useEffect(() => fileUrl ? () => URL.revokeObjectURL(fileUrl) : undefined, [fileUrl])
  const prices = campaignPrices(service.car_wash_pricing, preview.keys, preview.type, preview.value, CAMPAIGN_SERVICE_LABELS)
  useEffect(() => {
    api('app-config').then(r => setPayment(r?.features?.paymentMode === 'enabled' ? 'on' : 'off')).catch(() => setPayment('off'))
  }, [])
  const storyInput = (): Pick<CampaignInput, 'campaign_type' | 'title' | 'services' | 'discount_value' | 'from' | 'to' | 'savedStart' | 'savedEnd' | 'hasStory'> => ({
    campaign_type: type, title: preview.title, services: preview.keys, discount_value: preview.value,
    from: preview.from, to: preview.to,
    savedStart: isNew ? undefined : campaign.start_date, savedEnd: isNew ? undefined : campaign.end_date,
    hasStory: story.mode === 'file' || (story.mode === 'auto' && !!story.style.bg) || (story.mode === 'saved' && (!!story.hasImage || !!story.style?.bg)),
  })
  const progress = campaignProgress(storyInput())
  const previewText = storyText({
    campaignType: type, discountType: preview.type === 'fixed_amount' ? 'fixed_amount' : 'percentage',
    discountValue: preview.value, applicableServices: preview.keys, loyaltyWashCount: Number(preview.loyalty) || 5,
    happyHoursDays: preview.days, happyHoursStart: preview.start, happyHoursEnd: preview.end,
    prices: prices.length ? {
      original: prices.reduce((n, r) => n + r.original, 0), discounted: prices.reduce((n, r) => n + r.discounted, 0), vehicle: '',
    } : null,
  })
  const aside = (
    <section className={panel + ' hidden lg:block lg:p-5'} aria-label="Önizleme">
      <h2 className="font-bold">Önizleme</h2>
      {story.mode === 'file' ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={story.url} alt="" className="mx-auto aspect-[9/16] w-full max-w-[240px] rounded-xl object-cover" />
      ) : story.mode === 'auto' ? (
        <StoryPreview text={previewText} description={preview.description} rows={prices} title={upperTr(preview.title)} bg={story.style.bg} overlay={story.style.overlay} font={story.style.font} />
      ) : story.mode === 'saved' && story.hasImage && campaign.story_images?.[0]?.url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={mediaUrl(campaign.story_images[0])} alt="" className="mx-auto aspect-[9/16] w-full max-w-[240px] rounded-xl object-cover" />
      ) : story.mode === 'saved' && story.style ? (
        <StoryPreview text={previewText} description={preview.description} rows={prices} title={upperTr(preview.title)} bg={story.style.bg} overlay={story.style.overlay} font={story.style.font} />
      ) : <p className="text-sm lg:text-base text-th-fg-sub">Story görünümü oluşturun veya görsel yükleyin</p>}
      <div className="mt-3 space-y-1 text-sm lg:text-base">
        {prices.map(r => <p key={r.key}>{r.name}: <s>{formatMoney(r.original)}</s> <strong>{formatMoney(r.discounted)}</strong></p>)}
      </div>
    </section>
  )

  function change(e: FormEvent<HTMLFormElement>) {
    const t = e.target as unknown as HTMLInputElement
    if (t.name === 'title') t.value = upperTr(t.value)
    // The field keeps the typed text; only letters and signs that no amount has are dropped.
    if (t.name === 'discount_value' && t.value !== amountText(t.value)) t.value = amountText(t.value)
    const form = e.currentTarget
    const f = new FormData(form)
    const keys = f.getAll('services').map(String)
    if (t.name === 'services' && t.checked && !canAddCampaignService(type, keys.length - 1)) {
      t.checked = false
      say('En fazla 3 hizmet seçebilirsiniz')
      return
    }
    if (t.name === 'services' || t.name === 'campaign_type') say('')
    setPreview(old => ({
      ...old, keys,
      type: String(f.get('discount_type')),
      // A text that is not an amount yet ("12,", "1.5.") previews as no discount, never as NaN.
      value: parseAmount(String(f.get('discount_value') ?? '')) ?? 0,
      title: String(f.get('title')),
      description: String(f.get('description')),
      from: String(f.get('from') || old.from),
      to: String(f.get('to') || old.to),
      loyalty: String(f.get('loyalty_count') || old.loyalty),
      ...(f.has('happy_start') ? {
        days: f.getAll('happy_days').map(String), start: String(f.get('happy_start')), end: String(f.get('happy_end')),
      } : {}),
    }))
  }
  function closeHelp() {
    if (help?.dontRemind) {
      try { localStorage.setItem(DISMISSED, JSON.stringify([...new Set([...dismissedHelp(), help.type])])) } catch { /* storage is off: the help opens again next time */ }
    }
    setHelp(null)
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const text = (name: string) => String(f.get(name) || '')
    const file = story.mode === 'file' ? story.file : null
    const input: CampaignInput = {
      id: campaign.id, campaign_type: type, title: text('title'), description: text('description'), terms_conditions: text('terms_conditions'),
      discount_type: String(f.get('discount_type')), discount_value: parseAmount(text('discount_value')) ?? NaN, from: String(f.get('from')), to: String(f.get('to')),
      services: f.getAll('services').map(String), loyalty_count: text('loyalty_count'),
      happy_days: f.getAll('happy_days').map(String), happy_start: text('happy_start'), happy_end: text('happy_end'),
      hasStory: storyInput().hasStory,
      savedStart: isNew ? undefined : campaign.start_date, savedEnd: isNew ? undefined : campaign.end_date,
    }
    const error = validateCampaign(input, service.car_wash_pricing)
    if (error) return say({ title: 'Hata Oluştu', message: error, buttons: [{ text: 'Kapat' }] })
    await save(isNew ? CAMPAIGNS : CAMPAIGNS + '/' + campaign.id, isNew ? 'POST' : 'PUT', async () => {
      const data = campaignPayload(input, service.car_wash_pricing, s.id)
      if (file) return { data: { ...data, story_images: [await uploadImage(file)], story_background_key: null } }
      if (story.mode === 'auto') return { data: {
        ...data,
        story_background_key: story.style.bg,
        story_overlay_color: story.style.overlay,
        story_font_color: story.style.font,
      } }
      // saved: no story field is sent and the saved image stays. none: validateCampaign already refused.
      return { data }
    }, {
      done: { title: 'Başarılı!', message: isNew ? 'Kampanyanız onaya gönderildi. Onaylandıktan sonra yayınlanır.' : 'İndirim başarıyla güncellendi!', tone: 'success' },
      errorTitle: 'Hata Oluştu',
      leave: DISCOUNTS,
    })
  }

  const section = 'space-y-2 ' + panel + ' max-lg:[&>h2]:!text-base'
  const tile = 'relative flex min-h-14 items-center rounded-xl border px-3 py-1.5 text-sm lg:text-base font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-th-fg'
  // Important ink: the owner panel's own colour for label would win.
  const radioTile = (checked: boolean | undefined) => tile + (checked ? ' border-[#FFC507] bg-[#FFF5CC] !text-mobile-ink max-lg:border-[1.5px]' : ' border-th-border/30 max-lg:border-[1.5px] max-lg:border-transparent max-lg:bg-[#F5F6FA] dark:border-th-border/30 dark:bg-transparent') + ' max-lg:rounded-[14px] max-lg:px-3.5'
  /** The mark of a chosen tile: a plain tick from lg, on the yellow dot of the app below it. */
  const tick = 'ml-auto size-4 text-mobile-ink max-lg:absolute max-lg:right-2.5 max-lg:top-2.5 max-lg:size-5 max-lg:rounded-full max-lg:bg-mobile-brand max-lg:p-1'
  const hint = (checked: boolean) => 'text-xs lg:text-sm' + (checked ? '' : ' text-th-fg-sub')
  return (
    <>
    <BusinessPage variant="form" {...page} aside={aside}>
      {payment === 'off' && (
        <div className="mb-4 flex gap-2.5 rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-[#92400E] dark:bg-brand-500/10 dark:text-amber-400 max-lg:gap-2 max-lg:rounded-xl lg:p-4">
          <MciInformationOutline aria-hidden className="size-5 shrink-0 max-lg:size-[18px]" />
          <span className="text-sm lg:text-base max-lg:text-xs max-lg:font-semibold max-lg:leading-[17px]">Online ödeme kapalıyken indirimler randevu fiyatını bilgilendirme amaçlı gösterir; tahsilat serviste yapılır.</span>
        </div>
      )}
      <div className={panel + ' max-lg:rounded-[14px] max-lg:p-3.5 lg:p-5'} role="progressbar" aria-label="İndirim Hazırlığı" aria-valuenow={progress.done} aria-valuemax={progress.total} aria-valuemin={0}>
        <div className="flex items-center justify-between text-sm lg:text-base font-bold max-lg:text-[13px] max-lg:font-extrabold"><span>İndirim Hazırlığı</span><span>{progress.done}/{progress.total}</span></div>
        <div className="mt-1.5 h-2 max-lg:h-1.5 overflow-hidden rounded-full bg-th-border/20">
          <div className="h-full rounded-full bg-[#FFC507]" style={{ width: Math.round(progress.done / progress.total * 100) + '%' }} />
        </div>
      </div>
      <form className="space-y-4" onChange={change} onSubmit={submit} noValidate>
        <section className={section}>
          <h2 className="font-bold">İndirim Türü</h2>
          <div className="grid grid-cols-2 gap-2.5">
            {(type === 'discount' ? [['discount', 'Eski indirim'], ...CAMPAIGN_TYPES] : CAMPAIGN_TYPES).map(([key, label]) => {
              const Icon = TYPE_ICONS[key] ?? MciTag
              return (
              <label key={key} className={radioTile(type === key) + ' max-lg:flex-col max-lg:justify-center max-lg:py-4 max-lg:text-center'}>
                <input type="radio" name="campaign_type" value={key} checked={type === key} onChange={() => setType(key)} className="sr-only"
                  // A click, not a change: the chosen card opens its help again.
                  onClick={() => { if (CAMPAIGN_TYPE_HELP[key] && !dismissedHelp().includes(key)) setHelp({ type: key, dontRemind: false }) }} />
                <Icon aria-hidden size={22} className="mb-2 lg:hidden" style={{ color: CAMPAIGN_TYPE_INFO[key]?.gradientColors[0] }} />
                <span className="min-w-0 max-lg:max-w-full">
                  <span className="block truncate font-bold">{label}</span>
                  <span className={'block ' + hint(type === key)}>{CAMPAIGN_TYPE_DESCRIPTIONS[key] || 'Türü değiştirmediğiniz sürece eski indirim türü korunur.'}</span>
                </span>
                {type === key && <IonCheckmark aria-hidden className={tick} />}
              </label>
              )
            })}
          </div>
        </section>
        <section className={section}>
          <h2 className="font-bold">Temel Bilgiler</h2>
          <div>
            <div className="flex items-baseline justify-between">
              <label htmlFor="campaign-title" className="text-sm lg:text-base font-medium text-th-fg-sub">İndirim Başlığı *</label>
              <span className="text-xs lg:text-sm text-th-fg-sub">{preview.title.length}/35</span>
            </div>
            <input id="campaign-title" className={field + ' lg:min-h-12 lg:text-base'} name="title" maxLength={35} defaultValue={upperTr(campaign.title)} placeholder="ÖRN: İLK YIKAMADA %20 İNDİRİM" />
            <p className="mt-1 text-xs lg:text-sm text-th-fg-sub">Story&#39;de görünecek ana başlık (büyük harf)</p>
          </div>
          <div>
            <div className="flex items-baseline justify-between">
              <label htmlFor="campaign-description" className="text-sm lg:text-base font-medium text-th-fg-sub">Açıklama</label>
              <span className="text-xs lg:text-sm text-th-fg-sub">{preview.description.length}/80</span>
            </div>
            <textarea id="campaign-description" className={field + ' lg:min-h-12 lg:text-base'} name="description" maxLength={80} defaultValue={campaign.description} placeholder="İndirim hakkında kısa açıklama" />
          </div>
        </section>
        <section className={section}>
          <h2 className="font-bold">Geçerli Hizmetler</h2>
          <p className="text-sm lg:text-base text-th-fg-sub">
            {type === 'vip_package'
              ? 'VIP paket için istediğiniz kadar hizmet seçebilirsiniz'
              : `En fazla 3 hizmet seçebilirsiniz (${preview.keys.length}/3)`}
          </p>
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3">
            {Object.entries(CAMPAIGN_SERVICE_LABELS).map(([k, v]) => {
              const chosen = preview.keys.includes(k)
              return (
                <label key={k} className={radioTile(chosen)}>
                  <input type="checkbox" name="services" value={k} defaultChecked={campaign.applicable_car_wash_services?.includes(k)} className="sr-only" />
                  <span className="min-w-0 max-lg:pr-[18px] max-lg:text-[13px]">{v}</span>
                  {chosen && <IonCheckmark aria-hidden className={tick} />}
                </label>
              )
            })}
          </div>
          {preview.keys.length > 3 && type !== 'vip_package' && (
            <p className="text-xs lg:text-sm text-th-fg-sub">Mevcut seçimler korunur. Yeni hizmet eklemek için seçimi 3&#39;ün altına indirin.</p>
          )}
        </section>
        <section className={section}>
          <h2 className="font-bold">İndirim Ayarları</h2>
          <div role="radiogroup" aria-label="İndirim tipi" className="grid grid-cols-2 gap-2">
            {([['percentage', 'Yüzde'], ['fixed_amount', 'Sabit Tutar']] as const).map(([key, label]) => (
              <label key={key} className={radioTile(preview.type === key) + ' max-lg:justify-center max-lg:gap-2'}>
                <input type="radio" name="discount_type" value={key} defaultChecked={campaign.discount_type === key || (!campaign.discount_type && key === 'percentage')} className="sr-only" />
                {key === 'percentage' ? <MciPercent aria-hidden size={18} className="lg:hidden" /> : <MciCurrencyTry aria-hidden size={18} className="lg:hidden" />}
                {label}
              </label>
            ))}
          </div>
          {preview.type === 'fixed_amount' && prices.length > 0 && (() => {
            const total = prices.reduce((n, r) => n + r.original, 0)
            const discounted = Math.max(0, total - preview.value)
            return (
              <div className="space-y-1 rounded-xl border border-th-border/30 p-3 text-sm lg:text-base lg:p-4">
                <div className="flex justify-between"><span>Seçilen hizmetlerin toplam fiyatı:</span><strong>{formatMoney(total)}</strong></div>
                {preview.value > 0 && <div className="flex justify-between text-emerald-700 dark:text-emerald-400"><span>İndirimli fiyat:</span><strong>{formatMoney(discounted)}</strong></div>}
                {preview.value >= total && <p className="text-red-700 dark:text-red-400">Sabit indirim tutarı toplam fiyatın altında olmalı.</p>}
              </div>
            )
          })()}
          <label>İndirim Değeri ({preview.type === 'percentage' ? '%' : '₺'}) *
            <input className={field + ' lg:min-h-12 lg:text-base'} name="discount_value" type="text" inputMode="decimal" required
              defaultValue={amountInput(campaign.discount_value)} placeholder={preview.type === 'percentage' ? 'Örn: 20' : 'Örn: 50'} />
          </label>
        </section>
        {type === 'loyalty' && (
          <section className={section}>
            <h2 className="font-bold">Müdavim Ayarları</h2>
            <label>Kaçıncı yıkamada indirim?
              <input className={field + ' lg:min-h-12 lg:text-base'} name="loyalty_count" type="number" min="2" max="10" step="1" required
                defaultValue={preview.loyalty} placeholder="Örn: 5" />
            </label>
            <p className="text-xs lg:text-sm text-th-fg-sub">Her {Number(preview.loyalty) || 5} yıkamada bir indirim uygulanacak</p>
          </section>
        )}
        {type === 'happy_hours' && (
          <section className={section}>
            <h2 className="font-bold">Fırsat Saati Ayarları</h2>
            <span className="text-sm lg:text-base font-medium text-th-fg-sub">Geçerli Günler</span>
            <div className="flex flex-wrap gap-2">
              {Object.entries(DAYS).map(([k, v]) => (
                <label key={k} className={radioTile(preview.days.includes(k)) + ' min-h-11 lg:min-h-12 px-3'}>
                  <input type="checkbox" name="happy_days" value={k} defaultChecked={preview.days.includes(k)} className="sr-only" aria-label={v} />
                  {WEEKDAYS[k]}
                </label>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label>Başlangıç
                <input className={field + ' dark:[color-scheme:dark] lg:min-h-12 lg:text-base'} type="time" name="happy_start" required defaultValue={preview.start} />
              </label>
              <label>Bitiş
                <input className={field + ' dark:[color-scheme:dark] lg:min-h-12 lg:text-base'} type="time" name="happy_end" required defaultValue={preview.end} />
              </label>
            </div>
          </section>
        )}
        <section className={section}>
          <h2 className="font-bold">Tarih Aralığı</h2>
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
            <label className="rounded-xl border border-th-border/30 px-2.5 pt-2 max-lg:rounded-[14px] max-lg:border-transparent max-lg:bg-[#F5F6FA] dark:border-th-border/30 dark:bg-transparent">
              <span className="block text-xs lg:text-sm font-bold text-th-fg-sub max-lg:text-[10px] max-lg:font-semibold max-lg:tracking-wide">BAŞLANGIÇ</span>
              <span className="flex items-center gap-2">
                <MciCalendarStart aria-hidden className="hidden size-4 shrink-0 text-th-fg sm:block" />
                <input className="min-h-11 lg:min-h-12 w-full min-w-0 flex-1 bg-transparent text-sm lg:text-base max-lg:text-[13px] max-lg:font-bold dark:[color-scheme:dark]" name="from" type="date" required min={isNew ? defaultCampaignDates().from : undefined}
                  defaultValue={campaignDay(campaign.start_date)} />
              </span>
            </label>
            <MciArrowRight aria-hidden className="size-4 text-th-fg-sub" />
            <label className="rounded-xl border border-th-border/30 px-2.5 pt-2 max-lg:rounded-[14px] max-lg:border-transparent max-lg:bg-[#F5F6FA] dark:border-th-border/30 dark:bg-transparent">
              <span className="block text-xs lg:text-sm font-bold text-th-fg-sub max-lg:text-[10px] max-lg:font-semibold max-lg:tracking-wide">BİTİŞ</span>
              <span className="flex items-center gap-2">
                <MciCalendarEnd aria-hidden className="hidden size-4 shrink-0 text-th-fg sm:block" />
                <input className="min-h-11 lg:min-h-12 w-full min-w-0 flex-1 bg-transparent text-sm lg:text-base max-lg:text-[13px] max-lg:font-bold dark:[color-scheme:dark]" name="to" type="date" required min={preview.from}
                  defaultValue={campaignDay(campaign.end_date)} />
              </span>
            </label>
          </div>
        </section>
        <section className={section}>
          <h2 className="font-bold">Story Görünümü *</h2>
          <p className="text-sm lg:text-base text-th-fg-sub">Otomatik oluşturun veya kendi görselinizi yükleyin</p>
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" className={radioTile(story.mode === 'auto') + ' max-lg:flex-col max-lg:justify-center max-lg:py-6'} onClick={() => showDesigner(true)}>
              <MciAutoFix aria-hidden size={32} className="mb-2.5 text-amber-600 lg:hidden" />
              <span className="min-w-0 text-left max-lg:text-center">
                <span className="block font-bold">Otomatik</span>
                <span className={'block ' + hint(story.mode === 'auto')}>Arka plan ve stil seç</span>
              </span>
            </button>
            <button type="button" className={radioTile(story.mode === 'file') + ' max-lg:flex-col max-lg:justify-center max-lg:py-6'} onClick={() => fileInput.current?.click()}>
              <MciImagePlus aria-hidden size={32} className="mb-2.5 text-amber-600 lg:hidden" />
              <span className="min-w-0 text-left max-lg:text-center">
                <span className="block font-bold">Yükle</span>
                <span className={'block ' + hint(story.mode === 'file')}>Kendi görselini ekle</span>
              </span>
            </button>
          </div>
          <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
            onChange={e => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) setStory({ mode: 'file', url: URL.createObjectURL(file), file })
            }} />
          {story.mode !== 'none' && (
            <div className="flex items-center justify-between rounded-xl bg-th-border/10 px-3 py-2 text-sm lg:text-base max-lg:border max-lg:border-[#BBF7D0] max-lg:bg-[#F0FDF4] max-lg:text-[13px] max-lg:text-emerald-700 dark:bg-emerald-500/10 dark:max-lg:text-emerald-400">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <MciCheckCircle aria-hidden className="size-4 max-lg:size-[18px] text-emerald-600 dark:text-emerald-400" />
                {story.mode === 'file' ? 'Görsel yüklendi' : story.mode === 'saved' ? 'Kayıtlı görünüm' : 'Görünüm oluşturuldu'}
              </span>
              <button type="button" className="inline-flex min-h-11 lg:min-h-12 items-center gap-1 px-2 font-bold text-red-600 dark:text-red-400" onClick={() => setStory({ mode: 'none' })}>
                <IonClose aria-hidden className="size-3.5" /> Temizle
              </button>
            </div>
          )}
          {story.mode === 'file' && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={story.url} alt="" className="mx-auto aspect-[9/16] w-full max-w-[240px] rounded-xl object-cover" />
          )}
        </section>
        <section className={section}>
          <h2 id="campaign-terms" className="font-bold">Şartlar ve Koşullar</h2>
          <textarea aria-labelledby="campaign-terms" className={field + ' lg:min-h-12 lg:text-base'} name="terms_conditions" defaultValue={campaign.terms_conditions} placeholder="İndirim şartları (opsiyonel)" />
        </section>
        <p className="text-xs lg:text-sm text-th-fg-sub">{isNew
          ? 'Kampanyanız onaya gönderilir; onaylandıktan sonra müşterilerinize görünür.'
          : (campaign.publishedAt === null ? 'Bu kampanya onay bekliyor. ' : '') + 'Değişiklikleriniz kaydedildiğinde kampanya yeniden onaya gönderilir; onaylandıktan sonra yayınlanır.'}</p>
        <button className={btn + ' w-full max-lg:min-h-14 max-lg:rounded-2xl max-lg:text-base max-lg:font-bold'} disabled={busy}>
          <MciCheckCircle aria-hidden className="mr-1 inline size-5" />
          {isNew ? 'İndirimi Oluştur' : 'İndirimi Güncelle'}
        </button>
      </form>
      {help && (
        <BottomSheet title={CAMPAIGN_TYPE_INFO[help.type]?.subtitle ?? 'Bilgi'} onClose={closeHelp}>
          <div className="text-center">
            <span className="mx-auto grid size-14 place-items-center">
              <MciInformationOutline aria-hidden className="size-10 text-th-fg" />
            </span>
            <p className="mt-2 text-sm lg:text-base text-th-fg">{CAMPAIGN_TYPE_HELP[help.type]}</p>
            <label className="mt-1 inline-flex min-h-11 lg:min-h-12 items-center gap-2 text-sm lg:text-base">
              <input type="checkbox" checked={!!help.dontRemind} onChange={e => setHelp(v => v && { ...v, dontRemind: e.target.checked })} />
              Bir daha hatırlatma
            </label>
            <button type="button" className="mt-4 min-h-11 lg:min-h-12 w-full rounded-xl bg-mobile-brand font-bold text-mobile-ink"
              onClick={closeHelp}>Anladım</button>
          </div>
        </BottomSheet>
      )}
      </BusinessPage>
      {designer && (
        <StoryDesigner
          open
          initial={(story.mode === 'auto' || story.mode === 'saved') && story.style ? story.style : { bg: 'bg_1', overlay: '#5A5A5A', font: 'white' }}
          text={previewText}
          description={preview.description}
          rows={prices}
          title={upperTr(preview.title)}
          onApply={style => { setStory({ mode: 'auto', style }); showDesigner(false) }}
          onClose={() => showDesigner(false)}
        />
      )}
    </>
  )
}
