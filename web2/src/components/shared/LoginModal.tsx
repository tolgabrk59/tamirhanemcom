'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { api, token } from '@/lib/mobil'
import { loginBusiness, selectBusiness, type Account } from '@/lib/business-selection'
import SocialLogin from './SocialLogin'
import SocialRegistration from './SocialRegistration'
import OtpStep from './OtpStep'
import { motion, AnimatePresence } from 'framer-motion'
import {
  X, Eye, EyeOff, LogIn, UserPlus,
  Loader2, AlertCircle, User, Lock, Mail, Phone, Car, Wrench, Gift, CheckCircle2, XCircle,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  availabilityState, cleanPassword, cleanReferralCode, cleanUsername, loginInputError, referralState, referralToSend,
  registrationError, LOGIN_NETWORK_ERROR, NAME_MAX, OTP_LENGTH_ERROR, PASSWORD_MAX, REFERRAL_DEBOUNCE_MS, REFERRAL_IDLE,
  REFERRAL_MAX, REFERRAL_MIN, REFERRAL_STORAGE_KEY, USERNAME_MAX, type ReferralState,
} from '@/lib/authRules'

type SocialCredential = { provider: string; idToken?: string; accessToken?: string; action?: string }

interface ThUser { id: number; username: string; jwt: string; name?: string; email?: string; phone?: string; firstName?: string; lastName?: string }

interface LoginModalProps {
  isOpen: boolean
  onClose: () => void
  onLogin: (user: ThUser) => void
  defaultTab?: 'login' | 'register'
  introRegistration?:boolean
  defaultEmail?: string
}

export default function LoginModal({
  isOpen,
  onClose,
  onLogin,
  defaultTab = 'login',
  introRegistration = false,
  defaultEmail,
}: LoginModalProps) {
  const [tab, setTab] = useState<'login' | 'register'>(defaultTab)

  const [choice, setChoice] = useState<{ account: Account; user: ThUser; previous: string } | null>(null)
  const loginAttempt = useRef({ version: 0 })
  useEffect(() => {
    const attempt = loginAttempt.current
    function cancel() {
      if (loginAttempt.current === attempt) attempt.version++
      setChoice(null)
    }
    function onStorage(event: StorageEvent) {
      if (!event.key || event.key === 'th_user') cancel()
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener('th-auth', cancel)
    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps -- invalidate the exact request generation
      const cleanupAttempt = loginAttempt.current
      if (cleanupAttempt === attempt) cleanupAttempt.version++
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('th-auth', cancel)
    }
  }, [isOpen])

  // Keep the new token private until a business is chosen. Publishing earlier can
  // trigger a reload on the booking page or load appointments for the first service.
  function finishLogin(user: ThUser, previous: string, business?: { account: Account; id: number }) {
    if (previous !== token()) return
    if (business) selectBusiness(business.account, business.id)
    localStorage.setItem('th_user', JSON.stringify(user))
    window.dispatchEvent(new Event('th-auth'))
    onLogin(user)
    onClose()
    if (business) location.assign('/isletmem')
    else if(location.pathname==='/' && !location.search && !location.hash) location.assign('/hizmet-sec')
  }

  async function resolveLogin(user: ThUser, previous: string, attempt: number) {
    const account: Account = await api('account', 'GET', undefined, user.jwt)
    if (attempt !== loginAttempt.current.version || previous !== token()) return
    if (account.id !== user.id) throw Error('Oturum doğrulanamadı.')
    const selected = loginBusiness(account)
    if (!selected && (account.services?.length ?? 0) > 1) {
      setChoice({ account, user, previous })
      return
    }
    finishLogin(user, previous, selected ? {account, id: selected.id} : undefined)
  }

  // Login
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [remember, setRemember] = useState(false)

  // Register
  const [regRole, setRegRole] = useState<'owner' | 'provider' | null>(null)
  const [regStep, setRegStep] = useState<'form' | 'otp'>('form')
  // First name shown on the post-registration welcome step; null while it is hidden
  const [welcomeName, setWelcomeName] = useState<string | null>(null)
  const [regFirst, setRegFirst] = useState('')
  const [regLast, setRegLast] = useState('')
  const [regUsername, setRegUsername] = useState('')
  const [regBirthDate, setRegBirthDate] = useState('')
  const [regEmail, setRegEmail] = useState('')
  useEffect(() => {
    if (isOpen && defaultEmail) setRegEmail(defaultEmail)
  }, [isOpen, defaultEmail])
  const [referralCode, setReferralCode] = useState('')
  const [referral, setReferral] = useState<ReferralState>(REFERRAL_IDLE)
  const [referralChecking, setReferralChecking] = useState(false)
  const referralRequest = useRef(0)
  const referralTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [regPhone, setRegPhone] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [regPasswordRepeat, setRegPasswordRepeat] = useState('')
  const [showRegPass, setShowRegPass] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [otpSentAt, setOtpSentAt] = useState<number | null>(null)
  const [otpSending, setOtpSending] = useState(false)
  const [consentTerms, setConsentTerms] = useState(false)
  const [consentKvkk, setConsentKvkk] = useState(false)
  const [consentExplicit, setConsentExplicit] = useState(false)
  const [consentMarketing, setConsentMarketing] = useState(false)

  // Common
  const [socialPending,setSocialPending]=useState<SocialCredential|null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Tab change → reset error
  const switchTab = (t: 'login' | 'register') => {
    setTab(t)
    setError(null)
    setLoading(false)
    if (t === 'register') {
      setRegRole(null)
      setRegStep('form')
    }
  }

  // Referral code: checked 500 ms after typing stops, from 3 characters; the result never blocks sign-up
  const validateReferral = async (code: string) => {
    const id = ++referralRequest.current
    if (code.length < REFERRAL_MIN) {
      setReferral(REFERRAL_IDLE)
      setReferralChecking(false)
      return
    }
    setReferralChecking(true)
    let next: ReferralState
    try {
      const res = await fetch('/api/auth/referral?code=' + encodeURIComponent(code), { cache: 'no-store' })
      next = referralState(res.status, await res.json().catch(() => null))
    } catch {
      next = referralState(0, null)
    }
    if (id !== referralRequest.current) return
    setReferral(next)
    setReferralChecking(false)
  }

  const changeReferral = (value: string) => {
    const code = cleanReferralCode(value)
    setReferralCode(code)
    if (referralTimer.current) clearTimeout(referralTimer.current)
    // Drop the previous answer so an edited code is never sent as validated
    referralRequest.current++
    setReferral(REFERRAL_IDLE)
    setReferralChecking(false)
    if (code.length >= REFERRAL_MIN) referralTimer.current = setTimeout(() => validateReferral(code), REFERRAL_DEBOUNCE_MS)
  }

  // Load remembered user on open
  useEffect(() => {
    if (!isOpen) { setChoice(null); return }
    setSocialPending(null)
    setWelcomeName(null)
    setTab(defaultTab)
    // A code stored by /ref/[code] opens the sign-up form directly, prefilled and validated
    let pending = ''
    try { pending = cleanReferralCode(localStorage.getItem(REFERRAL_STORAGE_KEY) || '') } catch {}
    if (pending.length >= REFERRAL_MIN) {
      if (referralTimer.current) clearTimeout(referralTimer.current)
      setReferralCode(pending)
      void validateReferral(pending)
    }
    if (defaultTab === 'register') {
      setRegRole(introRegistration || pending.length >= REFERRAL_MIN ? 'owner' : null)
      setRegStep('form')
    }
    setError(null)
    setLoading(false)
    try {
      const saved = localStorage.getItem('th_remember_user')
      if (saved) { setIdentifier(saved); setRemember(true) }
    } catch { /* A remembered identifier is optional. */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, defaultTab, introRegistration])

  // Escape to close
  useEffect(() => {
    if (!isOpen) return
    const handler = (e: KeyboardEvent) => { if (!choice && e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [isOpen, onClose, choice])

  // Scroll lock
  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [isOpen])

  // ── Giriş ──────────────────────────────────────
  const socialLogin = async (credential: SocialCredential) => {
    if(loading)return
    setLoading(true);setError(null)
    const previous = token(), attempt = ++loginAttempt.current.version
    const registering=credential.action==='register'
    try{
      const r=await fetch('/api/auth/social',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(credential)}).catch(()=>null)
      const d=r?await r.json().catch(()=>null):null
      if(!r||!d)throw Error('Beklenmeyen bir hata oluştu.')
      if(!r.ok||!d.success)throw Error(d.message||(registering?'Kayıt yapılamadı.':'Giriş yapılamadı.'))
      if(d.isNewUser){setSocialPending({provider:credential.provider,idToken:credential.idToken,accessToken:credential.accessToken});return}
      setSocialPending(null)
      const userObj:ThUser={...d.user,jwt:d.jwt}
      if (!registering) return await resolveLogin(userObj, previous, attempt)
      localStorage.setItem('th_user',JSON.stringify(userObj));window.dispatchEvent(new Event('th-auth'));onLogin(userObj)
      // A new account sees the welcome step (add a vehicle / skip) instead of closing
      setWelcomeName(d.user.firstName || d.user.name || '')
    }catch(e){setError((e as Error).message)}finally{setLoading(false)}
  }
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    const previous = token(), attempt = ++loginAttempt.current.version
    const invalid = loginInputError(identifier, password)
    if (invalid) {
      setError(invalid)
      return
    }
    setLoading(true)
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      })
      const data = await res.json()
      if (data.success) {
        if (remember) localStorage.setItem('th_remember_user', identifier.trim())
        else localStorage.removeItem('th_remember_user')
        const userObj: ThUser = {
          id: data.user.id,
          username: data.user.username,
          jwt: data.jwt,
          name: data.user.name,
          email: data.user.email,
          phone: data.user.phone,
          firstName: data.user.firstName,
          lastName: data.user.lastName,
        }
        await resolveLogin(userObj, previous, attempt)
      } else {
        setError(data.error || 'Kullanıcı adı veya şifre hatalı.')
      }
    } catch {
      setError(LOGIN_NETWORK_ERROR)
    }
    setLoading(false)
  }

  const formatPhone = (v: string) => {
    const d = v.replace(/\D/g, '').replace(/^90/, '').replace(/^0/, '').slice(0, 10)
    if (d.length <= 3) return d
    if (d.length <= 6) return `${d.slice(0, 3)} ${d.slice(3)}`
    if (d.length <= 8) return `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`
    return `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6, 8)} ${d.slice(8)}`
  }

  // ── Kayıt: 1) form → SMS kodu gönder ───────────
  const sendOtp = async () => {
    const res = await fetch('/api/auth/otp/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: regPhone }),
    }).catch(() => null)
    const data = res ? await res.json().catch(() => null) : null
    if (!data) throw new Error('SMS servisi şu an kullanılamıyor')
    if (!data.success) throw new Error(data.error || 'SMS gönderilemedi')
    setOtpSentAt(Date.now())
  }

  const handleRegisterForm = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    const invalid = registrationError({
      firstName: regFirst,
      lastName: regLast,
      username: regUsername,
      password: regPassword,
      passwordRepeat: regPasswordRepeat,
      phone: regPhone,
      birthDate: regBirthDate,
      terms: consentTerms,
      kvkk: consentKvkk,
    })
    if (invalid) {
      setError(invalid)
      return
    }
    setLoading(true)
    try {
      // SMS gönderilmeden önce kullanıcı adını sor; kontrol yapılamazsa kayıt ucu yine denetler.
      const nameCheck = await fetch('/api/auth/availability?type=username&value=' + encodeURIComponent(regUsername), { cache: 'no-store' }).catch(() => null)
      if (nameCheck?.ok) {
        const name = availabilityState(await nameCheck.json())
        if (name.status === 'unavailable' || name.status === 'invalid') {
          setError(name.status === 'invalid' ? `Kullanıcı adı: ${name.reason}` : name.reason)
          setLoading(false)
          return
        }
      }
      await sendOtp()
      setOtpCode('')
      setRegStep('otp')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'SMS servisi şu an kullanılamıyor')
    }
    setLoading(false)
  }

  // ── Kayıt: 2) SMS kodu doğrula + hesabı oluştur ─
  const handleRegisterVerify = async () => {
    if (loading || otpSending) return
    if (otpCode.trim().length < 6) {
      setError(OTP_LENGTH_ERROR)
      return
    }
    setError(null)
    setLoading(true)
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          // Only a code the live check accepted is sent; otherwise null, as on mobile
          referralCode: referralToSend(referralCode, referral),
          firstName: regFirst,
          lastName: regLast,
          username: regUsername,
          email: regEmail,
          phone: regPhone,
          password: regPassword,
          passwordRepeat: regPasswordRepeat,
          birthDate: regBirthDate,
          code: otpCode,
          consents: {
            terms: consentTerms,
            kvkk: consentKvkk,
            explicit: consentExplicit,
            marketing: consentMarketing,
          },
        }),
      })
      const data = await res.json()
      if (data.success) {
        const userObj: ThUser = {
          id: data.user.id,
          username: data.user.username,
          jwt: data.jwt,
          name: data.user.name,
          email: data.user.email,
          phone: data.user.phone,
          firstName: data.user.firstName,
          lastName: data.user.lastName,
        }
        localStorage.setItem('th_user', JSON.stringify(userObj)); window.dispatchEvent(new Event('th-auth'))
        try { localStorage.removeItem(REFERRAL_STORAGE_KEY) } catch {}
        setReferralCode('')
        setReferral(REFERRAL_IDLE)
        setRegPassword('')
        setRegPasswordRepeat('')
        setOtpCode('')
        onLogin(userObj)
        setWelcomeName(regFirst.trim())
      } else {
        setError(data.error || 'Kayıt başarısız oldu')
      }
    } catch {
      setError('Bağlantı hatası. İnternet bağlantınızı kontrol edin.')
    }
    setLoading(false)
  }

  const resendOtp = async () => {
    if (otpSending || loading) return
    setOtpCode('')
    setError(null)
    setOtpSending(true)
    try {
      await sendOtp()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'SMS servisi şu an kullanılamıyor')
    }
    setOtpSending(false)
  }

  const closeWelcome = (addVehicle: boolean) => {
    setWelcomeName(null)
    onClose()
    if (addVehicle) window.location.assign('/profilim/araclar?ekle=1')
    else if(location.pathname==='/' && !location.search && !location.hash) location.assign('/hizmet-sec')
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={choice ? undefined : onClose}
          />

          {/* Kart */}
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 20 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            data-modal-card
            className="relative w-full max-w-md max-h-[92vh] overflow-y-auto bg-th-bg border border-th-border/10 rounded-2xl shadow-2xl"
          >
            {!choice && <button
              type="button"
              onClick={onClose}
              className="absolute top-4 right-4 z-10 w-8 h-8 rounded-lg flex items-center justify-center text-th-fg-muted hover:text-th-fg hover:bg-th-overlay/8 transition-colors"
              aria-label="Kapat"
            >
              <X className="w-4 h-4" />
            </button>}

            {choice ? (
              <div role="dialog" aria-modal="true" aria-label="Servisinizi Seçin" className="p-6 space-y-4">
                <p>Hoş Geldiniz, {choice.user.firstName || choice.user.username}!</p>
                <h2 className="text-xl font-bold">Servisinizi Seçin</h2>
                {choice.account.services?.map(service => (
                  <button type="button" key={service.id}
                    className="block w-full rounded-xl border border-th-border/20 p-4 text-left font-semibold hover:border-brand-500"
                    onClick={() => finishLogin(choice.user, choice.previous, {account: choice.account, id: service.id})}>
                    {service.name}
                  </button>
                ))}
              </div>
            ) : welcomeName !== null ? (
              <div className="px-6 py-8 space-y-4 text-center">
                <div className="mx-auto w-16 h-16 rounded-full bg-green-500 flex items-center justify-center">
                  <CheckCircle2 className="w-9 h-9 text-white" />
                </div>
                <h2 className="text-xl font-bold text-th-fg">{welcomeName ? `Hoş Geldin, ${welcomeName}! 🎉` : 'Hoş Geldin! 🎉'}</h2>
                <p className="text-sm font-medium text-th-fg">TamirHanem ailesine katıldın!</p>
                <p className="text-sm text-th-fg-sub">Aracını ekle, yıkama randevunu<br />dakikalar içinde oluştur.</p>
                <ul className="flex justify-center gap-4 text-xs text-th-fg-sub">
                  <li>Oto Yıkama</li>
                  <li>Hızlı Randevu</li>
                  <li>Kampanyalar</li>
                </ul>
                <button type="button" onClick={() => closeWelcome(true)} className="w-full btn-gold py-2.5 text-sm rounded-xl">
                  <span className="flex items-center justify-center gap-2"><Car className="w-4 h-4" />Aracımı Ekle</span>
                </button>
                <button type="button" onClick={() => closeWelcome(false)} className="w-full text-sm text-th-fg-muted hover:text-th-fg transition-colors">
                  Şimdilik Geç
                </button>
              </div>
            ) : (<>
            {/* Üst - Logo + Sekmeler */}
            <div className="px-6 pt-6 pb-4">
              {/* Logo */}
              <div className="flex items-center gap-2 mb-5">
                <div className="w-8 h-8 rounded-lg bg-brand-500 flex items-center justify-center shadow-md shadow-brand-500/30">
                  <span className="text-brand-950 font-display font-black text-sm leading-none">t</span>
                </div>
                <span className="font-display font-bold text-th-fg">TamirHanem</span>
              </div>

              {/* Sekmeler */}
              <div className="flex bg-th-overlay/[0.04] border border-th-border/10 rounded-xl p-1 gap-1">
                <button
                  type="button"
                  onClick={() => switchTab('login')}
                  className={cn(
                    'flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-sm font-medium transition-all duration-200',
                    tab === 'login'
                      ? 'bg-brand-500 text-brand-950 shadow-sm'
                      : 'text-th-fg-sub hover:text-th-fg'
                  )}
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Giriş Yap
                </button>
                <button
                  type="button"
                  onClick={() => switchTab('register')}
                  className={cn(
                    'flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-sm font-medium transition-all duration-200',
                    tab === 'register'
                      ? 'bg-brand-500 text-brand-950 shadow-sm'
                      : 'text-th-fg-sub hover:text-th-fg'
                  )}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Kayıt Ol
                </button>
              </div>
            </div>

            {/* Form alanı */}
            <div className="px-6 pb-6">
              <AnimatePresence mode="wait">
                {/* ── Sosyal hesap: profil tamamlama ── */}
                {socialPending && (
                  <motion.div
                    key="social"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                  >
                    <SocialRegistration busy={loading} error={error} provider={socialPending.provider}
                      onCancel={() => { setSocialPending(null); setError(null) }}
                      onSubmit={v => socialLogin({ ...socialPending, ...v })} />
                  </motion.div>
                )}

                {/* ── Giriş Formu ── */}
                {tab === 'login' && !socialPending && (
                  <motion.form
                    key="login"
                    initial={{ opacity: 0, x: -16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -16 }}
                    transition={{ duration: 0.2 }}
                    onSubmit={handleLogin}
                    noValidate
                    className="space-y-4"
                  >
                    {/* Identifier */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-th-fg-sub">Kullanıcı Adı</label>
                      <div className="relative">
                        <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-th-fg-muted pointer-events-none" />
                        <input
                          type="text"
                          value={identifier}
                          onChange={e => setIdentifier(e.target.value)}
                          placeholder="Kullanıcı adınızı girin"
                          autoComplete="username"
                          autoCapitalize="none"
                          spellCheck={false}
                          className="w-full pl-10 pr-4 py-2.5 bg-th-overlay/5 border border-th-border/15 rounded-xl text-sm text-th-fg placeholder:text-th-fg-muted focus:outline-none focus:border-brand-500/40 transition-all"
                        />
                      </div>
                    </div>

                    {/* Şifre */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-th-fg-sub">Şifre</label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-th-fg-muted pointer-events-none" />
                        <input
                          type={showPass ? 'text' : 'password'}
                          value={password}
                          onChange={e => setPassword(e.target.value)}
                          placeholder="••••••••"
                          autoComplete="current-password"
                          className="w-full pl-10 pr-10 py-2.5 bg-th-overlay/5 border border-th-border/15 rounded-xl text-sm text-th-fg placeholder:text-th-fg-muted focus:outline-none focus:border-brand-500/40 transition-all"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPass(p => !p)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-th-fg-muted hover:text-th-fg transition-colors"
                          tabIndex={-1}
                        >
                          {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {/* Seçenekler */}
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-2 cursor-pointer text-xs text-th-fg-sub hover:text-th-fg transition-colors select-none">
                        <input
                          type="checkbox"
                          checked={remember}
                          onChange={e => setRemember(e.target.checked)}
                          className="accent-brand-500 rounded"
                        />
                        Beni Hatırla
                      </label>
                      <button
                        type="button"
                        className="text-xs text-brand-500 hover:text-brand-400 font-medium transition-colors"
                        onClick={()=>window.location.assign("/sifremi-unuttum")}
                      >
                        Şifremi Unuttum
                      </button>
                    </div>

                    {/* Hata */}
                    {error && (
                      <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20">
                        <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                        <span className="text-xs text-red-400">{error}</span>
                      </div>
                    )}

                    {/* Submit */}
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full btn-gold py-2.5 text-sm rounded-xl disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {loading ? (
                        <span className="flex items-center justify-center gap-2">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Giriş yapılıyor...
                        </span>
                      ) : (
                        <span className="flex items-center justify-center gap-2">
                          <LogIn className="w-4 h-4" />
                          Giriş Yap
                        </span>
                      )}
                    </button>

                    <SocialLogin onCredential={socialLogin} disabled={loading}/>
                    <p className="text-center text-xs text-th-fg-muted">
                      Hesabın yok mu?{' '}
                      <button
                        type="button"
                        onClick={() => switchTab('register')}
                        className="text-brand-500 hover:text-brand-400 font-medium transition-colors"
                      >
                        Kayıt Ol
                      </button>
                    </p>
                  </motion.form>
                )}

                {/* ── Kayıt ── */}
                {tab === 'register' && !socialPending && (
                  <motion.div
                    key="register"
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 16 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-4"
                  >
                    {/* Rol seçimi */}
                    {regRole === null && (
                      <div className="space-y-3">
                        <p className="text-sm font-medium text-th-fg">Nasıl kayıt olmak istiyorsunuz?</p>
                        <button
                          type="button"
                          onClick={() => setRegRole('owner')}
                          className="w-full flex items-start gap-3 p-4 rounded-xl border border-th-border/15 bg-th-overlay/5 hover:border-brand-500/50 hover:bg-brand-500/5 text-left transition-all"
                        >
                          <Car className="w-5 h-5 text-brand-500 shrink-0 mt-0.5" />
                          <span>
                            <span className="block text-sm font-semibold text-th-fg">Araç sahibiyim</span>
                            <span className="block text-xs text-th-fg-muted mt-0.5">Hizmet almak, servis bulmak ve randevu oluşturmak istiyorum.</span>
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setRegRole('provider')}
                          className="w-full flex items-start gap-3 p-4 rounded-xl border border-th-border/15 bg-th-overlay/5 hover:border-brand-500/50 hover:bg-brand-500/5 text-left transition-all"
                        >
                          <Wrench className="w-5 h-5 text-brand-500 shrink-0 mt-0.5" />
                          <span>
                            <span className="block text-sm font-semibold text-th-fg">Hizmet sağlayıcıyım</span>
                            <span className="block text-xs text-th-fg-muted mt-0.5">İşletmemi TamirHanem&apos;e eklemek ve müşteri almak istiyorum.</span>
                          </span>
                        </button>
                      </div>
                    )}

                    {/* Hizmet sağlayıcı → başvuru yönlendirmesi */}
                    {regRole === 'provider' && (
                      <div className="space-y-4">
                        <div className="p-4 rounded-xl bg-brand-500/5 border border-brand-500/20 text-sm text-th-fg-sub leading-relaxed">
                          Hizmet sağlayıcı hesapları, işletme bilgilerinin doğrulanmasının ardından açılır. Bu form yalnızca araç sahipleri içindir.
                          Başvuru formunu doldurduktan sonra ekibimiz sizinle iletişime geçer.
                        </div>
                        <a
                          href="https://app.tamirhanem.com/register.html"
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={onClose}
                          className="block w-full btn-gold py-2.5 text-sm rounded-xl text-center"
                        >
                          Servis Başvurusu Yap
                        </a>
                        <button type="button" onClick={() => setRegRole(null)} className="w-full text-xs text-th-fg-muted hover:text-th-fg transition-colors">
                          ← Geri
                        </button>
                      </div>
                    )}

                    {/* Araç sahibi → form */}
                    {regRole === 'owner' && regStep === 'form' && (
                      <form onSubmit={handleRegisterForm} className="space-y-3">
                        <button type="button" onClick={() => setRegRole(null)} className="text-xs text-th-fg-muted hover:text-th-fg transition-colors">
                          ← Geri
                        </button>

                        <div className="space-y-1.5">
                          <label htmlFor="reg-referral" className="text-xs font-medium text-th-fg-sub">Referans kodu (opsiyonel)</label>
                          <div className="relative">
                            <Gift className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-th-fg-muted pointer-events-none" />
                            <input id="reg-referral" type="text" value={referralCode} disabled={loading} maxLength={REFERRAL_MAX}
                              autoComplete="off" autoCapitalize="characters" spellCheck={false}
                              placeholder="Referans kodu (opsiyonel)"
                              onChange={e => changeReferral(e.target.value)}
                              className={cn(
                                'w-full pl-10 pr-10 py-2.5 bg-th-overlay/5 border rounded-xl text-sm text-th-fg placeholder:text-th-fg-muted focus:outline-none transition-all',
                                referral.valid === true ? 'border-green-500/60' : referral.valid === false ? 'border-red-500/60' : 'border-th-border/15 focus:border-brand-500/40'
                              )} />
                            {referralChecking && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-brand-500" />}
                            {!referralChecking && referral.valid === true && <CheckCircle2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-green-500" />}
                            {!referralChecking && referral.valid === false && <XCircle className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-red-500" />}
                          </div>
                          {referral.valid === true && referral.referrerName && (
                            <p className="text-xs text-green-500">🎉 {referral.referrerName} sizi davet etti!</p>
                          )}
                          {referral.valid === false && referral.error && (
                            <p className="text-xs text-red-400" role="status">{referral.error}</p>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1.5">
                            <label className="text-xs font-medium text-th-fg-sub">Ad</label>
                            <input type="text" value={regFirst} onChange={e => setRegFirst(e.target.value)} maxLength={NAME_MAX} autoComplete="given-name"
                              className="w-full px-3 py-2.5 bg-th-overlay/5 border border-th-border/15 rounded-xl text-sm text-th-fg focus:outline-none focus:border-brand-500/40 transition-all" />
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-xs font-medium text-th-fg-sub">Soyad</label>
                            <input type="text" value={regLast} onChange={e => setRegLast(e.target.value)} maxLength={NAME_MAX} autoComplete="family-name"
                              className="w-full px-3 py-2.5 bg-th-overlay/5 border border-th-border/15 rounded-xl text-sm text-th-fg focus:outline-none focus:border-brand-500/40 transition-all" />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-th-fg-sub">Kullanıcı Adı</label>
                          <div className="relative">
                            <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-th-fg-muted pointer-events-none" />
                            <input type="text" value={regUsername} onChange={e => setRegUsername(cleanUsername(e.target.value))}
                              placeholder="En az 5 karakter" maxLength={USERNAME_MAX} autoComplete="username" autoCapitalize="none" spellCheck={false}
                              className="w-full pl-10 pr-4 py-2.5 bg-th-overlay/5 border border-th-border/15 rounded-xl text-sm text-th-fg placeholder:text-th-fg-muted focus:outline-none focus:border-brand-500/40 transition-all" />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-th-fg-sub">Cep Telefonu</label>
                          <div className="relative">
                            <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-th-fg-muted pointer-events-none" />
                            <input type="tel" inputMode="numeric" value={regPhone} onChange={e => setRegPhone(formatPhone(e.target.value))}
                              placeholder="5XX XXX XX XX" autoComplete="tel-national"
                              className="w-full pl-10 pr-4 py-2.5 bg-th-overlay/5 border border-th-border/15 rounded-xl text-sm text-th-fg placeholder:text-th-fg-muted focus:outline-none focus:border-brand-500/40 transition-all" />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-th-fg-sub">E-posta <span className="text-th-fg-muted font-normal">(isteğe bağlı)</span></label>
                          <div className="relative">
                            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-th-fg-muted pointer-events-none" />
                            <input type="email" value={regEmail} onChange={e => setRegEmail(e.target.value)} placeholder="ornek@email.com" autoComplete="email"
                              className="w-full pl-10 pr-4 py-2.5 bg-th-overlay/5 border border-th-border/15 rounded-xl text-sm text-th-fg placeholder:text-th-fg-muted focus:outline-none focus:border-brand-500/40 transition-all" />
                          </div>
                          <p className="text-[11px] text-th-fg-muted">Üyeliğin telefon numarana bağlı; e-posta yalnızca bildirim için isteğe bağlıdır.</p>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-th-fg-sub">Doğum Tarihi</label>
                          <input type="date" value={regBirthDate} onChange={e => setRegBirthDate(e.target.value)}
                            max={new Date().toISOString().slice(0, 10)} autoComplete="bday"
                            className="w-full px-3 py-2.5 bg-th-overlay/5 border border-th-border/15 rounded-xl text-sm text-th-fg focus:outline-none focus:border-brand-500/40 transition-all" />
                          <p className="text-[11px] text-th-fg-muted">Kayıt için 18 yaşını doldurmuş olmanız gerekir.</p>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-th-fg-sub">Şifre</label>
                          <div className="relative">
                            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-th-fg-muted pointer-events-none" />
                            <input type={showRegPass ? 'text' : 'password'} value={regPassword} onChange={e => setRegPassword(cleanPassword(e.target.value))}
                              placeholder="En az 6 karakter" maxLength={PASSWORD_MAX} autoComplete="new-password"
                              className="w-full pl-10 pr-10 py-2.5 bg-th-overlay/5 border border-th-border/15 rounded-xl text-sm text-th-fg placeholder:text-th-fg-muted focus:outline-none focus:border-brand-500/40 transition-all" />
                            <button type="button" onClick={() => setShowRegPass(p => !p)} tabIndex={-1}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-th-fg-muted hover:text-th-fg transition-colors">
                              {showRegPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-th-fg-sub">Şifre Tekrar</label>
                          <div className="relative">
                            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-th-fg-muted pointer-events-none" />
                            <input type={showRegPass ? 'text' : 'password'} value={regPasswordRepeat} onChange={e => setRegPasswordRepeat(cleanPassword(e.target.value))}
                              placeholder="Şifrenizi tekrar girin" maxLength={PASSWORD_MAX} autoComplete="new-password"
                              className="w-full pl-10 pr-4 py-2.5 bg-th-overlay/5 border border-th-border/15 rounded-xl text-sm text-th-fg placeholder:text-th-fg-muted focus:outline-none focus:border-brand-500/40 transition-all" />
                          </div>
                        </div>

                        {/* Onaylar */}
                        <div className="space-y-2 pt-1">
                          <label className="flex items-start gap-2 text-xs text-th-fg-sub cursor-pointer">
                            <input type="checkbox" checked={consentTerms} onChange={e => setConsentTerms(e.target.checked)} className="accent-brand-500 mt-0.5 shrink-0" />
                            <span>
                              <Link href="/kullanim-sartlari" target="_blank" className="text-brand-500 underline">Kullanıcı Sözleşmesi</Link>,{' '}
                              <Link href="/gizlilik" target="_blank" className="text-brand-500 underline">Gizlilik Politikası</Link>,{' '}
                              <Link href="/mesafeli-satis-sozlesmesi" target="_blank" className="text-brand-500 underline">Mesafeli Hizmet Sözleşmesi</Link> ve{' '}
                              <Link href="/iptal-iade" target="_blank" className="text-brand-500 underline">İptal ve İade Politikası</Link>&apos;nı okudum, kabul ediyorum. <span className="text-red-400">*</span>
                            </span>
                          </label>
                          <label className="flex items-start gap-2 text-xs text-th-fg-sub cursor-pointer">
                            <input type="checkbox" checked={consentKvkk} onChange={e => setConsentKvkk(e.target.checked)} className="accent-brand-500 mt-0.5 shrink-0" />
                            <span>
                              <Link href="/kvkk" target="_blank" className="text-brand-500 underline">KVKK Aydınlatma Metni</Link>&apos;ni okudum, anladım. <span className="text-red-400">*</span>
                            </span>
                          </label>
                          <label className="flex items-start gap-2 text-xs text-th-fg-sub cursor-pointer">
                            <input type="checkbox" checked={consentExplicit} onChange={e => setConsentExplicit(e.target.checked)} className="accent-brand-500 mt-0.5 shrink-0" />
                            <span>
                              <Link href="/acik-riza" target="_blank" className="text-brand-500 underline">Açık Rıza Metni</Link> kapsamında, isteğe bağlı kişisel verilerimin işlenmesine açık rıza veriyorum.
                            </span>
                          </label>
                          <label className="flex items-start gap-2 text-xs text-th-fg-sub cursor-pointer">
                            <input type="checkbox" checked={consentMarketing} onChange={e => setConsentMarketing(e.target.checked)} className="accent-brand-500 mt-0.5 shrink-0" />
                            <span>
                              <Link href="/etk" target="_blank" className="text-brand-500 underline">Ticari elektronik ileti</Link> (kampanya, duyuru) almak istiyorum.
                            </span>
                          </label>
                          <p className="text-[11px] text-th-fg-muted"><span className="text-red-400">*</span> zorunlu alanlar. Açık rıza ve ticari ileti isteğe bağlıdır; üyeliğinizi etkilemez.</p>
                        </div>

                        {error && (
                          <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20">
                            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                            <span className="text-xs text-red-400">{error}</span>
                          </div>
                        )}

                        <button type="submit" disabled={loading} className="w-full btn-gold py-2.5 text-sm rounded-xl disabled:opacity-60 disabled:cursor-not-allowed">
                          {loading ? (
                            <span className="flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />Kod gönderiliyor...</span>
                          ) : (
                            <span className="flex items-center justify-center gap-2"><Phone className="w-4 h-4" />Doğrulama Kodu Gönder</span>
                          )}
                        </button>
                        <SocialLogin onCredential={socialLogin} disabled={loading}/>
                      </form>
                    )}

                    {/* Araç sahibi → OTP */}
                    {regRole === 'owner' && regStep === 'otp' && (
                      <div className="space-y-4">
                        <button type="button" disabled={loading} onClick={() => { setRegStep('form'); setError(null) }} className="text-xs text-th-fg-muted hover:text-th-fg transition-colors">
                          ← Bilgileri düzenle
                        </button>
                        <OtpStep phone={regPhone} code={otpCode} error={error} sentAt={otpSentAt} sending={otpSending} verifying={loading}
                          onCode={code => { setOtpCode(code); if (error) setError(null) }}
                          onConfirm={handleRegisterVerify} onResend={resendOtp} />
                      </div>
                    )}

                    <p className="text-center text-xs text-th-fg-muted">
                      Zaten hesabın var mı?{' '}
                      <button type="button" onClick={() => switchTab('login')} className="text-brand-500 hover:text-brand-400 font-medium transition-colors">
                        Giriş Yap
                      </button>
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            </>)}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
