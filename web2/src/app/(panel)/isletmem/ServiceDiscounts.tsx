'use client'

import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  IonAdd, IonClose, IonTrashOutline, MciCalendarEnd, MciCalendarStart, MciCheckCircle, MciChevronRight, MciCursorDefaultClickOutline, MciEyeOutline, MciInformationOutline, MciPencilOutline, MciStar,
  MciTagOffOutline, MciTagOutline,
} from '@/components/icons/mobil'
import BottomSheet from '@/components/panel/BottomSheet'
import { Loader } from '@/components/shared/Loader'
import { api, field } from '@/lib/mobil'
import { amountInput, amountText, parseAmount } from '@/lib/businessRules'
import { useBusiness } from './BusinessProvider'
import { radioGroupProps } from './PanelClosedHours'

type Category = { id: number; name: string }
type Scope = 'all' | 'service_vehicles' | 'custom'
type DiscountType = 'percentage' | 'fixed_amount'
type Models = Record<string, string[]>
type Discount = {
  id: number
  title: string
  description?: string | null
  category: Category | number | null
  original_price?: number | string | null
  discount_type: DiscountType
  discount_value: number | string
  start_date: string
  end_date: string
  is_active: boolean
  is_featured?: boolean
  views: number
  clicks: number
  vehicle_filter_type?: Scope
  applicable_brands?: string[] | null
  applicable_models?: Models | null
}

const secondary = 'min-h-11 lg:min-h-12 rounded-xl border border-th-border/40 px-4 py-2 text-sm lg:text-base disabled:opacity-50 lg:px-5'
const amount = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + ' TL'
const dateLabel = (iso: string) => new Date(iso).toLocaleDateString('tr-TR')
const matches = (name: string, search: string) => name.toLocaleLowerCase('tr').includes(search.trim().toLocaleLowerCase('tr'))
const message = (error: unknown) => error instanceof Error ? error.message : 'İşlem tamamlanamadı.'
const STATUS = { Aktif: '#10B981', Yakında: '#F59E0B', 'Süresi Doldu': '#EF4444', Pasif: '#9CA3AF' } as const

function modelsFor(models: Models | null | undefined, brand: string): string[] {
  const names = models?.[brand]
  return Array.isArray(names) ? names : []
}

function day(iso: string) {
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime())) return ''
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
}

function instant(value: string, saved: string | undefined, end: boolean) {
  if (saved && day(saved) === value) return saved
  return new Date(value + (end ? 'T23:59:59.999' : 'T00:00:00')).toISOString()
}

function status(row: Discount, now: number) {
  if (!row.is_active) return 'Pasif' as const
  if (now < Date.parse(row.start_date)) return 'Yakında' as const
  if (now > Date.parse(row.end_date)) return 'Süresi Doldu' as const
  return 'Aktif' as const
}

function useRows<T>(path: string, external = 0) {
  const [items, setItems] = useState<T[]>()
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let live = true
    setLoading(true)
    setError('')
    api(path).then(result => {
      if (!Array.isArray(result?.data)) throw Error('Liste okunamadı.')
      if (live) setItems(result.data)
    }).catch(err => {
      if (live) setError(message(err))
    }).finally(() => {
      if (live) setLoading(false)
    })
    return () => { live = false }
  }, [path, revision, external])
  return { items, error, loading, refresh: () => setRevision(n => n + 1) }
}

function Retry({ error, refresh }: { error: string; refresh: () => void }) {
  return <div role="alert">{error} <button type="button" className={secondary} onClick={refresh}>Tekrar dene</button></div>
}

function Choices({ path, label, placeholder, selected, onChange }: {
  path: string; label: string; placeholder?: string; selected: string[]; onChange: (values: string[]) => void
}) {
  const catalog = useRows<string>(path)
  const [query, search] = useState('')
  const options = Array.from(new Set([...selected, ...(catalog.items ?? [])])).filter(v => matches(v, query))
  return <div className="space-y-2">
    <input className={field + ' lg:min-h-12 lg:text-base'} type="search" aria-label={label} placeholder={placeholder ?? label} value={query}
      onChange={e => search(e.target.value)} />
    {catalog.error && <Retry {...catalog} />}
    {catalog.loading && <Loader label="Yükleniyor…" className="flex justify-center" />}
    <div className="max-h-52 overflow-auto grid sm:grid-cols-2 gap-x-3">
      {options.map(name => <label key={name} className="flex items-center gap-2 min-h-11 lg:min-h-12">
        <input type="checkbox" checked={selected.includes(name)}
          onChange={e => onChange(e.target.checked ? [...selected, name] : selected.filter(v => v !== name))} />
        {name}
      </label>)}
      {!catalog.loading && !catalog.error && !options.length && <p>Sonuç bulunamadı.</p>}
    </div>
  </div>
}

/** Bottom sheet with a Tamam footer: the shared BottomSheet keeps one pattern for the pickers. */
function PickSheet({ title, subtitle, open, onClose, footer, children }: {
  title: string; subtitle: string; open: boolean; onClose: () => void; footer: ReactNode; children: ReactNode
}) {
  if (!open) return null
  return (
    <BottomSheet title={title} onClose={onClose}>
      <p className="text-sm lg:text-base text-th-fg-sub">{subtitle}</p>
      {children}
      <div className="flex items-center justify-between gap-3 pt-2">
        <span className="min-w-0 text-sm lg:text-base text-th-fg-sub">{footer}</span>
        <button type="button" className="min-h-11 lg:min-h-12 rounded-xl bg-mobile-brand px-5 font-bold text-mobile-ink" onClick={onClose}>Tamam</button>
      </div>
    </BottomSheet>
  )
}

type EditorProps = {
  row: Discount | null
  path: string
  busy: boolean
  close: () => void
  /** Answers with the error text; empty when it was saved. */
  save: (data: object) => Promise<string>
}

function Editor({ row, path, busy, close, save }: EditorProps) {
  const categories = useRows<Category>(path + '&catalog=categories')
  const dialog = useRef<HTMLDialogElement>(null)
  const pressedOutside = useRef(false)
  const pickerClosed = useRef(0)
  const [query, search] = useState('')
  const [category, setCategory] = useState(String(typeof row?.category === 'number' ? row.category : row?.category?.id ?? ''))
  const [scope, setScope] = useState<Scope>(row?.vehicle_filter_type ?? 'all')
  const [brands, setBrands] = useState<string[]>(row?.applicable_brands ?? [])
  const [models, setModels] = useState<Models>(row?.applicable_models ?? {})
  const [expanded, expand] = useState('')
  const [brandOpen, openBrands] = useState(false)
  const [modelOpen, openModels] = useState(false)
  const [type, setType] = useState<DiscountType>(row?.discount_type ?? 'percentage')
  // The fields keep the typed text; parseAmount reads it for the preview and for the save.
  const [value, setValue] = useState(amountInput(row?.discount_value))
  const [price, setPrice] = useState(amountInput(row?.original_price))
  const [start, setStart] = useState(() => day(row?.start_date ?? new Date().toISOString()))
  const [end, setEnd] = useState(() => day(row?.end_date ?? new Date(Date.now() + 30 * 86400000).toISOString()))
  const [error, setError] = useState('')
  const original = parseAmount(price), discount = parseAmount(value)
  /** null while either text is not an amount: the preview then shows nothing. */
  const reduced = original === null || discount === null ? null : original - (type === 'percentage' ? original * discount / 100 : discount)
  const available = categories.items?.some(c => String(c.id) === category)
  // Layout effect: close() gives the focus back while the element is still in the page.
  useLayoutEffect(() => {
    const node = dialog.current
    if (!node) return
    const opener = document.activeElement as HTMLElement | null
    node.showModal()
    node.querySelector<HTMLElement>('input:enabled:not([type="hidden"])')?.focus()
    return () => {
      node.close()
      queueMicrotask(() => { if (document.activeElement === document.body) opener?.focus({ preventScroll: true }) })
    }
  }, [])
  function closePicker() {
    pickerClosed.current = Date.now()
    openBrands(false)
    openModels(false)
  }
  /** A second quick Escape was meant for the picker: it must not drop the form. */
  const stays = () => busy || Date.now() - pickerClosed.current < 500
  function changeBrands(next: string[]) {
    setBrands(next)
    if (!next.includes(expanded)) expand('')
    setModels(current => Object.fromEntries(Object.entries(current).filter(([brand]) => next.includes(brand))))
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const form = new FormData(e.currentTarget)
    const title = String(form.get('title') ?? '').trim()
    if (!title || !category) return setError('Lütfen başlık, kategori ve indirim değerini doldurunuz.')
    if (discount === null || !(discount > 0)) return setError('Geçerli bir indirim değeri girin (örn. 20 veya 1.500,00).')
    if (!available) return setError('Geçerli bir kategori seçimi gerekli.')
    if (type === 'percentage' && discount > 100)
      return setError('İndirim pozitif olmalı ve yüzde 100’ü aşmamalı.')
    // A typed price never goes out as null: it is either a valid amount or the form stays open.
    if (price && (original === null || !(original > 0))) return setError('Orijinal fiyatı geçerli bir tutar olarak girin (örn. 500 veya 1.500,00).')
    if (price && reduced !== null && reduced < 0) return setError('İndirim tutarı orijinal fiyattan düşük olmalı.')
    if (!start || !end || end < start) return setError('Bitiş tarihi başlangıçtan önce olamaz.')
    const startDate = instant(start, row?.start_date, false)
    const endDate = instant(end, row?.end_date, true)
    if (Date.parse(endDate) <= Date.parse(startDate)) return setError('İndirim tarihlerini kontrol edin.')
    const custom = scope === 'custom'
    if (custom && !brands.length) return setError('En az bir marka seçin.')
    setError(await save({
      title, description: String(form.get('description') ?? '').trim(), category: Number(category),
      original_price: price ? original : null, discount_type: type, discount_value: discount,
      start_date: startDate, end_date: endDate, vehicle_filter_type: scope,
      applicable_brands: custom ? brands : null,
      applicable_models: custom ? Object.fromEntries(brands.map(b => [b, modelsFor(models, b)])) : null,
    }))
  }
  const radio = (checked: boolean) => 'min-h-11 lg:min-h-12 rounded-xl border px-4 py-2 text-sm lg:text-base font-semibold lg:px-5 ' +
    (checked ? 'border-[#FFC507] bg-[#FFF5CC] text-mobile-ink' : 'border-th-border/40')
  return (
    <dialog ref={dialog} aria-labelledby="discount-editor-title"
      className="!mx-0 !mb-0 !mt-auto max-h-[95dvh] w-full max-w-full overflow-hidden rounded-t-3xl bg-white p-0 text-th-fg shadow-xl backdrop:bg-black/50 dark:bg-th-bg md:!m-auto md:max-w-2xl md:rounded-2xl"
      // React also hands over the cancel and close of the pickers inside this window.
      onCancel={event => {
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        if (!stays()) close()
      }}
      onClose={event => {
        // The browser may close a dialog on a second Escape without asking.
        if (event.target !== event.currentTarget || event.currentTarget.open) return
        if (stays()) event.currentTarget.showModal()
        else close()
      }}
      onPointerDown={event => { pressedOutside.current = event.target === event.currentTarget }}
      onClick={event => { if (pressedOutside.current && event.target === event.currentTarget && !busy) close() }}>
      <form noValidate className="flex max-h-[95dvh] flex-col" onChange={() => setError('')} onSubmit={submit}>
        <div className="flex items-start justify-between gap-3 border-b border-th-border/10 p-5">
          <div className="min-w-0">
            <h2 id="discount-editor-title" className="text-lg font-bold">{row ? 'İndirimi Düzenle' : 'Yeni İndirim Ekle'}</h2>
            <p className="text-sm lg:text-base text-th-fg-sub">{row ? 'Değişikliklerinizi kaydedin' : 'Yeni bir kampanya oluşturun'}</p>
          </div>
          <button type="button" aria-label="Kapat" disabled={busy} onClick={close}
            className="-mr-1 grid size-11 shrink-0 place-items-center text-th-fg-sub disabled:opacity-50">
            <IonClose aria-hidden className="size-5" />
          </button>
        </div>
        {/* The div scrolls: a fieldset does not shrink inside a flex column. */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">
        <fieldset disabled={busy} className="min-w-0 space-y-3">
          <label className="block">İNDİRİM BAŞLIĞI *
            <input className={field + ' lg:min-h-12 lg:text-base'} name="title" maxLength={100} defaultValue={row?.title} placeholder="Örn: Yaz Kampanyası" />
          </label>
          <label className="block">AÇIKLAMA
            <textarea className={field + ' lg:min-h-12 lg:text-base'} name="description" maxLength={200} defaultValue={row?.description ?? ''} placeholder="İndirim detaylarını yazın..." />
          </label>
          <div>
            <span className="mb-1 block text-sm lg:text-base font-medium text-th-fg-sub">İNDİRİM TİPİ *</span>
            <div {...radioGroupProps()} role="radiogroup" aria-label="İndirim tipi" className="grid grid-cols-2 gap-2">
              {(['percentage', 'fixed_amount'] as const).map(key => (
                <button key={key} type="button" role="radio" aria-checked={type === key}
                  className={radio(type === key)} onClick={() => setType(key)}>
                  {key === 'percentage' ? 'Yüzde' : 'Sabit Tutar'}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">ORİJİNAL FİYAT (TL)
              <input className={field + ' lg:min-h-12 lg:text-base'} type="text" inputMode="decimal" value={price} placeholder="Örn: 500" onChange={e => setPrice(amountText(e.target.value))} />
            </label>
            <label className="block">İNDİRİM ({type === 'percentage' ? '%' : 'TL'}) *
              <input className={field + ' lg:min-h-12 lg:text-base'} type="text" inputMode="decimal" required
                value={value} placeholder={type === 'percentage' ? 'Örn: 20' : 'Örn: 100'} onChange={e => setValue(amountText(e.target.value))} />
            </label>
          </div>
          {original !== null && reduced !== null && reduced >= 0 && (
            <p className="text-sm lg:text-base">İndirimli Fiyat: <strong>{amount(reduced)}</strong> <s className="text-th-fg-sub">{amount(original)}</s></p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <label className="block">BAŞLANGIÇ TARİHİ
              <input className={field + ' dark:[color-scheme:dark] lg:min-h-12 lg:text-base'} type="date" value={start} onChange={e => setStart(e.target.value)} />
            </label>
            <label className="block">BİTİŞ TARİHİ
              <input className={field + ' dark:[color-scheme:dark] lg:min-h-12 lg:text-base'} type="date" min={start} value={end} onChange={e => setEnd(e.target.value)} />
            </label>
          </div>
          {categories.error && <Retry {...categories} />}
          <div>
            <span className="mb-1 block text-sm lg:text-base font-medium text-th-fg-sub">KATEGORİ *</span>
            <input className={field + ' lg:min-h-12 lg:text-base'} type="search" aria-label="Kategori ara" placeholder="Kategori ara..." value={query} onChange={e => search(e.target.value)} />
            <div {...radioGroupProps()} role="radiogroup" aria-label="Kategori" className="mt-2 flex flex-wrap gap-2">
              {categories.items?.filter(c => String(c.id) === category || matches(c.name, query)).map(c => {
                const chosen = String(c.id) === category
                return (
                  <button key={c.id} type="button" role="radio" aria-checked={chosen} className={radio(chosen)}
                    onClick={() => setCategory(String(c.id))}>
                    {c.name}
                  </button>
                )
              })}
              {categories.loading && <Loader label="Yükleniyor…" className="flex justify-center" />}
            </div>
            {category && available && (
              <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs lg:text-sm font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
                <MciCheckCircle aria-hidden className="size-3.5" /> {categories.items?.find(c => String(c.id) === category)?.name}
              </p>
            )}
          </div>
          <div>
            <span className="mb-1 block text-sm lg:text-base font-medium text-th-fg-sub">GEÇERLİ ARAÇLAR</span>
            <div {...radioGroupProps()} role="radiogroup" aria-label="Geçerli araçlar" className="grid gap-2 sm:grid-cols-3">
              {([['all', 'Tüm Araçlar'], ['service_vehicles', 'Hizmet Verdiğim Araçlar'], ['custom', 'Özel Seçim']] as const).map(([key, name]) => (
                <button key={key} type="button" role="radio" aria-checked={scope === key} className={radio(scope === key) + ' w-full'}
                  onClick={() => setScope(key)}>
                  {name}
                </button>
              ))}
            </div>
          </div>
          {scope === 'custom' && (
            <div className="space-y-2">
              <button type="button" className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border border-th-border/40 px-4"
                onClick={() => openBrands(true)}>
                <span className="text-left">
                  <strong className="block">Marka Seç</strong>
                  <span className="text-sm lg:text-base text-th-fg-sub">{brands.length ? brands.length + ' marka seçildi' : 'Araç markalarını seçin'}</span>
                </span>
                <MciChevronRight aria-hidden className="size-5 text-th-fg-sub" />
              </button>
              {brands.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {brands.slice(0, 5).map(b => <span key={b} className="rounded-full bg-th-border/15 px-2.5 py-1 text-xs lg:text-sm font-semibold">{b}</span>)}
                  {brands.length > 5 && <span className="rounded-full bg-th-border/15 px-2.5 py-1 text-xs lg:text-sm font-semibold">+{brands.length - 5}</span>}
                </div>
              )}
              {brands.length > 0 && (
                <button type="button" className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border border-th-border/40 px-4"
                  onClick={() => openModels(true)}>
                  <span className="text-left">
                    <strong className="block">Model Ayarla</strong>
                    <span className="text-sm lg:text-base text-th-fg-sub">
                      {Object.values(models).flat().length ? Object.values(models).flat().length + ' model seçildi' : 'Tüm modeller seçili (varsayılan)'}
                    </span>
                  </span>
                  <MciChevronRight aria-hidden className="size-5 text-th-fg-sub" />
                </button>
              )}
            </div>
          )}
        </fieldset>
        {/* Mobile ServiceDiscounts.tsx 1244-1249: the note above the save button. */}
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-th-overlay/5 p-3 text-sm lg:text-base text-th-fg-sub">
          <MciInformationOutline aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>İndiriminiz onay için gönderilecektir. Onaylandıktan sonra ana sayfada görünecektir.</span>
        </p>
        </div>
        <div className="space-y-3 border-t border-th-border/10 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {error && <div role="alert" className="rounded-xl bg-red-600 p-3 text-sm lg:text-base text-white">{error}</div>}
          <button className="min-h-11 lg:min-h-12 w-full rounded-xl bg-mobile-brand font-bold text-mobile-ink disabled:opacity-50">
            {busy ? 'Kaydediliyor…' : row ? 'Kaydet' : 'Oluştur'}
          </button>
        </div>
      </form>
      <PickSheet title="Marka Seç" subtitle="İndirim geçerli olacak markaları seçin" open={brandOpen} onClose={closePicker}
        footer={brands.length + ' marka seçildi'}>
        <Choices path={path + '&catalog=brands'} label="Marka ara" placeholder="Marka ara..." selected={brands} onChange={changeBrands} />
      </PickSheet>
      <PickSheet title="Model Ayarla" subtitle="Her marka için model seçin veya tüm modelleri bırakın" open={modelOpen} onClose={closePicker}
        footer={Object.values(models).flat().length ? Object.values(models).flat().length + ' model seçildi' : 'Tüm modeller seçili'}>
        <div className="space-y-3">
          {brands.map(brand => (
            <div key={brand} className="rounded-xl border border-th-border/40 p-3 lg:p-4">
              <button type="button" aria-expanded={expanded === brand} className="min-h-11 lg:min-h-12 w-full text-left break-words"
                onClick={() => expand(expanded === brand ? '' : brand)}>
                {brand} · {modelsFor(models, brand).join(', ') || 'Tüm modeller'}
              </button>
              {expanded === brand && <>
                <button type="button" aria-pressed={!modelsFor(models, brand).length} className={secondary + ' mb-2 text-left'} onClick={() => setModels({ ...models, [brand]: [] })}>
                  <span className="flex items-center gap-2 font-semibold">Tüm Modeller
                    {!modelsFor(models, brand).length && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs lg:text-sm font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">Aktif</span>}
                  </span>
                  <span className="block text-xs lg:text-sm text-th-fg-sub">Bu markanın tüm modelleri için geçerli</span>
                </button>
                <p className="text-sm lg:text-base text-th-fg-sub">veya belirli modeller seçin</p>
                <Choices path={path + '&catalog=models&brand=' + encodeURIComponent(brand)} label={brand + ' model ara'} placeholder="Model ara..."
                  selected={modelsFor(models, brand)} onChange={values => setModels({ ...models, [brand]: values })} />
              </>}
            </div>
          ))}
        </div>
      </PickSheet>
    </dialog>
  )
}

type ListProps = {
  id: number
  revision?: number
  /** Tells the page that the list is being read; must keep its identity. */
  onLoading?: (loading: boolean) => void
}
export default function ServiceDiscounts({ id, ...props }: ListProps) {
  if (!Number.isSafeInteger(id) || id <= 0) return null
  return <BusinessDiscounts key={id} id={id} {...props} />
}

function BusinessDiscounts({ id, revision = 0, onLoading }: ListProps) {
  const path = '/api/user/service-discounts?serviceId=' + id
  const list = useRows<Discount>(path, revision)
  const { say } = useBusiness()
  useEffect(() => { onLoading?.(list.loading) }, [list.loading, onLoading])
  const [editing, edit] = useState<Discount | null>()
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState('')
  const writing = useRef(false)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [])
  /** Answers with the error text: the window shows its own, a failed delete stays on the page. */
  async function write(row: Discount | null, data?: object) {
    if (writing.current) return ''
    writing.current = true
    setBusy(true)
    fail('')
    try {
      const method = !data ? 'DELETE' : row ? 'PUT' : 'POST'
      const payload = !data ? undefined : { data: row ? data : { ...data, service: id } }
      await api(path + (row ? '&id=' + row.id : ''), method, payload)
      // One window at a time: the editor's <dialog> is closed before the success alert opens.
      edit(undefined)
      say({
        title: 'Başarılı',
        message: method === 'POST' ? 'İndirim başarıyla oluşturuldu!' : method === 'PUT' ? 'İndirim başarıyla güncellendi!' : 'İndirim silindi.',
        tone: 'success',
      })
      list.refresh()
      return ''
    } catch (err) {
      return message(err)
    } finally {
      writing.current = false
      setBusy(false)
    }
  }
  function open(row: Discount | null | undefined) {
    fail('')
    edit(row)
  }
  const create = (className: string) => (
    <button type="button" aria-label="Yeni İndirim Ekle" disabled={busy || editing !== undefined}
      className={'grid place-items-center rounded-full bg-gradient-to-br from-[#FFD32E] to-[#FFC507] text-mobile-ink ' + className}
      onClick={() => open(null)}>
      <IonAdd aria-hidden className="size-7 lg:hidden" />
      <span className="hidden items-center gap-1.5 text-sm lg:text-base font-bold lg:inline-flex"><IonAdd aria-hidden className="size-4" /> Yeni İndirim Ekle</span>
    </button>
  )
  return (
    <section id="indirimler">
      <div className="flex justify-end">{create('mb-3 hidden min-h-11 lg:min-h-12 rounded-xl px-4 lg:grid lg:px-5')}</div>
      <div className="fixed right-5 bottom-[calc(env(safe-area-inset-bottom)+24px)] max-lg:[body:has([data-panel-bar])_&]:bottom-[calc(65px+env(safe-area-inset-bottom)+24px)] z-30 lg:hidden">
        {create('size-14 shadow-lg')}
      </div>
      {error && <p role="alert">{error}</p>}
      {list.error && <Retry {...list} />}
      {list.loading && <Loader label="İndirimler yükleniyor…" className="flex justify-center" />}
      {!list.loading && !list.error && list.items?.length === 0 && (
        <div className="rounded-2xl border border-th-border/20 p-6 text-center">
          <MciTagOffOutline aria-hidden className="mx-auto size-14 text-th-fg-sub max-lg:size-16" />
          <p className="mt-2 font-bold">Henüz indirim eklenmemiş</p>
          <p className="text-sm lg:text-base text-th-fg-sub">
            <span className="lg:hidden">Sağ alttaki butona basarak başlayın</span>
            <span className="hidden lg:inline">Yeni İndirim Ekle düğmesiyle başlayın</span>
          </p>
        </div>
      )}
      {list.items && list.items.length > 0 && (
        <div className="mb-4 grid max-w-md grid-cols-3 overflow-hidden rounded-2xl border border-th-border/20 text-center">
          {[['Toplam', String(list.items.length)], ['Aktif', String(list.items.filter(r => status(r, now) === 'Aktif').length)],
            ['Görüntüleme', String(list.items.reduce((sum, r) => sum + (r.views || 0), 0))]].map(([label, value], i) => (
            <div key={label} className={'p-3 ' + (i > 0 ? 'border-l border-th-border/15' : '')}>
              <strong className={label === 'Aktif' ? 'block text-lg text-emerald-600 dark:text-emerald-400' : 'block text-lg'}>{value}</strong>
              <span className="text-xs lg:text-sm text-th-fg-sub">{label}</span>
            </div>
          ))}
        </div>
      )}
      <div className="grid gap-4 pb-24 md:grid-cols-2 lg:pb-0 xl:grid-cols-3 xl:items-start">
        {!list.loading && !list.error && list.items?.map(row => {
          const state = status(row, now)
          const dot = STATUS[state]
          return (
            <article key={row.id} className="relative rounded-2xl border border-th-border/20 p-4 lg:p-5">
              <button type="button" aria-label={row.title + ' düzenle'} disabled={busy || editing !== undefined}
                className="absolute inset-0 z-10 rounded-2xl disabled:cursor-not-allowed" onClick={() => open(row)} />
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="truncate font-semibold">{row.title}</h2>
                  <span className="mt-1 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs lg:text-sm font-bold"
                    style={{ backgroundColor: dot + '20', color: dot }}>
                    <span aria-hidden className="size-1.5 rounded-full" style={{ backgroundColor: dot }} /> {state}
                  </span>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button type="button" aria-label="Düzenle" disabled={busy || editing !== undefined}
                    className="relative z-20 grid size-11 place-items-center rounded-full text-th-fg-sub disabled:opacity-50" onClick={() => open(row)}>
                    <MciPencilOutline aria-hidden className="size-4 max-lg:size-[18px]" />
                  </button>
                  <button type="button" aria-label="Sil" disabled={busy || editing !== undefined}
                    className="relative z-20 grid size-11 place-items-center rounded-full text-red-600 disabled:opacity-50 dark:text-red-400"
                    onClick={() => say({
                      title: 'İndirimi Sil?',
                      message: 'Bu işlem geri alınamaz. Devam etmek istiyor musunuz?',
                      buttons: [
                        { text: 'Vazgeç', style: 'cancel' },
                        { text: 'Sil', style: 'destructive', onPress: () => void write(row).then(fail) },
                      ],
                    })}>
                    <IonTrashOutline aria-hidden className="size-4 max-lg:size-[18px]" />
                  </button>
                </div>
              </div>
              <div className="mt-3 border-t border-th-border/10 pt-3">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFF5CC] px-2.5 py-1 text-sm lg:text-base font-bold text-mobile-ink">
                  <MciTagOutline aria-hidden className="size-4" />
                  {row.discount_type === 'percentage' ? '%' + row.discount_value : amount(Number(row.discount_value))}
                </span>
                {row.is_featured && (
                  <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs lg:text-sm font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
                    <MciStar aria-hidden className="size-3" /> Öne Çıkan
                  </span>
                )}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-sm lg:text-base text-th-fg-sub">
                <span className="inline-flex items-center gap-1.5"><MciCalendarStart aria-hidden className="size-4 max-lg:size-3.5" /> {dateLabel(row.start_date)}</span>
                <span className="inline-flex items-center gap-1.5"><MciCalendarEnd aria-hidden className="size-4 max-lg:size-3.5" /> {dateLabel(row.end_date)}</span>
                <span className="inline-flex items-center gap-1.5"><MciEyeOutline aria-hidden className="size-4 max-lg:size-3.5" /> {row.views || 0} görüntüleme</span>
                <span className="inline-flex items-center gap-1.5"><MciCursorDefaultClickOutline aria-hidden className="size-4 max-lg:size-3.5" /> {row.clicks || 0} tıklama</span>
              </div>
            </article>
          )
        })}
      </div>
      {editing !== undefined && <Editor row={editing} path={path} busy={busy} close={() => open(undefined)} save={data => write(editing, data)} />}
    </section>
  )
}
