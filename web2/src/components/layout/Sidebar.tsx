'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { SUPPORT } from '@/components/layout/legal'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Home, Search, CalendarDays, Wrench, MessageCircle, Zap, Bell, Tag, Bot, PlugZap,
  ChevronDown, User, X, Menu, Sun, Moon, Car, BookOpen, Building2, Phone, Store, LayoutDashboard, Coins, Settings,
} from '@/components/icons'
import type { LucideIcon } from '@/components/icons'
import { cn } from '@/lib/utils'
import { useTheme } from '@/components/providers/ThemeProvider'

// ─── Tipler ──────────────────────────────────────
const BUSINESS_LINKS: { href: string; label: string; Icon: LucideIcon }[] = [
  { href: '/isletmem', label: 'İşletme Paneli', Icon: LayoutDashboard },
  { href: '/profilim/randevular', label: 'Randevular', Icon: CalendarDays },
  { href: '/isletmem/kazanc', label: 'Kazanç', Icon: Coins },
  { href: '/profilim', label: 'İşletme Ayarları', Icon: Settings },
]
interface NavLink {
  href: string
  label: string
  icon: LucideIcon
}

interface MegaMenuItem {
  href: string
  label: string
}

interface MegaMenuColumn {
  title: string
  items: MegaMenuItem[]
}

interface MegaMenuDef {
  title: string
  icon: LucideIcon
  columns: MegaMenuColumn[]
}

// ─── Sabitler ────────────────────────────────────
const navLinks: NavLink[] = [
  { href: '/', label: 'Ana Sayfa', icon: Home },
  { href: '/servis-ara', label: 'Servis Ara', icon: Search },
  { href: '/randevu', label: 'Randevu Al', icon: CalendarDays },
  { href: '/teklif-al', label: 'Teklif Al', icon: Tag },
  { href: '/sarj-istasyonlari', label: 'Şarj İstasyonları', icon: Zap },
]

const megaMenus: Record<string, MegaMenuDef> = {
  hizmetler: {
    title: 'Hizmetlerimiz',
    icon: Wrench,
    columns: [{
      title: 'Hizmetler',
      items: [
        { href: '/hizmet-sec', label: 'Hizmet seç' },
        { href: '/oto-yikama', label: 'Oto Yıkama' },
        { href: '/oto-sanayi', label: 'Oto Sanayi' },
        { href: '/oto-kiralama', label: 'Oto Kiralama' },
        { href: '/oto-sigorta', label: 'Oto Sigorta' },
      ],
    }],
  },
  aracim: {
    title: 'Araç Bilgi Bankası',
    icon: Car,
    columns: [
      {
        title: 'Temel Bilgiler',
        items: [
          { href: '/arac/genel-bakis', label: 'Aracınıza Genel Bakış' },
          { href: '/arac-degeri', label: 'Araç Değeri Hesapla' },
          { href: '/arac/bakim-tavsiyeleri', label: 'Bakım Tavsiyeleri' },
          { href: '/arac/ansiklopedi', label: 'Araç Ansiklopedisi' },
          { href: '/arac/yedek-parca', label: 'Parça Kütüphanesi' },
          { href: '/arac/lastik-secimi', label: 'Lastik Seçimi' },
          { href: '/arac/ariza-lambalari', label: 'Arıza Lambaları' },
        ],
      },
      {
        title: 'Sorun Giderme',
        items: [
          { href: '/ariza-rehberi', label: 'Arıza Rehberi' },
          { href: '/kronik-sorunlar', label: 'Kronik Sorunlar' },
          { href: '/obd', label: 'OBD-II Kodları' },
          { href: '/bakim-planlama', label: 'Bakım Planlama' },
          { href: '/arac/plaka-kayit', label: 'Plakamı Kaydet' },
          { href: '/arac/park-mesaj', label: 'Hatalı Park Bildirimi' },
        ],
      },
    ],
  },
  rehber: {
    title: 'Araç Rehberi',
    icon: BookOpen,
    columns: [{
      title: 'Araştırma',
      items: [
        { href: '/incelemeler', label: 'Araba İncelemeleri' },
        { href: '/karsilastirma', label: 'Karşılaştırmalar' },
        { href: '/karsilastirma/olustur', label: 'Araba Karşılaştır' },
        { href: '/guvenilirlik', label: 'Güvenilirlik Derecelendirmeleri' },
        { href: '/arac/workshop-kilavuzlari', label: 'Workshop Kılavuzları' },
        { href: '/arac/videolar', label: 'Video İçerik Merkezi' },
      ],
    }],
  },
  asistan: {
    title: 'AI Asistan',
    icon: MessageCircle,
    columns: [{
      title: 'Yapay Zeka Araçları',
      items: [
        { href: '/ai/ariza-tespit', label: 'TamirHanem Asistan' },
        { href: '/ai/sohbet', label: 'TamirHanem Sohbet' },
      ],
    }],
  },
}

const simpleLinks: NavLink[] = [
  { href: '/kurumsal', label: 'Kurumsal', icon: Building2 },
  { href: '/iletisim', label: 'İletişim', icon: Phone },
]

// ─── Component ──────────────────────────────────
import { useAccount } from '@/lib/mobil'
import NotificationBell from './NotificationBell'

function HomeBottomNav({ links, onNavigate }: { links: NavLink[]; onNavigate: (event: React.MouseEvent, href: string) => void }) {
  const [open, setOpen] = useState<string | null>(null)
  const itemClass = 'flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-1 transition-colors hover:bg-white/25 focus-visible:outline-offset-2 xl:gap-2 xl:px-3'
  const optionClass = 'block rounded-lg px-3 py-2.5 text-sm text-th-fg hover:bg-brand-500/15 focus-visible:bg-brand-500/15'
  const menus = [
    { title: megaMenus.hizmetler.title, icon: Wrench, items: megaMenus.hizmetler.columns[0].items },
    { title: megaMenus.asistan.title, icon: Bot, items: megaMenus.asistan.columns[0].items },
    { title: 'Destek', icon: null, items: [
      { href: SUPPORT.wrongPark, label: 'Hatalı Park Bildirimi' },
      { href: SUPPORT.report, label: 'Sorun Bildir' },
    ] },
  ]

  return (
    <nav aria-label="Ana sayfa alt menüsü" className="fixed bottom-0 left-16 right-0 z-40 hidden h-14 items-center justify-around bg-brand-500 px-2 font-display text-[13px] font-bold text-mobile-text lg:flex xl:text-sm 2xl:text-base">
      {links.map(link => {
        const Icon = link.href === '/sarj-istasyonlari' ? PlugZap : link.icon
        return (
          <Link key={link.href} href={link.href} prefetch={false} onClick={event => onNavigate(event, link.href)} className={itemClass} aria-current={link.href === '/' ? 'page' : undefined}>
            <Icon className="size-[18px] xl:size-5" aria-hidden />
            {link.label}
          </Link>
        )
      })}
      {menus.map(({ title, icon: Icon, items }) => (
        <div key={title} className="relative"
          onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(null) }}
          onKeyDown={event => {
            if (event.key === 'Escape') {
              setOpen(null)
              event.currentTarget.querySelector('button')?.focus()
            }
          }}>
          <button type="button" className={cn(itemClass, open === title && 'bg-white/25')} aria-expanded={open === title}
            onClick={() => setOpen(current => current === title ? null : title)}>
            {Icon ? <Icon className="size-[18px] xl:size-5" aria-hidden /> : (
              <svg className="size-[18px] xl:size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                <path d="M3 14v-2a9 9 0 0 1 18 0v5a4 4 0 0 1-4 4h-4" />
                <rect x="3" y="11" width="4" height="7" rx="2" />
                <rect x="17" y="11" width="4" height="7" rx="2" />
              </svg>
            )}
            {title}
          </button>
          {open === title && (
            <div className="absolute bottom-full right-0 mb-2 w-56 rounded-2xl border border-th-border/10 bg-th-bg-alt p-2 shadow-xl">
              {title === 'Destek' && <a href={SUPPORT.whatsapp} target="_blank" rel="noopener noreferrer" className={optionClass}>WhatsApp Destek</a>}
              {items.map(item => (
                <Link key={item.href} href={item.href} prefetch={false} className={optionClass}>{item.label}</Link>
              ))}
            </div>
          )}
        </div>
      ))}
    </nav>
  )
}

export default function Sidebar() {
  const { account: businessAccount } = useAccount()
  // Oturum açıkken ana sayfa paneldir; hesap yanıtı gelene kadar '/' kalır, onu da HomeRedirect yönlendirir.
  const home = businessAccount ? (businessAccount.service ? '/isletmem' : '/hizmet-sec') : '/'
  const links = navLinks.map((link) => link.href === '/' ? { ...link, href: home } : link)
  const pathname = usePathname()
  const { theme, toggleTheme } = useTheme()
  const [isMobileOpen, setIsMobileOpen] = useState(false)
  const [openMobileSubmenu, setOpenMobileSubmenu] = useState<string | null>(null)
  const [hoveredMenu, setHoveredMenu] = useState<string | null>(null)

  useEffect(() => {
    setIsMobileOpen(false)
    setOpenMobileSubmenu(null)
  }, [pathname])

  useEffect(() => {
    document.body.style.overflow = isMobileOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [isMobileOpen])

  const isActive = (href: string) => {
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

  return (
    <>
      {/* ═══════════════════════════════════════════
          MOBILE: Top Gold Bar + Slide-out Drawer
         ═══════════════════════════════════════════ */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-50 bg-brand-500 shadow-lg">
        <div className="flex items-center justify-between h-14 px-4">
          <Link href={home} prefetch={false} onClick={(e) => handleNavClick(e, home)} className="flex items-center">
            <Image src="/brand-logo.png" alt="TamirHanem" width={40} height={40} className="h-10 w-10 object-contain" priority />
            <span className="text-2xl font-extrabold tracking-tight font-display text-mobile-text">tamirhanem</span>
          </Link>

          <div className="flex items-center gap-2">
            {businessAccount && <NotificationBell account={businessAccount} compact />}
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg text-mobile-text hover:bg-brand-600/50 transition-colors"
              aria-label={theme === 'dark' ? 'Aydınlık mod' : 'Karanlık mod'}
            >
              {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={() => setIsMobileOpen((p) => !p)}
              className="p-2 rounded-lg text-mobile-text hover:bg-brand-600/50 transition-colors"
              aria-label="Menü"
              aria-expanded={isMobileOpen}
            >
              {isMobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Overlay */}
      <AnimatePresence>
        {isMobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="lg:hidden fixed inset-0 bg-black/50 z-[45] backdrop-blur-sm"
            onClick={() => setIsMobileOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Mobile Sidebar Drawer */}
      <aside
        className={cn(
          'lg:hidden fixed top-14 left-0 bottom-0 w-72 bg-brand-500 z-50 transform transition-transform duration-300 ease-in-out shadow-2xl overflow-y-auto',
          isMobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex flex-col h-full py-4 px-2">
          <nav className="flex-1 space-y-1">
          {businessAccount?.service && (
            <div className="mb-3 rounded-2xl bg-brand-950/90 p-3 shadow-lg">
              <div className="flex items-center gap-2 px-1 pb-2 text-[11px] font-bold uppercase tracking-wider text-brand-300">
                <Store className="w-4 h-4" />
                İşletmem
              </div>
              {BUSINESS_LINKS.map(({ href, label, Icon }) => (
                <Link
                  key={href + label}
                  href={href}
                  prefetch={false}
                  onClick={() => setIsMobileOpen(false)}
                  className="flex items-center gap-3 px-2 py-2 rounded-xl text-sm font-semibold text-brand-50 hover:bg-brand-600/50 transition-colors"
                >
                  <Icon className="w-4 h-4 shrink-0 text-brand-300" />
                  {label}
                </Link>
              ))}
            </div>
          )}
            {links.map((link) => {
              const Icon = link.icon
              const active = isActive(link.href)
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  prefetch={false}
                  onClick={(e) => { handleNavClick(e, link.href); setIsMobileOpen(false) }}
                  className={cn(
                    'flex items-center gap-3 px-3 py-3 rounded-xl transition-all duration-200',
                    active
                      ? 'bg-brand-600/40 text-mobile-text'
                      : 'text-mobile-text hover:bg-brand-600/20'
                  )}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className="text-[15px] font-semibold font-display">{link.label}</span>
                </Link>
              )
            })}

            <div className="my-3 border-t border-brand-700/30" />

            {Object.entries(megaMenus).map(([key, menu]) => {
              const Icon = menu.icon
              const isOpen = openMobileSubmenu === key
              return (
                <div key={key}>
                  <button
                    type="button"
                    onClick={() => setOpenMobileSubmenu(isOpen ? null : key)}
                    className={cn(
                      'w-full flex items-center gap-3 px-3 py-3 rounded-xl transition-all duration-200',
                      isOpen
                        ? 'bg-brand-600/40 text-mobile-text'
                        : 'text-mobile-text hover:bg-brand-600/20'
                    )}
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                    <span className="flex-1 text-left text-[15px] font-semibold font-display">{menu.title}</span>
                    <ChevronDown className={cn('w-4 h-4 transition-transform duration-200', isOpen && 'rotate-180')} />
                  </button>

                  <AnimatePresence>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                      >
                        <div className="mt-1 ml-3 pl-3 border-l-2 border-brand-700/30 space-y-1">
                          {menu.columns.map((col, idx) => (
                            <div key={idx}>
                              <p className="text-brand-800/60 text-[10px] font-bold uppercase tracking-wider px-3 mb-1 font-display">
                                {col.title}
                              </p>
                              {col.items.map((item) => (
                                <Link
                                  key={item.href}
                                  href={item.href}
                                  prefetch={false}
                                  onClick={() => { setIsMobileOpen(false); setOpenMobileSubmenu(null) }}
                                  className={cn(
                                    'block px-3 py-2 rounded-lg text-sm font-medium transition-all duration-200',
                                    isActive(item.href)
                                      ? 'bg-brand-600/40 text-mobile-text'
                                      : 'text-brand-900/70 hover:bg-brand-600/20 hover:text-mobile-text'
                                  )}
                                >
                                  {item.label}
                                </Link>
                              ))}
                            </div>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )
            })}
          </nav>

          {/* Simple Links */}
          <div className="px-2 pb-1">
            <div className="my-3 border-t border-brand-700/30" />
            {simpleLinks.map((link) => {
              const Icon = link.icon
              const active = isActive(link.href)
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  prefetch={false}
                  onClick={() => setIsMobileOpen(false)}
                  className={cn(
                    'flex items-center gap-3 px-3 py-3 rounded-xl transition-all duration-200',
                    active
                      ? 'bg-brand-600/40 text-mobile-text'
                      : 'text-mobile-text hover:bg-brand-600/20'
                  )}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className="text-[15px] font-semibold font-display">{link.label}</span>
                </Link>
              )
            })}
          </div>

          <div className="p-3 border-t border-brand-700/30 space-y-2">
            {businessAccount ? (
              <Link
                href="/profilim"
                prefetch={false}
                onClick={() => setIsMobileOpen(false)}
                className="flex items-center justify-center gap-2 w-full bg-brand-950 text-brand-500 px-4 py-2.5 rounded-xl font-semibold text-sm hover:bg-brand-900 transition-colors font-display"
              >
                <User className="w-4 h-4" />
                Profilim
              </Link>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('open-login-modal', { detail: { tab: 'login' } }))}
                  className="flex items-center justify-center gap-2 w-full bg-brand-950 text-brand-500 px-4 py-2.5 rounded-xl font-semibold text-sm hover:bg-brand-900 transition-colors font-display"
                >
                  <User className="w-4 h-4" />
                  Giriş Yap
                </button>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('open-login-modal', { detail: { tab: 'register' } }))}
                  className="flex items-center justify-center w-full bg-brand-500/20 text-mobile-text px-4 py-2.5 rounded-xl font-semibold text-sm hover:bg-brand-500/30 transition-colors border border-brand-700/30 font-display"
                >
                  Kayıt Ol
                </button>
              </>
            )}
          </div>
        </div>
      </aside>

      {/* ═══════════════════════════════════════════
          DESKTOP: Left Branding Sidebar
         ═══════════════════════════════════════════ */}
      <aside className={cn('hidden lg:flex fixed top-0 left-0 bottom-0 w-16 z-40 flex-col items-center justify-between py-4 bg-brand-500', pathname !== '/' && 'shadow-lg')}>
        <div className="flex flex-col items-center gap-2" />

        <div className="flex flex-col items-center justify-center mb-[min(8rem,9vh)] gap-[min(4rem,6vh)]">
          <Link href={home} prefetch={false} className="flex flex-col items-center ml-2">
            <span
              className="text-mobile-text text-[min(1.875rem,3.5vh)] leading-none whitespace-nowrap text-center font-accent"
              style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
            >
              &ldquo;her araç kıymetlidir&rdquo;
            </span>
          </Link>
          <Link href={home} prefetch={false} className="flex flex-col items-center">
            <span
              className="font-extrabold text-[min(3.75rem,6.8vh)] leading-none whitespace-nowrap tracking-tight text-mobile-text text-center"
              style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
            >
              tamirhanem
            </span>
          </Link>
        </div>
      </aside>

      {/* ═══════════════════════════════════════════
          DESKTOP: Bottom Navigation Bar (Hizmetler)
         ═══════════════════════════════════════════ */}
      {pathname === '/' ? <HomeBottomNav links={links} onNavigate={handleNavClick} /> :
       !/^\/(oto-yikama|servis-ara|randevu|profilim|isletmem|firsatlar|ai\/sohbet)(\/|$)/.test(pathname)&&<nav className="hidden lg:flex fixed bottom-0 left-16 right-0 h-14 bg-brand-500 z-40 items-center justify-between px-2 shadow-[0_-2px_10px_rgba(0,0,0,0.1)]" style={{ overflowX: 'clip', overflowY: 'visible' }}>
        <div className="flex items-center gap-0.5 flex-1 min-w-0">
          {links.map((link) => {
            const Icon = link.icon
            const active = isActive(link.href)
            return (
              <Link
                key={link.href}
                href={link.href}
                prefetch={false}
                onClick={(e) => handleNavClick(e, link.href)}
                title={link.label}
                className={cn(
                  'flex items-center gap-1.5 px-2 py-2 rounded-lg transition-all text-sm font-semibold font-display',
                  active
                    ? 'bg-brand-600/40 text-mobile-text'
                    : 'text-mobile-text hover:bg-brand-600/20'
                )}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="hidden lg:inline whitespace-nowrap">{link.label}</span>
              </Link>
            )
          })}

          <div className="h-6 w-px bg-brand-700/30 mx-1 shrink-0" />

          {Object.entries(megaMenus).map(([key, menu]) => {
            const Icon = menu.icon
            const isOpen = hoveredMenu === key
            const multiCol = menu.columns.length > 1
            return (
              <div
                key={key}
                className="relative"
                onMouseEnter={() => setHoveredMenu(key)}
                onMouseLeave={() => setHoveredMenu(null)}
              >
                <button
                  type="button"
                  title={menu.title}
                  aria-label={menu.title}
                  className={cn(
                    'flex items-center gap-1.5 px-2 py-2 rounded-lg transition-all text-sm font-semibold font-display',
                    isOpen
                      ? 'bg-brand-600/40 text-mobile-text'
                      : 'text-mobile-text hover:bg-brand-600/20'
                  )}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="hidden min-[1580px]:inline whitespace-nowrap">{menu.title}</span>
                  <ChevronDown className={cn('w-3 h-3 transition-transform shrink-0', isOpen && 'rotate-180')} />
                </button>

                <AnimatePresence>
                  {isOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 8 }}
                      transition={{ duration: 0.15 }}
                      className="absolute bottom-full left-0 pb-2 z-[60]"
                    >
                      <div className={cn(
                        'bg-th-bg/95 backdrop-blur-xl rounded-xl border border-th-border/[0.08] shadow-2xl shadow-black/20 overflow-hidden',
                        multiCol ? 'w-[420px]' : 'w-[250px]'
                      )}>
                        <div className="bg-gradient-to-r from-brand-500/25 to-brand-500/5 px-4 py-2.5 border-b border-th-border/[0.06]">
                          <div className="flex items-center gap-2">
                            <Icon className="w-4 h-4 text-th-fg icon-accent" />
                            <h3 className="text-sm font-semibold text-brand-500 font-display">{menu.title}</h3>
                          </div>
                        </div>

                        <div className={cn('p-3', multiCol && 'grid grid-cols-2 gap-3')}>
                          {menu.columns.map((col, idx) => (
                            <div key={idx}>
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-brand-500/60 mb-2 px-2 flex items-center gap-2">
                                <span className="w-4 h-px bg-brand-500/30 rounded" />
                                {col.title}
                              </p>
                              <div className="space-y-0.5">
                                {col.items.map((item) => (
                                  <Link
                                    key={item.href}
                                    href={item.href}
                                    prefetch={false}
                                    className={cn(
                                      'block px-3 py-2 rounded-lg text-sm transition-colors',
                                      isActive(item.href)
                                        ? 'bg-brand-500/15 text-brand-500 font-medium'
                                        : 'text-th-fg-sub hover:bg-brand-500/10 hover:text-th-fg'
                                    )}
                                  >
                                    {item.label}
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

          <div className="h-6 w-px bg-brand-700/30 mx-1 shrink-0" />

          {/* WhatsApp Destek */}
          <a
            href={SUPPORT.whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 px-2 py-2 bg-[#128C7E] hover:bg-[#075E54] rounded-lg transition-all text-white font-semibold text-xs shadow-md hover:shadow-lg font-display shrink-0 whitespace-nowrap"
            title="WhatsApp Destek"
          >
            <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 24 24">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
            </svg>
            <span className="hidden min-[1220px]:inline">Destek</span>
          </a>

          {/* Hatalı Park Bildirimi */}
          <Link
            href={SUPPORT.wrongPark}
            prefetch={false}
            className="flex items-center justify-center gap-1.5 px-2 py-2 bg-transparent border-2 border-brand-950/60 hover:border-brand-950 hover:bg-brand-950/10 rounded-lg transition-all text-mobile-text font-semibold text-xs font-display shrink-0 whitespace-nowrap"
            title="Hatalı Park Bildirimi"
          >
            <Bell className="w-4 h-4 shrink-0" />
            <span className="hidden min-[1220px]:inline">Hatalı Park</span>
          </Link>

          {/* Hata Bildir */}
          <Link
            href={SUPPORT.report}
            prefetch={false}
            className="flex items-center justify-center gap-1.5 px-2 py-2 bg-transparent border-2 border-brand-950/60 hover:border-brand-950 hover:bg-brand-950/10 rounded-lg transition-all text-mobile-text font-semibold text-xs font-display shrink-0 whitespace-nowrap"
            title="Hata Bildir"
          >
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <span className="hidden min-[1220px]:inline">Sorun Bildir</span>
          </Link>
        </div>

        {/* AI Soru Sor: alt barın sağ üst köşesinde, barın üstüne taşan yuvarlak düğme */}
        <div className="absolute right-4 -top-8 group">
          <Link
            href="/ai/sohbet"
            prefetch={false}
            title="AI Soru Sor"
            aria-label="AI Soru Sor"
            className="flex items-center justify-center w-12 h-12 rounded-full bg-brand-950 text-brand-500 ring-4 ring-brand-500 shadow-lg hover:scale-105 transition-transform"
          >
            <MessageCircle className="w-6 h-6" />
          </Link>
          {/* Balon: yalnızca üzerine gelince/odaklanınca, düğmenin solunda */}
          <div className="absolute right-full top-1/2 -translate-y-1/2 mr-3 pointer-events-none opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-within:opacity-100 group-focus-within:translate-x-0 transition-all duration-200">
            <div className="relative bg-brand-950 text-brand-500 px-3 py-2 rounded-lg shadow-xl whitespace-nowrap">
              <p className="text-[11px] font-bold font-display leading-tight">Yapay zeka desteğiyle</p>
              <p className="text-[10px] font-medium text-brand-400 leading-tight">sizi doğru servise yönlendirelim</p>
              <div className="absolute top-1/2 -right-1.5 -translate-y-1/2 w-3 h-3 bg-brand-950 rotate-45" />
            </div>
          </div>
        </div>      </nav>}
    </>
  )
}
