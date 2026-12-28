'use client'

import dynamic from 'next/dynamic'
import Image from 'next/image'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  IonChevronForward, IonSparkles, IonTrash, IonWater, MciCamera, MciCheck, MciCheckCircle, MciCloseCircle, MciCrosshairsGps, MciMap, MciMapMarker, MciPencil, MciPhone, MciStore, MciTagMultiple,
  type LucideIcon,
} from '@/components/icons/mobil'
import BottomSheet from '@/components/panel/BottomSheet'
import { useGoBack } from '@/components/panel/useGoBack'
import { Loader } from '@/components/shared/Loader'
import { formatPhoneDisplay, galleryAfterAdd, mediaList, mediaUrl, profileFieldPayload, profilePayload } from '@/lib/businessRules'
import { field, mobileButton as btn, panel } from '@/lib/mobil'
import { cn } from '@/lib/utils'
import { BusinessPage, ServiceGate, uploadImage, useBusiness, useRouteData, type BusinessService } from '../BusinessProvider'
import Switch from './Switch'

// Leaflet and its styles load with the first map.
const LocationPicker = dynamic(() => import('@/components/account/LocationPicker'), { ssr: false })

type Place = { latitude: number; longitude: number }
type Category = { id: number; name: string }
type Sheet = 'name' | 'phone' | 'location' | 'categories'
const IMAGES = 'image/jpeg,image/png,image/webp'
const EMPTY = 'Belirtilmemiş'
const categoryIds = ({ categories }: BusinessService) => (Array.isArray(categories) ? categories : categories?.data ?? []).map(category => category.id)

export default function BusinessInfo() {
  useRouteData()
  // Kept here, so a photo upload or a failed read does not lose the unsaved switch.
  const [available, setAvailable] = useState<boolean>()
  return (
    <BusinessPage variant="form" title="Servis Profilini Düzenle" subtitle="Servis bilgilerinizi güncelleyin"
      aside={<ServiceGate quiet>{service => <Gallery data={service} />}</ServiceGate>}>
      <ServiceGate loadingText="Servis bilgileri yükleniyor..." errorText="Servis bilgileri yüklenemedi." retryText="Tekrar Dene" profileLink>
        {service => <Info data={service} edited={available} setEdited={setAvailable} />}
      </ServiceGate>
    </BusinessPage>
  )
}

function Info({ data, edited, setEdited }: { data: BusinessService; edited?: boolean; setEdited: (value?: boolean) => void }) {
  const { s, busy, say, save } = useBusiness()
  const goBack = useGoBack()
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [categories, setCategories] = useState<Category[] | 'loading' | 'error'>('loading')
  const readCategories = useCallback(() => {
    setCategories('loading')
    fetch('/api/categories').then(async response => {
      const reply = await response.json()
      const list = Array.isArray(reply) ? reply : reply.data || reply.categories
      if (response.ok === false || !Array.isArray(list)) throw Error()
      setCategories(list.filter((category: { category_type?: string | null }) => category.category_type === 'car_wash'))
    }).catch(() => setCategories('error'))
  }, [])
  useEffect(readCategories, [readCategories])
  // Only false is closed, as for the customers (E39-04).
  const available = edited ?? data.available !== false
  const chosen = categoryIds(data)
  const chosenNames = Array.isArray(categories) ? categories.filter(category => chosen.includes(category.id)).map(category => category.name).join(', ') || EMPTY
    : categories === 'loading' ? <Loader size="small" label="Yükleniyor…" /> : 'Kategoriler alınamadı'

  async function saveAll() {
    let fields: object
    try {
      fields = { ...profilePayload(data), available, categories: chosen }
    } catch (err) {
      return say({ title: 'Uyarı', message: (err as Error).message, tone: 'warning' })
    }
    if (await save('services/' + s.id, 'PUT', { data: fields }, {
      done: { title: 'Başarılı', message: 'Servis bilgileri güncellendi.', tone: 'success', buttons: [{ text: 'Tamam', onPress: goBack }] },
      errorTitle: 'Hata',
    })) setEdited(undefined)
  }

  const row = (Icon: LucideIcon, label: string, value: ReactNode, action: string, open: Sheet) => (
    <div className={cn(panel, 'flex items-center gap-3 space-y-0 lg:p-5')}>
      <RowIcon Icon={Icon} />
      <div className="min-w-0 flex-1">
        <span className="block text-xs lg:text-sm text-th-fg-sub max-lg:mb-1 max-lg:font-medium">{label}</span>
        <span className="block break-words text-sm lg:text-base font-semibold text-th-fg max-lg:text-[15px]">{value}</span>
      </div>
      <button type="button" aria-label={action} disabled={busy} onClick={() => setSheet(open)} className="grid size-11 shrink-0 place-items-center rounded-xl text-th-fg disabled:opacity-50 max-lg:text-amber-600 dark:max-lg:text-brand-500">
        <MciPencil aria-hidden className="size-[18px]" />
      </button>
    </div>
  )
  const link = (href: string, Icon: LucideIcon, tone: string, title: string, text: string) => (
    <Link href={href} className={cn(panel, 'flex min-h-11 lg:min-h-12 items-center gap-3 space-y-0 lg:p-5')}>
      <RowIcon Icon={Icon} tone={tone} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm lg:text-base font-semibold text-th-fg max-lg:text-[15px]">{title}</span>
        <span className="block text-xs lg:text-sm text-th-fg-sub">{text}</span>
      </span>
      <IonChevronForward aria-hidden className="size-5 shrink-0 text-th-fg-sub" />
    </Link>
  )
  return (
    <div className="max-w-2xl space-y-3 lg:max-w-none">
      <ProfilePhoto data={data} />
      {row(MciStore, 'Servis Adı', data.name?.trim() || EMPTY, 'Servis Adını Düzenle', 'name')}
      {row(MciPhone, 'Telefon Numarası', formatPhoneDisplay(data.phone) || EMPTY, 'Telefon Numarasını Düzenle', 'phone')}
      {row(MciMapMarker, 'Adres', data.location?.trim() || EMPTY, 'Adres Düzenle', 'location')}
      {/* Web only (E18-03): the one place where the categories can be changed. */}
      {row(MciTagMultiple, 'Hizmet Kategorileri', chosenNames, 'Hizmetleri Seç', 'categories')}
      <label className={cn(panel, 'flex items-center gap-3 space-y-0 lg:p-5')}>
        <RowIcon Icon={available ? MciCheckCircle : MciCloseCircle} tone={available ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'} />
        <span className="min-w-0 flex-1">
          <span className="block text-xs lg:text-sm text-th-fg-sub max-lg:mb-1 max-lg:font-medium">Müsaitlik</span>
          <span className={cn('block text-sm lg:text-base font-semibold max-lg:text-[15px]', available ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400')}>{available ? 'Müsait' : 'Müsait Değil'}</span>
        </span>
        <Switch name="available" aria-label="Müsaitlik" disabled={busy} checked={available} onChange={e => setEdited(e.target.checked)} />
      </label>
      <nav aria-label="Diğer işletme ayarları" className="grid gap-3 md:grid-cols-2">
        {link('/isletmem/fiyatlar', IonWater, 'text-blue-500', 'Hizmetler ve Fiyatlar', 'Sunduğunuz hizmetleri seçin ve fiyatlandırın')}
        {link('/isletmem/imkanlar', IonSparkles, 'text-emerald-600 dark:text-emerald-400', 'Servis İmkanları', 'WiFi, otopark, çay/kahve ve diğer özellikler')}
      </nav>
      <button type="button" disabled={busy} onClick={() => void saveAll()} className={cn(btn, 'min-h-12 w-full gap-2 max-lg:!mt-5 max-lg:min-h-[52px] max-lg:rounded-2xl max-lg:text-base max-lg:font-bold')}>
        <MciCheck aria-hidden className="size-5" /> Kaydet
      </button>
      {(sheet === 'name' || sheet === 'phone') && <TextSheet field={sheet} data={data} onClose={() => setSheet(null)} />}
      {sheet === 'location' && <AddressSheet data={data} onClose={() => setSheet(null)} />}
      {sheet === 'categories' && <CategorySheet list={categories} saved={chosen} retry={readCategories} onClose={() => setSheet(null)} />}
    </div>
  )
}

function RowIcon({ Icon, tone = 'text-th-fg' }: { Icon: LucideIcon; tone?: string }) {
  return <span className={cn('grid size-10 shrink-0 place-items-center max-lg:size-6', tone)}><Icon aria-hidden className="size-7 max-lg:size-[22px]" /></span>
}

/** Sends the one field of an edit window; the window closes after a save and shows the error of a failed one. */
function useFieldSave(onClose: () => void) {
  const { s, busy, notice, say, save } = useBusiness()
  const [failed, setFailed] = useState(false)
  return {
    busy,
    error: failed && !busy ? notice : '',
    close() {
      if (failed) say('')
      onClose()
    },
    /** fields runs inside the save lock; what it throws is shown in the window. */
    async submit(fields: () => object | Promise<object>) {
      setFailed(false)
      if (await save('services/' + s.id, 'PUT', async () => ({ data: await fields() }))) onClose()
      else setFailed(true)
    },
  }
}

function TextSheet({ field: name, data, onClose }: { field: 'name' | 'phone'; data: BusinessService; onClose: () => void }) {
  const { busy, error, close, submit } = useFieldSave(onClose)
  const [text, setText] = useState(String(data[name] ?? ''))
  const phone = name === 'phone'
  return (
    <BottomSheet title={phone ? 'Telefon Numarasını Düzenle' : 'Servis Adını Düzenle'} busy={busy} error={error} onClose={close}
      onSubmit={() => void submit(() => profileFieldPayload(name, { [name]: text }))}>
      <input name={name} type={phone ? 'tel' : 'text'} aria-label={phone ? 'Telefon numarası' : 'Servis adı'} aria-describedby={phone ? 'phone-hint' : undefined}
        placeholder={phone ? '532 123 45 67' : 'Servis adını girin'} className={field + ' lg:min-h-12 lg:text-base'} disabled={busy} value={text} onChange={e => setText(e.target.value)} />
      {phone && <span id="phone-hint" className="block text-xs lg:text-sm text-th-fg-sub">Türkiye telefon numarası formatında giriniz (532 123 45 67)</span>}
    </BottomSheet>
  )
}

function AddressSheet({ data, onClose }: { data: BusinessService; onClose: () => void }) {
  const { busy, error, close, submit } = useFieldSave(onClose)
  const [text, setText] = useState(data.location ?? '')
  const [place, setPlace] = useState<Place | null>(data.latitude != null && data.longitude != null ? { latitude: Number(data.latitude), longitude: Number(data.longitude) } : null)
  const [map, setMap] = useState(false)
  const [locating, setLocating] = useState(false)
  const [problem, setProblem] = useState('')
  /** Raised by typing and by closing: an address that arrives later is dropped. */
  const turn = useRef(0)
  useEffect(() => () => { turn.current++ }, [])

  async function locate() {
    const mine = ++turn.current
    const live = () => mine === turn.current
    setProblem('')
    setLocating(true)
    try {
      const { coords } = await new Promise<GeolocationPosition>((resolve, reject) => {
        if (!navigator.geolocation) return reject(Error())
        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 10000 })
      })
      if (!live()) return
      setPlace({ latitude: coords.latitude, longitude: coords.longitude })
      const address = await fetch(`/api/geocode?lat=${coords.latitude.toFixed(6)}&lon=${coords.longitude.toFixed(6)}&format=short`, { cache: 'no-store' })
        .then(async response => response.ok ? String((await response.json()).address || '') : '').catch(() => '')
      // Without an address the typed one stays (E16-01).
      if (live()) setText(old => address || (old.trim() ? old : 'Seçilen konum'))
    } catch (reason) {
      if (live()) setProblem((reason as GeolocationPositionError).code === 1 ? 'İzin Gerekli: Konum izni gereklidir.' : 'Konum alınırken bir hata oluştu.')
    } finally {
      if (live()) setLocating(false)
    }
  }
  async function fields() {
    const location = text.trim()
    let found = place
    if (!found && location) {
      const reply = await fetch('/api/geocode?q=' + encodeURIComponent(location), { cache: 'no-store' })
        .then(response => response.ok ? response.json() : null).catch(() => null)
      if (reply?.latitude != null && reply.longitude != null) found = { latitude: reply.latitude, longitude: reply.longitude }
    }
    try {
      return profileFieldPayload('location', { location, ...found })
    } catch (err) {
      throw location ? Error('Konum gerekli: ' + (err as Error).message) : err
    }
  }
  const choice = 'flex min-h-11 lg:min-h-12 items-center justify-center gap-2 rounded-xl border border-th-border/40 px-2 text-sm lg:text-base font-semibold text-th-fg disabled:opacity-50'
  return <>
    <BottomSheet title="Adres Düzenle" busy={busy} error={problem || error} onClose={close} onSubmit={() => {
      if (locating) return setProblem('Konum alınıyor, lütfen bekleyin.')
      setProblem('')
      void submit(fields)
    }}>
      <textarea name="location" rows={3} aria-label="Adres" placeholder="Adres girin" className={field + ' lg:min-h-12 lg:text-base'} disabled={busy} value={text} onChange={e => {
        turn.current++
        setLocating(false)
        setProblem('')
        setText(e.target.value)
      }} />
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className={choice} disabled={busy || locating} onClick={() => { setProblem(''); setMap(true) }}><MciMap aria-hidden className="size-4" /> Haritadan Seç</button>
        <button type="button" className={choice} disabled={busy || locating} onClick={() => void locate()}><MciCrosshairsGps aria-hidden className="size-4" /> {locating ? 'Konum alınıyor…' : 'Mevcut Konum'}</button>
      </div>
    </BottomSheet>
    {/* Beside the sheet, not in it: React would pass the Escape of the map on to the sheet. */}
    {map && <LocationPicker shortAddress start={place ?? undefined} fallbackAddress={text.trim()} onClose={() => setMap(false)}
      onConfirm={({ latitude, longitude, address }) => { setPlace({ latitude, longitude }); setText(address) }} />}
  </>
}

function CategorySheet({ list, saved, retry, onClose }: { list: Category[] | 'loading' | 'error'; saved: number[]; retry: () => void; onClose: () => void }) {
  const { busy, error, close, submit } = useFieldSave(onClose)
  const [chosen, setChosen] = useState(saved)
  const ready = Array.isArray(list)
  return (
    <BottomSheet title="Hizmetleri Seç" busy={busy} error={error} onClose={close} onSubmit={ready ? () => void submit(() => ({ categories: chosen })) : undefined}>
      {list === 'loading' && <Loader label="Kategoriler yükleniyor…" className="flex justify-center" />}
      {list === 'error' && <div role="alert" className="text-sm lg:text-base">Kategoriler alınamadı. <button type="button" className="min-h-11 lg:min-h-12 font-semibold underline" onClick={retry}>Tekrar dene</button></div>}
      {ready && !list.length && <p>Seçilebilecek kategori yok.</p>}
      {ready && list.map(({ id, name }) => (
        <label key={id} className="flex min-h-11 lg:min-h-12 items-center justify-between gap-3">
          <span className="text-th-fg">{name}</span>
          <input type="checkbox" className="!m-0 size-5 accent-mobile-brand" disabled={busy} checked={chosen.includes(id)}
            onChange={e => setChosen(e.target.checked ? [...chosen, id] : chosen.filter(other => other !== id))} />
        </label>
      ))}
    </BottomSheet>
  )
}

function ProfilePhoto({ data }: { data: BusinessService }) {
  const { s, busy, say, save } = useBusiness()
  const [uploading, setUploading] = useState(false)
  const photo = mediaList(data.ProfilePicture)[0]
  async function put(picture: () => Promise<number | null>, done: string) {
    setUploading(true)
    await save('services/' + s.id, 'PUT', async () => ({ data: { ProfilePicture: await picture() } }), { done, errorTitle: 'Hata' })
    setUploading(false)
  }
  const round = 'grid size-11 place-items-center rounded-full shadow '
  return (
    <section aria-label="Profil fotoğrafı" className={cn(panel, 'flex flex-col items-center text-center lg:p-5')}>
      <div className="relative">
        {photo
          ? <Image alt="Profil fotoğrafı" width={240} height={240} unoptimized src={mediaUrl(photo)} className="size-28 rounded-full object-cover max-lg:size-[120px] max-lg:border-[3px] max-lg:border-gray-200" />
          : <span className="grid size-28 place-items-center rounded-full bg-mobile-icon text-mobile-ink max-lg:size-[120px] max-lg:border-2 max-lg:border-dashed max-lg:border-gray-300"><MciCamera aria-hidden className="size-12 max-lg:size-8" /></span>}
        {uploading && <span aria-hidden className="absolute inset-0 grid place-items-center rounded-full bg-black/50"><span className="size-8 animate-spin rounded-full border-4 border-white/40 border-t-white" /></span>}
        <label className={round + 'absolute -bottom-2 -right-3 cursor-pointer bg-mobile-brand text-mobile-ink focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-blue-700 dark:focus-within:outline-blue-300'}>
          <MciCamera aria-hidden className="size-5 max-lg:size-4 text-mobile-ink" />
          <input type="file" accept={IMAGES} aria-label="Profil fotoğrafını değiştir" disabled={busy} className="sr-only" onChange={e => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void put(() => uploadImage(file), 'Profil fotoğrafı güncellendi.')
          }} />
        </label>
        {photo && (
          <button type="button" aria-label="Profil fotoğrafını kaldır" disabled={busy} className={round + 'absolute -bottom-2 -left-3 bg-red-600 text-white disabled:opacity-50'} onClick={() => say({
            title: 'Profil Fotoğrafını Kaldır', message: 'Profil fotoğrafınızı kaldırmak istediğinizden emin misiniz?',
            buttons: [{ text: 'İptal', style: 'cancel' }, { text: 'Kaldır', style: 'destructive', onPress: () => void put(async () => null, 'Profil fotoğrafı kaldırıldı.') }],
          })}>
            <IonTrash aria-hidden className="size-5 max-lg:size-4" />
          </button>
        )}
      </div>
      <span className="block text-xs lg:text-sm text-th-fg-sub max-lg:!mt-4 max-lg:text-[13px] max-lg:font-medium">Profil fotoğrafınızı güncellemek için kamera simgesine dokunun</span>
    </section>
  )
}

/** Web only (E18-08): the one place where a gallery photo can be removed. */
function Gallery({ data }: { data: BusinessService }) {
  const { s, busy, say, save } = useBusiness()
  const gallery = mediaList(data.gallery)
  const put = (ids: () => Promise<number[]>) => save('services/' + s.id, 'PUT', async () => ({ data: { gallery: await ids() } }))
  function add(files: File[]) {
    if (!files.length) return
    if (files.length > 6) return say('En fazla 6 fotoğraf seçebilirsiniz')
    // Before any upload: a rejected file would stay on the server without an owner.
    if (gallery.length + files.length > 30) return say(`Galeri en fazla 30 fotoğraf olabilir; ${Math.max(0, 30 - gallery.length)} fotoğraf daha ekleyebilirsiniz.`)
    void put(async () => {
      const added: number[] = []
      for (const file of files) added.push(await uploadImage(file))
      return galleryAfterAdd(gallery, added)
    })
  }
  return (
    <section className={panel + ' lg:p-5'}>
      <h2>Galeri ({gallery.length}/30)</h2>
      {!gallery.length && <p>Galeride fotoğraf yok.</p>}
      <div className="grid grid-cols-3 gap-2 md:grid-cols-4 lg:grid-cols-3">
        {gallery.map((photo, index) => (
          <div key={photo.id}>
            <Image alt={`Galeri fotoğrafı ${index + 1}`} width={400} height={400} unoptimized src={mediaUrl(photo)} className="aspect-square w-full rounded-xl object-cover" />
            <button type="button" aria-label={`Galeri fotoğrafı ${index + 1}: Kaldır`} disabled={busy} className="min-h-11 lg:min-h-12 w-full text-sm lg:text-base font-semibold text-red-700 disabled:opacity-50 dark:text-red-400" onClick={() => say({
              title: 'Fotoğrafı Kaldır', message: 'Bu fotoğrafı galeriden kaldırmak istediğinizden emin misiniz?',
              buttons: [{ text: 'İptal', style: 'cancel' }, { text: 'Kaldır', style: 'destructive', onPress: () => void put(async () => gallery.filter(other => other.id !== photo.id).map(other => other.id)) }],
            })}>
              Kaldır
            </button>
          </div>
        ))}
      </div>
      <label className={cn(btn, 'cursor-pointer focus-within:ring-2 focus-within:ring-brand-500', busy && 'opacity-50')}>
        {busy ? 'Yükleniyor…' : 'Fotoğraf ekle (en fazla 6 seçim)'}
        <input className="sr-only" type="file" multiple accept={IMAGES} aria-label="Galeriye fotoğraf ekle" disabled={busy} onChange={e => {
          const files = Array.from(e.target.files || [])
          e.target.value = ''
          add(files)
        }} />
      </label>
    </section>
  )
}
