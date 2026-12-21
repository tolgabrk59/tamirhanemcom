'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, User, Lock, Eye, EyeOff, Save, CheckCircle, XCircle, ShieldCheck, Mail, Phone, Camera, Trash2 } from 'lucide-react'
import { GENDERS, avatarError, isMobilePhone, phoneChanged as phoneDiffers, phoneDigits, profileError } from '@/lib/profileRules'

interface ThUser {
  id: number
  username: string
  jwt: string
  name?: string
  email?: string
  phone?: string
  firstName?: string
  lastName?: string
  adress?: string
  birthDate?: string
  gender?: string
  avatar?: string
}

type ToastType = 'success' | 'error' | 'info'

const inputCls = 'w-full px-4 py-3 rounded-xl bg-th-bg/60 border border-th-border/[0.1] text-th-fg placeholder-th-fg-muted text-sm focus:outline-none focus:border-brand-500/50 focus:ring-2 focus:ring-brand-500/10 transition-all duration-200 disabled:opacity-50'
const labelCls = 'block text-xs font-semibold text-th-fg-sub uppercase tracking-wide mb-2'

type VerifyTarget = { type: 'phone' | 'email'; value: string } | null

type ReauthMethod = 'password' | 'old_phone'
interface ReauthState {
  visible: boolean
  methods: ReauthMethod[]
  mode: ReauthMethod
  password: string
  code: string
  codeSent: boolean
  busy: boolean
  error: string | null
  last4: string
}
const emptyReauth: ReauthState = { visible: false, methods: [], mode: 'old_phone', password: '', code: '', codeSent: false, busy: false, error: null, last4: '' }

function storedUser(): ThUser | null {
  try {
    const user = JSON.parse(localStorage.getItem('th_user') || 'null')
    return user?.id && typeof user.jwt === 'string' && user.jwt.trim() ? user : null
  } catch { return null }
}

type Session = { user: ThUser; signal: AbortSignal; generation: number }

function currentUser(session: Session) {
  const stored = storedUser()
  return !session.signal.aborted && stored?.id === session.user.id && stored.jwt === session.user.jwt ? stored : null
}

function updateStoredUser(session: Session, patch: Partial<ThUser>) {
  const stored = currentUser(session)
  if (!stored || (patch.id != null && patch.id !== stored.id)) return null
  const next = { ...stored, ...patch, id: stored.id, jwt: stored.jwt }
  localStorage.setItem('th_user', JSON.stringify(next))
  return next
}

export default function ProfilDuzenlePage() {
  const router = useRouter()
  const [session, setSession] = useState<Session | null>(null)
  const generation = useRef(0)

  useEffect(() => {
    let controller: AbortController | undefined
    let previous: ThUser | null | undefined
    function sync(event?: Event) {
      if (event?.type === 'storage' && (event as StorageEvent).key && (event as StorageEvent).key !== 'th_user') return
      const user = event?.type === 'th-logout' ? null : storedUser()
      if (previous !== undefined && user?.id === previous?.id && user?.jwt === previous?.jwt) return
      previous = user
      controller?.abort()
      if (!user) {
        setSession(null)
        router.push('/')
        return
      }
      controller = new AbortController()
      setSession({ user, signal: controller.signal, generation: ++generation.current })
    }
    const events = ['th-auth', 'th-logout', 'storage', 'pageshow']
    events.forEach(name => window.addEventListener(name, sync))
    sync()
    return () => {
      controller?.abort()
      events.forEach(name => window.removeEventListener(name, sync))
    }
  }, [router])

  return session ? <ProfileEditor key={session.generation} session={session} /> : null
}

function ProfileEditor({ session }: { session: Session }) {
  const router = useRouter()
  const [user, setUser] = useState(session.user)
  const { signal } = session
  const active = () => !!currentUser(session)
  const verification = useRef(0)
  const [saving, setSaving] = useState(false)
  const [loadingProfile, setLoadingProfile] = useState(false)
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null)
  const [profileMsg, setProfileMsg] = useState<{ message: string; type: ToastType } | null>(null)
  const [passwordMsg, setPasswordMsg] = useState<{ message: string; type: ToastType } | null>(null)

  // Orijinal değerler (Strapi'den gelen)
  const originalEmail = useRef('')
  const originalPhone = useRef('')
  const verifiedPhone = useRef<string | null>(null)
  const phoneToken = useRef<string | null>(null)
  const avatarInput = useRef<HTMLInputElement>(null)
  const [avatar, setAvatar] = useState('')
  const [avatarBusy, setAvatarBusy] = useState(false)
  const [reauth, setReauth] = useState<ReauthState>(emptyReauth)

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    adress: '',
    birthDate: '',
    gender: 'Kadın',
  })

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  })

  const [showPasswords, setShowPasswords] = useState({ current: false, new: false, confirm: false })

  // OTP Modal state
  const [verifyTarget, setVerifyTarget] = useState<VerifyTarget>(null)
  const [otpCode, setOtpCode] = useState('')
  const [sendingOtp, setSendingOtp] = useState(false)
  const [verifyingOtp, setVerifyingOtp] = useState(false)
  const [otpSent, setOtpSent] = useState(false)
  const [otpCountdown, setOtpCountdown] = useState(0)

  useEffect(() => {
    let disposed = false
    async function load() {
      if (!currentUser(session)) return
      setLoadingProfile(true)
      try {
        const res = await fetch('/api/auth/profile', {
          headers: { Authorization: 'Bearer ' + session.user.jwt }, signal: session.signal, cache: 'no-store',
        })
        const data = await res.json()
        if (disposed || !res.ok || !data.success || data.user?.id !== session.user.id) return
        const updated = updateStoredUser(session, data.user)
        if (!updated) return
        setUser(updated)
        const u = data.user
        setForm({
          firstName: u.firstName || '',
          lastName: u.lastName || '',
          email: u.email || '',
          phone: u.phone || '',
          adress: u.adress || '',
          birthDate: u.birthDate || '',
          gender: u.gender || 'Kadın',
        })
        originalEmail.current = u.email || ''
        originalPhone.current = u.phone || ''
        setAvatar(u.avatar || '')
      } catch {
        // Keep the current session on transient network errors.
      } finally {
        if (!disposed && currentUser(session)) setLoadingProfile(false)
      }
    }
    void load()
    return () => { disposed = true }
  }, [session])

  // Countdown timer for OTP resend
  useEffect(() => {
    if (otpCountdown <= 0) return
    const t = setTimeout(() => currentUser(session) && setOtpCountdown(c => c - 1), 1000)
    return () => clearTimeout(t)
  }, [otpCountdown, session])

  const showToast = (message: string, type: ToastType) => {
    setToast({ message, type })
    setTimeout(() => active() && setToast(null), 3500)
  }

  // OTP Gönder
  const handleSendOtp = async (type: 'phone' | 'email', value: string) => {
    if (!active()) return
    const step = verification.current
    setSendingOtp(true)
    try {
      const res = await fetch('/api/profile/verify', {
        signal,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jwt: user.jwt, userId: user.id, type, value }),
      })
      const data = await res.json()
      if (!active() || step !== verification.current) return
      if (data.success) {
        setOtpSent(true)
        setOtpCountdown(60)
        showToast(type === 'phone' ? 'SMS gönderildi' : 'E-posta gönderildi', 'success')
      } else {
        showToast(data.error || (type === 'phone' ? 'Doğrulama kodu gönderilemedi.' : 'Kod gönderilemedi'), 'error')
      }
    } catch {
      if (!active() || step !== verification.current) return
      showToast(type === 'phone' ? 'Doğrulama kodu gönderilemedi. Bağlantınızı kontrol edin.' : 'Kod gönderilemedi', 'error')
    } finally {
      if (active() && step === verification.current) setSendingOtp(false)
    }
  }

  // OTP Doğrula
  const handleVerifyOtp = async () => {
    if (!active() || !verifyTarget || !otpCode) return
    const step = verification.current
    setVerifyingOtp(true)
    try {
      const res = await fetch('/api/profile/verify', {
        signal,
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jwt: user.jwt,
          userId: user.id,
          type: verifyTarget.type,
          value: verifyTarget.value,
          otp: otpCode,
        }),
      })
      const data = await res.json()
      if (!active() || step !== verification.current) return
      if (data.success && verifyTarget.type === 'phone') {
        verifiedPhone.current = phoneDigits(verifyTarget.value)
        phoneToken.current = typeof data.verificationToken === 'string' ? data.verificationToken : null
        closeVerifyModal()
        await saveProfile()
      } else if (data.success) {
        showToast('E-posta doğrulandı ve güncellendi!', 'success')
        // localStorage güncelle
        originalEmail.current = verifyTarget.value
        const updated = updateStoredUser(session, { email: verifyTarget.value })
        if (!updated) return
        setUser(updated)
        closeVerifyModal()
      } else {
        showToast(data.error || (verifyTarget.type === 'phone' ? 'Kod doğrulanamadı.' : 'Doğrulama başarısız'), 'error')
      }
    } catch {
      if (!active() || step !== verification.current) return
      showToast(verifyTarget.type === 'phone' ? 'Kod doğrulanamadı. Bağlantınızı kontrol edin.' : 'Doğrulama başarısız', 'error')
    } finally {
      if (active() && step === verification.current) setVerifyingOtp(false)
    }
  }

  const openVerifyModal = (type: 'phone' | 'email', value: string) => {
    verification.current++
    setSendingOtp(false)
    setVerifyingOtp(false)
    setVerifyTarget({ type, value })
    setOtpCode('')
    setOtpSent(false)
    setOtpCountdown(0)
    // Otomatik gönder
    handleSendOtp(type, value)
  }

  const closeVerifyModal = () => {
    verification.current++
    setSendingOtp(false)
    setVerifyingOtp(false)
    setVerifyTarget(null)
    setOtpCode('')
    setOtpSent(false)
    setOtpCountdown(0)
  }

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!active()) return

    const invalid = profileError({ name: form.firstName, surname: form.lastName, phone: form.phone, birthDate: form.birthDate, gender: form.gender }, originalPhone.current)
    if (invalid) {
      setProfileMsg({ message: invalid, type: 'error' })
      return
    }

    if (form.email !== originalEmail.current) {
      openVerifyModal('email', form.email)
      return
    }
    // Numara değiştiyse önce yeni numara SMS koduyla doğrulanır, kayıt doğrulamadan sonra yapılır
    const newPhone = phoneDigits(form.phone)
    if (newPhone && phoneDiffers(newPhone, originalPhone.current) && verifiedPhone.current !== newPhone) {
      openVerifyModal('phone', newPhone)
      return
    }

    await saveProfile()
  }

  const saveProfile = async (proof: { currentPassword?: string; oldPhoneToken?: string } = {}) => {
    if (!active()) return
    const requestUser = user
    const newPhone = phoneDigits(form.phone)
    const changingPhone = phoneDiffers(newPhone, originalPhone.current)
    const phone = changingPhone ? newPhone : originalPhone.current
    setProfileMsg(null)
    setSaving(true)
    try {
      const res = await fetch('/api/auth/profile', {
        signal,
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${requestUser.jwt}` },
        body: JSON.stringify({
          id: user.id,
          name: form.firstName,
          surname: form.lastName,
          phone,
          adress: form.adress,
          birthDate: form.birthDate || null,
          gender: form.gender || null,
          phoneVerificationToken: changingPhone && verifiedPhone.current === newPhone ? phoneToken.current : undefined,
          currentPassword: proof.currentPassword,
          oldPhoneVerificationToken: proof.oldPhoneToken,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!active()) return
      if (data.user?.id != null && data.user.id !== user.id) return
      if (!res.ok && (data.code === 'PHONE_CHANGE_REAUTH_REQUIRED' || data.code === 'PHONE_CHANGE_REAUTH_FAILED')) {
        const failed = data.code === 'PHONE_CHANGE_REAUTH_FAILED'
        setReauth(k => {
          const methods: ReauthMethod[] = Array.isArray(data.methods) && data.methods.length
            ? data.methods : (k.methods.length ? k.methods : ['old_phone'])
          return {
            visible: true,
            methods,
            mode: methods.includes(k.mode) ? k.mode : methods[0],
            password: '',
            code: '',
            codeSent: failed ? false : k.codeSent,
            busy: false,
            error: failed ? (data.error || 'Doğrulama başarısız.') : null,
            last4: data.oldPhoneLast4 || phoneDigits(originalPhone.current).slice(-4),
          }
        })
        return
      }
      if (!res.ok || data.success === false) {
        if (data.code === 'PHONE_NOT_VERIFIED') {
          verifiedPhone.current = null
          phoneToken.current = null
        }
        setReauth(k => ({ ...k, visible: false }))
        setProfileMsg({ message: data.error || 'Profil güncellenirken bir hata oluştu.', type: 'error' })
      } else {
        const firstName = form.firstName.trim()
        const lastName = form.lastName.trim()
        const updated = {
          firstName,
          lastName,
          name: [firstName, lastName].filter(Boolean).join(' ') || requestUser.name,
          phone,
          adress: form.adress.trim(),
          birthDate: form.birthDate,
          gender: form.gender,
        }
        originalPhone.current = phone
        verifiedPhone.current = null
        phoneToken.current = null
        setForm(p => ({ ...p, firstName, lastName, phone, adress: updated.adress || '' }))
        setReauth(emptyReauth)
        const merged = updateStoredUser(session, updated)
        if (!merged) return
        setUser(merged)
        setProfileMsg({ message: 'Başarılı! Profil bilgileriniz başarıyla güncellendi.', type: 'success' })
        setTimeout(() => active() && setProfileMsg(null), 4000)
      }
    } catch {
      if (!active()) return
      setReauth(k => ({ ...k, visible: false }))
      setProfileMsg({ message: 'Profil güncellenemedi', type: 'error' })
    } finally {
      if (active()) setSaving(false)
    }
  }

  // Kayıtlı numara değişirken kimlik doğrulama: mevcut şifre ya da eski numaraya gelen kod
  const sendOldPhoneCode = async () => {
    if (!active()) return
    setReauth(k => ({ ...k, busy: true, error: null }))
    try {
      const res = await fetch('/api/profile/verify', {
        signal,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jwt: user.jwt, userId: user.id, type: 'old_phone' }),
      })
      const data = await res.json().catch(() => ({}))
      if (!active()) return
      const ok = res.ok && data.success === true
      setReauth(k => ({ ...k, busy: false, codeSent: ok || k.codeSent, error: ok ? null : (data.error || 'Kod gönderilemedi.') }))
    } catch {
      if (!active()) return
      setReauth(k => ({ ...k, busy: false, error: 'Kod gönderilemedi. Bağlantınızı kontrol edin.' }))
    }
  }

  const confirmReauth = async () => {
    if (!active()) return
    if (reauth.mode === 'password') {
      if (!reauth.password) { setReauth(k => ({ ...k, error: 'Lütfen mevcut şifrenizi girin.' })); return }
      setReauth(k => ({ ...k, busy: true, error: null }))
      await saveProfile({ currentPassword: reauth.password })
      if (!active()) return
      setReauth(k => ({ ...k, busy: false }))
      return
    }
    if (!/^\d{6}$/.test(reauth.code)) { setReauth(k => ({ ...k, error: 'Lütfen 6 haneli kodu girin.' })); return }
    setReauth(k => ({ ...k, busy: true, error: null }))
    try {
      const res = await fetch('/api/profile/verify', {
        signal,
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jwt: user.jwt, userId: user.id, type: 'old_phone', otp: reauth.code }),
      })
      const data = await res.json().catch(() => ({}))
      if (!active()) return
      if (!res.ok || data.success !== true || typeof data.verificationToken !== 'string') {
        setReauth(k => ({ ...k, busy: false, error: data.error || 'Kod doğrulanamadı.' }))
        return
      }
      await saveProfile({ oldPhoneToken: data.verificationToken })
      if (!active()) return
      setReauth(k => ({ ...k, busy: false }))
    } catch {
      if (!active()) return
      setReauth(k => ({ ...k, busy: false, error: 'Kod doğrulanamadı. Bağlantınızı kontrol edin.' }))
    }
  }

  const storeAvatar = (url: string) => {
    setAvatar(url)
    updateStoredUser(session, { avatar: url })
  }

  const handleAvatarUpload = async (file: File | undefined) => {
    if (avatarInput.current) avatarInput.current.value = ''
    if (!active() || !file) return
    const invalid = avatarError(file)
    if (invalid) { showToast(invalid, 'error'); return }
    setAvatarBusy(true)
    try {
      const body = new FormData()
      body.append('files', file)
      const res = await fetch('/api/user/avatar', { signal, method: 'POST', headers: { Authorization: `Bearer ${user.jwt}` }, body })
      const data = await res.json().catch(() => ({}))
      if (!active()) return
      if (!res.ok || data.success !== true) throw new Error(data.error || 'Fotoğraf yüklenemedi')
      storeAvatar(data.avatar || '')
      showToast('Profil fotoğrafınız güncellendi!', 'success')
    } catch (e) {
      if (!active()) return
      showToast(`Profil fotoğrafı yüklenirken bir hata oluştu: ${e instanceof Error ? e.message : 'Fotoğraf yüklenemedi'}`, 'error')
    } finally {
      if (active()) setAvatarBusy(false)
    }
  }

  const handleAvatarRemove = async () => {
    if (!active()) return
    if (!window.confirm('Profil fotoğrafınızı kaldırmak istediğinizden emin misiniz?')) return
    setAvatarBusy(true)
    try {
      const res = await fetch('/api/user/avatar', { signal, method: 'DELETE', headers: { Authorization: `Bearer ${user.jwt}` } })
      const data = await res.json().catch(() => ({}))
      if (!active()) return
      if (!res.ok || data.success !== true) throw new Error(data.error || 'Profil fotoğrafı kaldırılamadı')
      storeAvatar('')
      showToast('Profil fotoğrafınız kaldırıldı!', 'success')
    } catch (e) {
      if (!active()) return
      showToast(e instanceof Error ? e.message : 'Profil fotoğrafı kaldırılamadı', 'error')
    } finally {
      if (active()) setAvatarBusy(false)
    }
  }

  const handlePasswordSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!active()) return
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordMsg({ message: 'Yeni şifreler eşleşmiyor', type: 'error' })
      return
    }
    if (passwordForm.newPassword.length < 6) {
      setPasswordMsg({ message: 'Şifre en az 6 karakter olmalı', type: 'error' })
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/auth/change-password', {
        signal,
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.jwt}` },
        body: JSON.stringify({
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!active()) return
      if (!res.ok || data.success === false) {
        setPasswordMsg({ message: data.error || 'Mevcut şifre hatalı', type: 'error' })
      } else {
        setPasswordMsg({ message: 'Değişiklik Kaydedildi', type: 'success' })
        setTimeout(() => active() && setPasswordMsg(null), 4000)
        setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
      }
    } catch {
      if (!active()) return
      setPasswordMsg({ message: 'Şifre değiştirilemedi', type: 'error' })
    } finally {
      if (active()) setSaving(false)
    }
  }

  const displayName = [form.firstName, form.lastName].filter(Boolean).join(' ') || user.username
  const initial = displayName.charAt(0).toUpperCase()
  const emailChanged = form.email !== originalEmail.current && form.email !== ''
  const phoneChanged = form.phone !== '' && phoneDiffers(form.phone, originalPhone.current)
  const reauthCodeStep = reauth.mode === 'old_phone' && !reauth.codeSent

  return (
    <div className="min-h-screen bg-th-bg pt-20 pb-24 lg:pb-8 lg:pl-16 animate-fade-in">
      <div className="max-w-3xl mx-auto px-4 py-6">

        {/* Toast (OTP/genel bildirimler için) */}
        {toast && (
          <div role="status" aria-live="polite" className={`fixed top-6 right-6 z-50 flex items-center gap-3 px-5 py-4 rounded-2xl shadow-xl text-sm font-bold transition-all duration-300 ${
            toast.type === 'success' ? 'bg-emerald-500 text-white' :
            toast.type === 'error' ? 'bg-red-500 text-white' :
            'bg-brand-500 text-surface-900'
          }`}>
            {toast.type === 'success' ? <CheckCircle className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
            {toast.message}
          </div>
        )}

        {/* Geri */}
        <button
          onClick={() => router.back()}
          className="flex items-center gap-2 text-th-fg-muted hover:text-th-fg text-sm font-semibold mb-6 transition-colors duration-200 group"
        >
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform duration-200" />
          Geri
        </button>

        {/* Profil Kart */}
        <div className="glass-card rounded-2xl p-6 mb-6 flex items-center gap-5">
          <div className="w-20 h-20 rounded-full bg-brand-500/15 border-2 border-brand-500/40 flex items-center justify-center text-brand-500 font-black text-3xl flex-shrink-0 overflow-hidden">
            {avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatar} alt="Profil fotoğrafı" className="w-full h-full object-cover" />
            ) : loadingProfile ? '…' : initial}
          </div>
          <div className="min-w-0">
            <h1 className="text-xl font-black text-th-fg">{displayName}</h1>
            {form.email && <p className="text-sm text-th-fg-muted mt-1">{form.email}</p>}
            {form.phone && <p className="text-sm text-th-fg-muted">{form.phone}</p>}
            <div className="flex flex-wrap items-center gap-2 mt-3">
              <input
                ref={avatarInput}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                aria-label="Profil fotoğrafı seç"
                onChange={e => handleAvatarUpload(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => avatarInput.current?.click()}
                disabled={avatarBusy || loadingProfile}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-brand-500/15 text-brand-500 text-xs font-bold hover:bg-brand-500/25 transition-colors disabled:opacity-50"
              >
                <Camera className="w-3.5 h-3.5" />
                {avatarBusy ? 'İşleniyor...' : avatar ? 'Fotoğrafı Değiştir' : 'Fotoğraf Yükle'}
              </button>
              {avatar && (
                <button
                  type="button"
                  onClick={handleAvatarRemove}
                  disabled={avatarBusy}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-th-border/10 text-th-fg-muted text-xs font-bold hover:text-red-400 hover:border-red-400/30 transition-colors disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Kaldır
                </button>
              )}
            </div>
            <p className="text-xs text-th-fg-muted mt-2">JPEG, PNG veya WebP, en fazla 5 MB</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

          {/* Kişisel Bilgiler */}
          <div className="glass-card rounded-2xl p-6">
            <div className="flex items-center gap-3 mb-5 pb-4 border-b border-th-border/[0.08]">
              <div className="w-8 h-8 rounded-lg bg-brand-500/10 flex items-center justify-center">
                <User className="w-4 h-4 text-brand-500" />
              </div>
              <h2 className="text-base font-bold text-th-fg">Kişisel Bilgiler</h2>
            </div>

            <form onSubmit={handleProfileSave} className="space-y-4">
              <div>
                <label htmlFor="pf-kullanici" className={labelCls}>Kullanıcı Adı</label>
                <input id="pf-kullanici" type="text" value={user.username || ''} readOnly disabled className={`${inputCls} opacity-60 cursor-not-allowed`} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pf-ad" className={labelCls}>Ad</label>
                  <input id="pf-ad" autoComplete="given-name" type="text" value={form.firstName} onChange={e => setForm(p => ({ ...p, firstName: e.target.value }))} placeholder="Adınız" required disabled={loadingProfile} className={inputCls} />
                </div>
                <div>
                  <label htmlFor="pf-soyad" className={labelCls}>Soyad</label>
                  <input id="pf-soyad" autoComplete="family-name" type="text" value={form.lastName} onChange={e => setForm(p => ({ ...p, lastName: e.target.value }))} placeholder="Soyadınız" required disabled={loadingProfile} className={inputCls} />
                </div>
              </div>

              {/* E-posta — doğrulama gerekli */}
              <div>
                <label htmlFor="pf-eposta" className={labelCls}>E-Posta</label>
                <div className="relative">
                  <input
                    id="pf-eposta"
                    autoComplete="email"
                    type="email"
                    value={form.email}
                    onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
                    placeholder="email@example.com"
                    disabled={loadingProfile}
                    className={`${inputCls} ${emailChanged ? 'border-amber-500/40 pr-24' : ''}`}
                  />
                  {emailChanged && (
                    <button
                      type="button"
                      onClick={() => openVerifyModal('email', form.email)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/15 text-amber-400 text-xs font-bold hover:bg-amber-500/25 transition-colors"
                    >
                      <Mail className="w-3 h-3" /> Doğrula
                    </button>
                  )}
                </div>
                {emailChanged && <p className="text-xs text-amber-400 mt-1">E-posta doğrulandıktan sonra kaydedilir</p>}
              </div>

              {/* Telefon — doğrulama gerekli */}
              <div>
                <label htmlFor="pf-telefon" className={labelCls}>Telefon</label>
                <div className="relative">
                  <input
                    id="pf-telefon"
                    autoComplete="tel-national"
                    type="tel"
                    value={form.phone}
                    onChange={e => setForm(p => ({ ...p, phone: e.target.value }))}
                    placeholder="5XXXXXXXXX"
                    maxLength={10}
                    disabled={loadingProfile}
                    className={`${inputCls} ${phoneChanged ? 'border-amber-500/40 pr-24' : ''}`}
                  />
                  {phoneChanged && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!isMobilePhone(form.phone)) { showToast('Lütfen 5XX ile başlayan 10 haneli cep telefonu numaranızı girin.', 'error'); return }
                        openVerifyModal('phone', phoneDigits(form.phone))
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/15 text-amber-400 text-xs font-bold hover:bg-amber-500/25 transition-colors"
                    >
                      <Phone className="w-3 h-3" /> Doğrula
                    </button>
                  )}
                </div>
                {phoneChanged && <p className="text-xs text-amber-400 mt-1">Telefon SMS ile doğrulandıktan sonra kaydedilir</p>}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pf-dogum" className={labelCls}>Doğum Tarihi</label>
                  <input id="pf-dogum" autoComplete="bday" type="date" value={form.birthDate} onChange={e => setForm(p => ({ ...p, birthDate: e.target.value }))} disabled={loadingProfile} className={inputCls} />
                </div>
                <div>
                  <label htmlFor="pf-cinsiyet" className={labelCls}>Cinsiyet</label>
                  <select id="pf-cinsiyet" value={form.gender} onChange={e => setForm(p => ({ ...p, gender: e.target.value }))} disabled={loadingProfile} className={inputCls}>
                    {GENDERS.map(g => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="pf-adres" className={labelCls}>Adres</label>
                <textarea id="pf-adres" autoComplete="street-address" value={form.adress} onChange={e => setForm(p => ({ ...p, adress: e.target.value }))} placeholder="Adresinizi girin" rows={3} disabled={loadingProfile} className={`${inputCls} resize-none`} />
              </div>

              <button
                type="submit"
                disabled={saving || loadingProfile || emailChanged}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-full bg-brand-500 hover:bg-brand-600 text-surface-900 font-bold text-sm transition-all duration-200 disabled:opacity-50 shadow-glow-sm hover:-translate-y-0.5"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Kaydediliyor...' : emailChanged ? 'Önce e-postayı doğrulayın' : 'Değişiklikleri Kaydet'}
              </button>

              {profileMsg && (
                <div role="alert" className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold ${
                  profileMsg.type === 'success' ? 'bg-emerald-500 text-white' : 'bg-red-500 text-white'
                }`}>
                  {profileMsg.type === 'success' ? <CheckCircle className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
                  {profileMsg.message}
                </div>
              )}
            </form>
          </div>

          {/* Şifre Değiştir */}
          <div className="glass-card rounded-2xl p-6">
            <div className="flex items-center gap-3 mb-5 pb-4 border-b border-th-border/[0.08]">
              <div className="w-8 h-8 rounded-lg bg-brand-500/10 flex items-center justify-center">
                <Lock className="w-4 h-4 text-brand-500" />
              </div>
              <h2 className="text-base font-bold text-th-fg">Şifre Değiştir</h2>
            </div>

            <form onSubmit={handlePasswordSave} className="space-y-4">
              {([
                { key: 'current', label: 'Mevcut Şifre', field: 'currentPassword', placeholder: '••••••••' },
                { key: 'new', label: 'Yeni Şifre', field: 'newPassword', placeholder: '••••••••', hint: 'En az 6 karakter olmalıdır' },
                { key: 'confirm', label: 'Yeni Şifre (Tekrar)', field: 'confirmPassword', placeholder: '••••••••' },
              ] as Array<{ key: 'current' | 'new' | 'confirm'; label: string; field: 'currentPassword' | 'newPassword' | 'confirmPassword'; placeholder: string; hint?: string }>).map(({ key, label, field, placeholder, hint }) => (
                <div key={key}>
                  <label htmlFor={`pf-sifre-${key}`} className={labelCls}>{label}</label>
                  <div className="relative">
                    <input
                      id={`pf-sifre-${key}`}
                      autoComplete={key === 'current' ? 'current-password' : 'new-password'}
                      type={showPasswords[key] ? 'text' : 'password'}
                      value={passwordForm[field]}
                      onChange={e => setPasswordForm(p => ({ ...p, [field]: e.target.value }))}
                      placeholder={placeholder}
                      className={`${inputCls} pr-11`}
                    />
                    <button type="button" onClick={() => setShowPasswords(p => ({ ...p, [key]: !p[key] }))} aria-label={showPasswords[key] ? 'Şifreyi gizle' : 'Şifreyi göster'} className="absolute right-3 top-1/2 -translate-y-1/2 text-th-fg-muted hover:text-th-fg">
                      {showPasswords[key] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {hint && <p className="text-xs text-th-fg-muted mt-1">{hint}</p>}
                </div>
              ))}

              <button type="submit" disabled={saving} className="w-full flex items-center justify-center gap-2 py-3 rounded-full bg-brand-500 hover:bg-brand-600 text-surface-900 font-bold text-sm transition-all duration-200 disabled:opacity-50 shadow-glow-sm hover:-translate-y-0.5">
                <Lock className="w-4 h-4" />
                {saving ? 'Güncelleniyor...' : 'Şifreyi Güncelle'}
              </button>

              {passwordMsg && (
                <div role="alert" className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold ${
                  passwordMsg.type === 'success' ? 'bg-emerald-500 text-white' : 'bg-red-500 text-white'
                }`}>
                  {passwordMsg.type === 'success' ? <CheckCircle className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
                  {passwordMsg.message}
                </div>
              )}
            </form>
          </div>
        </div>
      </div>

      {/* OTP Doğrulama Modalı */}
      {verifyTarget && (
        <div role="dialog" aria-modal="true" aria-label="Doğrulama" className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onKeyDown={e => { if (e.key === 'Escape') closeVerifyModal() }}>
          <div className="glass-card rounded-2xl w-full max-w-sm p-6 shadow-card">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-full bg-brand-500/15 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5 text-brand-500" />
              </div>
              <div>
                <h3 className="text-base font-bold text-th-fg">
                  {verifyTarget.type === 'phone' ? 'Yeni Numaranızı Doğrulayın' : 'E-Posta Doğrulama'}
                </h3>
                <p className="text-xs text-th-fg-muted">
                  {verifyTarget.type === 'phone'
                    ? `${verifyTarget.value} numarasına gönderdiğimiz 6 haneli kodu girin.`
                    : `${verifyTarget.value} adresine e-posta gönderildi`}
                </p>
              </div>
            </div>

            <div className="mb-4">
              <label htmlFor="pf-otp" className={labelCls}>Doğrulama Kodu</label>
              <input
                id="pf-otp"
                autoComplete="one-time-code"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={otpCode}
                onChange={e => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="• • • • • •"
                maxLength={6}
                className={`${inputCls} text-center text-xl font-bold tracking-[0.5em]`}
                autoFocus
              />
            </div>

            <button
              onClick={handleVerifyOtp}
              disabled={verifyingOtp || otpCode.length < 6}
              className="w-full py-3 rounded-full bg-brand-500 hover:bg-brand-600 text-surface-900 font-bold text-sm mb-3 disabled:opacity-50 transition-all duration-200"
            >
              {verifyingOtp ? 'Doğrulanıyor...' : verifyTarget.type === 'phone' ? 'Doğrula ve Kaydet' : 'Doğrula'}
            </button>

            <div className="flex items-center justify-between">
              <button
                onClick={() => {
                  if (otpCountdown === 0) {
                    handleSendOtp(verifyTarget.type, verifyTarget.value)
                  }
                }}
                disabled={sendingOtp || otpCountdown > 0}
                className="text-xs text-brand-500 hover:text-brand-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                {sendingOtp ? 'Gönderiliyor...' : otpCountdown > 0 ? `Tekrar gönder (${otpCountdown}s)` : 'Tekrar gönder'}
              </button>
              <button onClick={closeVerifyModal} className="text-xs text-th-fg-muted hover:text-th-fg transition-colors">
                İptal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Numara değişikliği kimlik doğrulama */}
      {reauth.visible && (
        <div role="dialog" aria-modal="true" aria-label="Kimliğinizi Doğrulayın" className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onKeyDown={e => { if (e.key === 'Escape' && !reauth.busy) setReauth(k => ({ ...k, visible: false, password: '', code: '', error: null })) }}>
          <div className="glass-card rounded-2xl w-full max-w-sm p-6 shadow-card">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-full bg-brand-500/15 flex items-center justify-center flex-shrink-0">
                <ShieldCheck className="w-5 h-5 text-brand-500" />
              </div>
              <div>
                <h3 className="text-base font-bold text-th-fg">Kimliğinizi Doğrulayın</h3>
                <p className="text-xs text-th-fg-muted">
                  {reauth.mode === 'password'
                    ? 'Hesabınızın güvenliği için numaranızı değiştirmeden önce mevcut şifrenizi girin.'
                    : reauth.codeSent
                      ? `Kayıtlı numaranıza (•••${reauth.last4}) gönderdiğimiz 6 haneli kodu girin.`
                      : `Hesabınızın güvenliği için kayıtlı numaranıza (•••${reauth.last4}) bir doğrulama kodu göndereceğiz.`}
                </p>
              </div>
            </div>

            {reauth.mode === 'password' ? (
              <div className="mb-4">
                <label htmlFor="pf-reauth-sifre" className={labelCls}>Mevcut Şifre</label>
                <input
                  id="pf-reauth-sifre"
                  autoComplete="current-password"
                  type="password"
                  value={reauth.password}
                  onChange={e => setReauth(k => ({ ...k, password: e.target.value, error: null }))}
                  placeholder="Mevcut şifreniz"
                  disabled={reauth.busy}
                  className={inputCls}
                  autoFocus
                />
              </div>
            ) : reauth.codeSent ? (
              <div className="mb-4">
                <label htmlFor="pf-reauth-kod" className={labelCls}>Doğrulama Kodu</label>
                <input
                  id="pf-reauth-kod"
                  autoComplete="one-time-code"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={reauth.code}
                  onChange={e => setReauth(k => ({ ...k, code: e.target.value.replace(/\D/g, '').slice(0, 6), error: null }))}
                  placeholder="• • • • • •"
                  maxLength={6}
                  disabled={reauth.busy}
                  className={`${inputCls} text-center text-xl font-bold tracking-[0.5em]`}
                  autoFocus
                />
              </div>
            ) : null}

            {reauth.error && <p role="alert" className="text-xs text-red-400 text-center mb-3">{reauth.error}</p>}

            <button
              onClick={reauthCodeStep ? sendOldPhoneCode : confirmReauth}
              disabled={reauth.busy}
              className="w-full py-3 rounded-full bg-brand-500 hover:bg-brand-600 text-surface-900 font-bold text-sm mb-3 disabled:opacity-50 transition-all duration-200"
            >
              {reauth.busy ? 'Lütfen bekleyin...' : reauthCodeStep ? 'Kod Gönder' : 'Doğrula ve Kaydet'}
            </button>

            <div className="flex items-center justify-between">
              {reauth.methods.length > 1 ? (
                <button
                  onClick={() => setReauth(k => ({ ...k, mode: k.mode === 'password' ? 'old_phone' : 'password', error: null }))}
                  disabled={reauth.busy}
                  className="text-xs text-brand-500 hover:text-brand-400 disabled:opacity-40 transition-colors"
                >
                  {reauth.mode === 'password' ? 'Eski numarama kod gönder' : 'Şifremle doğrula'}
                </button>
              ) : reauth.mode === 'old_phone' && reauth.codeSent ? (
                <button onClick={sendOldPhoneCode} disabled={reauth.busy} className="text-xs text-brand-500 hover:text-brand-400 disabled:opacity-40 transition-colors">
                  Kodu tekrar gönder
                </button>
              ) : <span />}
              <button
                onClick={() => setReauth(k => ({ ...k, visible: false, password: '', code: '', error: null }))}
                disabled={reauth.busy}
                className="text-xs text-th-fg-muted hover:text-th-fg disabled:opacity-40 transition-colors"
              >
                Vazgeç
              </button>
            </div>

            {reauth.mode === 'old_phone' && !reauth.methods.includes('password') && (
              <p className="text-xs text-th-fg-muted text-center mt-3">Eski numaranıza erişiminiz yoksa destek ekibimizle iletişime geçin.</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
