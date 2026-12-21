'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { Menu, X, ChevronRight, ChevronDown, Sun, Moon, Car, BookOpen, Building2, Phone, LogIn, UserPlus, UserCircle, Heart, Tag, LogOut, Wallet, Store, LayoutDashboard, CalendarDays, Coins, Settings, Globe } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTheme } from '@/components/providers/ThemeProvider'
import LoginModal from '@/components/shared/LoginModal'

interface ThUser { id: number; username: string; jwt: string; name?: string; email?: string; phone?: string; firstName?: string; lastName?: string }

// ─── Tipler ──────────────────────────────────────
interface MegaMenuItem {
  href: string
  label: string
  desc?: string
}

interface MegaMenuColumn {
  title: string
  items: MegaMenuItem[]
}

interface MegaMenuDef {
  key: string
  label: string
  icon: LucideIcon
  columns: MegaMenuColumn[]
}

// ─── Sabitler ────────────────────────────────────
const SIMPLE_LINKS: { label: string; href: string; icon: LucideIcon }[] = [
  { label: 'Kurumsal', href: '/kurumsal', icon: Building2 },
  { label: 'İletişim', href: '/iletisim', icon: Phone },
]

const MEGA_MENUS: MegaMenuDef[] = [
  {
    key: 'aracim',
    label: 'Araç Bilgi Bankası',
    icon: Car,
    columns: [
      {
        title: 'Temel Bilgiler',
        items: [
          { href: '/arac/genel-bakis', label: 'Aracınıza Genel Bakış', desc: 'Aracınızın tüm özelliklerini görün' },
          { href: '/arac-degeri', label: 'Araç Değeri Hesapla', desc: 'Güncel piyasa değerini öğrenin' },
          { href: '/arac/bakim-tavsiyeleri', label: 'Bakım Tavsiyeleri', desc: 'Kişiselleştirilmiş bakım önerileri' },
          { href: '/arac/ansiklopedi', label: 'Araç Ansiklopedisi', desc: 'Marka ve model bilgi bankası' },
          { href: '/arac/yedek-parca', label: 'Parça Kütüphanesi', desc: 'Yedek parça rehberi' },
          { href: '/arac/lastik-secimi', label: 'Lastik Seçimi', desc: 'Aracınıza uygun lastik bulun' },
          { href: '/arac/ariza-lambalari', label: 'Arıza Lambaları', desc: 'Gösterge lambalarını anlayın' },
        ],
      },
      {
        title: 'Sorun Giderme',
        items: [
          { href: '/ariza-rehberi', label: 'Arıza Rehberi', desc: 'Adım adım arıza teşhisi' },
          { href: '/kronik-sorunlar', label: 'Kronik Sorunlar', desc: 'Model bazlı bilinen sorunlar' },
          { href: '/obd', label: 'OBD-II Kodları', desc: 'Arıza kodlarını anlamlandırın' },
          { href: '/bakim-planlama', label: 'Bakım Planlama', desc: 'Bakım takvimi oluşturun' },
          { href: '/arac/park-mesaj', label: 'Hatalı Park Bildirimi', desc: 'Park ihlali bildir' },
          { href: '/arac/plaka-kayit', label: 'Plakamı Kaydet', desc: 'Plaka bilgilerinizi kaydedin' },
        ],
      },
    ],
  },
  {
    key: 'rehber',
    label: 'Araç Rehberi',
    icon: BookOpen,
    columns: [
      {
        title: 'Araştırma',
        items: [
          { href: '/incelemeler', label: 'Araba İncelemeleri', desc: 'Diğer araç sahiplerinin yorumları' },
          { href: '/karsilastirma', label: 'Önceki Karşılaştırmalar', desc: 'Yapılmış karşılaştırmaları görün' },
          { href: '/karsilastirma/olustur', label: 'Araba Karşılaştır', desc: 'İki aracı yan yana kıyaslayın' },
          { href: '/guvenilirlik', label: 'Güvenilirlik Derecelendirmeleri', desc: 'Marka ve model istatistikleri' },
          { href: '/arac/workshop-kilavuzlari', label: 'Workshop Kılavuzları', desc: 'Kendin yap rehberleri' },
          { href: '/arac/videolar', label: 'Video İçerik Merkezi', desc: 'Eğitici video içerikler' },
        ],
      },
    ],
  },
]

const SCROLL_THRESHOLD = 20
const BUSINESS_LINKS: { href: string; label: string; Icon: LucideIcon }[] = [
  { href: '/isletmem', label: 'İşletme Paneli', Icon: LayoutDashboard },
  { href: '/profilim/randevular', label: 'Randevular', Icon: CalendarDays },
  { href: '/isletmem?bolum=kazanc', label: 'Kazanç', Icon: Coins },
  { href: '/isletmem?bolum=ayarlar', label: 'İşletme Ayarları', Icon: Settings },
]


// ─── Component ──────────────────────────────────
import { useAccount } from '@/lib/mobil'
import NotificationBell from './NotificationBell'

export default function Header() {
  const { account: businessAccount } = useAccount()
  const pathname = usePathname()
  const { theme, toggleTheme } = useTheme()
  const [isScrolled, setIsScrolled] = useState(false)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [activeMenu, setActiveMenu] = useState<string | null>(null)
  const [openMobileSubmenu, setOpenMobileSubmenu] = useState<string | null>(null)
  const menuTimeoutRef = useRef<NodeJS.Timeout | undefined>(undefined)

  // ─── Oturum / Bildirim ───────────────────────
  const [thUser, setThUser] = useState<ThUser | null>(null)
  const [offerCount, setOfferCount] = useState(0)
  const [walletBalance, setWalletBalance] = useState<number | null>(null)
  const [profileOpen, setProfileOpen] = useState(false)
  const profileRef = useRef<HTMLDivElement>(null)
  const [bizOpen, setBizOpen] = useState(false)
  const bizRef = useRef<HTMLDivElement>(null)

  // ─── Login Modal ──────────────────────────────
  const [loginModalOpen, setLoginModalOpen] = useState(false)
  const [loginModalTab, setLoginModalTab] = useState<'login' | 'register'>('login')
  const [loginModalEmail, setLoginModalEmail] = useState('')
  const [introRegistration, setIntroRegistration] = useState(false)

  const openLogin = () => { setIntroRegistration(false); setLoginModalTab('login'); setLoginModalEmail(''); setLoginModalOpen(true) }
  const openRegister = () => { setIntroRegistration(false); setLoginModalTab('register'); setLoginModalEmail(''); setLoginModalOpen(true) }

  const handleModalLogin = (user: ThUser) => {
    setThUser(user)
  }

  // Global event listener — Sidebar ve diğer bileşenler tetikleyebilir
  useEffect(() => {
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<{ tab?: 'login' | 'register'; email?: string; intro?:boolean }>).detail
      const tab = detail?.tab
      setIntroRegistration(tab==='register' && detail?.intro===true)
      setLoginModalTab(tab === 'register' ? 'register' : 'login')
      setLoginModalEmail(typeof detail?.email === 'string' ? detail.email : '')
      setLoginModalOpen(true)
    }
    window.addEventListener('open-login-modal', onOpen)
    return () => window.removeEventListener('open-login-modal', onOpen)
  }, [])

  useEffect(() => {
    function sync() {
      try { setThUser(JSON.parse(localStorage.getItem('th_user') || 'null')) }
      catch { setThUser(null) }
      setProfileOpen(false)
    }
    function onStorage(event: StorageEvent) {
      if (!event.key || event.key === 'th_user') sync()
    }
    sync()
    window.addEventListener('th-auth', sync)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('th-auth', sync)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  // The web offers shortcut has its own counter.
  useEffect(() => {
    setOfferCount(0)
    if (!thUser?.jwt) return
    let active = true
    const fetch_ = async () => {
      try {
        const res = await fetch('/api/user/notifications', { headers: { Authorization: `Bearer ${thUser.jwt}` }, cache: 'no-store' })
        const data = await res.json()
        if (active && data.success) setOfferCount(data.count || 0)
      } catch {}
    }
    fetch_()
    const timer = setInterval(fetch_, 60_000)
    return () => { active = false; clearInterval(timer) }
  }, [thUser])

  // Cüzdan bakiyesini çek
  useEffect(() => {
    setWalletBalance(null)
    if (!thUser) return
    let active = true
    const fetchWallet = async () => {
      try {
        const res = await fetch(`/api/user/wallet`, { headers: { Authorization: `Bearer ${thUser.jwt}` } })
        const data = await res.json()
        if (active && data.success) setWalletBalance(data.data?.balance ?? 0)
      } catch {}
    }
    fetchWallet()
    return () => { active = false }
  }, [thUser])

  // Profil dropdown dışına tıklanınca kapat
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false)
      }
      if (bizRef.current && !bizRef.current.contains(e.target as Node)) {
        setBizOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const handleLogout = () => {
    localStorage.removeItem('th_user'); window.dispatchEvent(new Event('th-auth'))
    setThUser(null)
    setOfferCount(0)
    setProfileOpen(false)
  }

  const handleScroll = useCallback(() => {
    setIsScrolled(window.scrollY > SCROLL_THRESHOLD)
  }, [])

  useEffect(() => {
    handleScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [handleScroll])

  useEffect(() => {
    setIsMobileMenuOpen(false)
    setActiveMenu(null)
    setOpenMobileSubmenu(null)
  }, [pathname])

  useEffect(() => {
    document.body.style.overflow = isMobileMenuOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [isMobileMenuOpen])

  const isActiveLink = (href: string): boolean => {
    if (href === '/') return pathname === '/'
    if (href.includes('#') || href.includes('?')) return false
    return pathname.startsWith(href)
  }

  const handleNavClick = (e: React.MouseEvent, href: string) => {
    if (href === '/' && pathname === '/') {
      e.preventDefault()
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  const handleMenuEnter = (key: string) => {
    clearTimeout(menuTimeoutRef.current)
    setActiveMenu(key)
  }

  const handleMenuLeave = () => {
    menuTimeoutRef.current = setTimeout(() => setActiveMenu(null), 150)
  }

  return (
    <>
      <header
        className={cn(
          'hidden lg:block fixed top-0 left-16 right-0 z-50 transition-all duration-500',
          isScrolled
            ? 'bg-th-bg/90 backdrop-blur-xl border-b border-th-border/[0.06] shadow-lg shadow-black/10'
            : 'bg-transparent border-b border-transparent'
        )}
      >
        <nav className="w-full px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center">
            {/* Logo */}
            <Link
              href="/"
              onClick={(e) => handleNavClick(e, '/')}
              className="relative z-10 flex items-center gap-2 group"
            >
              <motion.span
                className="inline-flex items-center gap-2"
                whileHover={{ scale: 1.02 }}
                transition={{ type: 'spring', stiffness: 400, damping: 25 }}
              >
                <Image src="/brand-logo.png" alt="TamirHanem" width={42} height={42} className="h-10 w-10 object-contain" priority />
                <span className="text-gold font-display text-xl font-extrabold tracking-tight">TamirHanem</span>
              </motion.span>
            </Link>

            {/* Desktop Navigation */}
            <div className="hidden lg:flex items-center gap-1">
              {/* Kurumsal */}
              {(() => {
                const FirstIcon = SIMPLE_LINKS[0].icon
                return (
                  <Link
                    href={SIMPLE_LINKS[0].href}
                    className={cn(
                      'relative flex items-center gap-1.5 px-3 py-2 text-sm font-medium transition-colors duration-300 rounded-lg',
                      isActiveLink(SIMPLE_LINKS[0].href) ? 'text-brand-500' : 'text-th-fg-sub hover:text-th-fg'
                    )}
                  >
                    <FirstIcon className="w-4 h-4" />
                    {SIMPLE_LINKS[0].label}
                    {isActiveLink(SIMPLE_LINKS[0].href) && (
                      <motion.span layoutId="headerActiveNav" className="absolute bottom-0 left-2 right-2 h-[2px] bg-brand-500 rounded-full" transition={{ type: 'spring', stiffness: 380, damping: 30 }} />
                    )}
                  </Link>
                )
              })()}

              {/* Mega menu triggers */}
              {MEGA_MENUS.map((menu) => {
                const Icon = menu.icon
                const isOpen = activeMenu === menu.key
                return (
                  <div
                    key={menu.key}
                    className="relative"
                    onMouseEnter={() => handleMenuEnter(menu.key)}
                    onMouseLeave={handleMenuLeave}
                  >
                    <button
                      type="button"
                      className={cn(
                        'flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg transition-all duration-300',
                        isOpen
                          ? 'text-brand-500 bg-brand-500/10'
                          : 'text-th-fg-sub hover:text-th-fg'
                      )}
                    >
                      <Icon className="w-4 h-4" />
                      {menu.label}
                      <ChevronDown className={cn('w-3 h-3 transition-transform duration-200', isOpen && 'rotate-180')} />
                    </button>

                    <AnimatePresence>
                      {isOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 8 }}
                          transition={{ duration: 0.2 }}
                          className="absolute top-full left-0 pt-2 z-50"
                        >
                          <div
                            className={cn(
                              'bg-th-bg/95 backdrop-blur-xl rounded-xl border border-th-border/[0.08] shadow-2xl shadow-black/20 overflow-hidden',
                              menu.columns.length > 1 ? 'w-[560px]' : 'w-[320px]'
                            )}
                          >
                            <div className="bg-gradient-to-r from-brand-500/20 to-brand-500/5 px-4 py-2.5 border-b border-th-border/[0.06]">
                              <div className="flex items-center gap-2">
                                <Icon className="w-4 h-4 text-brand-500" />
                                <h3 className="text-sm font-semibold text-brand-500 font-display">{menu.label}</h3>
                              </div>
                            </div>

                            <div className={cn('p-3', menu.columns.length > 1 && 'grid grid-cols-2 gap-3')}>
                              {menu.columns.map((column, idx) => (
                                <div key={idx}>
                                  <p className="text-[10px] font-semibold uppercase tracking-wider text-brand-500/60 mb-2 px-2 flex items-center gap-2">
                                    <span className="w-4 h-px bg-brand-500/30 rounded" />
                                    {column.title}
                                  </p>
                                  <div className="space-y-0.5">
                                    {column.items.map((item) => (
                                      <Link
                                        key={item.href}
                                        href={item.href}
                                        onClick={() => setActiveMenu(null)}
                                        className="flex flex-col px-3 py-2 rounded-lg hover:bg-brand-500/10 transition-colors group"
                                      >
                                        <span className="text-sm font-medium text-th-fg group-hover:text-brand-500 transition-colors">
                                          {item.label}
                                        </span>
                                        {item.desc && (
                                          <span className="text-[11px] text-th-fg-muted mt-0.5">{item.desc}</span>
                                        )}
                                      </Link>
                                    ))}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )
              })}

              {/* Mega menüler sonrası linkler */}
              {SIMPLE_LINKS.slice(1).map((link) => {
                const LinkIcon = link.icon
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={cn(
                      'relative flex items-center gap-1.5 px-3 py-2 text-sm font-medium transition-colors duration-300 rounded-lg',
                      isActiveLink(link.href) ? 'text-brand-500' : 'text-th-fg-sub hover:text-th-fg'
                    )}
                  >
                    <LinkIcon className="w-4 h-4" />
                    {link.label}
                    {isActiveLink(link.href) && (
                      <motion.span layoutId="headerActiveNav" className="absolute bottom-0 left-2 right-2 h-[2px] bg-brand-500 rounded-full" transition={{ type: 'spring', stiffness: 380, damping: 30 }} />
                    )}
                  </Link>
                )
              })}
            </div>

            {/* Desktop CTA + Theme Toggle */}
            <div className="hidden lg:flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={toggleTheme}
                className={cn(
                  'relative w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-300',
                  'border border-th-border/10 hover:border-brand-500/30',
                  'bg-th-overlay/[0.04] hover:bg-th-overlay/[0.08]',
                  'text-th-fg-sub hover:text-brand-500'
                )}
                aria-label={theme === 'dark' ? 'Aydınlık moda geç' : 'Karanlık moda geç'}
              >
                <AnimatePresence mode="wait" initial={false}>
                  {theme === 'dark' ? (
                    <motion.div key="sun" initial={{ rotate: -90, scale: 0, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }} exit={{ rotate: 90, scale: 0, opacity: 0 }} transition={{ duration: 0.2 }}>
                      <Sun className="w-[18px] h-[18px]" />
                    </motion.div>
                  ) : (
                    <motion.div key="moon" initial={{ rotate: 90, scale: 0, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }} exit={{ rotate: -90, scale: 0, opacity: 0 }} transition={{ duration: 0.2 }}>
                      <Moon className="w-[18px] h-[18px]" />
                    </motion.div>
                  )}
                </AnimatePresence>
              </button>

              {/* Divider */}
              <div className="w-px h-5 bg-th-border/[0.08] mx-1" />

              {thUser ? (
                <>                  {/* İşletme menüsü */}
                  {businessAccount?.service && (
                    <div ref={bizRef} className="relative">
                      <button
                        type="button"
                        onClick={() => setBizOpen(prev => !prev)}
                        aria-haspopup="menu"
                        aria-expanded={bizOpen}
                        className={cn(
                          'flex items-center gap-1.5 px-3 h-10 rounded-xl text-sm font-semibold transition-all duration-300',
                          'border border-gold/40 bg-gold/10 text-brand-950 hover:bg-gold/20',
                          theme === 'dark' ? 'text-gold' : '',
                          bizOpen && 'ring-2 ring-gold/40'
                        )}
                      >
                        <Store className="w-4 h-4" />
                        İşletmem
                        <ChevronDown className={cn('w-3 h-3 transition-transform duration-200', bizOpen && 'rotate-180')} />
                      </button>
                      <AnimatePresence>
                        {bizOpen && (
                          <motion.div
                            role="menu"
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 8 }}
                            transition={{ duration: 0.18 }}
                            className="absolute top-full right-0 pt-2 z-50 w-56"
                          >
                            <div className="bg-th-bg/95 backdrop-blur-xl rounded-xl border border-th-border/[0.08] shadow-2xl shadow-black/20 overflow-hidden py-1">
                              {BUSINESS_LINKS.map(({ href, label, Icon }) => (
                                <Link
                                  key={href + label}
                                  href={href}
                                  role="menuitem"
                                  onClick={() => setBizOpen(false)}
                                  className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-th-fg-sub hover:text-th-fg hover:bg-th-overlay/5 transition-colors"
                                >
                                  <Icon className="w-4 h-4" />
                                  {label}
                                </Link>
                              ))}
                              <div className="mx-3 my-1 border-t border-th-border/[0.06]" />
                              <Link
                                href="/"
                                role="menuitem"
                                onClick={() => setBizOpen(false)}
                                className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-th-fg-sub hover:text-th-fg hover:bg-th-overlay/5 transition-colors"
                              >
                                <Globe className="w-4 h-4" />
                                Normal Site
                              </Link>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}

                  {/* Cüzdan Bakiyesi */}
                  {walletBalance !== null && (
                    <Link
                      href="/profilim/cuzdanim"
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-th-border/10 hover:border-brand-500/30 bg-th-overlay/[0.04] hover:bg-th-overlay/[0.08] transition-all duration-300 group"
                      title="Cüzdanım"
                    >
                      <Wallet className="w-4 h-4 text-gold group-hover:text-brand-500 transition-colors" />
                      <span className="text-sm font-bold text-th-fg group-hover:text-brand-500 transition-colors">
                        ₺{walletBalance.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </Link>
                  )}

                  {/* Bildirim Zili */}
                  <NotificationBell account={businessAccount} />

                  {/* Profil Dropdown */}
                  <div ref={profileRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setProfileOpen(prev => !prev)}
                      className={cn(
                        'flex items-center gap-2.5 pl-1 pr-3 py-1 rounded-full transition-all duration-300',
                        'border border-th-border/10 hover:border-brand-500/30',
                        'bg-th-overlay/[0.04] hover:bg-th-overlay/[0.10]',
                        profileOpen ? 'border-brand-500/30 bg-brand-500/[0.06]' : ''
                      )}
                    >
                      {/* Avatar daire */}
                      <div className="w-9 h-9 rounded-full bg-gold/10 border-2 border-gold/30 flex items-center justify-center text-gold font-bold text-sm flex-shrink-0">
                        {(thUser.name || thUser.username || '?').charAt(0).toUpperCase()}
                      </div>
                      {/* İsim + Rol */}
                      <div className="flex flex-col items-start leading-tight">
                        <span className="text-sm font-bold text-th-fg max-w-[100px] truncate">{thUser.name || thUser.username}</span>
                        <span className="text-[11px] text-th-fg-muted">{businessAccount?.service ? 'İşletme' : 'Müşteri'}</span>
                      </div>
                      <ChevronDown className={cn('w-3 h-3 text-th-fg-sub transition-transform duration-200', profileOpen && 'rotate-180')} />
                    </button>

                    <AnimatePresence>
                      {profileOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 8 }}
                          transition={{ duration: 0.18 }}
                          className="absolute top-full right-0 pt-2 z-50 w-48"
                        >
                          <div className="bg-th-bg/95 backdrop-blur-xl rounded-xl border border-th-border/[0.08] shadow-2xl shadow-black/20 overflow-hidden py-1">
                            <Link
                              href="/profilim"
                              onClick={() => setProfileOpen(false)}
                              className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-th-fg-sub hover:text-th-fg hover:bg-th-overlay/5 transition-colors"
                            >
                              <UserCircle className="w-4 h-4" />
                              Profilim
                            </Link>
                            <Link
                              href="/profilim/favoriler"
                              onClick={() => setProfileOpen(false)}
                              className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-th-fg-sub hover:text-th-fg hover:bg-th-overlay/5 transition-colors"
                            >
                              <Heart className="w-4 h-4" />
                              Favorilerim
                            </Link>
                            <Link
                              href="/profilim/teklifler"
                              onClick={() => setProfileOpen(false)}
                              className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-th-fg-sub hover:text-th-fg hover:bg-th-overlay/5 transition-colors"
                            >
                              <Tag className="w-4 h-4" />
                              Tekliflerim
                              {offerCount > 0 && (
                                <span className="ml-auto w-4 h-4 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
                                  {offerCount > 9 ? '9+' : offerCount}
                                </span>
                              )}
                            </Link>
                            <div className="mx-3 my-1 border-t border-th-border/[0.06]" />
                            <button
                              onClick={handleLogout}
                              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-red-400 hover:text-red-300 hover:bg-red-500/5 transition-colors"
                            >
                              <LogOut className="w-4 h-4" />
                              Çıkış Yap
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={openLogin}
                    className={cn(
                      'flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-xl transition-all duration-300',
                      'border border-th-border/10 hover:border-brand-500/30',
                      'bg-th-overlay/[0.04] hover:bg-th-overlay/[0.08]',
                      'text-th-fg-sub hover:text-brand-500'
                    )}
                  >
                    <LogIn className="w-4 h-4" />
                    Giriş
                  </button>

                  <button type="button" onClick={openRegister} className="btn-gold px-4 py-2 text-sm">
                    <UserPlus className="w-4 h-4" />
                    Kayıt Ol
                  </button>
                </>
              )}
            </div>

            {/* Mobile menu is handled by Sidebar component */}
          </div>
        </nav>
      </header>

      <LoginModal
        isOpen={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onLogin={handleModalLogin}
        defaultTab={loginModalTab}
        introRegistration={introRegistration}
        defaultEmail={loginModalEmail}
      />
    </>
  )
}
