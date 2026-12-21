'use client'
import { useEffect, useState, FormEvent, useCallback } from 'react'
import Image from 'next/image'
import ServiceDiscounts from './ServiceDiscounts'
import { api, token, panel, field, mobileButton as btn } from '@/lib/mobil'
import { SERVICE_LABELS } from '@/lib/washCatalog'
import { CAMPAIGN_TYPES, canAddCampaignService, campaignTime, CampaignInput, campaignStatus, campaignDay, campaignPayload, campaignPrices, defaultCampaignDates, galleryAfterAdd, mediaList, mediaUrl, pricingForAll, editedPricing, withoutServiceDraft, pricingWithout, profilePayload, upperTr, validateCampaign, workingHoursPayload } from '@/lib/businessRules'
const days = {
  monday: 'Pazartesi',
  tuesday: 'Salı',
  wednesday: 'Çarşamba',
  thursday: 'Perşembe',
  friday: 'Cuma',
  saturday: 'Cumartesi',
  sunday: 'Pazar',
}
const perks = {
  has_waiting_room: 'Bekleme salonu',
  has_tea_coffee: 'Çay ve kahve',
  has_wifi: 'Wi-Fi',
  has_tv: 'TV',
  has_ac: 'Klima',
  has_toilet: 'Tuvalet',
  has_parking: 'Otopark',
  accepts_online_payment: 'Online ödeme',
  accepts_credit_card: 'Kredi kartı',
  has_valet_service: 'Vale',
  accepts_walk_in: 'Randevusuz kabul',
}
type Service = Partial<Record<keyof typeof perks, boolean>> & {
  name: string
  service_type?: string
  location: string
  phone: string
  latitude?: number | null
  longitude?: number | null
  ProfilePicture?: unknown
  gallery?: unknown
  categories?: { data?: { id: number }[] } | { id: number }[]
  available: boolean
  is_open_24_7: boolean
  working_hours: Record<string, { open: string; close: string; closed: boolean }>
  car_wash_pricing: Record<string, Record<string, { price: number; duration: number; active: boolean }>>
}
type Promo = { views?: number; clicks?: number; conversions?: number; thumbnail_image?: {id:number; url?:string}; id: number; title: string; is_active: boolean; description?: string; terms_conditions?: string; discount_type?: string; discount_value?: number; start_date?: string; end_date?: string; applicable_car_wash_services?: string[]; campaign_type?: string; loyalty_wash_count?: number; happy_hours_days?: string[]; happy_hours_start?: string; happy_hours_end?: string; story_background_key?: string; story_overlay_color?: string; story_font_color?: string; story_images?: { id: number; url?: string }[] }
function WorkingHours({ data, busy, save }: { data: Service; busy: boolean; save: (payload: object) => Promise<boolean> }) {
  const [always, setAlways] = useState(data.is_open_24_7 === true)
  const [week, setWeek] = useState(() => Object.entries(days).map(([key, label]) => {
    const day = data.working_hours?.[key]
    return {
      key, label, closed: day?.closed === true,
      open: day?.open?.slice(0, 5) || '09:00',
      close: day?.close?.slice(0, 5) || '18:00',
    }
  }))
  function update(key: string, patch: Partial<Pick<typeof week[number], 'closed' | 'open' | 'close'>>) {
    setWeek(current => current.map(day => day.key === key ? { ...day, ...patch } : day))
  }
  function copyMonday() {
    const { open, close, closed } = week[0]
    setWeek(week.map(day => ({ ...day, open, close, closed })))
  }
  let payload: object | undefined
  let error = ''
  try {
    payload = always ? { is_open_24_7: true } : { is_open_24_7: false, working_hours: workingHoursPayload(week) }
  } catch (err) {
    error = (err as Error).message
  }
  return (
    <form className="space-y-3" onSubmit={e => {
      e.preventDefault()
      if (payload) void save(payload)
    }}>
      <label><input type="checkbox" name="always" checked={always} onChange={e => setAlways(e.target.checked)} /> 7/24 açık</label>
      {!always && <>
        <p>En az bir gün açık olmalı. Gece yarısını aşan saatler desteklenir (örn. 22:00 – 01:00).</p>
        <button type="button" className="underline" onClick={copyMonday}>Pazartesi saatlerini tüm günlere uygula</button>
        {week.map(({ key, label, closed, open, close }) => (
          <div key={key}>
            <label>{label} <input type="checkbox" name={key} checked={closed} onChange={e => update(key, { closed: e.target.checked })} /> Kapalı</label>
            {!closed && <div className="grid grid-cols-2 gap-2">
              <input className={field + ' min-w-0'} type="time" aria-label={label + ' açılış'} name={key + 'Start'}
                value={open} onChange={e => update(key, { open: e.target.value })} />
              <input className={field + ' min-w-0'} type="time" aria-label={label + ' kapanış'} name={key + 'End'}
                value={close} onChange={e => update(key, { close: e.target.value })} />
            </div>}
          </div>
        ))}
      </>}
      {error && <p role="alert">{error}</p>}
      <button disabled={busy || !payload} className={btn}>Kaydet</button>
    </form>
  )
}

export default function Settings({ id }: { id: number }) {
  const [promoMessage, setPromoMessage] = useState('')
  const [promoError, setPromoError] = useState(false)
  const [data, set] = useState<Service>(),
    [msg, notice] = useState(''),
    [busy, lock] = useState(false),
    [promos, list] = useState<Promo[]>([]),
    [type, change] = useState('otomobil'),
    [kind, pick] = useState('first_wash'),
    [version, bump] = useState(0), [editing, edit] = useState<Promo | null>(null), [preview,setPreview] = useState<{keys:string[];type:string;value:number;title:string;description:string}>({keys:[],type:"percentage",value:0,title:"",description:""}), [story, setStory] = useState({bg:"",overlay:"#5A5A5A",font:"white"}), [geo, setGeo] = useState<{ lat: string; lng: string } | null>(null), [draft, setDraft] = useState<Record<string, { price?: string; duration?: string }>>({})
  const [catList, setCatList] = useState<{ id: number; name: string }[]>([]), [catSel, setCatSel] = useState<number[] | null>(null)
  useEffect(() => { fetch('/api/categories').then((r) => r.json()).then((r) => setCatList((Array.isArray(r) ? r : r.data || r.categories || []).filter((c: { category_type?: string | null }) => c.category_type === 'car_wash'))).catch(() => {}) }, [])
  const savedCats = (() => { const c = data?.categories as { data?: { id: number }[] } | { id: number }[] | undefined; const list = Array.isArray(c) ? c : c?.data || []; return list.map((x) => x.id) })()
  const chosenCats = catSel ?? savedCats
  const vehicleTypes = ['otomobil', 'suv', 'minibus', 'pickup']
  const path = 'services/' + id,
    offers = 'wash-home-campaigns/my-service'
  const refresh = useCallback(async () => {
    const r = await api(path)
    const service = r.data?.attributes || r.data || r
    set(service)
    if (service.service_type && service.service_type !== 'car_wash') {
      edit(null)
      list([])
      setPromoError(false)
      return
    }
    try {
      const a = await api('business-campaigns/' + id)
      setPromoError(false)
      list((a.data || []).map((v: Promo & { attributes?: Promo; service?: {id:number} }) => ({ ...v, ...v.attributes })).filter((v: {service?: {id?:number;data?:{id:number}}})=>Number(v.service?.id || v.service?.data?.id)===id))
    } catch (e) {
      list([])
      setPromoError(true)
      notice((e as Error).message)
    }
  }, [path, id])
  useEffect(() => {
    refresh().catch((e) => notice(e.message))
  }, [refresh])
  async function save(data: object | (() => Promise<object>), url = path, method = 'PUT', question = 'Değişiklikleri kaydetmek istiyor musunuz?') {
    if (busy || (question && !confirm(question))) return false
    lock(true)
    setPromoMessage('')
    try {
      const payload = typeof data === 'function' ? await data() : data
      await api(url, method, method === 'DELETE' ? undefined : method === 'PATCH' ? {} : { data: payload })
      notice('Kaydedildi')
      await refresh().catch(() => notice('Kaydedildi. Güncel bilgiler alınamadı, sayfayı yenileyin.'))
      bump((n) => n + 1)
      return true
    } catch (e) {
      if (url.startsWith(offers)) setPromoMessage((e as Error).message)
      notice((e as Error).message)
      return false
    } finally {
      lock(false)
    }
  }
  async function upload(file: File) {
    const body = new FormData()
    body.append('files', file)
    const response = await fetch('/api/mobil?path=story-upload', { method: 'POST', headers: { Authorization: 'Bearer ' + token() }, body })
    const result = await response.json()
    if (!response.ok || !result[0]?.id) throw Error(result.message || 'Görsel yüklenemedi')
    return result[0].id as number
  }
  async function photos(files: File[], current: { id: number }[]) {
    if (!files.length) return
    if (files.length > 6) return notice('En fazla 6 fotoğraf seçebilirsiniz')
    lock(true)
    try {
      const added: number[] = []
      for (const file of files) added.push(await upload(file))
      lock(false)
      await save({ gallery: galleryAfterAdd(current, added) }, path, 'PUT', '')
    } catch (e) {
      notice((e as Error).message)
      lock(false)
    }
  }
  // Wait for the asynchronous form data before following an owner profile link.
  const ready = !!data
  useEffect(() => {
    if (!ready) return
    const openTarget = () => {
      const target = document.getElementById(window.location.hash.slice(1))
      if (!target?.hasAttribute('data-business-section')) return
      if (target instanceof HTMLDetailsElement) target.open = true
      target.scrollIntoView({ block: 'start', behavior: 'instant' })
      target.focus({ preventScroll: true })
    }
    openTarget()
    window.addEventListener('hashchange', openTarget)
    return () => window.removeEventListener('hashchange', openTarget)
  }, [ready])

  function form(section: string, title: string, children: React.ReactNode, submit: (f: FormData) => unknown) {
    return (
      <details id={section} tabIndex={-1} data-business-section className={panel + " scroll-mt-24"}>
        <summary className="font-bold cursor-pointer">{title}</summary>
        <form
          key={version}
          className="space-y-3"
          onSubmit={async (e: FormEvent<HTMLFormElement>) => {
            e.preventDefault()
            try {
              await submit(new FormData(e.currentTarget))
            } catch (err) {
              notice((err as Error).message)
            }
          }}
        >
          {children}
          <button disabled={busy} className={btn}>
            Kaydet
          </button>
        </form>
      </details>
    )
  }
  async function changePricing(key: string, label: string, action: 'apply' | 'remove' | 'save') {
    if (!data || busy) return
    const current = data.car_wash_pricing
    const ref = (action === 'apply' ? 'otomobil' : type) + '.' + key
    try {
      const edited = action === 'remove' ? pricingWithout(current, key) : editedPricing(current, draft, SERVICE_LABELS, ref)
      const pricing = action === 'apply' ? pricingForAll(edited, key, vehicleTypes) : edited
      const question = action === 'remove'
        ? `“${label}” hizmetini kaldırmak istediğinize emin misiniz? Bu hizmet için girilen tüm fiyatlar silinecek.`
        : action === 'apply' ? `Otomobil fiyatı (${pricing[key].otomobil.price} TL) tüm araç tiplerine uygulanacak. Onaylıyor musunuz?` : ''
      if (await save({ car_wash_pricing: pricing }, path, 'PUT', question)) {
        setDraft(previous => {
          if (action !== 'save') return withoutServiceDraft(previous, key)
          const remaining = { ...previous }
          delete remaining[ref]
          return remaining
        })
      }
    } catch (err) {
      notice((err as Error).message)
    }
  }

  function priceSummary(keys:string[], discountType:string, value:number) {
    return campaignPrices(data?.car_wash_pricing, keys, discountType, value, SERVICE_LABELS)
  }
  if (!data) return <p>{msg || 'İşletme yükleniyor…'}</p>
  return (
    <>
      <p role="status" className="sticky top-16 bg-th-bg">
        {busy ? 'Kaydediliyor…' : msg}
      </p>
      {editing && <section className={panel}><h2>{editing.id===0?'Yeni kampanya':'Kampanya düzenle'}</h2>
      <form key={editing.id} className="space-y-2" onChange={e => {
        const t = e.target as unknown as HTMLInputElement
        if (t.name === 'title') t.value = upperTr(t.value)
        const f = new FormData(e.currentTarget)
        const keys = f.getAll('services').map(String)
        if (t.name === 'services' && t.checked && !canAddCampaignService(editing.campaign_type, keys.length - 1)) {
          t.checked = false
          notice('En fazla 3 hizmet seçebilirsiniz')
          return
        }
        if (t.name === 'services' || t.name === 'campaign_type') notice('')
        setPreview({ keys, type: String(f.get('discount_type')), value: Number(f.get('discount_value') || 0),
          title: String(f.get('title')), description: String(f.get('description')) })
      }} onSubmit={async e => {
        e.preventDefault(); const f = new FormData(e.currentTarget); const image = f.get('story_file'); const hasImage = image instanceof File && image.size > 0
        const input: CampaignInput = { id: editing.id, campaign_type: editing.campaign_type || 'first_wash', title: String(f.get('title') || ''), description: String(f.get('description') || ''), terms_conditions: String(f.get('terms_conditions') || ''), discount_type: String(f.get('discount_type')), discount_value: Number(f.get('discount_value')), from: String(f.get('from')), to: String(f.get('to')), services: f.getAll('services').map(String), loyalty_count: String(f.get('loyalty_count') || ''), happy_days: f.getAll('happy_days').map(String), happy_start: String(f.get('happy_start') || ''), happy_end: String(f.get('happy_end') || ''), hasStory: hasImage || !!f.get('story_background_key') || (editing.id !== 0 && (!!editing.story_background_key || !!editing.story_images?.length)), savedStart: editing.id === 0 ? undefined : editing.start_date, savedEnd: editing.id === 0 ? undefined : editing.end_date }
        const error = validateCampaign(input, data.car_wash_pricing); if (error) { notice(error); return }
        const saved = await save(async () => {
          const campaign = campaignPayload(input, data.car_wash_pricing, id)
          if (hasImage) return { ...campaign, story_images: [await upload(image)], story_background_key: null }
          const background = f.get('story_background_key')
          return background ? {
            ...campaign, story_background_key: background,
            story_overlay_color: f.get('story_overlay_color'), story_font_color: f.get('story_font_color'),
          } : campaign
        }, editing.id ? offers + '/' + editing.id : offers, editing.id ? 'PUT' : 'POST')
        if (saved) edit(null)
      }}><label>Kampanya türü<select className={field} name="campaign_type" value={editing.campaign_type} onChange={e=>edit({...editing,campaign_type:e.target.value})}>
        {editing.campaign_type === 'discount' && <option value="discount">Eski indirim</option>}
        {CAMPAIGN_TYPES.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>Başlık (büyük harf, en fazla 35)<input className={field} name="title" required maxLength={35} defaultValue={upperTr(editing.title)}/></label><label>Açıklama (en fazla 80)<textarea className={field} name="description" maxLength={80} defaultValue={editing.description}/></label><label>Koşullar<textarea className={field} name="terms_conditions" defaultValue={editing.terms_conditions}/></label><select className={field} name="discount_type" defaultValue={editing.discount_type || 'percentage'}><option value="percentage">Yüzde</option><option value="fixed_amount">Sabit tutar (TL)</option></select><input className={field} name="discount_value" type="number" min="0.01" step="0.01" required defaultValue={editing.discount_value}/><label>Başlangıç<input className={field} name="from" type="date" required min={editing.id===0?defaultCampaignDates().from:undefined} defaultValue={campaignDay(editing.start_date)}/></label><label>Bitiş<input className={field} name="to" type="date" required defaultValue={campaignDay(editing.end_date)}/></label>{Object.entries(SERVICE_LABELS).map(([k,v])=><label className="block" key={k}><input type="checkbox" name="services" value={k} defaultChecked={editing.applicable_car_wash_services?.includes(k)}/> {v}</label>)}<p>{editing.campaign_type==='vip_package'?'Tüm hizmetleri seçebilirsiniz.':preview.keys.length > 3 ? 'Mevcut seçimler korunur. Yeni hizmet eklemek için seçimi 3’ün altına indirin.' : 'En fazla 3 hizmet seçebilirsiniz.'}</p>{editing.campaign_type === 'loyalty' && <label>Kaçıncı yıkamada indirim?<input name="loyalty_count" className={field} type="number" min="1" step="1" required defaultValue={editing.loyalty_wash_count || 5}/></label>}
      <fieldset hidden={editing.campaign_type !== 'happy_hours'} disabled={editing.campaign_type !== 'happy_hours'}><legend>Fırsat saatleri</legend>{Object.entries(days).map(([k,v])=><label className="block" key={k}><input type="checkbox" name="happy_days" value={k} defaultChecked={editing.happy_hours_days?.includes(k)}/> {v}</label>)}<input className={field} aria-label="Baslangic saati" type="time" name="happy_start" required defaultValue={campaignTime(editing.happy_hours_start, '10:00')}/><input className={field} aria-label="Bitis saati" type="time" name="happy_end" required defaultValue={campaignTime(editing.happy_hours_end, editing.id ? '10:00' : '14:00')}/></fieldset>
      <fieldset className="space-y-2"><legend>Story tasarımı</legend><div>{priceSummary(preview.keys,preview.type,preview.value).map(r=><p key={r.key}>{r.name}: <s>{r.original} TL</s> <strong>{r.discounted} TL</strong></p>)}</div><label>Ozel gorsel (5 MB)<input className={field} type="file" name="story_file" accept="image/jpeg,image/png,image/webp"/></label><div className="grid grid-cols-5 gap-2">{Array.from({length:10},(_,i)=><button type="button" key={i} aria-label={'Arka plan '+(i+1)} aria-pressed={story.bg==='bg_'+(i+1)} onClick={()=>setStory(v=>({...v,bg:'bg_'+(i+1)}))} className="rounded overflow-hidden border-2" style={{borderColor:story.bg==='bg_'+(i+1)?'#ffc507':'transparent'}}><Image alt={'Arka plan '+(i+1)} width={90} height={160} src={'/discount-backgrounds/'+(i+1)+'.webp'} className="w-full aspect-[9/16] object-cover"/></button>)}</div>{/^bg_(10|[1-9])$/.test(story.bg)&&<div className="relative mx-auto w-full max-w-[240px] aspect-[9/16] rounded-xl overflow-hidden bg-cover bg-center" style={{backgroundImage:'url(/discount-backgrounds/'+story.bg.slice(3)+'.webp)',color:story.font==='white'?'#FFFFFF':'#5A5A5A'}}><div className="absolute inset-0 opacity-50" style={{backgroundColor:story.overlay}}/><div className="relative h-full flex flex-col items-center justify-center text-center p-4 gap-4"><strong>{data.name}</strong><h3 className="text-xl font-bold">{preview.title}</h3><strong className="text-4xl">{preview.type==='fixed_amount'?preview.value+' TL':'%'+preview.value}</strong><p>{preview.description}</p>{priceSummary(preview.keys,preview.type,preview.value).map(r=><div key={r.key} className="text-xs"><span>{r.name}</span> <s>{r.original} TL</s> <strong>{r.discounted} TL</strong></div>)}</div></div>}<label>Arka plan<select className={field} name="story_background_key" value={story.bg} onChange={e=>setStory(v=>({...v,bg:e.target.value}))}><option value="">Mevcut görseli koru</option>{Array.from({length:10},(_,i)=><option key={i} value={'bg_'+(i+1)}>Arka plan {i+1}</option>)}</select></label><label>Katman<select className={field} name="story_overlay_color" value={story.overlay} onChange={e=>setStory(v=>({...v,overlay:e.target.value}))}><option value="#5A5A5A">Koyu</option><option value="#FFFFFF">Açık</option></select></label><label>Yazı rengi<select className={field} name="story_font_color" value={story.font} onChange={e=>setStory(v=>({...v,font:e.target.value}))}><option value="white">Beyaz</option><option value="dark">Koyu</option></select></label></fieldset><button className={btn} disabled={busy}>Kaydet</button><button type="button" onClick={()=>edit(null)}>Kapat</button></form></section>}
      {form(
        'bilgiler',
        'Servis Bilgileri',
        <>
          <label>
            İşletme adı
            <input required name="name" defaultValue={data.name} className={field} />
          </label>
          <label>
            Adres
            <input required name="location" defaultValue={data.location} className={field} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label>
              Enlem
              <input key={'lat' + (geo?.lat ?? '')} name="latitude" type="number" step="any" defaultValue={geo?.lat ?? data.latitude ?? ''} className={field} />
            </label>
            <label>
              Boylam
              <input key={'lng' + (geo?.lng ?? '')} name="longitude" type="number" step="any" defaultValue={geo?.lng ?? data.longitude ?? ''} className={field} />
            </label>
          </div>
          <button
            type="button"
            className={btn}
            onClick={() => {
              if (!navigator.geolocation) return notice('Tarayıcınız konum desteklemiyor.')
              navigator.geolocation.getCurrentPosition(
                (p) => setGeo({ lat: String(p.coords.latitude), lng: String(p.coords.longitude) }),
                () => notice('Konum alınamadı. Konum iznini kontrol edin.'),
              )
            }}
          >
            Konumumu kullan
          </button>
          <label>
            Telefon (Örnek: 532 123 45 67)
            <input name="phone" defaultValue={data.phone} className={field} />
          </label>
          <fieldset>
            <legend>Hizmet kategorileri</legend>
            {catList.map((c) => (
              <label key={c.id} className="mr-3 inline-block">
                <input type="checkbox" checked={chosenCats.includes(c.id)} onChange={(e) => setCatSel(e.target.checked ? [...chosenCats, c.id] : chosenCats.filter((x) => x !== c.id))} /> {c.name}
              </label>
            ))}
          </fieldset>
          <label className="block">
            <input
              name="available"
              type="checkbox"
              defaultChecked={data.available}
              onChange={(e) => {
                if (!e.target.checked && !confirm('Randevuya kapat: Siz yeniden açana kadar müşteriler işletmenize randevu alamaz. Mevcut randevularınız etkilenmez.')) e.target.checked = true
              }}
            />{' '}
            Randevu kabul ediyorum
          </label>
        </>,
        async (f) => {
          const location = String(f.get('location') || '').trim()
          let latitude = String(f.get('latitude') || '').trim()
          let longitude = String(f.get('longitude') || '').trim()
          if ((!latitude || !longitude) && location) {
            notice('Adres konumu aranıyor…')
            const geoResponse = await fetch('/api/geocode?q=' + encodeURIComponent(location), { cache: 'no-store' })
              .catch(() => { throw Error('Adres konumu alınamadı. Konumunuzu seçin veya koordinatları girin.') })
            const geoResult = await geoResponse.json().catch(() => ({}))
            if (!geoResponse.ok || geoResult.latitude == null || geoResult.longitude == null) {
              notice(geoResult.message || 'Adres konumu alınamadı.')
              return
            }
            latitude = String(geoResult.latitude)
            longitude = String(geoResult.longitude)
          }
          await save({
            ...profilePayload({ name: String(f.get('name') || ''), location, phone: String(f.get('phone') || ''), latitude, longitude }, data),
            available: f.has('available'),
            categories: chosenCats,
          })
        },
      )}
      <section className={panel}>
        <h2 className="font-bold">Fotoğraflar</h2>
        {mediaList(data.ProfilePicture).map((m) => (
          <Image key={m.id} alt="Kapak fotoğrafı" width={800} height={600} unoptimized src={mediaUrl(m)} className="w-full max-w-xs aspect-[4/3] object-cover rounded-xl" />
        ))}
        <label>
          Kapak fotoğrafı (JPEG, PNG, WebP, 5 MB)
          <input
            className={field}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              lock(true)
              try {
                const uploaded = await upload(file)
                lock(false)
                await save({ ProfilePicture: uploaded }, path, 'PUT', '')
              } catch (err) {
                notice((err as Error).message)
                lock(false)
              }
            }}
          />
        </label>
        {mediaList(data.ProfilePicture).length > 0 && (
          <button type="button" disabled={busy} onClick={() => save({ ProfilePicture: null }, path, 'PUT', 'Profil fotoğrafınızı kaldırmak istediğinizden emin misiniz?')}>
            Kapak fotoğrafını kaldır
          </button>
        )}
        <h3 className="font-bold">Galeri ({mediaList(data.gallery).length}/30)</h3>
        <div className="grid grid-cols-3 gap-2">
          {mediaList(data.gallery).map((m) => (
            <div key={m.id} className="space-y-1">
              <Image alt="Galeri fotoğrafı" width={400} height={400} unoptimized src={mediaUrl(m)} className="w-full aspect-square object-cover rounded-xl" />
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  save(
                    { gallery: mediaList(data.gallery).filter((g) => g.id !== m.id).map((g) => g.id) },
                    path,
                    'PUT',
                    'Bu fotoğrafı galeriden kaldırmak istediğinizden emin misiniz?',
                  )
                }
              >
                Kaldır
              </button>
            </div>
          ))}
        </div>
        <label>
          Galeriye fotoğraf ekle (en fazla 6 seçim)
          <input
            className={field}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={(e) => {
              const files = Array.from(e.target.files || [])
              e.target.value = ''
              photos(files, mediaList(data.gallery))
            }}
          />
        </label>
      </section>
      {form(
        'fiyatlar',
        'Hizmetler ve Fiyatlar',
        <>
          <select aria-label="Fiyatlandırılacak araç tipi" disabled={busy} className={field} value={type} onChange={(e) => change(e.target.value)}>
            {vehicleTypes.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <p>Fiyat (₺) ve süre (dk). Fiyat girilen hizmet aktif olur; fiyatı 0 olan pasif kalır.</p>
          <div>
            {Object.entries(SERVICE_LABELS).map(([k, v]) => {
              const p = data.car_wash_pricing?.[k]?.[type],
                d = draft[type + '.' + k] || {},
                has = !!data.car_wash_pricing?.[k] && Object.keys(data.car_wash_pricing[k]).length > 0
              return (
                <div key={k} className="grid grid-cols-[minmax(0,1fr)_5rem_5rem] gap-2 border-b border-th-border/20 py-3 items-center">
                  <span>
                    {v} {p?.active ? '(aktif)' : ''}
                  </span>
                  <input
                    disabled={busy}
                    aria-label={v + ' fiyat'}
                    className={field}
                    type="number"
                    step=".01"
                    min="0"
                    value={d.price ?? (p?.price ?? '')}
                    onChange={(e) => setDraft((o) => ({ ...o, [type + '.' + k]: { ...o[type + '.' + k], price: e.target.value } }))}
                  />
                  <input
                    disabled={busy}
                    aria-label={v + ' dakika'}
                    className={field}
                    type="number"
                    min="1"
                    value={d.duration ?? (p?.duration ?? '')}
                    onChange={(e) => setDraft((o) => ({ ...o, [type + '.' + k]: { ...o[type + '.' + k], duration: e.target.value } }))}
                  />
                  <span className="col-span-3 flex flex-wrap gap-3 text-sm">
                    {draft[type + '.' + k] && (
                      <button type="button" disabled={busy} onClick={() => changePricing(k, v, 'save')}>Fiyatı kaydet</button>
                    )}
                    {(has || draft['otomobil.' + k]) && (
                      <button type="button" disabled={busy} onClick={() => changePricing(k, v, 'apply')}>Tümüne uygula</button>
                    )}
                    {has && (
                      <button type="button" disabled={busy} onClick={() => changePricing(k, v, 'remove')}>Sil</button>
                    )}
                  </span>
                </div>
              )
            })}
          </div>
        </>,
        () => {
          const car_wash_pricing = editedPricing(data.car_wash_pricing, draft, SERVICE_LABELS)
          save({ car_wash_pricing }).then((ok) => ok && setDraft({}))
        },
      )}
      {form(
        'imkanlar',
        'Servis İmkanları',
        Object.entries(perks).map(([k, v]) => (
          <label key={k} className="block">
            <input type="checkbox" name={k} defaultChecked={data[k as keyof typeof perks]} /> {v}
          </label>
        )),
        (f) => save(Object.fromEntries(Object.keys(perks).map((k) => [k, f.has(k)]))),
      )}
      <details id="saatler" tabIndex={-1} data-business-section className={panel + " scroll-mt-24"}>
        <summary className="font-bold cursor-pointer">Çalışma Saatleri</summary>
        <WorkingHours key={version} data={data} busy={busy} save={save} />
      </details>
      {data.service_type && data.service_type !== 'car_wash' ? <ServiceDiscounts id={id} /> :
      <section id="indirimler"  tabIndex={-1} data-business-section className={panel + " scroll-mt-24"}><h2>Servis indirimleri</h2>
          {promoMessage && <p role="status">{promoMessage}</p>}
          {promoError && <p role="alert">İndirimler alınamadı. <button type="button" disabled={busy} onClick={() => refresh().catch(e => notice(e.message))}>Yeniden dene</button></p>}
          {promos.map(c => {
            const image = c.thumbnail_image || c.story_images?.[0]
            const status = campaignStatus(c)
            const amount = Number(c.discount_value || 0).toLocaleString('tr-TR')
            return (
              <article key={c.id} aria-label={c.title} className="space-y-2 rounded-xl border border-th-border/20 p-3">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span>{c.campaign_type === 'discount' ? 'Eski indirim' : CAMPAIGN_TYPES.find(([key]) => key === c.campaign_type)?.[1] || 'Genel İndirim'}</span>
                  <strong className={status === 'Aktif' ? 'text-brand-500' : 'text-th-fg-sub'}>{status}</strong>
                </div>
                <h3 className="break-words font-bold">{c.title}</h3>
                {c.campaign_type === 'discount' && <p>Türü değiştirmediğiniz sürece eski indirim türü korunur.</p>}
                <p className="break-words text-sm text-th-fg-sub">{c.description || 'Açıklama yok'}</p>
                <div className="flex flex-wrap items-center gap-3">
                  <strong>{c.discount_type === 'percentage' ? '%' + amount : amount + ' TL'} indirim</strong>
                  {c.end_date && <span>Son gün {new Date(c.end_date).toLocaleDateString('tr-TR', {day:'2-digit',month:'short'})}</span>}
                  {image?.url && <Image alt="" width={48} height={48} unoptimized src={mediaUrl(image)} className="rounded-lg object-cover" />}
                </div>
                <p className="text-xs text-th-fg-sub">{c.views || 0} görüntüleme · {c.clicks || 0} tıklama · {c.conversions || 0} dönüşüm</p>
                <div className="flex flex-wrap items-center gap-3">
              <button type="button" disabled={busy} onClick={() => {edit({...c,campaign_type: c.campaign_type === 'discount' || CAMPAIGN_TYPES.some(([k]) => k === c.campaign_type) ? c.campaign_type : 'vip_package'});setPreview({keys:c.applicable_car_wash_services||[],type:c.discount_type||"percentage",value:Number(c.discount_value||0),title:c.title,description:c.description||""});setStory({bg:c.story_background_key || "",overlay:c.story_overlay_color || "#5A5A5A",font:c.story_font_color || "white"})}}>Düzenle</button>
                  <button type="button" disabled={busy} onClick={async () => {
                    if (await save({}, offers + '/' + c.id + '/toggle-active', 'PATCH', ''))
                      setPromoMessage(c.is_active ? 'İndirim geçici olarak durduruldu.' : 'İndirim aktifleştirildi.')
                  }}>{c.is_active ? 'Durdur' : 'Başlat'}</button>
                  <button type="button" disabled={busy} onClick={async () => {
                    if (await save({}, offers + '/' + c.id, 'DELETE', '“' + c.title + '” indirimini silmek istediğinize emin misiniz?')) {
                      if (editing?.id === c.id) edit(null)
                      setPromoMessage('İndirim başarıyla silindi.')
                    }
                  }}>Sil</button>
                </div>
              </article>
            )
          })}
          <select className={field} value={kind} onChange={e=>pick(e.target.value)}>{CAMPAIGN_TYPES.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><button type="button" className={btn} onClick={()=>{const dates=defaultCampaignDates();edit({id:0,title:'',is_active:true,campaign_type:kind,discount_type:'percentage',start_date:dates.from,end_date:dates.to});setPreview({keys:[],type:'percentage',value:0,title:'',description:''});setStory({bg:'bg_1',overlay:'#5A5A5A',font:'white'})}}>Yeni kampanya</button></section>}
    </>
  )
}
