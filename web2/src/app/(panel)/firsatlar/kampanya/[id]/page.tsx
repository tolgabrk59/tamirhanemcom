'use client'
/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import {
  IonArrowForward, IonCalendar, IonCalendarOutline, IonChevronForward, IonDocumentTextOutline, IonFlame, IonLocationOutline, IonPricetag, IonShareOutline, IonTimeOutline, MciSale, MciStore,
} from '@/components/icons/mobil'
import { api, panel, mobileButton as btn } from '@/lib/mobil'
import { useCampaignClock } from '@/lib/useCampaigns'
import { serviceBookingLink } from '@/lib/favoriteRules'
import {
  NO_SERVICE_ALERT,
  detailCountdown,
  longDate,
  mediaUrl,
  isActiveCampaign,
  shareText,
  termsParts,
  type PlatformCampaign,
} from '@/lib/campaignRules'
import PanelPage from '@/components/panel/PanelPage'
import { Loader } from '@/components/shared/Loader'
import { AppAlert, type AlertState } from '@/components/shared/AppAlert'

const dateIcon = 'absolute top-0.5 size-8 rounded-lg p-2 dark:bg-th-fg/10 lg:hidden'
/** Mobile campaign-detail.tsx. */
export default function CampaignDetail() {
  const { id } = useParams<{ id: string }>()
  return <CampaignView key={id} id={id}/>
}

function CampaignView({id}:{id:string}) {
  const router = useRouter()
  const [campaign, setCampaign] = useState<PlatformCampaign | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [alert, setAlert] = useState<AlertState>(null)
  const closeAlert = useCallback(() => setAlert(null), [])
  const [revision,retry] = useState(0)
  const now = useCampaignClock(campaign ? [campaign] : [])
  useEffect(() => {
    if (!/^[1-9]\d{0,14}$/.test(id || '')) return setError('Kampanya bilgisi okunamadı.')
    const controller = new AbortController()
    setError('')
    api('/api/campaigns/' + id,'GET',undefined,undefined,controller.signal)
      .then((r) => {
        if (controller.signal.aborted) return
        if (r.data?.id === Number(id)) setCampaign(r.data)
        else setError('Kampanya bilgisi okunamadı.')
      })
      .catch((e) => { if (!controller.signal.aborted) setError(e?.message || 'Kampanya bilgisi okunamadı.') })
    return () => controller.abort()
  }, [id,revision])

  if (error || (campaign && !isActiveCampaign(campaign,now)))
    return (
      <PanelPage variant="list" className="space-y-4" title="Kampanya Detayı" subtitle="Fırsatlar" back>
        <section className={panel + ' lg:p-5'} role="alert">
          <strong>Kampanya açılamadı</strong>
          <p>{error || 'Kampanya süresi doldu.'}</p>
          <div className="flex gap-3 items-center">
            <Link className={btn} href="/firsatlar">Tamam</Link>
            {error && <button className="min-h-11 lg:min-h-12 underline" onClick={()=>retry(n=>n+1)}>Tekrar dene</button>}
          </div>
        </section>
      </PanelPage>
    )
  if (!campaign) return <Loader label="Kampanya yükleniyor..." className="flex justify-center p-4" />

  const image = mediaUrl(campaign.campaign_image)
  const countdown = detailCountdown(campaign.end_date)
  const service = campaign.service
  const logo = mediaUrl(service?.ProfilePicture)

  async function share() {
    if (!campaign) return
    const text = shareText(campaign)
    try {
      if (navigator.share) await navigator.share({ title: campaign.title, text })
      else {
        await navigator.clipboard.writeText(window.location.href)
        setNotice('Bağlantı kopyalandı.')
      }
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return
      // cancelled share is silent, like mobile; a missing share target copies the link instead
      try {
        await navigator.clipboard.writeText(window.location.href)
        setNotice('Bağlantı kopyalandı.')
      } catch {
        setNotice('Bağlantı paylaşılamadı.')
      }
    }
  }
  function book() {
    if (!campaign || !isActiveCampaign(campaign)) return setNotice('Kampanya süresi doldu.')
    if (!service) return setAlert({ title: 'Bilgi', message: NO_SERVICE_ALERT })
    // A platform offer is not a wash-home-campaign. Only the business is preselected.
    router.push(serviceBookingLink({serviceId:service.id,categoryIds:service.categories ?? []}))
  }

  // Below lg the button is fixed. The tab bar is drawn on the tab roots only (body:has([data-panel-bar])): there the box reaches
  // the screen edge behind that bar, so the page does not show through its notch, and the 65px + 1.5rem clear the bar and its
  // raised centre button. On a sub page no bar is drawn: the box rests on the safe area alone. From lg it stays in the aside.
  // While it is fixed the body leaves room for it, so the footer can scroll clear of the box.
  const booking = <>
    <style>{'@media (max-width:1023.98px){body{padding-bottom:6rem}}'}</style>
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-th-border/30 bg-th-bg px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] max-lg:[body:has([data-panel-bar])_&]:pb-[calc(65px+1.5rem+env(safe-area-inset-bottom))] pt-3 md:px-6 lg:static lg:border-0 lg:bg-transparent lg:p-0">
      <button className={btn + ' w-full'} onClick={book}>
        <IonCalendarOutline size={18} className="mr-2" aria-hidden/>Randevu Al<IonArrowForward size={16} className="ml-2 lg:hidden" aria-hidden/>
      </button>
    </div>
  </>

  return (
    <PanelPage variant="split" className="space-y-4" aside={service ? (
      <div className="space-y-4">
        <Link className={panel + ' flex items-center gap-3 !space-y-0 max-lg:!p-3.5 lg:p-5'} href={'/servis-ara/' + service.id}>
          <div className="grid size-12 shrink-0 place-items-center rounded-xl overflow-hidden bg-[#FBC300]">
            {logo ? <img className="w-full h-full object-cover" src={logo} alt="" /> : <MciStore size={22} className="text-[#5A5A5A]" aria-hidden/>}
          </div>
          <div className="min-w-0 flex-1">
            <span className="block text-[10px] font-medium lg:text-sm lg:font-normal text-th-fg-sub">Geçerli Servisler</span>
            <strong className="block text-sm lg:text-base">{service.name}</strong>
            {service.address && <span className="flex items-center gap-[3px] text-[11px] lg:block lg:text-sm text-th-fg-sub lg:truncate"><IonLocationOutline size={11} className="shrink-0 lg:hidden" aria-hidden/><span className="truncate">{service.address}</span></span>}
          </div>
          <IonChevronForward size={18} className="shrink-0 text-[#9CA3AF]" aria-hidden/>
        </Link>
        {booking}
      </div>
    ) : booking} title="Kampanya Detayı" subtitle="Fırsatlar" back actions={
      <button type="button" className="grid size-11 place-items-center rounded-xl border border-th-border/40 max-lg:rounded-full max-lg:border-white/30 max-lg:bg-white/25 max-lg:text-[#5A5A5A]" aria-label="Paylaş" title="Paylaş" onClick={share}>
        <IonShareOutline size={20} aria-hidden/>
      </button>
    }>
      {notice && <p role="alert">{notice}</p>}
      <div className="relative h-[180px] lg:h-48 rounded-2xl overflow-hidden bg-[#FBC300]">
        {image ? <img className="w-full h-full object-cover" src={image} alt="" /> : <span aria-hidden className="grid h-full place-items-center text-mobile-text/10"><MciSale size={48}/></span>}
        {!!campaign.discount_percentage && (
          <span className="absolute top-2.5 right-2.5 lg:top-2 lg:right-2 rounded-lg bg-red-600 lg:bg-red-500 text-white text-sm lg:text-base font-extrabold px-2.5 lg:px-2 py-1">%{campaign.discount_percentage}</span>
        )}
        <div className="absolute bottom-2.5 left-2.5 right-2.5 lg:bottom-2 lg:left-2 lg:right-2 flex justify-between gap-2 text-[11px] leading-[15px] lg:text-sm font-semibold">
          <span className="inline-flex items-center gap-1 rounded-lg lg:rounded-md bg-[#047857] lg:bg-black/60 text-white px-2.5 lg:px-2 py-[5px] lg:py-1"><IonPricetag size={12} className="lg:hidden" aria-hidden/>{campaign.campaign_category || 'Kampanya'}</span>
          {countdown && (
            <span className={'inline-flex items-center gap-1 rounded-lg lg:rounded-md px-2.5 lg:px-2 py-[5px] lg:py-1 lg:bg-white ' + (countdown.urgent ? 'bg-[#FEE2E2] text-[#C81E1E] lg:text-red-600' : 'bg-white text-[#5A5A5A] lg:text-[#5A5A5A]')}>
              {countdown.urgent ? <IonFlame size={12} className="lg:hidden" aria-hidden/> : <IonTimeOutline size={12} className="lg:hidden" aria-hidden/>}{countdown.text}</span>
          )}
        </div>
      </div>
      <section className={panel + ' lg:p-5'}>
        <h2 className="text-lg font-bold">{campaign.title}</h2>
        {campaign.description && <p className="!mt-2 lg:!mt-3 text-[13px] leading-5 lg:text-base lg:leading-normal text-th-fg-sub whitespace-pre-line">{campaign.description}</p>}
      </section>
      <dl className={panel + ' grid grid-cols-2 !space-y-0 max-lg:!p-3.5 lg:p-5'}>
        {/* Phone: the icon tile spans the two lines of its date. */}
        <div className="max-lg:relative max-lg:pl-10">
          <dt className="text-[10px] font-medium leading-[15px] lg:text-sm lg:font-normal text-th-fg-sub"><IonCalendarOutline className={dateIcon + ' left-0 bg-[#D1FAE5] text-[#10B981]'} aria-hidden/>Başlangıç</dt>
          <dd className="text-xs lg:text-base font-semibold">{longDate(campaign.start_date)}</dd>
        </div>
        <div className="max-lg:relative max-lg:border-l max-lg:border-[#F1F5F9] max-lg:pl-12 dark:max-lg:border-th-border/20">
          <dt className="text-[10px] font-medium leading-[15px] lg:text-sm lg:font-normal text-th-fg-sub"><IonCalendar className={dateIcon + ' left-2 bg-[#FFF8E1] text-[#F59E0B]'} aria-hidden/>Bitiş</dt>
          <dd className="text-xs lg:text-base font-semibold">{longDate(campaign.end_date)}</dd>
        </div>
      </dl>
      {campaign.terms_conditions && (
        <section className={panel + ' lg:p-5'}>
          <h2 className="flex items-center gap-2 text-sm lg:text-base font-semibold max-lg:border-b max-lg:border-[#F1F5F9] max-lg:pb-2.5 dark:max-lg:border-th-border/20"><IonDocumentTextOutline size={18} className="text-[#FBC300]" aria-hidden/>Kampanya Şartları</h2>
          <div className="text-[13px] leading-5 lg:text-base lg:leading-normal text-th-fg-sub">
            {termsParts(campaign.terms_conditions).map((line, i) => (
              <p className="min-h-[1em]" key={i}>
                {line.map((part, j) => (part.bold ? <strong key={j}>{part.text}</strong> : <span key={j}>{part.text}</span>))}
              </p>
            ))}
          </div>
        </section>
      )}
      <AppAlert alert={alert} onClose={closeAlert}/>
    </PanelPage>
  )
}
