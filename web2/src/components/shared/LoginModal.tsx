'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import {
  X, Eye, EyeOff, LogIn, UserPlus,
  Loader2, AlertCircle, User, Lock, Mail, Phone, Car, Wrench,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface ThUser { id: number; username: string; jwt: string; name?: string; email?: string; phone?: string; firstName?: string; lastName?: string }

interface LoginModalProps {
  isOpen: boolean
  onClose: () => void
  onLogin: (user: ThUser) => void
  defaultTab?: 'login' | 'register'
}

export default function LoginModal({
  isOpen,
  onClose,
  onLogin,
  defaultTab = 'login',
}: LoginModalProps) {
  const [tab, setTab] = useState<'login' | 'register'>(defaultTab)

  // Login
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [remember, setRemember] = useState(false)

  // Register
  const [regRole, setRegRole] = useState<'owner' | 'provider' | null>(null)
  const [regStep, setRegStep] = useState<'form' | 'otp'>('form')
  const [regFirst, setRegFirst] = useState('')
  const [regLast, setRegLast] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regPhone, setRegPhone] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [showRegPass, setShowRegPass] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [countdown, setCountdown] = useState(0)
  const [consentTerms, setConsentTerms] = useState(false)
  const [consentKvkk, setConsentKvkk] = useState(false)
  const [consentExplicit, setConsentExplicit] = useState(false)
  const [consentMarketing, setConsentMarketing] = useState(false)

  // Common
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

  // Load remembered user on open
  useEffect(() => {
    if (!isOpen) return
    setTab(defaultTab)
    if (defaultTab === 'register') {
      setRegRole(null)
      setRegStep('form')
    }
    setError(null)
    setLoading(false)
    const saved = localStorage.getItem('th_remember_user')
    if (saved) { setIdentifier(saved); setRemember(true) }
  }, [isOpen, defaultTab])

  // Escape to close
  useEffect(() => {
    if (!isOpen) return
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [isOpen, onClose])

  // Scroll lock
  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [isOpen])

  // ── Giriş ──────────────────────────────────────
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      })
      const data = await res.json()
      if (data.success) {
        if (remember) localStorage.setItem('th_remember_user', identifier)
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
        localStorage.setItem('th_user', JSON.stringify(userObj))
        onLogin(userObj)
        onClose()
      } else {
        setError(data.error || 'Giriş başarısız')
      }
    } catch {
      setError('Sunucu hatası. Lütfen tekrar deneyin.')
    }
    setLoading(false)
  }

  // OTP yeniden gönder sayacı
  useEffect(() => {
    if (countdown <= 0) return
    const t = setTimeout(() => setCountdown(c => c - 1), 1000)
    return () => clearTimeout(t)
  }, [countdown])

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
    })
    const data = await res.json()
    if (!data.success) throw new Error(data.error || 'Doğrulama kodu gönderilemedi')
    setCountdown(60)
  }

  const handleRegisterForm = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!consentTerms || !consentKvkk) {
      setError('Devam etmek için Kullanıcı Sözleşmesi ve KVKK Aydınlatma Metni onayı zorunludur.')
      return
    }
    setLoading(true)
    try {
      await sendOtp()
      setOtpCode('')
      setRegStep('otp')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sunucu hatası. Lütfen tekrar deneyin.')
    }
    setLoading(false)
  }

  // ── Kayıt: 2) SMS kodu doğrula + hesabı oluştur ─
  const handleRegisterVerify = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: regFirst,
          lastName: regLast,
          email: regEmail,
          phone: regPhone,
          password: regPassword,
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
        localStorage.setItem('th_user', JSON.stringify(userObj))
        onLogin(userObj)
        onClose()
      } else {
        setError(data.error || 'Kayıt başarısız')
      }
    } catch {
      setError('Sunucu hatası. Lütfen tekrar deneyin.')
    }
    setLoading(false)
  }

  const resendOtp = async () => {
    if (countdown > 0) return
    setError(null)
    setLoading(true)
    try {
      await sendOtp()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kod gönderilemedi')
    }
    setLoading(false)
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
            onClick={onClose}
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
            {/* Kapat */}
            <button
              type="button"
              onClick={onClose}
              className="absolute top-4 right-4 z-10 w-8 h-8 rounded-lg flex items-center justify-center text-th-fg-muted hover:text-th-fg hover:bg-th-overlay/8 transition-colors"
              aria-label="Kapat"
            >
              <X className="w-4 h-4" />
            </button>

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
                {/* ── Giriş Formu ── */}
                {tab === 'login' && (
                  <motion.form
                    key="login"
                    initial={{ opacity: 0, x: -16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -16 }}
                    transition={{ duration: 0.2 }}
                    onSubmit={handleLogin}
                    className="space-y-4"
                  >
                    {/* Identifier */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-th-fg-sub">Email veya Telefon</label>
                      <div className="relative">
                        <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-th-fg-muted pointer-events-none" />
                        <input
                          type="text"
                          value={identifier}
                          onChange={e => setIdentifier(e.target.value)}
                          placeholder="ornek@email.com"
                          required
                          autoComplete="username"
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
                          required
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
                {tab === 'register' && (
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

                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1.5">
                            <label className="text-xs font-medium text-th-fg-sub">Ad</label>
                            <input type="text" value={regFirst} onChange={e => setRegFirst(e.target.value)} required autoComplete="given-name"
                              className="w-full px-3 py-2.5 bg-th-overlay/5 border border-th-border/15 rounded-xl text-sm text-th-fg focus:outline-none focus:border-brand-500/40 transition-all" />
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-xs font-medium text-th-fg-sub">Soyad</label>
                            <input type="text" value={regLast} onChange={e => setRegLast(e.target.value)} required autoComplete="family-name"
                              className="w-full px-3 py-2.5 bg-th-overlay/5 border border-th-border/15 rounded-xl text-sm text-th-fg focus:outline-none focus:border-brand-500/40 transition-all" />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-th-fg-sub">Cep Telefonu</label>
                          <div className="relative">
                            <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-th-fg-muted pointer-events-none" />
                            <input type="tel" inputMode="numeric" value={regPhone} onChange={e => setRegPhone(formatPhone(e.target.value))}
                              placeholder="5XX XXX XX XX" required autoComplete="tel-national"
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
                          <label className="text-xs font-medium text-th-fg-sub">Şifre</label>
                          <div className="relative">
                            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-th-fg-muted pointer-events-none" />
                            <input type={showRegPass ? 'text' : 'password'} value={regPassword} onChange={e => setRegPassword(e.target.value)}
                              placeholder="En az 6 karakter" required minLength={6} autoComplete="new-password"
                              className="w-full pl-10 pr-10 py-2.5 bg-th-overlay/5 border border-th-border/15 rounded-xl text-sm text-th-fg placeholder:text-th-fg-muted focus:outline-none focus:border-brand-500/40 transition-all" />
                            <button type="button" onClick={() => setShowRegPass(p => !p)} tabIndex={-1}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-th-fg-muted hover:text-th-fg transition-colors">
                              {showRegPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>

                        {/* Onaylar */}
                        <div className="space-y-2 pt-1">
                          <label className="flex items-start gap-2 text-xs text-th-fg-sub cursor-pointer">
                            <input type="checkbox" checked={consentTerms} onChange={e => setConsentTerms(e.target.checked)} className="accent-brand-500 mt-0.5 shrink-0" />
                            <span>
                              <Link href="/kullanim-sartlari" target="_blank" className="text-brand-500 underline">Kullanıcı Sözleşmesi</Link>,{' '}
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
                      </form>
                    )}

                    {/* Araç sahibi → OTP */}
                    {regRole === 'owner' && regStep === 'otp' && (
                      <form onSubmit={handleRegisterVerify} className="space-y-4">
                        <button type="button" onClick={() => { setRegStep('form'); setError(null) }} className="text-xs text-th-fg-muted hover:text-th-fg transition-colors">
                          ← Bilgileri düzenle
                        </button>
                        <p className="text-sm text-th-fg-sub">
                          <strong className="text-th-fg">{regPhone}</strong> numarasına 6 haneli doğrulama kodu gönderdik.
                        </p>
                        <input
                          type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otpCode}
                          onChange={e => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="••••••" required autoFocus
                          className="w-full px-4 py-3 bg-th-overlay/5 border border-th-border/15 rounded-xl text-center text-xl tracking-[0.5em] text-th-fg focus:outline-none focus:border-brand-500/40 transition-all"
                        />

                        {error && (
                          <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20">
                            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                            <span className="text-xs text-red-400">{error}</span>
                          </div>
                        )}

                        <button type="submit" disabled={loading || otpCode.length !== 6} className="w-full btn-gold py-2.5 text-sm rounded-xl disabled:opacity-60 disabled:cursor-not-allowed">
                          {loading ? (
                            <span className="flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />Kaydediliyor...</span>
                          ) : (
                            <span className="flex items-center justify-center gap-2"><UserPlus className="w-4 h-4" />Doğrula ve Kayıt Ol</span>
                          )}
                        </button>
                        <button type="button" onClick={resendOtp} disabled={countdown > 0 || loading}
                          className="w-full text-xs text-brand-500 hover:text-brand-400 disabled:text-th-fg-muted transition-colors">
                          {countdown > 0 ? `Yeni kod için ${countdown} sn bekleyin` : 'Kodu tekrar gönder'}
                        </button>
                      </form>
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
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
