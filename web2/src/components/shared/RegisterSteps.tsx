'use client'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Loader2 } from '@/components/icons'
import { IonAlertCircle, IonCamera, IonChevronDown, MciCalendar, MciCar, MciCarSide } from '@/components/icons/mobil'
import { AVATAR_TYPES, FUEL_TYPES, avatarError, vehicleError, vehiclePayload } from '@/lib/profileRules'
import { digitsOnly, modelYears, plateMaxLength, platePlaceholder, plateUpper, postRegisterError } from '@/lib/vehicleRules'

/* ------------------------------------------------------------------ */
/*  Window words of the app, each one read from the mobile source      */
/* ------------------------------------------------------------------ */

/** Onboarding.tsx:4006-4007 (sign-up) and CompleteGoogleProfile.tsx:393-394 (social sign-up). */
export const WELCOME = {
  register: { title: 'Kayıt tamamlandı!', message: 'Bir sonraki adıma yönlendiriliyorsun.' },
  social: { title: 'Kayıt tamamlandı.', message: 'Hesabınız oluşturuldu, yönlendiriliyorsunuz...' },
} as const
/** SignIn.tsx:389-394: the window before the business check and the redirect. */
export const LOGIN_SUCCESS = { title: 'Giriş yapıldı.', message: 'Hoş geldiniz, yönlendiriliyorsunuz...' }
/** Window titles of a refused sign-in (SignIn.tsx:425) and a dropped connection (SignIn.tsx:435). */
export const LOGIN_FAILED = 'Giriş Başarısız'
export const LOGIN_OFFLINE = 'Bağlantı Hatası'
export const PHOTO_FAILED = 'Profil fotoğrafı yüklenemedi; daha sonra profil sayfasından ekleyebilirsiniz.'

/* ------------------------------------------------------------------ */
/*  Profile photo (Onboarding.tsx:1380-1394, 1794-1834, 3271-3283)     */
/* ------------------------------------------------------------------ */

/**
 The photo of a new account: uploaded once the account exists, then set as its avatar, as Onboarding.tsx:1794-1834
 (POST /upload, then PUT /users/:id { avatar }). /api/user/avatar does both. False on any failure; the account stays.
 */
export async function uploadRegisterPhoto(jwt: string, file: File): Promise<boolean> {
  const body = new FormData()
  body.append('files', file)
  try {
    const res = await fetch('/api/user/avatar', { method: 'POST', headers: { Authorization: 'Bearer ' + jwt }, body })
    return res.ok && (await res.json().catch(() => null))?.success === true
  } catch {
    return false
  }
}

/** "Fotoğraf Ekle" of the optional registration fields. The file picker is mounted on demand, so the field order stays the app's. */
export function RegisterPhoto({ file, onPick }: { file: File | null; onPick: (file: File) => void }) {
  const [picking, setPicking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  // The system picker opens as soon as the input exists. A cancelled picker leaves it mounted: the next press clicks it directly.
  useEffect(() => { if (picking) picker.current?.click() }, [picking])
  useEffect(() => {
    if (!file || typeof URL.createObjectURL !== 'function') { setPreview(''); return }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  const open = () => { setError(null); if (picker.current) picker.current.click(); else setPicking(true) }
  const choose = (picked?: File) => {
    setPicking(false)
    if (!picked) return
    const invalid = avatarError(picked)
    if (invalid) { setError(invalid); return }
    setError(null)
    onPick(picked)
  }
  return (
    <div className="space-y-1">
      <button type="button" onClick={open} aria-label={file ? 'Profil fotoğrafını değiştir' : 'Fotoğraf Ekle'}
        className="flex w-full items-center gap-3 text-left max-lg:flex-col max-lg:gap-1.5 max-lg:text-center">
        <span className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-full border border-dashed border-th-border/30 bg-th-overlay/5 text-th-fg-muted max-lg:size-20 max-lg:border-2 max-lg:text-th-fg-sub hover:border-brand-500/40 transition-colors">
          {preview
            // eslint-disable-next-line @next/next/no-img-element -- object URL of the picked file, shown once and never cached by us
            ? <img src={preview} alt="" className="h-full w-full object-cover" />
            : <IonCamera className="h-5 w-5 max-lg:size-6" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-amber-800 hover:text-amber-900 dark:text-brand-500 dark:hover:text-brand-400 transition-colors">Fotoğraf Ekle</span>
          <span className="block text-[11px] text-th-fg-muted max-lg:text-th-fg-sub">JPEG, PNG veya WebP, en fazla 5 MB (opsiyonel)</span>
        </span>
      </button>
      {error && <p role="alert" className="text-xs text-red-600 dark:text-red-400">{error}</p>}
      {picking && (
        <input ref={picker} type="file" accept={AVATAR_TYPES.join(',')} className="hidden" onChange={e => choose(e.target.files?.[0])} />
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Vehicle step (Onboarding.tsx:3560-3807) = the garage's post-register form */
/* ------------------------------------------------------------------ */

type VehicleForm = {
  make: string; model: string; year: string; plate: string; mileage: string
  lastMaintenanceMileage: string; inspectionDate: string; fuelType: string
}
const emptyForm: VehicleForm = { make: '', model: '', year: '', plate: '', mileage: '', lastMaintenanceMileage: '', inspectionDate: '', fuelType: '' }
const YEARS = modelYears().map(String)
const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const input = 'w-full px-3 py-2.5 bg-th-overlay/5 border border-th-border/15 rounded-xl text-sm text-th-fg placeholder:text-th-fg-muted focus:outline-none focus:border-brand-500/40 transition-all max-lg:h-12 max-lg:border-[1.5px] max-lg:bg-white dark:max-lg:bg-th-overlay/5'
const select = input + ' max-lg:appearance-none max-lg:rounded-[14px] max-lg:pl-12 max-lg:pr-11 max-lg:text-[15px] max-lg:font-medium'
const label = 'block text-xs font-medium text-th-fg-sub max-lg:text-[13.5px] max-lg:font-bold max-lg:text-th-fg'

/** The garage's quickAdd rule (profilim/araclar handleSubmit): the app's field messages, the shared vehicle rule, then the inspection date. */
export function postRegisterVehicleError(form: VehicleForm): string | null {
  const typed = { brand: form.make, model: form.model, year: form.year, plate: form.plate, mileage: form.mileage, fuelType: form.fuelType }
  return postRegisterError(typed) || vehicleError(typed)
    || (form.inspectionDate && form.inspectionDate < today() ? 'Muayene geçerlilik tarihi bugünden önce olamaz.' : null)
}

/** The vehicle form with "Kaydet ve Bitir"; "Daha sonra ekleyeceğim" stays with the window that embeds it. */
export function PostRegisterVehicle({ jwt, onSaved }: { jwt: string; onSaved: () => void }) {
  const [form, setForm] = useState<VehicleForm>(emptyForm)
  const [brands, setBrands] = useState<string[]>([])
  const [models, setModels] = useState<string[]>([])
  const [brandsError, setBrandsError] = useState(false)
  const [loadingModels, setLoadingModels] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (patch: Partial<VehicleForm>) => setForm(prev => ({ ...prev, ...patch }))

  const loadBrands = useCallback(() => {
    setBrandsError(false)
    fetch('/api/user/vehicles/catalog')
      .then(r => r.json())
      .then(d => { if (d?.success && Array.isArray(d.data)) setBrands(d.data); else setBrandsError(true) })
      .catch(() => setBrandsError(true))
  }, [])
  useEffect(() => { loadBrands() }, [loadBrands])
  // Models of the picked brand; the read of a brand left meanwhile is aborted.
  useEffect(() => {
    if (!form.make) { setModels([]); return }
    const controller = new AbortController()
    setLoadingModels(true)
    fetch(`/api/user/vehicles/catalog?brand=${encodeURIComponent(form.make)}`, { signal: controller.signal })
      .then(r => r.json())
      .then(d => { if (!controller.signal.aborted && d?.success && Array.isArray(d.data)) setModels(d.data) })
      .catch(() => {})
      .finally(() => { if (!controller.signal.aborted) setLoadingModels(false) })
    return () => controller.abort()
  }, [form.make])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting) return
    const invalid = postRegisterVehicleError(form)
    if (invalid) { setError(invalid); return }
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch('/api/user/vehicles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
        body: JSON.stringify(vehiclePayload({
          brand: form.make, model: form.model, year: form.year, plate: form.plate, mileage: form.mileage, fuelType: form.fuelType,
          paket: '', last_maintenance_mileage: form.lastMaintenanceMileage, inspection_date: form.inspectionDate, chassisNumber: '', countryCode: 'TR', isForeign: false,
        }, false)),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || data.success !== true) {
        setError(typeof data.error === 'string' && data.error ? data.error : 'Araç kaydı sırasında bir hata oluştu.')
        return
      }
      onSaved()
    } catch {
      setError('Araç bilgileri kaydedilirken bir sorun oluştu. Lütfen tekrar deneyin.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-3 text-left">
      <label htmlFor="arac-marka" className={label}>Marka *</label>
      {brandsError && (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
          Markalar yüklenemedi. <button type="button" onClick={loadBrands} className="underline">Tekrar dene</button>
        </p>
      )}
      <div className="relative">
        <MciCar aria-hidden size={20} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#FBC300] lg:hidden" />
        <select id="arac-marka" value={form.make} onChange={e => set({ make: e.target.value, model: '' })} className={select}>
        <option value="">Marka Seçiniz</option>
        {brands.map(b => <option key={b} value={b}>{b}</option>)}
      </select>
        <IonChevronDown aria-hidden size={20} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 lg:hidden" />
      </div>
      <label htmlFor="arac-model" className={label}>Model *</label>
      <div className="relative">
        <MciCarSide aria-hidden size={20} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#FBC300] lg:hidden" />
        <select id="arac-model" value={form.model} onChange={e => set({ model: e.target.value })} disabled={!form.make || loadingModels} className={select}>
        <option value="">{loadingModels ? 'Yükleniyor...' : 'Model Seçiniz'}</option>
        {models.map(m => <option key={m} value={m}>{m}</option>)}
      </select>
        <IonChevronDown aria-hidden size={20} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 lg:hidden" />
      </div>
      <label htmlFor="arac-yil" className={label}>Yıl *</label>
      <div className="relative">
        <MciCalendar aria-hidden size={20} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#FBC300] lg:hidden" />
        <select id="arac-yil" value={form.year} onChange={e => set({ year: e.target.value })} className={select}>
        <option value="">Yıl Seçiniz</option>
        {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
      </select>
        <IonChevronDown aria-hidden size={20} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 lg:hidden" />
      </div>
      <label htmlFor="arac-plaka" className={label}>Plaka *</label>
      <input id="arac-plaka" type="text" value={form.plate} onChange={e => set({ plate: plateUpper(e.target.value) })}
        placeholder={platePlaceholder(false)} maxLength={plateMaxLength(false)} className={`${input} font-mono tracking-widest`} />
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor="arac-kilometre" className={label}>Kilometre *</label>
          <input id="arac-kilometre" type="text" inputMode="numeric" value={form.mileage} onChange={e => set({ mileage: digitsOnly(e.target.value).slice(0, 9) })}
            placeholder="Örn: 120000" className={input} />
        </div>
        <div>
          <label htmlFor="arac-son-bakim-km" className={label}>Son Bakım Km</label>
          <input id="arac-son-bakim-km" type="text" inputMode="numeric" value={form.lastMaintenanceMileage}
            onChange={e => set({ lastMaintenanceMileage: digitsOnly(e.target.value).slice(0, 9) })} placeholder="Örn: 110000" className={input} />
        </div>
      </div>
      <label htmlFor="arac-muayene-tarihi" className={label}>Muayene Geçerlilik Tarihi</label>
      <input id="arac-muayene-tarihi" type="date" min={today()} value={form.inspectionDate} onChange={e => set({ inspectionDate: e.target.value })} className={input} />
      <span className={label}>Yakıt Türü *</span>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Yakıt Türü">
        {FUEL_TYPES.map(f => (
          <button key={f} type="button" role="radio" aria-checked={form.fuelType === f} onClick={() => set({ fuelType: f })}
            className={`px-3 py-2 rounded-full border text-sm font-semibold transition-all duration-200 max-lg:min-h-11 max-lg:border-[1.5px] max-lg:px-3.5 max-lg:text-[13px] max-lg:font-bold ${form.fuelType === f ? 'bg-brand-500 border-brand-500 text-surface-900' : 'border-th-border/20 text-th-fg-sub hover:border-brand-500/40'}`}>
            {f}
          </button>
        ))}
      </div>
      {error && (
        <div role="alert" className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 max-lg:rounded-[10px]">
          <IonAlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <span className="text-xs text-red-700 dark:text-red-400 max-lg:text-[13px] max-lg:font-medium">{error}</span>
        </div>
      )}
      <button type="submit" disabled={submitting} className="w-full btn-gold py-2.5 text-sm rounded-xl disabled:opacity-60 disabled:cursor-not-allowed max-lg:mx-auto max-lg:flex max-lg:min-h-11 max-lg:w-auto max-lg:min-w-[180px] max-lg:!text-[#5A5A5A] max-lg:rounded-3xl max-lg:px-7 max-lg:text-[15.5px] max-lg:font-extrabold">
        {submitting
          ? <span className="flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />Kaydediliyor...</span>
          : 'Kaydet ve Bitir'}
      </button>
    </form>
  )
}
