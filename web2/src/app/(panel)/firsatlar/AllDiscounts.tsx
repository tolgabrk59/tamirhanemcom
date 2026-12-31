'use client'
/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  IonApps, IonCheckmarkCircle, IonFunnelOutline, IonGiftOutline, IonHeartOutline, IonLocation, IonPricetagOutline, IonStar, IonTimeOutline, IonTrendingDown, MciCarWash, MciInformationOutline,
  MciTagOffOutline, type LucideIcon,
} from '@/components/icons/mobil'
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
const chipRow = 'flex gap-2 overflow-x-auto py-1 max-md:-mx-4 max-md:px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
// Phone chips of mobile AllDiscounts: a borderless pill (type) and a small outlined box (range) in coral, darkened until white
// text reads; the row keeps room for the 44px touch area around them.
const typeChip = ' max-lg:relative max-lg:!min-h-9 max-lg:!gap-1 max-lg:!rounded-full max-lg:!border-0 max-lg:!px-3 max-lg:!py-0 max-lg:!text-xs max-lg:!font-semibold max-lg:!shadow-none max-lg:before:absolute max-lg:before:inset-x-0 max-lg:before:-inset-y-1 max-lg:before:content-[""] '
const typeOn = typeChip + 'max-lg:!bg-[#D93A3A] max-lg:!text-white'
const typeOff = typeChip + 'max-lg:bg-white max-lg:text-th-fg-sub dark:max-lg:bg-th-fg/10'
const rangeChip = ' max-lg:relative max-lg:!min-h-7 max-lg:!rounded-lg max-lg:!border max-lg:!px-3 max-lg:!py-0 max-lg:!text-[11px] max-lg:!font-semibold max-lg:!shadow-none max-lg:before:absolute max-lg:before:inset-x-0 max-lg:before:-inset-y-2 max-lg:before:content-[""] '
const rangeOn = rangeChip + 'max-lg:!border-[#FF6B6B] max-lg:!bg-[#FFE5E5] max-lg:!text-[#C81E1E]'
const rangeOff = rangeChip + 'max-lg:!border-[#E3E3E3] max-lg:text-th-fg-sub dark:max-lg:!border-th-border/40'
// Icons of mobile AllDiscounts.tsx:150-169.
const TYPE_ICONS: Record<(typeof TYPE_CHIPS)[number]['id'], LucideIcon> = { all: IonApps, first_wash: IonGiftOutline, loyalty: IonHeartOutline, happy_hours: IonTimeOutline, vip_package: IonPricetagOutline }
const SORT_ICONS: Record<DiscountSort, LucideIcon> = { discount: IonTrendingDown, rating: IonStar, distance: IonLocation }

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
        <dl className={panel + ' grid flex-1 grid-cols-3 text-center !space-y-0 max-lg:!px-3 max-lg:!py-2 max-lg:!shadow-none max-lg:[&>div+div]:border-l max-lg:[&>div+div]:border-[#5A5A5A]/[0.12] dark:max-lg:[&>div+div]:border-th-border/20 lg:p-5 [&_dd]:text-base [&_dd]:leading-6 lg:[&_dd]:text-lg lg:[&_dd]:leading-7 [&_dt]:text-[10px] max-lg:[&_dt]:font-medium lg:[&_dt]:text-sm'}>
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
          className="grid lg:hidden w-12 shrink-0 place-items-center rounded-2xl border border-mobile-line bg-white text-[#5A5A5A] dark:border-th-border/30 dark:bg-th-bg dark:text-th-fg">
          <IonFunnelOutline size={20} aria-hidden/>
        </button>
      </div>
      <div className={chipRow}>
        {TYPE_CHIPS.map((c) => {
          const Icon = TYPE_ICONS[c.id]
          return (
            <button type="button" className={(type === c.id ? btn + typeOn : chipOff + typeOff) + ' shrink-0 gap-1.5 whitespace-nowrap'} key={c.id} aria-pressed={type === c.id} onClick={() => setType(c.id)}>
              <Icon size={16} aria-hidden/>{c.label}
            </button>
          )
        })}
      </div>
      <div className={chipRow + ' max-lg:!mt-0 max-lg:py-2'}>
        {DISCOUNT_RANGES.map((r) => (
          <button type="button" className={(range === r.id ? btn + rangeOn : chipOff + rangeOff) + ' shrink-0 whitespace-nowrap'} key={r.id} aria-pressed={range === r.id} onClick={() => setRange(r.id)}>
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
        <div className="space-y-2 p-6 pt-2.5 pb-[calc(2rem+env(safe-area-inset-bottom))]">
          <span aria-hidden className="mx-auto mb-5 block h-1 w-9 rounded-full bg-[#E0E0E0] dark:bg-th-fg/20" />
          <h2 className="!mb-4 text-[17px] font-bold">Sıralama</h2>
          {DISCOUNT_SORTS.map((s) => {
            const Icon = SORT_ICONS[s.id]
            return (
              <button type="button" key={s.id} aria-pressed={sort===s.id} onClick={()=>{ sortSheet.current?.close(); chooseSort(s.id) }}
                className={'flex min-h-16 w-full items-center gap-3 rounded-2xl border-[1.5px] px-3 text-left text-sm ' + (sort===s.id ? 'border-[#FF6B6B] bg-[#FFE5E5] font-bold text-[#C81E1E] dark:bg-red-500/15 dark:text-red-300' : 'border-transparent bg-[#F8F9FA] font-medium text-th-fg-sub dark:bg-th-fg/5')}>
                <span className={'grid size-9 shrink-0 place-items-center rounded-full ' + (sort===s.id ? 'bg-white dark:bg-th-fg/10' : 'bg-[#EEEEEE] dark:bg-th-fg/10')}><Icon size={18} aria-hidden/></span>
                <span className="flex-1">{s.label}</span>
                {sort===s.id && <IonCheckmarkCircle size={22} className="text-[#FF6B6B]" aria-hidden/>}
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
          <div className={panel+' text-center max-lg:!border-0 max-lg:!bg-transparent max-lg:py-12 max-lg:!shadow-none lg:p-5'}>
            <MciTagOffOutline size={64} className="mx-auto text-[#9CA3AF] lg:hidden" aria-hidden/>
            <strong className="block text-lg lg:text-base">{DISCOUNT_EMPTY.title}</strong>
            <p className="text-sm lg:text-base text-th-fg-sub">{DISCOUNT_EMPTY.text}</p>
            <button className={btn + ' max-lg:!rounded-full max-lg:!bg-[#FFE5E5] max-lg:!px-6 max-lg:!text-[13px] max-lg:!text-[#C81E1E] max-lg:!shadow-none'} onClick={()=>{setType('all');setRange('all')}}>{DISCOUNT_EMPTY.reset}</button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-2 gap-y-3 lg:gap-3 xl:grid-cols-3">
            {shown.map(s=>
              <article className="min-w-0 overflow-hidden rounded-2xl border-2 border-[#FF6B6B] bg-white shadow-[0_4px_12px_rgba(255,107,107,0.15)] dark:bg-th-bg lg:border lg:border-th-border/20 lg:bg-th-bg lg:shadow-sm flex flex-col" key={s.id}>
                <Link className="flex-1" href={'/servis-ara/'+s.id}>
                  <div className="relative grid place-items-center bg-[#FFEAEA] text-[#FF6B6B] dark:bg-red-500/10 lg:bg-amber-100 lg:text-amber-900 dark:lg:bg-amber-100 h-[100px] lg:h-32">
                    {s.image ? <img className="absolute inset-0 size-full object-cover" src={s.image} alt="" loading="lazy"/> : <MciCarWash className="size-7 lg:size-[34px]" aria-hidden/>}
                    <strong className="absolute left-2 top-2 rounded-lg bg-[#D93A3A] lg:bg-red-700 text-white px-2 py-1 text-xs font-extrabold leading-[14px] max-lg:flex max-lg:min-w-[45px] max-lg:flex-col max-lg:items-center lg:text-sm lg:font-bold">
                      {discountBadge(s.discountType,s.discountType==='percentage'?s.discountPercentage:s.discountAmount)}{' '}<span className="max-lg:text-[8px] max-lg:font-semibold max-lg:leading-[10px]">İNDİRİM</span>
                    </strong>
                    <span className="absolute left-2 bottom-2 inline-flex items-center gap-[3px] rounded-lg bg-black/60 lg:bg-black/75 text-white px-2 py-1 text-[10px] font-bold leading-[13px] lg:text-sm lg:font-normal"><IonStar className="size-2.5 text-[#FFD700] lg:size-3.5" aria-hidden/>{ratingLabel(s.rawRating,s.reviewCount)}</span>
                    {s.campaignCount>1 && <span className="absolute right-2 top-2 lg:top-auto lg:bottom-2 rounded-lg bg-[#4F5FD0] px-2 py-1 text-xs font-extrabold leading-[14px] text-white max-lg:flex max-lg:min-w-[45px] max-lg:flex-col max-lg:items-center lg:bg-[#FBC300] lg:text-sm lg:font-bold lg:text-mobile-text">{s.campaignCount}{' '}<span className="max-lg:text-[8px] max-lg:font-semibold max-lg:leading-[10px]">FIRSAT</span></span>}
                  </div>
                  <div className="px-3 pt-3">
                    <strong className="block truncate text-[13px] font-semibold lg:text-base lg:font-bold">{s.name}</strong>
                    {s.ornekIsletme && <span className="mb-0.5 inline-flex items-center gap-[3px] rounded-full border border-[#8A6A00]/35 bg-[#FFF8E1] px-[5px] py-0.5 text-[8.5px] font-semibold leading-tight text-[#8A6A00] lg:mb-0 lg:inline lg:border-0 lg:bg-transparent lg:p-0 lg:text-sm lg:font-normal lg:text-inherit"><MciInformationOutline size={9} className="lg:hidden" aria-hidden/>Örnek İşletme</span>}
                    <p className="text-[11px] lg:text-sm text-th-fg-sub break-words">{s.district}{s.distance!=null && ' · '+distanceText(s.distance,s.byRoad)}</p>
                  </div>
                </Link>
                <button type="button" className={btn+' m-2 text-xs max-lg:!bg-[#D93A3A] max-lg:!font-bold max-lg:!text-white max-lg:!shadow-none lg:text-base'} aria-haspopup="dialog" onClick={()=>setOpen(s.id)}>Detaylar</button>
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
