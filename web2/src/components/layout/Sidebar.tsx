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

/** Alt çubukta açılan grup; pages: seçili sayan sayfalar, öğeleri değilse (Destek). */
interface BottomMenu {
  title: string
  icon: LucideIcon | null
  items: MegaMenuItem[]
  pages?: string[]
  assistant?: boolean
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

function PublicBottomNav({ links, onNavigate }: { links: NavLink[]; onNavigate: (event: React.MouseEvent, href: string) => void }) {
  const pathname = usePathname()
  const [open, setOpen] = useState<string | null>(null)
  // Panel rayının dili (PanelRail.tsx): etiket ikonun altında, seçili öğe beyaz zeminli, Asistan koyu düğme.
  const itemClass = 'flex h-14 min-w-16 flex-col items-center justify-center gap-1 whitespace-nowrap rounded-2xl px-3 transition-colors hover:bg-white/20 focus-visible:outline-offset-2'
  const iconClass = 'flex h-5 items-center'
  const labelClass = 'flex items-center gap-0.5 text-xs font-semibold leading-none'
  const optionClass = 'block rounded-lg px-3 py-2.5 text-sm text-th-fg hover:bg-brand-500/15 focus-visible:bg-brand-500/15'
  // Sayfa ya da onun alt sayfaları seçili sayar.
  const isCurrent = (hrefs: string[]) => hrefs.some(href => pathname === href || pathname.startsWith(href + '/'))
  const groups: BottomMenu[] = [
    { title: megaMenus.hizmetler.title, icon: Wrench, items: megaMenus.hizmetler.columns[0].items },
    { title: megaMenus.asistan.title, icon: Bot, items: megaMenus.asistan.columns[0].items, assistant: true },
    { title: 'Destek', icon: null, items: [], pages: [SUPPORT.wrongPark, SUPPORT.report] },
  ]
  // Bir grup, kendi sayfalarından birinde açıkken seçilidir.
  const menus = groups.map(group => ({ ...group, current: isCurrent(group.pages ?? group.items.map(item => item.href)) }))

  return (
    <nav aria-label="Alt menü" className="fixed bottom-0 left-16 right-0 z-40 hidden h-16 items-center justify-around bg-brand-500 px-3 font-display text-mobile-text lg:flex">
      {links.map(link => {
        const Icon = link.href === '/sarj-istasyonlari' ? PlugZap : link.icon
        const active = isCurrent([link.href])
        return (
          <Link key={link.href} href={link.href} prefetch={false} onClick={event => onNavigate(event, link.href)} className={cn(itemClass, active && 'bg-white/35')} aria-current={active ? 'page' : undefined}>
            <span className={iconClass} aria-hidden><Icon className="size-5" /></span>
            <span className={cn(labelClass, active && 'font-bold')}>{link.label}</span>
          </Link>
        )
      })}
      {menus.map(({ title, icon: Icon, items, assistant, current }) => (
        <div key={title} className="relative"
          onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(null) }}
          onKeyDown={event => {
            if (event.key === 'Escape') {
              setOpen(null)
              event.currentTarget.querySelector('button')?.focus()
            }
          }}>
          <button type="button" className={cn(itemClass, assistant ? 'bg-[#5A5A5A] ring-2 ring-[#FBC300]' : (current || open === title) && 'bg-white/35')}
            aria-expanded={open === title} aria-current={current ? 'true' : undefined}
            onClick={() => setOpen(previous => previous === title ? null : title)}>
            {assistant ? (
              <span className={iconClass} aria-hidden><Image src="/testbott.webp" alt="" width={28} height={28} unoptimized /></span>
            ) : Icon ? (
              <span className={iconClass} aria-hidden><Icon className="size-5" /></span>
            ) : (
              <span className={iconClass} aria-hidden>
                <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M3 14v-2a9 9 0 0 1 18 0v5a4 4 0 0 1-4 4h-4" />
                  <rect x="3" y="11" width="4" height="7" rx="2" />
                  <rect x="17" y="11" width="4" height="7" rx="2" />
                </svg>
              </span>
            )}
            <span className={cn(labelClass, assistant ? 'text-[#FBC300]' : current && 'font-bold')}>
              {title}
              <ChevronDown className={cn('size-3', open === title && 'rotate-180')} />
            </span>
          </button>
          {open === title && (
            <div className="absolute bottom-full right-0 mb-3 w-56 rounded-2xl border border-th-border/10 bg-th-bg-alt p-2 shadow-xl" onClick={() => setOpen(null)}>
              {title === 'Destek' && (
                <>
                  <a href={SUPPORT.whatsapp} target="_blank" rel="noopener noreferrer" className={optionClass}>WhatsApp Destek</a>
                  <Link href={SUPPORT.wrongPark} prefetch={false} className={optionClass}>Hatalı Park Bildirimi</Link>
                  <Link href={SUPPORT.report} prefetch={false} className={optionClass}>Sorun Bildir</Link>
                </>
              )}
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
      <aside className="hidden lg:flex fixed top-0 left-0 bottom-0 w-16 z-40 flex-col items-center justify-between py-4 bg-brand-500">
        <div className="flex flex-col items-center gap-2" />

        <div className="flex flex-col items-center justify-center mb-[min(8rem,9vh)] gap-[min(4rem,6vh)]">
          <Link href={home} prefetch={false} className="grid h-[min(19rem,36vh)] w-16 grid-cols-[max-content] place-content-center">
            <span
              className="w-max -rotate-90 whitespace-nowrap text-center text-[min(1.75rem,3.2vh)] italic leading-tight text-mobile-text"
              style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
            >
              “Her araç kıymetlidir”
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
      <PublicBottomNav key={pathname} links={links} onNavigate={handleNavClick} />
    </>
  )
}
