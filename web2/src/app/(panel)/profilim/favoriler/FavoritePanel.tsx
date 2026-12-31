'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  MciAlertCircleOutline, MciArrowLeft, MciCalendarCheck, MciCarKey, MciCarWash, MciChevronRight, MciCloseCircle, MciCoffee, MciCompassOutline, MciCrosshairsGps,
  MciHeart, MciHeartPlusOutline, MciHumanMaleFemale, MciMagnify, MciMagnifyClose, MciMapMarkerOutline, MciMapMarkerRadius, MciMessageTextOutline,
  MciNavigationVariant, MciParking, MciRefresh, MciSofaSingle, MciStar, MciStarFourPoints, MciTagHeart, MciWifi,
} from '@/components/icons/mobil'
import { PHONE_BACK, PHONE_BAR, PHONE_BLEED, PHONE_H1, PHONE_SUB, PHONE_TITLE, PHONE_TITLE_BLOCK, phonePullTop } from '@/components/panel/phoneBar'
import { cn } from '@/lib/utils'
import { useStoredServiceType } from '@/components/ServiceMode'
import { portalRoot } from '@/lib/portalRoot'
import { useHomePanel } from '@/components/layout/useHomePanel'
import { useGoBack } from '@/components/panel/useGoBack'
import styles from '@/components/layout/NotificationPanel.module.css'
import { favoriteBookingLink, favoritesForMode, favoriteView, type Favorite, type FavoriteSort } from '@/lib/favoriteRules'
import { useFavoriteDistance } from '@/lib/useFavoriteDistance'
import { api, mobileButton, token } from '@/lib/mobil'
import { formatDistance, formatMoney } from '@/lib/homeRules'
import { searchHref } from '@/lib/serviceSelection'
import { Loader } from '@/components/shared/Loader'

const sorts = [['yakin','En yakın',MciMapMarkerRadius],['puan','En yüksek puan',MciStar],['fiyat','En uygun',MciTagHeart]] as const
const icons: Record<string, typeof MciWifi> = {
  'Wi-Fi':MciWifi, 'Bekleme salonu':MciSofaSingle, 'Çay/kahve':MciCoffee, 'Otopark':MciParking, WC:MciHumanMaleFemale, Vale:MciCarKey,
}
const pill = 'inline-flex items-center gap-[3px] max-lg:h-[22px] max-lg:rounded-full max-lg:px-[7px] max-lg:font-bold max-lg:text-th-fg dark:max-lg:bg-th-overlay/10'
const rating = (n: number) => n.toFixed(1).replace('.',',')
const distance = (row: {distance: number | null; approximate: boolean}) =>
  row.distance === null ? '—' : (row.approximate ? '≈ ' : '') + formatDistance(row.distance)

function ConfirmRemove({ row, cancel, confirm }: { row: Favorite; cancel:()=>void; confirm:()=>void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} aria-labelledby="remove-favorite-title" className="m-auto w-[90vw] max-w-sm rounded-3xl bg-th-bg text-th-fg backdrop:bg-black/50"
    onCancel={e => { e.preventDefault(); e.stopPropagation(); cancel() }} onClick={e => { if (e.target === e.currentTarget) cancel() }}>
    <div className="space-y-4 p-6 text-center">
      <MciHeart className="mx-auto text-rose-600" size={32}/>
      <h2 id="remove-favorite-title" className="text-lg font-bold">Favorilerden Çıkar</h2>
      <p className="break-words font-semibold">{row.serviceName}</p>
      <p className="text-sm lg:text-base">Servis favori listenizden kaldırılır. İsterseniz servis sayfasından yeniden ekleyebilirsiniz.</p>
      <div className="grid grid-cols-2 gap-3">
        <button autoFocus className="min-h-11 lg:min-h-12 rounded-xl border border-th-border/30" onClick={cancel}>Vazgeç</button>
        <button className="min-h-11 lg:min-h-12 rounded-xl bg-rose-600 font-bold text-white" onClick={confirm}>Çıkar</button>
      </div>
    </div>
  </dialog>
}

function Cover({ row }: { row: Favorite }) {
  const [failed, fail] = useState(false)
  return <span className="relative grid size-[78px] shrink-0 place-items-center overflow-hidden rounded-[14px] bg-[#FFF3CD] max-lg:bg-gradient-to-b max-lg:from-[#FFE27A] max-lg:to-[#FBC300] lg:size-20 lg:rounded-2xl">
    {row.photo && !failed ? <Image unoptimized src={row.photo} alt="" fill className="object-cover" onError={()=>fail(true)}/> :
      <MciCarWash aria-hidden className="size-[30px] text-[#5A5A5A]/40 lg:size-[35px] lg:text-slate-700"/>}
    <span className="absolute bottom-1 left-1 flex items-center gap-1 rounded-lg bg-white/95 px-1.5 py-0.5 text-xs font-bold text-slate-800 max-lg:inset-x-0 max-lg:bottom-0 max-lg:rounded-none max-lg:bg-transparent max-lg:bg-gradient-to-t max-lg:from-black/80 max-lg:to-transparent max-lg:pb-1 max-lg:pt-3 max-lg:text-[11.5px] max-lg:font-extrabold max-lg:text-white lg:text-sm">
      {row.rating > 0 ? <MciStar aria-hidden size={12} className="text-[#FBC300]"/> : <MciStarFourPoints aria-hidden size={12} className="text-[#FBC300]"/>}{row.rating > 0 ? rating(row.rating) : 'Yeni'}
    </span>
  </span>
}

export function FavoritePanel({ userId, dismiss }: { userId: number; dismiss?: (url?: string)=>void }) {
  const router = useRouter()
  const goBack = useGoBack()
  const [jwt] = useState(token)
  const mode = useStoredServiceType(userId)
  // Wording only (the list is filtered by favoritesForMode): the app says "yıkama" with no type chosen too ('all' is
  // what nothing stored reads as); a chosen other type keeps "servis".
  const wash = mode === 'car_wash' || mode === 'all'
  const [rows, setRows] = useState<Favorite[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, fail] = useState(false)
  const [revision, refresh] = useState(0)
  const [query, search] = useState('')
  const [sort, order] = useState<FavoriteSort>('yakin')
  const [pending, ask] = useState<Favorite | null>(null)
  const [busy, lock] = useState(false)
  const [message, notify] = useState('')
  const saving = useRef(false)
  const active = useRef(false)
  const visible = useMemo(() => favoritesForMode(rows, mode), [rows, mode])
  const { origin, roads, permission, locate } = useFavoriteDistance(visible,jwt)
  const {items,nearest,average,total} = useMemo(() => favoriteView(visible,query,sort,origin,roads),[visible,query,sort,origin,roads])
  // The app's Favorites header, on the page as in the window: the title and the number of rows under it.
  const title = wash ? 'Favori Yıkamalarım' : 'Favori Servislerim'
  const Heading = dismiss ? 'h2' : 'h1'
  const go = (url:string) => { if (dismiss) dismiss(url); else router.push(url) }
  const reload = () => { notify(''); refresh(n=>n+1) }
  useEffect(() => {
    active.current = true
    return () => { active.current=false }
  }, [])
  useEffect(() => {
    ask(null)
    search('')
    order('yakin')
  }, [mode])
  useEffect(() => {
    if (!jwt || jwt !== token()) return
    const controller = new AbortController()
    const current = () => !controller.signal.aborted && jwt === token()
    setLoading(true)
    fail(false)
    api('/api/user/favorites','GET',undefined,jwt,controller.signal).then(result=>{
      if (!Array.isArray(result.data)) throw Error()
      if (current()) setRows(result.data)
    }).catch(()=>{ if (current()) fail(true) }).finally(()=>{ if (current()) setLoading(false) })
    return () => controller.abort()
  }, [jwt,revision])

  async function remove() {
    if (!pending || jwt !== token() || saving.current ||
        !visible.some(f => f.id === pending.id && f.serviceId === pending.serviceId)) return
    const row = pending
    saving.current=true
    ask(null)
    lock(true)
    notify('')
    try {
      const result = await api('/api/user/favorites?id='+row.id+'&serviceId='+row.serviceId,'DELETE',undefined,jwt)
      if (!result.success || result.id !== row.id) throw Error()
      if (jwt !== token()) return
      window.dispatchEvent(new Event('th-favorites'))
      if (active.current) {
        setRows(old=>old.filter(f=>f.id!==row.id))
        notify(row.serviceName+' favorilerden çıkarıldı.')
      }
    } catch {
      if (active.current && jwt === token()) notify('Servis favorilerden çıkarılamadı. Listeyi yenileyin.')
    } finally {
      saving.current=false
      if (active.current) lock(false)
    }
  }
  return <div className={dismiss ? 'flex h-full min-h-0 flex-col' : undefined}>
    {/* The page's row is the app's yellow bar below lg (the box above it: PanelPage "py-6"); the window keeps its own. */}
    <div data-panel-title={dismiss ? undefined : ''} className={dismiss ? 'flex items-center gap-2 bg-[#FBC300] px-3 pb-3 pt-[max(.75rem,env(safe-area-inset-top))] text-mobile-text'
      : cn('flex items-center gap-2 lg:gap-3 lg:pb-4 max-lg:mb-4', PHONE_BAR, PHONE_BLEED, phonePullTop(['py-6']))}>
      {!dismiss && <button aria-label="Geri" className={PHONE_BACK} onClick={goBack}><MciArrowLeft size={24} aria-hidden/></button>}
      <button aria-label="Geri" className={'size-11 shrink-0 place-items-center rounded-full hover:bg-black/5 ' + (dismiss ? 'grid' : 'hidden lg:grid')}
        onClick={()=>dismiss ? dismiss() : goBack()}><MciArrowLeft size={dismiss ? 24 : 20} aria-hidden/></button>
      <div className={cn('min-w-0 flex-1', !dismiss && PHONE_TITLE_BLOCK)}>
        {/* Phone: one line as in the app, centred on the screen. 18px (15px under 380) leaves the right end of the title
            column to Yenile: the title is about 176px of the 270px column at 390, 145px of 240px at 360, where the
            32px disc then stands 15px from it (16px and a 36px disc left 7px: the two read as one). */}
        <Heading id="favorite-title" className={dismiss ? 'text-lg font-extrabold tracking-tight sm:text-xl' : cn('tracking-tight lg:font-display lg:text-3xl lg:font-extrabold', PHONE_H1, PHONE_TITLE, 'max-lg:whitespace-nowrap max-lg:!text-lg max-[379px]:!text-[15px]')}>{title}</Heading>
        <p className={dismiss ? 'text-xs lg:text-sm' : cn('text-sm lg:text-base lg:text-th-fg-sub', PHONE_SUB, PHONE_TITLE)}>{loading || mode === undefined ? <Loader size="small" label="Yükleniyor..." /> : items.length+(wash?' oto yıkama':' servis')}</p>
      </div>
      {/* Phone: in the title row, at the right end of the title column (the bell keeps the bar's last 44px); a 36px disc
          (32px under 380, so it stands clear of the title) with a 44px touch. */}
      <button className={'grid size-11 place-items-center rounded-full hover:bg-black/5' + (dismiss ? '' : ' max-lg:relative max-lg:col-start-2 max-lg:row-start-1 max-lg:size-9 max-[379px]:size-8 max-lg:self-center max-lg:justify-self-end max-lg:border max-lg:border-white/30 max-lg:bg-white/25 max-lg:text-[#5A5A5A] max-lg:before:absolute max-lg:before:-inset-1 max-[379px]:before:-inset-1.5 max-lg:before:content-[""]')} disabled={busy || loading} aria-label="Favorileri yenile" onClick={reload}>
        <MciRefresh size={22} className={loading?'motion-safe:animate-spin':''}/>
      </button>
    </div>
    <div className={'space-y-4 ' + (dismiss ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 pb-8' : '')}>
      {message && <p role="status" className="rounded-xl bg-th-overlay/5 p-3 text-sm lg:text-base">{message}</p>}
      {loading || mode === undefined ? <Loader label="Favoriler yükleniyor..." className="flex justify-center py-12" /> :
        failed ? <div className="space-y-4 py-12 text-center" role="alert">
          <MciAlertCircleOutline aria-hidden size={64} className="mx-auto text-red-500 lg:hidden"/>
          <p>Favoriler yüklenemedi.</p><button className={mobileButton + ' lg:min-h-12 lg:px-5 lg:text-base'} onClick={reload}><MciRefresh aria-hidden size={16} className="mr-2"/>Tekrar Dene</button>
        </div> : !total ? <div className="space-y-4 rounded-2xl border border-dashed border-th-border/30 px-4 py-12 text-center max-lg:border-0 max-lg:px-8 max-lg:py-16">
          <MciHeartPlusOutline aria-hidden className="mx-auto size-12 text-[#FBC300] lg:size-9 lg:text-th-fg"/>
          <h3 className="text-xl font-bold lg:text-base">{wash ? 'Henüz Favori Oto Yıkama Servisiniz Yok' : 'Henüz Favori Servisiniz Yok'}</h3>
          <p className="text-sm text-th-fg-sub lg:text-base lg:text-inherit">Beğendiğiniz servisleri kalp ikonuna dokunarak favorilerinize ekleyebilir, buradan kolayca erişebilirsiniz.</p>
          <button className={mobileButton + ' lg:min-h-12 lg:px-5 lg:text-base'} onClick={()=>go(searchHref(mode))}><MciCompassOutline aria-hidden size={18} className="mr-2"/>Servisleri Keşfet</button>
        </div> : <>
          <div className="relative flex items-center rounded-[14px] border border-[#EDE7D3] bg-white dark:border-th-border/20 dark:bg-th-bg lg:rounded-xl lg:border-th-border/20">
            <span aria-hidden className="absolute left-1.5 grid size-[34px] place-items-center rounded-[10px] text-[#FBC300] max-lg:bg-[#FFF3CD] dark:max-lg:bg-brand-500/10 lg:left-1 lg:text-th-fg-sub"><MciMagnify className="size-5 lg:size-[18px]"/></span>
            <input type="search" value={query} onChange={e=>search(e.target.value)} aria-label="Favorilerde ara"
              placeholder={wash ? 'Favori oto yıkama servislerinizde arayın...' : 'Favori servislerinizde arayın...'}
              // Phone: the placeholder is 13px and tight, and the right padding is the clear button's only while there is
              // one, so the longest placeholder is read whole at 360 as in the app.
              className={'h-12 w-full rounded-xl bg-transparent pl-12 text-sm lg:px-10 lg:text-base focus:ring-2 focus:ring-amber-400 max-lg:placeholder:text-[13px] max-lg:placeholder:tracking-tight [&::-webkit-search-cancel-button]:hidden ' + (query ? 'pr-11' : 'pr-11 max-lg:pr-3')}/>
            {query && <button aria-label="Aramayı temizle" className="absolute right-0 grid size-11 place-items-center" onClick={()=>search('')}><MciCloseCircle className="size-5 text-th-fg-sub lg:size-4"/></button>}
          </div>
          <div className="flex items-center rounded-2xl bg-[#FFF3CD] max-lg:border max-lg:border-[#FBC300]/35 max-lg:bg-gradient-to-br max-lg:from-[#FFF8DC] max-lg:to-[#FFEDB0]">
          {/* The app's heart box: white on a flat deep pink (one colour, no gradient). */}
          <span aria-hidden className="ml-3 grid size-9 shrink-0 place-items-center rounded-[10px] bg-[#F43F5E] text-white lg:hidden"><MciHeart size={20}/></span>
          <dl className="grid flex-1 grid-cols-3 divide-x divide-amber-300/50 py-2.5 text-center text-slate-800 lg:py-3">
            {[[wash?'favori yıkama':'favori servis',total],['ortalama puan',average === null?'—':rating(average)],['en yakını',nearest?distance(nearest):'—']].map(([name,value],index)=>
              <div key={name} className="flex flex-col-reverse px-1"><dt className="text-[10px] font-semibold lg:text-[11px] lg:font-normal">{name}</dt><dd className="flex items-center justify-center gap-1 font-bold max-lg:text-[15px] max-lg:font-extrabold">{index === 1 && average !== null && <MciStar aria-hidden size={13} className="text-[#E08A00] lg:hidden"/>}{value}</dd></div>)}
          </dl>
          </div>
          {permission !== 'ready' && permission !== 'checking' && <button className="flex min-h-11 lg:min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-th-overlay/5 p-2 text-xs font-semibold text-th-fg max-lg:justify-start max-lg:border max-lg:border-[#FBC300]/40 max-lg:bg-mobile-icon max-lg:px-3 max-lg:text-[13px] dark:max-lg:bg-brand-500/10 lg:text-sm"
            disabled={permission==='waiting'} onClick={()=>void locate(true)}><MciCrosshairsGps aria-hidden size={16} className="shrink-0 text-[#B78900] lg:text-th-fg"/>
            {permission==='waiting'?'Konum alınıyor…':permission==='failed'?'Konum alınamadı. Tekrar dene':'Mesafeleri görmek için konumu aç'}<MciChevronRight aria-hidden size={18} className="ml-auto text-[#B78900] lg:hidden"/></button>}
          {/* Phone: one row that scrolls sideways, as the app's; a narrow screen no longer drops the last chip to a second row.
              Under 380 the chips are 4px narrower each and 2px closer: the three take about 319px of the 328px row at 360,
              as in the app, where 12px sides and 6px gaps (335px) cut "En uygun" at the right edge. */}
          <div className="flex flex-wrap gap-1.5 max-[379px]:gap-1 max-lg:flex-nowrap max-lg:overflow-x-auto max-lg:[scrollbar-width:none]" role="group" aria-label="Sıralama">
            {sorts.map(([key,label,Icon])=><button key={key} aria-pressed={sort===key} onClick={()=>order(key)}
              className={'flex min-h-11 lg:min-h-12 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-3 max-[379px]:px-2.5 text-[11.5px] lg:text-sm font-semibold '+(sort===key?'border-amber-400 bg-[#FBC300] text-mobile-text max-lg:border-transparent max-lg:bg-gradient-to-br max-lg:from-[#FFD32E] max-lg:to-[#FBC300] max-lg:font-bold':'border-th-border/20 max-lg:bg-white dark:max-lg:bg-th-bg')}>
              <Icon aria-hidden size={13} className={'shrink-0 '+(sort===key?'':'text-th-fg-muted lg:hidden')}/>{label}</button>)}
          </div>
          {!items.length && <div className="py-8 text-center"><MciMagnifyClose aria-hidden size={64} className="mx-auto mb-3 text-th-fg-muted lg:hidden"/><h3 className="font-bold">Arama Sonucu Bulunamadı</h3>
            <button className="min-h-11 lg:min-h-12 underline" onClick={()=>search('')}>Aramayı Temizle</button></div>}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{items.map(row=>{
            const address = row.neighborhood || row.location || row.address || [row.district,row.city].filter(Boolean).join(', ')
            const route = row.point && 'https://www.google.com/maps/dir/?api=1&destination='+row.point.latitude+','+row.point.longitude+'&travelmode=driving'
            return <article key={row.id} className="rounded-[18px] border border-[#F1E6C2] bg-white p-2.5 lg:p-3 dark:border-th-border/30 dark:bg-th-bg">
              <div className="flex items-start gap-1">
                <button type="button" aria-label={row.serviceName+' detayları'} onClick={()=>go('/servis-ara/'+row.serviceId)}
                  className="flex min-w-0 flex-1 items-start gap-3 rounded-xl text-left">
                  <Cover row={row}/>
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="block truncate font-bold max-lg:text-[15px] max-lg:font-extrabold">{row.serviceName}</span>
                    {row.sample && <span className="inline-block rounded-md bg-amber-50 px-2 text-xs lg:text-sm font-bold text-amber-800">Örnek İşletme</span>}
                    {address && <span className="flex items-center gap-1 text-xs lg:text-sm text-th-fg-sub"><MciMapMarkerOutline aria-hidden size={12} className="shrink-0"/><span className="truncate">{address}</span></span>}
                    {row.category && <span className="block truncate text-xs lg:text-sm">{row.category}</span>}
                    <span className="flex flex-wrap items-center gap-[5px] text-[11px] text-th-fg-sub lg:gap-2 lg:text-sm">
                      {row.distance != null && <span className={pill+' max-lg:bg-[#FFF6D6]'}><MciNavigationVariant aria-hidden size={11} className="text-[#B78900] lg:hidden"/>{distance(row)}</span>}
                      {row.reviewCount>0 && <span className={pill+' max-lg:bg-[#F7F7F8]'}><MciMessageTextOutline aria-hidden size={11} className="lg:hidden"/>{row.reviewCount} yorum</span>}
                      {row.amenities.map(name=>{const Icon=icons[name];return <span key={name} title={name} className="grid place-items-center max-lg:size-[22px] max-lg:rounded-full max-lg:bg-[#FFF6D6] max-lg:text-[#8A6700] dark:max-lg:bg-brand-500/10 dark:max-lg:text-brand-500"><Icon aria-label={name} className="size-3 lg:size-[15px]"/></span>})}
                    </span>
                  </span>
                </button>
                <button className="grid size-11 shrink-0 place-items-center rounded-full text-rose-600 disabled:opacity-40"
                  aria-label={row.serviceName+' favorilerden çıkar'} disabled={busy} onClick={()=>ask(row)}><span className="grid size-7 place-items-center rounded-full max-lg:size-9 max-lg:bg-[#FFF1F3] dark:max-lg:bg-rose-500/15"><MciHeart className="size-4 max-lg:size-5 lg:size-[18px]"/></span></button>
              </div>
              {/* Phone: price, Yol and Randevu Al on one line as in the app. The price and its "'den başlayan" keep one
                  line (15px and 10.5px, a tighter gap and button); only the text without a price may break. */}
              <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-[#F5F0E0] pt-2 dark:border-th-border/10 max-lg:flex-nowrap max-lg:gap-1.5 lg:mt-3 lg:border-th-border/10">
                <p className="mr-auto min-w-0 text-xs lg:text-sm text-th-fg-sub">{row.startingPrice === null ? 'Fiyat serviste belirlenir' :
                  <span className="max-lg:whitespace-nowrap"><strong className="whitespace-nowrap text-base max-lg:text-[15px] max-lg:font-extrabold text-emerald-700 dark:text-emerald-400">{formatMoney(row.startingPrice)}</strong><span className="max-lg:text-[10.5px]">{"'den başlayan"}</span></span>}</p>
                {route ? <a href={route} target="_blank" rel="noreferrer" aria-label="Yol tarifi al" className="grid size-11 shrink-0 place-items-center rounded-xl bg-th-overlay/5 text-th-fg max-lg:border max-lg:border-[#FBC300]/45 max-lg:bg-[#FFF8E1] dark:max-lg:bg-brand-500/10"><MciNavigationVariant className="size-4 lg:size-[18px]"/></a>
                  : <button disabled aria-label="Yol tarifi al" className="grid size-11 shrink-0 place-items-center opacity-30"><MciNavigationVariant size={18}/></button>}
                <button aria-label={row.serviceName+' için randevu al'} className={mobileButton+' shrink-0 whitespace-nowrap text-sm max-lg:bg-gradient-to-br max-lg:from-[#FFD32E] max-lg:to-[#FBC300] max-lg:px-2.5 max-lg:text-[13px] max-lg:font-extrabold lg:text-base lg:min-h-12 lg:px-5'} onClick={()=>go(favoriteBookingLink(row))}><MciCalendarCheck aria-hidden size={14} className="mr-1 lg:hidden"/>Randevu Al</button>
              </div>
            </article>
          })}</div>
        </>}
      {dismiss && <Link className="block py-2 text-center text-sm lg:text-base underline" href="/profilim/favoriler" onClick={e=>{e.preventDefault();go('/profilim/favoriler')}}>Favoriler sayfasını aç</Link>}
    </div>
    {pending && <ConfirmRemove row={pending} cancel={()=>ask(null)} confirm={()=>void remove()}/>}
  </div>
}

function HomeFavorites({ userId, close }: { userId:number; close:()=>void }) {
  const {ref, leaving, dismiss} = useHomePanel(close)
  return <dialog ref={ref} data-favorites-panel data-leaving={leaving} aria-labelledby="favorite-title"
    className={styles.panel+' m-auto overflow-hidden bg-[#FAFBFC] text-th-fg dark:bg-th-bg backdrop:bg-black/50 lg:p-5'}
    onCancel={e=>{e.preventDefault();dismiss()}} onClick={e=>{if(e.target===e.currentTarget)dismiss()}}>
    <div className="h-full" inert={leaving}><FavoritePanel userId={userId} dismiss={dismiss}/></div>
  </dialog>
}

export function FavoritesTrigger({userId}: {userId:number}) {
  const [open, show] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const close = useCallback(()=>{
    show(false)
    requestAnimationFrame(()=>trigger.current?.focus({preventScroll:true}))
  },[])
  return <>
    <button ref={trigger} data-tour="favourite" className={mobileButton+' gap-2 lg:min-h-12 lg:px-5 lg:text-base'} aria-haspopup="dialog" aria-expanded={open} onClick={()=>show(true)}>
      <MciHeart size={17}/>Favorilerim
    </button>
    {open && createPortal(<HomeFavorites close={close} userId={userId}/>,portalRoot())}
  </>
}
