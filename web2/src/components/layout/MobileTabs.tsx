'use client'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Suspense, useEffect, useRef, useState } from 'react'
import { api, useAccount, useRole } from '@/lib/mobil'
import type { Account } from '@/lib/business-selection'
import { appointmentRefresh, useAppointmentEvents } from '@/lib/appointmentEvents'
import { appointmentBadge, type Appointment } from '@/lib/panelRules'
import { homeTarget, isSiteTabSelected, isTabBarPath, isTabSelected, panelTabs, roleHome, siteTabs, type PanelTab } from '@/lib/panelTabs'
import { cn } from '@/lib/utils'

// Customer Home tab: always the wash home (mobile Home.tsx redirects to CarWashHome unconditionally).
export { homeTarget }

/** The animated robot of the app; animated, so next/image must not re-encode it. */
export const ASSISTANT_IMAGE = '/testbott.webp'
/** The rotating frame behind the robot (app/(tabs)/_layout.tsx:206-219): an animated WebP that plays itself, and its first frame
 *  for a reader who asked for less motion. A <picture> picks one by the media query, so only that file is loaded. */
export const AIR_IMAGE = '/airound.webp'
export const AIR_STILL_IMAGE = '/airound-still.webp'
/** detail: whether the quick messages of /asistan are open. Sent by the bar and by the chat, heard by both. */
export const QUICK_EVENT = 'th-assistant-quick'
export const QUICK_PANEL_ID = 'assistant-quick'

export const tabLabel = (title: string, count: number) => count > 0 ? title + ', ' + count + ' işlem bekliyor' : title

/** Count on Randevular; the link's label says it in words. */
export function TabBadge({ count, className }: { count: number; className: string }) {
  return (
    <span aria-hidden className={cn('absolute z-10 flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full border-2 border-[#FBC300] bg-[#EF4444] text-white text-[10px] font-bold leading-none motion-safe:animate-badge-pulse', className)}>
      {count > 99 ? '99+' : count}
    </span>
  )
}

/**
  Pending-appointment badge; read on every page change, every minute and on booking/inbox events. The last count stays
  until the answer comes. enabled: whether the count is shown here, so whether it is asked. live: whether this hook opens
  the socket; by default the same as enabled (the public site bar). The panel, whose PanelNav opens one socket for every
  page, passes live: false and skips only the request.
*/
export function useAppointmentBadge(account: Account | null, owner: boolean, path: string, enabled = true, live = enabled) {
  const [count, badge] = useState(0)
  // Not live: no subscription here (the panel runs it once, in PanelNav, on every page).
  useAppointmentEvents(live ? account : null)
  useEffect(() => {
    if (!enabled) return
    if (!account) return
    let active = true
    let request = 0
    const refresh = async () => {
      if (document.hidden) return
      const id = ++request
      try {
        const r = await api('/api/user/appointments' + (account.service ? '?serviceId=' + account.service.id : ''))
        if (active && id === request) badge(appointmentBadge(r.data as Appointment[], account.service?.id, new Date()))
      } catch {
        // Keep the last confirmed count during a network interruption.
      }
    }
    refresh()
    const timer = setInterval(refresh, 60000)
    window.addEventListener(appointmentRefresh, refresh)
    window.addEventListener('th-inbox-push', refresh)
    window.addEventListener('th-booking', refresh)
    return () => {
      active = false
      clearInterval(timer)
      window.removeEventListener(appointmentRefresh, refresh)
      window.removeEventListener('th-inbox-push', refresh)
      window.removeEventListener('th-booking', refresh)
    }
  }, [account, path, owner, enabled])
  // Another account or business: the old count is not theirs.
  useEffect(() => { badge(0) }, [account])
  return [count, badge] as const
}

type Props = {
  /** 'panel': drawn on the panel's tab roots only, and marked for its shell (data-panel-bar). 'site': the public site's bar, on every page.
   *  Both wear the panel's look; the public bar carries the homepage's menu (siteTabs), is one flat yellow like the
   *  site's top bar and its centre is the still robot. */
  tone?: 'site' | 'panel'
  /** A count computed by the parent (PanelNav shares it with the rail); omitted → queried here. */
  badge?: number
  /** Suspense fallback of the bar while it loads: null by default, a sized bar on the panel. */
  fallback?: React.ReactNode
}

export default function MobileTabs({ tone = 'site', badge: sharedBadge, fallback = null }: Props = {}) {
  return <Suspense fallback={fallback}><TabBar tone={tone} sharedBadge={sharedBadge} /></Suspense>
}

function TabBar({ tone, sharedBadge }: { tone: 'site' | 'panel'; sharedBadge?: number }) {
  const path = usePathname(),
    { account } = useAccount(),
    owner = !!account?.service
  const { checking, role } = useRole()
  // The panel's bar stands on its tab roots only; the public site draws its own on every page. Both wear the panel's look.
  const panel = tone === 'panel'
  // The public bar's home is the role's start page, like the site's Ana Sayfa link.
  const tabs = panel ? panelTabs(owner ? 'owner' : 'customer') : siteTabs(roleHome(role))
  // Panel: while the role is unknown no label is shown (the rail's rule).
  const pending = panel && checking
  // A shared count skips the query here: the parent already runs it once. The count is the panel's (Randevular): the public bar asks nothing.
  const [queried] = useAppointmentBadge(account, owner, path, panel && sharedBadge === undefined)
  const count = sharedBadge ?? queried
  // The panel bar, its pending skeleton and its strip are drawn on the tab roots only (panelTabs.ts isTabBarPath; for the owner his Kazanç tab too): a sub page has none of them.
  if (panel && !isTabBarPath(path, owner)) return null
  const bar = (
    <nav
      aria-label="Uygulama"
      data-panel-bar={panel || undefined}
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 "
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <BarBackground flat={!panel} />
      <div className="relative grid grid-cols-5">
        {pending && tabs.map((tab: PanelTab) => (
          <span key={tab.id} aria-hidden className="flex flex-col items-center justify-center h-[65px]">
            <span className="w-10 h-10 rounded-full bg-white/35 animate-pulse" />
          </span>
        ))}
        {!pending && tabs.map((tab: PanelTab, i) => (
          // Like the mobile tab bar, guests are not stopped here; each page shows its own guest state.
          <PanelItem key={tab.id} tab={tab} selected={panel ? isTabSelected(tabs, i, path) : isSiteTabSelected(tabs, i, path)} center={i === 2} owner={owner} count={panel && i === 1 ? count : 0} quick={i === 2 && path === '/asistan'} site={!panel} />
        ))}
      </div>
    </nav>
  )
  // The notch and the rounded corners show the page colour, never page text. Under the fixed boxes of a page
  // (z-30): those reach the screen edge themselves and fill the notch with their own colour.
  // The nav carries data-panel-bar: PanelShell keeps the 65px of room under the page only while it is there (below lg).
  // The public site's bar is on every page: its layout keeps that room itself (SiteChrome.tsx).
  return <><div aria-hidden className="lg:hidden pointer-events-none fixed inset-x-0 bottom-0 z-[29] h-[calc(65px+env(safe-area-inset-bottom))] bg-[var(--surface)]" />{bar}</>
}

/**
  Yellow bar with a notch under the centre button (mobile _layout.tsx svgPath). Three pieces, no mask or
  clip on the nav: that would cut the raised button. The outer two meet the middle one at the gradient's mid colour.
  The middle one is the 65px drawing plus a strip for the safe area: nothing is drawn below the nav.
  flat: the public site's bar, one yellow from edge to edge like the site's top bar.
*/
function BarBackground({ flat = false }: { flat?: boolean }) {
  return (
    <div aria-hidden className="pointer-events-none">
      <span className={cn('absolute inset-y-0 left-0 right-[calc(50%+69px)] rounded-tl-[20px]', flat ? 'bg-[#FBC300]' : 'bg-gradient-to-r from-[#FFD32E] to-[#FBC300]')} />
      <svg width="140" height="65" className="absolute top-0 left-1/2 -translate-x-1/2"><path fill="#FBC300" d="M0,0 C30,0 30,45 70,45 C110,45 110,0 140,0 V65 H0 Z" /></svg>
      <span className="absolute top-16 bottom-0 left-1/2 w-[140px] -translate-x-1/2 bg-[#FBC300]" />
      <span className="absolute inset-y-0 right-0 left-[calc(50%+69px)] rounded-tr-[20px] bg-gradient-to-r from-[#FBC300] to-[#FBC300]" />
    </div>
  )
}

const ITEM = 'relative flex flex-col items-center justify-end h-[65px] pb-1.5 text-[11px] leading-none font-semibold'

/**
  One item of the panel bar. quick: on /asistan the phone's centre item opens the quick messages instead.
  site: an item of the public site's bar, which every public page draws: the robot over the still halo (not the
  669 KB animation) and the short label.
*/
function PanelItem({ tab, selected, center, owner, count, quick, site }: { tab: PanelTab; selected: boolean; center: boolean; owner: boolean; count: number; quick: boolean; site: boolean }) {
  const { Icon } = tab
  const link = (
    <Link
      data-tour={owner ? undefined : tab.tour}
      href={tab.url}
      prefetch={false}
      aria-current={selected ? 'page' : undefined}
      aria-label={tabLabel(tab.title, count)}
      className={cn(ITEM, quick && 'max-md:hidden')}
    >
      {center ? <>{site ? <StillRobot /> : <Robot />}<span className={cn('whitespace-nowrap text-[#5A5A5A]', selected && 'font-bold')}>{site ? 'Asistan' : tab.title}</span></> : <>
        {selected && <span aria-hidden className="absolute top-0 left-1/2 -translate-x-1/2 w-16 h-16 rounded-full bg-white/35" />}
        <span className={cn('relative flex flex-col items-center gap-1.5 text-[#5A5A5A] motion-safe:transition-transform', selected && 'font-bold motion-safe:scale-[1.08]')}>
          <span className="relative">
            <Icon size={26} color="#5A5A5A" />
            {count > 0 && <TabBadge count={count} className="-top-1.5 -right-1" />}
          </span>
          <span>{tab.title}</span>
        </span>
      </>}
    </Link>
  )
  return quick ? <><QuickButton />{link}</> : link
}

function Robot() {
  return (
    <span className="relative flex shrink-0 items-center justify-center w-[59px] h-[59px] mb-1.5 rounded-full bg-[#5A5A5A] ring-[3px] ring-[#FBC300] shadow-md">
      <picture>
        <source media="(prefers-reduced-motion: reduce)" srcSet={AIR_STILL_IMAGE} />
        <Image src={AIR_IMAGE} alt="" width={65} height={65} unoptimized className="pointer-events-none absolute -inset-[3px] rounded-full object-cover opacity-80" />
      </picture>
      <Image src={ASSISTANT_IMAGE} alt="" width={44} height={44} unoptimized className="relative z-[2]" />
    </span>
  )
}

/** The public site's centre: the robot in the same dark circle, over the first frame of the halo. */
function StillRobot() {
  return (
    <span className="relative flex shrink-0 items-center justify-center w-[59px] h-[59px] mb-1.5 rounded-full bg-[#5A5A5A] ring-[3px] ring-[#FBC300] shadow-md">
      <Image src={AIR_STILL_IMAGE} alt="" width={65} height={65} unoptimized className="pointer-events-none absolute -inset-[3px] rounded-full object-cover opacity-80" />
      <Image src={ASSISTANT_IMAGE} alt="" width={44} height={44} unoptimized className="relative z-[2]" />
    </span>
  )
}

function QuickButton() {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const changed = (event: Event) => setOpen((event as CustomEvent<boolean>).detail)
    window.addEventListener(QUICK_EVENT, changed)
    return () => window.removeEventListener(QUICK_EVENT, changed)
  }, [])
  // The open card holds the focus; it comes back here when the card closes.
  useEffect(() => {
    if (!open) return
    const opener = button.current
    return () => opener?.focus()
  }, [open])
  return (
    <button
      ref={button}
      type="button"
      aria-expanded={open}
      aria-controls={QUICK_PANEL_ID}
      className={cn(ITEM, 'md:hidden')}
      onClick={() => window.dispatchEvent(new CustomEvent(QUICK_EVENT, { detail: !open }))}
    >
      <Robot />
      <span className="whitespace-nowrap text-[10px] font-bold text-[#5A5A5A]">Hazır Mesajlar</span>
    </button>
  )
}
