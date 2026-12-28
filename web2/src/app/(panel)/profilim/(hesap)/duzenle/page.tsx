'use client'

import { useState, useEffect, useLayoutEffect, useRef, useCallback, type ReactNode } from 'react'
import {
  MciAccountQuestion, MciCakeVariantOutline, MciCellphoneMessage, MciCheckCircle, MciCheckDecagram, MciChevronDown, MciCloseCircle, MciEye, MciEyeOff,
  MciGenderFemale, MciGenderMale, MciLock, MciMapMarker, MciPencilOutline, MciShieldLock,
} from '@/components/icons/mobil'
import { BIRTH_MAX, BIRTH_MIN, GENDERS, calculateAge, formatPhone, phoneChanged as phoneDiffers, phoneDigits, profileError, saveAvatar, storedPhone } from '@/lib/profileRules'
import { useDeleteAccount } from '@/lib/useDeleteAccount'
import { cn } from '@/lib/utils'
import AccountPage from '@/components/account/AccountPage'
import LocationPicker from '@/components/account/LocationPicker'
import ProfilePhotoDialog from '@/components/account/ProfilePhotoDialog'
import { AppAlert, type AlertState } from '@/components/shared/AppAlert'
import { Loader } from '@/components/shared/Loader'
import { LoginRequired } from '@/components/panel/RequireAccount'
import { useGoBack } from '@/components/panel/useGoBack'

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

const inputCls = 'w-full min-h-12 px-3.5 py-3 rounded-xl bg-white dark:bg-th-bg border border-black/[0.07] dark:border-th-border/20 text-th-fg placeholder-th-fg-muted text-sm lg:text-base focus:outline-none focus:border-brand-500/50 focus:ring-2 focus:ring-brand-500/20 transition-all duration-200 disabled:opacity-50'
const labelCls = 'block !text-xs lg:!text-sm !font-semibold text-th-fg-sub mb-1.5'
const cardCls = 'rounded-[18px] border border-[rgba(200,210,220,0.3)] bg-[rgba(245,247,250,0.95)] p-4 lg:p-5 shadow-[0_8px_18px_rgba(100,116,139,0.08)] dark:border-th-border/20 dark:bg-th-overlay/[0.04]'
/** Mobile EditProfile.tsx: gender-female, gender-male, account-question. */
const GENDER_ICONS: Record<string, typeof MciLock> = { Kadın: MciGenderFemale, Erkek: MciGenderMale }
const primaryCls = 'flex min-h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-gradient-to-b from-[#FFD32E] to-[#FFC507] px-4 py-3 text-[15px] lg:text-base font-extrabold text-mobile-ink transition hover:brightness-95 disabled:opacity-50'

type VerifyType = 'phone' | 'email'
type VerifyTarget = { type: VerifyType; value: string } | null
const VERIFY_TEXT = {
  phone: { sendFailed: 'Doğrulama kodu gönderilemedi.', sendOffline: 'Doğrulama kodu gönderilemedi. Bağlantınızı kontrol edin.', failed: 'Kod doğrulanamadı.', offline: 'Kod doğrulanamadı. Bağlantınızı kontrol edin.' },
  email: { sendFailed: 'Kod gönderilemedi', sendOffline: 'Kod gönderilemedi', failed: 'Doğrulama başarısız', offline: 'Doğrulama başarısız' },
}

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
  // undefined: th_user not read yet; null: no usable session in it.
  const [session, setSession] = useState<Session | null>()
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
  }, [])

  if (session === undefined) return null
  return session ? <ProfileEditor key={session.generation} session={session} /> : <LoginRequired />
}

function ProfileEditor({ session }: { session: Session }) {
  const back = useGoBack()
  const [user, setUser] = useState(session.user)
  const { signal } = session
  const active = () => !!currentUser(session)
  const verification = useRef(0)
  const [saving, setSaving] = useState(false)
  // The form is drawn only over the stored record: an empty one would overwrite the address and the birth date.
  const [loaded, setLoaded] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [passwordMsg, setPasswordMsg] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  const [alert, show] = useState<AlertState>(null)
  const closeAlert = useCallback(() => show(null), [])
  const { deleting, deleteAccount } = useDeleteAccount(user.id, show)

  // Orijinal değerler (Strapi'den gelen)
  const originalEmail = useRef('')
  const originalPhone = useRef('')
  const originalBirth = useRef('')
  const verifiedPhone = useRef<string | null>(null)
  const phoneToken = useRef<string | null>(null)
  const [avatar, setAvatar] = useState('')
  const [open, setOpen] = useState<'photo' | 'map' | null>(null)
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
  const [otpError, setOtpError] = useState('')
  const [sendingOtp, setSendingOtp] = useState(false)
  const [verifyingOtp, setVerifyingOtp] = useState(false)
  const [otpCountdown, setOtpCountdown] = useState(0)

  useEffect(() => {
    let disposed = false
    async function load() {
      if (!currentUser(session)) return
      setLoaded('loading')
      try {
        const res = await fetch('/api/auth/profile', {
          headers: { Authorization: 'Bearer ' + session.user.jwt }, signal: session.signal, cache: 'no-store',
        })
        const data = await res.json()
        if (disposed) return
        if (!res.ok || !data.success || data.user?.id !== session.user.id) return setLoaded('error')
        const updated = updateStoredUser(session, data.user)
        if (!updated) return
        setUser(updated)
        const u = data.user
        setForm({
          firstName: u.firstName || '',
          lastName: u.lastName || '',
          email: u.email || '',
          phone: storedPhone(u.phone),
          adress: u.adress || '',
          birthDate: u.birthDate || '',
          gender: u.gender || 'Kadın',
        })
        originalEmail.current = u.email || ''
        originalPhone.current = u.phone || ''
        originalBirth.current = u.birthDate || ''
        setAvatar(u.avatar || '')
        setLoaded('ready')
      } catch {
        // Keep the current session on transient network errors.
        if (!disposed && currentUser(session)) setLoaded('error')
      }
    }
    void load()
    return () => { disposed = true }
  }, [session, attempt])

  // Countdown timer for OTP resend
  useEffect(() => {
    if (otpCountdown <= 0) return
    const t = setTimeout(() => currentUser(session) && setOtpCountdown(c => c - 1), 1000)
    return () => clearTimeout(t)
  }, [otpCountdown, session])

  // OTP Gönder
  const handleSendOtp = async (type: VerifyType, value: string) => {
    if (!active()) return
    const step = verification.current
    setSendingOtp(true)
    setOtpError('')
    try {
      const res = await fetch('/api/profile/verify', {
        signal,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jwt: user.jwt, userId: user.id, type, value }),
      })
      const data = await res.json()
      if (!active() || step !== verification.current) return
      if (data.success) setOtpCountdown(60)
      else setOtpError(data.error || VERIFY_TEXT[type].sendFailed)
    } catch {
      if (!active() || step !== verification.current) return
      setOtpError(VERIFY_TEXT[type].sendOffline)
    } finally {
      if (active() && step === verification.current) setSendingOtp(false)
    }
  }

  // OTP Doğrula
  const handleVerifyOtp = async () => {
    if (!active() || !verifyTarget) return
    if (!/^\d{6}$/.test(otpCode)) { setOtpError('Lütfen 6 haneli kodu girin.'); return }
    const step = verification.current
    setVerifyingOtp(true)
    setOtpError('')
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
        // localStorage güncelle
        originalEmail.current = verifyTarget.value
        const updated = updateStoredUser(session, { email: verifyTarget.value })
        if (!updated) return
        setUser(updated)
        closeVerifyModal()
        // The e-mail is stored now; the rest of the form goes on.
        await verifyPhoneAndSave()
      } else {
        setOtpError(data.error || VERIFY_TEXT[verifyTarget.type].failed)
      }
    } catch {
      if (!active() || step !== verification.current) return
      setOtpError(VERIFY_TEXT[verifyTarget.type].offline)
    } finally {
      if (active() && step === verification.current) setVerifyingOtp(false)
    }
  }

  const openVerifyModal = (type: VerifyType, value: string) => {
    closeVerifyModal()
    setVerifyTarget({ type, value })
    // Otomatik gönder
    handleSendOtp(type, value)
  }

  const closeVerifyModal = () => {
    verification.current++
    setSendingOtp(false)
    setVerifyingOtp(false)
    setVerifyTarget(null)
    setOtpCode('')
    setOtpError('')
    setOtpCountdown(0)
  }

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!active()) return

    const invalid = profileError({ name: form.firstName, surname: form.lastName, phone: form.phone, birthDate: form.birthDate, gender: form.gender }, originalPhone.current)
    if (invalid) {
      const missing = !form.firstName.trim() || !form.lastName.trim()
      show({ title: missing ? 'Eksik Bilgi' : invalid.includes('5XX') ? 'Geçersiz Numara' : 'Hata', message: invalid })
      return
    }
    // A stored date outside the mobile years may stay; a new one must be inside them.
    if (form.birthDate && form.birthDate !== originalBirth.current && (form.birthDate < BIRTH_MIN || form.birthDate > BIRTH_MAX)) {
      show({ title: 'Hata', message: 'Doğum yılı 1931 ile 2010 arasında olmalıdır.' })
      return
    }

    if (emailChanged) {
      openVerifyModal('email', form.email.trim())
      return
    }
    await verifyPhoneAndSave()
  }

  const verifyPhoneAndSave = async () => {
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
        show({ title: 'Hata', message: data.error || 'Profil güncellenirken bir hata oluştu.' })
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
        originalBirth.current = form.birthDate
        verifiedPhone.current = null
        phoneToken.current = null
        setForm(p => ({ ...p, firstName, lastName, email: originalEmail.current, phone: storedPhone(phone), adress: updated.adress || '' }))
        setReauth(emptyReauth)
        const merged = updateStoredUser(session, updated)
        if (!merged) return
        setUser(merged)
        show({ title: 'Başarılı!', message: 'Profil bilgileriniz başarıyla güncellendi.', buttons: [{ text: 'Harika!', onPress: back }] })
      }
    } catch {
      if (!active()) return
      setReauth(k => ({ ...k, visible: false }))
      show({ title: 'Hata', message: 'Profil güncellenemedi' })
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

  // The window aborts its request when this session ends: it is unmounted with the editor.
  const savePhoto = async (file: File | null, request: AbortSignal) => {
    const url = await saveAvatar(user.jwt, file, request)
    if (!active()) return
    setAvatar(url)
    updateStoredUser(session, { avatar: url })
  }

  const askDelete = () => show({
    title: 'Hesabınızı Silmek İstediğinize Emin Misiniz?',
    // The last sentence is not on mobile: the backend keeps the financial records.
    message: 'Bu işlem geri alınamaz. Hesabınız ve tüm verileriniz (favoriler, araçlar, cüzdan, randevular) kalıcı olarak silinecektir. Mali kayıtlar yasal zorunluluk gereği 10 yıl saklanır.',
    buttons: [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Hesabımı Sil', style: 'destructive', onPress: deleteAccount }],
  })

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
  const emailChanged = !!form.email.trim() && form.email.trim() !== originalEmail.current
  const phoneChanged = form.phone !== '' && phoneDiffers(form.phone, originalPhone.current)
  const reauthCodeStep = reauth.mode === 'old_phone' && !reauth.codeSent
  const age = calculateAge(form.birthDate)

  if (loaded !== 'ready') return (
    <AccountPage title="Profili Düzenle" subtitle="Kişisel bilgilerinizi güncelleyin">
      {loaded === 'loading' ? <Loader label="Profil Yükleniyor..." className="flex justify-center" /> : (
        <div className={cn(cardCls, 'space-y-3 text-center')}>
          <p role="alert">Profil bilgileriniz alınamadı.</p>
          <button type="button" className={cn(primaryCls, 'mx-auto max-w-xs')} onClick={() => setAttempt(n => n + 1)}>Tekrar Dene</button>
        </div>
      )}
    </AccountPage>
  )

  return (
    <>
      {/* The windows stay outside the animated box: its kept opacity makes a stacking context under the panel bars. */}
      <AccountPage title="Profili Düzenle" subtitle="Kişisel bilgilerinizi güncelleyin" className="animate-fade-in">
        <div className="grid gap-3 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start lg:gap-6">
          <section className="rounded-[18px] border border-[rgba(255,213,102,0.35)] bg-[rgba(255,244,214,0.9)] p-4 shadow-[0_8px_20px_rgba(255,197,7,0.12)] dark:border-brand-500/20 dark:bg-brand-500/10">
            <h2 className="mb-3 !text-sm lg:!text-base !font-bold !text-amber-700 dark:!text-amber-400">Profil Fotoğrafı</h2>
            <div className="flex flex-col items-center gap-2 text-center">
              <button type="button" aria-label="Profil fotoğrafını değiştir" onClick={() => setOpen('photo')} className="relative size-12 rounded-full lg:size-24">
                {avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={avatar} alt="" className="size-full rounded-full border-2 border-brand-500/60 object-cover" />
                ) : (
                  <span className="flex size-full items-center justify-center rounded-full border-2 border-brand-500/60 bg-white text-lg font-extrabold text-th-fg dark:bg-th-bg lg:text-2xl">{displayName.charAt(0).toUpperCase()}</span>
                )}
                <span className="absolute -bottom-0.5 -right-0.5 grid size-6 place-items-center rounded-full border-2 border-white bg-mobile-brand text-mobile-ink"><MciPencilOutline aria-hidden className="size-3.5" /></span>
              </button>
              <span className="mt-1 text-[11px] font-medium text-th-fg-sub lg:mt-0 lg:text-sm">En iyi sonuç için 1:1 oranında fotoğraf seçin</span>
              <span className="text-[11px] text-th-fg-sub lg:text-sm">JPEG, PNG veya WebP, en fazla 5 MB</span>
            </div>
          </section>

          <div className="min-w-0 space-y-3 lg:space-y-4">
            {/* noValidate: the checks answer in the mobile windows, and a stored date outside min/max does not block the save. */}
            <form onSubmit={handleProfileSave} noValidate aria-label="Kişisel Bilgiler" className="space-y-3 lg:space-y-4">
              <section className={cardCls}>
                <h2 className="mb-3 !text-[15px] !font-bold !text-slate-600 dark:!text-th-fg lg:!text-base lg:!text-th-fg">Kişisel Bilgiler</h2>
                <div className="grid gap-3.5 lg:grid-cols-2">
                  <div className="lg:col-span-2">
                    <label htmlFor="pf-kullanici" className={labelCls}>Kullanıcı Adı</label>
                    <div className="relative">
                      <input id="pf-kullanici" type="text" value={user.username || ''} readOnly disabled className={cn(inputCls, 'cursor-not-allowed bg-black/[0.03] pr-10')} />
                      <MciLock aria-hidden className="absolute right-3.5 top-1/2 size-[18px] -translate-y-1/2 text-th-fg-muted" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 lg:col-span-2 lg:gap-3.5">
                    <div>
                      <label htmlFor="pf-ad" className={labelCls}>Ad *</label>
                      <input id="pf-ad" autoComplete="given-name" type="text" value={form.firstName} onChange={e => setForm(p => ({ ...p, firstName: e.target.value }))} placeholder="Adınız" aria-required className={inputCls} />
                    </div>
                    <div>
                      <label htmlFor="pf-soyad" className={labelCls}>Soyad *</label>
                      <input id="pf-soyad" autoComplete="family-name" type="text" value={form.lastName} onChange={e => setForm(p => ({ ...p, lastName: e.target.value }))} placeholder="Soyadınız" aria-required className={inputCls} />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="pf-telefon" className={labelCls}>Telefon Numarası</label>
                    <PhoneInput value={form.phone} onChange={phone => setForm(p => ({ ...p, phone }))} />
                    {phoneChanged && <span className="mt-1 block text-xs lg:text-sm text-amber-700 dark:text-amber-400">Telefon SMS ile doğrulandıktan sonra kaydedilir</span>}
                  </div>
                  <div>
                    <label htmlFor="pf-eposta" className={labelCls}>E-posta Adresi</label>
                    <input id="pf-eposta" autoComplete="email" type="email" value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} placeholder="ornek@mail.com" className={inputCls} />
                    {emailChanged && <span className="mt-1 block text-xs lg:text-sm text-amber-700 dark:text-amber-400">E-posta doğrulandıktan sonra kaydedilir</span>}
                    {!form.email.trim() && originalEmail.current && <span className="mt-1 block text-xs lg:text-sm text-th-fg-sub">Boş bırakırsanız kayıtlı e-postanız değişmez</span>}
                  </div>

                  <div className="lg:col-span-2">
                    <label htmlFor="pf-dogum" className={labelCls}>Doğum Tarihi</label>
                    <div className="flex items-center gap-2.5">
                      <input id="pf-dogum" autoComplete="bday" type="date" min={BIRTH_MIN} max={BIRTH_MAX} value={form.birthDate} onChange={e => setForm(p => ({ ...p, birthDate: e.target.value }))} className={cn(inputCls, 'min-w-0 flex-1')} />
                      {age !== null && (
                        <span data-age className="flex shrink-0 items-center gap-1 rounded-full bg-brand-500/15 px-2.5 py-1 text-xs lg:text-sm font-semibold text-th-fg">
                          <MciCakeVariantOutline aria-hidden className="size-3.5" />
                          {age} yaşında
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="lg:col-span-2">
                    <label htmlFor="pf-adres" className={labelCls}>Adres</label>
                    <button type="button" onClick={() => setOpen('map')} className="mb-2 inline-flex min-h-11 lg:min-h-12 items-center gap-1.5 rounded-xl border border-brand-500/30 bg-brand-500/15 px-3 text-xs lg:text-sm font-semibold text-th-fg">
                      <MciMapMarker aria-hidden className="size-3.5 text-[#FFC507] lg:size-4 lg:text-th-fg" />
                      Haritadan Seç
                    </button>
                    <textarea id="pf-adres" autoComplete="street-address" value={form.adress} onChange={e => setForm(p => ({ ...p, adress: e.target.value }))} placeholder="Adresiniz" rows={3} className={cn(inputCls, 'resize-none')} />
                  </div>
                </div>
              </section>

              <fieldset className={cardCls}>
                {/* float: a legend otherwise sits on the border of its box. */}
                <legend className="float-left mb-3 w-full font-display text-[15px] font-bold text-slate-600 dark:text-th-fg lg:text-base lg:text-th-fg">Cinsiyet</legend>
                <div className="clear-both grid grid-cols-3 gap-2.5">
                  {GENDERS.map(gender => {
                    const Icon = GENDER_ICONS[gender] ?? MciAccountQuestion
                    return (
                    <label key={gender} className={cn(
                      'flex min-h-12 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2 text-center !text-[13px] lg:!text-sm focus-within:ring-2 focus-within:ring-th-fg',
                      form.gender === gender ? 'border-transparent bg-gradient-to-b from-[#FFD32E] to-[#FFC507] !font-bold !text-mobile-ink' : 'border-black/[0.06] bg-black/[0.03] !font-semibold dark:border-th-border/20 dark:bg-th-overlay/[0.05]',
                    )}>
                      <input type="radio" name="gender" value={gender} checked={form.gender === gender} onChange={() => setForm(p => ({ ...p, gender }))} className="sr-only" />
                      <Icon aria-hidden className="size-[18px] shrink-0" />
                      {gender}
                    </label>
                    )
                  })}
                </div>
              </fieldset>

              <button type="submit" disabled={saving} className={primaryCls}>
                <MciCheckDecagram aria-hidden className="size-5" />
                {saving ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet'}
              </button>
            </form>

            {/* Only on the web: the one place to change the password while signed in. */}
            <details className={cn(cardCls, 'group')}>
              <summary className="flex min-h-11 lg:min-h-12 cursor-pointer list-none items-center gap-2.5 text-[15px] lg:text-base font-bold text-th-fg [&::-webkit-details-marker]:hidden">
                <MciLock aria-hidden className="size-4 text-th-fg" />
                <span className="flex-1">Şifre Değiştir</span>
                <MciChevronDown aria-hidden className="size-5 text-th-fg-muted transition-transform group-open:rotate-180" />
              </summary>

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
                      {showPasswords[key] ? <MciEyeOff className="w-4 h-4" /> : <MciEye className="w-4 h-4" />}
                    </button>
                  </div>
                  {hint && <p className="text-xs lg:text-sm text-th-fg-muted mt-1">{hint}</p>}
                </div>
              ))}

              <button type="submit" disabled={saving} className="w-full flex items-center justify-center gap-2 py-3 rounded-full bg-brand-500 hover:bg-brand-600 text-surface-900 font-bold text-sm lg:text-base transition-all duration-200 disabled:opacity-50 shadow-glow-sm hover:-translate-y-0.5">
                <MciLock className="w-4 h-4" />
                {saving ? 'Güncelleniyor...' : 'Şifreyi Güncelle'}
              </button>

              {passwordMsg && (
                <div role="alert" className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold ${
                  passwordMsg.type === 'success' ? 'bg-emerald-500 text-white' : 'bg-red-500 text-white'
                }`}>
                  {passwordMsg.type === 'success' ? <MciCheckCircle className="w-4 h-4 shrink-0" /> : <MciCloseCircle className="w-4 h-4 shrink-0" />}
                  {passwordMsg.message}
                </div>
              )}
            </form>
            </details>

            <div className="flex flex-col items-center gap-1 pb-2">
              <span aria-hidden className="h-px w-10 bg-black/[0.08] dark:bg-white/10" />
              <button type="button" disabled={deleting} onClick={askDelete} className="min-h-11 lg:min-h-12 px-4 text-xs lg:text-sm font-medium text-th-fg-sub underline disabled:opacity-50 lg:px-5">Hesabımı kalıcı olarak sil</button>
            </div>
          </div>
        </div>
      </AccountPage>

      {open === 'photo' && (
        <ProfilePhotoDialog
          photo={avatar}
          hint="Profil fotoğrafınızı değiştirin"
          upload={savePhoto}
          remove={avatar ? request => savePhoto(null, request) : undefined}
          onClose={() => setOpen(null)}
        />
      )}
      {open === 'map' && (
        <LocationPicker
          fallbackAddress={form.adress.trim()}
          onConfirm={(place, fallback) =>
            setForm(p => ({ ...p, adress: fallback && p.adress.trim() ? p.adress : place.address }))}
          onClose={() => setOpen(null)}
        />
      )}
      <AppAlert alert={alert} onClose={closeAlert} />

      {/* OTP Doğrulama Modalı */}
      {verifyTarget && (
        <div role="dialog" aria-modal="true" aria-label="Doğrulama" className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onKeyDown={e => { if (e.key === 'Escape') closeVerifyModal() }}>
          <div className="glass-card rounded-2xl w-full max-w-sm p-6 shadow-card">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 flex items-center justify-center">
                <MciCellphoneMessage className="w-7 h-7 text-th-fg" />
              </div>
              <div>
                <h3 className="text-base font-bold text-th-fg">
                  {verifyTarget.type === 'phone' ? 'Yeni Numaranızı Doğrulayın' : 'E-Posta Doğrulama'}
                </h3>
                <p className="text-xs lg:text-sm text-th-fg-muted">
                  {verifyTarget.type === 'phone' ? `${formatPhone(verifyTarget.value)} numarasına` : `${verifyTarget.value} adresine`} gönderdiğimiz 6 haneli kodu girin.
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
                onChange={e => { setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setOtpError('') }}
                placeholder="• • • • • •"
                maxLength={6}
                className={`${inputCls} text-center text-xl font-bold tracking-[0.5em]`}
                autoFocus
              />
            </div>

            {otpError && <p role="alert" className="mb-3 text-center text-sm lg:text-base text-red-600 dark:text-red-400">{otpError}</p>}

            <button
              onClick={handleVerifyOtp}
              disabled={verifyingOtp}
              className={cn(primaryCls, 'mb-2')}
            >
              {verifyingOtp ? 'Doğrulanıyor...' : 'Doğrula ve Kaydet'}
            </button>

            <div className="flex items-center justify-between">
              <button
                onClick={() => {
                  if (otpCountdown === 0) {
                    handleSendOtp(verifyTarget.type, verifyTarget.value)
                  }
                }}
                disabled={sendingOtp || otpCountdown > 0}
                className="min-h-11 lg:min-h-12 text-[13px] lg:text-[15px] font-bold text-th-fg underline disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {sendingOtp ? 'Gönderiliyor...' : otpCountdown > 0 ? `Kodu tekrar gönder (${otpCountdown}s)` : 'Kodu tekrar gönder'}
              </button>
              <button onClick={closeVerifyModal} className="min-h-11 lg:min-h-12 text-[13px] lg:text-[15px] font-semibold text-th-fg-sub">
                Vazgeç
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
              <div className="w-10 h-10 flex items-center justify-center flex-shrink-0">
                <MciShieldLock className="w-7 h-7 text-th-fg" />
              </div>
              <div>
                <h3 className="text-base font-bold text-th-fg">Kimliğinizi Doğrulayın</h3>
                <p className="text-xs lg:text-sm text-th-fg-muted">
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

            {reauth.error && <p role="alert" className="text-xs lg:text-sm text-red-400 text-center mb-3">{reauth.error}</p>}

            <button
              onClick={reauthCodeStep ? sendOldPhoneCode : confirmReauth}
              disabled={reauth.busy}
              className="w-full py-3 rounded-full bg-brand-500 hover:bg-brand-600 text-surface-900 font-bold text-sm lg:text-base mb-3 disabled:opacity-50 transition-all duration-200"
            >
              {reauth.busy ? 'Lütfen bekleyin...' : reauthCodeStep ? 'Kod Gönder' : 'Doğrula ve Kaydet'}
            </button>

            <div className="flex min-h-11 lg:min-h-12 items-center justify-between">
              {reauth.methods.length > 1 ? (
                <button
                  onClick={() => setReauth(k => ({ ...k, mode: k.mode === 'password' ? 'old_phone' : 'password', error: null }))}
                  disabled={reauth.busy}
                  className="min-h-11 lg:min-h-12 text-xs lg:text-sm text-brand-500 hover:text-brand-400 disabled:opacity-40 transition-colors"
                >
                  {reauth.mode === 'password' ? 'Eski numarama kod gönder' : 'Şifremle doğrula'}
                </button>
              ) : reauth.mode === 'old_phone' && reauth.codeSent ? (
                <button onClick={sendOldPhoneCode} disabled={reauth.busy} className="min-h-11 lg:min-h-12 text-xs lg:text-sm text-brand-500 hover:text-brand-400 disabled:opacity-40 transition-colors">
                  Kodu tekrar gönder
                </button>
              ) : <span />}
              <button
                onClick={() => setReauth(k => ({ ...k, visible: false, password: '', code: '', error: null }))}
                disabled={reauth.busy}
                className="min-h-11 lg:min-h-12 text-xs lg:text-sm text-th-fg-muted hover:text-th-fg disabled:opacity-40 transition-colors"
              >
                Vazgeç
              </button>
            </div>

            {reauth.mode === 'old_phone' && !reauth.methods.includes('password') && (
              <p className="text-xs lg:text-sm text-th-fg-muted text-center mt-3">Eski numaranıza erişiminiz yoksa destek ekibimizle iletişime geçin.</p>
            )}
          </div>
        </div>
      )}

    </>
  )
}

/** Formats while typing; the caret stays behind the digit it was at. */
function PhoneInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const digitsAfter = useRef<number | null>(null)
  useLayoutEffect(() => {
    const node = input.current
    if (!node || digitsAfter.current === null) return
    let at = node.value.length
    for (let left = digitsAfter.current; left > 0 && at > 0; at--) if (/\d/.test(node.value[at - 1])) left--
    digitsAfter.current = null
    node.setSelectionRange(at, at)
  }, [value])
  return (
    <input
      ref={input}
      id="pf-telefon"
      autoComplete="tel-national"
      type="tel"
      value={value}
      onChange={e => {
        const { value: typed, selectionStart } = e.target
        digitsAfter.current = typed.slice(selectionStart ?? typed.length).replace(/\D/g, '').length
        onChange(formatPhone(typed))
      }}
      placeholder="(5XX) XXX XX XX"
      className={inputCls}
    />
  )
}
