'use client'
/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { CalendarDays, Share2 } from '@/components/icons'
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
        <CalendarDays size={18} className="mr-2" aria-hidden/>Randevu Al
      </button>
    </div>
  </>

  return (
    <PanelPage variant="split" className="space-y-4" aside={service ? (
      <div className="space-y-4">
        <Link className={panel + ' flex items-center gap-3 !space-y-0 lg:p-5'} href={'/servis-ara/' + service.id}>
          <div className="w-12 h-12 shrink-0 rounded-xl overflow-hidden bg-[#FFC507]">
            {logo && <img className="w-full h-full object-cover" src={logo} alt="" />}
          </div>
          <div className="min-w-0 flex-1">
            <span className="block text-xs lg:text-sm text-th-fg-sub">Geçerli Servisler</span>
            <strong className="block">{service.name}</strong>
            {service.address && <span className="block text-xs lg:text-sm text-th-fg-sub truncate">{service.address}</span>}
          </div>
          <span aria-hidden>›</span>
        </Link>
        {booking}
      </div>
    ) : booking} title="Kampanya Detayı" subtitle="Fırsatlar" back actions={
      <button type="button" className="grid size-11 place-items-center rounded-xl border border-th-border/40" aria-label="Paylaş" title="Paylaş" onClick={share}>
        <Share2 size={20} aria-hidden/>
      </button>
    }>
      {notice && <p role="alert">{notice}</p>}
      <div className="relative h-48 rounded-2xl overflow-hidden bg-[#FFC507]">
        {image && <img className="w-full h-full object-cover" src={image} alt="" />}
        {!!campaign.discount_percentage && (
          <span className="absolute top-2 right-2 rounded-lg bg-red-500 text-white font-extrabold px-2 py-1">%{campaign.discount_percentage}</span>
        )}
        <div className="absolute bottom-2 left-2 right-2 flex justify-between gap-2 text-xs lg:text-sm font-semibold">
          <span className="rounded-md bg-black/60 text-white px-2 py-1">{campaign.campaign_category || 'Kampanya'}</span>
          {countdown && (
            <span className={'rounded-md bg-white px-2 py-1 ' + (countdown.urgent ? 'text-red-600' : 'text-[#353535]')}>{countdown.text}</span>
          )}
        </div>
      </div>
      <section className={panel + ' lg:p-5'}>
        <h2 className="text-lg font-bold">{campaign.title}</h2>
        {campaign.description && <p className="text-th-fg-sub whitespace-pre-line">{campaign.description}</p>}
      </section>
      <dl className={panel + ' grid grid-cols-2 !space-y-0 lg:p-5'}>
        <div>
          <dt className="text-xs lg:text-sm text-th-fg-sub">Başlangıç</dt>
          <dd className="font-semibold">{longDate(campaign.start_date)}</dd>
        </div>
        <div>
          <dt className="text-xs lg:text-sm text-th-fg-sub">Bitiş</dt>
          <dd className="font-semibold">{longDate(campaign.end_date)}</dd>
        </div>
      </dl>
      {campaign.terms_conditions && (
        <section className={panel + ' lg:p-5'}>
          <h2 className="font-semibold">Kampanya Şartları</h2>
          <div className="text-sm lg:text-base text-th-fg-sub">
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
