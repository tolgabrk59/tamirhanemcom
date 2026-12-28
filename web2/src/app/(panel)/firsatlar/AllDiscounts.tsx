'use client'
/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Check, Clock, Filter, Gift, Heart, LayoutGrid, MapPin, Star, Tag, TrendingDown, type LucideIcon } from '@/components/icons'
import { api, panel, mobileButton as btn, token } from '@/lib/mobil'
import { haversineKm, ratingLabel, type CampaignContext, type LatLng } from '@/lib/discovery'
import { distanceText } from '@/lib/homeRules'
import { useRoadDistances } from '@/lib/useRoadDistances'
import { validPoint } from '@/lib/roadDistance'
import DiscountPanel from '@/components/DiscountPanel'
import { Loader } from '@/components/shared/Loader'
import {
  DISCOUNT_EMPTY, DISCOUNT_RANGES, DISCOUNT_SORTS, TYPE_CHIPS, businessCampaigns, discountBadge,
  discountStats, filterDiscounted, mapDiscountedService, type DiscountSort, type DiscountedService,
} from '@/lib/campaignRules'

const chipOff = 'inline-flex items-center min-h-11 lg:min-h-12 px-4 py-2 rounded-xl border border-th-border/40 lg:px-5'
const chipRow = 'flex gap-2 overflow-x-auto py-1 [scrollbar-width:none]'
// Icons of mobile AllDiscounts.tsx:150-169.
const TYPE_ICONS: Record<(typeof TYPE_CHIPS)[number]['id'], LucideIcon> = { all: LayoutGrid, first_wash: Gift, loyalty: Heart, happy_hours: Clock, vip_package: Tag }
const SORT_ICONS: Record<DiscountSort, LucideIcon> = { discount: TrendingDown, rating: Star, distance: MapPin }

/** Mobile AllDiscounts.tsx: businesses with wash-home campaigns and the per-business sheet. */
// The page (firsatlar/indirimler) owns the title, the refresh button and `revision`. The wash-services read never
// waits for or checks the service flags: mobile has no flag here.
export default function AllDiscounts({ signedIn, ctx, revision, retry }: { signedIn: boolean; ctx: CampaignContext | null; revision: number; retry: () => void }) {
  const [services, setServices] = useState<DiscountedService[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [type, setType] = useState('all')
  const [range, setRange] = useState('all')
  const [sort, setSort] = useState<DiscountSort>('discount')
  const [position, setPosition] = useState<LatLng | null>(null)
  const [geoNote, setGeoNote] = useState('')
  const [open, setOpen] = useState<number | null>(null)
  const [locating,setLocating] = useState(false)
  const sortSheet = useRef<HTMLDialogElement>(null)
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

  function chooseSort(next: DiscountSort) {
    setSort(next)
    if (next==='distance' && !position) locate()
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
    <section id="tum-indirimler" aria-label="Tüm İndirimler" className="space-y-3">
      <div className="flex items-stretch gap-2">
        <dl className={panel + ' grid flex-1 grid-cols-3 text-center !space-y-0 lg:p-5'}>
          <div>
            <dd className="text-lg font-bold">{stats.services}</dd>
            <dt className="text-xs lg:text-sm text-th-fg-sub">Servis</dt>
          </div>
          <div>
            <dd className="text-lg font-bold">%{stats.maxDiscount}</dd>
            <dt className="text-xs lg:text-sm text-th-fg-sub">Max İndirim</dt>
          </div>
          <div>
            <dd className="text-lg font-bold">{stats.campaigns}</dd>
            <dt className="text-xs lg:text-sm text-th-fg-sub">Kampanya</dt>
          </div>
        </dl>
        <button type="button" aria-label="Sıralama" title="Sıralama" aria-haspopup="dialog" onClick={()=>sortSheet.current?.showModal()}
          className="grid w-12 shrink-0 place-items-center rounded-2xl border border-th-border/40 lg:hidden">
          <Filter size={20} aria-hidden/>
        </button>
      </div>
      <div className={chipRow}>
        {TYPE_CHIPS.map((c) => {
          const Icon = TYPE_ICONS[c.id]
          return (
            <button type="button" className={(type === c.id ? btn : chipOff) + ' shrink-0 gap-1.5 whitespace-nowrap'} key={c.id} aria-pressed={type === c.id} onClick={() => setType(c.id)}>
              <Icon size={16} aria-hidden/>{c.label}
            </button>
          )
        })}
      </div>
      <div className={chipRow}>
        {DISCOUNT_RANGES.map((r) => (
          <button type="button" className={(range === r.id ? btn : chipOff) + ' shrink-0 whitespace-nowrap'} key={r.id} aria-pressed={range === r.id} onClick={() => setRange(r.id)}>
            {r.label}
          </button>
        ))}
      </div>
      <label className="hidden items-center gap-2 text-sm lg:text-base lg:flex">
        Sıralama
        <select
          id="campaign-sort" name="sort"
          className="border border-th-border/40 rounded-xl bg-th-bg p-2 min-h-11 lg:min-h-12"
          value={sort}
          onChange={(e) => chooseSort(e.target.value as DiscountSort)}
        >
          {DISCOUNT_SORTS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <dialog ref={sortSheet} aria-label="Sıralama" onClick={e=>{ if (e.target===e.currentTarget) e.currentTarget.close() }}
        className="mx-auto !mb-0 !mt-auto w-full max-w-none rounded-t-3xl bg-th-bg p-0 text-th-fg backdrop:bg-black/50 md:!mb-auto md:max-w-md md:rounded-3xl">
        <div className="space-y-2 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <h2 className="text-lg font-bold">Sıralama</h2>
          {DISCOUNT_SORTS.map((s) => {
            const Icon = SORT_ICONS[s.id]
            return (
              <button type="button" key={s.id} aria-pressed={sort===s.id} onClick={()=>{ sortSheet.current?.close(); chooseSort(s.id) }}
                className={'flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left ' + (sort===s.id ? 'bg-mobile-brand/20 font-semibold' : '')}>
                <Icon size={18} aria-hidden/>
                <span className="flex-1">{s.label}</span>
                {sort===s.id && <Check size={18} aria-hidden/>}
              </button>
            )
          })}
        </div>
      </dialog>
      {sort==='distance' && <div role="status" className="text-sm lg:text-base text-th-fg-sub">
        {locating ? 'Konum alınıyor…' : geoNote ? <>{geoNote} <button type="button" onClick={locate} className="min-h-11 lg:min-h-12 underline">Konumu tekrar dene</button></>
          : position && shown.length>0 && shown.every(s=>s.distance==null) && 'Mesafe bilgisi henüz alınamadı.'}
      </div>}
      {loading ? <Loader label="İndirimler yükleniyor..." className="flex justify-center" />
        : error ? (
          <div className={panel+' text-center lg:p-5'} role="alert">
            <strong className="block">{DISCOUNT_EMPTY.errorTitle}</strong>
            <p className="text-sm lg:text-base text-th-fg-sub">{error}</p>
            <button type="button" className={btn} onClick={retry}>Tekrar dene</button>
          </div>
        ) : !shown.length ? (
          <div className={panel+' text-center lg:p-5'}>
            <strong className="block">{DISCOUNT_EMPTY.title}</strong>
            <p className="text-sm lg:text-base text-th-fg-sub">{DISCOUNT_EMPTY.text}</p>
            <button className={btn} onClick={()=>{setType('all');setRange('all')}}>{DISCOUNT_EMPTY.reset}</button>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {shown.map(s=>
              <article className="overflow-hidden rounded-2xl border border-th-border/20 bg-th-bg shadow-sm flex flex-col" key={s.id}>
                <Link className="flex-1" href={'/servis-ara/'+s.id}>
                  <div className="relative grid place-items-center bg-amber-100 text-amber-900 h-32">
                    {s.image ? <img className="absolute inset-0 size-full object-cover" src={s.image} alt="" loading="lazy"/> : <Tag size={34} aria-hidden/>}
                    <strong className="absolute left-2 top-2 rounded-lg bg-red-700 text-white px-2 py-1 text-xs lg:text-sm">
                      {discountBadge(s.discountType,s.discountType==='percentage'?s.discountPercentage:s.discountAmount)} İNDİRİM
                    </strong>
                    <span className="absolute left-2 bottom-2 rounded-lg bg-black/75 text-white px-2 py-1 text-xs lg:text-sm">★ {ratingLabel(s.rawRating,s.reviewCount)}</span>
                    {s.campaignCount>1 && <span className="absolute right-2 bottom-2 rounded-lg bg-[#FFC507] px-2 py-1 text-xs lg:text-sm font-bold text-slate-900">{s.campaignCount} FIRSAT</span>}
                  </div>
                  <div className="px-3 pt-3">
                    <strong className="block truncate">{s.name}</strong>
                    {s.ornekIsletme && <span className="text-xs lg:text-sm">Örnek İşletme</span>}
                    <p className="text-xs lg:text-sm text-th-fg-sub break-words">{s.district}{s.distance!=null && ' · '+distanceText(s.distance,s.byRoad)}</p>
                  </div>
                </Link>
                <button type="button" className={btn+' m-2 text-sm lg:text-base'} aria-haspopup="dialog" onClick={()=>setOpen(s.id)}>Detaylar</button>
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
