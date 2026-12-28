'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowLeft, Car, Check, ChevronLeft, Coffee, Heart, LocateFixed, MapPin, Navigation, ParkingCircle,
  RefreshCw, Search, Sofa, Star, Users, Wifi, X,
} from '@/components/icons'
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

const sorts = [['yakin','En yakın'],['puan','En yüksek puan'],['fiyat','En uygun']] as const
const icons: Record<string, typeof Wifi> = {
  'Wi-Fi':Wifi, 'Bekleme salonu':Sofa, 'Çay/kahve':Coffee, 'Otopark':ParkingCircle, WC:Users, Vale:Car,
}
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
      <Heart className="mx-auto text-rose-600" size={32}/>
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
  return <span className="relative grid size-20 shrink-0 place-items-center overflow-hidden rounded-2xl bg-[#FFF3CD]">
    {row.photo && !failed ? <Image unoptimized src={row.photo} alt="" fill className="object-cover" onError={()=>fail(true)}/> :
      <Car aria-hidden size={35} className="text-slate-700"/>}
    <span className="absolute bottom-1 left-1 flex items-center gap-1 rounded-lg bg-white/95 px-1.5 py-0.5 text-xs lg:text-sm font-bold text-slate-800">
      <Star aria-hidden size={12} className="fill-amber-400 text-amber-500"/>{row.rating > 0 ? rating(row.rating) : 'Yeni'}
    </span>
  </span>
}

export function FavoritePanel({ userId, dismiss }: { userId: number; dismiss?: (url?: string)=>void }) {
  const router = useRouter()
  const goBack = useGoBack()
  const [jwt] = useState(token)
  const mode = useStoredServiceType(userId)
  const wash = mode === 'car_wash'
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
  const title = dismiss ? (wash ? 'Favori Yıkamalarım' : 'Favori Servislerim') : (wash ? 'Favori Oto Yıkama Servisleri' : 'Favori Servisler')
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
    <div className={'flex items-center gap-2 ' + (dismiss ? 'bg-[#FFC507] px-3 pb-3 pt-[max(.75rem,env(safe-area-inset-top))] text-slate-900' : 'pb-4 lg:gap-3')}>
      <button aria-label="Geri" className={'grid size-11 shrink-0 place-items-center rounded-full hover:bg-black/5 ' + (dismiss ? '' : 'invisible lg:visible')}
        onClick={()=>dismiss ? dismiss() : goBack()}>{dismiss ? <ArrowLeft size={21}/> : <ChevronLeft size={20} aria-hidden/>}</button>
      <div className="min-w-0 flex-1">
        <Heading id="favorite-title" className={'text-lg font-extrabold tracking-tight sm:text-xl' + (dismiss ? '' : ' lg:font-display lg:text-3xl')}>{title}</Heading>
        <p className={'text-xs ' + (dismiss ? 'lg:text-sm' : 'lg:text-base lg:text-th-fg-sub')}>{loading || mode === undefined ? <Loader size="small" label="Yükleniyor..." /> : dismiss ? items.length+(wash?' oto yıkama':' servis') :
          wash ? 'Beğendiğiniz oto yıkama servisleri' : 'Beğendiğiniz servisler'}</p>
      </div>
      <button className="grid size-11 place-items-center rounded-full hover:bg-black/5" disabled={busy || loading} aria-label="Favorileri yenile" onClick={reload}>
        <RefreshCw size={18} className={loading?'motion-safe:animate-spin':''}/>
      </button>
    </div>
    <div className={'space-y-4 ' + (dismiss ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 pb-8' : '')}>
      {message && <p role="status" className="rounded-xl bg-th-overlay/5 p-3 text-sm lg:text-base">{message}</p>}
      {loading || mode === undefined ? <Loader label="Favoriler yükleniyor..." className="flex justify-center py-12" /> :
        failed ? <div className="space-y-4 py-12 text-center" role="alert">
          <p>Favoriler yüklenemedi.</p><button className={mobileButton + ' lg:min-h-12 lg:px-5 lg:text-base'} onClick={reload}>Tekrar Dene</button>
        </div> : !total ? <div className="space-y-4 rounded-2xl border border-dashed border-th-border/30 px-4 py-12 text-center">
          <Heart className="mx-auto fill-mobile-brand text-th-fg icon-accent" size={36}/>
          <h3 className="font-bold">{wash ? 'Henüz Favori Oto Yıkama Servisiniz Yok' : 'Henüz Favori Servisiniz Yok'}</h3>
          <p className="text-sm lg:text-base">Beğendiğiniz servisleri kalp ikonuna dokunarak favorilerinize ekleyebilir, buradan kolayca erişebilirsiniz.</p>
          <button className={mobileButton + ' lg:min-h-12 lg:px-5 lg:text-base'} onClick={()=>go(searchHref(mode))}>Servisleri Keşfet</button>
        </div> : <>
          <div className="relative flex items-center rounded-xl border border-th-border/20 bg-white dark:bg-th-bg">
            <Search size={18} className="absolute left-3 text-th-fg-sub"/>
            <input type="search" value={query} onChange={e=>search(e.target.value)} aria-label="Favorilerde ara"
              placeholder={wash ? 'Favori oto yıkama servislerinizde arayın...' : 'Favori servislerinizde arayın...'}
              className="h-12 w-full rounded-xl bg-transparent px-10 text-sm lg:text-base focus:ring-2 focus:ring-amber-400 [&::-webkit-search-cancel-button]:hidden"/>
            {query && <button aria-label="Aramayı temizle" className="absolute right-0 grid size-11 place-items-center" onClick={()=>search('')}><X size={16}/></button>}
          </div>
          <dl className="grid grid-cols-3 divide-x divide-amber-300/50 rounded-2xl bg-[#FFF3CD] py-3 text-center text-slate-800">
            {[[wash?'favori yıkama':'favori servis',total],['ortalama puan',average === null?'—':rating(average)],['en yakını',nearest?distance(nearest):'—']].map(([name,value])=>
              <div key={name} className="flex flex-col-reverse"><dt className="text-[11px]">{name}</dt><dd className="font-bold">{value}</dd></div>)}
          </dl>
          {permission !== 'ready' && permission !== 'checking' && <button className="flex min-h-11 lg:min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-th-overlay/5 p-2 text-xs lg:text-sm font-semibold text-th-fg"
            disabled={permission==='waiting'} onClick={()=>void locate(true)}><LocateFixed size={16}/>
            {permission==='waiting'?'Konum alınıyor…':permission==='failed'?'Konum alınamadı. Tekrar dene':'Mesafeleri görmek için konumu aç'}</button>}
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Sıralama">
            {sorts.map(([key,label])=><button key={key} aria-pressed={sort===key} onClick={()=>order(key)}
              className={'flex min-h-11 lg:min-h-12 items-center gap-1 rounded-full border px-3 text-xs lg:text-sm font-semibold '+(sort===key?'border-amber-400 bg-[#FFC507] text-slate-900':'border-th-border/20')}>
              {sort===key && <Check size={14}/>}{label}</button>)}
          </div>
          {!items.length && <div className="py-8 text-center"><h3 className="font-bold">Arama Sonucu Bulunamadı</h3>
            <button className="min-h-11 lg:min-h-12 underline" onClick={()=>search('')}>Aramayı Temizle</button></div>}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{items.map(row=>{
            const address = row.neighborhood || row.location || row.address || [row.district,row.city].filter(Boolean).join(', ')
            const route = row.point && 'https://www.google.com/maps/dir/?api=1&destination='+row.point.latitude+','+row.point.longitude+'&travelmode=driving'
            return <article key={row.id} className="rounded-[18px] border border-[#F1E6C2] bg-white p-3 dark:border-th-border/30 dark:bg-th-bg">
              <div className="flex items-start gap-1">
                <button type="button" aria-label={row.serviceName+' detayları'} onClick={()=>go('/servis-ara/'+row.serviceId)}
                  className="flex min-w-0 flex-1 items-start gap-3 rounded-xl text-left">
                  <Cover row={row}/>
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="block truncate font-bold">{row.serviceName}</span>
                    {row.sample && <span className="inline-block rounded-md bg-amber-50 px-2 text-xs lg:text-sm font-bold text-amber-800">Örnek İşletme</span>}
                    {address && <span className="flex items-center gap-1 text-xs lg:text-sm text-th-fg-sub"><MapPin size={13} className="shrink-0"/><span className="truncate">{address}</span></span>}
                    {row.category && <span className="block truncate text-xs lg:text-sm">{row.category}</span>}
                    <span className="flex flex-wrap items-center gap-2 text-xs lg:text-sm text-th-fg-sub">
                      {row.distance != null && <span>{distance(row)}</span>}
                      {row.reviewCount>0 && <span>{row.reviewCount} yorum</span>}
                      {row.amenities.map(name=>{const Icon=icons[name];return <span key={name} title={name}><Icon aria-label={name} size={15}/></span>})}
                    </span>
                  </span>
                </button>
                <button className="grid size-11 shrink-0 place-items-center rounded-full text-rose-600 disabled:opacity-40"
                  aria-label={row.serviceName+' favorilerden çıkar'} disabled={busy} onClick={()=>ask(row)}><Heart fill="currentColor" size={18}/></button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-th-border/10 pt-2">
                <p className="mr-auto text-xs lg:text-sm text-th-fg-sub">{row.startingPrice === null ? 'Fiyat serviste belirlenir' :
                  <><strong className="text-base text-emerald-700 dark:text-emerald-400">{formatMoney(row.startingPrice)}</strong><span>{"'den başlayan"}</span></>}</p>
                {route ? <a href={route} target="_blank" rel="noreferrer" aria-label="Yol tarifi al" className="grid size-11 place-items-center rounded-xl bg-th-overlay/5 text-th-fg"><Navigation size={18}/></a>
                  : <button disabled aria-label="Yol tarifi al" className="grid size-11 place-items-center opacity-30"><Navigation size={18}/></button>}
                <button aria-label={row.serviceName+' için randevu al'} className={mobileButton+' text-sm lg:text-base lg:min-h-12 lg:px-5'} onClick={()=>go(favoriteBookingLink(row))}>Randevu Al</button>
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
      <Heart size={17}/>Favorilerim
    </button>
    {open && createPortal(<HomeFavorites close={close} userId={userId}/>,portalRoot())}
  </>
}
