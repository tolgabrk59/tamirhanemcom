'use client'
/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Tag } from 'lucide-react'
import { api, panel, mobileButton as btn, token } from '@/lib/mobil'
import { haversineKm, ratingLabel, type CampaignContext, type LatLng } from '@/lib/discovery'
import { distanceText } from '@/lib/homeRules'
import { useRoadDistances } from '@/lib/useRoadDistances'
import { validPoint } from '@/lib/roadDistance'
import DiscountPanel from '@/components/DiscountPanel'
import {
  DISCOUNT_EMPTY, DISCOUNT_RANGES, DISCOUNT_SORTS, TYPE_CHIPS, businessCampaigns, discountBadge,
  discountStats, filterDiscounted, mapDiscountedService, type DiscountSort, type DiscountedService,
} from '@/lib/campaignRules'

const chipOff = 'min-h-11 px-4 py-2 rounded-xl border border-th-border/40'

/** Mobile AllDiscounts.tsx: businesses with wash-home campaigns and the per-business sheet. */
export default function AllDiscounts({ signedIn, ctx }: { signedIn: boolean; ctx: CampaignContext | null }) {
  const [services, setServices] = useState<DiscountedService[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [type, setType] = useState('all')
  const [range, setRange] = useState('all')
  const [sort, setSort] = useState<DiscountSort>('discount')
  const [position, setPosition] = useState<LatLng | null>(null)
  const [geoNote, setGeoNote] = useState('')
  const [open, setOpen] = useState<number | null>(null)
  const [revision,reload] = useState(0)
  const [locating,setLocating] = useState(false)
  const close = useCallback(()=>setOpen(null),[])
  const detail = services.find(s=>s.id===open)
  useEffect(() => {
    const controller = new AbortController()
    const session = token()
    const current = () => !controller.signal.aborted && session === token()
    setLoading(true)
    setServices([])
    setError(null)
    api('/api/campaigns/wash-services','GET',undefined,session,controller.signal)
      .then((r) => {
        if (!Array.isArray(r.data)) throw Error()
        if (current()) setServices(r.data.filter((s:{id:number})=>Number.isSafeInteger(s?.id) && s.id>0).map(mapDiscountedService))
      })
      .catch(() => {if(current())setError(DISCOUNT_EMPTY.error)})
      .finally(() => {if(current())setLoading(false)})
    return ()=>controller.abort()
  }, [signedIn,revision])

  function locate() {
    if (locating) return
    if (!navigator.geolocation) return setGeoNote('Konum alınamadı.')
    setLocating(true)
    setGeoNote('')
    navigator.geolocation.getCurrentPosition(({coords})=>{
      setLocating(false)
      if (!validPoint(coords)) return setGeoNote('Konum alınamadı.')
      setPosition({latitude:coords.latitude,longitude:coords.longitude})
    },()=>{
      setLocating(false)
      setGeoNote('Yakınlık sıralaması için konum izni verin.')
    },{timeout:10000, maximumAge:60000})
  }

  const roads = useRoadDistances(position,services,undefined,true)
  const located = useMemo(() => services.map(s=>{
    const km=roads.get(s.id)?.km ?? s.distance
    const estimate=validPoint(s) ? haversineKm(position,s.latitude,s.longitude) : undefined
    return {...s,distance:km ?? estimate,byRoad:km != null}
  }), [services,position,roads])
  const shown = useMemo(() => filterDiscounted(located, type, range, sort), [located, type, range, sort])
  const stats = discountStats(shown, located)

  return (
    <section id="tum-indirimler" aria-label="Tüm İndirimler" className="space-y-3 scroll-mt-20">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Tüm İndirimler</h2>
          <p className="text-sm text-th-fg-sub">İndirimli Yıkamalar · Kampanyalı oto yıkamalar</p>
        </div>
        <button className={chipOff} type="button" disabled={loading} onClick={()=>reload(n=>n+1)}>{error?'Tekrar dene':'Yenile'}</button>
      </div>
      <dl className={panel + ' grid grid-cols-3 text-center !space-y-0'}>
        <div>
          <dd className="text-lg font-bold">{stats.services}</dd>
          <dt className="text-xs text-th-fg-sub">Servis</dt>
        </div>
        <div>
          <dd className="text-lg font-bold">%{stats.maxDiscount}</dd>
          <dt className="text-xs text-th-fg-sub">Max İndirim</dt>
        </div>
        <div>
          <dd className="text-lg font-bold">{stats.campaigns}</dd>
          <dt className="text-xs text-th-fg-sub">Kampanya</dt>
        </div>
      </dl>
      <div className="flex gap-2 flex-wrap">
        {TYPE_CHIPS.map((c) => (
          <button className={type === c.id ? btn : chipOff} key={c.id} aria-pressed={type === c.id} onClick={() => setType(c.id)}>
            {c.label}
          </button>
        ))}
      </div>
      <div className="flex gap-2 flex-wrap">
        {DISCOUNT_RANGES.map((r) => (
          <button className={range === r.id ? btn : chipOff} key={r.id} aria-pressed={range === r.id} onClick={() => setRange(r.id)}>
            {r.label}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm">
        Sıralama
        <select
          id="campaign-sort" name="sort"
          className="border border-th-border/40 rounded-xl bg-th-bg p-2 min-h-11"
          value={sort}
          onChange={(e) => {
            const next=e.target.value as DiscountSort
            setSort(next)
            if (next==='distance' && !position) locate()
          }}
        >
          {DISCOUNT_SORTS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      {sort==='distance' && <div role="status" className="text-sm text-th-fg-sub">
        {locating ? 'Konum alınıyor…' : geoNote ? <>{geoNote} <button type="button" onClick={locate} className="min-h-11 underline">Konumu tekrar dene</button></>
          : position && shown.length>0 && shown.every(s=>s.distance==null) && 'Mesafe bilgisi henüz alınamadı.'}
      </div>}
      {loading ? <p role="status">İndirimler yükleniyor...</p>
        : error ? <p role="alert">{error}</p> : !shown.length ? (
          <div className={panel+' text-center'}>
            <strong className="block">{DISCOUNT_EMPTY.title}</strong>
            <p className="text-sm text-th-fg-sub">{DISCOUNT_EMPTY.text}</p>
            <button className={btn} onClick={()=>{setType('all');setRange('all')}}>{DISCOUNT_EMPTY.reset}</button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {shown.map(s=>
              <article className="overflow-hidden rounded-2xl border border-th-border/20 bg-th-bg shadow-sm flex flex-col" key={s.id}>
                <Link className="flex-1" href={'/servis-ara/'+s.id}>
                  <div className="relative grid place-items-center bg-amber-100 text-amber-900 h-32">
                    {s.image ? <img className="absolute inset-0 size-full object-cover" src={s.image} alt="" loading="lazy"/> : <Tag size={34} aria-hidden/>}
                    <strong className="absolute left-2 top-2 rounded-lg bg-red-700 text-white px-2 py-1 text-xs">
                      {discountBadge(s.discountType,s.discountType==='percentage'?s.discountPercentage:s.discountAmount)} İNDİRİM
                    </strong>
                    <span className="absolute left-2 bottom-2 rounded-lg bg-black/75 text-white px-2 py-1 text-xs">★ {ratingLabel(s.rawRating,s.reviewCount)}</span>
                    {s.campaignCount>1 && <span className="absolute right-2 bottom-2 rounded-lg bg-[#FFC507] px-2 py-1 text-xs font-bold text-slate-900">{s.campaignCount} FIRSAT</span>}
                  </div>
                  <div className="px-3 pt-3">
                    <strong className="block truncate">{s.name}</strong>
                    {s.ornekIsletme && <span className="text-xs">Örnek İşletme</span>}
                    <p className="text-xs text-th-fg-sub break-words">{s.district}{s.distance!=null && ' · '+distanceText(s.distance,s.byRoad)}</p>
                  </div>
                </Link>
                <button type="button" className={btn+' m-2 text-sm'} aria-haspopup="dialog" onClick={()=>setOpen(s.id)}>Detaylar</button>
              </article>
            )}
          </div>
        )}
      {detail && <DiscountPanel key={detail.id} id={detail.id} name={detail.name} sample={detail.ornekIsletme}
        subtitle={detail.district+' · ★ '+ratingLabel(detail.rawRating,detail.reviewCount)}
        signedIn={signedIn} ctx={ctx} campaigns={businessCampaigns(detail,false)} close={close}/>}
    </section>
  )
}
