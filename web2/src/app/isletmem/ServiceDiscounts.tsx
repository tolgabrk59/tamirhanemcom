'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, field, mobileButton as btn, panel } from '@/lib/mobil'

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

const scopes = {
  all: 'Tüm araçlar',
  service_vehicles: 'Servisin hizmet verdiği araçlar',
  custom: 'Marka ve model seç',
}
const secondary = 'min-h-11 rounded-xl border border-th-border/40 px-4 py-2 text-sm disabled:opacity-50'
const amount = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + ' TL'
const dateLabel = (iso: string) => new Date(iso).toLocaleDateString('tr-TR')
const matches = (name: string, search: string) => name.toLocaleLowerCase('tr').includes(search.trim().toLocaleLowerCase('tr'))
const message = (error: unknown) => error instanceof Error ? error.message : 'İşlem tamamlanamadı.'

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
  if (!row.is_active) return 'Pasif'
  if (now < Date.parse(row.start_date)) return 'Yakında'
  if (now > Date.parse(row.end_date)) return 'Süresi Doldu'
  return 'Aktif'
}

function useRows<T>(path: string) {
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
  }, [path, revision])
  return { items, error, loading, refresh: () => setRevision(n => n + 1) }
}

function Retry({ error, refresh }: { error: string; refresh: () => void }) {
  return <div role="alert">{error} <button type="button" className={secondary} onClick={refresh}>Tekrar dene</button></div>
}

function Choices({ path, label, selected, onChange }: {
  path: string; label: string; selected: string[]; onChange: (values: string[]) => void
}) {
  const catalog = useRows<string>(path)
  const [query, search] = useState('')
  const options = Array.from(new Set([...selected, ...(catalog.items ?? [])])).filter(v => matches(v, query))
  return <div className="space-y-2">
    <input className={field} type="search" aria-label={label} placeholder={label} value={query}
      onChange={e => search(e.target.value)} />
    {catalog.error && <Retry {...catalog} />}
    {catalog.loading && <p role="status">Yükleniyor…</p>}
    <div className="max-h-52 overflow-auto grid sm:grid-cols-2 gap-x-3">
      {options.map(name => <label key={name} className="flex items-center gap-2 min-h-11">
        <input type="checkbox" checked={selected.includes(name)}
          onChange={e => onChange(e.target.checked ? [...selected, name] : selected.filter(v => v !== name))} />
        {name}
      </label>)}
      {!catalog.loading && !catalog.error && !options.length && <p>Sonuç bulunamadı.</p>}
    </div>
  </div>
}

type EditorProps = {
  row: Discount | null
  path: string
  busy: boolean
  cancel: () => void
  save: (data: object) => void
}

function Editor({ row, path, busy, cancel, save }: EditorProps) {
  const categories = useRows<Category>(path + '&catalog=categories')
  const [query, search] = useState('')
  const [category, setCategory] = useState(String(typeof row?.category === 'number' ? row.category : row?.category?.id ?? ''))
  const [scope, setScope] = useState<Scope>(row?.vehicle_filter_type ?? 'all')
  const [brands, setBrands] = useState<string[]>(row?.applicable_brands ?? [])
  const [models, setModels] = useState<Models>(row?.applicable_models ?? {})
  const [expanded, expand] = useState('')
  const [type, setType] = useState<DiscountType>(row?.discount_type ?? 'percentage')
  const [value, setValue] = useState(String(row?.discount_value ?? ''))
  const [price, setPrice] = useState(String(row?.original_price ?? ''))
  const [start, setStart] = useState(() => day(row?.start_date ?? new Date().toISOString()))
  const [end, setEnd] = useState(() => day(row?.end_date ?? new Date(Date.now() + 30 * 86400000).toISOString()))
  const [error, setError] = useState('')
  const original = Number(price)
  const reduced = original - (type === 'percentage' ? original * Number(value) / 100 : Number(value))
  const available = categories.items?.some(c => String(c.id) === category)
  function changeBrands(next: string[]) {
    setBrands(next)
    if (!next.includes(expanded)) expand('')
    setModels(current => Object.fromEntries(Object.entries(current).filter(([brand]) => next.includes(brand))))
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const title = String(form.get('title') ?? '').trim()
    if (!title || !available) return setError('Başlık ve geçerli bir kategori seçimi gerekli.')
    if (!Number.isFinite(Number(value)) || Number(value) <= 0 || (type === 'percentage' && Number(value) > 100))
      return setError('İndirim pozitif olmalı ve yüzde 100’ü aşmamalı.')
    if (price && (!Number.isFinite(original) || original <= 0 || reduced < 0))
      return setError('Fiyatı ve indirim tutarını kontrol edin.')
    if (!start || !end || end < start) return setError('Bitiş tarihi başlangıçtan önce olamaz.')
    const startDate = instant(start, row?.start_date, false)
    const endDate = instant(end, row?.end_date, true)
    if (Date.parse(endDate) <= Date.parse(startDate)) return setError('İndirim tarihlerini kontrol edin.')
    const custom = scope === 'custom'
    if (custom && !brands.length) return setError('En az bir marka seçin.')
    save({
      title, description: String(form.get('description') ?? '').trim(), category: Number(category),
      original_price: price ? original : null, discount_type: type, discount_value: Number(value),
      start_date: startDate, end_date: endDate, vehicle_filter_type: scope,
      applicable_brands: custom ? brands : null,
      applicable_models: custom ? Object.fromEntries(brands.map(b => [b, modelsFor(models, b)])) : null,
    })
  }
  return <form onSubmit={submit} onChange={() => setError('')} className={panel}>
    <h3 className="font-bold">{row ? 'İndirimi düzenle' : 'Yeni indirim'}</h3>
    <fieldset disabled={busy} className="min-w-0 space-y-3">
      <label className="block">Başlık<input autoFocus className={field} required name="title" maxLength={100} defaultValue={row?.title} /></label>
      <label className="block">Açıklama<textarea className={field} name="description" maxLength={200} defaultValue={row?.description ?? ''} /></label>
      {categories.error && <Retry {...categories} />}
      <div className="grid sm:grid-cols-2 gap-3">
        <label>Kategori ara<input className={field} type="search" value={query} onChange={e => search(e.target.value)} /></label>
        <label>Kategori<select className={field} required value={category} disabled={categories.loading}
          onChange={e => setCategory(e.target.value)}>
          <option value="">{categories.loading ? 'Yükleniyor…' : 'Kategori seçin'}</option>
          {category && !available && <option disabled value={category}>Kategori kullanılamıyor</option>}
          {categories.items?.filter(c => String(c.id) === category || matches(c.name, query))
            .map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select></label>
      </div>
      <div className="grid sm:grid-cols-3 gap-3">
        <label>İndirim türü<select className={field} value={type} onChange={e => setType(e.target.value as DiscountType)}>
          <option value="percentage">Yüzde</option><option value="fixed_amount">Sabit tutar</option>
        </select></label>
        <label>İndirim değeri<input className={field} type="number" min="0.01" max={type === 'percentage' ? 100 : undefined}
          required step="0.01" value={value} onChange={e => setValue(e.target.value)} /></label>
        <label>Orijinal fiyat (TL)<input className={field} type="number" min="0.01" step="0.01" value={price} onChange={e => setPrice(e.target.value)} /></label>
      </div>
      {price && value && reduced >= 0 && <p>İndirimli fiyat <strong>{amount(reduced)}</strong></p>}
      <div className="grid sm:grid-cols-2 gap-3">
        <label>Başlangıç<input className={field} type="date" required value={start} onChange={e => setStart(e.target.value)} /></label>
        <label>Bitiş<input className={field} type="date" required min={start} value={end} onChange={e => setEnd(e.target.value)} /></label>
      </div>
      <label className="block">Araç kapsamı<select className={field} value={scope} onChange={e => setScope(e.target.value as Scope)}>
        {Object.entries(scopes).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select></label>
      {scope === 'custom' && <>
        <Choices path={path + '&catalog=brands'} label="Marka ara" selected={brands} onChange={changeBrands} />
        <p className="text-sm">Model seçmezseniz markanın tüm modelleri geçerlidir.</p>
        {brands.map(brand => <div key={brand} className="rounded-xl border border-th-border/40 p-3">
          <button type="button" aria-expanded={expanded === brand} className="min-h-11 w-full text-left break-words"
            onClick={() => expand(expanded === brand ? '' : brand)}>
            {brand} · {modelsFor(models, brand).join(', ') || 'Tüm modeller'}
          </button>
          {expanded === brand && <>
            <button type="button" className={secondary} onClick={() => setModels({...models, [brand]: []})}>Tüm modeller</button>
            <Choices path={path + '&catalog=models&brand=' + encodeURIComponent(brand)} label={brand + ' model ara'}
              selected={modelsFor(models, brand)} onChange={values => setModels({...models, [brand]: values})} />
          </>}
        </div>)}
      </>}
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button className={btn} disabled={!available || categories.loading}>{busy ? 'Kaydediliyor…' : 'Kaydet'}</button>
        <button type="button" className={secondary} onClick={cancel}>Vazgeç</button>
      </div>
    </fieldset>
  </form>
}

export default function ServiceDiscounts({ id }: { id: number }) {
  if (!Number.isSafeInteger(id) || id <= 0) return null
  return <BusinessDiscounts key={id} id={id} />
}

function BusinessDiscounts({ id }: { id: number }) {
  const path = '/api/user/service-discounts?serviceId=' + id
  const list = useRows<Discount>(path)
  const [editing, edit] = useState<Discount | null>()
  const [busy, setBusy] = useState(false)
  const [notice, notify] = useState('')
  const [error, fail] = useState('')
  const writing = useRef(false)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [])
  async function write(row: Discount | null, data?: object) {
    if (writing.current) return
    if (!data && !confirm('“' + row?.title + '” indirimi silinsin mi?')) return
    writing.current = true
    setBusy(true)
    fail('')
    notify('')
    try {
      const method = !data ? 'DELETE' : row ? 'PUT' : 'POST'
      const payload = !data ? undefined : { data: row ? data : { ...data, service: id } }
      await api(path + (row ? '&id=' + row.id : ''), method, payload)
      edit(undefined)
      notify(data ? 'İndirim kaydedildi.' : 'İndirim silindi.')
      list.refresh()
    } catch (err) {
      fail(message(err))
    } finally {
      writing.current = false
      setBusy(false)
    }
  }
  function open(row: Discount | null | undefined) {
    fail('')
    notify('')
    edit(row)
  }
  return <section id="indirimler" tabIndex={-1} data-business-section className={panel + ' scroll-mt-24'}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-bold">Servis indirimleri</h2>
      <button type="button" className={secondary} disabled={busy || list.loading} onClick={list.refresh}>Yenile</button>
      {editing === undefined && <button type="button" className={btn} disabled={busy} onClick={() => open(null)}>Yeni indirim</button>}
    </div>
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
    {editing !== undefined && <Editor row={editing} path={path} busy={busy} cancel={() => open(undefined)} save={data => write(editing,data)} />}
    {list.error && <Retry {...list} />}
    {list.loading && <p role="status">İndirimler yükleniyor…</p>}
    {!list.loading && !list.error && list.items?.length === 0 && <p>Henüz indirim oluşturmadınız.</p>}
    {!list.loading && !list.error && list.items?.map(row => <article className={panel + ' relative break-words'} key={row.id}>
      <div className="flex flex-wrap justify-between gap-2"><h3 className="min-w-0 font-semibold">{row.title}</h3>
        <span>{status(row,now)}</span></div>
      {row.description && <p>{row.description}</p>}
      <p>{row.category && typeof row.category === 'object' && row.category.name + ' · '}{row.discount_type === 'percentage' ? '%' + row.discount_value : amount(Number(row.discount_value))}
        {row.is_featured && ' · Öne çıkan'}</p>
      <p>{dateLabel(row.start_date)} – {dateLabel(row.end_date)}</p>
      <p className="text-sm text-th-fg-sub">{row.views || 0} görüntüleme · {row.clicks || 0} tıklama</p>
      <p>{row.vehicle_filter_type === 'custom' ? row.applicable_brands?.map(b => b + ' (' + (modelsFor(row.applicable_models, b).join(', ') || 'Tüm modeller') + ')').join(' · ') : scopes[row.vehicle_filter_type ?? 'all']}</p>
      <div className="flex gap-2">
        <button type="button" className={secondary + ' enabled:after:absolute enabled:after:inset-0 enabled:after:rounded-2xl enabled:after:content-[""]'} disabled={busy || editing !== undefined} onClick={() => open(row)}>Düzenle</button>
        <button type="button" className={secondary + ' relative'} disabled={busy || editing !== undefined} onClick={() => write(row)}>Sil</button>
      </div>
    </article>)}
  </section>
}
