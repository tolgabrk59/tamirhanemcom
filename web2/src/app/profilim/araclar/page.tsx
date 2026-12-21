'use client'

import { useState, useEffect, useCallback, useRef, type ReactNode } from 'react'
import { useServiceMode } from '@/components/ServiceMode'
import { api, token } from '@/lib/mobil'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Car, Plus, Pencil, Trash2, X, CheckCircle, XCircle, ShieldCheck, ShieldAlert, Camera, ChevronRight, FileText, AlertCircle } from 'lucide-react'
import { FUEL_TYPES, garagePlateUpper, ownPlateDuplicate, vehicleError, vehiclePayload } from '@/lib/profileRules'
import {
  asksPreference, TEXT, VIN_MAX, addDecision, afterCreate, cleanVin, digitsOnly, mileageHint, modelYears,
  plateCountry, plateFormatError, plateMaxLength, platePlaceholder, plateUpper, postRegisterError,
  registrationFileError, registrationInfo, toggleForeign, vehicleImageError, type PlateCheck,
} from '@/lib/vehicleRules'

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
const withCurrent = (list: string[], current: string) => (current && !list.includes(current) ? [current, ...list] : list)
const trDate = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : '-')

const selectCls = 'w-full px-3 py-2.5 rounded-xl bg-th-bg/60 border border-th-border/[0.1] text-th-fg text-sm focus:outline-none focus:border-brand-500/50 focus:ring-2 focus:ring-brand-500/10 transition-all duration-200 disabled:opacity-50'
const inputCls = 'w-full px-3 py-2.5 rounded-xl bg-th-bg/60 border border-th-border/[0.1] text-th-fg placeholder-th-fg-muted text-sm focus:outline-none focus:border-brand-500/50 focus:ring-2 focus:ring-brand-500/10 transition-all duration-200'
const labelCls = 'block text-xs font-semibold text-th-fg-sub uppercase tracking-wide mb-2'
const cancelBtn = 'px-5 py-2.5 rounded-full border border-th-border/10 text-th-fg-muted hover:text-th-fg hover:border-th-border/20 font-semibold text-sm transition-all duration-200 disabled:opacity-50'
const primaryBtn = 'px-6 py-2.5 rounded-full bg-brand-500 hover:bg-brand-600 text-surface-900 font-bold text-sm transition-all duration-200 disabled:opacity-50 shadow-glow-sm'
const dangerBtn = 'px-6 py-2.5 rounded-full bg-red-500 hover:bg-red-600 text-white font-bold text-sm transition-all duration-200 disabled:opacity-50'

function Dialog({ title, children, actions, icon }: { title: string; children: ReactNode; actions: ReactNode; icon?: ReactNode }) {
  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4" role="alertdialog" aria-modal="true" aria-label={title}>
      <div className="glass-card rounded-2xl w-full max-w-sm p-6 text-center shadow-card">
        {icon && <div className="flex justify-center mb-3">{icon}</div>}
        <h3 className="text-lg font-bold text-th-fg mb-2">{title}</h3>
        <div className="text-sm text-th-fg-muted mb-5">{children}</div>
        <div className="flex items-center justify-center gap-3">{actions}</div>
      </div>
    </div>
  )
}

export default function AraçlarımPage() {
  const router = useRouter()
  const [session, setSession] = useState<{ user: ThUser; revision: number } | null>(null)
  useEffect(() => {
    function sync() {
      let user: ThUser | null = null
      try {
        user = JSON.parse(localStorage.getItem('th_user') || 'null')
      } catch { /* Invalid local session. */ }
      if (!user?.jwt || !user.id) {
        setSession(null)
        router.replace('/')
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
  }, [router])
  return session ? <Garage key={session.revision} user={session.user} /> : null
}

function Garage({ user }: { user: ThUser }) {
  const router = useRouter()
  const mode = useServiceMode(user.id)
  const wash = mode.type === 'car_wash'
  const verification = !!mode.type && !wash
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

  // Catalog
  const [brands, setBrands] = useState<string[]>([])
  const [models, setModels] = useState<string[]>([])
  const [packages, setPackages] = useState<string[]>([])
  const [loadingModels, setLoadingModels] = useState(false)
  const [countries, setCountries] = useState<{ label: string; value: string }[]>([])

  // Vehicle photo
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState('')
  const imageInput = useRef<HTMLInputElement>(null)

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
  const [uploading, setUploading] = useState(false)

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
          fuelType: String(v.fuelType || ''),
          package: String(v.package || ''),
          lastMaintenanceMileage: Number(v.lastMaintenanceMileage) || 0,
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

  useEffect(() => {
    fetch('/api/user/vehicles/catalog')
      .then(r => r.json())
      .then(d => { if (d.success) setBrands(d.data as string[]) })
      .catch(() => {})
    fetch('/api/user/vehicles/countries')
      .then(r => r.json())
      .then(d => { if (d.success) setCountries(d.data) })
      .catch(() => {})
  }, [])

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
      lastMaintenanceMileage: v.lastMaintenanceMileage ? String(v.lastMaintenanceMileage) : '',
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
    if (postRegister && wash) return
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
    if (user.jwt !== token()) return
    setSubmitting(true)
    try {
      const res = await fetch(`/api/user/vehicles`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.jwt}` },
        body: JSON.stringify(vehiclePayload(formInput(), false)),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || data.success !== true) {
        setFormError(`Araç eklenemedi: ${data.error || 'Hata'}`)
        return
      }
      const id = Number(data.id)
      const info = { make: form.make, model: form.model, year: form.year }
      const target: Registration = { id, name: `${form.make} ${form.model}`, temporary: requireVerification }
      if (id && !requireVerification) await uploadImage(id)
      const count = await loadVehicles(user)
      closeModal()
      const next = afterCreate(requireVerification, !verification)
      if (next === 'success') setAdded(info)
      else if (next === 'registration') openRegistration(target)
      else if (asksPreference(count, !verification)) askPreference(target)
      else setVerifyPrompt(target)
    } catch {
      setFormError('Araç eklenemedi: Hata')
    } finally {
      setSubmitting(false)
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
    if (user.jwt !== token()) return
    if (plateError) { setFormError(TEXT.fixPlate); return }
    const editing = editingId !== null
    const input = formInput()
    const missing = !form.make || !form.model || !form.year || !form.plate || !form.mileage || !form.fuelType
    const invalid = (postRegister && !editing ? postRegisterError(input) : missing ? TEXT.required : null) || vehicleError(input)
    if (invalid) { setFormError(invalid); return }
    if (ownPlateDuplicate(form.plate, vehicles, editingId)) { setPlateError(TEXT.duplicateOwn); return }
    setFormError('')

    if (!editing) {
      plateRequest.current?.abort()
      const controller = new AbortController()
      plateRequest.current = controller
      setSubmitting(true)
      const check = !verification ? null : await checkPlate(form.plate, input.countryCode, controller.signal)
      setSubmitting(false)
      if (controller.signal.aborted) return
      const decision = addDecision(check, !verification)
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

  if (!mode.enabled) return <p role="status">Hizmet türleri yükleniyor…</p>
  const editing = editingId !== null
  const kmHint = mileageHint(form.mileage)

  return (
    <div className="min-h-screen bg-th-bg pt-20 pb-24 lg:pb-8 lg:pl-16 animate-fade-in">
      <div className="max-w-3xl mx-auto px-4 py-6">

        {/* Toast */}
        {toast && (
          <div role="status" aria-live="polite" className={`fixed top-6 right-6 z-[70] flex items-center gap-3 px-4 py-3 rounded-xl shadow-card text-sm font-semibold transition-all duration-300 ${
            toast.type === 'success' ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400' :
            toast.type === 'error' ? 'bg-red-500/10 border border-red-500/20 text-red-400' :
            'bg-brand-500/10 border border-brand-500/20 text-brand-500'
          }`}>
            {toast.type === 'success' ? <CheckCircle className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
            {toast.message}
          </div>
        )}

        <button
          onClick={() => router.back()}
          className="flex items-center gap-2 text-th-fg-muted hover:text-th-fg text-sm font-semibold mb-6 transition-colors duration-200 group"
        >
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform duration-200" />
          Geri
        </button>

        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-500/15 flex items-center justify-center">
              <Car className="w-5 h-5 text-brand-500" />
            </div>
            <div>
              <h1 className="text-xl font-black text-th-fg">Araçlarım</h1>
              <p className="text-xs text-th-fg-muted">Garajını yönet</p>
            </div>
          </div>
          <button
            onClick={openAddModal}
            className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-brand-500 hover:bg-brand-600 text-surface-900 font-bold text-sm transition-all duration-200 shadow-glow-sm hover:-translate-y-0.5"
          >
            <Plus className="w-4 h-4" />
            Araç Ekle
          </button>
        </div>

        {!mode.type && <p role="status">Şu anda açık hizmet yok. Araçlarınızı yönetmeye devam edebilirsiniz.</p>}
        {/* List */}
        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-24 rounded-2xl bg-th-overlay/5 animate-pulse" />
            ))}
          </div>
        ) : vehicles.length === 0 ? (
          <div className="glass-card rounded-2xl p-12 text-center border border-dashed border-th-border/20">
            <div className="w-16 h-16 rounded-full bg-brand-500/10 flex items-center justify-center mx-auto mb-4">
              <Car className="w-8 h-8 text-brand-500/60" />
            </div>
            <h3 className="text-base font-bold text-th-fg mb-2">Henüz araç eklenmemiş</h3>
            <p className="text-sm text-th-fg-muted">Sağ üstteki Araç Ekle butonuna basarak garajınıza ilk aracınızı ekleyin</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {vehicles.map(v => (
              <div
                key={v.id}
                className="glass-card rounded-2xl overflow-hidden border border-th-border/[0.06] hover:border-brand-500/20 transition-all duration-300 hover:shadow-card"
              >
                <div className="relative h-36 bg-th-overlay/5 flex items-center justify-center">
                  {v.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={v.image} alt={`${v.make} ${v.model}`} className="w-full h-full object-cover" />
                  ) : (
                    <Car className="w-10 h-10 text-th-fg-muted/40" />
                  )}
                  <span className="absolute bottom-2 left-2 bg-white text-surface-900 border border-black/10 px-3 py-1 rounded-lg font-mono font-bold text-xs tracking-widest shadow">
                    {v.plate}
                  </span>
                  <div className="absolute top-2 right-2 flex items-center gap-2">
                    <button
                      onClick={() => openEditModal(v)}
                      aria-label={`${v.make} ${v.model} aracını düzenle`}
                      title="Düzenle"
                      className="w-9 h-9 rounded-full bg-white/90 border border-black/10 flex items-center justify-center text-surface-900 hover:bg-white transition-all duration-200"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setDeleting(v)}
                      aria-label={`${v.make} ${v.model} aracını sil`}
                      title="Sil"
                      className="w-9 h-9 rounded-full bg-white/90 border border-black/10 flex items-center justify-center text-red-500 hover:bg-white transition-all duration-200"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="p-4">
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-th-fg truncate">{v.make} {v.model}</h3>
                      <p className="text-xs text-th-fg-muted">{v.year} Model{v.package ? ` • ${v.package}` : ''}</p>
                    </div>
                    {verification && (
                      <span className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold flex-shrink-0 ${v.isVerified ? 'bg-emerald-500/10 text-emerald-500' : 'bg-red-500/10 text-red-500'}`}>
                        {v.isVerified ? <ShieldCheck className="w-3 h-3" /> : <ShieldAlert className="w-3 h-3" />}
                        {v.isVerified ? 'Doğrulandı' : 'Bekliyor'}
                      </span>
                    )}
                  </div>
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-th-fg-sub">
                    <div><dt className="sr-only">Kilometre</dt><dd>{v.mileage ? v.mileage.toLocaleString('tr-TR') : '0'} km</dd></div>
                    <div><dt className="sr-only">Yakıt türü</dt><dd>{v.fuelType || '-'}</dd></div>
                    <div><dt className="sr-only">Muayene tarihi</dt><dd>{trDate(v.inspectionDate)}</dd></div>
                    <div><dt className="sr-only">Son bakım km</dt><dd>{v.lastMaintenanceMileage ? `${v.lastMaintenanceMileage.toLocaleString('tr-TR')} km` : '-'}</dd></div>
                    {v.chassisNumber && <div className="col-span-2"><dt className="sr-only">Şase no</dt><dd className="font-mono">{v.chassisNumber}</dd></div>}
                  </dl>
                  {verification && !v.isVerified && (
                    <button
                      onClick={() => openRegistration({ id: v.id, name: `${v.make} ${v.model}`, temporary: false })}
                      className="mt-3 w-full flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-brand-500/10 text-brand-600 text-xs font-bold hover:bg-brand-500/20 transition-all duration-200"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Aracı Doğrula
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / edit form */}
      {modalOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editing ? 'Aracı Düzenle' : 'Yeni Araç Ekle'}
          onClick={e => { if (e.target === e.currentTarget) closeModal() }}
          onKeyDown={e => { if (e.key === 'Escape') closeModal() }}
        >
          <div className="glass-card rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-card">
            <div className="flex items-center justify-between p-5 border-b border-th-border/[0.08]">
              <h3 className="text-lg font-bold text-th-fg">{editing ? 'Aracı Düzenle' : 'Yeni Araç Ekle'}</h3>
              <button
                onClick={closeModal}
                aria-label="Kapat"
                className="w-8 h-8 rounded-full bg-th-overlay/5 flex items-center justify-center text-th-fg-muted hover:text-th-fg hover:bg-th-overlay/10 transition-all duration-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {formError && (
                <div role="alert" className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-sm font-semibold">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  {formError}
                </div>
              )}

              {/* Photo */}
              <div>
                <span className={labelCls}>Araç Fotoğrafı</span>
                <input
                  ref={imageInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={e => { pickImage(e.target.files?.[0] || null); e.target.value = '' }}
                />
                <button
                  type="button"
                  onClick={() => imageInput.current?.click()}
                  className="w-full h-36 rounded-xl border border-dashed border-th-border/30 bg-th-bg/60 flex flex-col items-center justify-center gap-2 text-th-fg-muted text-sm overflow-hidden"
                >
                  {imagePreview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={imagePreview} alt="Araç fotoğrafı" className="w-full h-full object-cover" />
                  ) : (
                    <>
                      <Camera className="w-7 h-7" />
                      Fotoğraf eklemek için dokunun
                    </>
                  )}
                </button>
                {imagePreview && (
                  <button
                    type="button"
                    onClick={() => { setImageFile(null); setImagePreview('') }}
                    className="mt-2 flex items-center gap-1 text-xs font-semibold text-red-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Fotoğrafı Kaldır
                  </button>
                )}
              </div>

              {/* Brand, model, package, year */}
              <div className="space-y-3">
                <span className={labelCls}>Marka &amp; Model</span>
                <select
                  aria-label="Marka"
                  value={form.make}
                  onChange={e => handleMakeChange(e.target.value)}
                  className={selectCls}
                >
                  <option value="">Marka Seçiniz</option>
                  {withCurrent(brands, form.make).map(b => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
                <select
                  aria-label="Model"
                  value={form.model}
                  onChange={e => handleModelChange(e.target.value)}
                  disabled={!form.make || loadingModels}
                  className={selectCls}
                >
                  <option value="">{loadingModels ? 'Yükleniyor...' : 'Model Seçiniz'}</option>
                  {withCurrent(models, form.model).map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
                {form.model && packages.length > 0 && (
                  <select
                    aria-label="Paket (isteğe bağlı)"
                    value={form.package}
                    onChange={e => setForm(prev => ({ ...prev, package: e.target.value }))}
                    className={selectCls}
                  >
                    <option value="">Paket Seçiniz</option>
                    {withCurrent(packages, form.package).map(p => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                )}
                <select
                  aria-label="Yıl"
                  value={form.year}
                  onChange={e => setForm(prev => ({ ...prev, year: e.target.value }))}
                  className={selectCls}
                >
                  <option value="">Yıl Seçiniz</option>
                  {withCurrent(YEARS.map(String), form.year).map(y => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>

              {/* Plate */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="arac-plaka" className="text-xs font-semibold text-th-fg-sub uppercase tracking-wide">Plaka Bilgisi</label>
                  {!editing && (
                    <label className="flex items-center gap-2 text-[13px] text-th-fg-muted cursor-pointer">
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
                    const plate = postRegister ? plateUpper(e.target.value) : garagePlateUpper(e.target.value)
                    setForm(prev => ({ ...prev, plate }))
                    if (plateError) setPlateError('')
                  }}
                  onBlur={validatePlate}
                  placeholder={platePlaceholder(form.isForeign)}
                  maxLength={plateMaxLength(form.isForeign)}
                  aria-invalid={!!plateError}
                  className={`${inputCls} font-mono tracking-widest ${plateError ? '!border-red-500' : ''}`}
                />
                {plateError && <p className="mt-1 text-xs font-semibold text-red-500">{plateError}</p>}
              </div>

              {/* Mileage + inspection date */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="arac-kilometre" className={labelCls}>Kilometre</label>
                  <input id="arac-kilometre"
                    type="text"
                    inputMode="numeric"
                    value={form.mileage}
                    onChange={e => setForm(prev => ({ ...prev, mileage: digitsOnly(e.target.value).slice(0, 9) }))}
                    placeholder="Örn: 120000"
                    aria-invalid={!!kmHint}
                    className={`${inputCls} ${kmHint ? '!border-red-500' : ''}`}
                  />
                  {kmHint && <p className="mt-1 text-xs font-semibold text-red-500">{kmHint}</p>}
                </div>
                <div>
                  <label htmlFor="arac-muayene-tarihi" className={labelCls}>Muayene Tarihi</label>
                  <input id="arac-muayene-tarihi"
                    type="date"
                    value={form.inspectionDate}
                    onChange={e => setForm(prev => ({ ...prev, inspectionDate: e.target.value }))}
                    className={inputCls}
                  />
                </div>
              </div>

              {/* Last maintenance + VIN */}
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

              {/* Fuel type */}
              <div>
                <span className={labelCls}>Yakıt Türü</span>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Yakıt Türü">
                  {FUEL_TYPES.map(f => (
                    <button
                      key={f}
                      type="button"
                      role="radio"
                      aria-checked={form.fuelType === f}
                      onClick={() => setForm(prev => ({ ...prev, fuelType: f }))}
                      className={`px-3 py-2 rounded-full border text-sm font-semibold transition-all duration-200 ${form.fuelType === f ? 'bg-brand-500 border-brand-500 text-surface-900' : 'border-th-border/20 text-th-fg-sub hover:border-brand-500/40'}`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 p-5 bg-th-overlay/[0.02] border-t border-th-border/[0.06] rounded-b-2xl">
              {plateError && <p className="mr-auto text-xs font-semibold text-red-500">{TEXT.fixPlate}</p>}
              <button onClick={closeModal} className={cancelBtn}>İptal</button>
              <button onClick={handleSubmit} disabled={submitting || !!plateError} className={primaryBtn}>
                {submitting ? 'Kaydediliyor...' : editing ? 'Kaydet' : 'Ekle'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      {deleting && (
        <Dialog
          title={TEXT.deleteTitle}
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
          icon={<div className="w-16 h-16 rounded-full bg-brand-500 flex items-center justify-center"><Car className="w-8 h-8 text-surface-900" /></div>}
          actions={<button onClick={() => setAdded(null)} className={primaryBtn}>Tamam</button>}
        >
          <p className="font-bold text-th-fg">{added.make} {added.model}</p>
          <p className="mb-3">{added.year}</p>
          <p>{TEXT.washAddedBody}</p>
        </Dialog>
      )}

      {preference && (
        <Dialog title="Kişiselleştirilmiş Deneyim" actions={
          <div className="grid w-full gap-2">
            <button className={primaryBtn} disabled={submitting} onClick={() => selectPreference(true)}>Sadece Aracıma Özel</button>
            <button className={cancelBtn} disabled={submitting} onClick={() => selectPreference(false)}>Tüm İçerikler</button>
          </div>
        }>
          <strong>{preference.name}</strong>
          <p>Yalnızca aracınıza uygun servisleri ve kampanyaları görmek ister misiniz?</p>
        </Dialog>
      )}

      {/* Added, verification suggested */}
      {verifyPrompt && (
        <Dialog
          title={TEXT.addedTitle}
          icon={<ShieldCheck className="w-10 h-10 text-brand-600" />}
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
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={TEXT.registrationTitle}>
          <div className="glass-card rounded-2xl w-full max-w-md shadow-card">
            <div className="flex items-center justify-between p-5 border-b border-th-border/[0.08]">
              <h3 className="flex items-center gap-2 text-lg font-bold text-th-fg">
                <FileText className="w-5 h-5 text-brand-600" />
                {registrationDone ? 'Başarılı!' : TEXT.registrationTitle}
              </h3>
              <button onClick={closeRegistration} disabled={uploading} aria-label="Kapat" className="w-8 h-8 rounded-full bg-th-overlay/5 flex items-center justify-center text-th-fg-muted hover:text-th-fg">
                <X className="w-4 h-4" />
              </button>
            </div>
            {registrationDone ? (
              <>
                <p className="p-5 text-sm text-th-fg-sub">{TEXT.registrationDone}</p>
                <div className="flex justify-end p-5 border-t border-th-border/[0.06]">
                  <button onClick={closeRegistration} className={primaryBtn}>Tamam</button>
                </div>
              </>
            ) : (
              <>
                <div className="p-5 space-y-4">
                  <p className="text-sm text-th-fg-sub">{registrationInfo(registration.name)}</p>
                  <p className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-brand-500/10 text-sm text-th-fg-sub">
                    <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0 text-brand-600" />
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
                    <label className="w-full h-40 rounded-xl border border-dashed border-th-border/30 flex flex-col items-center justify-center gap-1 text-th-fg-muted cursor-pointer">
                      <Camera className="w-8 h-8" />
                      <span className="text-sm font-semibold">Ruhsat Fotoğrafı Ekle</span>
                      <span className="text-xs">Kameradan çek veya galeriden seç</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                        className="hidden"
                        onChange={e => { pickRegistration(e.target.files?.[0] || null); e.target.value = '' }}
                      />
                    </label>
                  )}
                  {registrationError && <p role="alert" className="text-sm font-semibold text-red-500">{registrationError}</p>}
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
    </div>
  )
}
