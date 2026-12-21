'use client'
import { useState, useEffect, useMemo, useRef } from 'react'
import Link from 'next/link'
import { api, useAccount, login, panel, mobileButton as btn } from '@/lib/mobil'
import type { Campaign } from '@/lib/wash'
import { useWashRewards } from '@/lib/useWashRewards'
import { campaignContext } from '@/lib/discovery'
import CampaignList from './CampaignList'
import AllDiscounts from './AllDiscounts'
export default function Offers() {
  const { account, checking, error, retryAccount } = useAccount()
  if (checking) return <p className="p-4" role="status">Fırsatlar yükleniyor…</p>
  if (error) return <div className={panel} role="alert">{error} <button className={btn} onClick={retryAccount}>Tekrar dene</button></div>
  const customerId = account && !account.service ? account.id : undefined
  return <CustomerOffers key={account?.service ? 'business-'+account.id : account?.id ?? 'guest'} accountId={account?.id ?? 0} customerId={customerId} signedIn={!!account} />
}

function CustomerOffers({ accountId, customerId, signedIn }: { accountId:number; customerId?: number; signedIn: boolean }) {
  const rewards = useWashRewards(customerId, 'service-user-wash-counts/my-loyalty-progress')
  const stats = rewards?.progress
  const giftCount = rewards?.giftCount ?? 0
  const ctx = useMemo(() => rewards?.services ? campaignContext(rewards.services) : null, [rewards])
  const intro = useRef<HTMLDivElement>(null)
  // The home link may arrive before account, rewards and platform offers have settled.
  useEffect(()=>{
    if (location.hash !== '#tum-indirimler' || !intro.current) return
    const target = document.getElementById('tum-indirimler')
    if (!target) return
    const events = ['wheel','touchstart','keydown','pointerdown','hashchange']
    const observer = new ResizeObserver(()=>{
      if (location.hash === '#tum-indirimler') target.scrollIntoView({block:'start',behavior:'instant'})
    })
    function stop(){
      observer.disconnect()
      events.forEach(name=>window.removeEventListener(name,stop))
    }
    observer.observe(intro.current)
    events.forEach(name=>window.addEventListener(name,stop,{passive:true}))
    return stop
  },[])
  // Platform-wide service discounts, kept from the earlier web page.
  const [general, setGeneral] = useState<Campaign[]>([])
  useEffect(() => {
    api('service-discounts/active')
      .then((r) => setGeneral(Array.isArray(r.data) ? r.data : []))
      .catch(() => setGeneral([]))
  }, [])
  return (
    <div className="max-w-4xl mx-auto space-y-4 p-4">
      <div ref={intro} className="space-y-4">
      <h1 className="text-2xl font-bold">Fırsatlar</h1>
      {stats && (
        <section className={panel}>
          <strong>
            Müdavim · {stats.currentWashes} / {stats.targetWashes} yıkama
          </strong>
          <progress
            className="w-full accent-yellow-400"
            value={stats.currentWashes}
            max={stats.targetWashes || 1}
          />
          <p>
            {stats.totalSavings} ₺ toplam tasarruf
          </p>
        </section>
      )}
      {giftCount > 0 && (
        <section className={panel}>
          <strong>{giftCount} hediye yıkama hakkın var</strong>
          <Link className={btn} href="/randevu?hediye=1">
            Hediye yıkamanı kullan
          </Link>
        </section>
      )}
      {!signedIn && (
        <section className={panel}>
          <strong>Hediye yıkama</strong>
          <p>Müdavim hakkını görmek ve kullanmak için giriş yap.</p>
          <button className={btn} onClick={login}>
            Giriş yap
          </button>
        </section>
      )}
      <CampaignList accountId={accountId}/>
      </div>
      <AllDiscounts signedIn={signedIn} ctx={ctx} />
      {general.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-semibold">Genel indirimler · {general.length}</h2>
          {general.map((c) => (
            <article className={panel} key={c.id}>
              <strong>{c.title || 'Genel indirimler'}</strong>
              <p>
                {c.service?.name}{' '}
                {c.discount_value > 0 && (c.discount_type === 'percentage' ? '%' + c.discount_value : c.discount_value + ' ₺')}
              </p>
              <Link className={btn} href={c.service?.id ? '/servis-ara/' + c.service.id : '/servis-ara?tip=car_wash'}>
                İncele
              </Link>
            </article>
          ))}
        </section>
      )}
    </div>
  )
}
