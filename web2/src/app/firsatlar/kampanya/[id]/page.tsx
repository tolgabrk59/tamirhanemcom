'use client'
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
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
      <div className="max-w-2xl mx-auto space-y-4 p-4">
        <section className={panel} role="alert">
          <strong>Kampanya açılamadı</strong>
          <p>{error || 'Kampanya süresi doldu.'}</p>
          <div className="flex gap-3 items-center">
            <Link className={btn} href="/firsatlar">Tamam</Link>
            {error && <button className="min-h-11 underline" onClick={()=>retry(n=>n+1)}>Tekrar dene</button>}
          </div>
        </section>
      </div>
    )
  if (!campaign) return <p className="p-4 text-center" role="status">Kampanya yükleniyor...</p>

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
    if (!service) return setNotice(NO_SERVICE_ALERT)
    // A platform offer is not a wash-home-campaign. Only the business is preselected.
    router.push(serviceBookingLink({serviceId:service.id,categoryIds:service.categories ?? []}))
  }

  return (
    <div className="max-w-2xl mx-auto space-y-4 p-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <Link className="text-sm text-th-fg-sub underline" href="/firsatlar">
            Fırsatlar
          </Link>
          <h1 className="text-2xl font-bold">Kampanya Detayı</h1>
        </div>
        <button className={btn} onClick={share}>
          Paylaş
        </button>
      </div>
      <div className="relative h-48 rounded-2xl overflow-hidden bg-[#FFC507]">
        {image && <img className="w-full h-full object-cover" src={image} alt="" />}
        {!!campaign.discount_percentage && (
          <span className="absolute top-2 right-2 rounded-lg bg-red-500 text-white font-extrabold px-2 py-1">%{campaign.discount_percentage}</span>
        )}
        <div className="absolute bottom-2 left-2 right-2 flex justify-between gap-2 text-xs font-semibold">
          <span className="rounded-md bg-black/60 text-white px-2 py-1">{campaign.campaign_category || 'Kampanya'}</span>
          {countdown && (
            <span className={'rounded-md bg-white px-2 py-1 ' + (countdown.urgent ? 'text-red-600' : 'text-[#353535]')}>{countdown.text}</span>
          )}
        </div>
      </div>
      <section className={panel}>
        <h2 className="text-lg font-bold">{campaign.title}</h2>
        {campaign.description && <p className="text-th-fg-sub whitespace-pre-line">{campaign.description}</p>}
      </section>
      <dl className={panel + ' grid grid-cols-2 !space-y-0'}>
        <div>
          <dt className="text-xs text-th-fg-sub">Başlangıç</dt>
          <dd className="font-semibold">{longDate(campaign.start_date)}</dd>
        </div>
        <div>
          <dt className="text-xs text-th-fg-sub">Bitiş</dt>
          <dd className="font-semibold">{longDate(campaign.end_date)}</dd>
        </div>
      </dl>
      {campaign.terms_conditions && (
        <section className={panel}>
          <h2 className="font-semibold">Kampanya Şartları</h2>
          <div className="text-sm text-th-fg-sub">
            {termsParts(campaign.terms_conditions).map((line, i) => (
              <p className="min-h-[1em]" key={i}>
                {line.map((part, j) => (part.bold ? <strong key={j}>{part.text}</strong> : <span key={j}>{part.text}</span>))}
              </p>
            ))}
          </div>
        </section>
      )}
      {service && (
        <Link className={panel + ' flex items-center gap-3 !space-y-0'} href={'/servis-ara/' + service.id}>
          <div className="w-12 h-12 shrink-0 rounded-xl overflow-hidden bg-[#FFC507]">
            {logo && <img className="w-full h-full object-cover" src={logo} alt="" />}
          </div>
          <div className="min-w-0 flex-1">
            <span className="block text-xs text-th-fg-sub">Geçerli Servisler</span>
            <strong className="block">{service.name}</strong>
            {service.address && <span className="block text-xs text-th-fg-sub truncate">{service.address}</span>}
          </div>
          <span aria-hidden>›</span>
        </Link>
      )}
      {notice && <p role="alert">{notice}</p>}
      <button className={btn + ' w-full'} onClick={book}>
        Randevu Al
      </button>
    </div>
  )
}
