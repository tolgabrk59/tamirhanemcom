'use client'

import { useState, useEffect, useCallback, useRef, type ChangeEvent, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from 'react'
import { useStoredServiceType } from '@/components/ServiceMode'
import { Loader } from '@/components/shared/Loader'
import { api, mobileButton, token } from '@/lib/mobil'
import { useRouter } from 'next/navigation'
import { FileText, LayoutGrid, ListFilter, X } from '@/components/icons'
import {
  IonAddCircle, IonClose, IonCloseCircle, IonSearch, MciAlertCircle, MciBarcode, MciCalendarCheck, MciCamera, MciCameraPlusOutline, MciCarOutline, MciCarSide,
  MciCheck, MciCheckCircle, MciChevronDown, MciChevronRight, MciCloseCircle, MciGasStation, MciImageMultiple, MciMagnifyClose, MciPencil, MciPencilOutline,
  MciShieldAlert, MciShieldCheck, MciShieldCheckOutline, MciSpeedometer, MciTrashCanOutline, MciWrench,
} from '@/components/icons/mobil'
import { FUEL_TYPES, garagePlateUpper, ownPlateDuplicate, vehicleError, vehiclePayload } from '@/lib/profileRules'
import {
  asksPreference, TEXT, VIN_MAX, addDecision, afterCreate, cleanVin, digitsOnly, mileageHint, modelYears,
  plateCountry, plateFormatError, plateMaxLength, platePlaceholder, plateUpper, postRegisterError,
  registrationFileError, registrationInfo, toggleForeign, vehicleImageError, type PlateCheck,
} from '@/lib/vehicleRules'
import PanelPage from '@/components/panel/PanelPage'
import { LoginRequired } from '@/components/panel/RequireAccount'
import { useGoBack } from '@/components/panel/useGoBack'

interface ThUser {
  id: number
  username: string
  jwt: string
}

interface Vehicle {
  id: number
  make: string
  model: string
  year: number
  plate: string
  mileage: number
  fuelType: string
  package: string
  lastMaintenanceMileage: number
  /** A value is saved, 0 too: the app shows that as "0 km" and an empty field as "-". */
  lastMaintenanceKnown: boolean
  inspectionDate: string
  countryCode: string
  isForeign: boolean
  isVerified: boolean
  chassisNumber: string
  image: string
}

interface VehicleForm {
  make: string
  model: string
  year: string
  plate: string
  mileage: string
  fuelType: string
  package: string
  lastMaintenanceMileage: string
  inspectionDate: string
  chassisNumber: string
  isForeign: boolean
  country: string
}

type ToastType = 'success' | 'error' | 'info'
type Registration = { id: number; name: string; temporary: boolean }
type Picker = 'make' | 'model' | 'package' | 'year'
type PhotoOption = { label: string; description?: string; camera?: boolean }

const emptyForm: VehicleForm = {
  make: '',
  model: '',
  year: '',
  plate: '',
  mileage: '',
  fuelType: '',
  package: '',
  lastMaintenanceMileage: '',
  inspectionDate: '',
  chassisNumber: '',
  isForeign: false,
  country: 'TR',
}

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const YEARS = modelYears()
const FUEL_CODES: Record<string, string> = {
  gasoline: 'Benzin',
  diesel: 'Dizel',
  electric: 'Elektrik',
  hybrid: 'Hibrit',
  lpg: 'Benzin&LPG',
}
const normalizeFuelType = (value: string) => FUEL_CODES[value] || value
const withCurrent = (list: string[], current: string) => (current && !list.includes(current) ? [current, ...list] : list)
const trDate = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : '-')

const selectCls = 'w-full px-3 py-2.5 rounded-[10px] max-lg:min-h-[46px] bg-white dark:bg-th-bg/60 lg:rounded-xl lg:bg-th-bg/60 border border-th-border/[0.1] text-th-fg text-sm lg:text-base focus:outline-none focus:border-brand-500/50 focus:ring-2 focus:ring-brand-500/10 transition-all duration-200 disabled:opacity-50'
const inputCls = 'w-full px-3 py-2.5 rounded-[10px] max-lg:min-h-[46px] bg-white dark:bg-th-bg/60 lg:rounded-xl lg:bg-th-bg/60 border border-th-border/[0.1] text-th-fg placeholder-th-fg-muted text-sm lg:text-base focus:outline-none focus:border-brand-500/50 focus:ring-2 focus:ring-brand-500/10 transition-all duration-200'
const labelCls = 'block text-xs lg:text-sm font-bold lg:font-semibold text-th-fg-sub uppercase lg:tracking-wide mb-1.5 lg:mb-2'
const cancelBtn = 'px-5 py-2.5 rounded-full border border-th-border/10 text-th-fg-muted hover:text-th-fg hover:border-th-border/20 font-semibold text-sm lg:text-base transition-all duration-200 disabled:opacity-50'
const primaryBtn = 'px-6 py-2.5 rounded-full bg-brand-500 hover:bg-brand-600 text-surface-900 font-bold text-sm lg:text-base transition-all duration-200 disabled:opacity-50 shadow-glow-sm'
const dangerBtn = 'px-6 py-2.5 rounded-full bg-red-500 hover:bg-red-600 text-white font-bold text-sm lg:text-base transition-all duration-200 disabled:opacity-50'
const sectionCls = 'border-t border-th-border/10 pt-4'
const detailIcon = 'w-3.5 h-3.5 shrink-0 text-[#FFC507] lg:text-th-fg'

const PHOTO_OPTIONS: PhotoOption[] = [
  { label: 'Galeriden Seç', description: 'Mevcut fotoğraflardan seç' },
  { label: 'Fotoğraf Çek', description: 'Kamerayı kullanarak çek', camera: true },
]
const REGISTRATION_OPTIONS: PhotoOption[] = [{ label: 'Kameradan Çek', camera: true }, { label: 'Galeriden Seç' }]

// The dotless ı is folded too, so "fia" finds both "Fiat" and "FIAT".
const searchText = (value: string) => value.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i')

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
/** Tab stays inside the window: after the last control it goes back to the first, before the first to the last. */
function keepTab(event: ReactKeyboardEvent<HTMLElement>) {
  if (event.key !== 'Tab') return
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(node => node.getClientRects().length > 0)
  if (!items.length) { event.preventDefault(); return }
  const first = items[0], last = items[items.length - 1]
  if (event.shiftKey && (document.activeElement === first || document.activeElement === event.currentTarget)) { event.preventDefault(); last.focus() }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
}
// The open windows, the outermost first: only the top one keeps the focus, so a sheet over the form wins.
const openWindows: HTMLElement[] = []
/** Nothing behind an open window is reached by Tab, a click on the page or a script: the focus comes back to it. */
function useFocusGuard(ref: RefObject<HTMLElement | null>, active = true) {
  useEffect(() => {
    if (!active) return
    const node = ref.current
    if (!node) return
    openWindows.push(node)
    const guard = (event: FocusEvent) => { if (openWindows[openWindows.length - 1] === node && !node.contains(event.target as Node)) node.focus({ preventScroll: true }) }
    document.addEventListener('focusin', guard)
    return () => {
      const at = openWindows.lastIndexOf(node)
      if (at >= 0) openWindows.splice(at, 1)
      document.removeEventListener('focusin', guard)
    }
  }, [ref, active])
}
/** The window takes the focus when it opens and gives it back to the control that opened it. */
function useOwnFocus(ref: RefObject<HTMLElement | null>, active = true) {
  useFocusGuard(ref, active)
  useEffect(() => {
    if (!active) return
    const opener = document.activeElement as HTMLElement | null
    ref.current?.focus({ preventScroll: true })
    return () => { if (opener?.isConnected) opener.focus({ preventScroll: true }) }
  }, [ref, active])
}

/** A window above the form: from the bottom on the phone, centred from sm. It owns the focus and Escape, then gives the focus back. */
function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useOwnFocus(box)
  return (
    <div
      ref={box}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 sm:p-4 outline-none"
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
      onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }}
      onKeyDownCapture={keepTab}
    >
      <div className="flex w-full max-h-[85dvh] flex-col rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] shadow-card dark:bg-th-bg sm:max-w-md sm:rounded-2xl">
        <span aria-hidden className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-th-border/20 sm:hidden" />
        {children}
      </div>
    </div>
  )
}

/** Gallery or camera. The two inputs stay mounted: the browser answers after the window is closed. */
function PhotoSource({ open, onClose, title, text, accept, options, onPick, onRemove }: {
  open: boolean
  onClose: () => void
  title: string
  text: string
  accept: string
  options: PhotoOption[]
  onPick: (file: File | null) => void
  onRemove?: () => void
}) {
  const gallery = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) onPick(file)
  }
  return (
    <>
      <input ref={gallery} type="file" accept={accept} className="hidden" onChange={pick} />
      <input ref={camera} type="file" accept={accept} capture="environment" className="hidden" onChange={pick} />
      {open && (
        <Sheet title={title} onClose={onClose}>
          <div className="p-5 text-center">
            <h3 className="text-lg font-bold text-th-fg">{title}</h3>
            <p className="mt-1 text-sm lg:text-base text-th-fg-muted">{text}</p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              {options.map(option => (
                <button
                  key={option.label}
                  type="button"
                  onClick={() => { (option.camera ? camera : gallery).current?.click(); onClose() }}
                  className="flex flex-col items-center gap-1 rounded-2xl border border-th-border/10 bg-th-overlay/[0.03] p-4 hover:border-brand-500/40 lg:p-5"
                >
                  <span className="mb-1 grid h-12 w-12 place-items-center text-th-fg">
                    {option.camera ? <MciCamera aria-hidden className="size-6 lg:size-[30px]" /> : <MciImageMultiple aria-hidden className="size-6 lg:size-[30px]" />}
                  </span>
                  <span className="text-[13px] font-semibold text-th-fg lg:text-base lg:font-bold">{option.label}</span>
                  {option.description && <span className="text-[11px] text-th-fg-sub lg:text-sm lg:text-th-fg-muted">{option.description}</span>}
                </button>
              ))}
            </div>
            {onRemove && (
              <button
                type="button"
                onClick={() => { onRemove(); onClose() }}
                className="mt-3 flex min-h-11 lg:min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-red-500/10 text-sm lg:text-base font-semibold text-red-500"
              >
                <MciTrashCanOutline aria-hidden className="size-[18px] lg:size-4" />
                Fotoğrafı Kaldır
              </button>
            )}
            <button type="button" onClick={onClose} className="mt-3 min-h-11 lg:min-h-12 w-full rounded-xl bg-th-overlay/5 text-sm lg:text-base font-semibold text-th-fg-sub">İptal</button>
          </div>
        </Sheet>
      )}
    </>
  )
}

function SelectionSheet({ title, items, value, search, onSelect, onClose }: {
  title: string
  items: string[]
  value: string
  search: boolean
  onSelect: (value: string) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const shown = items.filter(item => searchText(item).includes(searchText(query.trim())))
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="flex items-center justify-between px-5 py-4">
        <h3 className="text-lg font-bold text-th-fg">{title}</h3>
        <button type="button" onClick={onClose} aria-label="Seçimi kapat" className="grid h-11 w-11 place-items-center rounded-full bg-th-overlay/5 text-th-fg-muted hover:text-th-fg">
          <IonClose aria-hidden className="size-[18px] lg:size-4" />
        </button>
      </div>
      {search && (
        <div className="relative mx-5 mb-3">
          <IonSearch aria-hidden className="absolute left-3 top-1/2 size-5 lg:size-4 -translate-y-1/2 text-th-fg-muted" />
          <input type="text" value={query} onChange={e => setQuery(e.target.value)} placeholder="Ara..." aria-label="Ara" autoCapitalize="none" className={`${inputCls} pl-10 pr-11 lg:pl-9`} />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label="Aramayı temizle" className="absolute right-0 top-0 grid h-full w-11 place-items-center text-th-fg-muted">
              <IonCloseCircle aria-hidden className="size-5 lg:size-4" />
            </button>
          )}
        </div>
      )}
      {shown.length ? (
        <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-5">
          {shown.map(item => (
            <li key={item}>
              <button
                type="button"
                aria-pressed={item === value}
                onClick={() => { onSelect(item); onClose() }}
                className={`flex min-h-11 lg:min-h-12 w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-sm lg:text-base ${item === value ? 'bg-brand-500/10 font-bold text-th-fg' : 'text-th-fg-sub hover:bg-th-overlay/5'}`}
              >
                {item}
                {item === value && <MciCheckCircle aria-hidden className="size-[22px] shrink-0 text-[#FFC507] lg:size-5 lg:text-th-fg" />}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div role="status" className="flex flex-col items-center gap-3 px-5 pb-12 pt-8 text-sm lg:text-base text-th-fg-muted">
          <MciMagnifyClose aria-hidden className="size-12 opacity-40 lg:size-10" />
          Sonuç bulunamadı
        </div>
      )}
    </Sheet>
  )
}

function PickerButton({ id, label, value, placeholder, disabled, onClick }: { id: string; label: string; value: string; placeholder: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button id={id} type="button" aria-haspopup="dialog" disabled={disabled} onClick={onClick} className={`${selectCls} flex min-h-11 lg:min-h-12 items-center justify-between gap-2 text-left`}>
      <span className={`min-w-0 truncate ${value ? '' : 'text-th-fg-muted'}`}>
        {value && <span className="sr-only">{label}: </span>}
        {value || placeholder}
      </span>
      <MciChevronDown aria-hidden className="h-4 w-4 shrink-0 text-th-fg-muted" />
    </button>
  )
}

/** onClose: Escape and a click outside end it; a window without one (a request is running, a choice is due) only waits. */
function Dialog({ title, children, actions, icon, onClose }: { title: string; children: ReactNode; actions: ReactNode; icon?: ReactNode; onClose?: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  useOwnFocus(box)
  return (
    <div ref={box} tabIndex={-1} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4 outline-none" role="alertdialog" aria-modal="true" aria-label={title}
      onKeyDownCapture={keepTab}
      onClick={e => { if (e.target === e.currentTarget) onClose?.() }}
      onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose?.() } }}>
      <div className="glass-card rounded-2xl w-full max-w-sm max-h-[90dvh] overflow-y-auto p-6 text-center shadow-card">
        {icon && <div className="flex justify-center mb-3">{icon}</div>}
        <h3 className="text-lg font-bold text-th-fg mb-2">{title}</h3>
        <div className="text-sm lg:text-base text-th-fg-muted mb-5">{children}</div>
        <div className="flex items-center justify-center gap-3">{actions}</div>
      </div>
    </div>
  )
}

export default function AraçlarımPage() {
  // undefined: th_user not read yet; null: no usable session in it.
  const [session, setSession] = useState<{ user: ThUser; revision: number } | null>()
  useEffect(() => {
    function sync() {
      let user: ThUser | null = null
      try {
        user = JSON.parse(localStorage.getItem('th_user') || 'null')
      } catch { /* Invalid local session. */ }
      if (!user?.jwt || !user.id) {
        setSession(null)
        return
      }
      const next = user
      setSession(old => old?.user.id === next.id && old.user.jwt === next.jwt
        ? old : { user: next, revision: (old?.revision || 0) + 1 })
    }
    function storage(event: StorageEvent) {
      if (!event.key || event.key === 'th_user') sync()
    }
    sync()
    window.addEventListener('storage', storage)
    window.addEventListener('th-auth', sync)
    window.addEventListener('pageshow', sync)
    return () => {
      window.removeEventListener('storage', storage)
      window.removeEventListener('th-auth', sync)
      window.removeEventListener('pageshow', sync)
    }
  }, [])
  if (session === undefined) return null
  return session ? <Garage key={session.revision} user={session.user} /> : <LoginRequired />
}

function Garage({ user }: { user: ThUser }) {
  const router = useRouter(); const back = useGoBack()
  // Like mobile, only the stored choice decides; undefined until localStorage is read.
  const type = useStoredServiceType(user.id)
  const drawn = type !== undefined
  const verification = drawn && type !== 'car_wash'
  const [preference, askPreference] = useState<Registration | null>(null)
  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<VehicleForm>(emptyForm)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const [plateError, setPlateError] = useState('')
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null)
  // Opened from the sign-up flow ("Aracımı Ekle"): the post-register field messages apply
  const [postRegister, setPostRegister] = useState(false)
  const editing = editingId !== null
  const quickAdd = postRegister && !editing
  // Blocks a second click before the disabled button is drawn; stays set after a post-register save
  const creating = useRef(false)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  // Catalog
  const [brands, setBrands] = useState<string[]>([])
  const [brandsError, setBrandsError] = useState(false)
  const [models, setModels] = useState<string[]>([])
  const [packages, setPackages] = useState<string[]>([])
  const [loadingModels, setLoadingModels] = useState(false)
  const [countries, setCountries] = useState<{ label: string; value: string }[]>([])

  // Vehicle photo
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState('')
  const [photoSheet, setPhotoSheet] = useState(false)
  const [picker, setPicker] = useState<Picker | null>(null)

  // Dialogs
  const [deleting, setDeleting] = useState<Vehicle | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [added, setAdded] = useState<{ make: string; model: string; year: string } | null>(null)
  const [verifyPrompt, setVerifyPrompt] = useState<Registration | null>(null)
  const [plateTaken, setPlateTaken] = useState(false)
  const [registration, setRegistration] = useState<Registration | null>(null)
  const [registrationFile, setRegistrationFile] = useState<File | null>(null)
  const [registrationPreview, setRegistrationPreview] = useState('')
  const [registrationError, setRegistrationError] = useState('')
  const [registrationDone, setRegistrationDone] = useState(false)
  const [registrationSheet, setRegistrationSheet] = useState(false)
  const [uploading, setUploading] = useState(false)

  // The open form owns the focus, so Escape works at once: also after a save (its disabled button drops the
  // focus) and after the plate question, which is a dialog of its own. ?ekle=1 opens it before the stored service
  // type is read, and until then the page does not draw it. The photo and selection windows hold their own focus.
  const formDialog = useRef<HTMLDivElement>(null)
  const registrationDialog = useRef<HTMLDivElement>(null)
  useFocusGuard(formDialog, !!drawn && modalOpen)
  useOwnFocus(registrationDialog, !!registration)
  useEffect(() => {
    if (!drawn || !modalOpen || submitting || plateTaken || photoSheet || picker) return
    const node = formDialog.current
    if (node && !node.contains(document.activeElement)) node.focus({ preventScroll: true })
  }, [drawn, modalOpen, submitting, plateTaken, photoSheet, picker])

  const showToast = (message: string, type: ToastType) => {
    setToast({ message, type })
    setTimeout(() => setToast(null), type === 'error' ? 6000 : 3000)
  }

  const loadVehicles = useCallback(async (u: ThUser) => {
    if (u.jwt !== token()) return
    try {
      const res = await fetch(`/api/user/vehicles`, { cache: 'no-store', headers: { Authorization: `Bearer ${u.jwt}` } })
      const data = await res.json()
      if (data.success) {
        setVehicles((data.data || []).map((v: Record<string, unknown>) => ({
          id: Number(v.id),
          make: String(v.brand || ''),
          model: String(v.model || ''),
          year: Number(v.year) || 0,
          plate: String(v.plate || ''),
          mileage: Number(v.mileage) || 0,
          fuelType: normalizeFuelType(String(v.fuelType || '')),
          package: String(v.package || ''),
          lastMaintenanceMileage: Number(v.lastMaintenanceMileage) || 0,
          lastMaintenanceKnown: v.lastMaintenanceKnown === true || Number(v.lastMaintenanceMileage) > 0,
          inspectionDate: String(v.inspectionDate || ''),
          countryCode: String(v.countryCode || 'TR'),
          isForeign: v.isForeign === true,
          isVerified: v.isVerified === true,
          chassisNumber: String(v.chassisNumber || ''),
          image: String(v.image || ''),
        })))
        return data.data?.length
      }
    } catch {
      // list stays as it is
    } finally {
      setLoading(false)
    }
  }, [])

  const resetForm = () => {
    setForm(emptyForm)
    setEditingId(null)
    setFormError('')
    setPlateError('')
    setModels([])
    setPackages([])
    setImageFile(null)
    setImagePreview('')
    setPhotoSheet(false)
    setPicker(null)
  }

  const openAddModal = useCallback(() => {
    resetForm()
    setForm({ ...emptyForm, inspectionDate: today() })
    setModalOpen(true)
  }, [])

  useEffect(() => {
    void loadVehicles(user)
    if (new URLSearchParams(window.location.search).get('ekle') === '1') {
      setPostRegister(true)
      openAddModal()
    }
  }, [user, loadVehicles, openAddModal])

  const loadBrands = useCallback(() => {
    setBrandsError(false)
    fetch('/api/user/vehicles/catalog')
      .then(async r => {
        const d = await r.json()
        if (!r.ok || d.success !== true || !Array.isArray(d.data) || !d.data.length) throw new Error()
        setBrands(d.data)
      })
      .catch(() => setBrandsError(true))
  }, [])

  useEffect(() => {
    loadBrands()
    fetch('/api/user/vehicles/countries')
      .then(r => r.json())
      .then(d => { if (d.success) setCountries(d.data) })
      .catch(() => {})
  }, [loadBrands])

  useEffect(() => {
    setModels([])
    setFormError(prev => prev === 'Modeller yüklenemedi.' ? '' : prev)
    if (!modalOpen || !form.make) {
      setLoadingModels(false)
      return
    }
    const controller = new AbortController()
    const { signal } = controller
    setLoadingModels(true)
    fetch(`/api/user/vehicles/catalog?brand=${encodeURIComponent(form.make)}`, { signal })
      .then(r => r.json())
      .then(d => {
        if (signal.aborted) return
        if (d.success && Array.isArray(d.data)) setModels(d.data)
        else setFormError('Modeller yüklenemedi.')
      })
      .catch(() => { if (!signal.aborted) setFormError('Modeller yüklenemedi.') })
      .finally(() => { if (!signal.aborted) setLoadingModels(false) })
    return () => controller.abort()
  }, [modalOpen, form.make])

  useEffect(() => {
    setPackages([])
    if (!modalOpen || !form.make || !form.model) return
    const controller = new AbortController()
    const { signal } = controller
    const params = new URLSearchParams({ brand: form.make, model: form.model })
    fetch(`/api/user/vehicles/catalog?${params}`, { signal })
      .then(r => r.json())
      .then(d => {
        if (!signal.aborted && d.success && Array.isArray(d.data)) setPackages(d.data)
      })
      .catch(() => { /* Packages are optional. */ })
    return () => controller.abort()
  }, [modalOpen, form.make, form.model])

  const openEditModal = (v: Vehicle) => {
    resetForm()
    setEditingId(v.id)
    setForm({
      make: v.make,
      model: v.model,
      year: v.year ? String(v.year) : '',
      plate: v.plate,
      mileage: v.mileage || v.mileage === 0 ? String(v.mileage) : '',
      fuelType: v.fuelType,
      package: v.package,
      // A saved 0 stays in the field, so saving another change does not empty it.
      lastMaintenanceMileage: v.lastMaintenanceKnown ? String(v.lastMaintenanceMileage) : '',
      inspectionDate: v.inspectionDate || today(),
      chassisNumber: v.chassisNumber,
      isForeign: v.countryCode !== 'TR',
      country: v.countryCode,
    })
    setImagePreview(v.image)
    setModalOpen(true)
  }

  const closeModal = () => {
    setModalOpen(false)
    setPostRegister(false)
    setPlateTaken(false)
    resetForm()
  }

  const leaveAddModal = () => {
    if (quickAdd) {
      if (creating.current) return
      router.replace('/hizmet-sec')
      return
    }
    closeModal()
  }

  const handleMakeChange = (brand: string) => {
    setForm(prev => ({ ...prev, make: brand, model: '', package: '' }))
  }

  const handleModelChange = (model: string) => {
    setForm(prev => ({ ...prev, model, package: '' }))
  }

  const plateRequest = useRef<AbortController | null>(null)
  useEffect(() => {
    return () => plateRequest.current?.abort()
  }, [modalOpen, form.plate, form.isForeign, form.country, user, verification])

  const checkPlate = async (plate: string, country: string, signal?: AbortSignal): Promise<PlateCheck | null> => {
    if (user.jwt !== token()) return null
    try {
      const res = await fetch(`/api/user/vehicles?check=${encodeURIComponent(plate)}&countryCode=${country}`, { signal, cache: 'no-store', headers: { Authorization: `Bearer ${user.jwt}` } })
      if (!res.ok) return null
      return await res.json()
    } catch {
      return null
    }
  }

  // Runs when the plate field loses focus: an own duplicate blocks, a wrong format blocks outside car-wash mode
  const validatePlate = async () => {
    plateRequest.current?.abort()
    const plate = form.plate
    if (!plate.trim()) { setPlateError(''); return }
    if (ownPlateDuplicate(plate, vehicles, editingId)) { setPlateError(TEXT.duplicateOwn); return }
    setPlateError('')
    if (quickAdd) return
    const controller = new AbortController()
    plateRequest.current = controller
    const check = await checkPlate(plate, plateCountry(form.isForeign, form.country), controller.signal)
    if (!controller.signal.aborted) setPlateError(plateFormatError(check, !verification))
  }

  const pickImage = (file: File | null) => {
    if (!file) return
    const invalid = vehicleImageError(file)
    if (invalid) { setFormError(invalid); return }
    setFormError('')
    setImageFile(file)
    setImagePreview(URL.createObjectURL(file))
  }

  const uploadImage = async (id: number) => {
    if (user.jwt !== token() || !imageFile) return
    try {
      const body = new FormData()
      body.append('files', imageFile)
      const res = await fetch(`/api/user/vehicles/${id}/image`, { method: 'POST', headers: { Authorization: `Bearer ${user.jwt}` }, body })
      if (!res.ok) showToast('Araç fotoğrafı yüklenemedi', 'error')
    } catch {
      showToast('Araç fotoğrafı yüklenemedi', 'error')
    }
  }

  const formInput = () => ({
    brand: form.make,
    model: form.model,
    year: form.year,
    plate: form.plate,
    mileage: form.mileage,
    fuelType: form.fuelType,
    paket: form.package,
    last_maintenance_mileage: form.lastMaintenanceMileage,
    inspection_date: form.inspectionDate,
    chassisNumber: form.chassisNumber,
    countryCode: plateCountry(form.isForeign, form.country),
    isForeign: form.isForeign,
  })

  const createVehicle = async (requireVerification: boolean) => {
    if (creating.current || user.jwt !== token()) return
    creating.current = true
    let leaving = false
    setSubmitting(true)
    try {
      const res = await fetch(`/api/user/vehicles`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.jwt}` },
        body: JSON.stringify(vehiclePayload(formInput(), false)),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || data.success !== true) {
        setFormError(quickAdd
          ? (typeof data.error === 'string' && data.error ? data.error : 'Araç kaydı sırasında bir hata oluştu.')
          : `Araç eklenemedi: ${data.error || 'Hata'}`)
        return
      }
      const id = Number(data.id)
      const info = { make: form.make, model: form.model, year: form.year }
      const target: Registration = { id, name: `${form.make} ${form.model}`, temporary: requireVerification }
      if (quickAdd) {
        leaving = true
        if (mounted.current) router.replace('/hizmet-sec')
        return
      }
      if (id && !requireVerification) await uploadImage(id)
      const count = await loadVehicles(user)
      closeModal()
      const next = afterCreate(requireVerification, !verification)
      if (next === 'success') setAdded(info)
      else if (next === 'registration') openRegistration(target)
      else if (asksPreference(count, !verification)) askPreference(target)
      else setVerifyPrompt(target)
    } catch {
      setFormError(quickAdd ? 'Araç bilgileri kaydedilirken bir sorun oluştu. Lütfen tekrar deneyin.' : 'Araç eklenemedi: Hata')
    } finally {
      if (!leaving) {
        creating.current = false
        setSubmitting(false)
      }
    }
  }

  const selectPreference = async (value: boolean) => {
    if (!preference || submitting || user.jwt !== token()) return
    setSubmitting(true)
    try {
      await api('user-preference', 'PUT', { show_only_my_vehicle_content: value }, user.jwt)
    } catch {
      showToast('İçerik tercihi kaydedilemedi.', 'error')
    } finally {
      setSubmitting(false)
      askPreference(null)
      setVerifyPrompt(preference)
    }
  }

  const handleSubmit = async () => {
    if (creating.current || user.jwt !== token()) return
    if (plateError) { setFormError(TEXT.fixPlate); return }
    const input = formInput()
    const missing = !form.make || !form.model || !form.year || !form.plate || !form.mileage || !form.fuelType
    const invalid = (quickAdd ? postRegisterError(input) : missing ? TEXT.required : null) || vehicleError(input)
      // The input's min does not stop a typed date.
      || (quickAdd && form.inspectionDate && form.inspectionDate < today() ? 'Muayene geçerlilik tarihi bugünden önce olamaz.' : null)
    if (invalid) { setFormError(invalid); return }
    if (ownPlateDuplicate(form.plate, vehicles, editingId)) { setPlateError(TEXT.duplicateOwn); return }
    setFormError('')

    if (!editing) {
      plateRequest.current?.abort()
      const controller = new AbortController()
      plateRequest.current = controller
      setSubmitting(true)
      const skip = quickAdd || !verification
      const check = skip ? null : await checkPlate(form.plate, input.countryCode, controller.signal)
      setSubmitting(false)
      if (controller.signal.aborted) return
      const decision = addDecision(check, skip)
      if (decision.action === 'reject') { setFormError(decision.message || TEXT.invalidPlate); return }
      if (decision.action === 'claim') { setPlateTaken(true); return }
      await createVehicle(false)
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch(`/api/user/vehicles/${editingId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.jwt}` },
        body: JSON.stringify(vehiclePayload(input, true)),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || data.success !== true) {
        setFormError(`Araç güncellenemedi: ${data.error || 'Güncelleme başarısız'}`)
        return
      }
      await uploadImage(editingId)
      await loadVehicles(user)
      closeModal()
    } catch {
      setFormError('Araç güncellenemedi: Güncelleme başarısız')
    } finally {
      setSubmitting(false)
    }
  }

  const deleteVehicle = async (id: number) => {
    if (user.jwt !== token()) return false
    try {
      const res = await fetch(`/api/user/vehicles/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${user.jwt}` } })
      const data = await res.json().catch(() => ({}))
      return res.ok && data.success === true
    } catch {
      return false
    }
  }

  const confirmDelete = async () => {
    if (!deleting) return
    setDeleteBusy(true)
    const ok = await deleteVehicle(deleting.id)
    setDeleteBusy(false)
    if (!ok) { showToast('Hata: Silinemedi', 'error'); return }
    setVehicles(prev => prev.filter(v => v.id !== deleting.id))
    setDeleting(null)
  }

  const openRegistration = (target: Registration) => {
    setRegistrationFile(null)
    setRegistrationPreview('')
    setRegistrationError('')
    setRegistrationDone(false)
    setRegistration(target)
  }

  // Leaving the upload of a claimed plate removes the temporary vehicle
  const closeRegistration = async () => {
    const target = registration
    setRegistration(null)
    setRegistrationSheet(false)
    setRegistrationFile(null)
    setRegistrationPreview('')
    if (target?.temporary && !registrationDone) {
      await deleteVehicle(target.id)
    }
    void loadVehicles(user)
  }

  const pickRegistration = (file: File | null) => {
    const invalid = registrationFileError(file)
    setRegistrationError(invalid || '')
    if (invalid || !file) return
    setRegistrationFile(file)
    setRegistrationPreview(URL.createObjectURL(file))
  }

  const uploadRegistration = async () => {
    if (user.jwt !== token() || !registration) return
    if (!registrationFile) { setRegistrationError(TEXT.registrationMissing); return }
    setUploading(true)
    setRegistrationError('')
    try {
      const body = new FormData()
      body.append('file', registrationFile)
      const res = await fetch(`/api/user/vehicles/${registration.id}/registration`, { method: 'POST', headers: { Authorization: `Bearer ${user.jwt}` }, body })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || data.success !== true) {
        setRegistrationError(data.error || TEXT.registrationFailed)
        return
      }
      setRegistrationDone(true)
    } catch {
      setRegistrationError(TEXT.registrationFailed)
    } finally {
      setUploading(false)
    }
  }

  const kmHint = quickAdd ? mileageHint(form.mileage) : ''
  const pickers = {
    make: { title: 'Marka Seçin', items: withCurrent(brands, form.make), value: form.make, onSelect: handleMakeChange },
    model: { title: 'Model Seçin', items: withCurrent(models, form.model), value: form.model, onSelect: handleModelChange },
    package: { title: 'Paket Seçin', items: withCurrent(packages, form.package), value: form.package, onSelect: (value: string) => setForm(prev => ({ ...prev, package: value })) },
    year: { title: 'Yıl Seçin', items: withCurrent(YEARS.map(String), form.year), value: form.year, onSelect: (value: string) => setForm(prev => ({ ...prev, year: value })) },
  }

  return (
    <div className="bg-th-bg">
      {/* The windows and the toast stay outside the animated box: its kept opacity makes a stacking context under the panel bars. */}
      {/* Phone: no fade-in on the box. Its animation makes a stacking context, so the titled bar (z 40 inside it) fell
          under the fixed ground of PanelHeader and the title, subtitle and Geri were not seen. The action stands in the
          title row, at the right end of the title column (the app's Vehicles header), not in a second row. */}
      <PanelPage variant="list" className="animate-fade-in max-lg:animate-none max-lg:[&_[data-panel-actions]]:col-span-1 max-lg:[&_[data-panel-actions]]:col-start-2 max-lg:[&_[data-panel-actions]]:row-start-1 max-lg:[&_[data-panel-actions]]:mt-0 max-lg:[&_[data-panel-actions]]:self-center max-lg:[&_[data-panel-actions]]:justify-self-end" title="Araçlarım" subtitle="Garajını yönet" back onBack={back}
        actions={
          <button
            onClick={openAddModal}
            className="flex min-h-11 items-center gap-2 px-4 py-2.5 rounded-full bg-brand-500 hover:bg-brand-600 text-surface-900 font-bold text-sm lg:text-base transition-all duration-200 shadow-glow-sm hover:-translate-y-0.5 max-lg:min-w-11 max-lg:flex-col max-lg:justify-center max-lg:gap-0.5 max-lg:whitespace-nowrap max-lg:rounded-none max-lg:bg-transparent max-lg:p-0 max-lg:text-[10px] max-lg:leading-3 max-lg:text-[#4A4A4A] max-lg:shadow-none max-lg:hover:translate-y-0 max-lg:hover:bg-transparent"
          >
            <span className="contents max-lg:grid max-lg:size-9 max-lg:place-items-center max-lg:rounded-full max-lg:border max-lg:border-white/30 max-lg:bg-white/25">
              <IonAddCircle aria-hidden className="size-6 lg:size-5" />
            </span>
            Araç Ekle
          </button>
        }>
        {/* List; 24px under the title from lg, as before. */}
        <div className="lg:pt-2">
        {loading || !drawn ? (
          <div role="status" className="flex flex-col items-center justify-center gap-4 py-24 text-sm lg:text-base font-semibold text-th-fg-sub">
            <Loader label="Yükleniyor..." status={false} />
          </div>
        ) : vehicles.length === 0 ? (
          <div className="glass-card rounded-2xl p-12 text-center border border-dashed border-th-border/20 max-lg:mt-10 max-lg:border-0 max-lg:bg-transparent max-lg:px-6 max-lg:shadow-none">
            <div className="w-16 h-16 flex items-center justify-center mx-auto mb-4">
              <MciCarOutline className="w-12 h-12 text-th-fg" />
            </div>
            <h3 className="text-[17px] lg:text-base font-bold text-th-fg mb-1.5 lg:mb-2">Henüz araç eklenmemiş</h3>
            <p className="text-[13px] leading-5 text-th-fg-sub lg:text-base lg:text-th-fg-muted"><span className="lg:hidden">Yukarıdaki</span><span className="max-lg:hidden">Sağ üstteki</span> Araç Ekle butonuna basarak garajınıza ilk aracınızı ekleyin</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 lg:gap-4 items-start">
            {vehicles.map(v => (
              <div
                key={v.id}
                onClick={() => openEditModal(v)}
                className="glass-card cursor-pointer rounded-2xl overflow-hidden border border-th-border/[0.06] hover:border-brand-500/20 transition-all duration-300 hover:shadow-card"
              >
                <div className="relative h-[140px] lg:h-36 bg-th-overlay/5 flex items-center justify-center">
                  {v.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={v.image} alt={`${v.make} ${v.model}`} className="w-full h-full object-cover" />
                  ) : (
                    // Phone: the app's pale disc behind the car of a vehicle without a photo.
                    <span className="grid place-items-center max-lg:size-[62px] max-lg:rounded-full max-lg:bg-white/60 dark:max-lg:bg-white/10">
                      <MciCarSide className="size-8 text-th-fg-muted/60 lg:size-10 lg:text-th-fg-muted/40" />
                    </span>
                  )}
                  <span className="absolute bottom-2.5 left-2.5 lg:bottom-2 lg:left-2 bg-white text-surface-900 border border-black/10 px-3 py-1 rounded-lg font-extrabold text-[13px] text-[#5A5A5A] tracking-[1.5px] shadow lg:font-mono lg:text-sm lg:font-bold lg:text-surface-900 lg:tracking-widest">
                    {v.plate}
                  </span>
                  <div className="absolute top-2 right-2 flex items-center gap-2">
                    <button
                      onClick={e => { e.stopPropagation(); openEditModal(v) }}
                      aria-label={`${v.make} ${v.model} aracını düzenle`}
                      title="Düzenle"
                      className="relative w-9 h-9 rounded-[10px] before:absolute before:-inset-1 before:content-[''] lg:rounded-full bg-white/90 border border-black/10 flex items-center justify-center text-[#5A5A5A] lg:text-surface-900 hover:bg-white transition-all duration-200"
                    >
                      <MciPencilOutline className="size-[15px] lg:size-3.5" />
                    </button>
                    <button
                      onClick={e => { e.stopPropagation(); setDeleting(v) }}
                      aria-label={`${v.make} ${v.model} aracını sil`}
                      title="Sil"
                      className="relative w-9 h-9 rounded-[10px] before:absolute before:-inset-1 before:content-[''] max-lg:border-transparent max-lg:bg-[#FEE2E2]/95 lg:rounded-full bg-white/90 border border-black/10 flex items-center justify-center text-red-500 hover:bg-white transition-all duration-200"
                    >
                      <MciTrashCanOutline className="size-[15px] lg:size-3.5" />
                    </button>
                  </div>
                </div>

                <div className="p-3.5 lg:p-4">
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="min-w-0">
                      <h3 className="text-[15px] lg:text-base font-bold text-th-fg truncate">{v.make} {v.model}</h3>
                      <p className="mt-0.5 text-xs font-medium text-th-fg-sub lg:mt-0 lg:text-sm lg:font-normal lg:text-th-fg-muted">{v.year} Model</p>
                    </div>
                    {verification && (
                      <span className={`flex items-center gap-1 px-2 py-1 lg:py-0.5 rounded-lg lg:rounded-full text-[10px] lg:text-[11px] font-semibold lg:font-bold flex-shrink-0 ${v.isVerified ? 'bg-emerald-500/10 text-emerald-500 max-lg:bg-[#D1FAE5] max-lg:text-emerald-700' : 'bg-red-500/10 text-red-500 max-lg:bg-[#FEE2E2] max-lg:text-red-700'}`}>
                        {v.isVerified ? <MciShieldCheck className="w-3 h-3" /> : <MciShieldAlert className="w-3 h-3" />}
                        {v.isVerified ? 'Doğrulandı' : 'Bekliyor'}
                      </span>
                    )}
                  </div>
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-[10px] bg-[#F9FAFB] dark:bg-th-overlay/5 lg:bg-th-overlay/5 p-2.5 text-xs font-medium lg:text-sm lg:font-normal text-th-fg-sub">
                    <div><dt className="sr-only">Kilometre</dt><dd className="flex items-center gap-1.5"><MciSpeedometer aria-hidden className={detailIcon} />{v.mileage ? v.mileage.toLocaleString('tr-TR') : '0'} km</dd></div>
                    <div><dt className="sr-only">Yakıt türü</dt><dd className="flex items-center gap-1.5"><MciGasStation aria-hidden className={detailIcon} />{v.fuelType || '-'}</dd></div>
                    <div><dt className="sr-only">Muayene tarihi</dt><dd className="flex items-center gap-1.5"><MciCalendarCheck aria-hidden className={detailIcon} />{trDate(v.inspectionDate)}</dd></div>
                    <div><dt className="sr-only">Son bakım km</dt><dd className="flex items-center gap-1.5"><MciWrench aria-hidden className={detailIcon} />{v.lastMaintenanceKnown ? `${v.lastMaintenanceMileage.toLocaleString('tr-TR')} km` : '-'}</dd></div>
                    {v.chassisNumber && <div className="col-span-2"><dt className="sr-only">Şase no</dt><dd className="flex items-center gap-1.5 font-mono"><MciBarcode aria-hidden className={detailIcon} />{v.chassisNumber}</dd></div>}
                  </dl>
                  {verification && !v.isVerified && (
                    <button
                      onClick={e => { e.stopPropagation(); openRegistration({ id: v.id, name: `${v.make} ${v.model}`, temporary: false }) }}
                      className="mt-3 w-full flex min-h-11 items-center gap-2 px-3 py-2 rounded-[10px] border border-[#FFC507]/20 bg-brand-500/10 text-amber-800 dark:text-brand-500 text-xs font-semibold lg:min-h-0 lg:gap-1.5 lg:rounded-xl lg:border-0 lg:text-sm lg:font-bold lg:text-brand-600 hover:bg-brand-500/20 transition-all duration-200"
                    >
                      <MciShieldCheckOutline className="w-3.5 h-3.5" />
                      <span className="flex-1 text-left">Aracı Doğrula</span>
                      <MciChevronRight className="size-4 lg:size-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        </div>
      </PanelPage>

      {/* Add / edit form */}
      {drawn && modalOpen && (
        <div
          ref={formDialog}
          tabIndex={-1}
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end md:items-center justify-center p-0 md:p-4 outline-none"
          role="dialog"
          aria-modal="true"
          aria-label={editing ? 'Aracı Düzenle' : quickAdd ? 'Araç Ekle' : 'Yeni Araç Ekle'}
          onClick={e => { if (e.target === e.currentTarget && !quickAdd) closeModal() }}
          onKeyDown={e => { if (e.key === 'Escape') leaveAddModal() }}
          onKeyDownCapture={keepTab}
        >
          {/* No glass-card: its fixed radius and hover shift would lift the window off the bottom edge. */}
          <div data-vehicle-form className="w-full min-h-[60dvh] max-h-[90dvh] overflow-y-auto rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] shadow-card dark:bg-th-bg md:min-h-0 md:max-w-2xl md:rounded-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between bg-white px-5 pb-3.5 pt-5 lg:p-5 border-b border-th-border/[0.08] dark:bg-th-bg">
              <span aria-hidden className="absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-th-border/20 md:hidden" />
              <h3 className="text-lg font-bold text-th-fg">{editing ? 'Aracı Düzenle' : quickAdd ? 'Araç Ekle' : 'Yeni Araç Ekle'}</h3>
              <button
                onClick={leaveAddModal}
                disabled={quickAdd && submitting}
                aria-label="Kapat"
                className="relative w-8 h-8 rounded-full bg-th-overlay/5 flex items-center justify-center text-th-fg-sub before:absolute before:-inset-1.5 before:content-[''] hover:text-th-fg hover:bg-th-overlay/10 transition-all duration-200 disabled:opacity-50 lg:text-th-fg-muted"
              >
                <IonClose className="size-[18px] lg:size-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {quickAdd && (
                <div>
                  <h4 className="text-xl font-bold text-th-fg">Aracınızı Ekleyin</h4>
                  <p className="mt-1 text-sm lg:text-base text-th-fg-muted">Size özel bakım hatırlatmaları ve servis önerileri almak için aracınızın bilgilerini girin.</p>
                </div>
              )}

              {formError && !quickAdd && (
                <div role="alert" className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-sm lg:text-base font-semibold">
                  <MciAlertCircle className="w-4 h-4 flex-shrink-0" />
                  {formError}
                </div>
              )}

              {!quickAdd && (
              <div>
                <span className={labelCls}>Araç Fotoğrafı</span>
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => setPhotoSheet(true)}
                  className="relative w-full h-[140px] lg:h-36 rounded-xl border-[1.5px] lg:border border-dashed border-th-border/30 bg-th-bg/60 flex flex-col items-center justify-center gap-2 text-th-fg-sub text-xs font-medium lg:text-base lg:font-normal lg:text-th-fg-muted overflow-hidden"
                >
                  {imagePreview ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={imagePreview} alt="Araç fotoğrafı" className="w-full h-full object-cover" />
                      <span data-photo-badge aria-hidden className="absolute bottom-2 right-2 grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white">
                        <MciPencil className="h-3.5 w-3.5" />
                      </span>
                    </>
                  ) : (
                    <>
                      <MciCameraPlusOutline className="size-8 lg:size-7" />
                      Fotoğraf eklemek için dokunun
                    </>
                  )}
                </button>
              </div>
              )}

              {/* Brand, model, package, year */}
              <div className={quickAdd ? 'space-y-3' : `space-y-3 ${sectionCls}`}>
                {quickAdd
                  ? <label htmlFor="arac-marka" className={labelCls}>Marka *</label>
                  : <span className={labelCls}>Marka &amp; Model</span>}
                {brandsError && (
                  <div role="alert" className="flex items-center justify-between px-3 py-2 rounded-xl bg-red-500/10 text-sm lg:text-base text-red-500">
                    <span>Markalar yüklenemedi.</span>
                    <button type="button" onClick={loadBrands} className="font-semibold underline">Tekrar dene</button>
                  </div>
                )}
                {quickAdd ? (
                  <>
                    <select id="arac-marka" value={form.make} onChange={e => handleMakeChange(e.target.value)} className={selectCls}>
                      <option value="">Marka Seçiniz</option>
                      {pickers.make.items.map(b => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                    <label htmlFor="arac-model" className={labelCls}>Model *</label>
                    <select id="arac-model" value={form.model} onChange={e => handleModelChange(e.target.value)} disabled={!form.make || loadingModels} className={selectCls}>
                      <option value="">{loadingModels ? 'Yükleniyor...' : 'Model Seçiniz'}</option>
                      {pickers.model.items.map(m => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                    <label htmlFor="arac-yil" className={labelCls}>Yıl *</label>
                    <select id="arac-yil" value={form.year} onChange={e => pickers.year.onSelect(e.target.value)} className={selectCls}>
                      <option value="">Yıl Seçiniz</option>
                      {pickers.year.items.map(y => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                  </>
                ) : (
                  <>
                    <PickerButton id="arac-marka" label="Marka" value={form.make} placeholder="Marka Seçiniz" onClick={() => setPicker('make')} />
                    <PickerButton id="arac-model" label="Model" value={form.model} placeholder={loadingModels ? 'Yükleniyor...' : 'Model Seçiniz'} disabled={!form.make || loadingModels} onClick={() => setPicker('model')} />
                    {form.model && packages.length > 0 && (
                      <PickerButton id="arac-paket" label="Paket (isteğe bağlı)" value={form.package} placeholder="Paket Seçiniz" onClick={() => setPicker('package')} />
                    )}
                    <PickerButton id="arac-yil" label="Yıl" value={form.year} placeholder="Yıl Seçiniz" onClick={() => setPicker('year')} />
                  </>
                )}
              </div>

              {/* Plate */}
              <div className={quickAdd ? undefined : sectionCls}>
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="arac-plaka" className="text-xs lg:text-sm font-semibold text-th-fg-sub uppercase tracking-wide">{quickAdd ? 'Plaka *' : 'Plaka Bilgisi'}</label>
                  {!editing && !quickAdd && (
                    <label className="flex items-center gap-2 text-[13px] lg:text-[15px] text-th-fg-muted cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.isForeign}
                        onChange={() => setForm(prev => ({ ...prev, ...toggleForeign(prev.isForeign) }))}
                        className="accent-brand-500"
                      />
                      Yabancı Plaka
                    </label>
                  )}
                </div>
                {!editing && form.isForeign && (
                  <select
                    aria-label="Ülke"
                    value={form.country}
                    onChange={e => setForm(prev => ({ ...prev, country: e.target.value }))}
                    className={`${selectCls} mb-3`}
                  >
                    {withCurrent(countries.filter(c => c.value !== 'TR').map(c => c.value), form.country).map(code => (
                      <option key={code} value={code}>{countries.find(c => c.value === code)?.label || code}</option>
                    ))}
                  </select>
                )}
                <input id="arac-plaka"
                  type="text"
                  value={form.plate}
                  onChange={e => {
                    const plate = quickAdd ? plateUpper(e.target.value) : garagePlateUpper(e.target.value)
                    setForm(prev => ({ ...prev, plate }))
                    if (plateError) setPlateError('')
                  }}
                  onBlur={validatePlate}
                  placeholder={platePlaceholder(form.isForeign)}
                  maxLength={plateMaxLength(form.isForeign)}
                  aria-invalid={!!plateError}
                  className={`${inputCls} font-mono tracking-widest ${plateError ? '!border-red-500' : ''}`}
                />
                {plateError && <p className="mt-1 text-xs lg:text-sm font-semibold text-red-500">{plateError}</p>}
              </div>

              {/* Mileage + inspection date */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="arac-kilometre" className={labelCls}>{quickAdd ? 'Kilometre *' : 'Kilometre'}</label>
                  <input id="arac-kilometre"
                    type="text"
                    inputMode="numeric"
                    value={form.mileage}
                    onChange={e => setForm(prev => ({ ...prev, mileage: digitsOnly(e.target.value).slice(0, 9) }))}
                    placeholder="Örn: 120000"
                    aria-invalid={!!kmHint}
                    className={`${inputCls} ${kmHint ? '!border-red-500' : ''}`}
                  />
                  {kmHint && <p className="mt-1 text-xs lg:text-sm font-semibold text-red-500">{kmHint}</p>}
                </div>
                {quickAdd ? (
                  <div>
                    <label htmlFor="arac-son-bakim-km" className={labelCls}>Son Bakım Km</label>
                    <input id="arac-son-bakim-km"
                      type="text"
                      inputMode="numeric"
                      value={form.lastMaintenanceMileage}
                      onChange={e => setForm(prev => ({ ...prev, lastMaintenanceMileage: digitsOnly(e.target.value).slice(0, 9) }))}
                      placeholder="Örn: 110000"
                      className={inputCls}
                    />
                  </div>
                ) : (
                  <div>
                    <label htmlFor="arac-muayene-tarihi" className={labelCls}>Muayene Tarihi</label>
                    <input id="arac-muayene-tarihi"
                      type="date"
                      value={form.inspectionDate}
                      onChange={e => setForm(prev => ({ ...prev, inspectionDate: e.target.value }))}
                      className={inputCls}
                    />
                  </div>
                )}
              </div>

              {quickAdd ? (
                <div>
                  <label htmlFor="arac-muayene-tarihi" className={labelCls}>Muayene Geçerlilik Tarihi</label>
                  <input id="arac-muayene-tarihi"
                    type="date"
                    min={today()}
                    value={form.inspectionDate}
                    onChange={e => setForm(prev => ({ ...prev, inspectionDate: e.target.value }))}
                    className={inputCls}
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="arac-son-bakim-km" className={labelCls}>Son Bakım Km</label>
                    <input id="arac-son-bakim-km"
                      type="text"
                      inputMode="numeric"
                      value={form.lastMaintenanceMileage}
                      onChange={e => setForm(prev => ({ ...prev, lastMaintenanceMileage: digitsOnly(e.target.value).slice(0, 9) }))}
                      placeholder="Örn: 110000"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="arac-sase-no" className={labelCls}>Şase No (VIN)</label>
                    <input id="arac-sase-no"
                      type="text"
                      value={form.chassisNumber}
                      onChange={e => setForm(prev => ({ ...prev, chassisNumber: cleanVin(e.target.value) }))}
                      placeholder="Opsiyonel"
                      maxLength={VIN_MAX}
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                </div>
              )}

              {/* Fuel type */}
              <div>
                <span className={labelCls}>{quickAdd ? 'Yakıt Türü *' : 'Yakıt Türü'}</span>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Yakıt Türü">
                  {FUEL_TYPES.map(f => (
                    <button
                      key={f}
                      type="button"
                      role="radio"
                      aria-checked={form.fuelType === f}
                      onClick={() => setForm(prev => ({ ...prev, fuelType: f }))}
                      className={`px-3 py-2 rounded-full border text-sm lg:text-base font-semibold transition-all duration-200 ${form.fuelType === f ? 'bg-brand-500 border-brand-500 text-surface-900' : 'border-th-border/20 text-th-fg-sub hover:border-brand-500/40'}`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {quickAdd ? (
              <div className="flex flex-col gap-3 p-5 bg-th-overlay/[0.02] border-t border-th-border/[0.06] rounded-b-2xl">
                {formError && (
                  <div role="alert" className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-sm lg:text-base font-semibold">
                    <MciAlertCircle className="w-4 h-4 flex-shrink-0" />
                    {formError}
                  </div>
                )}
                <button onClick={handleSubmit} disabled={submitting || !!plateError} className={`${primaryBtn} w-full`}>
                  {submitting ? 'Kaydediliyor...' : 'Kaydet ve Devam Et'}
                </button>
                <button type="button" onClick={leaveAddModal} disabled={submitting} className="w-full py-2 text-sm lg:text-base font-semibold text-th-fg-muted hover:text-th-fg transition-all duration-200 disabled:opacity-50">Şimdilik Atla</button>
              </div>
            ) : (
              <div className="px-5 pb-6 pt-1">
                <button onClick={handleSubmit} disabled={submitting || !!plateError} className={`${mobileButton} w-full gap-2 max-lg:min-h-12 max-lg:bg-gradient-to-b max-lg:from-[#FFD32E] max-lg:to-[#FFC507] max-lg:text-[15px] max-lg:font-bold lg:min-h-12 lg:px-5 lg:text-base`}>
                  <MciCheck aria-hidden className="size-[18px] lg:size-4" />
                  {submitting ? 'Kaydediliyor...' : editing ? 'Kaydet' : 'Ekle'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {modalOpen && !quickAdd && (
        <PhotoSource
          open={photoSheet}
          onClose={() => setPhotoSheet(false)}
          title="Araç Fotoğrafı"
          text="Aracınızın fotoğrafını ekleyin veya değiştirin"
          accept="image/jpeg,image/png,image/webp"
          options={PHOTO_OPTIONS}
          onPick={pickImage}
          onRemove={imagePreview ? () => { setImageFile(null); setImagePreview('') } : undefined}
        />
      )}
      {picker && <SelectionSheet {...pickers[picker]} search={picker !== 'year'} onClose={() => setPicker(null)} />}

      {/* Delete confirmation */}
      {deleting && (
        <Dialog
          title={TEXT.deleteTitle}
          onClose={deleteBusy ? undefined : () => setDeleting(null)}
          actions={<>
            <button onClick={() => setDeleting(null)} disabled={deleteBusy} className={cancelBtn}>Vazgeç</button>
            <button onClick={confirmDelete} disabled={deleteBusy} className={dangerBtn}>Sil</button>
          </>}
        >
          {TEXT.deleteBody}
        </Dialog>
      )}

      {/* Added (car-wash mode) */}
      {added && (
        <Dialog
          title={TEXT.washAddedTitle}
          onClose={() => setAdded(null)}
          icon={<MciCarSide className="w-10 h-10 text-th-fg" />}
          actions={<button onClick={() => setAdded(null)} className={primaryBtn}>Tamam</button>}
        >
          <p className="font-bold text-th-fg">{added.make} {added.model}</p>
          <p className="mb-3">{added.year}</p>
          <p>{TEXT.washAddedBody}</p>
        </Dialog>
      )}

      {preference && (
        <Dialog title="Kişiselleştirilmiş Deneyim" actions={
          <div className="grid w-full gap-3 text-left">
            <button className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-left disabled:opacity-50 lg:p-5" disabled={submitting} onClick={() => selectPreference(true)}>
              <span className="flex items-center gap-3">
                <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center"><ListFilter className="h-7 w-7 text-th-fg" /></span>
                <span className="flex-1">
                  <span className="block text-sm lg:text-base font-bold text-th-fg">Sadece Aracıma Özel</span>
                  <span className="block text-xs lg:text-sm font-semibold text-emerald-600">Önerilen</span>
                </span>
                <MciCheckCircle aria-hidden className="h-5 w-5 shrink-0 text-emerald-600" />
              </span>
              <span className="mt-2 block text-xs lg:text-sm text-th-fg-sub">Sadece {preference.name} aracınıza hizmet veren servisler ve kampanyalar gösterilir</span>
              <span className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs lg:text-sm text-th-fg-sub">
                {['İlgili içerik', 'Hızlı arama', 'Özel kampanyalar'].map(benefit => (
                  <span key={benefit} className="flex items-center gap-1"><MciCheck aria-hidden className="h-3.5 w-3.5 text-emerald-600" />{benefit}</span>
                ))}
              </span>
            </button>
            <button className="rounded-2xl border border-th-border/10 bg-th-overlay/[0.03] p-4 text-left disabled:opacity-50 lg:p-5" disabled={submitting} onClick={() => selectPreference(false)}>
              <span className="flex items-center gap-3">
                <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center"><LayoutGrid className="h-7 w-7 text-th-fg" /></span>
                <span className="text-sm lg:text-base font-bold text-th-fg">Tüm İçerikler</span>
              </span>
              <span className="mt-2 block text-xs lg:text-sm text-th-fg-sub">Tüm servisler ve kampanyalar gösterilir</span>
            </button>
          </div>
        }>
          <strong>{preference.name}</strong>
          <p className="mt-1">İlk aracınızı eklediniz! Size daha iyi hizmet verebilmemiz için tercihinizi belirleyin:</p>
        </Dialog>
      )}

      {/* Added, verification suggested */}
      {verifyPrompt && (
        <Dialog
          title={TEXT.addedTitle}
          onClose={() => setVerifyPrompt(null)}
          icon={<MciShieldCheck className="w-10 h-10 text-th-fg" />}
          actions={<>
            <button onClick={() => setVerifyPrompt(null)} className={cancelBtn}>Sonra</button>
            <button onClick={() => { const target = verifyPrompt; setVerifyPrompt(null); openRegistration(target) }} className={primaryBtn}>Doğrula</button>
          </>}
        >
          {TEXT.addedBody}
        </Dialog>
      )}

      {/* Plate registered to another account */}
      {plateTaken && (
        <Dialog
          title={TEXT.plateTakenTitle}
          onClose={submitting ? undefined : () => setPlateTaken(false)}
          actions={<>
            <button onClick={() => setPlateTaken(false)} disabled={submitting} className={cancelBtn}>Vazgeç</button>
            <button onClick={() => { setPlateTaken(false); createVehicle(true) }} disabled={submitting} className={dangerBtn}>Devam Et</button>
          </>}
        >
          {TEXT.plateTakenBody}
        </Dialog>
      )}

      {/* Registration document upload */}
      {registration && (
        <div ref={registrationDialog} tabIndex={-1} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4 outline-none" role="dialog" aria-modal="true" aria-label={TEXT.registrationTitle}
          onKeyDown={e => { if (e.key === 'Escape' && !uploading) { e.stopPropagation(); void closeRegistration() } }}
          onKeyDownCapture={keepTab}>
          <div className="glass-card rounded-2xl w-full max-w-md shadow-card">
            <div className="flex items-center justify-between p-5 border-b border-th-border/[0.08]">
              <h3 className="flex items-center gap-2 text-lg font-bold text-th-fg">
                <FileText className="w-5 h-5 text-th-fg" />
                {registrationDone ? 'Başarılı!' : TEXT.registrationTitle}
              </h3>
              <button onClick={closeRegistration} disabled={uploading} aria-label="Kapat" className="w-8 h-8 rounded-full bg-th-overlay/5 flex items-center justify-center text-th-fg-muted hover:text-th-fg">
                <X className="w-4 h-4" />
              </button>
            </div>
            {registrationDone ? (
              <>
                <p className="p-5 text-sm lg:text-base text-th-fg-sub">{TEXT.registrationDone}</p>
                <div className="flex justify-end p-5 border-t border-th-border/[0.06]">
                  <button onClick={closeRegistration} className={primaryBtn}>Tamam</button>
                </div>
              </>
            ) : (
              <>
                <div className="p-5 space-y-4">
                  <p className="text-sm lg:text-base text-th-fg-sub">{registrationInfo(registration.name)}</p>
                  <p className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-brand-500/10 text-sm lg:text-base text-th-fg-sub">
                    <MciAlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0 text-th-fg" />
                    {TEXT.registrationHint}
                  </p>
                  {registrationPreview ? (
                    <div className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={registrationPreview} alt="Ruhsat fotoğrafı" className="w-full h-48 object-contain rounded-xl bg-th-overlay/5" />
                      <button onClick={() => { setRegistrationFile(null); setRegistrationPreview('') }} aria-label="Fotoğrafı kaldır" className="absolute top-2 right-2 w-8 h-8 rounded-full bg-white text-red-500 flex items-center justify-center shadow">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <button type="button" aria-haspopup="dialog" onClick={() => setRegistrationSheet(true)} className="w-full h-40 rounded-xl border border-dashed border-th-border/30 flex flex-col items-center justify-center gap-1 text-th-fg-muted">
                      <MciCamera className="w-8 h-8" />
                      <span className="text-sm lg:text-base font-semibold">Ruhsat Fotoğrafı Ekle</span>
                      <span className="text-xs lg:text-sm">Kameradan çek veya galeriden seç</span>
                    </button>
                  )}
                  {registrationError && <p role="alert" className="text-sm lg:text-base font-semibold text-red-500">{registrationError}</p>}
                </div>
                <div className="flex items-center justify-end gap-3 p-5 border-t border-th-border/[0.06]">
                  <button onClick={closeRegistration} disabled={uploading} className={cancelBtn}>Daha Sonra</button>
                  <button onClick={uploadRegistration} disabled={!registrationFile || uploading} className={primaryBtn}>
                    {uploading ? 'Yükleniyor...' : 'Doğrula'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {registration && (
        <PhotoSource
          open={registrationSheet}
          onClose={() => setRegistrationSheet(false)}
          title="Ruhsat Belgesi"
          text="Ruhsat belgenizi nasıl eklemek istersiniz?"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
          options={REGISTRATION_OPTIONS}
          onPick={pickRegistration}
        />
      )}

      {/* Toast */}
      {toast && (
        <div role="status" aria-live="polite" className={`fixed top-6 right-6 z-[70] flex items-center gap-3 px-4 py-3 rounded-xl shadow-card text-sm font-semibold transition-all duration-300 ${
          toast.type === 'success' ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400' :
          toast.type === 'error' ? 'bg-red-500/10 border border-red-500/20 text-red-400' :
          'bg-brand-500/10 border border-brand-500/20 text-brand-500'
        }`}>
          {toast.type === 'success' ? <MciCheckCircle className="w-4 h-4" /> : <MciCloseCircle className="w-4 h-4" />}
          {toast.message}
        </div>
      )}
    </div>
  )
}
