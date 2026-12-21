'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  User, Car, Heart, Wallet, CreditCard,
  CalendarDays, Tag, Star, MessageCircle,
  Bell, HelpCircle, LogOut, ChevronRight, ChevronDown,
  Phone, Mail, Shield, Crown, Building2, Sofa, Clock, Lock, Users, Scale,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import ServiceModePicker from '@/components/ServiceMode'
import { useAccount } from '@/lib/mobil'
import { profileMenu, guestCanOpen, LEGAL_HREF, LEGAL_DOCUMENTS, LOGIN_REQUIRED, LOGOUT_CONFIRM } from '@/lib/profileMenu'
import { AppAlert, type AlertState } from '@/components/shared/AppAlert'

const ICONS: Record<string, LucideIcon> = {
  user: User, car: Car, heart: Heart, wallet: Wallet, card: CreditCard, calendar: CalendarDays, tag: Tag, star: Star,
  chat: MessageCircle, bell: Bell, help: HelpCircle, shield: Shield, legal: Scale, business: Building2, sofa: Sofa,
  clock: Clock, lock: Lock, users: Users,
}
const openLogin = (tab: 'login' | 'register') => window.dispatchEvent(new CustomEvent('open-login-modal', { detail: { tab } }))

interface ThUser {
  id: number
  username: string
  jwt: string
  name?: string
  email?: string
  phone?: string
  firstName?: string
  lastName?: string
}

interface ProfileStats {
  appointments: number | null
  completed: number | null
  points: number | null
  balance: string | null
}

async function fetchStats(jwt: string, signal: AbortSignal, serviceId?: number): Promise<ProfileStats | null> {
  const res = await fetch('/api/user/stats' + (serviceId ? '?serviceId=' + serviceId : ''), {
    headers: { Authorization: 'Bearer ' + jwt }, cache: 'no-store', signal,
  })
  if (!res.ok) return null
  const data = await res.json()
  return data?.success ? data.stats ?? null : null
}

export default function ProfilimPage() {
  const router = useRouter()
  const [payments, enable] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/mobil?path=app-config', { cache: 'no-store', signal: controller.signal })
      .then(res => res.ok ? res.json() : null)
      .then(config => {
        if (!controller.signal.aborted) enable(config?.features?.paymentMode === 'enabled')
      })
      .catch(() => {})
    return () => controller.abort()
  }, [])
  const { account, checking, error, retryAccount } = useAccount()
  const [selection, setSelection] = useState<{ accountId: number; choice?: string }>()
  const modeChanged = useCallback((accountId: number, choice?: string) => setSelection({ accountId, choice }), [])
  const [ready, setReady] = useState(false)
  const [user, setUser] = useState<ThUser | null>(null)
  const [snapshot, setSnapshot] = useState<{ user: ThUser; serviceId?: number; stats: ProfileStats | null }>()
  const serviceId = account?.service?.id
  const stats = snapshot && snapshot.user === user && snapshot.serviceId === serviceId ? snapshot.stats : null
  useEffect(() => {
    if (!user || user.id !== account?.id) return
    const controller = new AbortController()
    fetchStats(user.jwt, controller.signal, serviceId).catch(() => null).then(result => {
      if (!controller.signal.aborted) setSnapshot({user, serviceId, stats: result})
    })
    return () => controller.abort()
  }, [user, account?.id, serviceId])
  const [legalOpen, setLegalOpen] = useState(false)
  const [legalMeta, setLegalMeta] = useState<Record<string, { version: string; effectiveDate: string }>>({})
  useEffect(() => {
    if (!legalOpen || Object.keys(legalMeta).length) return
    let active = true
    fetch('/api/legal/versions')
      .then(r => r.json())
      .then(j => { if (active && j?.success) setLegalMeta(j.data || {}) })
      .catch(() => {})
    return () => { active = false }
  }, [legalOpen, legalMeta])
  const [alert, show] = useState<AlertState>(null)
  const closeAlert = useCallback(() => show(null), [])

  // Guests stay on the page and see the sign-in banner, like mobile.
  useEffect(() => {
    function read(event?: Event) {
      if (event instanceof StorageEvent && event.key && event.key !== 'th_user') return
      let u: ThUser | null = null
      try {
        const parsed = JSON.parse(localStorage.getItem('th_user') || 'null')
        if (typeof parsed?.jwt === 'string' && parsed.jwt.trim()) u = parsed
      } catch {}
      setUser(u)
      setReady(true)
    }
    read()
    if (window.location.hash === LEGAL_HREF) setLegalOpen(true)
    window.addEventListener('th-auth', read)
    window.addEventListener('storage', read)
    return () => {
      window.removeEventListener('th-auth', read)
      window.removeEventListener('storage', read)
    }
  }, [])

  const handleLogout = () => {
    localStorage.removeItem('th_user'); window.dispatchEvent(new Event('th-auth'))
    window.dispatchEvent(new CustomEvent('th-logout'))
    router.push('/')
    openLogin('login')
  }

  const askLogout = () =>
    show({
      title: LOGOUT_CONFIRM.title,
      message: LOGOUT_CONFIRM.message,
      buttons: [
        { text: LOGOUT_CONFIRM.cancel, style: 'cancel' },
        { text: LOGOUT_CONFIRM.confirm, style: 'destructive', onPress: handleLogout },
      ],
    })

  const askLogin = () =>
    show({
      title: LOGIN_REQUIRED.title,
      message: LOGIN_REQUIRED.message,
      buttons: [
        { text: LOGIN_REQUIRED.cancel, style: 'cancel' },
        { text: LOGIN_REQUIRED.confirm, onPress: () => openLogin('login') },
      ],
    })

  if (!ready) return null
  if (user && checking) return <p role="status" className="p-6">Profil yükleniyor…</p>
  if (user && error) return <div className="p-6 space-y-4">
    <p role="alert">Hesap bilgileri alınamadı.</p>
    <button className="min-h-11 underline" onClick={retryAccount}>Tekrar dene</button>
    <button className="ml-4 min-h-11 underline" onClick={askLogout}>Çıkış Yap</button>
    <AppAlert alert={alert} onClose={closeAlert} />
  </div>

  const owner = !!user && !!(account?.services?.length || account?.service)
  const displayName = !user
    ? 'Misafir Kullanıcı'
    : (owner && account?.service?.name) || user.name || [user.firstName, user.lastName].filter(Boolean).join(' ') || user.username || 'Kullanıcı'
  const subtitle = owner ? 'Oto Yıkama Servisi' : user ? user.phone || 'Standart Üye' : 'Giriş yapın ve avantajları keşfedin'
  const initial = displayName.charAt(0).toUpperCase()
  const customerMode = selection && selection.accountId === account?.id ? selection.choice : undefined
  const menuSections = profileMenu(owner, payments, account?.service?.service_type, customerMode)

  return (
    <div className="min-h-screen bg-th-bg pt-20 pb-24 lg:pb-8 lg:pl-16">
      <div className="max-w-3xl mx-auto px-4 py-6 space-y-5">

        {/* Üst Kart */}
        <div className="relative bg-gradient-to-br from-brand-500/10 via-th-overlay/[0.03] to-th-overlay/[0.01] rounded-2xl border border-brand-500/10 p-5 overflow-hidden">
          {/* Arka plan efekti */}
          <div className="absolute inset-0 bg-gradient-to-br from-gold/5 to-transparent pointer-events-none" />

          <div className="relative flex items-center gap-4">
            {/* Avatar */}
            <div className="w-16 h-16 rounded-full bg-gold/15 border-2 border-gold/40 flex items-center justify-center text-gold font-black text-2xl flex-shrink-0 shadow-lg">
              {initial}
            </div>

            {/* Bilgi */}
            <div className="flex-1 min-w-0">
              <h1 className="text-xl font-black text-th-fg truncate">{displayName}</h1>
              <div className="flex items-center gap-1.5 mt-0.5">
                <Shield className="w-3.5 h-3.5 text-gold" />
                <span className="text-xs font-semibold text-gold">{subtitle}</span>
              </div>
            </div>

            {/* Kral rozeti */}
            <div className="w-10 h-10 rounded-full bg-gold/15 border border-gold/30 flex items-center justify-center flex-shrink-0">
              <Crown className="w-5 h-5 text-gold" />
            </div>
          </div>

          {/* İstatistikler */}
          {user && <div className={cn('grid gap-3 mt-5', payments ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3')}>
            {[
              { label: 'RANDEVU', value: stats?.appointments ?? '–' },
              { label: 'TAMAMLANAN', value: stats?.completed ?? '–' },
              { label: 'PUAN', value: stats?.points ?? '–' },
              ...(payments ? [{ label: 'BAKİYE', value: stats?.balance ? `₺${stats.balance}` : '–' }] : []),
            ].map((s) => (
              <div key={s.label} className="bg-th-bg/60 rounded-xl p-3 text-center border border-th-border/[0.06]">
                <div className="text-lg font-black text-th-fg">{s.value}</div>
                <div className="text-[10px] font-semibold text-th-fg-muted tracking-wide mt-0.5">{s.label}</div>
              </div>
            ))}
          </div>}

          {/* İletişim */}
          {user && <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
            {user.email && (
              <div className="flex items-center gap-2 bg-th-bg/40 rounded-lg px-3 py-2 border border-th-border/[0.06]">
                <Mail className="w-4 h-4 text-brand-500 flex-shrink-0" />
                <div>
                  <div className="text-[10px] text-th-fg-muted uppercase tracking-wide font-semibold">E-POSTA</div>
                  <div className="text-sm text-th-fg font-medium truncate">{user.email}</div>
                </div>
              </div>
            )}
            {user.phone && (
              <div className="flex items-center gap-2 bg-th-bg/40 rounded-lg px-3 py-2 border border-th-border/[0.06]">
                <Phone className="w-4 h-4 text-brand-500 flex-shrink-0" />
                <div>
                  <div className="text-[10px] text-th-fg-muted uppercase tracking-wide font-semibold">TELEFON</div>
                  <div className="text-sm text-th-fg font-medium">{user.phone}</div>
                </div>
              </div>
            )}
          </div>}
        </div>

        {account && <ServiceModePicker key={account.id} accountId={account.id} onMode={modeChanged} />}

        {/* Misafir */}
        {!user && (
          <div className="rounded-2xl border border-brand-500/20 bg-brand-500/[0.04] p-5">
            <h2 className="text-base font-black text-th-fg">TamirHanem&apos;e Hoş Geldin!</h2>
            <p className="text-sm text-th-fg-muted mt-1">Giriş yap veya kayıt ol, tüm özelliklerden faydalan</p>
            <div className="flex gap-3 mt-4">
              <button type="button" onClick={() => openLogin('login')} className="flex-1 py-3 rounded-xl bg-[#FFC507] text-[#353535] font-bold text-sm">Giriş Yap</button>
              <button type="button" onClick={() => openLogin('register')} className="flex-1 py-3 rounded-xl border border-th-border/30 text-th-fg font-bold text-sm">Kayıt Ol</button>
            </div>
          </div>
        )}

        {/* Menü Bölümleri */}
        {menuSections.map((section) => (
          <div key={section.title}>
            <h2 className="text-[11px] font-bold text-th-fg-muted tracking-widest uppercase mb-2 px-1">
              {section.title}
            </h2>
            <div className="bg-th-bg/60 rounded-2xl border border-th-border/[0.06] overflow-hidden divide-y divide-th-border/[0.06]">
              {section.items.map((item) => {
                const Icon = ICONS[item.icon] || Shield
                const legal = item.href === LEGAL_HREF
                const rowCls = cn(
                  'flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors duration-200',
                  'hover:bg-brand-500/[0.04] group'
                )
                const row = (
                  <>
                    <div className="w-9 h-9 rounded-xl bg-brand-500/8 border border-brand-500/10 flex items-center justify-center flex-shrink-0 group-hover:bg-brand-500/12 transition-colors">
                      <Icon className="w-4.5 h-4.5 text-brand-500" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-th-fg group-hover:text-brand-500 transition-colors">{item.label}</div>
                      {item.desc && <div className="text-xs text-th-fg-muted mt-0.5">{item.desc}</div>}
                    </div>
                    {legal && legalOpen
                      ? <ChevronDown className="w-4 h-4 text-th-fg-muted/40 flex-shrink-0" />
                      : <ChevronRight className="w-4 h-4 text-th-fg-muted/40 group-hover:text-brand-500/60 transition-colors flex-shrink-0" />}
                  </>
                )
                if (legal)
                  return (
                    <div key={item.label} id="yasal">
                      <button type="button" aria-expanded={legalOpen} onClick={() => setLegalOpen(v => !v)} className={rowCls}>{row}</button>
                      {legalOpen && (
                        <div className="px-4 pb-4 space-y-3">
                          <p className="text-xs text-th-fg-muted">
                            <b className="block text-th-fg">Yasal Dokümanlar Merkezi</b>
                            Aşağıda TamirHanem platformu için geçerli tüm sözleşme ve politika metinleri yer almaktadır. Sürüm ve yürürlük tarihleriyle birlikte her zaman güncel metne erişebilirsiniz.
                          </p>
                          <ul className="rounded-xl border border-th-border/[0.08] divide-y divide-th-border/[0.06]">
                            {LEGAL_DOCUMENTS.map(doc => (
                              <li key={doc.slug}>
                                <Link href={doc.href} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm text-th-fg hover:text-brand-500">
                                  <span>
                                    <span className="block">{doc.title}</span>
                                    {/* Same meta line as mobile LegalPolicies: "Sürüm v1.5 • 2026-12-10". */}
                                    {legalMeta[doc.slug] && (
                                      <span className="block text-xs font-normal text-th-fg-muted">
                                        Sürüm {legalMeta[doc.slug].version} • {legalMeta[doc.slug].effectiveDate}
                                      </span>
                                    )}
                                  </span>
                                  <ChevronRight className="w-4 h-4 text-th-fg-muted/40 flex-shrink-0" />
                                </Link>
                              </li>
                            ))}
                          </ul>
                          <p className="text-xs text-th-fg-muted">
                            <b className="block text-th-fg">İletişim ve Hak Kullanımı</b>
                            Destek: destek@next-ai.com.tr<br />
                            KVKK Başvuru: kvkk@next-ai.com.tr<br />
                            Next AI Teknoloji Yazılım San. ve Tic. Ltd. Şti. — MERSİS: 0631206750700001
                          </p>
                        </div>
                      )}
                    </div>
                  )
                if (!user && !guestCanOpen(item.href))
                  return <button key={item.label} type="button" onClick={askLogin} className={rowCls}>{row}</button>
                return <Link key={item.label} href={item.href} className={rowCls}>{row}</Link>
              })}
            </div>
          </div>
        ))}

        {/* Çıkış Yap */}
        {user && <button
          onClick={askLogout}
          className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl bg-red-500/[0.06] border border-red-500/10 text-red-400 hover:bg-red-500/10 hover:text-red-300 transition-all duration-200 font-semibold text-sm"
        >
          <LogOut className="w-4 h-4" />
          ÇIKIŞ YAP
        </button>}
        <AppAlert alert={alert} onClose={closeAlert} />

      </div>
    </div>
  )
}
